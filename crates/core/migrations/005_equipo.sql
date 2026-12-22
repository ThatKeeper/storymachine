-- Armas, armaduras, escudos y joyería. Cada pieza guarda lo que escribió el autor y lo que suma puesta.
ALTER TABLE sheets ADD COLUMN gear_json TEXT NOT NULL DEFAULT '[]';
