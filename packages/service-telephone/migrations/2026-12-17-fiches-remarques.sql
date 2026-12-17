-- Remarques des joueurs sur les fiches de règles (rejouable : CREATE ... IF NOT EXISTS seulement). Anonyme : ni auteur, ni adresse.
-- `text` est effacé dès que la remarque est traitée (state = 'traitee').
CREATE TABLE IF NOT EXISTS fiches_remarques (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  vps TEXT NOT NULL,
  lang TEXT NOT NULL,
  rev INTEGER NOT NULL,
  kind TEXT NOT NULL,
  text TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'recue',
  at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS fiches_remarques_etat ON fiches_remarques (state, at);
