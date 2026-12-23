//! Mundo compartido: qué ha cambiado aquí, cómo entra lo de los demás y cómo se suman los mundos antiguos.
//! El transporte es cosa del navegador; aquí solo hay filas. Se fusiona campo a campo y gana lo último que llega.
use crate::{docs, err, store, Res};
use regex::Regex;
use rusqlite::{params, params_from_iter, types::Value as Sql, types::ValueRef, Connection};
use serde_json::{json, Map, Value};
use sha2::{Digest, Sha256};
use std::collections::HashMap;

/// Tablas que ven todos. Fuera quedan el historial, las preferencias y el índice de búsqueda, que son de cada navegador.
pub const TABLES: &[&str] = &[
    "documents", "sections", "branches", "entities", "profiles", "portraits", "events", "event_participants", "facts", "knowledge",
    "memories", "relationships", "contradictions", "ai_runs", "proposals", "rulesets", "classes", "class_tiers", "sheets", "sheet_tiers", "rolls", "encounters",
    "stories", "chapters", "scenes", "scene_cast", "scene_facts", "discord_posts", "discord_parts", "blocks", "block_links", "photos", "photo_files", "map_items",
];
/// Filas que solo pueden existir una vez por lo que unen: su identificador sale de ahí y dos personas crean la misma.
const NATURAL: &[(&str, &[&str])] = &[
    ("profiles", &["character_id"]), ("sheets", &["character_id"]), ("portraits", &["character_id"]), ("photo_files", &["photo_id"]),
    ("event_participants", &["event_id", "entity_id"]), ("scene_cast", &["scene_id", "entity_id"]), ("scene_facts", &["scene_id", "entity_id", "fact_id"]),
    ("sheet_tiers", &["sheet_id", "tier_id"]), ("block_links", &["from_id", "to_id"]),
];
type Row = Map<String, Value>;

/// Identificador estable: el mismo texto da el mismo en todos los navegadores.
pub fn stable(tbl: &str, key: &str) -> String {
    let h = Sha256::digest(format!("arkenadia/{tbl}/{key}").as_bytes());
    let mut b: [u8; 16] = h[..16].try_into().unwrap();
    (b[6], b[8]) = (b[6] & 0x0f | 0x80, b[8] & 0x3f | 0x80);
    uuid::Uuid::from_bytes(b).to_string()
}
pub fn natural(tbl: &str, row: &Row) -> Option<String> {
    let (_, cols) = NATURAL.iter().find(|(t, _)| *t == tbl)?;
    let parts: Option<Vec<&str>> = cols.iter().map(|c| row.get(*c).and_then(Value::as_str)).collect();
    Some(stable(tbl, &parts?.join("/")))
}

fn cell(v: ValueRef) -> Value {
    match v { ValueRef::Integer(x) => json!(x), ValueRef::Real(x) => json!(x), ValueRef::Text(t) => json!(String::from_utf8_lossy(t)), _ => Value::Null }
}
fn bind(v: &Value) -> Sql {
    match v { Value::Null => Sql::Null, Value::Bool(b) => Sql::Integer(*b as i64), Value::Number(n) => n.as_i64().map(Sql::Integer).unwrap_or_else(|| Sql::Real(n.as_f64().unwrap_or(0.0))), Value::String(s) => Sql::Text(s.clone()), o => Sql::Text(o.to_string()) }
}
/// Filas tal como están guardadas, con el JSON sin interpretar.
fn rows(c: &Connection, tbl: &str, id: Option<&str>) -> Res<Vec<(String, Row)>> {
    let mut st = c.prepare_cached(&format!("SELECT * FROM {tbl}{}", if id.is_some() { " WHERE id=?1" } else { "" }))?;
    let names: Vec<String> = st.column_names().map(|s| s.to_string()).collect();
    let mut q = st.query(params_from_iter(id))?;
    let mut out = vec![];
    while let Some(r) = q.next()? {
        let mut m = Map::new();
        for (i, n) in names.iter().enumerate() { m.insert(n.clone(), cell(r.get_ref(i)?)); }
        out.push((m["id"].as_str().unwrap_or("").to_string(), m));
    }
    Ok(out)
}
fn one(c: &Connection, tbl: &str, id: &str) -> Res<Option<Row>> { Ok(rows(c, tbl, Some(id))?.pop().map(|x| x.1)) }
/// Campos de `now` distintos de los de `was`. Las fechas solas no cuentan como cambio.
fn changes(was: &Row, now: &Row) -> Row {
    let d: Row = now.iter().filter(|(k, v)| *k != "created_at" && was.get(*k) != Some(v)).map(|(k, v)| (k.clone(), v.clone())).collect();
    if d.keys().all(|k| k == "updated_at") { Row::new() } else { d }
}
fn write(c: &Connection, tbl: &str, row: &Row) -> Res<()> {
    let cols = store::columns(c, tbl)?;
    let r: Vec<(&String, &Value)> = row.iter().filter(|(k, _)| cols.contains(k)).collect();
    let names = r.iter().map(|x| x.0.as_str()).collect::<Vec<_>>().join(",");
    let marks = (1..=r.len()).map(|i| format!("?{i}")).collect::<Vec<_>>().join(",");
    let set = r.iter().filter(|x| x.0 != "id").map(|x| format!("{0}=excluded.{0}", x.0)).collect::<Vec<_>>().join(",");
    let args: Vec<Sql> = r.iter().map(|x| bind(x.1)).collect();
    let conflict = if set.is_empty() { "NOTHING".to_string() } else { format!("UPDATE SET {set}") };
    let done = c.prepare_cached(&format!("INSERT INTO {tbl}({names}) VALUES({marks}) ON CONFLICT(id) DO {conflict}"))?.execute(params_from_iter(&args));
    if let Err(e) = done {
        if !e.to_string().contains("UNIQUE") { return Err(e.into()); }
        // Dos personas eligieron el mismo nombre: conviven. En lo demás, queda la fila más reciente.
        let label = match tbl { "documents" => "path", "classes" => "name", _ => "" };
        if label.is_empty() { c.execute(&format!("INSERT OR REPLACE INTO {tbl}({names}) VALUES({marks})"), params_from_iter(&args))?; }
        else {
            let (mut alt, id) = (row.clone(), row["id"].as_str().unwrap_or(""));
            alt.insert(label.into(), json!(format!("{} ({})", row[label].as_str().unwrap_or(""), &id[..id.len().min(6)])));
            if alt[label] == row[label] || row[label].as_str().is_some_and(|x| x.ends_with(')') && x.contains(&id[..id.len().min(6)])) { return Err(e.into()); }
            return write(c, tbl, &alt);
        }
    }
    store::index(c, tbl, row["id"].as_str().unwrap_or(""))
}

static WORLD: std::sync::OnceLock<Vec<u8>> = std::sync::OnceLock::new();
/// Guarda como referencia el mundo que se acaba de crear, para no crearlo dos veces.
pub fn remember(c: &mut Connection) -> Res<()> { if WORLD.get().is_none() { let _ = WORLD.set(c.serialize("main")?.to_vec()); } Ok(()) }
/// Un mundo recién creado, para saber qué es del autor y qué venía de serie.
pub fn pristine() -> Res<Connection> {
    if let Some(b) = WORLD.get() { return store::open_bytes(Some(b)); }
    let mut c = store::open_bytes(None)?;
    docs::seed(&mut c)?;
    settle(&c)?;
    remember(&mut c)?;
    Ok(c)
}

/// Deja los identificadores de lo que viene de serie iguales en todos los navegadores. Antes eran aleatorios.
pub fn settle(c: &Connection) -> Res<()> {
    if store::meta_get(c, "ids")?.is_some() { return Ok(()); }
    let fresh = store::meta_get(c, "semilla")?.is_some_and(|m| m["nuevo"] == true);
    let base = if fresh { None } else { Some(pristine()?) };
    let known = |tbl: &str, col: &str| -> Res<Option<Vec<Value>>> { base.as_ref().map(|b| Ok(rows(b, tbl, None)?.into_iter().map(|(_, r)| r[col].clone()).collect())).transpose() };
    c.pragma_update(None, "foreign_keys", "OFF")?;
    let tx = c.unchecked_transaction()?;
    let mut to: HashMap<String, String> = HashMap::new();
    let same = |to: &HashMap<String, String>, v: &Value| { let s = v.as_str().unwrap_or(""); to.get(s).cloned().unwrap_or(s.into()) };
    let taken = |tbl: &str, id: &str| -> Res<bool> { Ok(one(c, tbl, id)?.is_some()) };
    for (tbl, col) in [("documents", "path"), ("classes", "name"), ("contradictions", "title"), ("proposals", "title")] {
        let list = known(tbl, col)?;
        for (id, r) in rows(c, tbl, None)? {
            if list.as_ref().is_some_and(|l| !l.contains(&r[col])) || r.get("origin").is_some_and(|o| o != "documento") { continue; }
            let new = stable(tbl, &format!("{}{}", r.get("kind").and_then(Value::as_str).unwrap_or(""), r[col].as_str().unwrap_or("")));
            if new != id && !to.values().any(|x| *x == new) { to.insert(id, new); }
        }
    }
    for (id, r) in rows(c, "sections", None)? { to.insert(id, stable("sections", &format!("{}/{}", same(&to, &r["document_id"]), r["ordinal"]))); }
    for (id, r) in rows(c, "class_tiers", None)? { to.insert(id, stable("class_tiers", &format!("{}/{}", same(&to, &r["class_id"]), r["tier"]))); }
    // Lo aceptado de la bandeja es lo mismo lo acepte quien lo acepte, y cada nombre del mapa tiene una sola ficha.
    for (id, r) in rows(c, "proposals", None)? { if let (Some(a), "documento") = (r["applied_id"].as_str(), r["origin"].as_str().unwrap_or("")) { to.insert(a.into(), stable("aplicada", &same(&to, &json!(id)))); } }
    for (id, r) in rows(c, "entities", None)? {
        let m: Value = serde_json::from_str(r["map_json"].as_str().unwrap_or("null")).unwrap_or(Value::Null);
        if let Some(i) = m["i"].as_i64() { let new = format!("mapa-{i}"); if id != new && !taken("entities", &new)? { to.insert(id, new); } }
    }
    for (tbl, cols) in NATURAL {
        for (id, mut r) in rows(c, tbl, None)? {
            for k in *cols { r[*k] = json!(same(&to, &r[*k])); }
            if let Some(n) = natural(tbl, &r) { if n != id { to.insert(id, n); } }
        }
    }
    let uuid = Regex::new("[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}")?;
    let tables: Vec<String> = c.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE 'search_%'")?.query_map([], |r| r.get(0))?.collect::<Result<_, _>>()?;
    for t in tables {
        for col in store::columns(c, &t)?.iter().filter(|k| t != "search" || *k == "ref") {
            let list: Vec<(i64, String)> = c.prepare(&format!("SELECT rowid,{col} FROM {t} WHERE typeof({col})='text' AND length({col})>=36 AND substr({col},1,5)<>'data:'"))?
                .query_map([], |r| Ok((r.get(0)?, r.get(1)?)))?.collect::<Result<_, _>>()?;
            for (row, text) in list {
                let new = uuid.replace_all(&text, |m: &regex::Captures| to.get(&m[0]).cloned().unwrap_or(m[0].to_string()));
                if new != text { c.prepare_cached(&format!("UPDATE {t} SET {col}=?1 WHERE rowid=?2"))?.execute(params![new, row])?; }
            }
        }
    }
    store::meta_set(c, "ids", &json!(1))?;
    tx.commit()?;
    c.pragma_update(None, "foreign_keys", "ON")?;
    Ok(())
}

// ---- Mapa ----

fn items(d: &Value) -> Map<String, Value> {
    let mut out = Map::new();
    if !d.is_object() { return out; }
    for (k, list) in [("marker", &d["markers"]), ("cat", &d["categories"]), ("label", &d["labels"]["custom"])] {
        for x in list.as_array().into_iter().flatten() { let id = x["id"].as_str().map(String::from).unwrap_or(x["id"].to_string()); out.insert(format!("{k}:{id}"), x.clone()); }
    }
    for (k, x) in d["labels"]["edits"].as_object().into_iter().flatten() { out.insert(format!("edit:{k}"), x.clone()); }
    out.insert("route".into(), d["route"].clone());
    out.insert("base".into(), json!({"schemaVersion": d["schemaVersion"], "scale": d["scale"], "unit": d["unit"], "cats": d["categories"].as_array().into_iter().flatten().map(|x| x["id"].clone()).collect::<Vec<_>>()}));
    out
}
pub fn map_get(c: &Connection) -> Res<Value> {
    let list = store::query(c, "SELECT id,data_json FROM map_items ORDER BY id", &[])?;
    if list.is_empty() { return Ok(Value::Null); }
    let (mut markers, mut cats, mut custom, mut edits, mut out) = (vec![], vec![], vec![], Map::new(), json!({"route": []}));
    for r in list {
        let (id, d) = (r["id"].as_str().unwrap(), r["data_json"].clone());
        match id.split_once(':') {
            Some(("marker", _)) => markers.push(d), Some(("cat", _)) => cats.push(d), Some(("label", _)) => custom.push(d),
            Some(("edit", k)) => { edits.insert(k.into(), d); }
            _ if id == "route" => out["route"] = d,
            _ if id == "base" => for k in ["schemaVersion", "scale", "unit", "cats"] { out[k] = d[k].clone(); },
            _ => {}
        }
    }
    let order = out["cats"].as_array().cloned().unwrap_or_default();
    cats.sort_by_key(|x| order.iter().position(|o| *o == x["id"]).unwrap_or(usize::MAX));
    (out["markers"], out["categories"], out["labels"]) = (json!(markers), json!(cats), json!({"edits": edits, "custom": custom}));
    out.as_object_mut().unwrap().remove("cats");
    Ok(out)
}
/// Guarda solo lo que cambió respecto a lo que esa pantalla tenía delante: lo que otro añadió mientras tanto se queda.
pub fn map_save(c: &Connection, data: &Value, base: &Value) -> Res<()> {
    let (now, was) = (items(data), items(base));
    let put = "INSERT INTO map_items(id,data_json,created_at,updated_at) VALUES(?1,?2,?3,?3) ON CONFLICT(id) DO UPDATE SET data_json=excluded.data_json, updated_at=excluded.updated_at WHERE data_json<>excluded.data_json";
    let tx = c.unchecked_transaction()?;
    for (k, v) in &now { if was.get(k) != Some(v) { c.prepare_cached(put)?.execute(params![k, v.to_string(), store::now()])?; } }
    for k in was.keys().filter(|k| !now.contains_key(*k)) { c.execute("DELETE FROM map_items WHERE id=?1", [k])?; }
    tx.commit()?;
    Ok(())
}
/// El mapa se guardaba entero y numeraba desde 1. Los números pasan a ser únicos para no chocar con los de otros.
pub fn map_split(c: &Connection) -> Res<()> {
    let Some(mut d) = store::meta_get(c, "mapa")? else { return Ok(()) };
    let far = 1_000_000_000 + (crate::dice::Rng::from_entropy().0 % 1_000_000_000_000) as i64 * 1000;
    for m in d["markers"].as_array_mut().into_iter().flatten() { if let Some(n) = m["id"].as_i64().filter(|n| *n < 1_000_000) { m["id"] = json!(far + n); } }
    for l in d["labels"]["custom"].as_array_mut().into_iter().flatten() { if let Some(n) = l["id"].as_str().and_then(|s| s[1..].parse::<i64>().ok()).filter(|n| *n < 1_000_000) { l["id"] = json!(format!("c{}", far + n)); } }
    map_save(c, &d, &Value::Null)?;
    c.execute("DELETE FROM meta WHERE key='mapa'", [])?;
    Ok(())
}

// ---- Subir y bajar ----

pub fn state(c: &Connection) -> Res<Value> {
    let mut s = store::meta_get(c, "compartido")?.unwrap_or(json!({"world": null, "rev": 0}));
    s["pending"] = json!(c.query_row("SELECT count(*) FROM pending", [], |r| r.get::<_, i64>(0))?);
    Ok(s)
}
/// Vigila las tablas compartidas para apuntar lo que haya que subir. Dura lo que la conexión.
pub fn watch(c: &Connection) -> Res<()> {
    if state(c)?["world"].is_null() { return Ok(()); }
    c.execute_batch("CREATE TEMP TABLE IF NOT EXISTS quiet(x);")?;
    for t in TABLES {
        let old = store::columns(c, t)?.iter().map(|k| format!("'{k}',OLD.{k}")).collect::<Vec<_>>().join(",");
        for (ev, r, base) in [("INSERT", "NEW", "NULL".to_string()), ("UPDATE", "NEW", format!("json_object({old})")), ("DELETE", "OLD", format!("json_object({old})"))] {
            c.execute_batch(&format!("CREATE TEMP TRIGGER IF NOT EXISTS watch_{t}_{ev} AFTER {ev} ON main.{t} WHEN NOT EXISTS(SELECT 1 FROM quiet) BEGIN \
                INSERT INTO pending(tbl,id,base) SELECT '{t}',{r}.id,{base} WHERE NOT EXISTS(SELECT 1 FROM pending WHERE tbl='{t}' AND id={r}.id); UPDATE pending SET n=n+1 WHERE tbl='{t}' AND id={r}.id; END;"))?;
        }
    }
    Ok(())
}
/// Ejecuta `f` sin apuntar sus cambios como propios y sin exigir que lo enlazado haya llegado ya.
fn quietly<T>(c: &Connection, f: impl FnOnce() -> Res<T>) -> Res<T> {
    c.pragma_update(None, "foreign_keys", "OFF")?;
    c.execute_batch("CREATE TEMP TABLE IF NOT EXISTS quiet(x);")?;
    let r = (|| {
        let tx = c.unchecked_transaction()?;
        c.execute("INSERT INTO quiet VALUES(1)", [])?;
        let v = f()?;
        c.execute("DELETE FROM quiet", [])?;
        tx.commit()?;
        Ok(v)
    })();
    c.pragma_update(None, "foreign_keys", "ON")?;
    r
}
/// Lo que apunta a algo que otra persona borró: se suelta si es opcional y se quita si no puede existir solo.
fn sweep(c: &Connection) -> Res<()> {
    for _ in 0..8 {
        let bad: Vec<(String, i64, i64)> = c.prepare("PRAGMA foreign_key_check")?.query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(3)?)))?.collect::<Result<_, _>>()?;
        if bad.is_empty() { break; }
        for (t, row, fk) in bad {
            let (col, need): (String, i64) = c.query_row("SELECT f.\"from\", i.\"notnull\" FROM pragma_foreign_key_list(?1) f JOIN pragma_table_info(?1) i ON i.name=f.\"from\" WHERE f.id=?2", params![t, fk], |r| Ok((r.get(0)?, r.get(1)?)))?;
            if need == 0 { c.execute(&format!("UPDATE {t} SET {col}=NULL WHERE rowid=?1"), [row])?; }
            else { c.execute(&format!("DELETE FROM search WHERE tbl=?1 AND ref=(SELECT id FROM {t} WHERE rowid=?2)"), params![t, row])?; c.execute(&format!("DELETE FROM {t} WHERE rowid=?1"), [row])?; }
        }
    }
    Ok(())
}

/// Entra en un mundo compartido: apunta para subir todo lo que este navegador tenía de más.
/// Lo que ya esté arriba manda, y lo que aquí se hubiera borrado de serie vuelve en vez de borrarse para todos.
pub fn join(c: &Connection, world: &str) -> Res<Value> {
    let base = pristine()?;
    let n = quietly(c, || {
        c.execute("DELETE FROM pending", [])?;
        let mut n = 0;
        for t in TABLES {
            let mut was: HashMap<String, Row> = rows(&base, t, None)?.into_iter().collect();
            for (id, r) in rows(c, t, None)? {
                let b = was.remove(&id);
                if b.as_ref().is_some_and(|b| changes(b, &r).is_empty()) { continue; }
                c.prepare_cached("INSERT INTO pending(tbl,id,base,n,yields) VALUES(?1,?2,?3,1,1)")?.execute(params![t, id, b.map(|b| Value::Object(b).to_string())])?;
                n += 1;
            }
            for r in was.values() { write(c, t, r)?; }
        }
        store::meta_set(c, "compartido", &json!({"world": world, "rev": 0}))?;
        sweep(c)?;
        Ok(n)
    })?;
    watch(c)?;
    Ok(json!(n))
}
/// Siguiente tanda para subir: filas nuevas, campos cambiados y borrados.
pub fn outgoing(c: &Connection, max: usize) -> Res<Value> {
    let list: Vec<(String, String, Option<String>, i64, i64)> = c.prepare_cached("SELECT tbl,id,base,n,yields FROM pending ORDER BY rowid")?
        .query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?)))?.collect::<Result<_, _>>()?;
    let (mut out, mut size) = (vec![], 0);
    let tx = c.unchecked_transaction()?;
    for (t, id, base, n, yields) in list {
        let base: Option<Row> = base.and_then(|b| serde_json::from_str(&b).ok());
        let now = one(c, &t, &id)?;
        let mut x = json!({"t": t, "id": id, "n": n});
        match (&base, &now) {
            (Some(_), None) => x["del"] = json!(true),
            (None, Some(r)) => { x["new"] = json!(true); x["set"] = Value::Object(r.clone()); }
            (Some(b), Some(r)) => x["set"] = Value::Object(changes(b, r)),
            (None, None) => {}
        }
        if x["del"].is_null() && x["set"].as_object().is_none_or(Map::is_empty) { c.execute("DELETE FROM pending WHERE tbl=?1 AND id=?2", [&t, &id])?; continue; }
        if yields == 1 { x["old"] = json!(true); }
        let s = x.to_string().len();
        if !out.is_empty() && (size + s > max || out.len() >= 400) { break; }
        size += s;
        c.execute("UPDATE pending SET sent=?3 WHERE tbl=?1 AND id=?2", params![t, id, now.map(|r| Value::Object(r).to_string())])?;
        out.push(x);
    }
    tx.commit()?;
    Ok(json!({"changes": out, "size": size}))
}
/// La tanda llegó. Lo que cambió mientras viajaba sigue pendiente, ahora respecto a lo enviado.
pub fn sent(c: &Connection, list: &Value) -> Res<()> {
    for x in list.as_array().into_iter().flatten() {
        let k = params![x["t"].as_str(), x["id"].as_str(), x["n"].as_i64()];
        c.execute("DELETE FROM pending WHERE tbl=?1 AND id=?2 AND n=?3", k)?;
        c.execute("UPDATE pending SET base=sent, yields=0 WHERE tbl=?1 AND id=?2 AND n<>?3", k)?;
    }
    Ok(())
}
/// Aplica lo que llega. Devuelve cuántas filas han cambiado de verdad.
pub fn incoming(c: &Connection, a: &Value) -> Res<Value> {
    let list = a["rows"].as_array().ok_or("Falta «rows».")?;
    let mut n = 0;
    quietly(c, || {
        for f in list {
            let (t, id) = (f["t"].as_str().unwrap_or(""), f["id"].as_str().unwrap_or(""));
            let (Some(data), true) = (f["data"].as_object(), TABLES.contains(&t) && !id.is_empty()) else { continue };
            let mine: Option<(Option<String>, i64)> = c.prepare_cached("SELECT base,yields FROM pending WHERE tbl=?1 AND id=?2")?.query_map([t, id], |r| Ok((r.get(0)?, r.get(1)?)))?.next().transpose()?;
            let now = one(c, t, id)?;
            if f["gone"] == true {
                if matches!(mine, Some((None, 0))) { continue; } // se volvió a crear aquí después
                c.execute("DELETE FROM pending WHERE tbl=?1 AND id=?2", [t, id])?;
                if now.is_some() { store::raw_del(c, t, id)?; n += 1; }
                continue;
            }
            let mut new = now.clone().unwrap_or_default();
            new.insert("id".into(), json!(id));
            if let Some((base, yields)) = mine {
                let was: Option<Row> = base.and_then(|b| serde_json::from_str(&b).ok());
                let mut next = was.clone().unwrap_or_default();
                next.extend(data.clone()); next.insert("id".into(), json!(id));
                c.execute("UPDATE pending SET base=?3 WHERE tbl=?1 AND id=?2", params![t, id, Value::Object(next).to_string()])?;
                let Some(cur) = &now else { continue }; // borrada aquí y sin subir todavía
                // La hora solo avanza: la respuesta a un envío anterior no hace retroceder lo que se cambió mientras viajaba.
                for (k, v) in data { if yields == 1 || (k == "updated_at" && v.as_str() > cur.get(k).and_then(Value::as_str)) || (k != "updated_at" && was.as_ref().is_some_and(|w| w.get(k) == cur.get(k))) { new.insert(k.clone(), v.clone()); } }
            } else { new.extend(data.clone()); new.insert("id".into(), json!(id)); }
            if now.as_ref() == Some(&new) { continue; }
            // Una fila que esta versión no entiende se salta: no puede dejar sin mundo a los demás.
            if write(c, t, &new).is_ok() { n += 1; }
        }
        if a["last"] == true && !list.is_empty() { sweep(c)?; }
        let mut s = store::meta_get(c, "compartido")?.unwrap_or(json!({}));
        s["rev"] = a["rev"].clone();
        store::meta_set(c, "compartido", &s)
    })?;
    Ok(json!(n))
}
/// Vuelve a poner lo que contiene una copia sin borrar lo que otros hayan añadido después.
/// De un archivo de fuera (`all` falso) solo entra lo que no venía de serie.
pub fn merge(c: &Connection, bytes: &[u8], all: bool) -> Res<usize> {
    let from = crate::App::from_bytes(Some(bytes))?;
    let from = from.lock();
    let base = if all { None } else { Some(pristine()?) };
    c.pragma_update(None, "foreign_keys", "OFF")?;
    let r = (|| {
        let tx = c.unchecked_transaction()?;
        let mut n = 0;
        for t in TABLES {
            let was: HashMap<String, Row> = match &base { Some(b) => rows(b, t, None)?.into_iter().collect(), None => HashMap::new() };
            let here: HashMap<String, Row> = rows(c, t, None)?.into_iter().collect();
            for (id, r) in rows(&from, t, None)? {
                if was.get(&id).is_some_and(|b| changes(b, &r).is_empty()) || here.get(&id).is_some_and(|b| changes(b, &r).is_empty()) { continue; }
                if write(c, t, &r).is_ok() { n += 1; }
            }
        }
        sweep(c)?;
        tx.commit()?;
        Ok(n)
    })();
    c.pragma_update(None, "foreign_keys", "ON")?;
    r
}
pub fn call(c: &Connection, cmd: &str, a: &Value) -> Res<Value> {
    Ok(match cmd {
        "state" => state(c)?,
        "join" => join(c, a["world"].as_str().ok_or("Falta «world».")?)?,
        "out" => outgoing(c, a["max"].as_u64().unwrap_or(3_000_000) as usize)?,
        "sent" => { sent(c, &a["list"])?; Value::Null }
        "in" => incoming(c, a)?,
        _ => return err(format!("Orden desconocida: sync.{cmd}")),
    })
}
