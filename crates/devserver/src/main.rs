//! Servidor SOLO para desarrollo y pruebas automáticas: expone el núcleo en 127.0.0.1.
//! No forma parte de la aplicación instalada.
use sm_core::App;
use std::{path::PathBuf, sync::Arc};

fn main() {
    let dir = PathBuf::from(std::env::args().nth(1).unwrap_or(".datos-dev".into()));
    let port = std::env::args().nth(2).unwrap_or("4317".into());
    let app = Arc::new(App::open(&dir).unwrap_or_else(|e| panic!("{}", e.0)));
    let server = tiny_http::Server::http(format!("127.0.0.1:{port}")).expect("puerto ocupado");
    println!("Núcleo en http://127.0.0.1:{port}");
    for mut rq in server.incoming_requests() {
        let app = app.clone();
        std::thread::spawn(move || {
            // Una página externa no puede enviar este encabezado sin permiso CORS, que nunca se concede.
            let ok = rq.headers().iter().any(|h| h.field.equiv("X-Storymachine") && h.value.as_str() == "dev");
            let mut body = String::new();
            let _ = rq.as_reader().read_to_string(&mut body);
            let (code, out) = if !ok { (403, "\"Prohibido\"".to_string()) } else {
                let v: serde_json::Value = serde_json::from_str(&body).unwrap_or_default();
                match app.call(v["cmd"].as_str().unwrap_or(""), &v["args"]) { Ok(r) => (200, r.to_string()), Err(e) => (400, serde_json::json!(e.0).to_string()) }
            };
            let _ = rq.respond(tiny_http::Response::from_string(out).with_status_code(code).with_header("Content-Type: application/json; charset=utf-8".parse::<tiny_http::Header>().unwrap()));
        });
    }
}
