-- Migration du 12/12/2026 : le Catalogue des créateurs, création du compte par le téléphone. S'ajoute à
-- 2026-12-11-catalogue-avant-premiere.sql, déjà appliquée en ligne : ne plus modifier celle-là.
-- Un seul CREATE TABLE IF NOT EXISTS (rejouable sans rien perdre). Application, depuis packages/service-telephone :
--   npx wrangler d1 execute cyberpinball-retours --remote --file migrations/2026-12-12-catalogue-telephone.sql
-- Le même texte figure dans schema.sql, pour la base des essais (fixé par catalogue-service.test.ts).

-- Création du compte par le téléphone, en cours : une seule par borne, quelques minutes. Le jeton du QR code et
-- le secret du téléphone n'y sont que par leur empreinte. État : attente, ouvert, cle, gardes, fini ou refus.
CREATE TABLE IF NOT EXISTS cat_telephones (
  borne TEXT PRIMARY KEY,
  jeton TEXT NOT NULL UNIQUE,
  nom TEXT NOT NULL,
  langue TEXT NOT NULL,
  conditions INTEGER NOT NULL,
  etat TEXT NOT NULL,
  secret TEXT,
  defi TEXT,
  nombre TEXT,
  cred_id TEXT,
  cle_publique BLOB,
  alg INTEGER,
  compteur INTEGER,
  codes TEXT,
  expire INTEGER NOT NULL
);
