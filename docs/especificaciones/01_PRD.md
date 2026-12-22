# STORYMACHINE
## Product Requirements Document (PRD)

**Versión:** 1.0  
**Estado:** Especificación inicial para descubrimiento y desarrollo  
**Producto:** Aplicación de escritorio para creación narrativa, simulación de mundos y dirección de partidas  
**Nombre de trabajo:** STORYMACHINE

---

## 1. Visión del producto

STORYMACHINE será una plataforma de escritorio ambiciosa para crear, organizar, ejecutar y simular universos narrativos persistentes. Debe servir tanto a una persona que escribe una novela como a un narrador que dirige una campaña de rol o a un creador que desea observar cómo evolucionan personajes, facciones y sociedades bajo determinadas circunstancias.

La aplicación no debe limitarse a almacenar fichas y diálogos. Su núcleo debe representar un mundo como un conjunto de entidades relacionadas, con estados, reglas, cronología, conocimiento, recuerdos, motivaciones y consecuencias. Los personajes deben poder actuar y cambiar de manera coherente con lo que han vivido, lo que saben, lo que desean y las circunstancias que enfrentan.

La IA será una herramienta de interpretación, generación, análisis e improvisación. No será la autoridad absoluta del mundo ni tendrá permiso para modificar silenciosamente el canon. Los datos estructurados y los motores deterministas serán la fuente de verdad.

### 1.1 Objetivo principal

Construir una aplicación sólida y extensible que permita:

- Crear mundos, ambientaciones, personajes, facciones, localizaciones, objetos, reglas y acontecimientos.
- Mantener personajes con biografías, motivaciones, recuerdos, relaciones, objetivos y evolución psicológica persistente.
- Diseñar historias ramificadas y narrativas interactivas.
- Simular acontecimientos y comportamientos fuera de cámara.
- Gestionar campañas de rol y funcionar como asistente o director de juego (Dungeon Master).
- Ejecutar sesiones, encuentros, combates, tiradas, misiones y calendarios.
- Consultar la continuidad del mundo y detectar contradicciones.
- Probar líneas temporales alternativas sin alterar el canon original.
- Utilizar modelos de IA configurables, con control de costes y ejecución manual o automática.

### 1.2 Principios no negociables

1. **Continuidad antes que improvisación:** una respuesta ingeniosa que contradiga el canon es un error.
2. **Canon protegido:** la IA propone; el usuario decide qué cambios se vuelven oficiales, salvo automatizaciones expresamente autorizadas.
3. **Separación de conocimiento:** el narrador, el mundo, cada personaje y cada jugador pueden conocer información distinta.
4. **Memoria con contexto:** recordar no equivale a guardar un resumen genérico. Cada recuerdo debe conservar origen, fecha, participantes, importancia y fiabilidad.
5. **Determinismo donde importa:** tiradas, cálculos, reglas, inventarios, recursos, cronología y condiciones se resuelven mediante código verificable.
6. **IA opcional y económica:** ninguna función debe necesitar IA si puede resolverse de forma fiable con lógica local.
7. **Modularidad real:** los modos comparten el núcleo de datos, pero sus herramientas y flujos deben poder evolucionar de manera independiente.
8. **Experiencia de escritorio cuidada:** interfaz profesional, densa cuando sea útil, visual cuando aporte valor y completamente navegable.
9. **Datos del usuario bajo su control:** exportación, copias de seguridad, restauración y formatos legibles.
10. **No fingir capacidades:** si una simulación es aproximada, debe indicarlo; no debe presentar una inferencia como hecho histórico.

---

## 2. Usuarios y escenarios de uso

### 2.1 Perfiles principales

- **Escritor o creador:** construye mundos, personajes, cronologías, tramas y escenas.
- **Director de juego:** prepara y dirige campañas, administra NPC, reglas, combates, mapas, sesiones y consecuencias.
- **Simulador de mundos:** observa interacciones, relaciones, conflictos, facciones y evolución social.
- **Diseñador narrativo:** construye historias ramificadas, eventos, condiciones, misiones y diálogos.
- **Archivista de continuidad:** necesita consultar qué ocurrió, quién lo sabe, qué cambió y por qué.

La aplicación puede comenzar siendo utilizada por una sola persona, pero su modelo de datos no debe impedir que en el futuro existan perfiles de jugadores, permisos, campañas compartidas o exportaciones para terceros.

### 2.2 Casos de uso esenciales

1. Crear un proyecto y definir su ambientación.
2. Importar documentos `.md` existentes como material de referencia y lore.
3. Crear personajes y registrar su personalidad, historia, objetivos y relaciones.
4. Simular una conversación entre dos personajes respetando sus voces y conocimientos.
5. Registrar una escena y convertirla en eventos, recuerdos y cambios propuestos.
6. Crear una campaña y preparar una sesión.
7. Dirigir una partida con pantalla de DM, iniciativa, fichas, mapas y tiradas.
8. Consultar a un personaje sobre un secreto que conoce o desconoce.
9. Simular el avance de una facción mientras los protagonistas están ausentes.
10. Crear una misión con ramificaciones, condiciones y consecuencias.
11. Detectar contradicciones de cronología, ubicación, inventario o conocimiento.
12. Crear una línea temporal alternativa y compararla con la principal.
13. Generar un resumen de sesión o diario desde eventos confirmados.
14. Exportar un proyecto completo y restaurarlo sin pérdida de relaciones.

---

## 3. Estructura funcional del producto

STORYMACHINE tendrá tres modos principales que utilizarán un mismo núcleo de datos.

### 3.1 STORY MODE

Orientado a novelas, universos originales, escenas, historias interactivas y escritura.

Funciones:
- World Builder.
- Character Hub.
- Story Studio.
- Editor de escenas y diálogos.
- Grafo de decisiones y consecuencias.
- Cronología y archivo histórico.
- Relaciones y secretos.
- Generador de escenas asistido por IA.
- Herramientas de continuidad y revisión narrativa.
- Comparación de rutas y finales.

### 3.2 TABLETOP MODE

Orientado a campañas de rol y dirección de partidas.

Funciones:
- Campaign Vault.
- Session Manager.
- DM Screen.
- NPC Director.
- Character Sheets.
- Quest Architect.
- Encounter Architect.
- Dice & Rules Engine.
- Battle Maps.
- Initiative Tracker.
- Loot & Economy.
- Random Encounter Generator.
- Recap y registro de consecuencias.
- Herramientas de improvisación y reglas.

### 3.3 SIMULATION MODE

Orientado a simulación de personajes, relaciones, facciones y mundos vivos.

Funciones:
- Simulation Lab.
- Behavioral Engine.
- Motivation Engine.
- Relationship Chemistry.
- Faction Simulator.
- World Events.
- Civilization Simulator.
- Dynamic Economy.
- Calendar & Time Engine.
- Secrets & Rumors.
- Alternate Timeline Simulator.
- Informes de simulación y comparación de escenarios.

### 3.4 Núcleo compartido

Los tres modos utilizarán:
- World Model.
- Character Model.
- Event & Chronicle System.
- Relationship Graph.
- Knowledge & Memory System.
- Timeline Engine.
- Rules Engine.
- Asset & Document Library.
- AI Orchestration Layer.
- Search & Retrieval.
- Permission and Canon Control.
- Backup, Import and Export.

---

## 4. Requisitos funcionales

Las prioridades son:

- **P0:** indispensable para una primera versión funcional y coherente.
- **P1:** importante para completar la experiencia principal.
- **P2:** avanzado, experimental o posterior a la primera versión.

### 4.1 Proyectos y mundos

- **P0:** crear, abrir, renombrar, duplicar, archivar y eliminar proyectos con confirmación.
- **P0:** cada proyecto tendrá su propio universo, canon, reglas, documentos y configuración.
- **P0:** importar archivos Markdown y conservar su contenido y estructura.
- **P0:** clasificar documentos como canon, referencia, borrador, inspiración o material descartado.
- **P0:** asociar documentos a personajes, lugares, facciones, eventos y campañas.
- **P1:** importar/exportar JSON y paquetes completos del proyecto.
- **P1:** versiones y registro de cambios de documentos.
- **P2:** colaboración y sincronización multiusuario.

### 4.2 Character Hub

Cada personaje debe tener un archivo persistente y estructurado con:

- Identidad, nombres, alias, edad, especie, ocupación y descripción.
- Biografía y cronología personal.
- Rasgos de personalidad, valores, principios y límites.
- Motivaciones conscientes e inconscientes.
- Deseos, necesidades, ambiciones, miedos y aspiraciones.
- Objetivos a corto, medio y largo plazo.
- Conflictos internos y contradicciones.
- Habilidades, conocimientos, recursos e inventario.
- Relaciones con otros personajes.
- Recuerdos de eventos, conversaciones, promesas, traiciones y lugares.
- Estado emocional actual y factores que lo afectan.
- Voz, vocabulario, expresiones, gestos y manierismos.
- Arcos narrativos posibles y evolución confirmada.
- Diario personal y reflexiones.
- Secretos propios y secretos conocidos.
- Estado físico, condiciones y estados especiales, si el mundo lo requiere.

Requisitos:
- **P0:** crear, editar, buscar, filtrar y relacionar personajes.
- **P0:** distinguir hechos confirmados, recuerdos, creencias, sospechas y datos desconocidos.
- **P0:** permitir registrar cambios de personalidad o motivación con su causa y fecha.
- **P0:** mantener historial de cambios y posibilidad de revertirlos.
- **P1:** simular conversaciones y acciones coherentes con el personaje.
- **P1:** proponer evolución sin imponerla.
- **P1:** generar diarios basados exclusivamente en recuerdos y conocimientos del personaje.
- **P2:** análisis longitudinal de evolución psicológica y arcos emergentes.

### 4.3 Motivaciones y comportamiento

El sistema debe permitir definir múltiples motivaciones con:
- Tipo.
- Intensidad o prioridad.
- Estado: activa, satisfecha, bloqueada, abandonada o en conflicto.
- Condiciones de activación.
- Objetivo asociado.
- Obstáculos.
- Coste o riesgo percibido.
- Fecha de creación y cambios.
- Evidencias que la fortalecen o debilitan.

El motor de comportamiento debe evaluar, como mínimo:
- Personalidad.
- Motivaciones activas.
- Valores y límites.
- Estado emocional.
- Recuerdos relevantes.
- Conocimientos disponibles.
- Relaciones.
- Recursos y capacidades.
- Situación inmediata.
- Riesgos y consecuencias previstas.

La simulación debe poder producir varias acciones candidatas, explicar por qué una es más probable y permitir que el usuario ajuste autonomía, aleatoriedad y nivel de intervención. No debe convertir rasgos narrativos en una fórmula psicológica presentada como ciencia.

### 4.4 Memoria y conocimiento

- **P0:** registrar eventos y recuerdos vinculados a personajes.
- **P0:** cada recuerdo debe tener fuente, fecha, contexto, participantes, relevancia y fiabilidad.
- **P0:** separar el evento objetivo de la interpretación subjetiva.
- **P0:** permitir que un personaje recuerde mal, olvide, desconozca o interprete de forma sesgada.
- **P0:** definir quién conoce cada hecho y desde cuándo.
- **P1:** búsqueda semántica local o mediante proveedor configurable.
- **P1:** recuperación contextual de recuerdos para diálogos y simulaciones.
- **P2:** decaimiento, consolidación y transformación de recuerdos configurable.

### 4.5 Relaciones

Cada relación podrá contener:
- Tipo o vínculo.
- Confianza.
- Afecto, admiración, respeto, rivalidad, resentimiento, temor, dependencia u otras dimensiones configurables.
- Estado y evolución.
- Historia compartida.
- Promesas, deudas, conflictos y secretos.
- Percepción individual de cada parte.
- Visibilidad y fiabilidad de la información.

Las relaciones no tienen que ser simétricas. A debe poder confiar en B mientras B desconfía de A.

### 4.6 Story Studio

- **P0:** crear historias, capítulos, escenas y secuencias.
- **P0:** editor de nodos para diálogos, decisiones, condiciones, eventos, consecuencias, misiones, cinemáticas y puntos de entrada/salida.
- **P0:** conectar nodos y validar rutas rotas o inaccesibles.
- **P1:** variables narrativas, condiciones y banderas.
- **P1:** vista de grafo y vista de lectura.
- **P1:** pruebas de rutas y finales.
- **P2:** exportación a formatos de motores narrativos como Ink o Yarn Spinner, si es viable.

### 4.7 Campaign Vault y herramientas de DM

- **P0:** crear campañas, sesiones, jugadores, personajes, NPC, misiones y localizaciones.
- **P0:** preparar sesiones con notas públicas y privadas.
- **P0:** pantalla de DM con iniciativa, participantes, condiciones, recursos y notas.
- **P0:** hojas de personaje configurables.
- **P0:** motor de dados y registro de tiradas.
- **P1:** perfiles de reglas, empezando por un sistema genérico configurable.
- **P1:** encuentros, recompensas, inventario y economía.
- **P1:** mapas con cuadrícula, tokens, capas y niebla de guerra.
- **P1:** recap de sesión desde notas o transcripciones, siempre revisable.
- **P2:** paquetes de reglas comunitarios, sujetos a licencias y permisos.

No incluir contenido protegido de manuales comerciales sin que el usuario lo proporcione o exista permiso. La aplicación debe permitir crear perfiles propios y referencias personales.

### 4.8 Simulación de mundo

- **P0:** calendario, cronología y avance del tiempo.
- **P0:** simulación manual de acciones de personajes y eventos.
- **P1:** actividad fuera de cámara para NPC y facciones.
- **P1:** eventos dinámicos con condiciones, consecuencias y participantes.
- **P1:** facciones con objetivos, recursos, territorios, alianzas y rivalidades.
- **P1:** secretos y rumores con origen, propagación, distorsión y conocimiento.
- **P2:** economía, población, migraciones, cultura, política y civilizaciones.
- **P2:** simulaciones prolongadas con límites de rendimiento y resúmenes verificables.

### 4.9 AI Game Master y asistencia IA

La IA podrá:
- Narrar escenas y describir entornos.
- Interpretar NPC con voz y conocimientos limitados.
- Proponer consecuencias de acciones.
- Improvisar encuentros, personajes y pistas.
- Consultar el estado del mundo.
- Resumir sesiones y extraer eventos candidatos.
- Ayudar a preparar campañas y escenas.
- Simular conversaciones.
- Explicar por qué un personaje podría actuar de cierta manera.

La IA no podrá, sin autorización:
- Cambiar hechos canónicos.
- Alterar tiradas o resultados deterministas.
- Crear recursos o inventario de forma silenciosa.
- Dar a un personaje información que no conoce.
- Cambiar fechas, ubicaciones o relaciones confirmadas.
- Borrar o sobrescribir recuerdos.
- Convertir una sugerencia en evento oficial.

### 4.10 Continuidad y consistencia

El sistema debe detectar:
- Personajes en dos lugares incompatibles al mismo tiempo.
- Personajes que conocen información que nunca recibieron.
- Objetos duplicados, desaparecidos o asignados a dos propietarios.
- Eventos en orden temporal imposible.
- Relaciones o cambios sin evento de origen.
- NPC muertos o ausentes que actúan sin explicación.
- Misiones incompatibles o condiciones contradictorias.
- Versiones de lore que entran en conflicto.

Los conflictos se presentarán con evidencia, severidad y opciones de resolución. No se corregirá el canon automáticamente.

### 4.11 Líneas temporales alternativas

- Duplicar un estado del mundo desde un punto concreto.
- Registrar una divergencia.
- Ejecutar una simulación aislada.
- Comparar eventos, personajes, relaciones, misiones y resultados.
- Descartar o promover una rama con confirmación explícita.
- Evitar que datos alternativos contaminen el canon principal.

### 4.12 Datos y seguridad

- **P0:** almacenamiento local persistente.
- **P0:** guardado automático y manejo de errores.
- **P0:** copias de seguridad y restauración.
- **P0:** exportación completa del proyecto.
- **P0:** no depender de conexión para funciones básicas.
- **P1:** cifrado opcional de proyectos sensibles.
- **P1:** bloqueo de aplicación o proyecto.
- **P2:** sincronización entre dispositivos y colaboración.

---

## 5. Requisitos no funcionales

- Aplicación de escritorio para Windows como plataforma prioritaria.
- Arquitectura preparada para expansión multiplataforma.
- Inicio razonablemente rápido y operaciones comunes fluidas.
- Interfaz adaptable a diferentes resoluciones y escalado de Windows.
- Accesibilidad por teclado, contraste suficiente y estados visibles.
- Búsqueda rápida en proyectos grandes.
- Operaciones costosas en segundo plano con progreso y cancelación cuando sea seguro.
- Persistencia transaccional y recuperación ante cierres inesperados.
- Logs técnicos sin incluir secretos ni claves API.
- Errores comprensibles y acciones de recuperación.
- Pruebas automatizadas para reglas, persistencia, importación y continuidad.
- No bloquear la interfaz durante generación IA o simulaciones.
- La aplicación debe seguir siendo útil sin proveedor IA configurado.

---

## 6. Control de IA y costes

El usuario debe poder configurar:
- Proveedor y modelo por función.
- Modo manual, semiautomático o automático por función.
- Límites de contexto y salida.
- Presupuesto o límite de uso por sesión/proyecto, cuando el proveedor lo permita.
- Confirmación antes de operaciones costosas.
- Modelo económico para tareas simples.
- Modelo avanzado para tareas complejas.
- Desactivación total de IA.
- Uso de plantillas y lógica local cuando corresponda.

Mostrar estimaciones y consumo cuando el proveedor exponga datos fiables. No inventar cifras de coste. No enviar documentos completos si basta con recuperar fragmentos relevantes.

---

## 7. Experiencia visual esperada

La interfaz debe sentirse como una herramienta creativa profesional, con identidad propia. Debe combinar:
- Claridad de una aplicación de escritorio de producción.
- Profundidad visual de un archivo narrativo o biblioteca.
- Densidad y precisión de una herramienta técnica.
- Espacios de trabajo inmersivos para escritura y dirección de partidas.

No debe parecer un dashboard administrativo genérico ni una plantilla SaaS. Se espera un diseño cuidado en navegación, jerarquía, tipografía, color, iconografía, paneles, tablas, grafos, estados vacíos, transiciones y microinteracciones.

Los tres modos pueden tener acentos y composiciones propias, pero deben compartir un sistema de diseño coherente.

---

## 8. Alcance y estrategia de entrega

No intentar implementar todos los módulos de una sola vez. La visión completa debe quedar documentada desde el inicio, pero la implementación será incremental y vertical.

Orden recomendado:
1. Descubrimiento y validación de decisiones.
2. Fundación de aplicación, proyectos, base de datos y sistema visual.
3. Núcleo del mundo, entidades y documentos.
4. Character Hub, memoria, relaciones y cronología.
5. Story Studio.
6. Campaign Vault y herramientas de DM.
7. Simulation Engine.
8. AI Orchestration y AI Game Master.
9. Continuidad avanzada, líneas alternativas y simulaciones.
10. Pulido, pruebas, rendimiento, empaquetado y documentación.

Cada fase debe terminar con una aplicación ejecutable, datos persistentes, pruebas y criterios de aceptación.

---

## 9. Métricas de calidad y aceptación

El producto no se considerará completo por tener muchas pantallas. Debe demostrar que:

- Un proyecto puede crearse, cerrarse y reabrirse sin perder información.
- Un personaje mantiene sus datos, relaciones, recuerdos y cronología.
- Un recuerdo puede ser conocido por un personaje y desconocido por otro.
- Una conversación no altera el canon por sí sola.
- Los eventos confirmados generan cambios rastreables.
- El motor detecta al menos las contradicciones críticas definidas.
- Las tiradas y cálculos producen resultados reproducibles según sus reglas.
- Una sesión de rol puede prepararse, dirigirse y resumirse.
- Una historia ramificada puede validarse y probarse.
- Una simulación alternativa no modifica la línea principal.
- Los datos se pueden exportar y restaurar.
- La aplicación conserva utilidad sustancial sin IA.
- La interfaz tiene estados completos y comportamiento consistente.
