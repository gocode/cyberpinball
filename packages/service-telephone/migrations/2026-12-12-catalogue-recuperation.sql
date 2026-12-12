-- Migration du 12/12/2026 : le Catalogue des créateurs, récupération et effacement d'un compte. S'ajoute aux deux
-- migrations du Catalogue déjà appliquées en ligne : ne plus modifier celles-là. Des CREATE ... IF NOT EXISTS
-- seulement (rejouable sans rien perdre). À appliquer AVANT de publier le Worker. Depuis packages/service-telephone :
--   npx wrangler d1 execute cyberpinball-retours --remote --file migrations/2026-12-12-catalogue-recuperation.sql
-- Le même texte figure dans schema.sql, pour la base des essais (fixé par catalogue-service.test.ts).

-- Récupération d'un compte de créateur : la clé que l'équipe rend (une seule vivante par compte, signée par la
-- clé d'administration), la récupération en cours d'une borne (le jeton : celui du QR code, s'il passe par un
-- téléphone) et les essais manqués d'une heure. Jamais un code ni une clé : leurs empreintes.
CREATE TABLE IF NOT EXISTS cat_rendus (
  compte TEXT PRIMARY KEY,
  cle_empreinte TEXT NOT NULL UNIQUE,
  expire INTEGER NOT NULL,
  utilise INTEGER,
  document TEXT NOT NULL,
  signature TEXT NOT NULL,
  cree INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS cat_reprises (
  borne TEXT PRIMARY KEY,
  compte TEXT NOT NULL,
  moyen TEXT NOT NULL,
  empreinte TEXT NOT NULL,
  jeton TEXT,
  expire INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS cat_essais (
  qui TEXT NOT NULL,
  at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS cat_essais_qui ON cat_essais (qui, at);
