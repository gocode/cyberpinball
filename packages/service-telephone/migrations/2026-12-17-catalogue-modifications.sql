-- Modifier une création (catalogue-modifs.mjs). `cat_revisions` : la modification qu'un créateur a faite d'une création déjà
-- publiée ; elle attend le contrôle pendant que la fiche en ligne reste lue par les bornes, puis la remplace (« adopter »).
CREATE TABLE IF NOT EXISTS cat_revisions (
  oeuvre TEXT PRIMARY KEY,
  fiche TEXT NOT NULL,
  depose INTEGER NOT NULL
);
-- `cat_modifs` : par création, la fiche que la console a vue en dernier (`vue`) pour montrer ce qui a changé depuis, la date de
-- la dernière modification du créateur (`modifie`) et de l'équipe (`equipe`), et le motif d'une modification refusée.
CREATE TABLE IF NOT EXISTS cat_modifs (
  oeuvre TEXT PRIMARY KEY,
  vue TEXT,
  vue_at INTEGER,
  modifie INTEGER,
  equipe INTEGER,
  motif_modif TEXT
);
