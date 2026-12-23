//! Varios navegadores contra una base compartida de mentira, que fusiona como la de verdad.
use serde_json::{json, Map, Value};
use sm_core::App;
use std::collections::BTreeMap;

#[derive(Default)]
struct Server { rows: BTreeMap<(String, String), (i64, bool, Map<String, Value>)>, rev: i64 }
impl Server {
    fn push(&mut self, list: &Value) {
        for x in list.as_array().unwrap() {
            let k = (x["t"].as_str().unwrap().to_string(), x["id"].as_str().unwrap().to_string());
            let set = x["set"].as_object().cloned().unwrap_or_default();
            self.rev += 1;
            let e = self.rows.entry(k);
            match e {
                std::collections::btree_map::Entry::Vacant(v) => { v.insert((self.rev, x["del"] == true, set)); }
                std::collections::btree_map::Entry::Occupied(mut o) => {
                    let (rev, gone, data) = o.get_mut();
                    *rev = self.rev;
                    if x["old"] == true { for (a, b) in set { data.entry(a).or_insert(b); } continue; }
                    data.extend(set);
                    *gone = if x["del"] == true { true } else if x["new"] == true { false } else { *gone };
                }
            }
        }
    }
    fn since(&self, rev: i64) -> Value {
        let mut v: Vec<_> = self.rows.iter().filter(|(_, r)| r.0 > rev).collect();
        v.sort_by_key(|(_, r)| r.0);
        json!({"rows": v.iter().map(|((t, id), r)| json!({"t": t, "id": id, "data": r.2, "gone": r.1})).collect::<Vec<_>>(), "rev": self.rev, "last": true})
    }
}
struct B(App);
impl B {
    fn new() -> Self { static W: std::sync::LazyLock<Vec<u8>> = std::sync::LazyLock::new(|| App::from_bytes(None).unwrap().to_bytes().unwrap()); B(App::from_bytes(Some(&W)).unwrap()) }
    fn ok(&self, c: &str, a: Value) -> Value { self.0.call(c, &a).unwrap_or_else(|e| panic!("{c}: {}", e.0)) }
    fn save(&self, t: &str, r: Value) -> String { self.ok("save", json!({"table": t, "row": r}))["id"].as_str().unwrap().into() }
    fn list(&self, t: &str) -> Vec<Value> { self.ok("list", json!({"table": t})).as_array().unwrap().clone() }
    fn pull(&self, s: &Server) -> i64 { let r = self.ok("sync.state", json!({}))["rev"].as_i64().unwrap(); self.ok("sync.in", s.since(r)).as_i64().unwrap() }
    fn sync(&self, s: &mut Server) {
        if self.ok("sync.state", json!({}))["world"].is_null() { self.ok("sync.join", json!({"world": "w"})); }
        self.pull(s);
        loop { let o = self.ok("sync.out", json!({}))["changes"].clone(); if o.as_array().unwrap().is_empty() { break; } s.push(&o); self.ok("sync.sent", json!({"list": o})); }
        self.pull(s);
    }
}
fn same(a: &B, b: &B) { for t in sm_core::sync::TABLES.iter().filter(|t| !["photo_files", "map_items"].contains(t)) {
    let clean = |x: &B| { let mut v: Vec<Value> = x.list(t); for r in &mut v { let o = r.as_object_mut().unwrap(); o.remove("created_at"); o.remove("updated_at"); } v.sort_by_key(|r| r["id"].to_string()); v };
    assert_eq!(clean(a), clean(b), "{t}");
} }

#[test]
fn dos_mundos_nuevos_son_el_mismo() {
    let (a, b) = (B::new(), B::new());
    same(&a, &b);
    let mut s = Server::default();
    a.sync(&mut s);
    assert_eq!(s.rev, 0, "lo que viene de serie no se sube");
    assert!(a.0.lock().query_row("SELECT count(*) FROM pragma_foreign_key_check", [], |r| r.get::<_, i64>(0)).unwrap() == 0);
}

/// Convierte un mundo en uno de los de antes: identificadores al azar por todas partes.
fn old_world(edit: impl Fn(&B)) -> Vec<u8> {
    let b = B::new();
    edit(&b);
    let c = b.0.lock();
    c.execute_batch("PRAGMA foreign_keys=OFF; DELETE FROM meta WHERE key IN('ids','compartido');").unwrap();
    let mut bytes_map: std::collections::HashMap<String, String> = Default::default();
    let re = regex::Regex::new("[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}").unwrap();
    let tables: Vec<String> = c.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE 'search%'").unwrap().query_map([], |r| r.get(0)).unwrap().map(|x| x.unwrap()).collect();
    for t in tables { for col in sm_core::store::columns(&c, &t).unwrap() {
        let l: Vec<(i64, String)> = c.prepare(&format!("SELECT rowid,{col} FROM {t} WHERE typeof({col})='text' AND length({col})>=36")).unwrap().query_map([], |r| Ok((r.get(0)?, r.get(1)?))).unwrap().map(|x| x.unwrap()).collect();
        for (r, v) in l { let n = re.replace_all(&v, |m: &regex::Captures| bytes_map.entry(m[0].into()).or_insert_with(sm_core::store::new_id).clone()).to_string(); c.execute(&format!("UPDATE {t} SET {col}=?1 WHERE rowid=?2"), rusqlite::params![n, r]).unwrap(); }
    } }
    c.execute("UPDATE meta SET value=json_remove(value,'$.nuevo') WHERE key='semilla'", []).unwrap();
    drop(c);
    b.0.to_bytes().unwrap()
}
fn accept(b: &B, title: &str) -> String { let p = b.list("proposals").into_iter().find(|p| p["title"] == title).unwrap(); b.ok("proposal.accept", json!({"ids": [p["id"]], "status": "canon"}))[0].as_str().unwrap().into() }

#[test]
fn los_mundos_antiguos_de_varios_navegadores_se_suman() {
    let mk = |name: &'static str| old_world(move |b| {
        let who = b.save("entities", json!({"kind": "personaje", "name": name}));
        accept(b, "Brikios");
        let sheet = b.ok("sheet.create", json!({"character_id": who}));
        let tier = b.ok("list", json!({"table": "class_tiers", "where": {"tier": 1}}))[0]["id"].clone();
        b.0.lock().execute("INSERT INTO sheet_tiers(id,sheet_id,tier_id) VALUES(?1,?2,?3)", [&sm_core::store::new_id(), sheet.as_str().unwrap(), tier.as_str().unwrap()]).unwrap();
        b.save("entities", json!({"id": "mapa-4", "summary": format!("Lo de {name}")}));
        b.save("photos", json!({"key": format!("mundo/{who}")}));
        b.0.lock().execute("INSERT INTO meta(key,value) VALUES('mapa',?1)", [json!({"markers": [{"id": 1, "nombre": name}], "categories": [], "labels": {"custom": [], "edits": {}}, "route": []}).to_string()]).unwrap();
    });
    let open = |x: Vec<u8>| B(App::from_bytes(Some(&x)).unwrap());
    let (a, b, c) = (open(mk("Aria")), open(mk("Borin")), B::new());
    let mut s = Server::default();
    a.sync(&mut s); b.sync(&mut s); c.sync(&mut s); a.sync(&mut s);
    same(&a, &b); same(&a, &c);
    let all = c.list("entities");
    for n in ["Aria", "Borin", "Brikios"] { assert_eq!(all.iter().filter(|e| e["name"] == n).count(), 1, "{n}"); }
    assert_eq!(all.iter().find(|e| e["id"] == "mapa-4").unwrap()["summary"], "Lo de Aria", "lo que ya estaba arriba manda");
    let aria = all.iter().find(|e| e["name"] == "Aria").unwrap()["id"].clone();
    assert!(c.list("photos").iter().any(|p| p["key"] == json!(format!("mundo/{}", aria.as_str().unwrap()))));
    let sheet = c.list("sheets").into_iter().find(|x| x["character_id"] == aria).unwrap();
    assert_eq!(c.ok("sheet.view", json!({"id": sheet["id"]}))["owned"].as_array().unwrap().len(), 1);
    assert_eq!(c.ok("map.get", json!({}))["markers"].as_array().unwrap().len(), 2);
    assert!(c.ok("search", json!({"q": "borin"})).to_string().contains("Borin"));
    // El historial de cada navegador sigue sirviendo después de cambiar los identificadores.
    let rev = s.rev; a.sync(&mut s); assert_eq!(s.rev, rev, "en reposo no se sube nada");
}

#[test]
fn se_fusiona_campo_a_campo_y_los_borrados_llegan() {
    let (a, b) = (B::new(), B::new());
    let mut s = Server::default();
    a.sync(&mut s); b.sync(&mut s);
    let id = a.save("entities", json!({"kind": "lugar", "name": "Grifo", "summary": "uno"}));
    a.sync(&mut s); b.sync(&mut s);
    a.save("entities", json!({"id": id, "summary": "dos"})); b.save("entities", json!({"id": id, "name": "Grifo Real"}));
    a.sync(&mut s); b.sync(&mut s); a.sync(&mut s);
    let g = a.list("entities").into_iter().find(|e| e["id"] == json!(id)).unwrap();
    assert_eq!((&g["name"], &g["summary"]), (&json!("Grifo Real"), &json!("dos"))); same(&a, &b);
    // Lo que cambia mientras un envío está de camino no se pierde.
    a.save("entities", json!({"id": id, "summary": "tres"}));
    let o = a.ok("sync.out", json!({}))["changes"].clone(); s.push(&o);
    a.save("entities", json!({"id": id, "summary": "cuatro"})); a.ok("sync.sent", json!({"list": o}));
    a.sync(&mut s); b.sync(&mut s);
    assert_eq!(b.list("entities").iter().find(|e| e["id"] == json!(id)).unwrap()["summary"], "cuatro");
    // Dos hojas a la vez para el mismo personaje son la misma hoja.
    let p = a.save("entities", json!({"kind": "personaje", "name": "Leo"})); a.sync(&mut s); b.sync(&mut s);
    a.ok("sheet.create", json!({"character_id": p})); b.ok("sheet.create", json!({"character_id": p}));
    a.sync(&mut s); b.sync(&mut s); a.sync(&mut s); assert_eq!(a.list("sheets").len(), 1); same(&a, &b);
    // Uno borra al personaje mientras otro le añade un recuerdo; deshacer lo devuelve a todos.
    b.save("memories", json!({"character_id": p, "summary": "El mar"}));
    a.ok("delete", json!({"table": "entities", "id": p})); a.sync(&mut s); b.sync(&mut s); a.sync(&mut s);
    assert!(b.list("entities").iter().all(|e| e["id"] != json!(p)) && b.list("memories").is_empty()); same(&a, &b);
    a.ok("undo", json!({})); a.sync(&mut s); b.sync(&mut s);
    assert!(b.list("entities").iter().any(|e| e["id"] == json!(p)) && b.list("sheets").len() == 1);
    // Una fila estropeada no impide que entre el resto.
    s.push(&json!([{"t": "entities", "id": "x", "new": true, "set": {"id": "x", "kind": "nada", "name": "?"}}, {"t": "entities", "id": "y", "new": true, "set": {"id": "y", "kind": "lugar", "name": "Puerto", "campo_nuevo": 1}}]));
    b.sync(&mut s); assert!(b.list("entities").iter().any(|e| e["id"] == "y") && b.list("entities").iter().all(|e| e["id"] != "x"));
}

#[test]
fn el_mapa_lo_cambian_dos_a_la_vez_y_una_copia_recupera_sin_borrar() {
    let (a, b) = (B::new(), B::new());
    let mut s = Server::default();
    a.sync(&mut s); b.sync(&mut s);
    let m = |ids: &[i64]| json!({"markers": ids.iter().map(|i| json!({"id": i})).collect::<Vec<_>>(), "categories": [{"id": "z"}, {"id": "a"}], "labels": {"custom": [], "edits": {}}, "route": [], "scale": 1});
    a.ok("map.save", json!({"data": m(&[1]), "base": null})); a.sync(&mut s); b.sync(&mut s);
    let seen = b.ok("map.get", json!({}));
    assert_eq!(seen["categories"], json!([{"id": "z"}, {"id": "a"}]));
    a.ok("map.save", json!({"data": m(&[1, 2]), "base": m(&[1])})); b.ok("map.save", json!({"data": m(&[3]), "base": m(&[1])}));
    a.sync(&mut s); b.sync(&mut s); a.sync(&mut s);
    assert_eq!(a.ok("map.get", json!({}))["markers"], json!([{"id": 2}, {"id": 3}]));
    let lost = a.save("entities", json!({"kind": "lugar", "name": "Torre"})); a.sync(&mut s);
    let copy = a.0.to_bytes().unwrap();
    b.sync(&mut s); b.ok("delete", json!({"table": "entities", "id": lost})); b.save("entities", json!({"kind": "lugar", "name": "Faro"})); b.sync(&mut s); a.sync(&mut s);
    assert!(sm_core::sync::merge(&a.0.lock(), &copy, true).unwrap() >= 1); a.sync(&mut s); b.sync(&mut s);
    for n in ["Torre", "Faro"] { assert!(b.list("entities").iter().any(|e| e["name"] == n), "{n}"); }
    same(&a, &b);
}

#[test]
fn se_puede_deshacer_aunque_llegue_tarde_la_respuesta_de_un_envio() {
    let a = B::new();
    let mut s = Server::default();
    a.sync(&mut s);
    let get = |id: &str| a.list("entities").into_iter().find(|e| e["id"] == id).unwrap();
    let tick = || std::thread::sleep(std::time::Duration::from_millis(5));
    let id = a.save("entities", json!({"kind": "lugar", "name": "Grifo", "summary": "uno"}));
    a.sync(&mut s); tick();
    a.save("entities", json!({"id": id, "summary": "dos"}));
    let o = a.ok("sync.out", json!({}))["changes"].clone(); s.push(&o); tick();
    a.save("entities", json!({"id": id, "summary": "tres"}));
    let last = get(&id)["updated_at"].clone();
    a.ok("sync.sent", json!({"list": o})); a.pull(&s);
    assert_eq!(get(&id)["updated_at"], last, "la hora no retrocede");
    a.ok("undo", json!({})); assert_eq!(get(&id)["summary"], "dos");
    // Pero un cambio ajeno de verdad sigue protegido.
    a.sync(&mut s); tick();
    a.save("entities", json!({"id": id, "summary": "cuatro"})); a.sync(&mut s);
    s.push(&json!([{"t": "entities", "id": id, "set": {"summary": "de otro", "updated_at": "2999-01-01T00:00:00.000Z"}}])); a.pull(&s);
    assert!(a.0.call("undo", &json!({})).is_err()); assert_eq!(get(&id)["summary"], "de otro");
}
