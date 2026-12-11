-- Migration du 11/12/2026 : le Catalogue des créateurs, phase 0 (avant-première sur invitation).
-- UNIQUEMENT des CREATE … IF NOT EXISTS (rejouable sans rien perdre). Application, depuis packages/service-telephone :
--   npx wrangler d1 execute cyberpinball-retours --remote --file migrations/2026-12-11-catalogue-avant-premiere.sql
-- Le même texte figure à la fin de schema.sql, pour la base des essais (fixé par catalogue-service.test.ts).

-- Invitations : une clé par créateur invité. cle_empreinte : SHA-256 de la clé, jamais la clé. document, signature :
-- l'invitation signée par la clé d'administration, que la borne vérifie. expire : jusqu'à quand la clé ouvre un PC ou
-- crée le compte ; un PC déjà ouvert le reste jusqu'à la révocation. profil : où l'équipe a contacté le créateur
-- (adresse publique), lu par l'administration seulement.
CREATE TABLE IF NOT EXISTS cat_invitations (
  id TEXT PRIMARY KEY,
  cle_empreinte TEXT NOT NULL UNIQUE,
  nom TEXT NOT NULL,
  profil TEXT,
  expire INTEGER NOT NULL,
  pc_max INTEGER NOT NULL DEFAULT 3,
  compte TEXT,
  revoquee INTEGER,
  document TEXT NOT NULL,
  signature TEXT NOT NULL,
  cree INTEGER NOT NULL
);
-- Les PC ouverts par une invitation. borne : clé publique du joueur, jamais rendue par une route.
CREATE TABLE IF NOT EXISTS cat_invitations_pc (
  invitation TEXT NOT NULL,
  borne TEXT NOT NULL,
  at INTEGER NOT NULL,
  PRIMARY KEY (invitation, borne)
);
CREATE INDEX IF NOT EXISTS cat_invitations_pc_borne ON cat_invitations_pc (borne);

-- Comptes de créateur. etat : preuve, attente, essai, confiance, suspendu, refuse. conditions : version des conditions
-- des créateurs acceptée. invitation : celle qui l'a créé (une seule fois).
CREATE TABLE IF NOT EXISTS cat_comptes (
  id TEXT PRIMARY KEY,
  sorte TEXT NOT NULL,
  nom TEXT NOT NULL UNIQUE COLLATE NOCASE,
  langue TEXT NOT NULL DEFAULT 'fr',
  etat TEXT NOT NULL,
  conditions INTEGER NOT NULL,
  invitation TEXT UNIQUE,
  cree INTEGER NOT NULL
);
-- Clés d'accès (WebAuthn) : la clé publique au format COSE, jamais un secret ; codes de récupération : leur empreinte.
CREATE TABLE IF NOT EXISTS cat_cles (
  cred_id TEXT PRIMARY KEY,
  compte TEXT NOT NULL,
  cle_publique BLOB NOT NULL,
  alg INTEGER NOT NULL,
  compteur INTEGER NOT NULL,
  nom TEXT,
  cree INTEGER NOT NULL,
  vue INTEGER
);
CREATE INDEX IF NOT EXISTS cat_cles_compte ON cat_cles (compte);
CREATE TABLE IF NOT EXISTS cat_recup (
  compte TEXT NOT NULL,
  empreinte TEXT NOT NULL,
  utilise INTEGER,
  PRIMARY KEY (compte, empreinte)
);
-- Défi WebAuthn en cours d'une borne : cinq minutes, un seul usage.
CREATE TABLE IF NOT EXISTS cat_defis (
  borne TEXT PRIMARY KEY,
  defi TEXT NOT NULL,
  expire INTEGER NOT NULL
);

-- Index publié par canal (« avant-premiere » seulement, pour l'instant) : document signé, numéro croissant.
CREATE TABLE IF NOT EXISTS cat_index (
  canal TEXT NOT NULL,
  numero INTEGER NOT NULL,
  document TEXT NOT NULL,
  signature TEXT NOT NULL,
  at INTEGER NOT NULL,
  PRIMARY KEY (canal, numero)
);
-- Journal de l'administration : décisions et leur motif.
CREATE TABLE IF NOT EXISTS cat_journal (
  at INTEGER NOT NULL,
  action TEXT NOT NULL,
  cible TEXT NOT NULL,
  motif TEXT,
  signature TEXT
);
