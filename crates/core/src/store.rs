//! Almacén: conexión, migraciones y escritura auditada con deshacer.
//! Toda modificación pasa por `Op`, que guarda el antes y el después de cada fila.
use crate::{err, Res};
use rusqlite::{params, params_from_iter, types::Value as Sql, types::ValueRef, Connection, OptionalExtension};
use serde_json::{json, Map, Value};

const MIGRATIONS: &[&str] = &[include_str!("../migrations/001_inicial.sql"), include_str!("../migrations/002_personajes.sql"), include_str!("../migrations/003_obtenido.sql"), include_str!("../migrations/004_fotos.sql"), include_str!("../migrations/005_equipo.sql"), include_str!("../migrations/006_mapa.sql"), include_str!("../migrations/007_compartido.sql")];
pub const SCHEMA_VERSION: i64 = MIGRATIONS.len() as i64;

/// Tablas que la interfaz puede leer y escribir de forma genérica.
pub const EDITABLE: &[&str] = &[
    "documents", "entities", "profiles", "branches", "events", "event_participants", "facts", "knowledge",
    "memories", "relationships", "contradictions", "classes", "class_tiers", "sheets", "sheet_tiers",
    "stories", "chapters", "scenes", "scene_cast", "scene_facts", "discord_posts", "discord_parts", "portraits", "blocks", "block_links", "photos",
];
const READABLE: &[&str] = &["sections", "proposals", "rulesets", "rolls", "encounters", "ai_runs"];

pub fn now() -> String {
    time::OffsetDateTime::now_utc().format(&time::format_description::well_known::Rfc3339).unwrap()
}
pub fn new_id() -> String { uuid::Uuid::new_v4().to_string() }

#[cfg(not(target_arch = "wasm32"))]
pub fn open(path: &std::path::Path) -> Res<Connection> {
    let conn = Connection::open(path)?;
    conn.pragma_update(None, "journal_mode", "WAL")?;
    conn.pragma_update(None, "foreign_keys", "ON")?;
    conn.busy_timeout(std::time::Duration::from_secs(5))?;
    migrate(&conn)?;
    Ok(conn)
}
/// Abre en memoria el contenido de un archivo `.arkenadia`, o un mundo vacío.
pub fn open_bytes(bytes: Option<&[u8]>) -> Res<Connection> {
    let mut conn = Connection::open_in_memory()?;
    if let Some(b) = bytes {
        if b.len() < 100 || !b.starts_with(b"SQLite format 3\0") { return err(crate::backup::BAD); }
        let mut b = b.to_vec();
        // Un archivo de escritorio usa diario WAL (cabecera 2,2), que no existe en memoria.
        (b[18], b[19]) = (1, 1);
        conn.deserialize_read_exact("main", &b[..], b.len(), false).map_err(|_| crate::backup::BAD)?;
        crate::backup::verify(&conn)?;
    }
    conn.pragma_update(None, "foreign_keys", "ON")?;
    migrate(&conn)?;
    Ok(conn)
}

pub fn user_version(conn: &Connection) -> Res<i64> {
    Ok(conn.query_row("PRAGMA user_version", [], |r| r.get(0))?)
}

fn migrate(conn: &Connection) -> Res<()> {
    let v = user_version(conn)?;
    if v > SCHEMA_VERSION {
        return err("Este mundo se guardó con una versión más nueva de la aplicación. Actualízala para abrirlo.");
    }
    for (i, sql) in MIGRATIONS.iter().enumerate().skip(v as usize) {
        conn.execute_batch(&format!("BEGIN;{sql}\nPRAGMA user_version={};COMMIT;", i + 1))
            .inspect_err(|_| { let _ = conn.execute_batch("ROLLBACK"); })?;
    }
    Ok(())
}

pub fn columns(conn: &Connection, tbl: &str) -> Res<Vec<String>> {
    let mut st = conn.prepare_cached("SELECT name FROM pragma_table_info(?1)")?;
    let v = st.query_map([tbl], |r| r.get(0))?.collect::<Result<Vec<String>, _>>()?;
    if v.is_empty() { return err(format!("Tabla desconocida: {tbl}")); }
    Ok(v)
}

/// Ejecuta una consulta y devuelve filas JSON; las columnas `*_json` llegan ya interpretadas.
pub fn query(conn: &Connection, sql: &str, args: &[Sql]) -> Res<Vec<Value>> {
    let mut st = conn.prepare_cached(sql)?;
    let names: Vec<String> = st.column_names().map(|s| s.to_string()).collect();
    let mut rows = st.query(params_from_iter(args.iter()))?;
    let mut out = vec![];
    while let Some(r) = rows.next()? {
        let mut m = Map::new();
        for (i, n) in names.iter().enumerate() {
            let v = match r.get_ref(i)? {
                ValueRef::Null => Value::Null,
                ValueRef::Integer(x) => json!(x),
                ValueRef::Real(x) => json!(x),
                ValueRef::Text(t) => {
                    let s = String::from_utf8_lossy(t).into_owned();
                    if n.ends_with("_json") { serde_json::from_str(&s).unwrap_or(Value::Null) } else { json!(s) }
                }
                ValueRef::Blob(_) => Value::Null,
            };
            m.insert(n.clone(), v);
        }
        out.push(Value::Object(m));
    }
    Ok(out)
}

pub fn get(conn: &Connection, tbl: &str, id: &str) -> Res<Option<Value>> {
    columns(conn, tbl)?;
    Ok(query(conn, &format!("SELECT * FROM {tbl} WHERE id=?1"), &[Sql::from(id.to_string())])?.pop())
}
pub fn must(conn: &Connection, tbl: &str, id: &str) -> Res<Value> {
    match get(conn, tbl, id)? { Some(v) => Ok(v), None => err("Ese elemento ya no existe.") }
}

pub fn list(conn: &Connection, tbl: &str, filter: &Value, order: Option<&str>) -> Res<Vec<Value>> {
    if !EDITABLE.contains(&tbl) && !READABLE.contains(&tbl) { return err(format!("Tabla no permitida: {tbl}")); }
    let cols = columns(conn, tbl)?;
    let (mut wh, mut args) = (vec![], vec![]);
    if let Some(f) = filter.as_object() {
        for (k, v) in f {
            if !cols.contains(k) { return err(format!("Columna desconocida: {k}")); }
            if v.is_null() { wh.push(format!("{k} IS NULL")) } else { args.push(to_sql(k, v)); wh.push(format!("{k}=?{}", args.len())) }
        }
    }
    let ord = match order {
        Some(o) if cols.iter().any(|c| c == o) => o.to_string(),
        Some(o) => return err(format!("Columna desconocida: {o}")),
        None => ["ordinal", "sort_key", "name", "title", "created_at"].iter().find(|c| cols.iter().any(|x| x == *c)).unwrap_or(&"id").to_string(),
    };
    let w = if wh.is_empty() { String::new() } else { format!("WHERE {}", wh.join(" AND ")) };
    query(conn, &format!("SELECT * FROM {tbl} {w} ORDER BY {ord}, id"), &args)
}

fn to_sql(col: &str, v: &Value) -> Sql {
    if col.ends_with("_json") { return Sql::Text(v.to_string()); }
    match v {
        Value::Null => Sql::Null,
        Value::Bool(b) => Sql::Integer(*b as i64),
        Value::Number(n) => n.as_i64().map(Sql::Integer).unwrap_or_else(|| Sql::Real(n.as_f64().unwrap_or(0.0))),
        Value::String(s) => Sql::Text(s.clone()),
        o => Sql::Text(o.to_string()),
    }
}

fn raw_put(conn: &Connection, tbl: &str, row: &Value) -> Res<()> {
    let cols = columns(conn, tbl)?;
    let o = row.as_object().unwrap();
    for k in o.keys() { if !cols.contains(k) { return err(format!("Columna desconocida en {tbl}: {k}")); } }
    let names: Vec<&String> = o.keys().collect();
    let args: Vec<Sql> = o.iter().map(|(k, v)| to_sql(k, v)).collect();
    let ph: Vec<String> = (1..=names.len()).map(|i| format!("?{i}")).collect();
    let set: Vec<String> = names.iter().filter(|n| **n != "id").map(|n| format!("{n}=excluded.{n}")).collect();
    let nl = names.iter().map(|s| s.as_str()).collect::<Vec<_>>().join(",");
    let conflict = if set.is_empty() { "NOTHING".into() } else { format!("UPDATE SET {}", set.join(",")) };
    conn.prepare_cached(&format!("INSERT INTO {tbl}({nl}) VALUES({}) ON CONFLICT(id) DO {conflict}", ph.join(",")))?
        .execute(params_from_iter(args))?;
    index(conn, tbl, row["id"].as_str().unwrap())
}
pub fn raw_del(conn: &Connection, tbl: &str, id: &str) -> Res<()> {
    conn.execute(&format!("DELETE FROM {tbl} WHERE id=?1"), [id])?;
    conn.execute("DELETE FROM search WHERE tbl=?1 AND ref=?2", [tbl, id])?;
    Ok(())
}

/// Mantiene el índice de búsqueda al día.
pub fn index(conn: &Connection, tbl: &str, id: &str) -> Res<()> {
    let sql = match tbl {
        "sections" => "SELECT heading, body FROM sections WHERE id=?1",
        "entities" => "SELECT name || ' ' || aliases_json, summary || ' ' || notes FROM entities WHERE id=?1",
        "events" => "SELECT title, description FROM events WHERE id=?1",
        "facts" => "SELECT statement, '' FROM facts WHERE id=?1",
        "scenes" => "SELECT title, content FROM scenes WHERE id=?1",
        "class_tiers" => "SELECT c.name || ' ' || t.name, t.body FROM class_tiers t JOIN classes c ON c.id=t.class_id WHERE t.id=?1",
        _ => return Ok(()),
    };
    conn.prepare_cached("DELETE FROM search WHERE tbl=?1 AND ref=?2")?.execute([tbl, id])?;
    let r: Option<(String, String)> = conn.prepare_cached(sql)?.query_row([id], |r| Ok((r.get(0)?, r.get(1)?))).optional()?;
    if let Some((t, b)) = r {
        conn.prepare_cached("INSERT INTO search(tbl,ref,title,body) VALUES(?1,?2,?3,?4)")?.execute([tbl, id, &t, &b])?;
    }
    Ok(())
}

/// Operación auditada. Se revierte entera si no se confirma con `commit`.
pub struct Op<'a> { tx: rusqlite::Transaction<'a>, pub id: String, label: String }

impl<'a> Op<'a> {
    pub fn begin(conn: &'a mut Connection, label: &str) -> Res<Self> {
        Ok(Self { tx: conn.transaction()?, id: new_id(), label: label.into() })
    }
    pub fn conn(&self) -> &Connection { &self.tx }
    fn log(&self, tbl: &str, id: &str, before: Option<&Value>, after: Option<&Value>) -> Res<()> {
        self.tx.prepare_cached("INSERT INTO audit(op_id,label,tbl,row_id,before_json,after_json,created_at) VALUES(?1,?2,?3,?4,?5,?6,?7)")?
            .execute(params![self.id, self.label, tbl, id, before.map(|v| v.to_string()), after.map(|v| v.to_string()), now()])?;
        Ok(())
    }
    /// Crea o modifica una fila. Los campos ausentes conservan su valor.
    pub fn put(&self, tbl: &str, row: Value) -> Res<String> {
        let mut patch = match row { Value::Object(m) => m, _ => return err("Datos no válidos.") };
        let given = patch.get("id").and_then(|v| v.as_str()).filter(|s| !s.is_empty()).map(String::from);
        let fresh = given.is_none();
        let id = given.or_else(|| crate::sync::natural(tbl, &patch)).unwrap_or_else(new_id);
        patch.insert("id".into(), json!(id));
        let cols = columns(&self.tx, tbl)?;
        let before = get(&self.tx, tbl, &id)?;
        if fresh && before.is_some() { return err("Ya existe un elemento igual."); }
        let has = |c: &str| cols.iter().any(|x| x == c);
        if has("updated_at") { patch.insert("updated_at".into(), json!(now())); }
        if before.is_none() {
            if has("created_at") { patch.insert("created_at".into(), json!(now())); }
        } else { patch.remove("created_at"); }
        let mut full = before.clone().and_then(|b| b.as_object().cloned()).unwrap_or_default();
        full.extend(patch);
        raw_put(&self.tx, tbl, &Value::Object(full))?;
        let after = must(&self.tx, tbl, &id)?;
        self.log(tbl, &id, before.as_ref(), Some(&after))?;
        Ok(id)
    }
    /// Borra una fila y resuelve sus referencias: vacía las opcionales y borra las dependientes.
    pub fn del(&self, tbl: &str, id: &str) -> Res<()> {
        let before = must(&self.tx, tbl, id)?;
        let refs: Vec<(String, String, bool)> = {
            let mut st = self.tx.prepare_cached(
                "SELECT m.name, f.\"from\", c.\"notnull\" FROM sqlite_master m, pragma_foreign_key_list(m.name) f, pragma_table_info(m.name) c \
                 WHERE m.type='table' AND f.\"table\"=?1 AND c.name=f.\"from\"")?;
            let v = st.query_map([tbl], |r| Ok((r.get(0)?, r.get(1)?, r.get::<_, i64>(2)? == 1)))?.collect::<Result<_, _>>()?;
            v
        };
        for (t, col, required) in refs {
            let ids: Vec<String> = self.tx.prepare(&format!("SELECT id FROM {t} WHERE {col}=?1"))?.query_map([id], |r| r.get(0))?.collect::<Result<_, _>>()?;
            for cid in ids {
                if get(&self.tx, &t, &cid)?.is_none() { continue; }
                if required { self.del(&t, &cid)?; } else { self.put(&t, json!({"id": cid, col.as_str(): null}))?; }
            }
        }
        raw_del(&self.tx, tbl, id)?;
        self.log(tbl, id, Some(&before), None)
    }
    pub fn commit(self) -> Res<()> { self.tx.commit()?; Ok(()) }
}

pub fn history(conn: &Connection, limit: i64) -> Res<Vec<Value>> {
    query(conn, "SELECT op_id, label, count(*) AS changes, max(undone) AS undone, min(created_at) AS created_at, max(seq) AS seq \
                 FROM audit GROUP BY op_id ORDER BY seq DESC LIMIT ?1", &[Sql::Integer(limit)])
}

/// Deshace una operación completa. Se niega si algo cambió después, para no pisar trabajo posterior.
/// Una imagen que al compartirse pasó de estar incrustada a ser un enlace sigue siendo la misma.
fn moved(was: &Value, now: &Value) -> bool { was.as_str().is_some_and(|x| x.starts_with("data:")) && now.as_str().is_some_and(|x| x.starts_with("/api/archivo?id=")) }
pub fn undo(conn: &mut Connection, op_id: Option<&str>) -> Res<String> {
    let op: Option<(String, String)> = match op_id {
        Some(o) => conn.query_row("SELECT op_id,label FROM audit WHERE op_id=?1 AND undone=0 LIMIT 1", [o], |r| Ok((r.get(0)?, r.get(1)?))).optional()?,
        None => conn.query_row("SELECT op_id,label FROM audit WHERE undone=0 ORDER BY seq DESC LIMIT 1", [], |r| Ok((r.get(0)?, r.get(1)?))).optional()?,
    };
    let Some((op, label)) = op else { return err("No hay nada que deshacer.") };
    let tx = conn.transaction()?;
    // Las filas se restauran en orden inverso; las claves foráneas se comprueban al final.
    tx.execute_batch("PRAGMA defer_foreign_keys=ON")?;
    let rows = query(&tx, "SELECT tbl,row_id,before_json,after_json FROM audit WHERE op_id=?1 ORDER BY seq DESC", &[Sql::Text(op.clone())])?;
    for r in &rows {
        let (t, id) = (r["tbl"].as_str().unwrap(), r["row_id"].as_str().unwrap());
        // La hora no cuenta: sincronizar la cambia sin que cambie nada más.
        // Se comparan los campos que existían entonces: una versión posterior puede haber añadido columnas.
        let now = get(&tx, t, id)?;
        let same = match (&now, r["after_json"].as_object()) { (None, None) => true, (Some(n), Some(a)) => a.iter().all(|(k, v)| k == "updated_at" || n[k.as_str()] == *v || moved(v, &n[k.as_str()])), _ => false };
        if !same {
            return err(format!("«{label}» no se puede deshacer: hay cambios posteriores sobre lo mismo. Deshaz antes esos cambios."));
        }
        if r["before_json"].is_null() { raw_del(&tx, t, id)? } else { raw_put(&tx, t, &r["before_json"])? }
    }
    tx.execute("UPDATE audit SET undone=1 WHERE op_id=?1", [&op])?;
    tx.commit()?;
    Ok(label)
}

/// Une el último guardado automático con el anterior si ambos tocan lo mismo y son cercanos.
/// Así escribir durante un rato cuenta como un solo paso del historial.
pub fn coalesce(conn: &Connection, tbl: &str, id: &str) -> Res<()> {
    let v = query(conn, "SELECT seq,op_id,label,tbl,row_id,undone,before_json IS NULL AS created, (julianday('now')-julianday(created_at))*1440 AS mins FROM audit ORDER BY seq DESC LIMIT 2", &[])?;
    let [new, old] = v.as_slice() else { return Ok(()) };
    let same = old["tbl"] == json!(tbl) && old["row_id"] == json!(id) && new["row_id"] == json!(id) && old["label"] == new["label"];
    if !same || old["undone"] != 0 || old["created"] != 0 || old["mins"].as_f64().unwrap_or(99.0) > 10.0 { return Ok(()); }
    let (n, o) = (new["seq"].as_i64().unwrap(), old["seq"].as_i64().unwrap());
    conn.execute_batch(&format!("BEGIN; UPDATE audit SET after_json=(SELECT after_json FROM audit WHERE seq={n}) WHERE seq={o}; DELETE FROM audit WHERE seq={n}; COMMIT;"))?;
    Ok(())
}

pub fn meta_get(conn: &Connection, key: &str) -> Res<Option<Value>> {
    let s: Option<String> = conn.query_row("SELECT value FROM meta WHERE key=?1", [key], |r| r.get(0)).optional()?;
    Ok(s.and_then(|s| serde_json::from_str(&s).ok()))
}
pub fn meta_set(conn: &Connection, key: &str, v: &Value) -> Res<()> {
    conn.execute("INSERT INTO meta(key,value) VALUES(?1,?2) ON CONFLICT(key) DO UPDATE SET value=excluded.value", params![key, v.to_string()])?;
    Ok(())
}
