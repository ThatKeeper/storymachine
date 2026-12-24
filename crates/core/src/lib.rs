//! Núcleo de STORYMACHINE: todo el dominio, sin depender de la ventana ni de la IA.
pub mod ai;
pub mod backup;
pub mod canon;
pub mod combat;
pub mod lab;
pub mod dice;
pub mod docs;
pub mod rules;
pub mod store;
pub mod sync;
pub mod text;

use rusqlite::Connection;
use serde_json::{json, Value};
use std::{path::PathBuf, sync::{Mutex, MutexGuard}};
use store::Op;

pub const DB: &str = "mundo.arkenadia";

/// Error con un mensaje pensado para la persona que usa la aplicación.
#[derive(Debug)]
pub struct Error(pub String);
pub type Res<T> = Result<T, Error>;
pub fn err<T>(m: impl Into<String>) -> Res<T> { Err(Error(m.into())) }
impl From<&str> for Error { fn from(s: &str) -> Self { Error(s.into()) } }
impl From<String> for Error { fn from(s: String) -> Self { Error(s) } }
impl From<serde_json::Error> for Error { fn from(e: serde_json::Error) -> Self { Error(format!("Datos no válidos: {e}")) } }
impl From<std::io::Error> for Error { fn from(e: std::io::Error) -> Self { Error(format!("Error al leer o escribir en el disco: {e}")) } }
impl From<regex::Error> for Error { fn from(e: regex::Error) -> Self { Error(e.to_string()) } }
impl From<std::num::ParseIntError> for Error { fn from(e: std::num::ParseIntError) -> Self { Error(e.to_string()) } }
impl From<rusqlite::Error> for Error {
    fn from(e: rusqlite::Error) -> Self {
        let m = e.to_string();
        Error(if m.contains("UNIQUE") { "Ya existe un elemento igual.".into() }
            else if m.contains("CHECK") { "Algún valor está fuera de lo permitido.".into() }
            else if m.contains("FOREIGN KEY") { "Se hace referencia a algo que ya no existe.".into() }
            else if m.contains("NOT NULL") { "Falta un dato obligatorio.".into() }
            else { format!("Error de la base de datos: {m}") })
    }
}

pub struct App { pub dir: PathBuf, conn: Mutex<Connection> }

fn s<'a>(a: &'a Value, k: &str) -> Res<&'a str> { a[k].as_str().ok_or_else(|| Error(format!("Falta «{k}»."))) }

impl App {
    /// Abre (o crea) el mundo guardado en `dir`.
    #[cfg(not(target_arch = "wasm32"))]
    pub fn open(dir: &std::path::Path) -> Res<Self> {
        std::fs::create_dir_all(dir)?;
        let mut conn = store::open(&dir.join(DB))?;
        docs::seed(&mut conn)?;
        sync::settle(&conn)?;
        sync::map_split(&conn)?;
        let app = App { dir: dir.into(), conn: Mutex::new(conn) };
        backup::daily(&app)?;
        Ok(app)
    }
    /// Abre un mundo en memoria (navegador). Sin datos, crea uno nuevo.
    pub fn from_bytes(bytes: Option<&[u8]>) -> Res<Self> {
        let mut conn = store::open_bytes(bytes)?;
        docs::seed(&mut conn)?;
        sync::settle(&conn)?;
        if bytes.is_none() { sync::remember(&mut conn)?; }
        sync::map_split(&conn)?;
        sync::watch(&conn)?;
        Ok(App { dir: PathBuf::new(), conn: Mutex::new(conn) })
    }
    pub fn to_bytes(&self) -> Res<Vec<u8>> { Ok(self.lock().serialize("main")?.to_vec()) }
    pub fn changes(&self) -> u64 { self.lock().total_changes() as u64 }
    pub fn lock(&self) -> MutexGuard<'_, Connection> { self.conn.lock().unwrap_or_else(|p| p.into_inner()) }

    /// Punto de entrada único para la ventana de escritorio y las pruebas.
    pub fn call(&self, cmd: &str, a: &Value) -> Res<Value> {
        match cmd {
            #[cfg(not(target_arch = "wasm32"))]
            "ai.run" => return ai::run(self, a),
            "ai.record" => return ai::pasted(self, a),
            #[cfg(not(target_arch = "wasm32"))]
            "backup.restore" => return Ok(json!(backup::restore(self, s(a, "name")?)?)),
            #[cfg(not(target_arch = "wasm32"))]
            "backup.list" => return Ok(json!(backup::list(self)?)),
            #[cfg(not(target_arch = "wasm32"))]
            "export" => return Ok(json!(backup::export(self)?)),
            _ => {}
        }
        let mut c = self.lock();
        let branch = a["branch"].as_str().unwrap_or("principal");
        Ok(match cmd {
            #[cfg(not(target_arch = "wasm32"))]
            "backup.create" => json!(backup::create(self, &c, "manual")?),
            "list" => json!(store::list(&c, s(a, "table")?, &a["where"], a["order"].as_str())?),
            "get" => { let t = s(a, "table")?; if t == "meta" || t == "audit" { return err("Tabla no permitida."); } store::must(&c, t, s(a, "id")?)? }
            "save" => {
                let t = s(a, "table")?;
                if !store::EDITABLE.contains(&t) { return err("Tabla no permitida."); }
                validate(&c, t, &a["row"])?;
                let op = Op::begin(&mut c, a["label"].as_str().unwrap_or("Cambio"))?;
                let id = op.put(t, a["row"].clone())?;
                op.commit()?;
                if a["coalesce"] == true { store::coalesce(&c, t, &id)?; }
                store::must(&c, t, &id)?
            }
            "delete" => {
                let (t, id) = (s(a, "table")?, s(a, "id")?);
                if !store::EDITABLE.contains(&t) && t != "encounters" { return err("Tabla no permitida."); }
                if t == "branches" && id == "principal" { return err("La línea principal no se puede borrar."); }
                let op = Op::begin(&mut c, a["label"].as_str().unwrap_or("Borrado"))?;
                let mut keys: Vec<String> = vec![];
                if t == "entities" { for x in store::query(op.conn(), "SELECT gear_json FROM sheets WHERE character_id=?1", &[id.to_string().into()])? { keys.extend(x["gear_json"].as_array().into_iter().flatten().filter_map(|g| g["id"].as_str().map(|g| format!("equipo/{g}")))); } }
                op.del(t, id)?;
                // Las fotos de una ficha o un documento se van con él.
                if let Some(at) = match t { "entities" => Some("mundo"), "documents" => Some("documentos"), _ => None } { keys.push(format!("{at}/{id}")); }
                for k in keys { for p in store::query(op.conn(), "SELECT id FROM photos WHERE key=?1", &[k.into()])? { op.del("photos", s(&p, "id")?)?; } }
                op.commit()?;
                Value::Null
            }
            "photo.list" => json!(store::query(&c, "SELECT p.id,p.position,f.image,f.thumb FROM photos p JOIN photo_files f ON f.photo_id=p.id WHERE p.key=?1 ORDER BY p.position,p.created_at", &[s(a, "key")?.to_string().into()])?),
            // Una miniatura por entrada; un personaje sin fotos usa su retrato.
            "photo.covers" => {
                let mut out = serde_json::Map::new();
                for sql in ["SELECT 'mundo/'||character_id AS key, image AS thumb FROM portraits", "SELECT p.key,f.thumb FROM photos p JOIN photo_files f ON f.photo_id=p.id ORDER BY p.position DESC,p.created_at DESC"] {
                    for r in store::query(&c, sql, &[])? { out.insert(s(&r, "key")?.to_string(), r["thumb"].clone()); }
                }
                Value::Object(out)
            }
            "photo.add" => {
                let (key, files) = (s(a, "key")?.trim(), a["files"].as_array().filter(|f| !f.is_empty()).ok_or("Falta «files».")?);
                if key.is_empty() { return err("Falta «key»."); }
                for f in files { if !picture(&f["image"]) || !picture(&f["thumb"]) { return err("Esa imagen no se puede usar."); } }
                let op = Op::begin(&mut c, a["label"].as_str().unwrap_or("Añadir fotos"))?;
                let last: i64 = op.conn().query_row("SELECT coalesce(max(position),-1) FROM photos WHERE key=?1", [key], |r| r.get(0))?;
                for (i, f) in files.iter().enumerate() {
                    let id = op.put("photos", json!({"key": key, "position": last + 1 + i as i64}))?;
                    op.put("photo_files", json!({"photo_id": id, "image": f["image"], "thumb": f["thumb"]}))?;
                }
                op.commit()?;
                Value::Bool(true)
            }
            "undo" => json!(store::undo(&mut c, a["op_id"].as_str())?),
            "history" => json!(store::history(&c, a["limit"].as_i64().unwrap_or(100))?),
            "history.detail" => json!(store::query(&c, "SELECT tbl,row_id,before_json,after_json FROM audit WHERE op_id=?1 ORDER BY seq LIMIT 200", &[s(a, "op_id")?.to_string().into()])?),
            "search" => json!(canon::search(&c, s(a, "q")?, 40)?),
            "home" => home(&c)?,
            "calendar" => json!({"year": canon::YEAR, "months": canon::MONTHS.map(|(n, e, b)| json!({"name": n, "season": e, "biday": b}))}),
            "import" => {
                let op = Op::begin(&mut c, "Importar documentos")?;
                let mut out = vec![];
                for f in a["files"].as_array().ok_or("Falta «files».")? {
                    let (p, st) = (s(f, "path")?, docs::import(&op, &format!("Importados/{}", s(f, "path")?), s(f, "content")?)?.1);
                    out.push(json!({"path": p, "state": st}));
                }
                op.commit()?;
                json!(out)
            }
            "documents" => json!(store::query(&c, "SELECT id,title,path,doc_type,status,private,version,length(content) AS size FROM documents ORDER BY path", &[])?),
            // Secciones de los documentos de una carpeta, para las vistas de razas, bestiario y genética.
            "folder" => {
                let mut out = vec![];
                let many = a["prefix"].as_array().cloned().unwrap_or_else(|| vec![a["prefix"].clone()]);
                for p in many {
                    let p = p.as_str().ok_or("Falta «prefix».")?.to_string();
                    out.extend(store::query(&c, "SELECT s.id,s.heading,s.level,s.body,s.document_id,d.path,d.title FROM sections s JOIN documents d ON d.id=s.document_id WHERE substr(d.path,1,length(?1))=?1 ORDER BY d.path,s.ordinal", &[p.into()])?);
                }
                json!(out)
            }
            "proposal.accept" => {
                let op = Op::begin(&mut c, "Aceptar propuesta")?;
                let mut out = vec![];
                for id in a["ids"].as_array().ok_or("Falta «ids».")? { out.push(canon::accept(&op, id.as_str().unwrap_or(""), s(a, "status")?, a.get("payload"))?); }
                op.commit()?;
                json!(out)
            }
            "proposal.reject" => {
                let op = Op::begin(&mut c, "Descartar propuesta")?;
                for id in a["ids"].as_array().ok_or("Falta «ids».")? {
                    if store::must(op.conn(), "proposals", id.as_str().unwrap_or(""))?["state"] != "pendiente" { return err("Esta propuesta ya se revisó."); }
                    op.put("proposals", json!({"id": id, "state": "rechazada"}))?;
                }
                op.commit()?;
                Value::Null
            }
            "knowledge.can_know" => canon::can_know(&c, s(a, "character_id")?, s(a, "fact_id")?, a["day"].as_i64(), branch)?,
            "knowledge.all" => json!(canon::known_facts(&c, s(a, "character_id")?, a["day"].as_i64(), branch)?),
            "timeline" => {
                let rows = store::query(&c, "SELECT e.*, l.name AS location, (SELECT group_concat(x.name, ', ') FROM event_participants p JOIN entities x ON x.id=p.entity_id WHERE p.event_id=e.id) AS people FROM events e LEFT JOIN entities l ON l.id=e.location_id ORDER BY e.day IS NOT NULL, coalesce(e.day, e.sort_key), e.sort_key, e.title", &[])?;
                json!(canon::visible(&c, rows, branch, None)?)
            }
            "scene.check" => json!(canon::check_scene(&c, s(a, "id")?)?),
            "rules.get" => store::must(&c, "rulesets", rules::ID)?,
            "rules.save" => { let op = Op::begin(&mut c, "Cambiar reglas")?; rules::save(&op, &a["definition"])?; op.commit()?; Value::Null }
            "sheet.create" => { let op = Op::begin(&mut c, "Crear ficha")?; let id = rules::new_sheet(&op, s(a, "character_id")?)?; op.commit()?; json!(id) }
            "character.create" => {
                if !a["image"].is_null() { validate(&c, "portraits", &json!({"image": a["image"]}))?; }
                let op = Op::begin(&mut c, "Crear personaje")?; let id = rules::new_character(&op, a)?; op.commit()?; json!(id)
            }
            // Todos los personajes con lo que muestra la galería.
            "characters" => {
                let mut out = store::query(&c, "SELECT e.id,e.name,e.summary,e.status,e.lore,p.race,p.occupation,i.image,s.id AS sheet_id,s.level FROM entities e LEFT JOIN profiles p ON p.character_id=e.id LEFT JOIN portraits i ON i.character_id=e.id LEFT JOIN sheets s ON s.character_id=e.id WHERE e.kind='personaje' AND e.status<>'descartado' ORDER BY s.id IS NULL, e.updated_at DESC, e.name", &[])?;
                for r in &mut out {
                    let Some(id) = r["sheet_id"].as_str().map(String::from) else { continue };
                    let v = rules::sheet(&c, &id)?;
                    let mut names: Vec<Value> = vec![];
                    for t in v["owned"].as_array().unwrap() { if !names.contains(&t["class_name"]) { names.push(t["class_name"].clone()); } }
                    (r["total"], r["hp"], r["classes"]) = (v["total"].clone(), v["hp"].clone(), json!(names));
                }
                json!(out)
            }
            // Varias filas en un solo paso del historial (mover una rama entera, crear un bloque ya unido).
            "save.many" => {
                let rows = a["rows"].as_array().ok_or("Falta «rows».")?;
                let op = Op::begin(&mut c, a["label"].as_str().unwrap_or("Cambio"))?;
                let mut out = vec![];
                for r in rows {
                    let t = s(r, "table")?;
                    if !store::EDITABLE.contains(&t) { return err("Tabla no permitida."); }
                    validate(op.conn(), t, &r["row"])?;
                    out.push(op.put(t, r["row"].clone())?);
                }
                op.commit()?;
                json!(out)
            }
            "sheet.view" => rules::sheet(&c, s(a, "id")?)?,
            "roll" => roll(&mut c, a)?,
            "challenge" => challenge(&mut c, a)?,
            "combat.create" => {
                let title = s(a, "title")?.trim();
                if title.is_empty() { return err("Ponle un nombre al encuentro."); }
                let st = combat::Combat::new(dice::Rng::from_entropy().0);
                let op = Op::begin(&mut c, "Crear encuentro")?;
                let id = op.put("encounters", json!({"title": title, "state_json": serde_json::to_value(st)?}))?;
                op.commit()?;
                store::must(&c, "encounters", &id)?
            }
            "combat.do" => {
                let id = s(a, "id")?;
                let r = rules::current(&c)?;
                let mut st: combat::Combat = serde_json::from_value(store::must(&c, "encounters", id)?["state_json"].clone())?;
                match s(a, "do")? {
                    "add" => st.add(serde_json::from_value(a["fighter"].clone())?)?,
                    "add_sheet" => {
                        st.add(sheet_fighter(&c, s(a, "sheet_id")?, s(a, "side")?)?.0)?;
                    }
                    "start" => st.start()?,
                    "act" => st.act(&a["args"], &r)?,
                    "adjust" => st.adjust(&a["args"], &r)?,
                    _ => return err("Orden desconocida."),
                }
                let op = Op::begin(&mut c, "Combate")?;
                op.put("encounters", json!({"id": id, "state_json": serde_json::to_value(st)?}))?;
                op.commit()?;
                store::must(&c, "encounters", id)?
            }
            // Personajes listos para el laboratorio, con las habilidades que tienen en su hoja.
            "lab.sheets" => a["ids"].as_array().into_iter().flatten().map(|x| {
                // Un texto pide la hoja tal como está; con `puesto` se prueba con esas piezas y no se guarda.
                let id = x.as_str().or(x["id"].as_str()).unwrap_or("");
                let mut v = match x["puesto"].as_array() { Some(on) => rules::sheet_with(&c, id, &on.iter().filter_map(Value::as_str).collect::<Vec<_>>())?, None => rules::sheet(&c, id)? };
                let f = fighter_of(&c, &v, "A")?;
                v.as_object_mut().unwrap().remove("available");
                v["fighter"] = json!(f); v["key"] = x["key"].clone();
                Ok(v)
            }).collect::<Res<Vec<_>>>()?.into(),
            "lab.battle" => {
                let r = rules::current(&c)?;
                drop(c); // la simulación no bloquea la base de datos
                let m: Vec<lab::Member> = serde_json::from_value(a["members"].clone())?;
                let seed = a["seed"].as_str().and_then(|x| x.parse().ok()).unwrap_or_else(|| dice::Rng::from_entropy().0);
                lab::battle(&m, a["runs"].as_u64().unwrap_or(500) as usize, seed, a["escondite"].as_i64().unwrap_or(10).clamp(0, 30), &r)?
            }
            "discord.split" => json!(text::split_message(s(a, "text")?, 2000)),
            "discord.save" => discord_save(&mut c, a)?,
            // Marcadores, rutas y etiquetas del mapa: viajan con el mundo y sus copias.
            "map.get" => sync::map_get(&c)?,
            "map.save" => { if !a["data"].is_object() || a["data"].to_string().len() > 4_000_000 { return err("Los datos del mapa no son válidos."); } sync::map_save(&c, &a["data"], &a["base"])?; Value::Null }
            _ if cmd.starts_with("sync.") => sync::call(&c, &cmd[5..], a)?,
            "ai.status" => ai::status(&c)?,
            "ai.settings" => { ai::save_settings(&c, &a["settings"])?; ai::status(&c)? }
            #[cfg(not(target_arch = "wasm32"))]
            "ai.preview" => json!(ai::build(&c, a)?),
            // En la web la consulta se copia a mano, así que lleva dentro las instrucciones.
            #[cfg(target_arch = "wasm32")]
            "ai.preview" => json!(format!("{}\n\n{}", ai::SYSTEM, ai::build(&c, a)?)),
            "prefs.get" => store::meta_get(&c, "preferencias")?.unwrap_or(json!({})),
            "prefs.set" => { store::meta_set(&c, "preferencias", &a["value"])?; Value::Null }
            "diagnostics" => json!({"version": env!("CARGO_PKG_VERSION"), "schema": store::user_version(&c)?, "folder": self.dir, "integrity": c.query_row("PRAGMA integrity_check", [], |r| r.get::<_, String>(0))?}),
            _ => return err(format!("Orden desconocida: {cmd}")),
        })
    }
}

/// Una imagen incrustada, o la dirección de una que ya está en la base compartida.
fn picture(v: &Value) -> bool { v.as_str().is_some_and(|x| x.len() <= 600_000 && ["/api/archivo?id=", "data:image/webp;base64,", "data:image/jpeg;base64,", "data:image/png;base64,"].iter().any(|p| x.starts_with(p))) }

/// Comprobaciones que la base de datos no puede expresar.
fn validate(c: &Connection, t: &str, row: &Value) -> Res<()> {
    let key = match t { "entities" | "branches" | "classes" => "name", "facts" => "statement", "memories" => "summary", "events" | "stories" | "chapters" | "scenes" | "discord_posts" | "blocks" => "title", _ => "" };
    if !key.is_empty() && row.get(key).is_some_and(|v| v.as_str().is_none_or(|x| x.trim().is_empty())) { return err("Escribe un nombre o un texto antes de guardar."); }
    if t == "documents" && ["content", "hash", "path"].iter().any(|k| row.get(k).is_some()) { return err("El documento original no se modifica desde aquí."); }
    if t == "sheet_tiers" { rules::can_take(c, row)?; }
    if t == "portraits" && !picture(&row["image"]) { return err("Esa imagen no se puede usar como retrato."); }
    if t == "block_links" && row.get("from_id").is_some() {
        let (from, to) = (row["from_id"].as_str().unwrap_or(""), row["to_id"].as_str().unwrap_or(""));
        let (f, g) = (store::must(c, "blocks", from)?, store::must(c, "blocks", to)?);
        if f["character_id"] != g["character_id"] || row["character_id"] != f["character_id"] { return err("Los dos bloques deben ser del mismo personaje."); }
        // La trama avanza: seguir las ramas desde el destino nunca debe volver al inicio.
        let loops: i64 = c.query_row("WITH RECURSIVE r(id) AS (SELECT ?1 UNION SELECT l.to_id FROM block_links l JOIN r ON l.from_id=r.id) SELECT count(*) FROM r WHERE id=?2", [to, from], |r| r.get(0))?;
        if loops > 0 { return err("Esa unión haría que la historia volviera sobre sí misma."); }
    }
    if t == "branches" {
        let (id, mut p) = (row["id"].as_str().unwrap_or(""), row["parent_id"].as_str().map(String::from));
        if row.get("parent_id").is_some() && id == "principal" && p.is_some() { return err("La línea principal no puede depender de otra."); }
        while let Some(x) = p { if x == id { return err("Una línea temporal no puede depender de sí misma."); } p = store::must(c, "branches", &x)?["parent_id"].as_str().map(String::from); }
    }
    Ok(())
}

fn home(c: &Connection) -> Res<Value> {
    let n = |sql: &str| -> Res<i64> { Ok(c.query_row(sql, [], |r| r.get(0))?) };
    Ok(json!({
        "proposals": n("SELECT count(*) FROM proposals WHERE state='pendiente'")?,
        "contradictions": n("SELECT count(*) FROM contradictions WHERE state='pendiente'")?,
        "documents": n("SELECT count(*) FROM documents")?,
        "entities": n("SELECT count(*) FROM entities WHERE status<>'descartado'")?,
        "discord": n("SELECT count(*) FROM discord_parts WHERE state='enviado'")?,
        "scenes": store::query(c, "SELECT s.id,s.title,s.updated_at,substr(s.content,-420) AS tail,length(s.content) AS size,t.title AS story FROM scenes s JOIN chapters h ON h.id=s.chapter_id JOIN stories t ON t.id=h.story_id ORDER BY s.updated_at DESC LIMIT 4", &[])?,
        "encounters": store::query(c, "SELECT id,title,updated_at FROM encounters WHERE status='activo' ORDER BY updated_at DESC LIMIT 4", &[])?,
        "characters": store::query(c, "SELECT id,name,summary,status FROM entities WHERE kind='personaje' AND lore=0 AND status<>'descartado' ORDER BY updated_at DESC LIMIT 6", &[])?,
        "events": store::query(c, "SELECT id,title,day,status FROM events WHERE day IS NOT NULL AND status<>'descartado' AND branch_id='principal' ORDER BY day", &[])?,
    }))
}

/// Estadísticas de quien tira, como (base, bono fijo).
fn sheet_stats(c: &Connection, a: &Value) -> Res<(Value, Value)> {
    match a["sheet_id"].as_str().filter(|x| !x.is_empty()) { Some(id) => { let v = rules::sheet(c, id)?; Ok((v["sheet"]["stats_json"].clone(), v["bonus"].clone())) } None => Ok((a["stats"].clone(), Value::Null)) }
}
fn save_roll(c: &mut Connection, label: &str, expr: &str, seed: u64, res: Value) -> Res<Value> {
    let op = Op::begin(c, "Tirada")?;
    let id = op.put("rolls", json!({"label": label, "expression": expr, "seed": seed.to_string(), "result_json": res, "total": res["total"]}))?;
    // Las tiradas son un registro: no se deshacen.
    op.conn().execute("DELETE FROM audit WHERE op_id=?1", [&op.id])?;
    op.commit()?;
    store::must(c, "rolls", &id)
}
/// El combatiente que sale de una hoja: su dado, sus bonos, sus armas y lo que lleva puesto.
fn sheet_fighter(c: &Connection, id: &str, side: &str) -> Res<(combat::Fighter, Value)> {
    let v = rules::sheet(c, id)?;
    Ok((fighter_of(c, &v, side)?, v))
}
fn fighter_of(c: &Connection, v: &Value, side: &str) -> Res<combat::Fighter> {
    let id = v["sheet"]["id"].as_str().unwrap_or("");
    let e = store::must(c, "entities", v["sheet"]["character_id"].as_str().unwrap())?;
    let hunter = v["owned"].as_array().unwrap().iter().any(|t| t["class_name"] == "Cazador" && t["tier"] == 0);
    let (weapons, atk_extra, def_extra, reduce) = rules::arms(v);
    let hp = v["hp"].as_i64().unwrap();
    Ok(combat::Fighter { weapons, atk_extra, def_extra, reduce, dice: serde_json::from_value(v["dice"].clone())?, name: e["name"].as_str().unwrap().into(), side: side.into(), sheet_id: Some(id.into()),
        stats: serde_json::from_value(v["sheet"]["stats_json"].clone())?, bonus: serde_json::from_value(v["bonus"].clone())?, hp, hp_max: hp,
        absolute_stat: if hunter { "Destreza" } else { "Fuerza" }.into(), ..Default::default() })
}
fn roll(c: &mut Connection, a: &Value) -> Res<Value> {
    let (st, bonus) = sheet_stats(c, a)?;
    let mut e = s(a, "expression")?.to_string();
    // «1dFuerza» de un personaje lleva también los dados de sus pasivas y de lo que lleva puesto.
    if let Some(id) = a["sheet_id"].as_str().filter(|x| !x.is_empty()) {
        let v = rules::sheet(c, id)?;
        for t in e.clone().split(['+', '-']) {
            let Some(st) = t.trim().split_once(['d', 'D']).filter(|(k, _)| k.trim().chars().all(|c| c.is_ascii_digit())).and_then(|(_, f)| docs::stat(f)) else { continue };
            if let Some(d) = v["dice"][st].as_str().filter(|d| !d.is_empty()) { e = format!("{e}+{d}"); }
        }
    }
    let e = e.as_str();
    let mut rng = a["seed"].as_str().and_then(|x| x.parse().ok()).map(dice::Rng).unwrap_or_else(dice::Rng::from_entropy);
    let seed = rng.0;
    let r = dice::roll(e, &|x| Some((st[x].as_i64()?, bonus[x].as_i64().unwrap_or(0))), &mut rng)?;
    save_roll(c, a["label"].as_str().unwrap_or(""), e, seed, r)
}
fn challenge(c: &mut Connection, a: &Value) -> Res<Value> {
    let (st, bonus) = sheet_stats(c, a)?;
    let k = s(a, "stat")?;
    let rules = rules::current(c)?;
    let mut rng = dice::Rng::from_entropy();
    let seed = rng.0;
    let r = dice::challenge(st[k].as_i64().unwrap_or(0) + bonus[k].as_i64().unwrap_or(0), a["dc"].as_i64().unwrap_or(10), a["mode"].as_i64().unwrap_or(0), &rules, &mut rng);
    save_roll(c, a["label"].as_str().unwrap_or(""), &format!("Desafío de {k}"), seed, r)
}

/// Guarda un mensaje largo y lo reparte en trozos de 2.000 caracteres.
/// Los trozos que no cambian conservan su estado de aprobación.
fn discord_save(c: &mut Connection, a: &Value) -> Res<Value> {
    let text_ = s(a, "content")?;
    let title = s(a, "title")?;
    if title.trim().is_empty() || text_.trim().is_empty() { return err("Escribe un título y un texto."); }
    let op = Op::begin(c, "Guardar mensaje de Discord")?;
    let mut row = json!({"title": title, "content": text_});
    for k in ["id", "scene_id", "ai_assisted"] { if !a[k].is_null() { row[k] = a[k].clone(); } }
    let id = op.put("discord_posts", row)?;
    let mut old = store::list(op.conn(), "discord_parts", &json!({"post_id": id}), Some("ordinal"))?;
    for (i, t) in text::split_message(text_, 2000).into_iter().enumerate() {
        let mut p = json!({"post_id": id, "ordinal": i, "content": t});
        if let Some(k) = old.iter().position(|o| o["content"] == p["content"]) { p["id"] = old.remove(k)["id"].clone(); }
        op.put("discord_parts", p)?;
    }
    for o in old { op.del("discord_parts", o["id"].as_str().unwrap())?; }
    op.commit()?;
    store::must(c, "discord_posts", &id)
}
