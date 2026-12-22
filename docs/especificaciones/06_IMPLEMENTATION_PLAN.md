# STORYMACHINE
## IMPLEMENTATION PLAN

**Versión:** 1.0  
**Objetivo:** convertir la visión completa en un plan de construcción incremental, verificable y sin sacrificar calidad.

---

## 1. Estrategia general

Construir STORYMACHINE como un producto completo por capas y fases verticales. Cada fase debe entregar una porción funcional que conecte UI, dominio, persistencia y pruebas. No crear primero una enorme maqueta visual y dejar la lógica para después.

Claude Code debe:
- Inspeccionar el entorno y las skills disponibles.
- Revisar los archivos `.md` de lore que el usuario adjunte.
- Hacer preguntas sobre decisiones importantes que no estén definidas.
- Presentar arquitectura y plan antes de cambios grandes.
- Implementar por fases.
- Ejecutar pruebas después de cada cambio relevante.
- Mantener documentación actualizada.
- No reemplazar ni eliminar código/datos del usuario sin autorización.

## 2. Fase 0: descubrimiento y auditoría

Entregables:
- Resumen de archivos de referencia recibidos.
- Inventario de skills disponibles.
- Matriz de requisitos y prioridades.
- Registro de decisiones pendientes.
- Riesgos técnicos y funcionales.
- Propuesta de arquitectura validada.
- Roadmap ajustado.

Preguntas que debe formular al usuario, agrupadas en una sola ronda cuando sea posible:
- Plataforma y distribución inicial.
- Preferencia de stack si difiere de la propuesta.
- Proveedores IA y modalidad de uso.
- Alcance inicial de reglas de rol.
- Necesidad de mapas tácticos en primera versión.
- Idiomas.
- Preferencias de privacidad y cifrado.
- Qué documentos adjuntos son canon estricto, referencia o borrador.

No preguntar cosas ya resueltas en los documentos. Si una decisión puede aplazarse sin riesgo, registrar un supuesto reversible en vez de bloquear el proyecto.

## 3. Fase 1: fundación

Objetivos:
- Crear proyecto de aplicación y toolchain.
- Shell de escritorio.
- Navegación global.
- Sistema de diseño inicial.
- Base de datos y migraciones.
- Sistema de proyectos.
- Guardado automático.
- Logs y diagnóstico.
- Backup y restore básicos.
- Importación de Markdown.
- Tests base.

Criterios de aceptación:
- La aplicación se instala/ejecuta en el entorno objetivo.
- Puede crear, abrir, renombrar y eliminar un proyecto con confirmación.
- Los datos sobreviven al cierre.
- Puede importar Markdown sin alterar el original.
- Backup y restore funcionan.
- La interfaz ya tiene identidad visual consistente.

## 4. Fase 2: World Core

Implementar:
- Mundos.
- Documentos y lore.
- Entidades.
- Personajes básicos.
- Localizaciones.
- Facciones.
- Objetos.
- Relaciones entre entidades.
- Búsqueda.
- Chronicle y eventos básicos.

Criterios:
- Crear y relacionar entidades.
- Navegar desde una entidad a sus referencias.
- Registrar eventos.
- Consultar cronología.
- Buscar documentos y entidades.
- Persistencia validada.

## 5. Fase 3: Character Intelligence

Implementar:
- Character Hub completo.
- Rasgos y valores.
- Motivaciones y objetivos.
- Recuerdos.
- Conocimiento y creencias.
- Relaciones dirigidas.
- Voz y manierismos.
- Diario.
- Historial y auditoría.
- Simulación de acciones candidatas con motor inicial determinista/configurable.

Criterios:
- Dos personajes pueden recordar e interpretar de manera distinta el mismo evento.
- Un personaje no recibe información que no conoce.
- Los cambios tienen origen y fecha.
- El sistema puede explicar por qué propone una acción.
- Las propuestas no modifican canon sin aprobación.

## 6. Fase 4: Story Studio

Implementar:
- Historias, capítulos y escenas.
- Editor de prosa.
- Editor visual de nodos.
- Condiciones y variables.
- Validación de grafo.
- Preview.
- Playtest.
- Versiones.

Criterios:
- Crear historia lineal y ramificada.
- Ejecutar una ruta de prueba.
- Detectar nodos rotos y rutas inaccesibles.
- Guardar y reabrir escenas sin pérdida.

## 7. Fase 5: Tabletop Core

Implementar:
- Campaign Vault.
- Jugadores y personajes.
- Session Manager.
- DM Screen.
- Hojas configurables.
- Dice & Rules Engine genérico.
- Initiative Tracker.
- NPC y quests.
- Registro de sesión y recap revisable.

Criterios:
- Preparar y dirigir una sesión completa de prueba.
- Tiradas reproducibles y registradas.
- Los cambios de sesión generan propuestas de evento.
- Las notas privadas no aparecen en vistas no autorizadas.

## 8. Fase 6: Tactical Tools

Implementar:
- Encounter Architect.
- Battle Maps.
- Grid y tokens.
- Capas.
- Niebla de guerra.
- Loot e inventario.
- Condiciones y efectos.
- Tablas y encuentros aleatorios.

Criterios:
- Crear mapa, colocar tokens y guardar estado.
- Cambios de posición se conservan.
- Capas privadas se mantienen ocultas.
- Inventarios no permiten duplicación accidental de objetos.

Si mapas completos comprometen demasiado el calendario, entregar primero una versión funcional simplificada, pero diseñar la arquitectura para ampliarla.

## 9. Fase 7: Simulation Engine

Implementar:
- Simulation Lab.
- Comportamiento.
- Simulación de NPC fuera de cámara.
- Facciones.
- Secretos y rumores.
- Calendario y avance temporal.
- Eventos de mundo.
- Checkpoints.
- Ramas alternativas.
- Informes y comparación.

Criterios:
- Ejecutar una simulación con semilla y estado inicial registrados.
- Pausar y reanudar desde checkpoint.
- Comparar resultados.
- Aislar ramas.
- Promover una rama solo con confirmación.

## 10. Fase 8: AI Studio y AI Game Master

Implementar:
- Proveedores.
- Modelos.
- Gestión segura de credenciales.
- Configuración por tarea.
- Modos manual/semi-auto/auto.
- Context builder.
- Recuperación de lore.
- Narrador y roleplay.
- Resúmenes y extracción de eventos.
- Límites de uso.
- Historial de ejecuciones.

Criterios:
- Cambiar proveedor/modelo por tarea.
- Usar la app sin IA.
- Ver qué contexto se enviará.
- No convertir salidas en canon sin aprobación.
- No filtrar secretos ni conocimiento privado.
- Probar con adaptadores simulados sin llamadas reales.

## 11. Fase 9: continuidad avanzada y pulido

Implementar:
- Continuity Engine ampliado.
- Comparación de versiones y líneas temporales.
- Importación/exportación completa.
- Gestión de assets.
- Accesibilidad.
- Rendimiento.
- Actualizaciones y distribución.
- Diagnóstico y recuperación.
- Documentación de usuario.

Criterios:
- Pruebas E2E de los flujos principales.
- Restauración desde backup.
- Proyecto de prueba grande sin fallos críticos.
- Auditoría visual completa.
- Ninguna acción principal sin implementación.
- Errores y límites conocidos documentados.

## 12. Ciclo obligatorio por módulo

Para cada módulo:

1. Leer requisitos y documentos relevantes.
2. Revisar dependencias y skills.
3. Definir modelo de dominio y contratos.
4. Diseñar flujo y estados UI.
5. Implementar persistencia y migración.
6. Implementar lógica de dominio.
7. Implementar interfaz.
8. Añadir pruebas unitarias e integración.
9. Añadir pruebas E2E cuando corresponda.
10. Auditar diseño, accesibilidad y rendimiento.
11. Actualizar documentación.
12. Presentar resumen y limitaciones.

No avanzar si la fase anterior tiene defectos críticos de integridad.

## 13. Gestión del alcance

- Priorizar vertical slices.
- Mantener un backlog visible.
- Separar P0, P1 y P2.
- Evitar funcionalidades de escaparate que no estén conectadas.
- No añadir complejidad sin caso de uso.
- Los extras deben ser compatibles con el modelo de datos y no romper continuidad.
- Si una función avanzada se pospone, dejar su contrato y punto de extensión documentados, no una pantalla falsa.

## 14. Calidad y Definition of Done

Un módulo se considera terminado solo cuando:
- Cumple criterios de aceptación.
- Tiene persistencia real.
- Maneja errores.
- Tiene estados UI completos.
- Tiene pruebas relevantes.
- No rompe módulos existentes.
- Respeta permisos y canon.
- Tiene documentación mínima.
- Se ha probado en la aplicación ejecutable.
- No contiene controles decorativos sin acción.
- No depende de datos de demostración para parecer funcional.

## 15. Protección del trabajo existente

Antes de modificar archivos:
- Inspeccionar estructura y estado del repositorio.
- Identificar código y datos existentes.
- Crear rama o checkpoint cuando sea posible.
- No sobrescribir archivos del usuario sin revisar.
- No borrar datos de proyectos.
- No ejecutar migraciones destructivas sin backup.
- No realizar refactors amplios por conveniencia.
- Preferir cambios acotados y verificables.

## 16. Entregables finales

- Aplicación de escritorio ejecutable e instalable.
- Código fuente organizado.
- Migraciones y esquema.
- Pruebas automatizadas.
- Documentación técnica.
- Manual breve de uso.
- `DESIGN_SYSTEM.md`.
- `CHANGELOG.md`.
- `KNOWN_ISSUES.md`.
- Ejemplo de proyecto de demostración claramente separado de datos reales.
- Guía de backup/restauración.
- Guía de configuración de IA.
- Instrucciones de compilación y distribución.
