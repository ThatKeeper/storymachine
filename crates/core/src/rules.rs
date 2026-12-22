//! Reglas editables y hojas de personaje de Arkenadia.
use crate::{docs::STATS, err, store::{self, Op}, Res};
use rusqlite::Connection;
use serde_json::{json, Map, Value};

const DEFAULT: &str = include_str!("../../../contenido/reglas/arkenadia.json");
pub const ID: &str = "arkenadia";

pub fn seed(op: &Op) -> Res<()> {
    let d: Value = serde_json::from_str(DEFAULT)?;
    op.put("rulesets", json!({"id": ID, "name": "Arkenadia", "definition_json": d, "original_json": d}))?;
    Ok(())
}
pub fn current(conn: &Connection) -> Res<Value> { Ok(store::must(conn, "rulesets", ID)?["definition_json"].clone()) }

/// Guarda las reglas tras comprobar que conservan la forma que el motor necesita.
pub fn save(op: &Op, def: &Value) -> Res<()> {
    let base: Value = serde_json::from_str(DEFAULT)?;
    check(&base, def, "reglas")?;
    for (p, min) in [("/personaje/vida_por_constitucion", 1), ("/personaje/stat_inicial", 1), ("/personaje/stat_maximo", 1),
        ("/personaje/niveles_por_clase_principal", 1), ("/desafio/dado", 2), ("/desafio/puntos_por_modificador", 1), ("/combate/limite_metros", 1), ("/combate/caido/fraccion_cura", 1)] {
        if def.pointer(p).and_then(Value::as_i64).is_none_or(|v| v < min) { return err(format!("«{}» debe ser un entero de {min} o más.", p[1..].replace('/', " / "))); }
    }
    let f = def.pointer("/combate/critico_fraccion").and_then(Value::as_f64).unwrap_or(0.0);
    if !(0.0..=1.0).contains(&f) { return err("La fracción de crítico debe estar entre 0 y 1."); }
    op.put("rulesets", json!({"id": ID, "definition_json": def}))?;
    Ok(())
}
/// Todo campo del modelo debe seguir existiendo con el mismo tipo; se pueden añadir campos nuevos.
/// Los tipos de daño y las habilidades son listas abiertas: se pueden quitar o crear.
fn check(base: &Value, v: &Value, path: &str) -> Res<()> {
    let open = path.ends_with("tipos_de_dano") || path.ends_with("habilidades") || path.ends_with("dificultades") || path.ends_with("escapar");
    match (base, v) {
        (Value::Object(b), Value::Object(o)) => {
            if !open { for (k, x) in b { match o.get(k) { Some(y) => check(x, y, &format!("{path} / {k}"))?, None => return err(format!("Falta «{path} / {k}».")) } } }
            Ok(())
        }
        (Value::Number(_), Value::Number(_)) | (Value::String(_), Value::String(_)) | (Value::Bool(_), Value::Bool(_)) | (Value::Array(_), Value::Array(_)) => Ok(()),
        _ => err(format!("«{path}» tiene un tipo de dato incorrecto.")),
    }
}

fn stat_map(v: &Value) -> Map<String, Value> { v.as_object().cloned().unwrap_or_default() }
fn n(v: &Value, k: &str) -> i64 { v[k].as_i64().unwrap_or(0) }

/// Hoja completa: totales, vida, puntos, avisos y tiers disponibles.
/// Los avisos informan; nunca impiden guardar (decisión D-08).
pub fn sheet(conn: &Connection, id: &str) -> Res<Value> {
    let s = store::must(conn, "sheets", id)?;
    let r = current(conn)?;
    let p = &r["personaje"];
    let owned = store::query(conn, "SELECT st.id AS link_id, st.level, t.*, c.name AS class_name, c.base FROM sheet_tiers st JOIN class_tiers t ON t.id=st.tier_id JOIN classes c ON c.id=t.class_id WHERE st.sheet_id=?1 ORDER BY st.level, c.base DESC, c.name, t.tier", &[id.to_string().into()])?;
    let base = &s["stats_json"];
    let genes = s["genes_json"].as_array().cloned().unwrap_or_default();
    let (mut class_b, mut gene_b, mut bonus, mut total, mut warnings) = (Map::new(), Map::new(), Map::new(), Map::new(), vec![]);
    let max = n(p, "stat_maximo");
    let with_bonus = p["maximo_incluye_bonos"].as_bool().unwrap_or(false);
    let mut spent = 0;
    for st in STATS {
        let cb: i64 = owned.iter().map(|t| n(&t["bonuses_json"], st)).sum();
        let gb: i64 = genes.iter().map(|g| n(&g["bonuses"], st)).sum();
        let mut t = n(base, st) + cb + gb + n(&s["race_json"], st) + n(&s["bonuses_json"], st);
        if with_bonus && t > max { t = max; }
        if n(base, st) > max { warnings.push(format!("{st} base ({}) supera el máximo de {max}.", n(base, st))); }
        if n(base, st) < 1 { warnings.push(format!("{st} no puede ser menor que 1.")); }
        spent += n(base, st) - n(p, "stat_inicial");
        // El dado es la base, que solo crece con los puntos de nivel; lo demás se suma aparte (1d5+3).
        bonus.insert(st.into(), json!(t - n(base, st)));
        class_b.insert(st.into(), json!(cb));
        gene_b.insert(st.into(), json!(gb));
        total.insert(st.into(), json!(t));
    }
    let level = n(&s, "level");
    let points = level * n(p, "puntos_por_nivel");
    if spent > points { warnings.push(format!("Has repartido {spent} puntos y el nivel {level} da {points}.")); }
    if level > n(p, "nivel_maximo") { warnings.push(format!("El nivel supera el máximo normal ({}).", n(p, "nivel_maximo"))); }
    // Requisitos: se miden con estadísticas base, como indican los documentos.
    let has = |cid: &Value, t: i64| owned.iter().any(|o| o["class_id"] == *cid && n(o, "tier") == t);
    let missing = |t: &Value| -> Vec<String> {
        stat_map(&t["requirements_json"]).iter().filter(|(k, v)| n(base, k) < v.as_i64().unwrap_or(0)).map(|(k, v)| format!("{v} {k}")).collect()
    };
    for t in &owned {
        let m = missing(t);
        let nm = format!("{} · {}", t["class_name"].as_str().unwrap(), t["name"].as_str().unwrap());
        if !m.is_empty() { warnings.push(format!("{nm}: falta {}.", m.join(" y "))); }
        if n(t, "tier") > 1 && !has(&t["class_id"], n(t, "tier") - 1) { warnings.push(format!("{nm}: falta el tier anterior.")); }
    }
    let picks = owned.iter().filter(|t| !(n(t, "level") == 0 && n(t, "tier") == 0)).count() as i64;
    if picks > level { warnings.push(format!("Hay {picks} mejoras de clase y el nivel {level} permite {level}.")); }
    let mains = owned.iter().filter(|t| n(t, "tier") == 0 && n(t, "base") == 1).count() as i64;
    let allowed = 1 + level / n(p, "niveles_por_clase_principal").max(1);
    if mains > allowed { warnings.push(format!("Tienes {mains} clases principales y el nivel {level} permite {allowed}.")); }
    let mut available = vec![];
    for t in store::query(conn, "SELECT t.*, c.name AS class_name, c.base, c.stats_json FROM class_tiers t JOIN classes c ON c.id=t.class_id ORDER BY c.base DESC, c.name, t.tier", &[])? {
        let k = n(&t, "tier");
        if has(&t["class_id"], k) || (k > 0 && !has(&t["class_id"], k - 1)) { continue; }
        // La entrada en una subclase exige lo mismo que su primer tier.
        let mut m = missing(&t);
        if k == 0 && n(&t, "base") == 0 {
            if let Some(t1) = store::query(conn, "SELECT * FROM class_tiers WHERE class_id=?1 AND tier=1", &[t["class_id"].as_str().unwrap().to_string().into()])?.pop() { m = missing(&t1); }
        }
        available.push(json!({"tier": t, "missing": m}));
    }
    let xp = n(&s, "xp");
    let xp_level = p["experiencia"].as_array().map(|a| a.iter().filter(|x| x.as_i64().unwrap_or(i64::MAX) <= xp).count() as i64 - 1).unwrap_or(0).max(0);
    // Un rasgo puede cambiar cuánta vida da cada punto de Constitución (Inestabilidad Morfológica).
    let life = genes.iter().filter_map(|g| g["life"].as_i64()).min().unwrap_or(n(p, "vida_por_constitucion"));
    let hp = n(&json!(total), "Constitución") * life;
    if hp < 1 { warnings.push(format!("Constitución queda en {}: así no tiene vida.", n(&json!(total), "Constitución"))); }
    Ok(json!({"sheet": s, "owned": owned, "class_bonus": class_b, "gene_bonus": gene_b, "bonus": bonus, "total": total, "points": points, "spent": spent,
        "hp": hp, "xp_level": xp_level,
        "next_xp": p["experiencia"][(level + 1) as usize], "warnings": warnings, "available": available}))
}
pub fn new_sheet(op: &Op, character: &str) -> Res<String> {
    let start = current(op.conn())?["personaje"]["stat_inicial"].clone();
    let stats: Map<String, Value> = STATS.iter().map(|s| (s.to_string(), start.clone())).collect();
    op.put("sheets", json!({"character_id": character, "stats_json": stats}))
}

/// Crea un personaje completo según la ficha: persona, perfil, hoja, clase inicial y origen de su trama.
/// Es una sola operación, así que se deshace de una vez.
pub fn new_character(op: &Op, a: &Value) -> Res<String> {
    let t = |k: &str| a[k].as_str().unwrap_or("").trim().to_string();
    let name = t("name");
    if name.is_empty() { return err("Escribe el nombre del personaje."); }
    let id = op.put("entities", json!({"kind": "personaje", "name": name, "summary": t("summary")}))?;
    let mut profile = json!({"character_id": id});
    for k in ["race", "age", "occupation", "personality", "biography"] { profile[k] = json!(t(k)); }
    op.put("profiles", profile)?;
    let sheet = new_sheet(op, &id)?;
    let mut row = json!({"id": sheet});
    for k in ["race_json", "genes_json"] { if !a[k].is_null() { row[k] = a[k].clone(); } }
    op.put("sheets", row)?;
    if let Some(class) = a["class_id"].as_str().filter(|x| !x.is_empty()) {
        let Some(tier) = store::list(op.conn(), "class_tiers", &json!({"class_id": class, "tier": 0}), None)?.pop() else { return err("Esa clase no tiene pasiva inicial.") };
        op.put("sheet_tiers", json!({"sheet_id": sheet, "tier_id": tier["id"], "level": 0}))?;
    }
    if !t("image").is_empty() { op.put("portraits", json!({"character_id": id, "image": t("image")}))?; }
    op.put("blocks", json!({"character_id": id, "kind": "origen", "state": "ocurrido", "title": format!("Origen de {name}")}))?;
    Ok(id)
}
