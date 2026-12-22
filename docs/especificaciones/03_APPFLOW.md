# STORYMACHINE
## APPFLOW

**Versión:** 1.0  
**Objetivo:** definir navegación, jerarquía y recorridos principales.

---

## 1. Estructura general de navegación

La aplicación debe tener un shell persistente con:
- Barra lateral principal expandible/contraíble.
- Selector de proyecto.
- Selector de modo: Story, Tabletop y Simulation.
- Área central de trabajo.
- Panel contextual opcional.
- Barra inferior o zona de estado para tareas, guardado, simulaciones y actividad.
- Acceso global a búsqueda, comandos, ajustes y ayuda.

La navegación debe evitar que el usuario se pierda dentro de módulos profundos. Mantener breadcrumbs cuando la jerarquía sea compleja y preservar el contexto al cambiar entre vistas.

### Navegación global propuesta

```text
STORYMACHINE
├── Home / Project Hub
├── Projects
│   ├── Recent
│   ├── Create Project
│   ├── Import Project
│   └── Project Settings
├── Story Mode
│   ├── World Overview
│   ├── World Builder
│   ├── Character Hub
│   ├── Relationships
│   ├── Chronicle / Timeline
│   ├── Secrets & Rumors
│   ├── Story Studio
│   ├── Documents & Lore
│   └── Continuity Review
├── Tabletop Mode
│   ├── Campaign Vault
│   ├── Session Manager
│   ├── DM Screen
│   ├── Characters & Players
│   ├── NPC Director
│   ├── Quests
│   ├── Encounters
│   ├── Battle Maps
│   ├── Rules & Dice
│   ├── Inventory & Loot
│   └── Session Recaps
├── Simulation Mode
│   ├── Simulation Lab
│   ├── Character Behavior
│   ├── Relationship Chemistry
│   ├── Faction Simulator
│   ├── World Events
│   ├── Economy & Civilization
│   ├── Calendar & Time
│   ├── Alternate Timelines
│   └── Simulation Reports
├── AI Studio
│   ├── Providers & Models
│   ├── Task Configuration
│   ├── Prompt Library
│   ├── Usage & Limits
│   └── AI Activity
├── Global Search
├── Settings
│   ├── Appearance
│   ├── Application
│   ├── Storage & Backups
│   ├── Privacy
│   ├── Keyboard Shortcuts
│   └── About / Diagnostics
└── Task Center
```

Los elementos pueden agruparse y cambiar de posición según el diseño final, pero no deben desaparecer capacidades esenciales.

## 2. Primer inicio

```text
Launch
  -> Welcome / Product Introduction
  -> Choose language
  -> Choose appearance (system/dark/light)
  -> Privacy and AI explanation
  -> AI setup (optional, skippable)
  -> Create first project OR open/import project
  -> Project Hub
```

No obligar al usuario a configurar una API para usar la aplicación. La configuración IA debe poder completarse más tarde.

## 3. Project Hub

Debe mostrar:
- Proyectos recientes.
- Proyectos fijados.
- Fecha de última actividad.
- Tipo o modos utilizados.
- Estado de copia de seguridad.
- Acciones rápidas: crear, importar, duplicar, abrir.
- Recuperación de proyectos recientes o dañados, cuando sea posible.

### Crear proyecto

```text
Create Project
  -> Name
  -> Project type/template (blank, novel, tabletop, simulation, hybrid)
  -> Initial world settings
  -> Optional lore import
  -> Review imported documents
  -> Create
  -> Project Overview
```

Los templates son puntos de partida, no estructuras rígidas. Un proyecto debe poder utilizar los tres modos.

## 4. Project Overview

Vista de entrada al proyecto:
- Identidad y descripción del mundo.
- Actividad reciente.
- Personajes destacados.
- Campañas o historias.
- Cronología reciente.
- Alertas de continuidad.
- Documentos importantes.
- Accesos rápidos.
- Estado de datos y respaldo.

Debe ser útil, no un dashboard lleno de tarjetas sin función.

## 5. Story Mode flows

### 5.1 World Builder

```text
World Builder
  -> World Overview
  -> Select entity type
      -> Characters
      -> Locations
      -> Factions
      -> Objects
      -> Cultures
      -> Events
      -> Rules
  -> Entity List
  -> Entity Detail
  -> Edit / Link / Add to Timeline
  -> Save
```

La creación de entidades debe permitir vínculos desde el propio formulario. Por ejemplo, crear una localización y asociarla a una facción o evento sin abandonar el flujo.

### 5.2 Character Hub

```text
Character Hub
  -> Character Library
  -> Search / Filter
  -> Character Profile
      -> Overview
      -> Biography
      -> Personality & Values
      -> Motivations & Goals
      -> Memories & Knowledge
      -> Relationships
      -> Timeline
      -> Voice & Mannerisms
      -> Skills / Inventory / State
      -> Arc & Journal
  -> Edit / Simulate / Roleplay / Compare
```

En el perfil debe quedar clara la diferencia entre información estable, estado actual, recuerdos, creencias y propuestas pendientes.

### 5.3 Simular personaje

```text
Character Profile
  -> Simulate
  -> Select context / situation
  -> Select autonomy level
  -> Select time horizon
  -> Review relevant memories and knowledge
  -> Generate candidate actions
  -> Explain motivations and constraints
  -> Preview consequences
  -> Approve / Edit / Reject
  -> Apply approved events
```

El usuario puede permitir una ejecución automática en simulaciones controladas, pero el nivel de autonomía debe ser visible y reversible mediante snapshots o ramas.

### 5.4 Story Studio

```text
Story Studio
  -> Story Library
  -> Create / Open Story
  -> Chapter Navigator
  -> Scene Editor
      -> Write prose / dialogue
      -> Add nodes
      -> Add conditions / variables
      -> Connect branches
      -> Preview
      -> Validate graph
      -> Playtest route
      -> Save version
```

El editor debe ofrecer vista de grafo y lectura. No forzar el grafo para quien solo desea escribir prosa.

### 5.5 Continuity Review

```text
Continuity Review
  -> Select scope
  -> Run deterministic checks
  -> Optional AI-assisted review
  -> Issues grouped by severity
  -> Open evidence
  -> Choose resolution
  -> Apply explicit correction
  -> Record audit entry
```

## 6. Tabletop Mode flows

### 6.1 Campaign Vault

```text
Tabletop Mode
  -> Campaign Vault
  -> Create / Open Campaign
  -> Campaign Overview
      -> Setting
      -> Players & Characters
      -> NPC
      -> Locations
      -> Quests
      -> Factions
      -> Rules Profile
      -> Session History
```

### 6.2 Preparar sesión

```text
Campaign
  -> Session Manager
  -> Create Session
  -> Set date / location / objectives
  -> Add scenes / encounters / NPC / clues
  -> Add private DM notes
  -> Review continuity
  -> Save preparation
```

### 6.3 Dirigir sesión

```text
Prepared Session
  -> Start Session
  -> DM Screen
      -> Initiative
      -> Participants
      -> Character / NPC quick view
      -> Conditions and resources
      -> Dice roller
      -> Encounter controls
      -> Map
      -> Notes and timers
      -> Quest / clue tracker
  -> Record decisions and events
  -> Pause / Resume / End Session
  -> Session Recap
  -> Review extracted changes
  -> Confirm canon updates
```

La pantalla DM debe priorizar velocidad y lectura inmediata. Acciones frecuentes a uno o dos clics. Las notas privadas no deben filtrarse a vistas de jugadores.

### 6.4 Battle Map

```text
Encounter
  -> Open Map
  -> Select map / grid settings
  -> Place tokens
  -> Configure layers
  -> Toggle visibility / fog
  -> Move tokens
  -> Resolve movement and effects
  -> Save map state
```

## 7. Simulation Mode flows

### 7.1 Simulation Lab

```text
Simulation Lab
  -> Create Simulation
  -> Choose world snapshot
  -> Choose entities / factions
  -> Define scenario
  -> Set time horizon and rules
  -> Set autonomy and randomness
  -> Run
  -> Monitor progress
  -> Pause / Cancel
  -> Inspect events and decisions
  -> Compare with baseline
  -> Save as branch OR discard
```

### 7.2 Alternate Timeline

```text
Chronicle
  -> Select divergence point
  -> Create alternate branch
  -> Modify chosen condition
  -> Run / edit branch
  -> Compare timelines
  -> Keep branch / promote with confirmation / discard
```

## 8. AI Studio flows

```text
AI Studio
  -> Providers
  -> Add provider
  -> Secure credential
  -> Test connection
  -> Select models
  -> Task Configuration
      -> Writing
      -> Character roleplay
      -> Summarization
      -> Lore retrieval
      -> DM narration
      -> Simulation assistance
  -> Set manual / semi-auto / auto
  -> Set limits
  -> Preview data sent
  -> Save
```

Una función sin proveedor disponible debe explicar qué puede hacer localmente y qué requiere IA.

## 9. Global Search

La búsqueda debe poder localizar:
- Personajes.
- Lugares.
- Facciones.
- Eventos.
- Documentos.
- Escenas.
- Campañas.
- Misiones.
- Objetos.
- Recuerdos y secretos según permisos/contexto.

Resultados agrupados por tipo y con filtros. Respetar los límites de conocimiento en herramientas narrativas: una búsqueda del usuario puede ser global, pero una consulta de personaje debe filtrar estrictamente por lo que conoce.

## 10. Estados y transiciones globales

Cada módulo debe contemplar:
- Cargando.
- Vacío inicial.
- Sin resultados.
- Error recuperable.
- Error no recuperable.
- Guardando.
- Guardado.
- Cambios sin guardar.
- Deshabilitado.
- Seleccionado.
- Conflicto.
- Operación en segundo plano.
- Cancelación.
- Confirmación de acción destructiva.

No utilizar controles visuales que parezcan interactivos si no funcionan. Las acciones largas deben mostrar progreso y permitir cancelación cuando sea seguro.

## 11. Atajos y navegación rápida

Incluir:
- Paleta de comandos.
- Búsqueda global.
- Navegación atrás/adelante.
- Guardado manual cuando corresponda, además de autosave.
- Atajos configurables.
- Acceso rápido a crear entidad.
- Acceso rápido a notas de sesión y DM Screen.

Documentar los atajos y evitar conflictos con el sistema operativo.

## 12. Reglas de navegación

- Mantener el proyecto actual visible.
- Mostrar el modo activo.
- No perder formularios al cambiar de panel sin advertencia o persistencia temporal.
- No abrir múltiples ventanas innecesarias.
- Los paneles contextuales deben ser redimensionables cuando tenga sentido.
- El usuario debe poder volver al origen de una entidad relacionada.
- Los modales deben reservarse para tareas puntuales, no para toda la aplicación.
