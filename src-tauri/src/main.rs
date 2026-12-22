//! Ventana de escritorio. Toda la lógica vive en `sm-core`; aquí solo se conecta con la interfaz.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
use serde_json::Value;
use std::sync::Arc;
use tauri::{Manager, State};

type Core = Result<Arc<sm_core::App>, String>;

/// Única orden expuesta a la interfaz. Corre fuera del hilo de la ventana para no bloquearla.
#[tauri::command]
async fn call(core: State<'_, Core>, cmd: String, args: Value) -> Result<Value, String> {
    let app = core.inner().clone()?;
    tauri::async_runtime::spawn_blocking(move || app.call(&cmd, &args).map_err(|e| e.0)).await.map_err(|e| format!("La operación falló: {e}"))?
}

fn main() {
    tauri::Builder::default()
        // Dos ventanas sobre el mismo mundo podrían pisarse: la segunda trae la primera al frente.
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(w) = app.get_webview_window("main") { let _ = w.unminimize(); let _ = w.set_focus(); }
        }))
        .setup(|app| {
            let dir = std::env::var_os("STORYMACHINE_DATOS").map(std::path::PathBuf::from).map(Ok).unwrap_or_else(|| app.path().app_data_dir())?;
            // Si el mundo no se puede abrir, la ventana se muestra igualmente y explica por qué.
            let core: Core = sm_core::App::open(&dir).map(Arc::new).map_err(|e| format!("No se pudo abrir el mundo guardado en {}. {}", dir.display(), e.0));
            app.manage(core);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![call])
        .run(tauri::generate_context!())
        .expect("no se pudo iniciar la aplicación");
}
