//! Documentos: importación sin alterar el original y carga inicial de Arkenadia.
use crate::{err, store::{self, Op}, text, Res};
use include_dir::{include_dir, Dir};
use regex::Regex;
use rusqlite::Connection;
use serde_json::{json, Map, Value};
use sha2::{Digest, Sha256};

static CONTENT: Dir = include_dir!("$CARGO_MANIFEST_DIR/../../contenido/documentos");
const MAX_BYTES: usize = 8 * 1024 * 1024;
pub const STATS: [&str; 6] = ["Fuerza", "Constitución", "Inteligencia", "Arcano", "Carisma", "Destreza"];

fn hash(s: &str) -> String { Sha256::digest(s.as_bytes()).iter().map(|b| format!("{b:02x}")).collect() }

/// Importa un documento. Mismo contenido: no hace nada. Contenido distinto: nueva versión.
pub fn import(op: &Op, path: &str, content: &str) -> Res<(String, &'static str)> {
    if content.len() > MAX_BYTES { return err("El archivo supera los 8 MB."); }
    if content.contains('\0') { return err("El archivo no es de texto."); }
    let h = hash(content);
    let prev = store::query(op.conn(), "SELECT id,hash,version FROM documents WHERE path=?1", &[path.to_string().into()])?.pop();
    if let Some(p) = &prev { if p["hash"] == json!(h) { return Ok((p["id"].as_str().unwrap().into(), "igual")); } }
    let title = path.rsplit(['/', '\\']).next().unwrap().trim_end_matches(".md").trim_end_matches(".txt").to_string();
    let doc_type = Regex::new(r"(?m)^tipo:\s*(\w+)")?.captures(&content.chars().take(400).collect::<String>())
        .map(|c| c[1].to_string()).unwrap_or("referencia".into());
    let mut row = json!({"title": title, "path": path, "doc_type": doc_type, "content": content, "hash": h});
    if let Some(p) = &prev { row["id"] = p["id"].clone(); row["version"] = json!(p["version"].as_i64().unwrap() + 1); }
    let id = op.put("documents", row)?;
    // Las secciones con el mismo título y posición conservan su identidad para no romper las referencias.
    let mut old = store::list(op.conn(), "sections", &json!({"document_id": id}), Some("ordinal"))?;
    for (i, s) in text::sections(&title, content).into_iter().enumerate() {
        let mut r = json!({"document_id": id, "ordinal": i, "heading": s.heading, "level": s.level, "line_start": s.line, "body": s.body});
        if let Some(p) = old.iter().position(|o| o["heading"] == r["heading"]) { r["id"] = old.remove(p)["id"].clone(); }
        op.put("sections", r)?;
    }
    for o in old { op.del("sections", o["id"].as_str().unwrap())?; }
    Ok((id, if prev.is_some() { "actualizado" } else { "nuevo" }))
}

/// Versión del contenido incluido. Al subirla, los mundos ya creados reciben los documentos nuevos.
const EDITION: i64 = 2;

/// Primera apertura: importa los documentos de Arkenadia, las clases y las propuestas.
/// En un mundo de una edición anterior solo añade los documentos que le faltan, sin tocar los demás.
pub fn seed(conn: &mut Connection) -> Res<bool> {
    let had = store::meta_get(conn, "semilla")?;
    if had.as_ref().is_some_and(|m| m["version"].as_i64().unwrap_or(1) >= EDITION) { return Ok(false); }
    let op = Op::begin(conn, "Carga inicial de Arkenadia")?;
    let mut files = vec![];
    collect(&CONTENT, &mut files);
    files.sort_by_key(|f| f.0.clone());
    if had.is_some() {
        let have = store::query(op.conn(), "SELECT path FROM documents", &[])?;
        files.retain(|(p, _)| NEW_IN_2.iter().any(|d| p.starts_with(d)) && !have.iter().any(|h| h["path"] == json!(p)));
    }
    for (p, c) in &files { import(&op, p, c)?; }
    if had.is_none() {
        for (p, c) in &files { if p.contains("Clases/") || p.starts_with("Anexos/") { classes(&op, c)?; } }
        crate::rules::seed(&op)?;
        proposals(&op)?;
    }
    // La carga inicial es el punto de partida: no se ofrece como algo que deshacer.
    op.conn().execute("DELETE FROM audit WHERE op_id=?1", [&op.id])?;
    store::meta_set(op.conn(), "semilla", &json!({"version": EDITION, "fecha": store::now(), "nuevo": had.is_none()}))?;
    op.conn().execute("DELETE FROM meta WHERE key='ids'", [])?;
    op.commit()?;
    Ok(true)
}
const NEW_IN_2: [&str; 3] = ["Sistemas/Razas/", "Sistemas/Bestiario/", "Sistemas/Genetica/"];
fn collect(d: &'static Dir, out: &mut Vec<(String, &'static str)>) {
    for f in d.files() {
        if let Some(c) = f.contents_utf8() { out.push((f.path().to_string_lossy().replace('\\', "/"), c)); }
    }
    for s in d.dirs() { collect(s, out); }
}

fn fold(s: &str) -> String {
    use unicode_normalization::UnicodeNormalization;
    s.nfd().filter(|c| !('\u{300}'..='\u{36f}').contains(c)).collect::<String>().to_lowercase()
}
/// Reconoce una estadística aunque venga sin acento o en mayúsculas.
pub fn stat(s: &str) -> Option<&'static str> { STATS.into_iter().find(|x| fold(x) == fold(s.trim())) }

fn title_case(s: &str) -> String {
    s.split(' ').map(|w| {
        let l = w.to_lowercase();
        if ["de", "del", "la", "el", "los", "las", "en", "y", "a"].contains(&l.as_str()) { return l; }
        if w.chars().all(|c| "IVX".contains(c)) { return w.into(); }
        let mut c = l.chars();
        c.next().map(|f| f.to_uppercase().collect::<String>() + c.as_str()).unwrap_or_default()
    }).collect::<Vec<_>>().join(" ")
}

/// Extrae las clases y sus tiers de los documentos, conservando el texto íntegro.
fn classes(op: &Op, src: &str) -> Res<()> {
    let head = Regex::new(r"^#\s*([^—–-]+?)\s*[—–-]\s*([^|]+?)(?:\s*\|\s*(.+?))?$")?;
    let tier = Regex::new(r"^##\s*⟢\s*(?:TIER (\d+):\s*(.+)|PASIVA DE CLASE.*)$")?;
    let req = Regex::new(r"(\d+)\s+(\p{L}+)")?;
    let act = Regex::new(r"(?i)Acción (Regular|Menor|Defensiva|Mayor)")?;
    let cd = Regex::new(r"(?i)CD:?\s*(\d+)")?;
    let bonus = Regex::new(r"\+(\d+) (\p{L}+)")?;
    let mut class: Option<String> = None;
    let mut cur: Option<(i64, String, Vec<String>)> = None;
    let mut desc: Vec<String> = vec![];
    let flush = |class: &Option<String>, cur: &mut Option<(i64, String, Vec<String>)>| -> Res<()> {
        let (Some(cid), Some((n, name, lines))) = (class, cur.take()) else { return Ok(()) };
        let mut reqs = Map::new();
        for l in lines.iter().filter(|l| l.starts_with("Requisitos")) {
            for c in req.captures_iter(l) { if let Some(s) = stat(&c[2]) { reqs.insert(s.into(), json!(c[1].parse::<i64>()?)); } }
        }
        let body = lines.iter().filter(|l| !l.starts_with("Requisitos") && !l.starts_with('#') && !l.is_empty()).cloned().collect::<Vec<_>>().join("\n");
        let mut bon = Map::new();
        // Los tiers «Bono» suman estadísticas permanentes, escritas de dos formas distintas.
        for l in body.lines().filter(|_| name.to_uppercase().starts_with("BONO")) {
            for c in bonus.captures_iter(l) { if let Some(s) = stat(&c[2]) { bon.insert(s.into(), json!(c[1].parse::<i64>()?)); } }
        }
        // Decisión D-07: «Acción Mayor» es la misma que «Acción Regular». El texto original se conserva.
        let action = act.captures(&body).map(|c| match c[1].to_lowercase().as_str() { "mayor" | "regular" => "Regular", "menor" => "Menor", _ => "Defensiva" }).unwrap_or("");
        let cooldown = cd.captures(&body).and_then(|c| c[1].parse::<i64>().ok());
        let kind = if n == 0 { "pasiva" } else if bon.is_empty() { "habilidad" } else { "bono" };
        // «Bono de clase II» o «Habilidad» no dicen nada: se usa el nombre propio que da el texto.
        let generic = ["BONO", "HABILIDAD", "PASIVA DE CLASE"].iter().any(|g| name.to_uppercase().starts_with(g));
        let own = body.lines().next().and_then(|l| l.strip_suffix(':')).filter(|l| generic && l.chars().count() < 60).map(String::from);
        let mut row = json!({"class_id": cid, "tier": n, "name": own.unwrap_or_else(|| title_case(&name)), "kind": kind, "requirements_json": reqs,
            "body": body, "action": action, "cooldown": cooldown, "bonuses_json": bon});
        row["original_json"] = row.clone();
        op.put("class_tiers", row)?;
        Ok(())
    };
    for raw in src.lines() {
        let l = text::clean_line(raw);
        if let Some(c) = head.captures(&l).filter(|c| !l.starts_with("##") && stat(&c[2]).is_some()) {
            flush(&class, &mut cur)?;
            let name = title_case(&c[1]);
            let s1 = stat(&c[2]).unwrap();
            let stats = match c.get(3).and_then(|m| stat(m.as_str())) { Some(s2) => vec![s1, s2], None => vec![s1] };
            let found = store::query(op.conn(), "SELECT id FROM classes WHERE name=?1", &[name.clone().into()])?.pop();
            class = Some(match found {
                Some(f) => f["id"].as_str().unwrap().into(),
                None => op.put("classes", json!({"name": name, "stats_json": stats, "base": stats.len() == 1}))?,
            });
            desc.clear();
        } else if let Some(c) = tier.captures(&l) {
            flush(&class, &mut cur)?;
            if !desc.is_empty() { op.put("classes", json!({"id": class, "description": desc.join("\n")}))?; desc.clear(); }
            cur = Some(match c.get(1) { Some(n) => (n.as_str().parse()?, c[2].into(), vec![]), None => (0, "Pasiva de clase".into(), vec![]) });
        } else if let Some(c) = &mut cur { c.2.push(l) }
        else if class.is_some() && !l.is_empty() && !l.starts_with('#') { desc.push(l) }
    }
    flush(&class, &mut cur)
}

/// Lee el resumen del lore y prepara propuestas y contradicciones, sin aplicar nada al mundo.
fn proposals(op: &Op) -> Res<()> {
    let secs = store::query(op.conn(), "SELECT s.id,s.heading,s.body FROM sections s JOIN documents d ON d.id=s.document_id WHERE d.title='Resumen del lore' ORDER BY s.ordinal", &[])?;
    let content: String = op.conn().query_row("SELECT content FROM documents WHERE title='Resumen del lore'", [], |r| r.get(0))?;
    let sec = |starts: &str| secs.iter().find(|s| s["heading"].as_str().unwrap().starts_with(starts)).map(|s| s["id"].clone()).unwrap_or(Value::Null);
    let bold = Regex::new(r"\*\*(.+?)\*\*")?;
    let item = Regex::new(r"^- \*\*(.+?)\*\*:?\s*(?:,\s*)?(.*)$")?;
    let num = Regex::new(r"^(\d+)\. (.*)$")?;
    let mut h2 = String::new();
    let mut h3 = String::new();
    let mut n = 0;
    let mut seen: Vec<String> = vec![];
    let mut entity = |kind: &str, name: &str, summary: &str, section: Value| -> Res<()> {
        let name = text::clean_line(name).replace(['«', '»'], "").trim_matches([':', ' ', '.']).to_string();
        // «Aión / Aion» o «Vida (Amia / Silvaren)»: el primer nombre manda y el resto son alias.
        let (name, aliases) = if name.contains("Pilar de Ardu") { (name, vec![]) } else {
            let parts: Vec<String> = name.split(['/', '(', ')']).map(|x| x.trim().to_string()).filter(|x| !x.is_empty()).collect();
            (parts.first().cloned().unwrap_or_default(), parts[1.min(parts.len())..].to_vec())
        };
        if seen.contains(&name) || name.is_empty() { return Ok(()); }
        seen.push(name.clone());
        n += 1;
        let mut summary = text::clean_line(summary).trim_start_matches(['—', '.', ' ']).to_string();
        if let Some(f) = summary.chars().next() { summary.replace_range(..f.len_utf8(), &f.to_uppercase().to_string()); }
        op.put("proposals", json!({"kind": "entidad", "title": name, "origin": "documento", "ordinal": n, "section_id": section,
            "payload_json": {"kind": kind, "name": name, "summary": summary, "aliases_json": aliases},
            "rationale": "Aparece en el resumen del lore."}))?;
        Ok(())
    };
    let mut events = vec![];
    let mut contradictions = vec![];
    for l in content.lines() {
        if let Some(h) = l.strip_prefix("## ") { h2 = h.into(); h3.clear(); continue; }
        if let Some(h) = l.strip_prefix("### ") { h3 = h.into(); continue; }
        let cells: Vec<&str> = l.trim().trim_matches('|').split('|').map(str::trim).collect();
        let names = |s: &str| bold.captures(s).map(|c| c[1].to_string());
        if h2.starts_with("4. ") && l.starts_with('|') && cells.len() == 4 {
            if let Some(nm) = names(cells[0]) { entity("deidad", &nm, &format!("{}. {} Tras la guerra: {}", cells[1], cells[2], cells[3]), sec("4. Los Biday"))?; }
        } else if h2.starts_with("7. ") && l.starts_with('|') {
            if let Some(nm) = names(cells[0]) { entity("faccion", &format!("Númenes {nm}"), &cells[1..].join(". "), sec("7. La Anomalía"))?; }
        } else if h2.starts_with("8. ") {
            if h3.is_empty() { continue; }
            let region = h3.split(['→', '(']).next().unwrap().trim().to_string();
            if region != "Otros lugares" && !region.is_empty() { 
                let first = content.split(&format!("### {h3}")).nth(1).and_then(|x| x.lines().find(|l| l.starts_with("- "))).unwrap_or("");
                entity("lugar", &region, first.trim_start_matches("- ").trim_start_matches(&format!("**{region}**")).trim_start_matches(':'), sec(&h3))?;
            }
            if let Some(c) = item.captures(l.trim_start()) {
                let kind = if ["Vargus", "Thangument"].iter().any(|x| c[1].contains(x)) { "personaje" }
                    else if ["Iglesia", "Códices", "Pureza"].iter().any(|x| c[1].contains(x)) { "faccion" } else { "lugar" };
                if c[1].contains("Tres cultos") || c[1].contains("Inframortis") { continue; }
                if let Some(second) = c[2].strip_prefix("y ").and_then(names) {
                    let rest = c[2].split(':').nth(1).unwrap_or("");
                    entity(kind, &c[1], rest, sec(&h3))?;
                    entity(kind, &second, rest, sec(&h3))?;
                    continue;
                }
                entity(kind, c[1].split(',').next().unwrap(), &c[2], sec(&h3))?;
            }
        } else if h2.starts_with("9. ") && l.starts_with('|') {
            if let Some(nm) = names(cells[0]) { entity("lugar", &format!("{} (Pilar de Ardu)", nm), &cells[1..].join(". "), sec("El Registro"))?; }
        } else if h2.starts_with("10. ") {
            if let Some(c) = item.captures(l) {
                let rest = c[2].strip_prefix("y ").and_then(|r| names(r).map(|n| (n, r.split(':').nth(1).unwrap_or(""))));
                if let Some((second, d)) = rest { entity("personaje", &c[1], d, sec("10. Figuras"))?; entity("personaje", &second, d, sec("10. Figuras"))?; }
                else { entity("personaje", c[1].split(',').next().unwrap(), &c[2], sec("10. Figuras"))?; }
            }
        } else if h2.starts_with("2. ") {
            if let Some(c) = item.captures(l) {
                let nm = &c[1];
                let kind = match () {
                    _ if nm.contains("Aión") => "deidad", _ if nm.starts_with("Arkenadia") => "lugar",
                    _ if ["Parcas", "Cronolith", "Gemarín", "Karníferos", "Primordiales", "Hijos"].iter().any(|x| nm.contains(x)) => "pueblo",
                    _ => "concepto",
                };
                if !["Biday", "D.A.", "Númenes"].contains(&nm) { entity(kind, nm, &c[2], sec("2. Glosario"))?; }
            }
        } else if h2.starts_with("5. ") {
            if let Some(c) = num.captures(l) { events.push((c[1].parse::<i64>()?, text::clean_line(&c[2]))); }
        } else if h2.starts_with("12. ") && h3.starts_with("A)") {
            if let Some(c) = num.captures(l) {
                let t = names(&c[2]).unwrap_or_default();
                let d = bold.replacen(&c[2], 1, "").trim_start_matches([':', '.', ' ']).to_string();
                contradictions.push((c[1].parse::<i64>()?, text::clean_line(&t).trim_end_matches(['.', ':']).to_string(), text::clean_line(&d)));
            }
        }
    }
    let s = sec("5. Cronología");
    for (i, t) in events {
        let title = t.split([':', '.']).next().unwrap().trim().to_string();
        op.put("proposals", json!({"kind": "evento", "title": title, "origin": "documento", "ordinal": 1000 + i, "section_id": s,
            "payload_json": {"title": title, "description": t, "sort_key": i, "date_label": "Fecha sin definir"},
            "rationale": "Orden aproximado según el resumen del lore; las fechas exactas siguen en conflicto."}))?;
    }
    let s = sec("A) Contradicciones");
    for (i, t, d) in contradictions {
        op.put("contradictions", json!({"ordinal": i, "title": t, "detail": d, "section_id": s}))?;
    }
    Ok(())
}
