# STORYMACHINE (nombre provisional)

Aplicación de escritorio para Windows con la que escribir y dirigir partidas en Arkenadia. Todo se guarda en tu equipo, en un único archivo (`mundo.arkenadia`).

## Instalar en Windows

1. En GitHub, abre **Actions**, elige **Instalador de Windows** y pulsa **Run workflow**.
2. Cuando termine, descarga `STORYMACHINE-instalador` y ejecuta el `.exe`.

El instalador no está firmado, así que Windows SmartScreen puede avisar: «Más información» y «Ejecutar de todas formas».

## Usar Claude

Es opcional. La aplicación ejecuta el Claude Code instalado en tu equipo (`claude -p`) con tu propia sesión; no pide ni guarda claves. Instálalo, ejecuta `claude` una vez para iniciar sesión y actívalo en la pantalla Claude. Antes de cada consulta puedes ver el texto exacto que se enviará.

## Desarrollar

Hacen falta Node 22 y Rust estable.

| Orden | Qué hace |
|---|---|
| `npm ci` | Instala dependencias |
| `npm run tauri dev` | Abre la aplicación de escritorio |
| `cargo test` | Pruebas del núcleo |
| `npm run e2e` | Recorrido completo en un navegador, con un mundo desechable |

- `crates/core`: mundo, reglas, combate, importación, copias y Claude. No depende de la interfaz.
- `src-tauri`: la ventana. `src`: la interfaz. `crates/devserver`: el núcleo en `127.0.0.1` solo para desarrollo.
- `contenido`: documentos originales de Arkenadia y sus reglas en datos.

Lee [docs/DECISIONES.md](docs/DECISIONES.md) para las interpretaciones de reglas y [docs/DISENO.md](docs/DISENO.md) para la interfaz.
