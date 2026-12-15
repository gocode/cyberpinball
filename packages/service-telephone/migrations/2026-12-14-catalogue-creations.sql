-- Migration du 14/12/2026 : le Catalogue des créateurs, publication d'une création. S'ajoute aux trois
-- migrations du 11 et du 12/12/2026, sans les modifier. Des CREATE ... IF NOT EXISTS seulement (rejouable
-- sans rien perdre). Application, depuis packages/service-telephone :
--   npx wrangler d1 execute cyberpinball-retours --remote --file migrations/2026-12-14-catalogue-creations.sql
-- Le même texte figure dans schema.sql, pour la base des essais (fixé par catalogue-service.test.ts).

-- PC d'où un compte dépose et retire : celui qui l'a créé ou retrouvé (clé d'accès prouvée).
CREATE TABLE IF NOT EXISTS cat_depots_pc (
  compte TEXT NOT NULL,
  borne TEXT NOT NULL,
  at INTEGER NOT NULL,
  PRIMARY KEY (compte, borne)
);

-- Créations : la fiche (JSON : parties, empreintes, adresses), jamais un fichier. État : a_controler, publiee,
-- refusee ou retiree. Compte effacé : la ligne reste, vidée, pour que les bornes la masquent.
CREATE TABLE IF NOT EXISTS cat_oeuvres (
  id TEXT PRIMARY KEY,
  compte TEXT,
  etat TEXT NOT NULL,
  fiche TEXT NOT NULL,
  motif TEXT,
  depose INTEGER NOT NULL,
  publiee INTEGER
);
CREATE INDEX IF NOT EXISTS cat_oeuvres_compte ON cat_oeuvres (compte, depose);

-- Votes (réactions) et commentaires d'une création publiée. `borne` : la clé publique du PC, jamais rendue.
CREATE TABLE IF NOT EXISTS cat_reactions (
  oeuvre TEXT NOT NULL,
  borne TEXT NOT NULL,
  sorte TEXT NOT NULL,
  at INTEGER NOT NULL,
  PRIMARY KEY (oeuvre, borne)
);
CREATE TABLE IF NOT EXISTS cat_commentaires (
  id TEXT PRIMARY KEY,
  oeuvre TEXT NOT NULL,
  version TEXT NOT NULL,
  borne TEXT NOT NULL,
  nom TEXT NOT NULL,
  pays TEXT,
  auteur INTEGER NOT NULL DEFAULT 0,
  parent TEXT,
  texte TEXT NOT NULL,
  langue TEXT NOT NULL,
  at INTEGER NOT NULL,
  etat TEXT NOT NULL,
  decide INTEGER
);
CREATE INDEX IF NOT EXISTS cat_commentaires_oeuvre ON cat_commentaires (oeuvre, at);
CREATE INDEX IF NOT EXISTS cat_commentaires_borne ON cat_commentaires (borne, at);
CREATE TABLE IF NOT EXISTS cat_signalements (
  commentaire TEXT NOT NULL,
  borne TEXT NOT NULL,
  at INTEGER NOT NULL,
  PRIMARY KEY (commentaire, borne)
);
