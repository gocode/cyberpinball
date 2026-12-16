-- Tables hors catalogue VPS dans la liste des tables installées (ev.it du direct, entrées [empreinte, titre]) : bornes qui
-- ont chaque fichier par jour UTC, sans identifiant (schema.sql). Le titre n'est gardé que si au moins 3 bornes l'ont envoyé
-- le même jour. Sans effet sur les données existantes : à appliquer AVANT de déployer le Worker, après
-- 2026-12-16-tables-installees.sql. Rejouable.
CREATE TABLE IF NOT EXISTS stats_parc_fichiers (
  d TEXT NOT NULL,
  empreinte TEXT NOT NULL,
  titre TEXT NOT NULL,
  n INTEGER NOT NULL,
  PRIMARY KEY (d, empreinte)
) WITHOUT ROWID;
