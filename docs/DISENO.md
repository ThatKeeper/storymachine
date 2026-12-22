# Diseño

Un solo aspecto: negro y oro, con la estructura de Prisma (dos filas de pestañas arriba). Todo está en `src/styles.css`.

| Pieza | Valor |
|---|---|
| Fondo | Negro puro; `--surface` solo para fichas y campos |
| Oro | `#d9ab42` para lo que se puede seguir, lo activo y las cifras; `#f3d584` para títulos y lo señalado |
| Texto | Marfil `#f1ebde`; secundario `#ab9f88` |
| Letra | Grenze Gotisch en nombres propios, títulos de pantalla y cifras grandes; Zilla Slab en subtítulos y lectura larga; IBM Plex Sans en controles y datos |

**La portada es el calendario:** 16 meses, 480 marcas de día y un punto por cada suceso con fecha.

**El rombo es la talla:** viene de los `▰▱` de las fichas del servidor. Marca lo activo, los dados, los niveles, los medidores y el punto de unión de los bloques. Las esquinas van biseladas donde el navegador lo permite y rectas en los demás.

**El sello de un personaje** es su hexágono de estadísticas; ocupa el lugar del retrato hasta que haya uno.

**Movimiento:** todo pasa por `src/motion.ts`. Las pantallas se funden con `morph` (avanzar entra por la derecha, volver por la izquierda) y lo que desaparece se despide con `useLeave`. Con «reducir movimiento» no se anima nada.

**El borde izquierdo indica certeza:** continuo, canon; discontinuo, borrador; punteado, rumor. El estado también se escribe siempre con texto.

Foro: el códice, las fichas y los documentos se recorren como publicaciones en bloque con etiquetas (`src/foro.tsx`) y se leen en hilos de bloques plegables (D-19). Fuera del foro, listas con líneas.

Reglas: texto en minúscula normal, verbos concretos en los botones, los errores dicen cómo arreglarlos, foco visible y movimiento reducido respetado.
