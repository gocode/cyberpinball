-- Relevé automatique des fiches de règles : les bornes envoient d'elles-mêmes les règles de leurs tables.
-- `auto` : combien de ces envois automatiques un jeu a reçus (`count` ne compte que les demandes des joueurs).
-- `fiches_jours` : un compte par jour (UTC) ; `fiches_bornes` : un seau de 16 bits par borne et par jour
-- (empreinte salée du jour, jamais l'adresse) pour estimer le nombre de bornes distinctes sans en garder aucune.
-- À appliquer AVANT de déployer le Worker. Les lignes existantes gardent auto = 0. Pas rejouable (ALTER).
ALTER TABLE fiches_demandes ADD COLUMN auto INTEGER NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS fiches_jours (
  jour TEXT PRIMARY KEY,
  demandes INTEGER NOT NULL DEFAULT 0,
  auto INTEGER NOT NULL DEFAULT 0,
  nouvelles INTEGER NOT NULL DEFAULT 0
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS fiches_bornes (
  jour TEXT NOT NULL,
  seau INTEGER NOT NULL,
  PRIMARY KEY (jour, seau)
) WITHOUT ROWID;
