//! Canon: propuestas, conocimiento por personaje, continuidad de escenas y calendario.
use crate::{err, store::{self, Op}, Res};
use rusqlite::Connection;
use serde_json::{json, Value};

pub const MONTHS: [(&str, &str, &str); 16] = [
    ("Silvaren", "Primavera", "Vida"), ("Elarwen", "Primavera", "Tabi'at"), ("Arduna", "Primavera", "Ardu"), ("Aerliven", "Primavera", "Viento"),
    ("Ahlteno", "Verano", "Ahlastef"), ("Brionar", "Verano", "Brikios"), ("Calerion", "Verano", "Cielo"), ("Medrintal", "Verano", "Talah"),
    ("Khaova", "Otoño", "Caos"), ("Lhirovel", "Otoño", "Nishraagran"), ("Gorat", "Otoño", "Mirudrel"), ("Tienel", "Otoño", "Pavrana"),
    ("Vastael", "Invierno", "Estático"), ("Dravaghar", "Invierno", "Desolación"), ("Mortalur", "Invierno", "Morteo"), ("Beatno", "Invierno", "Beatrix"),
];
pub const YEAR: i64 = 480;

/// Día absoluto a partir de año, mes (1-16) y día (1-30). El año 0 es válido.
pub fn to_day(y: i64, m: i64, d: i64) -> Res<i64> {
    if !(1..=16).contains(&m) || !(1..=30).contains(&d) { return err("Fecha no válida: hay 16 meses de 30 días."); }
    y.checked_mul(YEAR).map(|v| v + (m - 1) * 30 + d - 1).ok_or_else(|| "El año es demasiado grande.".into())
}
pub fn format_day(day: i64) -> String {
    let (y, r) = (day.div_euclid(YEAR), day.rem_euclid(YEAR));
    format!("{} de {}, año {y}", r % 30 + 1, MONTHS[(r / 30) as usize].0)
}

/// Aplica una propuesta como borrador o canon. Protegida contra doble aplicación.
pub fn accept(op: &Op, id: &str, status: &str, payload: Option<&Value>) -> Res<String> {
    if !["borrador", "canon", "rumor"].contains(&status) { return err("Estado no válido."); }
    let p = store::must(op.conn(), "proposals", id)?;
    if p["state"] != "pendiente" { return err("Esta propuesta ya se revisó."); }
    let mut row = payload.cloned().unwrap_or(p["payload_json"].clone());
    if !row.is_object() { return err("La propuesta no tiene datos válidos."); }
    row.as_object_mut().unwrap().remove("id");
    row["status"] = json!(status);
    row["section_id"] = p["section_id"].clone();
    let tbl = match p["kind"].as_str() { Some("entidad") => "entities", Some("evento") => "events", _ => "facts" };
    // Un personaje sacado de los documentos es de lore: no lleva hoja ni trama.
    if tbl == "entities" { row["lore"] = json!((p["origin"] == "documento" && row["kind"] == "personaje") as i64); }
    // Lo de los documentos es la misma ficha la acepte quien la acepte.
    if p["origin"] == "documento" { row["id"] = json!(crate::sync::stable("aplicada", id)); }
    let new = op.put(tbl, row)?;
    op.put("proposals", json!({"id": id, "state": "aceptada", "applied_id": new}))?;
    Ok(new)
}

/// Ramas visibles desde `branch`, con el último día heredado de cada antecesora.
fn lineage(conn: &Connection, branch: &str) -> Res<Vec<(String, Option<i64>)>> {
    let (mut out, mut cur, mut cap) = (vec![], Some(branch.to_string()), None::<i64>);
    while let Some(b) = cur {
        if out.iter().any(|(x, _)| *x == b) { return err("Las líneas temporales forman un ciclo."); }
        let row = store::must(conn, "branches", &b)?;
        out.push((b, cap));
        let d = row["diverge_day"].as_i64();
        cap = match (cap, d) { (Some(a), Some(b)) => Some(a.min(b)), (a, b) => a.or(b) };
        cur = row["parent_id"].as_str().map(String::from);
    }
    Ok(out)
}
/// Filtra filas con `branch_id` y `day` visibles en una rama y un instante.
/// Sin fecha significa «desde siempre».
pub fn visible(conn: &Connection, rows: Vec<Value>, branch: &str, at: Option<i64>) -> Res<Vec<Value>> {
    let l = lineage(conn, branch)?;
    Ok(rows.into_iter().filter(|r| {
        let Some((_, cap)) = l.iter().find(|(b, _)| r["branch_id"] == json!(b)) else { return false };
        let Some(d) = r["day"].as_i64() else { return true };
        cap.is_none_or(|c| d <= c) && at.is_none_or(|a| d <= a)
    }).collect())
}

/// ¿Qué sabe un personaje de un hecho en un momento dado, y por qué?
pub fn can_know(conn: &Connection, who: &str, fact: &str, at: Option<i64>, branch: &str) -> Res<Value> {
    knows(conn, who, fact, at, branch, &mut vec![])
}
fn name(conn: &Connection, id: &str) -> Res<String> {
    Ok(store::get(conn, "entities", id)?.and_then(|e| e["name"].as_str().map(String::from)).unwrap_or("alguien".into()))
}
fn knows(conn: &Connection, who: &str, fact: &str, at: Option<i64>, branch: &str, seen: &mut Vec<String>) -> Res<Value> {
    seen.push(who.into());
    let f = store::must(conn, "facts", fact)?;
    let me = name(conn, who)?;
    let rows = store::query(conn, "SELECT * FROM knowledge WHERE character_id=?1 AND fact_id=?2 ORDER BY day IS NOT NULL, day, created_at, rowid",
        &[who.to_string().into(), fact.to_string().into()])?;
    if let Some(k) = visible(conn, rows, branch, at)?.pop() {
        let state = k["state"].as_str().unwrap().to_string();
        let mut why = match state.as_str() { "sabe" => format!("{me} lo sabe"), "sospecha" => format!("{me} lo sospecha"),
            "cree_falso" => format!("{me} cree otra cosa"), _ => format!("{me} lo olvidó") };
        if let Some(t) = k["told_by_id"].as_str() { why += &format!(" porque se lo contó {}", name(conn, t)?); }
        if let Some(d) = k["day"].as_i64() { why += &format!(" desde el {}", format_day(d)); }
        let mut chain = vec![json!({"text": why, "how": k["how"], "belief": k["belief"]})];
        let mut warning = Value::Null;
        if let Some(t) = k["told_by_id"].as_str() {
            if !seen.iter().any(|s| s == t) {
                let up = knows(conn, t, fact, k["day"].as_i64().or(at), branch, seen)?;
                if up["state"] == "ignora" { warning = json!(format!("{} no podía contarlo: en ese momento no lo sabía.", name(conn, t)?)); }
                else if !up["warning"].is_null() { warning = up["warning"].clone(); }
                chain.extend(up["chain"].as_array().cloned().unwrap_or_default());
            }
        }
        return Ok(json!({"state": state, "chain": chain, "warning": warning, "knowledge_id": k["id"]}));
    }
    // Quien presencia un acontecimiento conoce los hechos que nacen de él.
    if let Some(ev) = f["event_id"].as_str() {
        let e = store::query(conn, "SELECT e.* FROM events e JOIN event_participants p ON p.event_id=e.id WHERE e.id=?1 AND p.entity_id=?2 AND e.status<>'descartado'",
            &[ev.to_string().into(), who.to_string().into()])?;
        if let Some(e) = visible(conn, e, branch, at)?.pop() {
            return Ok(json!({"state": "sabe", "chain": [{"text": format!("{me} estuvo presente en «{}»", e["title"].as_str().unwrap_or("")), "how": "", "belief": ""}], "warning": null}));
        }
    }
    Ok(json!({"state": "ignora", "chain": [{"text": format!("No consta que {me} haya podido saberlo"), "how": "", "belief": ""}], "warning": null}))
}

/// Todo lo que un personaje sabe, sospecha o cree en un momento dado.
pub fn known_facts(conn: &Connection, who: &str, at: Option<i64>, branch: &str) -> Res<Vec<Value>> {
    let mut out = vec![];
    for f in store::query(conn, "SELECT * FROM facts WHERE status<>'descartado' ORDER BY created_at", &[])? {
        let k = can_know(conn, who, f["id"].as_str().unwrap(), at, branch)?;
        out.push(json!({"fact": f, "knows": k}));
    }
    Ok(out)
}

/// Revisión determinista de una escena: quién usa información que no puede tener.
pub fn check_scene(conn: &Connection, id: &str) -> Res<Vec<Value>> {
    let s = store::must(conn, "scenes", id)?;
    let (day, branch) = (s["day"].as_i64(), s["branch_id"].as_str().unwrap());
    let mut out = vec![];
    let mut issue = |sev: &str, rule: &str, t: String| out.push(json!({"severity": sev, "rule": rule, "text": t}));
    let cast: Vec<String> = store::query(conn, "SELECT entity_id FROM scene_cast WHERE scene_id=?1", &[id.to_string().into()])?.iter().map(|r| r["entity_id"].as_str().unwrap().into()).collect();
    for u in store::query(conn, "SELECT * FROM scene_facts WHERE scene_id=?1", &[id.to_string().into()])? {
        let (w, f) = (u["entity_id"].as_str().unwrap(), u["fact_id"].as_str().unwrap());
        let (n, st) = (name(conn, w)?, store::must(conn, "facts", f)?["statement"].as_str().unwrap().to_string());
        let k = can_know(conn, w, f, day, branch)?;
        match k["state"].as_str().unwrap() {
            "ignora" => issue("alta", "conocimiento", format!("{n} usa «{st}», pero no consta que pueda saberlo en ese momento.")),
            "olvido" => issue("media", "conocimiento", format!("{n} usa «{st}», pero lo había olvidado.")),
            "sospecha" => issue("baja", "conocimiento", format!("{n} solo sospecha «{st}»; no debería afirmarlo con seguridad.")),
            "cree_falso" => issue("media", "conocimiento", format!("{n} cree algo distinto sobre «{st}».")),
            _ => if let Some(w) = k["warning"].as_str() { issue("media", "origen", format!("{n} sabe «{st}», pero su fuente falla: {w}")) },
        }
        if !cast.iter().any(|c| c == w) { issue("media", "reparto", format!("{n} usa información en la escena, pero no está en el reparto.")); }
    }
    // Alguien del reparto muerto antes de la escena.
    if let Some(d) = day {
        for c in &cast {
            let deaths = store::query(conn, "SELECT e.* FROM events e JOIN event_participants p ON p.event_id=e.id WHERE p.entity_id=?1 AND p.role='muere' AND e.status<>'descartado' AND e.day IS NOT NULL AND e.day<?2",
                &[c.clone().into(), d.into()])?;
            for e in visible(conn, deaths, branch, day)? {
                issue("alta", "cronología", format!("{} aparece en la escena, pero murió en «{}» ({}).", name(conn, c)?, e["title"].as_str().unwrap(), format_day(e["day"].as_i64().unwrap())));
            }
        }
    }
    // Personajes nombrados en el texto que no figuran en el reparto.
    let text = s["content"].as_str().unwrap();
    for e in store::query(conn, "SELECT id,name FROM entities WHERE kind='personaje' AND status<>'descartado'", &[])? {
        let n = e["name"].as_str().unwrap();
        if !cast.iter().any(|c| e["id"] == json!(c)) && text.split(|c: char| !c.is_alphanumeric()).any(|w| w == n) {
            issue("baja", "reparto", format!("El texto nombra a {n}, que no está en el reparto."));
        }
    }
    Ok(out)
}

pub fn search(conn: &Connection, q: &str, limit: i64) -> Res<Vec<Value>> {
    let terms: Vec<String> = q.split(|c: char| !c.is_alphanumeric()).filter(|t| !t.is_empty()).map(|t| format!("\"{t}\"*")).collect();
    if terms.is_empty() { return Ok(vec![]); }
    store::query(conn, "SELECT s.tbl, s.ref, s.title, snippet(search,3,'','','…',18) AS snippet, \
        (SELECT d.title FROM sections x JOIN documents d ON d.id=x.document_id WHERE s.tbl='sections' AND x.id=s.ref) AS document, \
        (SELECT x.document_id FROM sections x WHERE s.tbl='sections' AND x.id=s.ref) AS document_id \
        FROM search s WHERE search MATCH ?1 ORDER BY bm25(search,0,0,8,1) + CASE s.tbl WHEN 'entities' THEN -4 ELSE 0 END LIMIT ?2",
        &[terms.join(" ").into(), limit.into()])
}
