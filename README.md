# STORYMACHINE (nombre provisional)

Página web para escribir y dirigir partidas en Arkenadia. El mundo se guarda en tu navegador, no en un servidor, y se puede descargar como un único archivo `.arkenadia`.

## Publicar en Vercel

1. En [vercel.com/new](https://vercel.com/new), importa este repositorio. `vercel.json` ya trae la configuración.
2. Antes de desplegar, añade la variable de entorno `CLAVE_ACCESO` con una contraseña de 12 caracteres o más. Protege toda la web, incluidos los documentos; sin ella no se abre.
3. Despliega. Al entrar, el navegador pide usuario (pon cualquiera) y contraseña.

Después, cada cambio en `main` se publica solo.

## Tus datos

- Cada navegador tiene su propio mundo. Para pasar de uno a otro: Ajustes, **Descargar mundo**, y allí **Elegir archivo para abrir**.
- Descárgalo con frecuencia: borrar los datos del navegador borra también el mundo y sus copias.
- Solo puede estar abierta en una pestaña a la vez.

## Claude

Opcional. La aplicación prepara la consulta con el contexto justo, tú la copias a claude.ai y pegas la respuesta. No usa claves ni envía nada por su cuenta.

## Versión de escritorio

Sigue disponible para Windows y usa el mismo archivo. En GitHub, **Actions**, **Instalador de Windows**, **Run workflow**. Ahí Claude funciona directamente a través de Claude Code.

## Desarrollar

| Orden | Qué hace |
|---|---|
| `npm ci` y `npm run dev` | Abre la web en `127.0.0.1:1420` |
| `npm run nucleo` | Recompila el núcleo para el navegador (necesario tras tocar `crates/` o `contenido/`) |
| `cargo test` | Pruebas del núcleo |
| `npm run e2e` | Recorrido completo sobre la web compilada |

- `crates/core`: mundo, reglas, combate e importación. `crates/web`: su puerta al navegador.
- `src`: la interfaz. `src/nucleo`: el núcleo ya compilado, porque Vercel no tiene Rust.
- `middleware.ts`: la contraseña. `src-tauri`: la ventana de escritorio.

Lee [docs/DECISIONES.md](docs/DECISIONES.md) para las interpretaciones de reglas y [docs/DISENO.md](docs/DISENO.md) para la interfaz.

Los commits de este repositorio van firmados por ThatKeeper: con el plan gratuito, Vercel solo publica desde un repositorio privado los commits del dueño de la cuenta.
