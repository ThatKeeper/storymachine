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
