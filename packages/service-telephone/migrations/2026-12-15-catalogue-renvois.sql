-- Demandes de l'ancienne adresse du Catalogue renvoyées au VPS (catalogue-renvoi.mjs), par jour : plus aucune pendant quatorze jours, le renvoi se retire.
CREATE TABLE IF NOT EXISTS renvois_catalogue (
  jour TEXT PRIMARY KEY,
  n INTEGER NOT NULL
);
