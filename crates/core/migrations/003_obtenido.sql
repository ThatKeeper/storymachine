-- Personajes de lore: solo tienen lo que cuentan los documentos.
ALTER TABLE entities ADD COLUMN lore INTEGER NOT NULL DEFAULT 0;
UPDATE entities SET lore=1 WHERE kind='personaje' AND id IN (SELECT applied_id FROM proposals WHERE origin='documento' AND state='aceptada');
-- Trabajos con su tier, y lo obtenido que no cabe en la mochila: escaramuzas, magias, réquiems y demás.
ALTER TABLE profiles ADD COLUMN jobs_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE sheets ADD COLUMN powers_json TEXT NOT NULL DEFAULT '[]';
