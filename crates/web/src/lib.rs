//! El núcleo dentro del navegador. La base de datos vive en memoria y el worker guarda su contenido en IndexedDB.
use sm_core::App;
use wasm_bindgen::prelude::*;

fn js<T>(r: sm_core::Res<T>) -> Result<T, JsError> { r.map_err(|e| JsError::new(&e.0)) }

#[wasm_bindgen]
pub struct Mundo(App);

#[wasm_bindgen]
impl Mundo {
    /// Abre un mundo guardado o, sin datos, crea uno con los documentos de Arkenadia.
    #[wasm_bindgen(constructor)]
    pub fn new(bytes: Option<Vec<u8>>) -> Result<Mundo, JsError> { js(App::from_bytes(bytes.as_deref())).map(Mundo) }
    pub fn call(&self, cmd: &str, args: &str) -> Result<String, JsError> {
        js(serde_json::from_str(args).map_err(Into::into).and_then(|a| self.0.call(cmd, &a))).map(|v| v.to_string())
    }
    /// Contenido completo del archivo `.arkenadia`.
    pub fn bytes(&self) -> Result<Vec<u8>, JsError> { js(self.0.to_bytes()) }
    /// Suma al mundo lo que contiene otro archivo, sin borrar nada.
    pub fn mezclar(&self, bytes: &[u8], todo: bool) -> Result<u32, JsError> { js(sm_core::sync::merge(&self.0.lock(), bytes, todo)).map(|n| n as u32) }
    /// Cambia cada vez que se escribe algo.
    pub fn cambios(&self) -> f64 { self.0.changes() as f64 }
    /// Notas en Markdown: lista JSON de `[ruta, texto]`.
    pub fn notas(&self) -> Result<String, JsError> { js(sm_core::backup::notes(&self.0.lock())).map(|v| serde_json::json!(v).to_string()) }
}
