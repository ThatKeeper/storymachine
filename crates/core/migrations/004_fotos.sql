-- Fotos de cualquier entrada del códice. `key` es su dirección en la web: razas/elfos, bestiario/grifo, mundo/<id>.
CREATE TABLE photos(
  id TEXT PRIMARY KEY, key TEXT NOT NULL, position INTEGER NOT NULL DEFAULT 0, created_at TEXT, updated_at TEXT);
CREATE INDEX ix_photos ON photos(key, position);
-- La imagen va aparte para que cambiar la portada no la copie en el historial.
CREATE TABLE photo_files(
  id TEXT PRIMARY KEY, photo_id TEXT NOT NULL UNIQUE REFERENCES photos(id),
  image TEXT NOT NULL, thumb TEXT NOT NULL, created_at TEXT, updated_at TEXT);
