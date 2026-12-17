-- Lien de soutien d'un créateur du Catalogue (rejouable : CREATE ... IF NOT EXISTS seulement). Le registre vit sur le VPS, qui crée la table seul au démarrage ; ce fichier tient la D1 du Worker à l'identique.
CREATE TABLE IF NOT EXISTS cat_soutiens (
  compte TEXT PRIMARY KEY,
  lien TEXT NOT NULL,
  at INTEGER NOT NULL
);
