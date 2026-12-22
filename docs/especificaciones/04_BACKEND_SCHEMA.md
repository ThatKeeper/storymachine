# STORYMACHINE
## BACKEND SCHEMA

**Versión:** 1.0  
**Propósito:** definir el modelo conceptual de datos y sus invariantes.  
**Nota:** este documento describe entidades y relaciones; Claude Code debe convertirlo en migraciones SQLite concretas, revisadas y testeadas.

---

## 1. Convenciones

- Usar UUID o identificadores estables equivalentes.
- Separar `created_at`, `updated_at`, fecha narrativa y fecha de registro.
- Usar claves foráneas y restricciones.
- Activar `PRAGMA foreign_keys = ON`.
- Utilizar transacciones para cambios compuestos.
- Evitar campos JSON para relaciones que requieran consultas, índices o integridad.
- JSON puede utilizarse para configuraciones extensibles y payloads versionados.
- Los estados deben usar valores enumerados validados.
- No borrar físicamente eventos canónicos sin un flujo explícito de corrección/auditoría.

## 2. Entidades principales

### 2.1 projects

Representa un proyecto narrativo independiente.

Campos conceptuales:
- id
- name
- slug
- description
- project_type
- default_mode
- settings_json
- canon_version
- created_at
- updated_at
- archived_at

### 2.2 worlds

Un proyecto puede tener uno o varios mundos o universos.

- id
- project_id
- name
- description
- world_rules_json
- calendar_id
- created_at
- updated_at

### 2.3 source_documents

Documentos importados o creados por el usuario.

- id
- project_id
- title
- relative_path
- format
- document_type: canon, reference, draft, inspiration, deprecated
- content
- content_hash
- version
- imported_from
- created_at
- updated_at

Relaciones mediante `document_entity_links`:
- document_id
- entity_type
- entity_id
- link_role

Los documentos fuente deben conservarse. La extracción de entidades no debe destruir ni reescribir el original.

### 2.4 entities

Tabla común opcional para referencias universales:
- id
- project_id
- world_id
- entity_type
- name
- description
- status
- canonical_status
- created_at
- updated_at

Si se utiliza una tabla común, las tablas específicas deben conservar restricciones y estructura tipada. No convertir toda la base de datos en una bolsa de JSON.

### 2.5 characters

- id
- project_id
- world_id
- entity_id
- primary_name
- aliases_json
- age_value
- age_unit
- species
- occupation
- biography
- appearance_json
- current_state_json
- voice_profile_json
- status
- created_at
- updated_at

### 2.6 character_traits

- id
- character_id
- trait_name
- trait_value
- intensity
- category
- evidence_event_id
- valid_from
- valid_until
- notes

Permite evolución temporal y evita sobrescribir sin rastro la personalidad anterior.

### 2.7 motivations

- id
- character_id
- title
- description
- motivation_type
- priority
- intensity
- status
- target_entity_id
- activation_conditions_json
- obstacles_json
- created_at
- updated_at
- resolved_at

### 2.8 goals

- id
- character_id
- title
- description
- scope
- priority
- status
- progress
- due_story_time
- parent_goal_id
- created_at
- updated_at

### 2.9 memories

Recuerdo subjetivo de un personaje.

- id
- character_id
- source_event_id
- memory_type
- summary
- interpretation
- emotional_weight
- confidence
- reliability
- remembered_at
- last_recalled_at
- visibility
- created_at
- updated_at

No confundir `memories` con el evento objetivo. Dos personajes pueden almacenar recuerdos distintos del mismo evento.

### 2.10 knowledge_facts

Hechos o proposiciones que pueden conocerse.

- id
- project_id
- world_id
- subject_entity_id
- predicate
- object_value
- source_event_id
- truth_status
- sensitivity
- created_at

### 2.11 character_knowledge

- id
- character_id
- fact_id
- knowledge_status: known, suspected, believed, false_belief, forgotten
- acquired_from_event_id
- acquired_at
- confidence
- notes

Toda recuperación de contexto de personaje debe respetar esta tabla y el instante temporal solicitado.

### 2.12 relationships

Relación dirigida entre dos entidades.

- id
- project_id
- source_entity_id
- target_entity_id
- relationship_type
- status
- created_at
- updated_at

### 2.13 relationship_dimensions

- id
- relationship_id
- dimension_key
- value
- valid_from
- valid_until
- evidence_event_id
- notes

Ejemplos de dimensiones: confianza, afecto, respeto, temor, rivalidad, resentimiento, admiración. No asumir simetría.

### 2.14 relationship_history

- id
- relationship_id
- event_id
- change_summary
- before_json
- after_json
- created_at

### 2.15 locations

- id
- project_id
- world_id
- entity_id
- name
- description
- location_type
- parent_location_id
- coordinates_json
- properties_json
- status

### 2.16 factions

- id
- project_id
- world_id
- entity_id
- name
- description
- ideology
- leadership_entity_id
- resources_json
- goals_json
- status

Relaciones adicionales:
- `faction_memberships`
- `faction_relations`
- `faction_territories`

### 2.17 objects

- id
- project_id
- world_id
- entity_id
- name
- description
- object_type
- properties_json
- current_owner_entity_id
- current_location_id
- status

Historial de posesión:
- `object_ownership_history`

### 2.18 events

Registro de acontecimientos.

- id
- project_id
- world_id
- title
- description
- event_type
- narrative_time_start
- narrative_time_end
- recorded_at
- location_id
- cause_event_id
- canon_status: proposed, confirmed, rejected, alternate
- timeline_branch_id
- source_type
- source_reference
- confidence
- payload_json
- created_at
- updated_at

### 2.19 event_participants

- event_id
- entity_id
- role
- outcome
- notes

### 2.20 event_consequences

- id
- event_id
- target_entity_id
- consequence_type
- before_json
- after_json
- applied_at
- reversal_event_id

Las consecuencias aplicadas deben poder auditarse y, cuando sea viable, revertirse.

### 2.21 calendars

- id
- world_id
- name
- calendar_definition_json
- current_story_date_json

### 2.22 timeline_branches

- id
- project_id
- world_id
- parent_branch_id
- name
- divergence_event_id
- branch_status
- created_at
- promoted_at

Las ramas alternativas deben aislar sus eventos y estados.

---

## 3. Story Engine

### 3.1 stories

- id
- project_id
- world_id
- title
- description
- story_type
- status
- created_at
- updated_at

### 3.2 story_chapters

- id
- story_id
- title
- sort_order
- summary
- status

### 3.3 story_scenes

- id
- chapter_id
- title
- content
- scene_type
- sort_order
- version
- status
- created_at
- updated_at

### 3.4 story_nodes

- id
- scene_id
- node_type
- title
- content_json
- position_x
- position_y
- node_order
- created_at
- updated_at

Tipos iniciales:
- dialogue
- choice
- condition
- event
- consequence
- quest
- cinematic
- random
- ai_assist
- entry
- exit
- variable

### 3.5 story_edges

- id
- scene_id
- source_node_id
- target_node_id
- condition_json
- label
- sort_order

### 3.6 story_variables

- id
- story_id
- variable_key
- data_type
- default_value_json
- description

### 3.7 story_playtest_runs

- id
- story_id
- branch_id
- start_node_id
- state_json
- result_json
- created_at

---

## 4. Tabletop y reglas

### 4.1 campaigns

- id
- project_id
- world_id
- title
- description
- ruleset_id
- status
- created_at
- updated_at

### 4.2 players

- id
- campaign_id
- display_name
- notes
- permissions_json

### 4.3 campaign_characters

- id
- campaign_id
- player_id
- character_id
- character_role
- status

### 4.4 sessions

- id
- campaign_id
- session_number
- title
- planned_story_time
- actual_start
- actual_end
- preparation_notes
- private_dm_notes
- recap
- status

### 4.5 session_events

- session_id
- event_id
- sequence_number

### 4.6 character_sheets

- id
- character_id
- ruleset_id
- sheet_data_json
- version
- updated_at

### 4.7 rulesets

- id
- project_id
- name
- version
- description
- rules_definition_json
- license_notes

### 4.8 dice_rolls

- id
- session_id
- actor_entity_id
- expression
- random_seed
- modifiers_json
- result_json
- purpose
- created_at

### 4.9 encounters

- id
- campaign_id
- title
- encounter_type
- difficulty
- setup_json
- outcome_json
- status

### 4.10 encounter_participants

- encounter_id
- entity_id
- initiative
- turn_order
- conditions_json
- resources_json
- is_active

### 4.11 inventory_items

- id
- owner_entity_id
- object_id
- quantity
- equipped
- properties_json

### 4.12 maps

- id
- campaign_id
- location_id
- title
- asset_path
- grid_config_json
- dimensions_json
- created_at
- updated_at

### 4.13 map_tokens

- id
- map_id
- entity_id
- x
- y
- layer_id
- visibility
- token_config_json

### 4.14 map_layers

- id
- map_id
- name
- layer_type
- visible_to_dm
- visible_to_players
- sort_order

---

## 5. Simulación

### 5.1 simulation_runs

- id
- project_id
- world_id
- branch_id
- title
- scenario
- start_story_time
- end_story_time
- random_seed
- autonomy_level
- configuration_json
- status
- started_at
- completed_at

### 5.2 simulation_checkpoints

- id
- simulation_run_id
- checkpoint_number
- story_time
- world_state_json
- created_at

### 5.3 simulation_decisions

- id
- simulation_run_id
- actor_entity_id
- situation_json
- candidate_actions_json
- selected_action_json
- rationale
- confidence
- created_at

### 5.4 simulation_reports

- id
- simulation_run_id
- summary
- metrics_json
- anomalies_json
- created_at

La simulación debe poder repetirse con los mismos datos y semilla cuando el motor sea determinista. Las decisiones asistidas por IA deben registrar modelo, versión de prompt y contexto relevante cuando sea permitido.

---

## 6. Secretos, rumores y diarios

### 6.1 secrets

- id
- project_id
- world_id
- title
- description
- truth_fact_id
- origin_event_id
- status
- sensitivity

### 6.2 secret_knowledge

- secret_id
- entity_id
- knowledge_status
- acquired_event_id
- confidence
- notes

### 6.3 rumors

- id
- project_id
- world_id
- content
- origin_entity_id
- origin_event_id
- distortion_level
- status
- created_at

### 6.4 rumor_spread

- id
- rumor_id
- entity_id
- received_from_entity_id
- received_at
- believed
- modified_content

### 6.5 character_journals

- id
- character_id
- timeline_branch_id
- entry_date
- title
- content
- source_memory_ids_json
- generated_by
- canon_status
- created_at

Un diario generado por IA debe poder identificarse como borrador hasta su aprobación.

---

## 7. Documentos, IA y auditoría

### 7.1 ai_providers

- id
- provider_key
- display_name
- configuration_json
- credential_reference
- enabled
- created_at
- updated_at

No guardar el secreto directamente en `configuration_json`.

### 7.2 ai_models

- id
- provider_id
- model_key
- display_name
- capabilities_json
- cost_metadata_json
- enabled

### 7.3 ai_task_policies

- id
- project_id
- task_key
- provider_id
- model_id
- execution_mode
- max_input_tokens
- max_output_tokens
- budget_limit
- approval_required
- enabled

### 7.4 ai_runs

- id
- project_id
- task_key
- provider_id
- model_id
- prompt_version
- input_reference
- output_reference
- usage_json
- estimated_cost
- status
- created_at
- completed_at

### 7.5 audit_log

- id
- project_id
- actor_type
- actor_id
- action
- target_type
- target_id
- before_json
- after_json
- reason
- created_at

### 7.6 canon_proposals

- id
- project_id
- source_type
- source_id
- proposal_type
- proposed_changes_json
- rationale
- status
- reviewed_at
- applied_event_id
- created_at

---

## 8. Índices y restricciones recomendadas

- Índices por `project_id`, `world_id`, `character_id`, `event_id` y `timeline_branch_id`.
- Índices compuestos para cronología y orden de sesión.
- Índices de búsqueda por nombres y alias.
- FTS5 para documentos, escenas, biografías, eventos y notas.
- Restricciones únicas donde corresponda, por ejemplo slug por proyecto.
- Validar que las relaciones no conecten proyectos distintos salvo que exista una función explícita de enlace externo.
- Evitar ciclos parentales inválidos en jerarquías de localizaciones y objetivos.
- Evitar duplicar un evento dentro de la misma rama por reintentos.
- Mantener integridad entre mapa, tokens y campaña.

## 9. Reglas críticas de integridad

1. Un evento confirmado no se modifica silenciosamente: se corrige mediante una operación auditada.
2. Un recuerdo pertenece a un personaje y no equivale a la verdad objetiva.
3. El conocimiento de un personaje debe derivarse de fuentes explícitas.
4. Una rama alternativa no puede alterar el estado principal hasta ser promovida.
5. Tiradas, inventarios y recursos se actualizan transaccionalmente.
6. Un resumen de IA no se convierte automáticamente en canon.
7. La eliminación de una entidad debe resolver referencias y conservar historial según política.
8. Toda operación de aplicación de consecuencias debe ser idempotente o protegida contra doble aplicación.
9. Las fechas narrativas deben interpretarse según el calendario del mundo.
10. El backend debe validar reglas críticas aunque el frontend ya las haya validado.

## 10. Migraciones

- Una migración por cambio coherente.
- No editar migraciones ya aplicadas en producción.
- Probar instalación desde base vacía y actualización desde versiones anteriores.
- Probar backup antes de migración y restauración.
- Incluir fixtures realistas para personajes, relaciones, secretos, sesiones y líneas temporales.
