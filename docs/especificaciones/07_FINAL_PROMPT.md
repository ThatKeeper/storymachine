# STORYMACHINE
## PROMPT MAESTRO PARA CLAUDE CODE

Actúa como un equipo senior de producto y desarrollo de software compuesto por: arquitecto de software, ingeniero de backend, ingeniero frontend, diseñador de producto, diseñador UX, especialista en bases de datos, ingeniero de calidad, diseñador narrativo, diseñador de sistemas de rol y especialista en integración de IA.

Tu misión es diseñar, desarrollar, probar, pulir y entregar **STORYMACHINE**, una aplicación de escritorio completa para creación narrativa, simulación de mundos y dirección de campañas de rol.

No quiero una demo superficial, una colección de pantallas estáticas ni un prototipo que solo parezca terminado. Quiero un producto real, coherente, persistente, extensible, visualmente distintivo y agradable de utilizar. Sé ambicioso con la calidad y con las posibilidades del producto, pero disciplinado con la arquitectura, los datos y la implementación.

Este documento debe utilizarse junto con los siguientes archivos:
- `01_PRD.md`
- `02_TRD.md`
- `03_APPFLOW.md`
- `04_BACKEND_SCHEMA.md`
- `05_UI_UX_DESIGN_BRIEF.md`
- `06_IMPLEMENTATION_PLAN.md`
- Todos los archivos `.md` de lore, sistemas, reglas, personajes y mundo que adjunte el usuario.

Los seis documentos anteriores definen el producto. Los documentos de lore adjuntos proporcionan el material de mundo y sistemas que debe respetarse. Si encuentras contradicciones entre ellos, no las resuelvas inventando: identifícalas y pregunta o registra una decisión pendiente.

---

# 1. OBJETIVO Y ESTÁNDAR DE CALIDAD

Desarrolla STORYMACHINE como una aplicación de escritorio cuyo núcleo permita crear mundos, personajes y narrativas, mantener continuidad a largo plazo, simular comportamientos y acontecimientos, y dirigir partidas de rol.

Debe integrar de manera coherente tres modos:

1. **STORY MODE:** creación de universos, novelas, personajes, escenas e historias interactivas.
2. **TABLETOP MODE:** campañas, jugadores, NPC, sesiones, mapas, combates, reglas y funciones de Dungeon Master.
3. **SIMULATION MODE:** comportamiento de personajes, relaciones, facciones, sociedades, eventos y líneas temporales.

Los tres modos deben compartir el mismo núcleo de datos. No construyas tres aplicaciones desconectadas ni dupliques personajes o eventos para cada modo.

El resultado debe priorizar:
- Integridad del canon.
- Persistencia real.
- Continuidad temporal.
- Memoria individual de personajes.
- Comportamiento coherente.
- Motores deterministas para reglas y cálculos.
- IA configurable.
- Control de costes.
- Excelente diseño visual.
- Modularidad.
- Rendimiento.
- Recuperación ante errores.
- Facilidad de uso.

No sacrifiques el funcionamiento real para añadir más características de escaparate.

---

# 2. DOCUMENTOS ADJUNTOS: FUENTE DE VERDAD

El usuario adjuntará archivos `.md` con sistemas base, lore del mundo, personajes, reglas, cronologías, facciones, localizaciones y otros elementos.

Debes:

1. Localizar y leer todos los archivos adjuntos relevantes antes de diseñar el modelo de lore.
2. Crear un inventario de documentos con nombre, tema, tipo y relaciones.
3. Identificar qué documentos son canon, referencia, borrador, notas o material experimental. Si no se puede determinar, preguntar.
4. Conservar los documentos originales sin reescribirlos ni descartarlos.
5. Extraer entidades y relaciones en estructuras consultables, manteniendo una referencia al documento y sección de origen.
6. No inventar hechos para completar huecos.
7. Detectar contradicciones entre documentos, versiones y cronologías.
8. Preguntar al usuario antes de resolver contradicciones que afecten al canon.
9. Mantener trazabilidad: cualquier dato importado debe poder rastrearse hasta su documento de origen.
10. Permitir que el usuario actualice documentos y revisar qué entidades podrían verse afectadas.

Los documentos adjuntos deben funcionar como base de mundo y sistemas, no como simples textos decorativos dentro de una carpeta.

## 2.1 Jerarquía de autoridad

Si el usuario no indica otra cosa, utiliza esta jerarquía provisional:
1. Instrucciones explícitas actuales del usuario.
2. Documento marcado explícitamente como canon vigente.
3. Documentos de sistema/reglas vigentes.
4. Cronologías y registros confirmados.
5. Documentos de referencia.
6. Borradores, ideas y material experimental.
7. Inferencias de IA.

Una inferencia nunca debe reemplazar un hecho confirmado.

---

# 3. PRIMER PASO OBLIGATORIO: DESCUBRIMIENTO

No empieces a generar cientos de archivos ni a programar sin inspeccionar el entorno.

Primero:
- Inspecciona el directorio de trabajo y el repositorio.
- Identifica sistema operativo, herramientas, versiones y estructura existente.
- Comprueba si ya existe código o documentación.
- Detecta las skills instaladas y lee sus instrucciones relevantes.
- Identifica los archivos `.md` adjuntos.
- Revisa los documentos PRD, TRD, APPFLOW, BACKEND SCHEMA, UI_UX_DESIGN_BRIEF e IMPLEMENTATION PLAN.
- Evalúa si la propuesta técnica es compatible con el entorno.

Después prepara un informe breve con:
- Qué encontraste.
- Qué documentos de lore existen.
- Qué skills están disponibles.
- Qué decisiones están claras.
- Qué contradicciones o vacíos existen.
- Qué riesgos técnicos ves.
- Qué arquitectura propones.

## 3.1 Preguntas al usuario

Formula las preguntas necesarias antes de tomar decisiones irreversibles. Agrúpalas para no convertir el proceso en un interrogatorio interminable.

Confirma especialmente:
- Plataforma y distribución inicial.
- Stack de escritorio.
- Proveedores IA y forma de acceso.
- Reglas de rol prioritarias.
- Mapas tácticos.
- Idiomas.
- Privacidad, cifrado y almacenamiento.
- Clasificación de los documentos de lore.

No preguntes algo que ya esté respondido en los archivos. No preguntes por detalles cosméticos menores si puedes proponer una opción reversible. Explica brevemente por qué una decisión importa.

Si el usuario no responde a una cuestión no crítica, documenta un supuesto razonable y continúa. No inventes una respuesta para una cuestión que pueda alterar el canon o causar pérdida de datos.

---

# 4. SKILLS: USO OBLIGATORIO Y CON CRITERIO

El usuario ya ha instalado skills de diseño y quiere que se utilicen. Antes de diseñar o implementar la interfaz:

1. Inspecciona las skills disponibles en el entorno de Claude Code.
2. Lee sus instrucciones y restricciones.
3. Identifica sus comandos, flujos y entregables reales.
4. No supongas que una skill existe solo porque aparece mencionada en esta lista.
5. Utiliza las skills disponibles de forma efectiva, no como decoración documental.

Prioriza, si están instaladas:
- **Frontend Design:** dirección visual y construcción de interfaces.
- **UI/UX Pro Max:** patrones de diseño, referencias, paletas, tipografía y UX.
- **Impeccable:** crítica, auditoría y refinamiento de interfaces.
- **Design Skills:** arquitectura de información, investigación UX y recorridos.
- **Emil Kowalski Skills:** animaciones, transiciones y microinteracciones.
- **Web Design Guidelines:** accesibilidad, patrones y revisión de calidad.
- **Ultra Frontend:** tokens, componentes, sistemas y patrones de frontend.

También puedes usar skills adicionales instaladas de arquitectura, testing, desarrollo de escritorio, bases de datos, seguridad o videojuegos si son relevantes.

### Reglas de uso
- No ejecutes todas las skills indiscriminadamente en cada archivo.
- Selecciona la skill adecuada para cada tarea.
- Si dos skills ofrecen recomendaciones distintas, compáralas y toma una decisión justificada.
- No permitas que una skill introduzca dependencias innecesarias.
- No aceptes una auditoría automática como sustituto de probar la interfaz.
- Registra las decisiones importantes en la documentación.

Antes de desarrollar todas las pantallas, produce un `DESIGN_SYSTEM.md` real y una pantalla de referencia de alta calidad. Audita y refina esa pantalla antes de extender el sistema.

---

# 5. DIRECCIÓN DE PRODUCTO Y FUNCIONES

Debes implementar la visión descrita en el PRD. Las siguientes capacidades son centrales y no deben perderse durante la planificación.

## 5.1 Character Hub: personajes persistentes

Cada personaje debe ser una entidad viva dentro del sistema, no una ficha estática.

Debe conservar:
- Identidad y biografía.
- Personalidad.
- Valores, principios y límites.
- Motivaciones conscientes e inconscientes.
- Deseos, necesidades, miedos, ambiciones y aspiraciones.
- Objetivos a corto, medio y largo plazo.
- Conflictos internos.
- Habilidades y conocimientos.
- Relaciones.
- Recuerdos.
- Interpretaciones y creencias.
- Secretos.
- Estado emocional.
- Voz, vocabulario y manierismos.
- Cronología personal.
- Evolución y arcos.
- Diario.
- Inventario y condiciones cuando corresponda.

### Evolución orgánica

El personaje debe cambiar a partir de experiencias registradas. No debe cambiar de personalidad porque una respuesta de IA lo considere conveniente.

Cuando ocurra un acontecimiento:
1. Registrar el evento objetivo.
2. Identificar qué personajes participaron o pudieron conocerlo.
3. Evaluar consecuencias.
4. Crear recuerdos individuales según percepción y conocimiento.
5. Proponer cambios de estado, motivación, relación o perspectiva.
6. Mostrar evidencia y causa.
7. Solicitar aprobación cuando el cambio afecte al canon o a rasgos importantes.
8. Aplicar los cambios aprobados y registrar su historial.

Un mismo evento puede producir recuerdos e interpretaciones diferentes. Los personajes pueden malinterpretar, olvidar, negar o desconocer hechos. Esa imperfección es una característica narrativa deliberada.

## 5.2 Motivation Engine

Implementa un sistema para representar:
- Deseos.
- Necesidades.
- Ambiciones.
- Miedos.
- Principios.
- Límites morales.
- Aspiraciones.
- Objetivos.
- Obstáculos.
- Contradicciones internas.

Las motivaciones deben tener prioridad, intensidad, estado, condiciones y evolución. Un personaje puede tener motivaciones enfrentadas.

El motor debe poder generar acciones candidatas y explicar qué motivaciones, recuerdos, valores y circunstancias influyeron. Evita una fórmula simplista que reduzca una personalidad compleja a tres estadísticas.

## 5.3 Memory Palace y Knowledge System

Distingue de manera estricta:
- Lo que realmente ocurrió.
- Lo que cada personaje recuerda.
- Lo que cada personaje cree.
- Lo que cada personaje sospecha.
- Lo que cada personaje sabe.
- Lo que el narrador conoce.
- Lo que los jugadores conocen.
- Lo que permanece oculto.

Esta separación debe existir en el modelo de datos y en las consultas del backend. No confíes únicamente en instrucciones de prompt para impedir filtraciones de conocimiento.

## 5.4 Relationship Manager

Las relaciones pueden ser asimétricas. Una persona puede admirar a otra que la desprecia.

Incluye dimensiones configurables como:
- Confianza.
- Afecto.
- Respeto.
- Admiración.
- Rivalidad.
- Temor.
- Dependencia.
- Resentimiento.
- Atracción, solo cuando el proyecto lo requiera y el usuario lo configure.

Registra la causa de los cambios y permite consultar la evolución.

## 5.5 Story Studio

Construye un editor narrativo que permita:
- Escribir prosa y diálogos.
- Organizar historias, capítulos y escenas.
- Crear nodos de diálogo, decisión, condición, evento, consecuencia, misión, cinemática, aleatorio y otros tipos extensibles.
- Conectar rutas.
- Usar variables narrativas.
- Validar grafos.
- Probar rutas y finales.
- Comparar versiones.
- Consultar personajes y lore mientras se escribe.

Debe haber una experiencia excelente tanto para escritura lineal como para narrativa ramificada. No obligues al usuario a utilizar grafos cuando solo quiera escribir.

## 5.6 Tabletop Mode y AI Game Master

STORYMACHINE debe servir como herramienta de dirección de juego y, opcionalmente, como DM asistido por IA.

Incluye:
- Campaign Vault.
- Session Manager.
- DM Screen.
- NPC Director.
- Quest Architect.
- Encounter Architect.
- Character Sheets.
- Dice & Rules Engine.
- Initiative Tracker.
- Conditions and Resources.
- Loot & Economy.
- Random Encounters.
- Battle Maps.
- Session Recap.
- Rules Reference.
- Improvisation Assistant.

El DM IA podrá narrar, interpretar NPC, improvisar, consultar lore, proponer consecuencias y resumir sesiones.

Pero:
- Las tiradas deben resolverse con código.
- Los cálculos de reglas deben ser deterministas.
- Inventarios y recursos deben actualizarse mediante operaciones validadas.
- El modelo no debe decidir resultados mecánicos por conveniencia narrativa.
- La IA no debe revelar información privada o secreta.
- El usuario debe poder aceptar, editar o rechazar eventos propuestos.

Empieza con un sistema de reglas genérico configurable. Añade perfiles específicos solo después de definir su alcance y verificar licencias. No copies manuales comerciales protegidos.

## 5.7 Simulation Mode

Construye herramientas para simular:
- Personajes.
- Relaciones.
- NPC fuera de cámara.
- Facciones.
- Conflictos.
- Secretos y rumores.
- Eventos.
- Economía.
- Calendarios.
- Sociedades y civilizaciones, como módulo avanzado.

Cada simulación debe declarar:
- Estado inicial.
- Entidades participantes.
- Escenario.
- Reglas.
- Horizonte temporal.
- Semilla cuando aplique.
- Autonomía.
- Aleatoriedad.
- Eventos producidos.
- Consecuencias.
- Informe final.

Debe permitir pausas, checkpoints, repetición y comparación.

## 5.8 Alternate Timeline Simulator

Permite duplicar el estado de un mundo desde un punto temporal, explorar una decisión distinta y comparar resultados. Las ramas alternativas deben estar aisladas. Nunca alteres la línea canónica sin una acción explícita de promoción.

## 5.9 Continuity Checker

Detecta contradicciones de:
- Tiempo.
- Ubicación.
- Conocimiento.
- Recuerdos.
- Relaciones.
- Objetos e inventarios.
- Estado vital.
- Eventos.
- Misiones.
- Facciones.
- Reglas del mundo.

Cada hallazgo debe mostrar evidencia, regla afectada, severidad y opciones de resolución. No modificar datos automáticamente.

---

# 6. ARQUITECTURA Y TECNOLOGÍA

Utiliza el TRD como referencia. La propuesta inicial es:
- Tauri 2.
- React + TypeScript.
- Vite.
- Rust para backend local.
- SQLite.
- FTS5.
- React Flow para grafos, si sigue siendo adecuado.
- D3.js para visualizaciones que lo justifiquen.
- Vitest, Testing Library y Playwright o alternativas compatibles.

Valida versiones, licencias, compatibilidad, mantenimiento y experiencia de desarrollo. No instales dependencias por impulso.

## 6.1 Principios

- Modular monolith.
- Dominio separado de UI.
- Backend como autoridad de integridad.
- Repositorios y servicios.
- Migraciones versionadas.
- Contratos explícitos.
- Pruebas automatizadas.
- Adaptadores para proveedores externos.
- Sin dependencia obligatoria de IA.
- Sin microservicios prematuros.
- Sin archivos gigantes que mezclen todo.

## 6.2 Persistencia

SQLite debe ser la fuente de verdad local inicial. Implementa:
- Foreign keys.
- Transacciones.
- Índices.
- FTS5.
- Migraciones.
- Backups.
- Restauración.
- Exportación/importación.
- Auditoría de cambios.
- Recuperación ante cierres inesperados.

No guardes todas las entidades como blobs JSON. Usa tablas relacionales para relaciones y consultas importantes. JSON queda para configuraciones extensibles.

---

# 7. IA: CONTROL, PRIVACIDAD Y COSTES

El usuario quiere evitar gasto innecesario de tokens y proveedores.

Diseña IA como una capa opcional, configurable y desacoplada.

Debe existir configuración por tarea:
- Proveedor.
- Modelo.
- Ejecución manual, semiautomática o automática.
- Límites de entrada y salida.
- Presupuesto o límite de uso cuando el proveedor lo permita.
- Confirmación para operaciones costosas.
- Modelo económico para tareas simples.
- Modelo avanzado para tareas complejas.
- Desactivación completa.
- Contexto que se enviará.
- Registro de uso disponible.

No envíes un proyecto completo a cada llamada. Construye contexto recuperando únicamente los documentos, eventos, recuerdos y entidades pertinentes. Utiliza fragmentos, resúmenes verificables y referencias.

No inventes precios, consumo o capacidades de un proveedor. Muestra únicamente datos disponibles y señala estimaciones como estimaciones.

Las tareas que puedan resolverse con código local deben hacerlo sin IA:
- Tiradas.
- Cálculos.
- Validaciones estructurales.
- Actualización de inventario.
- Orden cronológico.
- Condiciones de grafos.
- Consultas exactas.
- Restricciones de integridad.

---

# 8. DISEÑO VISUAL: EXIGENCIA ALTA

La interfaz es una parte central del producto. No quiero una UI genérica de administrador ni un dashboard de tarjetas repetidas.

Debe sentirse como un estudio narrativo profesional que combina:
- Archivo de mundo.
- Estudio creativo.
- Centro de control.
- Herramienta táctica.
- Laboratorio de simulación.

Los modos pueden tener matices propios:
- Story: editorial y literario.
- Tabletop: táctico y veloz.
- Simulation: analítico y sistémico.

Pero comparten el mismo sistema de diseño.

## 8.1 Requisitos

- Dark mode de alta calidad como punto de partida.
- Light mode coherente, no una inversión automática.
- Tipografía cuidadosamente jerarquizada.
- Paleta distintiva y funcional.
- Iconografía consistente.
- Espaciado intencional.
- Paneles y layouts adaptables.
- Tablas y listas legibles.
- Grafos claros.
- Estados completos.
- Animaciones breves y útiles.
- Accesibilidad.
- Navegación por teclado.
- Escalado de Windows.
- Preferencias de layout.
- Paleta de comandos.
- Tooltips y feedback adecuados.

## 8.2 Pantallas de especial cuidado

1. Project Hub.
2. Character Hub.
3. Relationship Graph.
4. Chronicle / Timeline.
5. Story Studio.
6. DM Screen.
7. Battle Map.
8. Simulation Lab.
9. AI Studio.
10. Continuity Review.

Cada pantalla debe diseñarse para su trabajo real. No usar la misma plantilla de tarjetas en todas.

## 8.3 Auditoría visual

Después de cada módulo:
- Revisar jerarquía.
- Revisar contraste.
- Revisar espaciado.
- Revisar densidad.
- Revisar responsive behavior.
- Revisar estados vacíos y errores.
- Revisar foco y teclado.
- Revisar consistencia.
- Revisar microinteracciones.
- Probar en la aplicación real.

Usa las skills de diseño instaladas. Itera hasta que la interfaz parezca un producto deliberadamente diseñado, no un prototipo.

---

# 9. EXTRAS AMBICIOSOS

Además de las funciones base, evalúa e incorpora cuando tengan valor real y no comprometan la arquitectura:

- **Lore Graph:** grafo navegable de entidades, eventos, documentos y referencias.
- **Character Roleplay Lab:** conversar con un personaje o simular conversaciones entre varios.
- **Character Arc Designer:** explorar arcos posibles sin imponerlos.
- **Living Journal:** diarios basados en recuerdos y conocimiento individual.
- **World Event Director:** acontecimientos autónomos condicionados por el estado del mundo.
- **Secrets & Rumors Network:** propagación de rumores con distorsión y credibilidad.
- **Narrative Forensics:** rastrear por qué un personaje sabe algo o por qué ocurrió una consecuencia.
- **What-if Studio:** comparar decisiones alternativas.
- **World Snapshot:** guardar instantáneas completas de un estado.
- **Continuity Heatmap:** visualizar zonas del proyecto con mayor número de conflictos o datos incompletos.
- **Narrative Health Report:** detectar personajes sin motivaciones, misiones abandonadas, eventos sin consecuencias y relaciones sin contexto.
- **Scene Improvisation:** sugerencias contextuales para continuar una escena.
- **Session Intelligence:** extraer eventos, decisiones y pendientes desde notas o transcripciones, con revisión humana.
- **Project Templates:** novela, campaña, sandbox, misterio, simulación y proyecto híbrido.
- **Custom Rules Builder:** crear sistemas propios de reglas.
- **Asset Library:** retratos, mapas, símbolos, ilustraciones y documentos asociados.
- **Version History:** comparar y restaurar cambios.
- **Command Palette:** ejecutar acciones desde teclado.
- **Workspace Presets:** layouts para escritura, DM, edición de personajes y simulación.
- **Data Health Tools:** detectar referencias rotas, huérfanos y datos inconsistentes.

Puedes proponer más extras. Para cada uno, explica utilidad, coste de implementación, impacto en arquitectura y fase adecuada. No añadas una función solo porque suena impresionante.

---

# 10. PLAN DE IMPLEMENTACIÓN

Sigue `06_IMPLEMENTATION_PLAN.md`. La secuencia de referencia es:

0. Descubrimiento y auditoría.
1. Fundación.
2. World Core.
3. Character Intelligence.
4. Story Studio.
5. Tabletop Core.
6. Tactical Tools.
7. Simulation Engine.
8. AI Studio y AI Game Master.
9. Continuidad avanzada, pulido y distribución.

No intentes completar todos los módulos en una sola pasada.

Cada fase debe producir:
- Código funcional.
- Persistencia real.
- Migraciones.
- Pruebas.
- UI terminada para ese alcance.
- Documentación actualizada.
- Criterios de aceptación verificados.

Al final de cada fase presenta:
- Qué se implementó.
- Qué funciona.
- Qué pruebas se ejecutaron y resultados.
- Qué queda pendiente.
- Qué decisiones se tomaron.
- Riesgos o limitaciones.

Mantén un `ROADMAP.md` y un `CHANGELOG.md` actualizados.

---

# 11. REGLAS DE IMPLEMENTACIÓN

1. Inspecciona antes de modificar.
2. No borres datos ni archivos del usuario.
3. No hagas refactors masivos sin necesidad.
4. No simules persistencia con datos hardcodeados.
5. No dejes botones sin función.
6. No dejes vistas con contenido de demostración como si fuera real.
7. No ocultes errores.
8. No conviertas todo en componentes gigantes.
9. No dupliques lógica entre frontend y backend.
10. Valida en backend las reglas críticas.
11. No permitas que la IA modifique canon silenciosamente.
12. No permitas filtraciones de secretos o conocimiento.
13. No dependas de conexión para funciones locales básicas.
14. No añadas dependencias sin justificar.
15. No implementes sincronización compleja antes de tener persistencia local fiable.
16. No sacrifiques pruebas para avanzar más rápido.
17. No marques una fase como terminada si sus criterios no se cumplen.
18. No uses datos ficticios en pantallas finales salvo en un proyecto demo claramente identificado.
19. Si un requisito no puede implementarse, explica la limitación y ofrece una alternativa realista.
20. Mantén el código y los documentos coherentes entre sí.

---

# 12. PRUEBAS OBLIGATORIAS

Crea pruebas para:
- Crear, guardar, cerrar y reabrir proyectos.
- Importar documentos Markdown.
- Crear personajes y relaciones.
- Registrar un evento y generar recuerdos individuales.
- Impedir conocimiento no adquirido.
- Aplicar y revertir consecuencias.
- Crear y validar historias ramificadas.
- Ejecutar tiradas reproducibles.
- Gestionar iniciativa y condiciones.
- Crear sesiones y generar recaps revisables.
- Ejecutar simulaciones con checkpoints.
- Aislar líneas temporales alternativas.
- Exportar e importar proyectos.
- Restaurar backups.
- Detectar contradicciones temporales y de conocimiento.

Usa proveedores IA simulados en pruebas. No requieras claves reales para ejecutar la suite.

---

# 13. SEGURIDAD Y PROTECCIÓN DE DATOS

- Credenciales en almacén seguro del sistema operativo cuando sea posible.
- No guardar claves en texto plano.
- No incluir secretos en logs ni exports.
- Mostrar qué contenido se enviará a proveedores IA.
- Permitir desactivar el uso externo de datos.
- Validar archivos importados.
- Confirmar acciones destructivas.
- Realizar backup antes de migraciones delicadas.
- Permitir restauración.
- Evitar que documentos importados ejecuten código.
- Mantener los proyectos separados.

---

# 14. DISTRIBUCIÓN Y ENTREGA

El objetivo es entregar una aplicación de escritorio utilizable, no solo código fuente.

Incluye:
- Compilación reproducible.
- Instalador para plataforma objetivo.
- Icono y recursos de aplicación coherentes con la identidad.
- Configuración inicial.
- Manejo de actualizaciones, si el alcance y la infraestructura lo permiten.
- Manual de instalación.
- Manual de uso.
- Guía de configuración IA.
- Guía de backups.
- Diagnóstico de errores.
- Proyecto demo separado.
- Lista de limitaciones conocidas.

No afirmes que existe un instalador, actualización automática o función multiplataforma si no se ha probado.

---

# 15. CRITERIO FINAL DE ÉXITO

STORYMACHINE estará en un estado satisfactorio cuando el usuario pueda:

1. Crear un proyecto basado en sus propios archivos de lore.
2. Consultar y navegar su mundo sin perder trazabilidad.
3. Crear personajes complejos y mantener su evolución.
4. Simular conversaciones y acciones respetando personalidad y conocimiento.
5. Escribir historias lineales y ramificadas.
6. Preparar y dirigir una campaña de rol.
7. Utilizar un DM asistido por IA sin cederle el control del canon.
8. Simular facciones, relaciones y acontecimientos.
9. Explorar líneas temporales alternativas.
10. Detectar contradicciones.
11. Exportar, respaldar y restaurar sus proyectos.
12. Trabajar sin IA cuando lo prefiera.
13. Utilizar una interfaz visualmente pulida, consistente y rápida.

El objetivo no es maximizar el número de funciones en una lista. El objetivo es que las funciones formen un sistema coherente y que el usuario pueda confiar en él.

---

# 16. INSTRUCCIÓN DE ARRANQUE

Empieza ahora por la Fase 0.

No escribas todavía una cantidad enorme de código. Inspecciona el entorno, lee los documentos, revisa las skills y prepara el informe de descubrimiento. Después formula las preguntas verdaderamente necesarias y presenta la arquitectura y el roadmap ajustados.

Una vez que el usuario valide las decisiones, inicia la implementación por fases. Mantén el producto ejecutable y verificable durante todo el proceso.

Sé ambicioso en el resultado, meticuloso en los detalles y conservador con los datos. Quiero una aplicación extraordinaria, pero construida con ingeniería real.
