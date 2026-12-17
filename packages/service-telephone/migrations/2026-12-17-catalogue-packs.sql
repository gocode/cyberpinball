-- Détail d'un pack du Catalogue des créateurs (catalogue-packs.mjs) : la liste de ses fichiers (nom, taille, SHA-256, lien, jeux),
-- un texte JSON que l'empreinte de la fiche signée fixe, et les noms rendus comparables pour la recherche (un par ligne, même rang).
-- La fiche signée ne porte que le résumé ; le détail se charge à la demande.
CREATE TABLE IF NOT EXISTS cat_packs (
  empreinte TEXT NOT NULL,
  compte TEXT NOT NULL,
  nombre INTEGER NOT NULL,
  octets INTEGER NOT NULL,
  taille INTEGER NOT NULL,
  detail TEXT NOT NULL,
  recherche TEXT NOT NULL,
  cree INTEGER NOT NULL,
  PRIMARY KEY (compte, empreinte)
);
-- Les créations qui montrent un pack (le même détail peut servir plusieurs versions d'une création).
CREATE TABLE IF NOT EXISTS cat_packs_oeuvres (
  empreinte TEXT NOT NULL,
  oeuvre TEXT NOT NULL,
  PRIMARY KEY (empreinte, oeuvre)
);
CREATE INDEX IF NOT EXISTS cat_packs_oeuvres_oeuvre ON cat_packs_oeuvres (oeuvre);
