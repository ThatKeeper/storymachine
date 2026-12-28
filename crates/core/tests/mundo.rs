//! Pruebas de integración sobre el mundo real de Arkenadia y sus documentos.
use serde_json::{json, Value};
use sm_core::{dice::Rng, App};
use std::sync::LazyLock;

/// La carga inicial se hace una vez; cada prueba trabaja sobre su propia copia.
static SEED: LazyLock<tempfile::TempDir> = LazyLock::new(|| { let d = tempfile::tempdir().unwrap(); drop(App::open(d.path()).unwrap()); d });
struct T { app: App, _d: tempfile::TempDir }
/// Nombres del Mapa del Mundo Conocido, que ya vienen con ficha.
const PLACES: usize = 75;
impl T {
    fn new() -> Self {
        let d = tempfile::tempdir().unwrap();
        std::fs::copy(SEED.path().join(sm_core::DB), d.path().join(sm_core::DB)).unwrap();
        T { app: App::open(d.path()).unwrap(), _d: d }
    }
    fn ok(&self, c: &str, a: Value) -> Value { self.app.call(c, &a).unwrap_or_else(|e| panic!("{c}: {}", e.0)) }
    fn no(&self, c: &str, a: Value) -> String { match self.app.call(c, &a) { Err(e) => e.0, Ok(v) => panic!("{c} debía fallar: {v}") } }
    fn save(&self, t: &str, r: Value) -> String { self.ok("save", json!({"table": t, "row": r}))["id"].as_str().unwrap().into() }
    fn list(&self, t: &str, w: Value) -> Vec<Value> { self.ok("list", json!({"table": t, "where": w})).as_array().unwrap().clone() }
    fn person(&self, n: &str) -> String { self.save("entities", json!({"kind": "personaje", "name": n})) }
}

#[test]
fn carga_inicial_fiel_a_los_documentos() {
    let t = T::new();
    let docs = t.list("documents", json!({}));
    let root = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../../contenido/documentos");
    assert_eq!(docs.len(), 49);
    for d in &docs {
        assert_eq!(d["status"], "borrador");
        assert_eq!(d["content"].as_str().unwrap(), std::fs::read_to_string(root.join(d["path"].as_str().unwrap())).unwrap());
    }
    // Nada entra en el mundo sin aprobación.
    assert!(t.list("entities", json!({})).iter().all(|e| e["kind"] == "lugar" && !e["map_json"].is_null()) && t.list("events", json!({})).is_empty());
    assert_eq!(t.list("contradictions", json!({"state": "pendiente"})).len(), 18);
    let classes = t.list("classes", json!({}));
    for c in &classes {
        let tiers = t.list("class_tiers", json!({"class_id": c["id"]}));
        let mut n: Vec<i64> = tiers.iter().map(|x| x["tier"].as_i64().unwrap()).collect();
        n.sort();
        assert_eq!(n, (0..=8).collect::<Vec<_>>(), "{}", c["name"]);
        for x in tiers.iter().filter(|x| x["tier"].as_i64().unwrap() > 0) {
            assert!(!x["requirements_json"].as_object().unwrap().is_empty(), "{} {}", c["name"], x["name"]);
            assert!(!x["body"].as_str().unwrap().is_empty());
        }
        assert_eq!(tiers.iter().filter(|x| x["kind"] == "bono").count(), 4, "{}", c["name"]);
    }
    assert_eq!((classes.iter().filter(|c| c["base"] == 1).count(), classes.len()), (6, 42));
    // Guerrero T8 y «Acción Mayor» = Regular.
    let g = classes.iter().find(|c| c["name"] == "Guerrero").unwrap();
    let t8 = t.list("class_tiers", json!({"class_id": g["id"], "tier": 8})).remove(0);
    assert_eq!((t8["name"].as_str().unwrap(), &t8["requirements_json"]), ("Campeón del Acero", &json!({"Fuerza": 35})));
    let major: Vec<_> = t.list("class_tiers", json!({})).into_iter().filter(|x| x["body"].as_str().unwrap().contains("Acción Mayor")).collect();
    assert!(major.len() >= 5 && major.iter().all(|x| x["action"] == "Regular"));
}

#[test]
fn propuestas_se_aplican_una_sola_vez_y_se_deshacen() {
    let t = T::new();
    let p = t.list("proposals", json!({"state": "pendiente"}));
    assert!(p.len() > 50, "{}", p.len());
    let brikios = p.iter().find(|x| x["title"] == "Brikios").unwrap();
    assert!(brikios["section_id"].is_string());
    t.ok("proposal.accept", json!({"ids": [brikios["id"]], "status": "canon"}));
    assert_eq!(t.list("entities", json!({"status": "canon"})).len(), PLACES + 1);
    assert!(t.no("proposal.accept", json!({"ids": [brikios["id"]], "status": "canon"})).contains("ya se revisó"));
    t.ok("undo", json!({}));
    assert_eq!(t.list("entities", json!({})).len(), PLACES);
    assert_eq!(t.list("proposals", json!({"state": "pendiente"})).len(), p.len());
    // Todas las propuestas del lore son aplicables.
    let ids: Vec<_> = p.iter().map(|x| x["id"].clone()).collect();
    t.ok("proposal.accept", json!({"ids": ids, "status": "borrador"}));
}

#[test]
fn un_personaje_solo_sabe_lo_que_puede_saber() {
    let t = T::new();
    let (ana, leo, eva) = (t.person("Ana"), t.person("Leo"), t.person("Eva"));
    let ev = t.save("events", json!({"title": "El pacto", "day": 100}));
    t.save("event_participants", json!({"event_id": ev, "entity_id": ana}));
    let f = t.save("facts", json!({"statement": "Hubo un pacto", "event_id": ev, "secret": 1}));
    let k = |w: &str, d: i64| t.ok("knowledge.can_know", json!({"character_id": w, "fact_id": f, "day": d}));
    assert_eq!((k(&ana, 99)["state"].as_str(), k(&ana, 100)["state"].as_str()), (Some("ignora"), Some("sabe")));
    t.save("knowledge", json!({"character_id": leo, "fact_id": f, "state": "sabe", "told_by_id": ana, "day": 200}));
    assert_eq!(k(&leo, 199)["state"], "ignora");
    let x = k(&leo, 200);
    assert!(x["state"] == "sabe" && x["chain"].as_array().unwrap().len() == 2 && x["warning"].is_null(), "{x}");
    assert_eq!(k(&eva, 9999)["state"], "ignora");
    // Fuente imposible: Ana se lo cuenta antes de que ocurra.
    t.save("knowledge", json!({"character_id": eva, "fact_id": f, "state": "sabe", "told_by_id": ana, "day": 50}));
    assert!(k(&eva, 60)["warning"].as_str().unwrap().contains("Ana"));
    // Contárselo en círculo no cuelga la consulta.
    t.save("knowledge", json!({"character_id": ana, "fact_id": f, "state": "sospecha", "told_by_id": leo, "day": 300}));
    assert_eq!(k(&ana, 300)["state"], "sospecha");
}

#[test]
fn las_ramas_no_se_mezclan() {
    let t = T::new();
    let ana = t.person("Ana");
    let f = t.save("facts", json!({"statement": "X"}));
    let b = t.save("branches", json!({"name": "Y si…", "parent_id": "principal", "diverge_day": 100}));
    let k = |d: i64, b: &str| t.ok("knowledge.can_know", json!({"character_id": ana, "fact_id": f, "day": d, "branch": b}))["state"].as_str().unwrap().to_string();
    t.save("knowledge", json!({"character_id": ana, "fact_id": f, "state": "sabe", "day": 150}));
    assert_eq!((k(200, "principal"), k(200, &b)), ("sabe".into(), "ignora".into()));
    t.save("knowledge", json!({"character_id": ana, "fact_id": f, "state": "sospecha", "day": 120, "branch_id": b}));
    assert_eq!((k(130, "principal"), k(130, &b)), ("ignora".into(), "sospecha".into()));
    assert!(t.no("save", json!({"table": "branches", "row": {"id": b, "parent_id": b}})).contains("sí misma"));
    assert!(t.no("delete", json!({"table": "branches", "id": "principal"})).contains("principal"));
}

#[test]
fn aviso_de_continuidad_en_escenas() {
    let t = T::new();
    let (ana, leo) = (t.person("Ana"), t.person("Leo"));
    let f = t.save("facts", json!({"statement": "La puerta está abierta"}));
    let st = t.save("stories", json!({"title": "H"}));
    let ch = t.save("chapters", json!({"story_id": st, "title": "1"}));
    let s = t.save("scenes", json!({"chapter_id": ch, "title": "E", "day": 500, "content": "Leo entra."}));
    t.save("scene_cast", json!({"scene_id": s, "entity_id": ana}));
    t.save("scene_facts", json!({"scene_id": s, "entity_id": ana, "fact_id": f}));
    let ev = t.save("events", json!({"title": "La caída", "day": 400}));
    t.save("event_participants", json!({"event_id": ev, "entity_id": ana, "role": "muere"}));
    let r = t.ok("scene.check", json!({"id": s})).to_string();
    for w in ["no consta que pueda saberlo", "murió en", "nombra a Leo"] { assert!(r.contains(w), "{r}"); }
    t.save("knowledge", json!({"character_id": ana, "fact_id": f, "state": "sabe", "day": 10}));
    t.save("scene_cast", json!({"scene_id": s, "entity_id": leo}));
    t.ok("delete", json!({"table": "events", "id": ev}));
    assert_eq!(t.ok("scene.check", json!({"id": s})), json!([]));
}

#[test]
fn borrar_y_deshacer_restaura_todo() {
    let t = T::new();
    let (ana, leo) = (t.person("Ana"), t.person("Leo"));
    t.save("relationships", json!({"source_id": ana, "target_id": leo, "kind": "hermana", "trust": 3}));
    t.save("profiles", json!({"character_id": ana, "wants": "Volver"}));
    let ev = t.save("events", json!({"title": "E", "location_id": ana}));
    let before: Vec<_> = ["entities", "relationships", "profiles", "events"].iter().map(|x| t.list(x, json!({}))).collect();
    t.ok("delete", json!({"table": "entities", "id": ana}));
    assert!(t.list("relationships", json!({})).is_empty());
    assert!(t.ok("get", json!({"table": "events", "id": ev}))["location_id"].is_null());
    t.ok("undo", json!({}));
    let mut after: Vec<_> = ["entities", "relationships", "profiles", "events"].iter().map(|x| t.list(x, json!({}))).collect();
    assert_eq!(before, after);
    // No pisa cambios posteriores.
    t.save("entities", json!({"id": leo, "summary": "uno"}));
    let op = t.ok("history", json!({}))[0]["op_id"].clone();
    t.save("entities", json!({"id": leo, "summary": "dos"}));
    assert!(t.no("undo", json!({"op_id": op})).contains("cambios posteriores"));
    after.clear();
    // El guardado automático continuo es un solo paso del historial.
    let auto = |x: &str| t.ok("save", json!({"table": "entities", "row": {"id": leo, "summary": x}, "label": "Escribir", "coalesce": true}));
    for x in ["a", "ab", "abc"] { auto(x); }
    t.ok("undo", json!({}));
    assert_eq!(t.ok("get", json!({"table": "entities", "id": leo}))["summary"], "dos");
}

#[test]
fn copias_restauracion_y_exportacion() {
    let t = T::new();
    t.person("Ana");
    let b = t.ok("backup.create", json!({}));
    t.person("Leo");
    let safety = t.ok("backup.restore", json!({"name": b}));
    assert_eq!(t.list("entities", json!({})).len(), PLACES + 1);
    t.ok("backup.restore", json!({"name": safety}));
    assert_eq!(t.list("entities", json!({})).len(), PLACES + 2);
    std::fs::write(t.app.dir.join("copias/rota.arkenadia"), "basura").unwrap();
    t.no("backup.restore", json!({"name": "rota.arkenadia"}));
    t.no("backup.restore", json!({"name": "../mundo.arkenadia"}));
    assert_eq!(t.list("entities", json!({})).len(), PLACES + 2);
    let dir = std::path::PathBuf::from(t.ok("export", json!({})).as_str().unwrap());
    assert!(dir.join("Mundo/personaje/Ana.md").exists());
    let src = std::fs::read(std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../../contenido/documentos/Lore/Lore completo.md")).unwrap();
    assert_eq!(std::fs::read(dir.join("Documentos/Lore/Lore completo.md")).unwrap(), src);
}

#[test]
fn reimportar_conserva_referencias() {
    let t = T::new();
    let imp = |c: &str| t.ok("import", json!({"files": [{"path": "a.md", "content": c}]}))[0]["state"].as_str().unwrap().to_string();
    assert_eq!(imp("# Uno\nx\n# Dos\ny"), "nuevo");
    let d = t.list("documents", json!({"path": "Importados/a.md"})).remove(0);
    let two = t.list("sections", json!({"document_id": d["id"], "heading": "Dos"})).remove(0);
    let e = t.save("entities", json!({"kind": "lugar", "name": "L", "section_id": two["id"]}));
    assert_eq!((imp("# Uno\nx\n# Dos\ny"), imp("# Cero\n# Dos\nnuevo")), ("igual".into(), "actualizado".into()));
    assert_eq!(t.ok("get", json!({"table": "entities", "id": e}))["section_id"], two["id"]);
    assert_eq!(t.list("sections", json!({"id": two["id"]}))[0]["body"], "nuevo");
    assert!(t.no("save", json!({"table": "documents", "row": {"id": d["id"], "content": "z"}})).contains("original"));
}

#[test]
fn busca_sin_acentos() {
    let t = T::new();
    for q in ["nazhur", "NÁZHUR", "campeon acero", "a\"b* OR ("] { let r = t.ok("search", json!({"q": q})); if !q.contains('"') { assert!(!r.as_array().unwrap().is_empty(), "{q}"); } }
}

#[test]
fn ficha_y_reglas_editables() {
    let t = T::new();
    let ana = t.person("Ana");
    let id = t.ok("sheet.create", json!({"character_id": ana}));
    let v = || t.ok("sheet.view", json!({"id": id}));
    assert_eq!((v()["hp"].as_i64(), v()["warnings"].as_array().unwrap().len()), (Some(25), 0));
    let g = t.list("classes", json!({"name": "Guerrero"})).remove(0);
    let tier = |n: i64| t.list("class_tiers", json!({"class_id": g["id"], "tier": n})).remove(0)["id"].clone();
    t.save("sheet_tiers", json!({"sheet_id": id, "tier_id": tier(0), "level": 0}));
    t.save("sheet_tiers", json!({"sheet_id": id, "tier_id": tier(1), "level": 1}));
    assert!(v()["warnings"].to_string().contains("mejoras de clase"));
    t.save("sheets", json!({"id": id, "level": 1, "stats_json": {"Fuerza": 11, "Constitución": 5, "Inteligencia": 5, "Arcano": 5, "Carisma": 5, "Destreza": 5}}));
    let x = v();
    assert_eq!((x["total"]["Fuerza"].as_i64(), x["spent"].as_i64(), x["warnings"].as_array().unwrap().len()), (Some(14), Some(6), 0), "{}", x["warnings"]);
    let mut r = t.ok("rules.get", json!({}))["definition_json"].clone();
    r["personaje"]["vida_por_constitucion"] = json!(8);
    t.ok("rules.save", json!({"definition": r}));
    assert_eq!(v()["hp"], 40);
    r["personaje"]["vida_por_constitucion"] = json!("ocho");
    t.no("rules.save", json!({"definition": r}));
    r["personaje"].as_object_mut().unwrap().remove("vida_por_constitucion");
    t.no("rules.save", json!({"definition": r}));
}

fn fighter(n: &str, side: &str, st: i64) -> Value {
    let s: serde_json::Map<_, _> = sm_core::docs::STATS.iter().map(|x| (x.to_string(), json!(st))).collect();
    json!({"name": n, "side": side, "stats": s, "hp": st * 5, "hp_max": st * 5})
}
#[test]
fn combate_completo_y_deshacer() {
    let t = T::new();
    let id = t.ok("combat.create", json!({"title": "Duelo"}))["id"].clone();
    let go = |d: &str, x: Value| { let mut a = json!({"id": id, "do": d}); a.as_object_mut().unwrap().extend(x.as_object().unwrap().clone()); t.app.call("combat.do", &a) };
    go("add", json!({"fighter": fighter("A", "A", 25)})).unwrap();
    assert!(go("start", json!({})).is_err());
    go("add", json!({"fighter": fighter("B", "B", 25)})).unwrap();
    let st = go("start", json!({})).unwrap()["state_json"].clone();
    let (cur, oth) = (st["fighters"][0]["id"].clone(), st["fighters"][1]["id"].clone());
    let act = |x: Value| go("act", json!({"args": x}));
    // Alcances y acciones por turno.
    assert!(act(json!({"action": "atacar", "target": oth, "stat": "Destreza"})).unwrap_err().0.contains("0 m"));
    assert!(act(json!({"actor": oth, "action": "caminar", "dir": "alejar"})).unwrap_err().0.contains("turno"));
    act(json!({"action": "caminar", "dir": "alejar"})).unwrap();
    let after = act(json!({"action": "atacar", "target": oth, "stat": "Fuerza"})).unwrap();
    assert!(act(json!({"action": "atacar", "target": oth, "stat": "Fuerza"})).unwrap_err().0.contains("regular"));
    t.ok("undo", json!({}));
    // Mismo estado, misma tirada: el azar también se restaura.
    assert_eq!(act(json!({"action": "atacar", "target": oth, "stat": "Fuerza"})).unwrap()["state_json"], after["state_json"]);
    go("adjust", json!({"args": {"id": oth, "field": "damage", "value": 999}})).unwrap();
    let s = go("adjust", json!({"args": {"id": oth, "field": "heal", "value": 41}})).unwrap()["state_json"].clone();
    assert!(!s["fighters"][1]["downed"].is_null());
    let s = go("adjust", json!({"args": {"id": oth, "field": "heal", "value": 1}})).unwrap()["state_json"].clone();
    assert!(s["fighters"][1]["downed"].is_null() && s["fighters"][1]["hp"] == 42);
    let _ = cur;
}

#[test]
fn laboratorio_reproducible() {
    let t = T::new();
    let one = |n: &str, side: &str, extra: Value| { let mut m = json!({"fighter": fighter(n, side, 25), "ataques": [{"name": "Fuerza", "stat": "Fuerza", "kind": "Normal"}], "grupo": n}); for (k, v) in extra.as_object().unwrap() { m[k] = v.clone(); } m };
    let go = |m: Vec<Value>, runs: usize| t.ok("lab.battle", json!({"members": m, "runs": runs, "seed": "42"}));
    let wins = |x: &Value| x["wins"][0].as_f64().unwrap() / x["runs"].as_f64().unwrap();
    // La misma semilla da el mismo resultado y dos iguales quedan igualados.
    let even = go(vec![one("A", "A", json!({})), one("B", "B", json!({}))], 600);
    assert_eq!(even, go(vec![one("A", "A", json!({})), one("B", "B", json!({}))], 600));
    assert!((0.42..0.58).contains(&wins(&even)), "{}", wins(&even));
    assert_eq!(even["wins"].as_array().unwrap().iter().map(|x| x.as_i64().unwrap()).sum::<i64>(), 600);
    // Contra más enemigos se gana menos, y dos contra dos vuelve a igualarse.
    let versus = |a: usize, b: usize| wins(&go((0..a).map(|_| one("A", "A", json!({}))).chain((0..b).map(|_| one("B", "B", json!({})))).collect(), 300));
    assert!(versus(1, 2) < 0.15); assert!((0.38..0.62).contains(&versus(2, 2))); assert!(versus(2, 3) < 0.35);
    // Autocacería: el 1d2 reparte los ataques a medias; en normal no se tira y solo usa el que más rinde.
    let mut beast = one("Bestia", "B", json!({"auto": true, "ataques": [{"name": "Fuerza", "stat": "Fuerza"}, {"name": "Arcano", "stat": "Arcano"}]}));
    beast["fighter"]["stats"]["Arcano"] = json!(5);
    let x = go(vec![one("A", "A", json!({})), beast.clone()], 300);
    let r = &x["members"][1]["rolls"];
    let share = r[0].as_f64().unwrap() / (r[0].as_f64().unwrap() + r[1].as_f64().unwrap());
    assert!((0.45..0.55).contains(&share), "{share}");
    assert!(x["sample"]["log"].as_array().unwrap().iter().any(|l| l.as_str().unwrap().contains("ataque de Arcano")));
    beast["auto"] = json!(false);
    let y = go(vec![one("A", "A", json!({})), beast.clone()], 300);
    assert_eq!(y["members"][1]["rolls"], json!([0, 0]));
    assert!(!y["sample"]["log"].to_string().contains("con Arcano")); assert!(wins(&y) < wins(&x));
    // Una habilidad se usa, respeta su recarga y mejora el resultado; varios dados cuentan en la criatura.
    let strong = json!({"habilidades": [{"name": "Doble tajo", "hueco": "regular", "cd": 4, "golpes": 2, "objetivos": 1}]});
    let z = go(vec![one("A", "A", strong), one("B", "B", json!({}))], 400);
    assert!(wins(&z) > wins(&even) + 0.1); let used = z["members"][0]["used"].as_array().unwrap().iter().find(|u| u[0] == "Doble tajo").unwrap()[1].as_f64().unwrap();
    assert!(used >= 1.0 && used <= z["rounds"]["p90"].as_f64().unwrap() / 4.0 + 1.0, "{used}");
    beast["fighter"]["count"] = json!({"Fuerza": 3});
    assert!(wins(&go(vec![one("A", "A", json!({})), beast], 200)) < 0.1);
    // Una mejora que se cura con vida llena no se malgasta.
    let healer = json!({"habilidades": [{"name": "Trago", "hueco": "menor", "cd": 3, "cura": "2d10"}]});
    let h = go(vec![one("A", "A", healer), one("B", "B", json!({}))], 200);
    assert!(h["members"][0]["healed"].as_f64().unwrap() > 5.0); assert!(wins(&h) > wins(&even));
    let used = |x: &Value, k: usize, n: &str| x["members"][k]["used"].as_array().unwrap().iter().find(|u| u[0] == n).map_or(0.0, |u| u[1].as_f64().unwrap());
    // Quien tiene una estadística claramente mejor no la cambia por otra, ni aunque lleve arma de las dos.
    let mut bard = one("Cantor", "A", json!({"ataques": [{"name": "Vara", "stat": "Arcano", "extra": "1d10", "kind": "Gélido"}, {"name": "Laúd", "stat": "Carisma", "kind": "Normal"}]}));
    bard["fighter"]["stats"]["Carisma"] = json!(40); bard["fighter"]["stats"]["Arcano"] = json!(20);
    let x = go(vec![bard.clone(), one("B", "B", json!({}))], 200);
    assert_eq!(x["members"][0]["with"].as_array().unwrap().len(), 1); assert_eq!(x["members"][0]["with"][0][0], "Carisma");
    // Lo que alcanza a un solo aliado se usa, y ayuda: escudo, cura por turnos y mejora de ataque.
    let team = |s: Value| go(vec![one("Cantor", "A", json!({"habilidades": s})), one("Amigo", "A", json!({})), one("B", "B", json!({})), one("C", "B", json!({}))], 250);
    let alone = wins(&team(json!([])));
    for (n, s) in [("Auryl", json!({"hueco": "menor", "cd": 10, "uno": true, "escudo": "36"})), ("Miren", json!({"hueco": "menor", "cd": 10, "uno": true, "grupo": [{"nombre": "Miren", "turnos": 3, "cura": "1d18+6"}]})), ("Crescendo", json!({"hueco": "menor", "cd": 8, "uno": true, "grupo": [{"nombre": "Crescendo", "turnos": 3, "ataque": "4d5"}]})), ("Tempo", json!({"hueco": "menor", "cd": 1, "manda": true})), ("Fuente", json!({"hueco": "menor", "cd": 8, "alcanza": 1, "enemigos": [{"nombre": "Fuente", "turnos": 3, "fuente": true}]}))] {
        let mut s = s; s["name"] = json!(n);
        let x = team(json!([s]));
        assert!(used(&x, 0, n) > 0.5, "{n} no se usa"); assert!(wins(&x) > alone + 0.05, "{n}: {} contra {alone}", wins(&x));
    }
    // La sobrearmadura no se defiende y no vuelve hasta cinco turnos después de romperse.
    let x = go(vec![one("A", "A", json!({"habilidades": [{"name": "Muro", "hueco": "menor", "cd": 1, "escudo": "5"}]})), one("B", "B", json!({}))], 200);
    assert!(used(&x, 0, "Muro") <= x["rounds"]["p90"].as_f64().unwrap() / 5.0 + 1.5); assert!(x["sample"]["log"].to_string().contains("La sobrearmadura no se defiende"));
    // Volver de una caída y curar con sobrearmadura.
    let x = go(vec![one("A", "A", json!({"rasgos": {"corazon_pct": 50}})), one("B", "B", json!({}))], 300);
    assert!(wins(&x) > wins(&even) + 0.1);
    let x = go(vec![one("A", "A", json!({"rasgos": {"cura_golpe": "1d10", "escudo_cura": "1d15"}})), one("B", "B", json!({}))], 300);
    assert!(wins(&x) > wins(&even) + 0.1);
    for bad in [vec![one("A", "A", json!({}))], (0..17).map(|k| one("A", if k > 8 { "B" } else { "A" }, json!({}))).collect(), vec![one("A", "A", json!({"ataques": []})), one("B", "B", json!({}))]] { t.no("lab.battle", json!({"members": bad})); }
}

/// A quien está escondido no le llega nada de sus rivales, ni en área ni de rebote, hasta que lo encuentran.
#[test]
fn laboratorio_nadie_ataca_a_quien_no_ve() {
    let t = T::new();
    let one = |n: &str, side: &str, extra: Value| { let mut m = json!({"fighter": fighter(n, side, 25), "ataques": [{"name": "Fuerza", "stat": "Fuerza", "kind": "Normal"}], "grupo": n}); for (k, v) in extra.as_object().unwrap() { m[k] = v.clone(); } m };
    let shade = |late: bool| one("Ana", "A", json!({"trato": {"sigilo": if late { "final" } else { "" }}, "rasgos": {"sigilo": {"entra": true, "menor": true, "ventaja": 1, "mas": 4}}, "habilidades": [{"name": "Dagas", "hueco": "regular", "cd": 3, "golpes": 3, "objetivos": 1, "acecha": true}]}));
    let foe = json!({"bestia": true, "rasgos": {"contraataca": true}, "habilidades": [
        {"name": "Barrido", "hueco": "regular", "cd": 1, "golpes": 1, "objetivos": 5},
        {"name": "Chillido", "hueco": "menor", "cd": 1, "alcanza": 99, "enemigos": [{"nombre": "Aturullado", "turnos": 2, "menos_ataque": "2"}]},
        {"name": "Tormenta", "hueco": "regular", "cd": 4, "golpes": 1, "objetivos": 5, "prepara": 1}]});
    let (mut hid, mut found) = (0, 0);
    for seed in 1..=60 {
        // Con y sin un compañero que podría cubrirla o al que podrían cubrir.
        let mut team = vec![shade(seed % 3 > 0), one("Bruto", "B", foe.clone())];
        if seed % 2 == 0 { team.push(one("Leo", "A", json!({"habilidades": [{"name": "Desvío", "hueco": "defensiva", "cd": 1, "defensa": "desvia"}]}))); }
        let x = t.ok("lab.battle", json!({"members": team, "runs": 1, "seed": seed.to_string(), "escondite": 5}));
        let mut dark = false;
        for l in x["sample"]["log"].as_array().unwrap().iter().filter_map(Value::as_str) {
            if l == "Ana entra en sigilo." { dark = true; hid += 1; } else if l == "Ana sale del sigilo." { dark = false; }
            if l.contains("busca a Ana") && l.contains("lo encuentra") && !l.contains("no lo") { found += 1; }
            assert!(!(dark && (l.contains(" ataca a Ana ") || l.starts_with("Ana: Aturullado"))), "semilla {seed}: {l}\n{}", x["sample"]["log"]);
        }
    }
    assert!(hid > 40 && found > 5, "{hid} veces escondida, {found} encontrada");
}

/// Quien suma otra estadística al buscar suma los puntos: 20 de Inteligencia y 10 de Arcano son 1d20+3.
#[test]
fn laboratorio_buscar_con_dos_estadisticas() {
    let t = T::new();
    let go = |see: Value| {
        let mut b = fighter("B", "B", 5); b["stats"]["Inteligencia"] = json!(20); b["stats"]["Arcano"] = json!(10);
        let a = json!({"fighter": fighter("A", "A", 25), "ataques": [{"name": "Fuerza", "stat": "Fuerza", "kind": "Normal"}], "grupo": "A", "trato": {"sigilo": "final"}, "rasgos": {"sigilo": {"entra": true, "menor": true, "ventaja": 1}}});
        let b = json!({"fighter": b, "ataques": [{"name": "Fuerza", "stat": "Fuerza", "kind": "Normal"}], "grupo": "B", "bestia": true, "rasgos": {"sigilo": see}});
        (1..40).flat_map(|s| t.ok("lab.battle", json!({"members": [a, b], "runs": 1, "seed": s.to_string(), "escondite": 5}))["sample"]["log"].as_array().unwrap().iter().filter_map(|l| l.as_str().filter(|l| l.contains("B busca a A")).map(String::from)).collect::<Vec<_>>()).collect::<Vec<_>>()
    };
    let (one, two) = (go(json!({})), go(json!({"ve_stat": "Arcano"})));
    assert!(!one.is_empty() && one.iter().all(|l| l.contains("1d20+2")), "{one:?}");
    assert!(!two.is_empty() && two.iter().all(|l| l.contains("1d20+3")), "{two:?}");
}

/// «+1dx» es un dado más del mismo tipo, y el de los pactos solo vale contra el marcado.
#[test]
fn laboratorio_un_dado_mas() {
    let t = T::new();
    let go = |mine: Value, foe: Value| {
        let m = |n: &str, x: Value| { let mut f = fighter(n, if n == "A" { "A" } else { "B" }, 20); f["stats"]["Arcano"] = json!(20); let mut m = json!({"fighter": f, "ataques": [{"name": "Arcano", "stat": "Arcano", "kind": "Normal"}], "grupo": n}); for (k, v) in x.as_object().unwrap() { m[k] = v.clone(); } m };
        let x = t.ok("lab.battle", json!({"members": [m("A", foe), m("B", mine)], "runs": 600, "seed": "5"}));
        (x["wins"][1].as_f64().unwrap() / 600.0, x["sample"]["log"].to_string())
    };
    let die = json!({"estados": [{"nombre": "Dominio", "turnos": 999, "ataque": "1dx", "defensa": "1dx"}]});
    let (plain, _) = go(json!({}), json!({}));
    let (more, _) = go(die, json!({}));
    let (flat, _) = go(json!({"estados": [{"nombre": "Dominio", "turnos": 999, "ataque": "1d20", "defensa": "1d20"}]}), json!({}));
    assert!(more > plain + 0.2 && (more - flat).abs() < 0.05, "{plain} {more} {flat}");
    // Sin marcar a nadie no suma; marcado, lo mismo que un dado más.
    let pact = |who: &str| go(json!({"rasgos": {"pacto": "1dx"}, "trato": {"pacto": who}}), json!({}));
    let ((none, _), (hit, log)) = (pact(""), pact("A"));
    assert!((none - plain).abs() < 0.05 && (hit - more).abs() < 0.05 && log.contains("Pacto Quebrado"), "{none} {hit}");
}

#[test]
fn laboratorio_con_sigilo() {
    let t = T::new();
    let one = |n: &str, side: &str, extra: Value| { let mut m = json!({"fighter": fighter(n, side, 25), "ataques": [{"name": "Fuerza", "stat": "Fuerza", "kind": "Normal"}], "grupo": n}); for (k, v) in extra.as_object().unwrap() { m[k] = v.clone(); } m };
    let go = |a: Value, b: Value, dc: i64| t.ok("lab.battle", json!({"members": [one("A", "A", a), one("B", "B", b)], "runs": 200, "seed": "42", "escondite": dc}));
    let wins = |x: &Value| x["wins"][0].as_f64().unwrap() / 200.0;
    let used = |x: &Value, k: usize, n: &str| x["members"][k]["used"].as_array().unwrap().iter().find(|u| u[0] == n).map_or(0.0, |u| u[1].as_f64().unwrap());
    let shade = |x: Value| { let mut s = json!({"entra": true, "menor": true, "ventaja": 1}); for (k, v) in x.as_object().unwrap() { s[k] = v.clone(); } json!({"rasgos": {"sigilo": s}}) };
    let plain = go(json!({}), json!({}), 10);
    // Esconderse ayuda y da golpes que saltan la defensa; sin dónde esconderse no se intenta, y cuanto más difícil, menos rinde.
    let x = go(shade(json!({})), json!({}), 10);
    assert!(wins(&x) > wins(&plain) + 0.1, "{} contra {}", wins(&x), wins(&plain));
    assert!(used(&x, 0, "Ataque desde sigilo") > 0.5);
    // Por defecto se esconde y golpea en el mismo turno; si espera al final, el rival tiene tiempo de buscarlo.
    let mut late = shade(json!({})); late["trato"] = json!({"sigilo": "final"}); let late = go(late, json!({}), 10);
    assert!(used(&late, 1, "Detectar Sigilo") > 0.2 && used(&x, 1, "Detectar Sigilo") < used(&late, 1, "Detectar Sigilo"));
    let mut never = shade(json!({})); never["trato"] = json!({"sigilo": "nunca"}); assert_eq!(used(&go(never, json!({}), 10), 0, "Entrar en Sigilo"), 0.0);
    assert!(x["sample"]["log"].to_string().contains("entra en sigilo") && x["sample"]["log"].to_string().contains("sale del sigilo"));
    assert_eq!(used(&go(shade(json!({})), json!({}), 0), 0, "Entrar en Sigilo"), 0.0);
    assert!(used(&go(shade(json!({"siempre": true})), json!({}), 0), 0, "Entrar en Sigilo") > 0.5);
    assert!(used(&go(shade(json!({})), json!({}), 20), 0, "Ataque desde sigilo") < used(&x, 0, "Ataque desde sigilo"));
    // Tras salir se espera: nunca más de un golpe escondido cada cuatro turnos.
    assert!(used(&x, 0, "Ataque desde sigilo") <= x["rounds"]["p90"].as_f64().unwrap() / 4.0 + 1.0);
    // Quien lo ve todo de cerca no deja esconderse, y el centinela se defiende también de esos golpes.
    assert_eq!(used(&go(shade(json!({})), json!({"rasgos": {"sigilo": {"ve_cerca": 3}}}), 10), 0, "Entrar en Sigilo"), 0.0);
    assert!(wins(&go(shade(json!({})), json!({"rasgos": {"sigilo": {"centinela": true}}}), 10)) < wins(&x));
    // Lo que pide estar escondido no sale sin estarlo; tras atacar se vuelve a esconder y el señuelo evita un golpe.
    let storm = json!([{"name": "Tormenta", "hueco": "regular", "cd": 12, "golpes": 5, "objetivos": 1, "pide_sigilo": true, "se_defiende": true}]);
    assert_eq!(used(&go(json!({"habilidades": storm}), json!({}), 10), 0, "Tormenta"), 0.0);
    let mut kit = shade(json!({})); kit["habilidades"] = storm; assert!(used(&go(kit, json!({}), 10), 0, "Tormenta") > 0.1);
    let smoke = json!({"habilidades": [{"name": "Humo", "hueco": "menor", "cd": 5, "oculta": "tras_atacar"}, {"name": "Señuelo", "hueco": "defensiva", "cd": 8, "defensa": "senuelo"}]});
    let y = go(smoke, json!({}), 10); assert!(used(&y, 0, "Humo") > 0.5 && used(&y, 0, "Señuelo") > 0.3 && wins(&y) > wins(&plain));
    let total = go(json!({"habilidades": [{"name": "Paso", "hueco": "regular", "cd": 10, "oculta": "total"}]}), json!({}), 10);
    assert!(used(&total, 0, "Paso") > 0.3);
}

#[test]
fn laboratorio_se_comporta_como_se_pide() {
    let t = T::new();
    let one = |n: &str, side: &str, extra: Value| { let mut m = json!({"fighter": fighter(n, side, 25), "ataques": [{"name": "Fuerza", "stat": "Fuerza", "kind": "Normal"}], "grupo": n}); for (k, v) in extra.as_object().unwrap() { m[k] = v.clone(); } m };
    let go = |m: Vec<Value>| t.ok("lab.battle", json!({"members": m, "runs": 200, "seed": "42"}));
    let wins = |x: &Value| x["wins"][0].as_f64().unwrap() / 200.0;
    let used = |x: &Value, k: usize, n: &str| x["members"][k]["used"].as_array().unwrap().iter().find(|u| u[0] == n).map_or(0.0, |u| u[1].as_f64().unwrap());
    let plain = go(vec![one("A", "A", json!({})), one("B", "B", json!({}))]);
    let log = |x: &Value| x["sample"]["log"].to_string();
    // Una criatura no esquiva ni ataca en sacrificio; un personaje sí, y se puede pedir o prohibir a cualquiera.
    let nimble = |x: Value| { let mut m = one("B", "B", x); m["fighter"]["stats"]["Destreza"] = json!(60); m };
    let dodges = |x: Value| go(vec![one("A", "A", json!({})), nimble(x)])["members"][1]["dodges"].as_f64().unwrap();
    assert!(dodges(json!({})) > 0.3); assert_eq!(dodges(json!({"bestia": true})), 0.0); assert_eq!(dodges(json!({"trato": {"esquiva": "nunca"}})), 0.0);
    assert!(dodges(json!({"bestia": true, "trato": {"esquiva": "convenga"}})) > 0.3);
    let bold = |x: Value| used(&go(vec![one("A", "A", json!({})), one("B", "B", x)]), 1, "Ataque de sacrificio");
    assert_eq!(bold(json!({"bestia": true})), 0.0); assert!(bold(json!({"bestia": true, "trato": {"sacrificio": "siempre"}})) > 0.8);
    assert!(bold(json!({"bestia": true, "rasgos": {"sacrificio_libre": true}})) > 0.5); assert_eq!(bold(json!({"trato": {"sacrificio": "nunca"}})), 0.0);
    // El objetivo que se pide es el que recibe los golpes.
    let aim = |o: &str| { let x = go(vec![one("A", "A", json!({"trato": {"objetivo": o}})), one("B", "B", json!({})), one("C", "B", json!({}))]); (x["members"][1]["taken"].as_f64().unwrap(), x["members"][2]["taken"].as_f64().unwrap()) };
    let (b, c) = aim("=C"); assert!(c > b * 2.0, "{b} {c}"); let (b, c) = aim("=B"); assert!(b > c * 2.0, "{b} {c}");
    // Turno 0: el adalid marca y el ejecutor empieza a acechar sin gastar nada.
    let calm = json!([{"name": "Presencia", "hueco": "menor", "cd": 0, "inicio": true, "marca": true, "grupo": [{"nombre": "Presencia", "turnos": 99, "defensa": "1d15"}]}]);
    let x = go(vec![one("A", "A", json!({"habilidades": calm})), one("B", "B", json!({}))]);
    assert!(log(&x).contains("empieza con Presencia activa")); assert_eq!(used(&x, 0, "Presencia"), 1.0); assert!(wins(&x) > wins(&plain) + 0.1);
    let x = go(vec![one("A", "A", json!({"rasgos": {"acecho": ["d5", 3]}})), one("B", "B", json!({}))]);
    assert!(log(&x).contains("marca a B antes de empezar") && wins(&x) > wins(&plain));
    // Con más de un rival, el ejecutor pega a otro hasta tener tres cargas y guarda su golpe fuerte para el marcado.
    let hunt = |how: &str| go(vec![one("A", "A", json!({"trato": {"marca": how, "sacrificio": "nunca"}, "rasgos": {"acecho": ["d5", 3]}, "habilidades": [{"name": "Tajo", "hueco": "regular", "cd": 5, "golpes": 1, "objetivos": 1, "extra": "2d10"}]})), one("B", "B", json!({})), one("C", "B", json!({}))]);
    let x = hunt(""); let l: Vec<&str> = x["sample"]["log"].as_array().unwrap().iter().filter_map(Value::as_str).collect();
    let prey = l.iter().find_map(|s| s.strip_prefix("A marca a ")).unwrap().split(' ').next().unwrap();
    let first = |what: &str| l.iter().position(|s| s.starts_with(what)).unwrap_or(usize::MAX);
    let mark = first(&format!("A ataca a {prey} "));
    assert!(mark < usize::MAX && first(&format!("La marca de A sobre {prey} sube a 3 de 3")) < mark && l[mark - 1] == format!("A descarga su marca sobre {prey}: 3 cargas."), "{l:#?}");
    assert!(l.windows(2).any(|w| w[0] == "A usa Tajo." && w[1].ends_with(": 3 cargas.")), "{l:#?}");
    assert!(used(&x, 0, "Golpe con todas las cargas") > used(&hunt("libre"), 0, "Golpe con todas las cargas"));
    // En Daga Relámpago solo el primer golpe sale del sigilo, aunque Factor Sorpresa no lo descubra.
    let mut both = 0;
    for seed in 1..=150 {
        let x = t.ok("lab.battle", json!({"members": [one("A", "A", json!({"trato": {"sacrificio": "nunca"}, "rasgos": {"iniciativa": 30, "sigilo": {"entra": true, "menor": true, "ventaja": 1}, "escaramuzas": ["factor sorpresa"]}, "habilidades": [{"name": "Daga", "hueco": "regular", "cd": 6, "golpes": 2, "objetivos": 1, "acecha": true, "cuando": "oculto"}]})), one("B", "B", json!({}))], "runs": 1, "seed": seed.to_string(), "escondite": 5}));
        let l: Vec<&str> = x["sample"]["log"].as_array().unwrap().iter().filter_map(Value::as_str).collect();
        for k in (0..l.len()).filter(|k| l[*k] == "A usa Daga.") {
            let turn: Vec<&str> = l[k + 1..].iter().copied().take_while(|s| !s.starts_with("B ataca") && !s.starts_with("Ronda")).collect();
            let hits: Vec<&&str> = turn.iter().filter(|s| s.starts_with("A ataca a B")).collect();
            if hits.len() < 2 || !turn.contains(&"A golpea sin dejarse ver.") { continue; }
            both += 1;
            assert!(!hits[0].contains("B defiende") && ["B defiende", "B intenta esquivar", "B saca"].iter().any(|w| hits[1].contains(w)) && turn.contains(&"A sale del sigilo."), "{turn:#?}");
        }
    }
    assert!(both > 5, "{both}");
    // Bonos con condición y respuestas.
    let helps = |r: Value| { let x = go(vec![one("A", "A", json!({"rasgos": r.clone()})), one("B", "B", json!({}))]); assert!(wins(&x) > wins(&plain) + 0.04, "{r}: {} contra {}", wins(&x), wins(&plain)); };
    for r in [json!({"bonos": [{"en": "ataque", "si": "vida_bajo", "n": 50, "dado": "2d10"}]}), json!({"bonos": [{"en": "defensa", "si": "siempre", "dado": "1d10"}]}), json!({"bonos": [{"en": "reduce", "si": "siempre", "dado": "3"}]}), json!({"al": [{"cuando": "defiendo", "cura": "1d10"}]}), json!({"al": [{"cuando": "recibo", "cac": 1, "dano": "1d5"}]}), json!({"fenix": true}), json!({"minimo": 12}), json!({"ante_pct": {"Normal": -30}})] { helps(r); }
    // Los estados duran lo que dicen los rasgos de quien los recibe, y a quien es inmune no le tocan.
    let poison = |r: Value| go(vec![one("A", "A", json!({"ataques": [{"name": "Fuerza", "stat": "Fuerza", "kind": "Tóxico"}]})), one("B", "B", json!({"rasgos": r}))]);
    let base = wins(&poison(json!({}))); assert!(wins(&poison(json!({"inmune_a": ["veneno"]}))) < base - 0.04); assert!(wins(&poison(json!({"mitades": ["veneno"]}))) <= base);
    // Escaramuzas: una por ronda como mucho, y solo cuando se da su condición.
    let x = go(vec![one("A", "A", json!({"rasgos": {"escaramuzas": ["dedo en la llaga"]}, "ataques": [{"name": "Fuerza", "stat": "Fuerza", "kind": "Sangrado"}]})), one("B", "B", json!({}))]);
    let k = used(&x, 0, "Dedo en la Llaga"); assert!(k > 0.5 && k <= x["rounds"]["p90"].as_f64().unwrap(), "{k}");
    assert_eq!(used(&go(vec![one("A", "A", json!({"rasgos": {"escaramuzas": ["dedo en la llaga", "abrelatas"]}})), one("B", "B", json!({}))]), 0, "Dedo en la Llaga"), 0.0);
    // Cubrir a los demás, cargas de castigo y retirada.
    let x = go(vec![one("A", "A", json!({"habilidades": [{"name": "Retribución", "hueco": "defensiva", "cd": 12, "defensa": "castigo", "coste_pct": 10}]})), one("B", "B", json!({}))]); assert!(used(&x, 0, "Retribución") > 0.8);
    let x = go(vec![one("A", "A", json!({"trato": {"huye": 40}})), one("B", "B", json!({}))]); assert!(x["members"][0]["fled"].as_f64().unwrap() > 0.05);
    // Un mínimo al dado, un paso más corto, empujar sin golpear y un estado que vuelve a quien lo puso.
    helps(json!({"bonos": [{"en": "suelo", "si": "siempre", "dado": "18"}]}));
    let x = go(vec![one("A", "A", json!({"habilidades": [{"name": "Garra", "hueco": "menor", "cd": 2, "empuja": 2}], "trato": {"distancia": "lejos"}})), one("B", "B", json!({}))]); assert!(used(&x, 0, "Garra") > 0.5);
    let x = go(vec![one("A", "A", json!({"rasgos": {"madriguera": true}})), { let mut m = one("B", "B", json!({})); m["fighter"]["pos"] = json!(4); m }]); assert!(log(&x).contains("madriguera"));
    let curse = json!([{"name": "Maldecir", "hueco": "menor", "una": true, "enemigos": [{"nombre": "Débil", "turnos": 9, "menos_ataque": "8"}]}]);
    let hexed = |r: Value| wins(&go(vec![one("A", "A", json!({"habilidades": curse.clone()})), one("B", "B", json!({"rasgos": r}))])); assert!(hexed(json!({"espejo": true})) < hexed(json!({})) - 0.1);
    // El resumen trae la curva de vida y de dónde sale el daño.
    let c = plain["curve"].as_array().unwrap(); assert!(c.len() > 2 && c[0] == json!([1.0, 1.0]) && c.last().unwrap()[0].as_f64().unwrap() < 0.8);
    let m = &plain["members"][0]; let by: f64 = m["by"].as_array().unwrap().iter().map(|x| x[1].as_f64().unwrap()).sum(); assert!((by - m["dealt"].as_f64().unwrap()).abs() < 0.5);
}

#[test]
fn discord_conserva_aprobaciones() {
    let t = T::new();
    let para = |c: char| format!("{}.", c.to_string().repeat(1500));
    let save = |id: Value, x: String| t.ok("discord.save", json!({"id": id, "title": "Rol", "content": x}))["id"].clone();
    let id = save(Value::Null, format!("{}\n\n{}\n\n{}", para('a'), para('b'), para('c')));
    let parts = || t.list("discord_parts", json!({"post_id": id}));
    assert_eq!(parts().len(), 3);
    t.save("discord_parts", json!({"id": parts()[0]["id"], "state": "aprobado"}));
    save(id.clone(), format!("{}\n\n{}\n\n{}", para('a'), para('z'), para('c')));
    assert_eq!(parts().iter().map(|p| p["state"].as_str().unwrap().to_string()).collect::<Vec<_>>(), ["aprobado", "pendiente", "pendiente"]);
}

#[cfg(unix)]
#[test]
fn claude_limites_contexto_y_propuestas() {
    use std::os::unix::fs::PermissionsExt;
    let t = T::new();
    let (ana, st) = (t.person("Ana"), t.save("stories", json!({"title": "H"})));
    let ch = t.save("chapters", json!({"story_id": st, "title": "1"}));
    let s = t.save("scenes", json!({"chapter_id": ch, "title": "E", "content": "Texto."}));
    t.save("scene_cast", json!({"scene_id": s, "entity_id": ana}));
    let f = t.save("facts", json!({"statement": "SECRETO DE LEO", "secret": 1}));
    let p = t.ok("ai.preview", json!({"task": "continuar", "scene_id": s}));
    assert!(p.as_str().unwrap().contains("Ana") && !p.as_str().unwrap().contains("SECRETO"));
    t.save("knowledge", json!({"character_id": ana, "fact_id": f, "state": "sabe"}));
    assert!(t.ok("ai.preview", json!({"task": "continuar", "scene_id": s})).as_str().unwrap().contains("SECRETO"));
    assert!(t.no("ai.run", json!({"task": "continuar", "scene_id": s})).contains("desactivado"));
    // Un «claude» falso comprueba que no recibe claves y devuelve una lista.
    let fake = t.app.dir.join("claude");
    std::fs::write(&fake, "#!/bin/sh\n[ \"$1\" = --version ] && echo 9.9 && exit 0\ncat >/dev/null\n[ -n \"$ANTHROPIC_API_KEY\" ] && exit 3\necho '{\"result\":\"[{\\\"kind\\\":\\\"entidad\\\",\\\"title\\\":\\\"Faro\\\",\\\"text\\\":\\\"Un faro\\\",\\\"entity_kind\\\":\\\"lugar\\\"},{\\\"kind\\\":\\\"raro\\\",\\\"title\\\":\\\"x\\\"}]\",\"total_cost_usd\":0.5,\"usage\":{\"input_tokens\":3,\"output_tokens\":4}}'\n").unwrap();
    std::fs::set_permissions(&fake, std::fs::Permissions::from_mode(0o755)).unwrap();
    std::env::set_var("ANTHROPIC_API_KEY", "no-debe-llegar");
    let set = json!({"enabled": true, "path": fake, "model": "sonnet", "max_runs_day": 2, "max_usd_month": 20.0, "timeout_s": 10});
    assert_eq!(t.ok("ai.settings", json!({"settings": set}))["version"], "9.9");
    assert_eq!(t.ok("ai.run", json!({"task": "extraer", "scene_id": s}))["proposals"], 1);
    assert_eq!(t.list("proposals", json!({"origin": "ia", "state": "pendiente"})).len(), 1);
    assert!(t.list("entities", json!({"name": "Faro"})).is_empty());
    t.ok("ai.run", json!({"task": "extraer", "scene_id": s}));
    assert!(t.no("ai.run", json!({"task": "extraer", "scene_id": s})).contains("límite de consultas"));
}

#[test]
fn tablas_internas_protegidas() {
    let t = T::new();
    for (c, a) in [("list", json!({"table": "audit"})), ("get", json!({"table": "meta", "id": "x"})), ("save", json!({"table": "audit", "row": {}})),
        ("list", json!({"table": "entities", "where": {"1=1;--": 1}})), ("list", json!({"table": "entities", "order": "name; DROP TABLE x"})), ("save", json!({"table": "entities", "row": {"kind": "personaje", "name": " "}})),
        ("save", json!({"table": "entities", "row": {"kind": "otro", "name": "x"}}))] { t.no(c, a); }
    let _ = Rng(1);
}

#[test]
fn mundo_en_memoria_va_y_vuelve_entre_web_y_escritorio() {
    let t = T::new();
    t.ok("save", json!({"table": "entities", "row": {"kind": "personaje", "name": "Aria"}}));
    // Un archivo del escritorio (WAL) se abre en el navegador y al revés.
    let name = t.ok("backup.create", json!({}));
    let mut file = std::fs::read(t.app.dir.join("copias").join(name.as_str().unwrap())).unwrap();
    (file[18], file[19]) = (2, 2);
    let web = App::from_bytes(Some(&file)).unwrap();
    let before = web.changes();
    web.call("list", &json!({"table": "entities"})).unwrap();
    assert_eq!(web.changes(), before, "leer no cuenta como cambio");
    web.call("save", &json!({"table": "entities", "row": {"kind": "personaje", "name": "Borin"}})).unwrap();
    assert!(web.changes() > before);
    let d = tempfile::tempdir().unwrap();
    std::fs::write(d.path().join(sm_core::DB), web.to_bytes().unwrap()).unwrap();
    let back = App::open(d.path()).unwrap();
    assert_eq!(back.call("list", &json!({"table": "entities"})).unwrap().as_array().unwrap().len(), PLACES + 2);
    assert!(App::from_bytes(Some(&[7; 500])).is_err());
    let mut broken = file.clone();
    broken.truncate(9000);
    assert!(App::from_bytes(Some(&broken)).is_err());
}

#[test]
fn respuesta_pegada_se_registra_y_solo_propone() {
    let t = T::new();
    let a = json!({"task": "preguntar", "question": "¿Quién es Talah?", "output": "La vida."});
    assert!(t.app.call("ai.record", &a).is_err(), "desactivado por defecto");
    let mut s = t.ok("ai.status", json!({}))["settings"].clone();
    s["enabled"] = json!(true);
    t.ok("ai.settings", json!({"settings": s}));
    assert_eq!(t.ok("ai.record", a)["output"], "La vida.");
    assert_eq!(t.ok("list", json!({"table": "ai_runs"})).as_array().unwrap().len(), 1);
}

#[test]
fn un_mundo_anterior_recibe_los_documentos_nuevos() {
    let t = T::new();
    let me = t.person("Aria");
    let edited = t.list("documents", json!({"title": "Construcción"}))[0]["id"].clone();
    t.save("documents", json!({"id": edited, "status": "canon"}));
    // Se deja como estaba en la primera edición: sin razas, bestiario ni genética.
    t.app.lock().execute_batch("DELETE FROM sections WHERE document_id IN(SELECT id FROM documents WHERE path LIKE 'Sistemas/Razas/%' OR path LIKE 'Sistemas/Bestiario/%' OR path LIKE 'Sistemas/Genetica/%');
        DELETE FROM documents WHERE path LIKE 'Sistemas/Razas/%' OR path LIKE 'Sistemas/Bestiario/%' OR path LIKE 'Sistemas/Genetica/%';
        UPDATE meta SET value='{\"version\":1}' WHERE key='semilla';").unwrap();
    let old = t.app.to_bytes().unwrap();
    let app = sm_core::App::from_bytes(Some(&old)).unwrap();
    let list = |tb: &str, w: Value| app.call("list", &json!({"table": tb, "where": w})).unwrap().as_array().unwrap().clone();
    assert_eq!(list("documents", json!({})).len(), 49);
    assert_eq!(list("documents", json!({"id": edited}))[0]["status"], "canon");
    assert_eq!(list("entities", json!({"kind": "personaje"}))[0]["id"], json!(me));
    assert_eq!((list("classes", json!({})).len(), list("contradictions", json!({})).len()), (42, 18));
    assert!(!app.call("folder", &json!({"prefix": "Sistemas/Razas/"})).unwrap().as_array().unwrap().is_empty());
    // La segunda vez no hay nada que añadir.
    let again = sm_core::App::from_bytes(Some(&app.to_bytes().unwrap())).unwrap();
    assert_eq!(again.call("list", &json!({"table": "documents"})).unwrap().as_array().unwrap().len(), 49);
}

#[test]
fn crea_un_personaje_segun_la_ficha_y_lo_deshace_entero() {
    let t = T::new();
    let w = t.list("classes", json!({"name": "Guerrero"}))[0]["id"].clone();
    let id = t.ok("character.create", json!({"name": " Aria ", "race": "Enanos", "age": "40", "class_id": w, "race_json": {"Fuerza": 2, "Constitución": 3},
        "genes_json": [{"name": "Definido", "tier": 1, "good": true, "bonuses": {"Fuerza": 5}}, {"name": "Inestabilidad Morfológica", "tier": 3, "good": false, "bonuses": {}, "life": 4}]}));
    let sh = t.list("sheets", json!({"character_id": id})).remove(0);
    let v = t.ok("sheet.view", json!({"id": sh["id"]}));
    // El dado sigue siendo 1d5: raza y genética van aparte. Con el 1d5 de Guerrero, tirar «1dFuerza» da entre 9 y 17.
    assert_eq!((&v["sheet"]["stats_json"]["Fuerza"], &v["bonus"]["Fuerza"], &v["bonus"]["Carisma"]), (&json!(5), &json!(7), &json!(0)));
    for _ in 0..40 { let r = t.ok("roll", json!({"expression": "1dFuerza", "sheet_id": sh["id"], "stats": {}})); assert!((9..=17).contains(&r["total"].as_i64().unwrap())); }
    let e = t.ok("combat.create", json!({"title": "Prueba"}));
    let e = t.ok("combat.do", json!({"id": e["id"], "do": "add_sheet", "sheet_id": sh["id"], "side": "A"}));
    let f = &e["state_json"]["fighters"][0];
    assert_eq!((&f["stats"]["Fuerza"], &f["bonus"]["Fuerza"], &f["hp"]), (&json!(5), &json!(7), &json!(32)));
    t.ok("undo", json!({})); t.ok("undo", json!({}));
    // 5 de base, 2 de raza y 5 del rasgo; la vida usa los 4 puntos por Constitución del rasgo negativo.
    assert_eq!((&v["total"]["Fuerza"], &v["total"]["Constitución"], &v["hp"], &v["spent"]), (&json!(12), &json!(8), &json!(32), &json!(0)));
    assert_eq!((&v["owned"][0]["class_name"], &v["owned"][0]["level"]), (&json!("Guerrero"), &json!(0)));
    let g = t.ok("characters", json!({}));
    assert_eq!((&g[0]["name"], &g[0]["race"], &g[0]["classes"], &g[0]["hp"]), (&json!("Aria"), &json!("Enanos"), &json!(["Guerrero"]), &json!(32)));
    assert_eq!(t.list("blocks", json!({"character_id": id}))[0]["kind"], "origen");
    assert!(t.no("character.create", json!({"name": "  "})).contains("nombre"));
    assert!(t.no("character.create", json!({"name": "X", "image": "https://example.com/x.png"})).contains("retrato"));
    assert!(t.no("character.create", json!({"name": "X", "class_id": "nada"})).contains("clase"));
    assert_eq!(t.ok("undo", json!({})), "Crear personaje");
    for x in ["profiles", "sheets", "sheet_tiers", "blocks"] { assert!(t.list(x, json!({})).is_empty(), "{x}"); }
    assert_eq!(t.list("entities", json!({})).len(), PLACES);
}

#[test]
fn la_trama_se_ramifica_sin_volver_atras() {
    let t = T::new();
    let (a, b) = (t.person("Aria"), t.person("Borin"));
    let block = |who: &str, n: &str| t.save("blocks", json!({"character_id": who, "title": n}));
    let (x, y, z, other) = (block(&a, "Uno"), block(&a, "Dos"), block(&a, "Tres"), block(&b, "Ajeno"));
    let link = |f: &str, g: &str| json!({"table": "block_links", "row": {"character_id": a, "from_id": f, "to_id": g}});
    t.ok("save", link(&x, &y)); t.ok("save", link(&x, &z)); t.ok("save", link(&y, &z));
    assert!(t.no("save", link(&z, &x)).contains("sobre sí misma"));
    assert!(t.no("save", link(&x, &y)).contains("Ya existe"));
    assert!(t.no("save", link(&x, &other)).contains("mismo personaje"));
    // Mover varios bloques es un solo paso, y un fallo no deja nada a medias.
    let mv = |id: &str, n: f64| json!({"table": "blocks", "row": {"id": id, "x": n, "y": n}});
    t.ok("save.many", json!({"rows": [mv(&x, 40.0), mv(&y, 80.0)], "label": "Mover"}));
    assert!(t.no("save.many", json!({"rows": [mv(&x, 1.0), {"table": "meta", "row": {}}]})).contains("no permitida"));
    assert_eq!(t.ok("get", json!({"table": "blocks", "id": x}))["x"], 40.0);
    assert_eq!(t.ok("undo", json!({})), "Mover");
    assert_eq!(t.ok("get", json!({"table": "blocks", "id": y}))["x"], 0.0);
    // Crear un bloque ya unido en la misma orden.
    t.ok("save.many", json!({"rows": [{"table": "blocks", "row": {"id": "n1", "character_id": a, "title": "Cuatro"}}, link(&z, "n1")]}));
    t.ok("delete", json!({"table": "blocks", "id": z}));
    assert_eq!(t.list("block_links", json!({})).len(), 1);
    t.ok("delete", json!({"table": "entities", "id": a}));
    assert_eq!(t.list("blocks", json!({})).len(), 1);
    t.ok("undo", json!({}));
    assert_eq!(t.list("block_links", json!({})).len(), 1);
}

#[test]
fn un_mundo_de_la_version_uno_se_actualiza_y_conserva_su_historial() {
    let t = T::new();
    let me = t.person("Aria");
    let id = t.ok("sheet.create", json!({"character_id": me}));
    t.save("sheets", json!({"id": id, "level": 3}));
    t.app.lock().execute_batch("DROP TABLE pending; DROP TABLE map_items; DROP TABLE photo_files; DROP TABLE photos; DROP TABLE block_links; DROP TABLE blocks; DROP TABLE portraits;
        ALTER TABLE sheets DROP COLUMN race_json; ALTER TABLE sheets DROP COLUMN genes_json; ALTER TABLE sheets DROP COLUMN items_json; ALTER TABLE sheets DROP COLUMN bag; ALTER TABLE sheets DROP COLUMN powers_json; ALTER TABLE sheets DROP COLUMN gear_json; ALTER TABLE profiles DROP COLUMN jobs_json; DELETE FROM entities WHERE id LIKE 'mapa-%'; ALTER TABLE entities DROP COLUMN map_json; ALTER TABLE entities DROP COLUMN lore;
        UPDATE audit SET before_json=json_remove(before_json,'$.race_json','$.genes_json','$.items_json','$.bag','$.powers_json','$.gear_json'), after_json=json_remove(after_json,'$.race_json','$.genes_json','$.items_json','$.bag','$.powers_json','$.gear_json') WHERE tbl='sheets';
        PRAGMA user_version=1;").unwrap();
    let app = sm_core::App::from_bytes(Some(&t.app.to_bytes().unwrap())).unwrap();
    let v = app.call("sheet.view", &json!({"id": id})).unwrap();
    assert_eq!((&v["sheet"]["level"], &v["sheet"]["bag"], &v["hp"]), (&json!(3), &json!(3), &json!(25)));
    app.call("undo", &json!({})).unwrap();
    assert_eq!(app.call("sheet.view", &json!({"id": id})).unwrap()["sheet"]["level"], 0);
}

#[test]
fn en_combate_los_bonos_fijos_se_suman_aparte_del_dado() {
    use sm_core::combat::{Attack, Combat, Fighter};
    let r: Value = serde_json::from_str(include_str!("../../../contenido/reglas/arkenadia.json")).unwrap();
    let f = |id: &str, side: &str, bonus: Value| -> Fighter {
        let st: serde_json::Map<String, Value> = ["Fuerza", "Constitución", "Inteligencia", "Arcano", "Carisma", "Destreza"].iter().map(|s| (s.to_string(), json!(5))).collect();
        serde_json::from_value(json!({"id": id, "name": id, "side": side, "stats": st, "bonus": bonus, "hp": 9999, "hp_max": 9999})).unwrap()
    };
    let max = |a: Value, d: Value, kind: &str| {
        let mut c = Combat::new(9);
        c.add(f("a", "A", a)).unwrap(); c.add(f("b", "B", d)).unwrap();
        let atk = Attack { stat: "Fuerza", kind, extra: "", mode: "normal", reaction: "", weak_stat: None, force: true, ..Default::default() };
        (0..400).map(|_| c.attack(0, 1, &atk, &r).unwrap()).max().unwrap()
    };
    // Sin defensa ni crítico el tope es 5 + 3; el dado nunca pasa a 1d8 con crítico propio.
    assert_eq!(max(json!({"Fuerza": 3}), json!({}), "Verdadero"), 8);
    // Un bono de Constitución enorme lo para todo salvo la pifia al defender (1 de cada 5); Psíquico lo ignora.
    let hits = |kind: &str| {
        let mut c = Combat::new(9);
        c.add(f("a", "A", json!({"Fuerza": 3}))).unwrap(); c.add(f("b", "B", json!({"Constitución": 90}))).unwrap();
        let atk = Attack { stat: "Fuerza", kind, extra: "", mode: "normal", reaction: "", weak_stat: None, force: true, ..Default::default() };
        (0..1000).filter(|_| c.attack(0, 1, &atk, &r).unwrap() > 0).count()
    };
    assert!((140..260).contains(&hits("Normal")), "{}", hits("Normal"));
    assert!(hits("Psíquico") > 700, "{}", hits("Psíquico"));
    // Una penalización mayor que el dado no da vida ni impide combatir.
    assert_eq!(max(json!({"Fuerza": -5}), json!({}), "Verdadero"), 0);
}

#[test]
fn los_personajes_del_lore_se_distinguen_y_los_objetos_puestos_suman_aparte() {
    let t = T::new();
    let p = t.list("proposals", json!({})).into_iter().find(|p| p["title"].as_str().unwrap().contains("Vargus")).unwrap();
    let id = t.ok("proposal.accept", json!({"ids": [p["id"]], "status": "canon"}))[0].clone();
    let me = t.person("Aria");
    let who = |id: &Value| t.list("entities", json!({"id": id})).remove(0);
    assert_eq!((&who(&id)["lore"], &who(&json!(me))["lore"]), (&json!(1), &json!(0)));
    assert!(!t.ok("home", json!({}))["characters"].as_array().unwrap().iter().any(|c| c["id"] == id));
    // Un mundo anterior a esta versión reconoce los suyos al abrirse.
    t.app.lock().execute_batch("DROP TABLE pending; DROP TABLE map_items; DROP TABLE photo_files; DROP TABLE photos; ALTER TABLE sheets DROP COLUMN powers_json; ALTER TABLE sheets DROP COLUMN gear_json; ALTER TABLE profiles DROP COLUMN jobs_json; DELETE FROM entities WHERE id LIKE 'mapa-%'; ALTER TABLE entities DROP COLUMN map_json; ALTER TABLE entities DROP COLUMN lore; PRAGMA user_version=2;").unwrap();
    let app = sm_core::App::from_bytes(Some(&t.app.to_bytes().unwrap())).unwrap();
    let all = app.call("list", &json!({"table": "entities"})).unwrap();
    assert_eq!(all.as_array().unwrap().iter().filter(|e| e["lore"] == 1).map(|e| e["id"].clone()).collect::<Vec<_>>(), vec![id]);

    let sh = app.call("sheet.create", &json!({"character_id": me})).unwrap();
    app.call("save", &json!({"table": "sheets", "row": {"id": sh, "items_json": [{"name": "Espada", "qty": 1, "on": true, "bonuses": {"Fuerza": 2}}, {"name": "Yelmo", "qty": 1, "on": false, "bonuses": {"Constitución": 4}}], "powers_json": [{"kind": "magia", "name": "Brasa"}]}})).unwrap();
    let v = app.call("sheet.view", &json!({"id": sh})).unwrap();
    assert_eq!((&v["bonus"]["Fuerza"], &v["item_bonus"]["Fuerza"], &v["bonus"]["Constitución"], &v["sheet"]["stats_json"]["Fuerza"]), (&json!(2), &json!(2), &json!(0), &json!(5)));
    let f = app.call("folder", &json!({"prefix": ["Sistemas/Razas/", "Sistemas/Magia"]})).unwrap();
    assert!(f.as_array().unwrap().iter().any(|x| x["heading"] == "Vraek: T3"));
}

#[test]
fn las_clases_principales_van_cada_cinco_niveles_y_las_subclases_siguen_a_la_suya() {
    let t = T::new();
    let id = t.ok("sheet.create", json!({"character_id": t.person("Lira")}));
    let entry = |c: &str, k: i64| { let g = t.list("classes", json!({"name": c})).remove(0); t.list("class_tiers", json!({"class_id": g["id"], "tier": k})).remove(0)["id"].clone() };
    let row = |c: &str, k: i64, l: i64| json!({"table": "sheet_tiers", "row": {"sheet_id": id, "tier_id": entry(c, k), "level": l}});
    // Sin clase principal no hay subclase, y la principal solo entra en su nivel.
    t.no("save", row("Clérigo", 0, 1)); t.no("save", row("Interprete", 0, 3)); t.no("save", row("Interprete", 0, 21));
    t.ok("save", row("Interprete", 0, 0));
    t.no("save", row("Guerrero", 0, 0));
    for c in ["Clérigo", "Danzador", "Adalid", "Bardo"] { t.ok("save", row(c, 0, 1)); }
    t.no("save", row("Borracho", 0, 2)); t.no("save.many", json!({"rows": [row("Borracho", 0, 2)]}));
    t.ok("save", row("Interprete", 1, 2));
    // Con Guerrero desde el nivel 5, Borracho vale a partir de ahí.
    let link = t.ok("save", row("Guerrero", 0, 5))["id"].clone();
    t.no("save", json!({"table": "sheet_tiers", "row": {"id": link, "level": 6}}));
    t.no("save", row("Borracho", 0, 4)); t.ok("save", row("Borracho", 0, 5));
    let v = t.ok("sheet.view", json!({"id": id}));
    assert_eq!(v["main_levels"], json!([0, 5, 10, 15, 20]));
    let find = |n: &str| v["available"].as_array().unwrap().iter().find(|x| x["tier"]["class_name"] == n).unwrap().clone();
    assert_eq!((&find("Monje")["main"], &find("Monje")["since"]), (&json!("Guerrero"), &json!(5)));
    assert_eq!((&find("Mago")["main"], &find("Mago")["since"]), (&json!("Hechicero"), &Value::Null));
    // Toda subclase de los documentos tiene su clase principal.
    let all = t.list("classes", json!({})); let base = |c: &Value| all.iter().filter(|b| b["base"] == 1 && b["stats_json"][0] == c["stats_json"][0]).count();
    assert!(all.iter().all(|c| base(c) == 1));
    // Quitar la principal no borra nada: se avisa.
    t.ok("delete", json!({"table": "sheet_tiers", "id": link}));
    assert!(t.ok("sheet.view", json!({"id": id}))["warnings"].to_string().contains("Borracho es subclase de Guerrero"));
}

#[test]
fn las_fotos_de_cada_entrada_se_ordenan_se_borran_y_se_deshacen() {
    let t = T::new();
    let pic = |x: &str| json!({"image": format!("data:image/webp;base64,{x}"), "thumb": format!("data:image/webp;base64,m{x}")});
    let add = |k: &str, f: Vec<Value>| t.ok("photo.add", json!({"key": k, "files": f}));
    let of = |k: &str| t.ok("photo.list", json!({"key": k})).as_array().unwrap().clone();
    let cover = |k: &str| t.ok("photo.covers", json!({}))[k].clone();
    add("razas/elfos", vec![pic("A"), pic("B")]); add("razas/elfos", vec![pic("C")]); add("bestiario/grifo", vec![pic("G")]);
    assert_eq!((of("razas/elfos").len(), cover("razas/elfos"), cover("bestiario/grifo")), (3, pic("A")["thumb"].clone(), pic("G")["thumb"].clone()));
    // Cambiar la portada es solo un número: la imagen no se copia al historial.
    t.ok("save", json!({"table": "photos", "row": {"id": of("razas/elfos")[2]["id"], "position": -1}}));
    assert_eq!((cover("razas/elfos"), &of("razas/elfos")[0]["image"]), (pic("C")["thumb"].clone(), &pic("C")["image"]));
    t.ok("delete", json!({"table": "photos", "id": of("razas/elfos")[0]["id"]}));
    assert_eq!((of("razas/elfos").len(), cover("razas/elfos")), (2, pic("A")["thumb"].clone()));
    t.ok("undo", json!({})); assert_eq!(cover("razas/elfos"), pic("C")["thumb"]);
    // Ni enlaces externos ni SVG, y todo o nada.
    t.no("photo.add", json!({"key": "razas/elfos", "files": [pic("D"), {"image": "https://x.y/z.png", "thumb": ""}]})); assert_eq!(of("razas/elfos").len(), 3);
    let me = t.person("Aria"); let k = format!("mundo/{}", me);
    add(&k, vec![pic("R")]);
    t.ok("delete", json!({"table": "entities", "id": me})); assert!(of(&k).is_empty());
    t.ok("undo", json!({})); assert_eq!(of(&k).len(), 1);
}

#[test]
fn el_equipo_puesto_suma_en_la_hoja_y_llega_al_combate() {
    let t = T::new();
    let me = t.person("Lira");
    let id = t.ok("sheet.create", json!({"character_id": me}));
    let gear = json!([
        {"id": "o", "kind": "arma", "name": "Ocarina del Bosque", "on": true, "stats": ["Carisma"], "damage": "Normal", "dance": "Cortante", "bonuses": {"Carisma": 3}, "dice": {"Carisma": ["1d5"]}},
        {"id": "a", "kind": "armadura", "name": "Placas", "on": true, "stats": ["Constitución", "Fuerza"], "bonuses": {"Constitución": 1}, "life": 10, "reduce": 5, "defense": 1},
        {"id": "g", "kind": "arma", "name": "Guardada", "on": false, "stats": ["Fuerza"], "bonuses": {"Fuerza": 9}}]);
    t.save("sheets", json!({"id": id, "stats_json": {"Fuerza": 20, "Constitución": 10, "Inteligencia": 5, "Arcano": 5, "Carisma": 20, "Destreza": 5}, "gear_json": gear}));
    let v = t.ok("sheet.view", json!({"id": id}));
    assert_eq!((&v["total"]["Carisma"], &v["dice"]["Carisma"], &v["total"]["Fuerza"], &v["hp"]), (&json!(23), &json!("1d5"), &json!(20), &json!(10 * 5 + 10)));
    let e = t.ok("combat.create", json!({"title": "Prueba"}));
    t.ok("combat.do", json!({"id": e["id"], "do": "add_sheet", "sheet_id": id, "side": "A"}));
    let f = t.list("encounters", json!({}))[0]["state_json"]["fighters"][0].clone();
    // Los dados del arma, de otras piezas y de las pasivas se tiran; los iguales se juntan.
    assert_eq!((&f["weapons"], &f["def_extra"], &f["reduce"]), (&json!([{"name": "Ocarina del Bosque", "stat": "Carisma", "extra": "", "damage": "Normal"}]), &json!("1d10+1"), &json!(5)));
}
#[test]
fn las_pasivas_que_siempre_cuentan_llegan_a_los_dados() {
    let t = T::new();
    let me = t.person("Bran");
    let id = t.ok("sheet.create", json!({"character_id": me}));
    let class = |n: &str, tier: i64| { let c = t.list("classes", json!({"name": n}))[0]["id"].clone(); t.list("class_tiers", json!({"class_id": c, "tier": tier}))[0]["id"].clone() };
    t.save("sheet_tiers", json!({"sheet_id": id, "tier_id": class("Guerrero", 0), "level": 0}));
    t.save("sheet_tiers", json!({"sheet_id": id, "tier_id": class("Arconte", 4), "level": 0}));
    t.save("sheets", json!({"id": id, "stats_json": {"Fuerza": 20, "Constitución": 10, "Inteligencia": 5, "Arcano": 12, "Carisma": 5, "Destreza": 5}, "gear_json": [
        {"id": "e", "kind": "arma", "name": "Espada", "on": true, "stats": ["Fuerza"], "damage": "Normal", "attack": 1, "attack_dice": ["1d5", "1d5"]},
        {"id": "r", "kind": "joyeria", "name": "Anillo", "on": true, "stats": [], "attack_dice": ["1d4"], "defense_dice": ["1d5"]}]}));
    let v = t.ok("sheet.view", json!({"id": id}));
    assert_eq!((&v["dice"]["Fuerza"], &v["dice"]["Carisma"], &v["class_dice"]["Fuerza"][0]), (&json!("1d5+2"), &json!(""), &json!({"text": "1d5", "from": "Guerrero"})));
    let r = t.ok("roll", json!({"expression": "1dFuerza", "sheet_id": id, "stats": {}}));
    assert_eq!(r["expression"], "1dFuerza+1d5+2");
    let e = t.ok("combat.create", json!({"title": "Prueba"}));
    t.ok("combat.do", json!({"id": e["id"], "do": "add_sheet", "sheet_id": id, "side": "A"}));
    let f = t.list("encounters", json!({}))[0]["state_json"]["fighters"][0].clone();
    assert_eq!((&f["weapons"][0]["extra"], &f["atk_extra"], &f["def_extra"]), (&json!("2d5+1"), &json!("1d4"), &json!("1d5")));
    // El laboratorio prueba otras piezas sin tocar la hoja.
    let lab = |x: Value| t.ok("lab.sheets", json!({"ids": [x]}))[0]["fighter"].clone();
    let (all, bare) = (lab(id.clone()), lab(json!({"id": id, "key": 3, "puesto": ["r"]})));
    assert_eq!((&all["weapons"][0]["extra"], bare["weapons"].as_array().map(Vec::len), &bare["atk_extra"]), (&json!("2d5+1"), Some(0), &json!("1d4")));
    assert_eq!(lab(id)["weapons"].as_array().map(Vec::len), Some(1));
}

#[test]
fn los_lugares_del_mapa_tienen_ficha_y_respetan_las_del_autor() {
    let t = T::new();
    let l = t.list("entities", json!({"kind": "lugar"}));
    assert_eq!(l.len(), PLACES);
    let q = l.iter().find(|e| e["name"] == "Quizu").unwrap();
    assert_eq!(q["map_json"], json!({"i": 4, "x": 2112, "y": 527, "tipo": "c"}));
    assert!(t.ok("search", json!({"q": "quizu"})).to_string().contains("Quizu"));
    // Un mundo anterior donde el autor ya escribió «fenrir» conserva su texto y gana el sitio.
    let old = T::new();
    old.app.lock().execute_batch("DROP TABLE pending; DROP TABLE map_items; DELETE FROM entities; DELETE FROM search; ALTER TABLE entities DROP COLUMN map_json; INSERT INTO entities(id,kind,name,summary) VALUES('mio','lugar','FENRIR','Mi texto'),('p','personaje','Creta',''); PRAGMA user_version=5;").unwrap();
    let app = App::from_bytes(Some(&old.app.to_bytes().unwrap())).unwrap();
    let all = app.call("list", &json!({"table": "entities"})).unwrap();
    let all = all.as_array().unwrap();
    assert_eq!(all.len(), PLACES + 1);
    let mine = all.iter().find(|e| e["id"] == "mio").unwrap();
    assert!(mine["summary"] == "Mi texto" && mine["map_json"]["i"] == 5, "{mine}");
    assert!(all.iter().find(|e| e["id"] == "p").unwrap()["map_json"].is_null() && all.iter().any(|e| e["id"] == "mapa-9"));
    // Lo que se dibuja en el mapa viaja con el mundo.
    assert!(t.ok("map.get", json!({})).is_null());
    t.ok("map.save", json!({"data": {"markers": [{"id": 1}]}}));
    let copy = App::from_bytes(Some(&t.app.to_bytes().unwrap())).unwrap();
    assert_eq!(copy.call("map.get", &json!({})).unwrap()["markers"][0]["id"], 1);
    assert!(t.no("map.save", json!({"data": 3})).contains("mapa"));
}
