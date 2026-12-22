# STORYMACHINE
## UI_UX_DESIGN_BRIEF

**Versión:** 1.0  
**Objetivo:** establecer la dirección visual y de experiencia para una aplicación de escritorio creativa, compleja y profesional.

---

## 1. Dirección de producto

STORYMACHINE debe sentirse como un estudio narrativo de alto nivel: una mezcla entre archivo de mundo, herramienta de escritura, sala de dirección de juego y laboratorio de simulación.

La interfaz debe transmitir:
- Profundidad.
- Control.
- Imaginación.
- Precisión.
- Continuidad.
- Profesionalidad.
- Personalidad propia.

Evitar la estética genérica de dashboard SaaS, los paneles repetidos sin propósito, los degradados decorativos por todas partes y las interfaces que parecen generadas a partir de una plantilla.

## 2. Referencia de experiencia

Combinar tres lenguajes visuales sin convertirlos en productos separados:

1. **Archivo narrativo:** fichas, expedientes, documentos, cronologías, ilustraciones, notas, sellos y relaciones.
2. **Estudio creativo:** editor amplio, herramientas contextuales, paneles redimensionables, capas, nodos y vistas de trabajo.
3. **Centro de control:** información densa, estado de simulaciones, iniciativa, recursos, alertas, trazabilidad y diagnósticos.

La interfaz debe tener una identidad visual reconocible incluso sin mostrar el logotipo.

## 3. Sistema de diseño obligatorio

Antes de implementar pantallas en masa, crear `DESIGN_SYSTEM.md` y materializar:
- Paleta principal, secundaria, funcional y de estados.
- Tipografía de interfaz y tipografía editorial.
- Escala tipográfica.
- Espaciado y grid.
- Radios, bordes, sombras y elevación.
- Iconografía.
- Botones y variantes.
- Inputs, selects, toggles y controles.
- Paneles, tarjetas, tablas y listas.
- Tabs, menús, popovers y diálogos.
- Tooltips.
- Estados vacíos, error, carga, guardado, deshabilitado y seleccionado.
- Motion tokens y reglas de animación.
- Responsive behavior.
- Accesibilidad y contraste.
- Temas oscuro y claro, con posibilidad de personalización futura.

Los tokens deben ser reutilizables y no existir como valores arbitrarios repetidos por toda la aplicación.

## 4. Dirección cromática

Propuesta inicial, pendiente de exploración visual:
- Base oscura profunda, ligeramente cálida o azulada.
- Superficies diferenciadas por niveles, no por una sucesión de tarjetas idénticas.
- Texto principal claro y texto secundario legible.
- Acento principal distintivo, no saturado en exceso.
- Acentos secundarios para los tres modos.
- Colores funcionales semánticos para éxito, advertencia, error e información.

No decidir la paleta final sin probar combinaciones reales en paneles densos, grafos, tablas, mapas y documentos. El modo claro debe ser una alternativa diseñada, no una inversión automática del oscuro.

## 5. Identidad por modo

Los tres modos pueden tener acentos visuales propios:

- **Story Mode:** editorial, literario, centrado en texto, personajes, documentos y escenas.
- **Tabletop Mode:** táctico, legible, rápido, con estados y controles inmediatos.
- **Simulation Mode:** analítico, sistémico, con grafos, cronologías, métricas y visualización de procesos.

Deben compartir:
- Navegación.
- Tipografía base.
- Componentes.
- Tokens.
- Iconografía.
- Patrones de interacción.
- Reglas de accesibilidad.

No usar tres temas totalmente distintos.

## 6. Arquitectura de interfaz

### 6.1 App Shell

- Barra lateral colapsable.
- Navegación agrupada por modo.
- Cabecera contextual con título, breadcrumbs y acciones.
- Área central flexible.
- Panel contextual opcional.
- Task Center o estado de operaciones.
- Paleta de comandos.

Permitir ajustar anchuras de paneles cuando tenga sentido. Recordar preferencias de disposición por espacio de trabajo.

### 6.2 Paneles y espacios de trabajo

Los paneles deben poder:
- Abrirse y cerrarse.
- Redimensionarse.
- Reorganizarse en vistas complejas cuando el módulo lo requiera.
- Restaurar un layout predeterminado.
- Guardar layouts por modo o proyecto, si es viable.

No implementar un sistema de ventanas flotantes complejo antes de validar su utilidad. Priorizar layouts estables y bien resueltos.

## 7. Pantallas clave y requisitos visuales

### 7.1 Project Hub
Debe sentirse como la portada de un proyecto vivo. Mostrar identidad, actividad, personajes, campañas, cronología y alertas con jerarquía clara. Evitar el mosaico de tarjetas de métricas irrelevantes.

### 7.2 Character Hub
El perfil de personaje debe ser una de las pantallas más cuidadas de la aplicación:
- Retrato o espacio visual opcional.
- Identidad y estado.
- Resumen de personalidad.
- Motivaciones activas.
- Relaciones destacadas.
- Cronología y recuerdos.
- Secciones profundas accesibles sin sobrecargar la primera vista.
- Historial de cambios.
- Acciones para simular, interpretar, comparar y editar.

Debe distinguir visualmente datos confirmados, inferencias, recuerdos, creencias y propuestas.

### 7.3 Relationship Graph
- Nodos legibles.
- Filtros por tipo de relación y dimensión.
- Selección contextual.
- Líneas con dirección cuando sea importante.
- Evitar cruces excesivos.
- Vista alternativa en lista/tabla accesible.

### 7.4 Chronicle / Timeline
- Línea temporal navegable.
- Escalas de tiempo adaptables.
- Eventos con participantes, lugar y estado de canon.
- Filtros.
- Panel de detalle.
- Comparación de ramas.
- Diferenciación clara entre eventos confirmados y propuestos.

### 7.5 Story Studio
- Editor de lectura cómodo.
- Grafo de nodos con minimapa y controles.
- Inspector contextual.
- Navegación de capítulos y escenas.
- Validación visible.
- Preview de rutas.
- Historial/versiones.
- Posibilidad de ocultar paneles para concentrarse en escribir.

### 7.6 DM Screen
Debe priorizar legibilidad y velocidad:
- Iniciativa.
- Participantes.
- Condiciones.
- Recursos.
- Dados.
- Notas privadas.
- Objetivos y pistas.
- Acceso al mapa.
- Estado de sesión.
- Acciones frecuentes visibles.

No llenar la pantalla de botones pequeños. Diseñar jerarquía y atajos.

### 7.7 Battle Map
- Canvas amplio.
- Zoom y pan fluidos.
- Herramientas de selección y movimiento.
- Grid configurable.
- Tokens y capas.
- Niebla de guerra.
- Controles DM/jugadores.
- Panel de propiedades.
- Indicadores de selección y snapping.
- Deshacer/rehacer para operaciones relevantes.

### 7.8 Simulation Lab
- Configuración clara del escenario.
- Selección de entidades.
- Horizonte temporal.
- Parámetros de autonomía y aleatoriedad.
- Progreso.
- Eventos producidos.
- Explicaciones y trazabilidad.
- Comparación con estado inicial o rama base.

### 7.9 AI Studio
- Proveedor y modelo.
- Función asociada.
- Modo de ejecución.
- Límites y presupuesto.
- Estado de conexión.
- Últimas ejecuciones.
- Consumo conocido.
- Vista de contexto que se enviará.
- Avisos de privacidad.

## 8. Interacciones y microinteracciones

Usar motion para comunicar:
- Apertura/cierre de panel.
- Cambio de selección.
- Guardado.
- Ejecución y finalización de simulaciones.
- Conexión de nodos.
- Actualización de relaciones.
- Confirmación de acciones.

Las animaciones deben ser breves, intencionales y configurables. Respetar `prefers-reduced-motion` y ofrecer alternativa sin animación. No animar cada elemento porque el frontend descubrió CSS.

## 9. Tipografía y contenido

- Priorizar legibilidad prolongada.
- Diferenciar encabezados, metadatos, contenido editorial y datos compactos.
- No reducir excesivamente el tamaño para meter más información.
- Usar tabular numerals para valores y tiradas.
- Controlar longitud de línea en editores y documentos.
- Mantener contraste suficiente en texto secundario.

## 10. Accesibilidad

- Navegación completa por teclado.
- Foco visible.
- Etiquetas accesibles.
- Contraste WCAG razonable, idealmente AA.
- No comunicar estados solo mediante color.
- Tooltips para iconos poco evidentes.
- Áreas de interacción cómodas.
- Soporte de escalado de Windows.
- Mensajes de error comprensibles.
- Respeto por reducción de movimiento.

## 11. Estados completos

Cada componente y pantalla debe diseñarse para:
- Estado inicial vacío.
- Datos cargando.
- Datos disponibles.
- Búsqueda sin resultados.
- Error de carga.
- Error de guardado.
- Guardado en progreso.
- Cambios pendientes.
- Elemento seleccionado.
- Elemento deshabilitado.
- Conflicto de datos.
- Permiso insuficiente.
- Operación larga.
- Cancelación.
- Desconexión del proveedor IA.

No dejar pantallas en estado ideal únicamente.

## 12. Skills de diseño instaladas

Claude Code debe detectar y utilizar las skills instaladas en el entorno. No asumir nombres, rutas o comandos si no están disponibles. Revisar sus instrucciones antes de trabajar.

Usar especialmente, si están instaladas:
- Frontend Design: dirección visual y calidad de implementación.
- UI/UX Pro Max: patrones, estilos, paletas, tipografía y referencias.
- Impeccable: auditoría y refinamiento de interfaces.
- Design Skills: investigación UX, arquitectura de información y recorridos.
- Emil Kowalski Skills: motion y microinteracciones.
- Web Design Guidelines: auditoría de patrones, accesibilidad y calidad.
- Ultra Frontend: sistema de diseño, componentes y patrones de frontend.

También puede usar otras skills de diseño instaladas si aportan valor. Evitar ejecutar varias skills redundantes sobre la misma tarea sin sintetizar sus recomendaciones.

### Flujo recomendado de diseño
1. Investigar las skills disponibles.
2. Definir dirección visual y referencias.
3. Crear `DESIGN_SYSTEM.md`.
4. Construir una pantalla representativa de alta fidelidad.
5. Auditarla con skills de diseño y accesibilidad.
6. Ajustar el sistema.
7. Extender los componentes al resto de módulos.
8. Realizar auditoría visual global.

No aceptar una interfaz funcional pero visualmente provisional como resultado final.

## 13. Criterios de calidad visual

- Consistencia entre módulos.
- Jerarquía visual clara.
- Espaciado intencional.
- Estados de interacción completos.
- Iconos coherentes.
- Paneles y tablas legibles.
- Sin desbordamientos.
- Sin scroll innecesario anidado.
- Sin elementos decorativos que compitan con el contenido.
- Sin botones falsos.
- Sin texto de relleno en la versión final.
- Sin pantallas incompletas disfrazadas de producto.
