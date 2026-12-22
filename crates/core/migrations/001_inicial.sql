-- Un archivo de base de datos = un mundo (decisión D-04).
-- Convención: las columnas *_json guardan JSON; las fechas narrativas son días absolutos.
CREATE TABLE meta(key TEXT PRIMARY KEY, value TEXT NOT NULL);

CREATE TABLE documents(
  id TEXT PRIMARY KEY, title TEXT NOT NULL, path TEXT NOT NULL UNIQUE,
  doc_type TEXT NOT NULL DEFAULT 'referencia',
  status TEXT NOT NULL DEFAULT 'borrador' CHECK(status IN('borrador','canon','referencia','obsoleto')),
  content TEXT NOT NULL, hash TEXT NOT NULL, private INTEGER NOT NULL DEFAULT 0,
  version INTEGER NOT NULL DEFAULT 1, created_at TEXT, updated_at TEXT);
CREATE TABLE sections(
  id TEXT PRIMARY KEY, document_id TEXT NOT NULL REFERENCES documents(id),
  ordinal INTEGER NOT NULL, heading TEXT NOT NULL, level INTEGER NOT NULL,
  line_start INTEGER NOT NULL, body TEXT NOT NULL);
CREATE INDEX ix_sections_doc ON sections(document_id, ordinal);

CREATE TABLE entities(
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK(kind IN('personaje','deidad','lugar','faccion','pueblo','objeto','concepto')),
  name TEXT NOT NULL, aliases_json TEXT NOT NULL DEFAULT '[]', summary TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'borrador' CHECK(status IN('borrador','canon','rumor','descartado')),
  private INTEGER NOT NULL DEFAULT 0,
  section_id TEXT REFERENCES sections(id), created_at TEXT, updated_at TEXT);
CREATE INDEX ix_entities_kind ON entities(kind, name);

CREATE TABLE profiles(
  id TEXT PRIMARY KEY, character_id TEXT NOT NULL UNIQUE REFERENCES entities(id),
  race TEXT NOT NULL DEFAULT '', age TEXT NOT NULL DEFAULT '', occupation TEXT NOT NULL DEFAULT '',
  personality TEXT NOT NULL DEFAULT '', biography TEXT NOT NULL DEFAULT '', voice TEXT NOT NULL DEFAULT '',
  wants TEXT NOT NULL DEFAULT '', fears TEXT NOT NULL DEFAULT '', limits TEXT NOT NULL DEFAULT '',
  created_at TEXT, updated_at TEXT);

CREATE TABLE branches(
  id TEXT PRIMARY KEY, name TEXT NOT NULL, parent_id TEXT REFERENCES branches(id),
  diverge_day INTEGER, notes TEXT NOT NULL DEFAULT '', created_at TEXT, updated_at TEXT);
INSERT INTO branches(id,name) VALUES('principal','Línea principal');

CREATE TABLE events(
  id TEXT PRIMARY KEY, title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '',
  day INTEGER, day_end INTEGER, date_label TEXT NOT NULL DEFAULT '', sort_key REAL NOT NULL DEFAULT 0,
  location_id TEXT REFERENCES entities(id),
  branch_id TEXT NOT NULL DEFAULT 'principal' REFERENCES branches(id),
  status TEXT NOT NULL DEFAULT 'borrador' CHECK(status IN('borrador','canon','rumor','descartado')),
  section_id TEXT REFERENCES sections(id), created_at TEXT, updated_at TEXT,
  CHECK(day_end IS NULL OR day IS NULL OR day_end >= day));
CREATE INDEX ix_events_branch ON events(branch_id, day);
CREATE TABLE event_participants(
  id TEXT PRIMARY KEY, event_id TEXT NOT NULL REFERENCES events(id),
  entity_id TEXT NOT NULL REFERENCES entities(id), role TEXT NOT NULL DEFAULT 'presente',
  UNIQUE(event_id, entity_id));

CREATE TABLE facts(
  id TEXT PRIMARY KEY, statement TEXT NOT NULL, subject_id TEXT REFERENCES entities(id),
  truth TEXT NOT NULL DEFAULT 'verdadero' CHECK(truth IN('verdadero','falso','disputado','desconocido')),
  secret INTEGER NOT NULL DEFAULT 0, event_id TEXT REFERENCES events(id),
  section_id TEXT REFERENCES sections(id),
  status TEXT NOT NULL DEFAULT 'borrador' CHECK(status IN('borrador','canon','rumor','descartado')),
  created_at TEXT, updated_at TEXT);
CREATE TABLE knowledge(
  id TEXT PRIMARY KEY, character_id TEXT NOT NULL REFERENCES entities(id),
  fact_id TEXT NOT NULL REFERENCES facts(id),
  state TEXT NOT NULL CHECK(state IN('sabe','sospecha','cree_falso','olvido')),
  how TEXT NOT NULL DEFAULT '', told_by_id TEXT REFERENCES entities(id),
  event_id TEXT REFERENCES events(id), day INTEGER,
  branch_id TEXT NOT NULL DEFAULT 'principal' REFERENCES branches(id),
  belief TEXT NOT NULL DEFAULT '', created_at TEXT, updated_at TEXT,
  CHECK(told_by_id IS NULL OR told_by_id <> character_id));
CREATE INDEX ix_knowledge ON knowledge(character_id, fact_id);
CREATE TABLE memories(
  id TEXT PRIMARY KEY, character_id TEXT NOT NULL REFERENCES entities(id),
  event_id TEXT REFERENCES events(id), summary TEXT NOT NULL, interpretation TEXT NOT NULL DEFAULT '',
  weight INTEGER NOT NULL DEFAULT 3 CHECK(weight BETWEEN 1 AND 5), day INTEGER,
  branch_id TEXT NOT NULL DEFAULT 'principal' REFERENCES branches(id), created_at TEXT, updated_at TEXT);
CREATE TABLE relationships(
  id TEXT PRIMARY KEY, source_id TEXT NOT NULL REFERENCES entities(id),
  target_id TEXT NOT NULL REFERENCES entities(id), kind TEXT NOT NULL DEFAULT '',
  trust INTEGER NOT NULL DEFAULT 0 CHECK(trust BETWEEN -5 AND 5),
  affection INTEGER NOT NULL DEFAULT 0 CHECK(affection BETWEEN -5 AND 5),
  respect INTEGER NOT NULL DEFAULT 0 CHECK(respect BETWEEN -5 AND 5),
  fear INTEGER NOT NULL DEFAULT 0 CHECK(fear BETWEEN -5 AND 5),
  notes TEXT NOT NULL DEFAULT '', day INTEGER,
  branch_id TEXT NOT NULL DEFAULT 'principal' REFERENCES branches(id), created_at TEXT, updated_at TEXT,
  CHECK(source_id <> target_id));

CREATE TABLE contradictions(
  id TEXT PRIMARY KEY, ordinal INTEGER NOT NULL DEFAULT 0, title TEXT NOT NULL, detail TEXT NOT NULL DEFAULT '',
  state TEXT NOT NULL DEFAULT 'pendiente' CHECK(state IN('pendiente','intencionada','resuelta')),
  resolution TEXT NOT NULL DEFAULT '', section_id TEXT REFERENCES sections(id), created_at TEXT, updated_at TEXT);

CREATE TABLE proposals(
  id TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK(kind IN('entidad','evento','hecho')),
  title TEXT NOT NULL, payload_json TEXT NOT NULL, rationale TEXT NOT NULL DEFAULT '',
  origin TEXT NOT NULL CHECK(origin IN('documento','ia')), section_id TEXT REFERENCES sections(id),
  state TEXT NOT NULL DEFAULT 'pendiente' CHECK(state IN('pendiente','aceptada','rechazada')),
  applied_id TEXT, ordinal INTEGER NOT NULL DEFAULT 0, created_at TEXT, updated_at TEXT);

CREATE TABLE rulesets(
  id TEXT PRIMARY KEY, name TEXT NOT NULL, definition_json TEXT NOT NULL, original_json TEXT NOT NULL,
  created_at TEXT, updated_at TEXT);
CREATE TABLE classes(
  id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE, stats_json TEXT NOT NULL, base INTEGER NOT NULL,
  description TEXT NOT NULL DEFAULT '', created_at TEXT, updated_at TEXT);
CREATE TABLE class_tiers(
  id TEXT PRIMARY KEY, class_id TEXT NOT NULL REFERENCES classes(id), tier INTEGER NOT NULL,
  name TEXT NOT NULL, kind TEXT NOT NULL, requirements_json TEXT NOT NULL DEFAULT '{}',
  body TEXT NOT NULL DEFAULT '', action TEXT NOT NULL DEFAULT '', cooldown INTEGER,
  bonuses_json TEXT NOT NULL DEFAULT '{}', original_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT, updated_at TEXT, UNIQUE(class_id, tier));

CREATE TABLE sheets(
  id TEXT PRIMARY KEY, character_id TEXT NOT NULL UNIQUE REFERENCES entities(id),
  level INTEGER NOT NULL DEFAULT 0 CHECK(level BETWEEN 0 AND 25), xp INTEGER NOT NULL DEFAULT 0,
  stats_json TEXT NOT NULL, bonuses_json TEXT NOT NULL DEFAULT '{}',
  money INTEGER NOT NULL DEFAULT 0 CHECK(money >= 0), inventory TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '', created_at TEXT, updated_at TEXT);
CREATE TABLE sheet_tiers(
  id TEXT PRIMARY KEY, sheet_id TEXT NOT NULL REFERENCES sheets(id),
  tier_id TEXT NOT NULL REFERENCES class_tiers(id), level INTEGER NOT NULL DEFAULT 0,
  created_at TEXT, updated_at TEXT, UNIQUE(sheet_id, tier_id));

CREATE TABLE rolls(
  id TEXT PRIMARY KEY, label TEXT NOT NULL DEFAULT '', expression TEXT NOT NULL, seed TEXT NOT NULL,
  result_json TEXT NOT NULL, total INTEGER NOT NULL, created_at TEXT, updated_at TEXT);
CREATE TABLE encounters(
  id TEXT PRIMARY KEY, title TEXT NOT NULL, state_json TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'activo' CHECK(status IN('activo','terminado')), created_at TEXT, updated_at TEXT);

CREATE TABLE stories(
  id TEXT PRIMARY KEY, title TEXT NOT NULL, synopsis TEXT NOT NULL DEFAULT '', created_at TEXT, updated_at TEXT);
CREATE TABLE chapters(
  id TEXT PRIMARY KEY, story_id TEXT NOT NULL REFERENCES stories(id), title TEXT NOT NULL,
  ordinal INTEGER NOT NULL DEFAULT 0, created_at TEXT, updated_at TEXT);
CREATE TABLE scenes(
  id TEXT PRIMARY KEY, chapter_id TEXT NOT NULL REFERENCES chapters(id), title TEXT NOT NULL,
  content TEXT NOT NULL DEFAULT '', ordinal INTEGER NOT NULL DEFAULT 0, day INTEGER,
  branch_id TEXT NOT NULL DEFAULT 'principal' REFERENCES branches(id),
  location_id TEXT REFERENCES entities(id), ai_assisted INTEGER NOT NULL DEFAULT 0,
  created_at TEXT, updated_at TEXT);
CREATE TABLE scene_cast(
  id TEXT PRIMARY KEY, scene_id TEXT NOT NULL REFERENCES scenes(id),
  entity_id TEXT NOT NULL REFERENCES entities(id), UNIQUE(scene_id, entity_id));
-- Un hecho que un personaje usa o menciona en la escena: base del aviso de continuidad.
CREATE TABLE scene_facts(
  id TEXT PRIMARY KEY, scene_id TEXT NOT NULL REFERENCES scenes(id),
  entity_id TEXT NOT NULL REFERENCES entities(id), fact_id TEXT NOT NULL REFERENCES facts(id),
  UNIQUE(scene_id, entity_id, fact_id));

CREATE TABLE discord_posts(
  id TEXT PRIMARY KEY, title TEXT NOT NULL, content TEXT NOT NULL, scene_id TEXT REFERENCES scenes(id),
  ai_assisted INTEGER NOT NULL DEFAULT 0, created_at TEXT, updated_at TEXT);
CREATE TABLE discord_parts(
  id TEXT PRIMARY KEY, post_id TEXT NOT NULL REFERENCES discord_posts(id), ordinal INTEGER NOT NULL,
  content TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'pendiente' CHECK(state IN('pendiente','enviado','aprobado','rechazado')),
  staff_note TEXT NOT NULL DEFAULT '', approved_at TEXT, created_at TEXT, updated_at TEXT);

CREATE TABLE ai_runs(
  id TEXT PRIMARY KEY, task TEXT NOT NULL, model TEXT NOT NULL, prompt TEXT NOT NULL,
  output TEXT NOT NULL DEFAULT '', status TEXT NOT NULL, cost_usd REAL NOT NULL DEFAULT 0,
  tokens_in INTEGER NOT NULL DEFAULT 0, tokens_out INTEGER NOT NULL DEFAULT 0, created_at TEXT, updated_at TEXT);

CREATE TABLE audit(
  seq INTEGER PRIMARY KEY AUTOINCREMENT, op_id TEXT NOT NULL, label TEXT NOT NULL, tbl TEXT NOT NULL,
  row_id TEXT NOT NULL, before_json TEXT, after_json TEXT, undone INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
CREATE INDEX ix_audit_op ON audit(op_id);

CREATE VIRTUAL TABLE search USING fts5(tbl UNINDEXED, ref UNINDEXED, title, body, tokenize='unicode61 remove_diacritics 2');
