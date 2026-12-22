# STORYMACHINE
## Technical Requirements Document (TRD)

**Versión:** 1.0  
**Estado:** Arquitectura propuesta, sujeta a validación durante el descubrimiento

---

## 1. Objetivo técnico

Definir una arquitectura modular, mantenible, testeable y preparada para crecimiento. El sistema debe separar presentación, dominio, persistencia, simulación y proveedores de IA. Los módulos no deben comunicarse mediante consultas improvisadas a la base de datos ni depender directamente de un proveedor externo.

## 2. Plataforma y stack propuesto

### 2.1 Stack de referencia

- **Shell de escritorio:** Tauri 2.
- **Frontend:** React + TypeScript.
- **Build:** Vite.
- **Estilos:** CSS moderno con tokens propios; evaluar CSS Modules u otra solución ligera.
- **Grafo visual:** React Flow o alternativa mantenida y adecuada.
- **Backend local:** Rust mediante comandos Tauri.
- **Base de datos:** SQLite.
- **Búsqueda textual:** SQLite FTS5.
- **Visualización de datos:** D3.js cuando aporte valor.
- **Validación de datos:** esquemas tipados compartidos o contratos explícitos entre frontend y backend.
- **Pruebas frontend:** Vitest y Testing Library.
- **Pruebas E2E:** Playwright o alternativa compatible con Tauri.
- **Distribución:** instalador Windows; evaluar firma y actualización segura.

Este stack es una propuesta de partida, no una orden ciega. Claude Code debe revisar versiones actuales, compatibilidad, mantenimiento, licencias y limitaciones antes de fijar dependencias. Debe explicar cualquier sustitución importante.

### 2.2 Principios de arquitectura

- Modular monolith inicialmente; evitar microservicios prematuros.
- Dominio independiente de UI y proveedor IA.
- Backend como autoridad de integridad y reglas críticas.
- Acceso a datos mediante repositorios/servicios, no SQL disperso.
- Eventos de dominio para registrar cambios significativos.
- Operaciones transaccionales para cambios relacionados.
- Interfaces de proveedor para IA, importadores, exportadores y motores de reglas.
- Migraciones versionadas.
- Contratos y tipos explícitos.
- Dependencias acotadas y justificadas.

## 3. Arquitectura lógica

```text
STORYMACHINE Desktop
|
+-- Presentation Layer (React)
|   +-- App Shell / Navigation
|   +-- Story Mode
|   +-- Tabletop Mode
|   +-- Simulation Mode
|   +-- Shared Components / Design System
|
+-- Application Layer
|   +-- Use Cases
|   +-- Commands / Queries
|   +-- Validation
|   +-- Permissions / Canon Approval
|
+-- Domain Layer
|   +-- Projects & Worlds
|   +-- Characters & Motivations
|   +-- Memory & Knowledge
|   +-- Relationships
|   +-- Events & Timeline
|   +-- Story Graph
|   +-- Campaign & Rules
|   +-- Simulation
|   +-- Continuity
|
+-- Infrastructure Layer
    +-- SQLite Repositories
    +-- FTS Search
    +-- File Storage
    +-- Backup / Import / Export
    +-- AI Provider Adapters
    +-- Logging / Diagnostics
```

## 4. Módulos de dominio

### 4.1 Project & World Core
Gestiona proyectos, mundos, canon, configuración, documentos, reglas y metadatos.

### 4.2 Character System
Gestiona personajes, rasgos, motivaciones, objetivos, habilidades, estados, arcos y perfiles de voz.

### 4.3 Memory & Knowledge System
Distingue:
- Evento objetivo.
- Recuerdo individual.
- Interpretación o creencia.
- Conocimiento disponible.
- Secreto.
- Rumor.
- Información del narrador.
- Información conocida por jugadores.

El sistema debe tener consultas explícitas de conocimiento: `can_character_know(character_id, fact_id, at_time)` o equivalente. No basta con filtrar el prompt de IA.

### 4.4 Relationship System
Grafo de relaciones dirigidas, con dimensiones configurables, evidencia y evolución temporal.

### 4.5 Event & Chronicle System
Registra acontecimientos inmutables o versionados. Un evento confirmado contiene fecha narrativa, fecha de registro, participantes, ubicación, causas, consecuencias, fuentes y estado de canon.

### 4.6 Timeline Engine
Ordena eventos, gestiona calendarios y valida incompatibilidades temporales. Debe soportar calendarios ficticios mediante configuración.

### 4.7 Story Engine
Representa nodos, conexiones, condiciones, variables, escenas, elecciones y consecuencias. Debe validar referencias, nodos huérfanos, ciclos no permitidos y rutas sin salida.

### 4.8 Campaign & Rules Engine
Gestiona campañas, sesiones, jugadores, fichas, encuentros, reglas, tiradas, iniciativa, estados, inventarios y mapas.

El motor de dados debe ser determinista respecto a semilla, fórmula y modificadores registrados. Debe conservar un historial reproducible.

### 4.9 Simulation Engine
Ejecuta ciclos de simulación con:
- Estado inicial.
- Horizonte temporal.
- Reglas y restricciones.
- Entidades participantes.
- Semilla aleatoria.
- Eventos generados.
- Resumen y métricas.
- Registro de decisiones y razones.
- Posibilidad de pausa, cancelación y repetición.

Las simulaciones largas deben ejecutarse por lotes y persistir checkpoints.

### 4.10 Continuity Engine
Ejecuta validadores deterministas y verificaciones asistidas por IA separadas. Los resultados deben incluir regla, evidencia, severidad, entidades afectadas y sugerencias.

### 4.11 AI Orchestration
Capa desacoplada de proveedores. Debe soportar:
- Adaptadores de proveedor.
- Modelos por tarea.
- Plantillas y versiones de prompts.
- Context builder.
- Retrieval.
- Presupuestos y límites.
- Cancelación y timeout.
- Reintentos controlados.
- Registro de uso cuando esté disponible.
- Política de privacidad por proyecto.
- Modo sin IA.

No almacenar claves API en texto plano. Usar almacén seguro del sistema operativo cuando sea viable.

## 5. Estructura de carpetas sugerida

La estructura final debe ser revisada por Claude Code, pero debe conservar separación funcional:

```text
storymachine/
  apps/
    desktop/
      src/
        app/
        navigation/
        modes/
          story/
          tabletop/
          simulation/
        components/
        design-system/
        hooks/
        styles/
  src-tauri/
    src/
      commands/
      application/
      domain/
        projects/
        worlds/
        characters/
        memory/
        relationships/
        events/
        timeline/
        stories/
        campaigns/
        rules/
        simulation/
        continuity/
        ai/
      infrastructure/
        database/
        repositories/
        files/
        backup/
        providers/
      main.rs
    migrations/
  shared/
    contracts/
    schemas/
  tests/
    unit/
    integration/
    e2e/
  docs/
  scripts/
```

No es obligatorio copiar literalmente esta estructura si una alternativa mejora la claridad, pero no se deben mezclar todas las responsabilidades en pocos archivos gigantes.

## 6. Modelo de persistencia

SQLite será la fuente de verdad local. Requisitos:
- Foreign keys activadas.
- Transacciones para operaciones compuestas.
- Índices para relaciones y consultas frecuentes.
- FTS5 para documentos, nombres y texto.
- Migraciones versionadas y probadas.
- Timestamps normalizados y fechas narrativas separadas de fechas reales.
- IDs estables, preferiblemente UUID.
- Soft delete cuando la recuperación tenga sentido.
- Registro de auditoría para cambios canónicos.
- Copias de seguridad consistentes.

Los archivos binarios o adjuntos deben almacenarse en una estructura administrada por proyecto, con referencias en SQLite. No guardar blobs grandes dentro de tablas sin justificación.

## 7. Seguridad y privacidad

- Las claves de API deben guardarse en el almacén seguro disponible.
- No registrar prompts con secretos ni credenciales.
- El usuario debe conocer qué datos se enviarán a un proveedor externo.
- Debe existir un control para desactivar el envío de contenido sensible.
- Las importaciones deben validar tipo, tamaño y contenido.
- Los archivos exportados no deben incluir claves ni secretos.
- Las operaciones destructivas requieren confirmación.
- Las copias de seguridad deben poder cifrarse opcionalmente.
- Evitar ejecución arbitraria de código proveniente de archivos importados.

## 8. Rendimiento

Objetivos iniciales orientativos, que deben medirse:
- Navegación entre vistas comunes sin bloqueos perceptibles.
- Búsqueda local rápida en proyectos de tamaño medio.
- Paginación o virtualización para listas grandes.
- Carga diferida de paneles pesados.
- Simulaciones y operaciones IA fuera del hilo de UI.
- Cancelación y progreso para procesos largos.
- Evitar renderizados globales al actualizar una entidad pequeña.
- Índices y consultas verificadas con datos de prueba realistas.

No optimizar prematuramente sin mediciones, pero tampoco diseñar estructuras que hagan inevitable una reescritura.

## 9. Pruebas

### Unitarias
- Reglas de dominio.
- Motivaciones y selección de acciones.
- Cálculos de dados.
- Condiciones narrativas.
- Reglas temporales.
- Acceso al conocimiento.
- Resolución de relaciones.
- Validadores de continuidad.

### Integración
- Repositorios y transacciones.
- Migraciones.
- Importación/exportación.
- Copias de seguridad/restauración.
- Flujos de eventos y consecuencias.
- Adaptadores de IA simulados.

### E2E
- Crear proyecto y reabrirlo.
- Crear personaje y registrar memoria.
- Crear escena y ramificación.
- Preparar sesión y ejecutar tiradas.
- Simular una rama alternativa.
- Exportar e importar un proyecto.

Las pruebas no deben depender de llamadas reales a IA ni de claves externas. Usar proveedores falsos y fixtures.

## 10. Registro, diagnóstico y recuperación

- Logs estructurados con niveles.
- IDs de correlación para operaciones largas.
- Mensajes de error legibles.
- Vista de diagnóstico exportable.
- Registro de migraciones.
- Recuperación de última copia válida.
- Detección de cierre inesperado.
- No exponer trazas técnicas al usuario común, pero permitir copiarlas para soporte.

## 11. Decisiones pendientes que deben validarse

Claude Code debe presentar estas decisiones al usuario antes de comprometer arquitectura irreversible:
1. Solo Windows inicialmente o soporte multiplataforma desde el primer release.
2. Tauri 2 frente a Electron u otra alternativa.
3. Base de datos local exclusiva o preparación temprana para servidor/sincronización.
4. Uso de modelos por API, servicios de suscripción disponibles, modelos locales o combinación.
5. Alcance del soporte de reglas de rol en primera versión.
6. Mapas tácticos: editor propio, integración o versión inicial simplificada.
7. Nivel de cifrado y bloqueo de proyectos.
8. Idiomas de interfaz iniciales.
9. Estrategia de distribución, firma y actualización.

No bloquear el avance por decisiones que puedan aplazarse con una abstracción razonable. Documentar supuestos y riesgos.
