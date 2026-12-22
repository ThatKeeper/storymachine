-- Ficha completa: bonos de raza, rasgos genéticos y mochila.
ALTER TABLE sheets ADD COLUMN race_json TEXT NOT NULL DEFAULT '{}';
ALTER TABLE sheets ADD COLUMN genes_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE sheets ADD COLUMN items_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE sheets ADD COLUMN bag INTEGER NOT NULL DEFAULT 3 CHECK(bag BETWEEN 0 AND 60);
-- El retrato va aparte para que editar el perfil no copie la imagen en el historial.
CREATE TABLE portraits(
  id TEXT PRIMARY KEY, character_id TEXT NOT NULL UNIQUE REFERENCES entities(id),
  image TEXT NOT NULL, created_at TEXT, updated_at TEXT);
-- Trama de un personaje: bloques colocados a mano y unidos por ramas.
CREATE TABLE blocks(
  id TEXT PRIMARY KEY, character_id TEXT NOT NULL REFERENCES entities(id),
  kind TEXT NOT NULL DEFAULT 'suceso' CHECK(kind IN('origen','suceso','decision','meta','final')),
  state TEXT NOT NULL DEFAULT 'posible' CHECK(state IN('ocurrido','posible','descartado')),
  title TEXT NOT NULL, body TEXT NOT NULL DEFAULT '', day INTEGER,
  x REAL NOT NULL DEFAULT 0, y REAL NOT NULL DEFAULT 0,
  event_id TEXT REFERENCES events(id), scene_id TEXT REFERENCES scenes(id), created_at TEXT, updated_at TEXT);
CREATE INDEX ix_blocks ON blocks(character_id);
CREATE TABLE block_links(
  id TEXT PRIMARY KEY, character_id TEXT NOT NULL REFERENCES entities(id),
  from_id TEXT NOT NULL REFERENCES blocks(id), to_id TEXT NOT NULL REFERENCES blocks(id),
  label TEXT NOT NULL DEFAULT '', created_at TEXT, updated_at TEXT,
  UNIQUE(from_id, to_id), CHECK(from_id <> to_id));
