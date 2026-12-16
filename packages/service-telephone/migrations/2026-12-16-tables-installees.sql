-- Tables installées sur les bornes qui envoient des statistiques (ev.it du direct) : la liste brute du jour, une ligne par
-- borne et par jour sous une clé tirée au hasard chaque jour, puis les agrégats par jour UTC sans identifiant (schema.sql).
-- Sans effet sur les données existantes : à appliquer AVANT de déployer le Worker. Rejouable.
CREATE TABLE IF NOT EXISTS stats_parc_envois (
  d TEXT NOT NULL,
  k TEXT NOT NULL,
  l TEXT NOT NULL,
  PRIMARY KEY (d, k)
);
CREATE TABLE IF NOT EXISTS stats_parc_bornes (
  d TEXT PRIMARY KEY,
  n INTEGER NOT NULL
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS stats_parc_jeux (
  d TEXT NOT NULL,
  jeu TEXT NOT NULL,
  n INTEGER NOT NULL,
  PRIMARY KEY (d, jeu)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS stats_parc_versions (
  d TEXT NOT NULL,
  jeu TEXT NOT NULL,
  fichier TEXT NOT NULL,
  ver TEXT NOT NULL,
  n INTEGER NOT NULL,
  PRIMARY KEY (d, jeu, fichier, ver)
) WITHOUT ROWID;
