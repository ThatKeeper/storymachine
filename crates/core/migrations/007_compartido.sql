-- Mundo compartido. Cada marcador, categoría y etiqueta del mapa es una fila: así dos personas pueden cambiar el mapa a la vez.
CREATE TABLE map_items(id TEXT PRIMARY KEY, data_json TEXT NOT NULL, created_at TEXT, updated_at TEXT);
-- Lo que aún no se ha subido. `base` es la fila como estaba en la base compartida (vacía si no existía),
-- `sent` lo último enviado, `n` cuenta los cambios y `yields` marca lo antiguo, que nunca pisa lo que ya hay.
CREATE TABLE pending(tbl TEXT NOT NULL, id TEXT NOT NULL, base TEXT, sent TEXT, n INTEGER NOT NULL DEFAULT 0, yields INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(tbl, id));
