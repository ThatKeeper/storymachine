# STORYMACHINE (nombre provisional)

Página web de Arkenadia: razas, bestiario, genética, clases y reglas, con herramientas para escribir y dirigir partidas. Es pública en [storymachine-iota.vercel.app](https://storymachine-iota.vercel.app). El mundo es uno solo, compartido por todos los que entran, y se puede descargar como un único archivo `.arkenadia`.

## Publicar en Vercel

1. En [vercel.com/new](https://vercel.com/new), importa este repositorio. `vercel.json` ya trae la configuración.
2. Despliega. No hace falta configurar nada más.

Después, cada cambio en `main` se publica solo.

## Personajes

- **Creador:** sigue la ficha de Arkenadia en seis pasos (identidad, raza, clase, genética, historia y ficha). Suma los bonos solo y avisa si algo no cuadra con las reglas.
- **Hoja:** estadísticas que se tiran al pulsarlas, camino de clases por nivel y genética. **Preparar para Discord** la escribe con el formato del servidor.
- **Equipo:** armas, armaduras, escudos y joyería. Se pega la ficha de Discord (una o varias, con su imagen) y se rellena sola, o se crea con el asistente, que ofrece los tipos y minerales de los documentos. Suma sus bonos, dados y vida, se tira con un toque, llega al combate y se copia de vuelta con la misma plantilla.
- **Dados finales:** arriba en la hoja, la tirada completa de cada estadística, de cada arma y de la defensa con las pasivas que siempre cuentan y todo lo puesto, de dónde sale cada parte y entre qué valores cae.
- **Obtenido:** objetos, escaramuzas, magias y réquiems, elegidos del catálogo que sale de los documentos o escritos a mano. Lo que lleva puesto suma sus bonos.
- **Trabajos:** selector con los oficios de los documentos y sus tiers. Un oficio nuevo con el formato de Artesano aparece solo al importar su documento.
- **Del lore:** los personajes que salen de los documentos quedan aparte y solo muestran lo que allí se cuenta.
- **Trama:** acontecimientos y ramas como bloques que se arrastran. Tira del rombo de un bloque para continuar la historia o unirlo con otro.

## Fotos

Todas las entradas admiten varias fotos; la primera es la portada y sale en su tarjeta. Se reducen al subirlas.

- **Compartidas:** razas, criaturas, rasgos, clases, trabajos, objetos, documentos y personajes del lore. Las ve todo el que entra; para cambiarlas hace falta la clave. Se guardan en Vercel Blob (`api/fotos.js`, lógica en `servidor/`) y necesitan las variables `BLOB_READ_WRITE_TOKEN` y `CLAVE_FOTOS`.
- **Propias:** las de tus personajes y fichas van con el mundo compartido, sin clave.

En desarrollo se usa un almacén en memoria con la clave `clave-de-prueba`.

## Tus datos

- El mapa interactivo (Mundo, **Mapa**) guarda marcadores, rutas y etiquetas dentro de tu mundo, así que van en el archivo descargado.
- Todo lo que se crea, cambia o borra lo ve cualquiera que entre, en unos segundos. Cualquiera puede cambiarlo: no hay cuentas ni contraseña.
- Lo que un navegador tuviera guardado de antes se sube solo al entrar. Si algo ya existe en la base, manda lo que hay en ella.
- Sin conexión se puede seguir trabajando: se sube al volver. Se puede abrir en varias pestañas.
- Las copias, el historial y las preferencias son de cada navegador.
- Copia propia: Ajustes, **Descargar mundo**. Al abrir un archivo, lo que contiene se añade al mundo de todos.
- La base es un Postgres (Neon) conectado al proyecto en Vercel, en **Storage**; deja su dirección en `DATABASE_URL`. Sin ella, cada navegador guarda su propio mundo y lo sube en cuanto exista.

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
- `src/ficha.ts`: bonos de raza, rasgos y plantilla de Discord. `src/views/Board.tsx`: el tablero de la trama. `src/motion.ts`: entradas y salidas.
- `src/catalogo.ts`: lee de los documentos los objetos, escaramuzas, réquiems y trabajos. `src/foro.tsx`: publicaciones e hilos.
- `src/mapa`: el Mapa del Mundo Conocido, traído de `ThatKeeper/DnD-tools`; `host.js` lo une a las fichas de lugar.
- `src/codice.ts`: convierte los documentos de razas, bestiario y genética en fichas. `src-tauri`: la ventana de escritorio.

Lee [docs/DECISIONES.md](docs/DECISIONES.md) para las interpretaciones de reglas y [docs/DISENO.md](docs/DISENO.md) para la interfaz.

Los commits de `main` van firmados por ThatKeeper: con el plan gratuito, Vercel solo publica desde un repositorio privado los commits del dueño de la cuenta.
