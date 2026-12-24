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

/// Niveles en los que se puede tomar una clase principal: 0, 5, 10, 15 y 20 con las reglas de serie.
fn main_levels(p: &Value) -> Vec<i64> { (0..=n(p, "nivel_maximo")).step_by(n(p, "niveles_por_clase_principal").max(1) as usize).collect() }
fn listed(v: &[i64]) -> String {
    let t: Vec<String> = v.iter().map(|x| x.to_string()).collect();
    match t.split_last() { Some((l, r)) if !r.is_empty() => format!("{} y {l}", r.join(", ")), _ => t.concat() }
}
/// La primera estadística de una subclase es la de su clase principal: Clérigo (Carisma | Arcano) es de Interprete.
const PARENT: &str = "SELECT b.id, b.name FROM classes b WHERE b.base=1 AND json_extract(b.stats_json,'$[0]')=json_extract((SELECT stats_json FROM classes WHERE id=?1),'$[0]')";

/// Dos reglas del autor que sí impiden guardar (D-22): cuándo se toma una clase principal y qué subclases le tocan.
pub fn can_take(conn: &Connection, row: &Value) -> Res<()> {
    let mut r = row.clone();
    if let Some(id) = row["id"].as_str() { if let Ok(old) = store::must(conn, "sheet_tiers", id) { for k in ["sheet_id", "tier_id", "level"] { if r[k].is_null() { r[k] = old[k].clone(); } } } }
    let (sheet, tier) = (r["sheet_id"].as_str().unwrap_or("").to_string(), store::must(conn, "class_tiers", r["tier_id"].as_str().unwrap_or(""))?);
    let class = store::must(conn, "classes", tier["class_id"].as_str().unwrap_or(""))?;
    let (level, name, me) = (n(&r, "level"), class["name"].as_str().unwrap_or(""), r["id"].as_str().unwrap_or("").to_string());
    if n(&class, "base") == 1 {
        if n(&tier, "tier") != 0 { return Ok(()); }
        let at = main_levels(&current(conn)?["personaje"]);
        if !at.contains(&level) { return err(format!("Las clases principales solo se toman en los niveles {}.", listed(&at))); }
        let other = store::query(conn, "SELECT c.name FROM sheet_tiers st JOIN class_tiers t ON t.id=st.tier_id JOIN classes c ON c.id=t.class_id WHERE st.sheet_id=?1 AND st.level=?2 AND st.id<>?3 AND t.tier=0 AND c.base=1", &[sheet.into(), level.into(), me.into()])?;
        if let Some(o) = other.first() { return err(format!("En el nivel {level} ya tomó {}. Quítala antes de elegir otra clase principal.", o["name"].as_str().unwrap_or(""))); }
        return Ok(());
    }
    let Some(main) = store::query(conn, PARENT, &[class["id"].as_str().unwrap_or("").to_string().into()])?.pop() else { return Ok(()) };
    let has = store::query(conn, "SELECT st.id FROM sheet_tiers st JOIN class_tiers t ON t.id=st.tier_id WHERE st.sheet_id=?1 AND t.class_id=?2 AND t.tier=0 AND st.level<=?3", &[sheet.into(), main["id"].as_str().unwrap_or("").to_string().into(), level.into()])?;
    if has.is_empty() { return err(format!("{name} es subclase de {0}: antes hay que tener {0}.", main["name"].as_str().unwrap_or(""))); }
    Ok(())
}

/// Hoja completa: totales, vida, puntos, avisos y tiers disponibles.
/// Los avisos informan; nunca impiden guardar (decisión D-08).
pub fn sheet(conn: &Connection, id: &str) -> Res<Value> { sheet_of(conn, store::must(conn, "sheets", id)?) }
/// La misma hoja llevando puestas solo esas piezas, sin guardar nada: para probar otro equipo.
pub fn sheet_with(conn: &Connection, id: &str, on: &[&str]) -> Res<Value> {
    let mut s = store::must(conn, "sheets", id)?;
    for g in s["gear_json"].as_array_mut().into_iter().flatten() { g["on"] = json!(g["id"].as_str().is_some_and(|x| on.contains(&x))); }
    sheet_of(conn, s)
}
fn sheet_of(conn: &Connection, s: Value) -> Res<Value> {
    let id = s["id"].as_str().unwrap_or("").to_string();
    let id = id.as_str();
    let r = current(conn)?;
    let p = &r["personaje"];
    let owned = store::query(conn, "SELECT st.id AS link_id, st.level, t.*, c.name AS class_name, c.base FROM sheet_tiers st JOIN class_tiers t ON t.id=st.tier_id JOIN classes c ON c.id=t.class_id WHERE st.sheet_id=?1 ORDER BY st.level, c.base DESC, c.name, t.tier", &[id.to_string().into()])?;
    let base = &s["stats_json"];
    let genes = s["genes_json"].as_array().cloned().unwrap_or_default();
    let (mut class_b, mut gene_b, mut item_b, mut bonus, mut total, mut warnings) = (Map::new(), Map::new(), Map::new(), Map::new(), Map::new(), vec![]);
    // Solo cuenta lo que lleva puesto.
    let worn: Vec<Value> = s["items_json"].as_array().into_iter().flatten().filter(|i| i["on"] == true).cloned().collect();
    let gear: Vec<Value> = s["gear_json"].as_array().into_iter().flatten().filter(|i| i["on"] == true).cloned().collect();
    let (mut gear_b, mut dice, mut class_d) = (Map::new(), Map::new(), Map::new());
    let always = passives(&owned, base);
    let max = n(p, "stat_maximo");
    let with_bonus = p["maximo_incluye_bonos"].as_bool().unwrap_or(false);
    let mut spent = 0;
    for st in STATS {
        let cb: i64 = owned.iter().map(|t| n(&t["bonuses_json"], st)).sum();
        let gb: i64 = genes.iter().map(|g| n(&g["bonuses"], st)).sum();
        let ib: i64 = worn.iter().map(|i| n(&i["bonuses"], st)).sum();
        let eb: i64 = gear.iter().map(|i| n(&i["bonuses"], st)).sum();
        let mut t = n(base, st) + cb + gb + ib + eb + n(&s["race_json"], st) + n(&s["bonuses_json"], st);
        if with_bonus && t > max { t = max; }
        if n(base, st) > max { warnings.push(format!("{st} base ({}) supera el máximo de {max}.", n(base, st))); }
        if n(base, st) < 1 { warnings.push(format!("{st} no puede ser menor que 1.")); }
        spent += n(base, st) - n(p, "stat_inicial");
        // El dado es la base, que solo crece con los puntos de nivel; lo demás se suma aparte (1d5+3).
        bonus.insert(st.into(), json!(t - n(base, st)));
        class_b.insert(st.into(), json!(cb));
        gene_b.insert(st.into(), json!(gb));
        item_b.insert(st.into(), json!(ib));
        gear_b.insert(st.into(), json!(eb));
        // Dados que una pasiva, un mineral o una armadura suman a esta estadística: «1d5+1d5».
        let mine: Vec<_> = always.iter().filter(|x| x.0 == st).collect();
        class_d.insert(st.into(), mine.iter().map(|x| json!({"text": x.1, "from": x.2})).collect());
        let mut d: Vec<&str> = mine.iter().map(|x| x.1.as_str()).collect();
        let worn_d: Vec<&str> = gear.iter().flat_map(|i| i["dice"][st].as_array().into_iter().flatten()).filter_map(Value::as_str).collect();
        d.extend(worn_d);
        dice.insert(st.into(), json!(d.join("+")));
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
    // Lo elegido antes de estas reglas se conserva y se avisa.
    let at = main_levels(p);
    for t in owned.iter().filter(|t| n(t, "tier") == 0) {
        let (name, l) = (t["class_name"].as_str().unwrap_or(""), n(t, "level"));
        if n(t, "base") == 1 { if !at.contains(&l) { warnings.push(format!("{name} se tomó en el nivel {l}: las clases principales van en los niveles {}.", listed(&at))); } continue; }
        if let Some(m) = store::query(conn, PARENT, &[t["class_id"].as_str().unwrap_or("").to_string().into()])?.pop() {
            if !owned.iter().any(|o| o["class_id"] == m["id"] && n(o, "tier") == 0 && n(o, "level") <= l) { warnings.push(format!("{name} es subclase de {}, que no tenía en el nivel {l}.", m["name"].as_str().unwrap_or(""))); }
        }
    }
    let mut available = vec![];
    for t in store::query(conn, "SELECT t.*, c.name AS class_name, c.base, c.stats_json FROM class_tiers t JOIN classes c ON c.id=t.class_id ORDER BY c.base DESC, c.name, t.tier", &[])? {
        let k = n(&t, "tier");
        if has(&t["class_id"], k) || (k > 0 && !has(&t["class_id"], k - 1)) { continue; }
        // La entrada en una subclase exige lo mismo que su primer tier.
        let mut m = missing(&t);
        if k == 0 && n(&t, "base") == 0 {
            if let Some(t1) = store::query(conn, "SELECT * FROM class_tiers WHERE class_id=?1 AND tier=1", &[t["class_id"].as_str().unwrap().to_string().into()])?.pop() { m = missing(&t1); }
        }
        // Clase principal de la que depende y nivel en que se tomó; nulo si aún no la tiene.
        let main = if n(&t, "base") == 1 { None } else { store::query(conn, PARENT, &[t["class_id"].as_str().unwrap().to_string().into()])?.pop() };
        let since = main.as_ref().and_then(|m| owned.iter().filter(|o| o["class_id"] == m["id"] && n(o, "tier") == 0).map(|o| n(o, "level")).min());
        available.push(json!({"tier": t, "missing": m, "main": main.map(|m| m["name"].clone()), "since": since}));
    }
    let xp = n(&s, "xp");
    let xp_level = p["experiencia"].as_array().map(|a| a.iter().filter(|x| x.as_i64().unwrap_or(i64::MAX) <= xp).count() as i64 - 1).unwrap_or(0).max(0);
    // Un rasgo puede cambiar cuánta vida da cada punto de Constitución (Inestabilidad Morfológica).
    let life = genes.iter().filter_map(|g| g["life"].as_i64()).min().unwrap_or(n(p, "vida_por_constitucion"));
    // La Constitución que da el equipo sirve para defender, no para la vida (D-27).
    let con = n(&json!(total), "Constitución") - n(&json!(item_b), "Constitución") - n(&json!(gear_b), "Constitución");
    let extra: i64 = gear.iter().map(|i| n(i, "life")).sum();
    let hp = con * life + extra;
    if hp < 1 { warnings.push(format!("Constitución queda en {con}: así no tiene vida.")); }
    Ok(json!({"sheet": s, "owned": owned, "class_bonus": class_b, "gene_bonus": gene_b, "item_bonus": item_b, "gear_bonus": gear_b, "dice": dice, "class_dice": class_d, "bonus": bonus, "total": total, "points": points, "spent": spent,
        "hp": hp, "hp_parts": {"points": con, "each": life, "gear": extra}, "xp_level": xp_level, "main_levels": at,
        "next_xp": p["experiencia"][(level + 1) as usize], "warnings": warnings, "available": available}))
}
/// Pasivas de clase que siempre se suman a las tiradas de una estadística: (estadística, dado o número, clase).
/// Se leen del texto; las que dependen de la situación no se calculan.
fn passives(owned: &[Value], base: &Value) -> Vec<(&'static str, String, String)> {
    let re = |x: &str| regex::Regex::new(x).unwrap();
    let all = re(r"(?i)(\d+d\d+) adicional en todas las tiradas relacionadas con ([^.\n]+)");
    let any = re(r"(?i)toda acción que utilice (\p{L}+),? añade un (\d+d\d+)");
    let each = re(r"(?i)por cada (\d+) puntos de (\p{L}+),[^.\n]*?\+(\d+) en tiradas de (\p{L}+)");
    let mut out = vec![];
    for t in owned.iter().filter(|t| t["action"].as_str().unwrap_or("").is_empty()) {
        let (body, who) = (t["body"].as_str().unwrap_or(""), t["class_name"].as_str().unwrap_or("").to_string());
        for c in all.captures_iter(body) { for st in c[2].split([',', ' ']).filter_map(crate::docs::stat) { out.push((st, c[1].to_string(), who.clone())); } }
        for c in any.captures_iter(body) { if let Some(st) = crate::docs::stat(&c[1]) { out.push((st, c[2].to_string(), who.clone())); } }
        for c in each.captures_iter(body) {
            if let (Some(of), Some(st), Ok(k), Ok(m)) = (crate::docs::stat(&c[2]), crate::docs::stat(&c[4]), c[1].parse::<i64>(), c[3].parse::<i64>()) { let v = n(base, of) / k.max(1) * m; if v > 0 { out.push((st, v.to_string(), who.clone())); } }
        }
    }
    out
}
/// Junta los dados iguales: «1d5+3+1d5» es «2d5+3».
fn tidy(terms: impl IntoIterator<Item = String>) -> String {
    let (mut dice, mut flat): (Vec<(i64, String)>, i64) = (vec![], 0);
    for t in terms.into_iter().flat_map(|t| t.split('+').map(String::from).collect::<Vec<_>>()) {
        if let Some((k, f)) = t.split_once('d') { let k = k.parse().unwrap_or(1); if let Some(d) = dice.iter_mut().find(|d| d.1 == f) { d.0 += k } else { dice.push((k, f.into())) } } else { flat += t.parse::<i64>().unwrap_or(0) }
    }
    dice.iter().map(|(k, f)| format!("{k}d{f}")).chain((flat != 0).then(|| flat.to_string())).collect::<Vec<_>>().join("+")
}
/// Lo que lo puesto aporta al combate: armas para elegir, extra de todo ataque, extra de defensa y reducción de daño.
pub fn arms(v: &Value) -> (Vec<Value>, String, String, i64) {
    let on: Vec<&Value> = v["sheet"]["gear_json"].as_array().into_iter().flatten().filter(|i| i["on"] == true).collect();
    let dances = v["owned"].as_array().into_iter().flatten().any(|t| t["name"].as_str().is_some_and(|x| x.to_lowercase() == "armamento danzante"));
    let half = |i: &Value| -> Vec<String> { i["stats"].as_array().into_iter().flatten().skip(1).filter_map(Value::as_str).map(|s| format!("1d{}", (n(&v["sheet"]["stats_json"], s) / 2).max(1))).collect() };
    let own = |i: &Value, k: &str| -> Vec<String> { i[format!("{k}_dice")].as_array().into_iter().flatten().filter_map(|d| d.as_str().map(String::from)).chain([n(i, k).to_string()]).collect() };
    let weapon = |i: &Value| i["kind"] == "arma";
    let weapons = on.iter().filter(|i| weapon(i)).map(|i| json!({"name": i["name"], "stat": i["stats"][0], "extra": tidy(half(i).into_iter().chain(own(i, "attack"))),
        "damage": if dances { i["dance"].as_str().or(i["damage"].as_str()) } else { i["damage"].as_str() }})).collect();
    let attack = tidy(on.iter().filter(|i| !weapon(i)).flat_map(|i| own(i, "attack")));
    let extra = v["dice"]["Constitución"].as_str().unwrap_or("").to_string();
    let defense = tidy(on.iter().flat_map(|i| if weapon(i) { vec![] } else { half(i) }.into_iter().chain(own(i, "defense"))).chain([extra]));
    (weapons, attack, defense, on.iter().map(|i| n(i, "reduce")).sum())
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
    if !a["jobs_json"].is_null() { profile["jobs_json"] = a["jobs_json"].clone(); }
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
