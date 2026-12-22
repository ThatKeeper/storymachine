//! Copias de seguridad consistentes, restauración y exportación a Markdown.
use crate::{err, store, Res};
use rusqlite::Connection;
use serde_json::json;
#[cfg(not(target_arch = "wasm32"))]
pub use disk::*;

pub const BAD: &str = "Esa copia está dañada o no es un mundo de esta aplicación.";

pub fn verify(c: &Connection) -> Res<()> {
    let ok: String = c.query_row("PRAGMA integrity_check", [], |r| r.get(0)).map_err(|_| BAD)?;
    let v = store::user_version(c).map_err(|_| BAD)?;
    let seeded: i64 = c.query_row("SELECT count(*) FROM meta WHERE key='semilla'", [], |r| r.get(0)).map_err(|_| BAD)?;
    if ok != "ok" || v < 1 || seeded != 1 { return err(BAD); }
    if v > store::SCHEMA_VERSION { return err("Esa copia es de una versión más nueva de la aplicación."); }
    Ok(())
}

fn safe(n: &str) -> String {
    let s: String = n.chars().map(|c| if c.is_control() || "<>:\"/\\|?*".contains(c) { '-' } else { c }).take(90).collect();
    let s = s.trim().trim_end_matches('.').to_string();
    if s.is_empty() { "sin nombre".into() } else { s }
}
/// Perfil, hoja y trama de un personaje, para la nota exportada.
fn character(c: &Connection, id: &str) -> Res<String> {
    let mut t = String::new();
    let key = || [id.to_string().into()];
    if let Some(p) = store::query(c, "SELECT * FROM profiles WHERE character_id=?1", &key())?.pop() {
        for (k, l) in [("race", "Raza"), ("age", "Edad"), ("occupation", "Oficio"), ("personality", "Personalidad"), ("wants", "Desea"), ("fears", "Teme"), ("limits", "Nunca haría"), ("voice", "Voz"), ("biography", "Historia")] {
            if let Some(v) = p[k].as_str().filter(|v| !v.is_empty()) { t += &format!("**{l}:** {v}\n\n"); }
        }
    }
    if let Some(s) = store::query(c, "SELECT id FROM sheets WHERE character_id=?1", &key())?.pop() {
        let v = crate::rules::sheet(c, s["id"].as_str().unwrap())?;
        t += &format!("## Hoja\n\nNivel {}, {} de vida\n\n", v["sheet"]["level"], v["hp"]);
        for (k, x) in v["total"].as_object().unwrap() { t += &format!("- {k}: {x}\n"); }
        for o in v["owned"].as_array().unwrap() { t += &format!("- Nivel {}: {}, {}\n", o["level"], o["class_name"].as_str().unwrap(), o["name"].as_str().unwrap()); }
        for g in v["sheet"]["genes_json"].as_array().unwrap_or(&vec![]) { t += &format!("- Rasgo: {}\n", g["name"].as_str().unwrap_or("")); }
        for g in v["sheet"]["gear_json"].as_array().into_iter().flatten() {
            let m: Vec<String> = g["minerals"].as_array().into_iter().flatten().map(|m| format!("{} ({})", m["name"].as_str().unwrap_or(""), m["text"].as_str().unwrap_or(""))).collect();
            t += &format!("- Equipo: {}, {} {}{}{}\n", g["name"].as_str().unwrap_or(""), g["sub"].as_str().unwrap_or(""), g["quality"].as_str().unwrap_or(""), if m.is_empty() { String::new() } else { format!(". {}", m.join(", ")) }, if g["on"] == true { ", puesto" } else { "" });
        }
        for i in v["sheet"]["items_json"].as_array().into_iter().flatten() { if let Some(x) = i["name"].as_str().filter(|x| !x.is_empty()) { t += &format!("- Objeto: {x} ({})\n", i["qty"].as_i64().unwrap_or(1)); } }
        for p in v["sheet"]["powers_json"].as_array().into_iter().flatten() { t += &format!("- Obtenido ({}): {}\n", p["kind"].as_str().unwrap_or("otro"), p["name"].as_str().unwrap_or("")); }
        t.push('\n');
    }
    let blocks = store::query(c, "SELECT * FROM blocks WHERE character_id=?1 ORDER BY x, y", &key())?;
    if !blocks.is_empty() { t += "## Trama\n\n"; }
    for b in &blocks {
        t += &format!("### {} ({})\n\n{}\n\n", b["title"].as_str().unwrap(), b["state"].as_str().unwrap(), b["body"].as_str().unwrap());
        for l in store::query(c, "SELECT l.label, b.title FROM block_links l JOIN blocks b ON b.id=l.to_id WHERE l.from_id=?1 ORDER BY b.y", &[b["id"].as_str().unwrap().to_string().into()])? {
            let label = l["label"].as_str().unwrap();
            t += &format!("- Sigue en: {}{}\n", l["title"].as_str().unwrap(), if label.is_empty() { String::new() } else { format!(" ({label})") });
        }
        t.push('\n');
    }
    Ok(t)
}
/// El mundo como notas compatibles con Obsidian: pares de ruta y texto.
pub fn notes(c: &Connection) -> Res<Vec<(String, String)>> {
    let mut out = vec![];
    let mut used = std::collections::HashSet::new();
    let mut write = |dir: &str, name: &str, text: String| -> Res<()> {
        let mut n = safe(name);
        let mut i = 1;
        while !used.insert(format!("{dir}/{n}").to_lowercase()) { i += 1; n = format!("{} ({i})", safe(name)); }
        out.push((format!("{dir}/{n}.md"), text));
        Ok(())
    };
    for d in store::list(c, "documents", &json!({}), None)? {
        let p = d["path"].as_str().unwrap().replace('\\', "/");
        let dir = p.rsplit_once('/').map(|x| x.0).unwrap_or("");
        let dir = std::iter::once("Documentos".to_string()).chain(dir.split('/').filter(|s| !s.is_empty() && *s != "." && *s != "..").map(safe)).collect::<Vec<_>>().join("/");
        write(&dir, d["title"].as_str().unwrap(), d["content"].as_str().unwrap().into())?;
    }
    for e in store::list(c, "entities", &json!({}), None)? {
        let id = e["id"].as_str().unwrap();
        let mut t = format!("---\ntipo: {}\nestado: {}\naliases: {}\ntags: arkenadia\n---\n# {}\n\n{}\n\n{}\n", e["kind"].as_str().unwrap(), e["status"].as_str().unwrap(), e["aliases_json"], e["name"].as_str().unwrap(), e["summary"].as_str().unwrap(), e["notes"].as_str().unwrap());
        t += &character(c, id)?;
        for r in store::query(c, "SELECT r.kind, e.name FROM relationships r JOIN entities e ON e.id=r.target_id WHERE r.source_id=?1", &[id.to_string().into()])? {
            t += &format!("- {}: [[{}]]\n", r["kind"].as_str().unwrap(), safe(r["name"].as_str().unwrap()));
        }
        write(&format!("Mundo/{}", e["kind"].as_str().unwrap()), e["name"].as_str().unwrap(), t)?;
    }
    for s in store::query(c, "SELECT s.title, s.content, s.ordinal, c.title AS ch, c.ordinal AS co, t.title AS st FROM scenes s JOIN chapters c ON c.id=s.chapter_id JOIN stories t ON t.id=c.story_id ORDER BY co, s.ordinal", &[])? {
        write(&format!("Historias/{}/{:02} {}", safe(s["st"].as_str().unwrap()), s["co"].as_i64().unwrap() + 1, safe(s["ch"].as_str().unwrap())),
            &format!("{:02} {}", s["ordinal"].as_i64().unwrap() + 1, s["title"].as_str().unwrap()), s["content"].as_str().unwrap().into())?;
    }
    Ok(out)
}

/// Copias y exportación en carpetas del equipo (aplicación de escritorio).
#[cfg(not(target_arch = "wasm32"))]
mod disk {
use super::*;
use crate::App;
use rusqlite::OpenFlags;
use serde_json::Value;
use std::{fs, path::Path};

const KEEP_AUTO: usize = 14;

pub fn create(app: &App, conn: &Connection, tag: &str) -> Res<String> {
    let dir = app.dir.join("copias");
    fs::create_dir_all(&dir)?;
    let stamp: String = store::now().chars().take(19).map(|c| if c == ':' { '-' } else { c }).collect();
    let mut name = format!("{stamp}_{tag}.arkenadia");
    let mut n = 1;
    while dir.join(&name).exists() { n += 1; name = format!("{stamp}_{tag}-{n}.arkenadia"); }
    conn.execute("VACUUM INTO ?1", [dir.join(&name).to_string_lossy()])?;
    verify_file(&dir.join(&name))?;
    if tag == "auto" {
        let mut autos: Vec<_> = list(app)?.into_iter().filter(|b| b["name"].as_str().unwrap().contains("_auto")).collect();
        while autos.len() > KEEP_AUTO { fs::remove_file(dir.join(autos.pop().unwrap()["name"].as_str().unwrap()))?; }
    }
    Ok(name)
}
pub fn daily(app: &App) -> Res<()> {
    let today = &store::now()[..10];
    if list(app)?.iter().any(|b| b["name"].as_str().unwrap().starts_with(today)) { return Ok(()); }
    let c = app.lock();
    create(app, &c, "auto")?;
    Ok(())
}
/// De la más reciente a la más antigua.
pub fn list(app: &App) -> Res<Vec<Value>> {
    let dir = app.dir.join("copias");
    if !dir.exists() { return Ok(vec![]); }
    let mut v = vec![];
    for f in fs::read_dir(dir)? {
        let f = f?;
        let n = f.file_name().to_string_lossy().into_owned();
        if n.ends_with(".arkenadia") { v.push(json!({"name": n, "bytes": f.metadata()?.len()})); }
    }
    v.sort_by(|a, b| b["name"].as_str().cmp(&a["name"].as_str()));
    Ok(v)
}
/// Restaura una copia. Antes guarda el estado actual para poder volver.
pub fn restore(app: &App, name: &str) -> Res<String> {
    if !list(app)?.iter().any(|b| b["name"] == name) { return err("No encuentro esa copia."); }
    let src = app.dir.join("copias").join(name);
    verify_file(&src)?;
    let mut c = app.lock();
    let safety = create(app, &c, "antes-de-restaurar")?;
    // Se copia dentro de la conexión abierta: si algo falla, el mundo actual sigue intacto.
    let from = Connection::open_with_flags(&src, OpenFlags::SQLITE_OPEN_READ_ONLY)?;
    rusqlite::backup::Backup::new(&from, &mut c)?.run_to_completion(500, std::time::Duration::ZERO, None)?;
    drop(from);
    *c = store::open(&app.dir.join(crate::DB))?;
    Ok(safety)
}
fn verify_file(p: &Path) -> Res<()> { verify(&Connection::open_with_flags(p, OpenFlags::SQLITE_OPEN_READ_ONLY)?) }

/// Exporta a una carpeta nueva. Nunca pisa una exportación anterior.
pub fn export(app: &App) -> Res<String> {
    let stamp: String = store::now().chars().take(19).map(|c| if c == ':' { '-' } else { c }).collect();
    let root = app.dir.join("exportaciones").join(format!("Arkenadia {stamp}"));
    if root.exists() { return err("Espera un segundo antes de volver a exportar."); }
    for (path, text) in notes(&app.lock())? {
        let p = root.join(path);
        fs::create_dir_all(p.parent().unwrap())?;
        fs::write(p, text)?;
    }
    Ok(root.to_string_lossy().into_owned())
}
}
