-- Migration du 11/12/2026 : le réseau des bornes vu par la console, et l'historique par jour des statistiques.
-- UNIQUEMENT des CREATE … IF NOT EXISTS (rejouable sans rien perdre). Ne JAMAIS appliquer schema.sql en entier à la
-- base en ligne : il contient un UPDATE qui viderait des données. Application :
--   npx wrangler d1 execute cyberpinball-retours --remote --file migrations/2026-12-11-reseau-et-historique.sql
-- (depuis packages/service-telephone). Le même texte figure à la fin de schema.sql, pour la base des essais.
-- Aucune de ces tables ne porte d'identifiant, de clé ni de pseudo : des comptes, par minute, heure, jour et pays.

-- Relevés du réseau des bornes, envoyés toutes les 5 minutes par la console d'administration quand elle est ouverte
-- (elle écoute les balises de présence signées des bornes). m : minute (epoch) de début du créneau de 5 minutes ;
-- online : joueurs visibles en ligne (en partie compris), playing : parmi eux, ceux en partie. Une ligne au pays ''
-- (0, 0) marque un relevé fait sans personne en ligne : un créneau SANS ligne est un trou (console fermée), pas un zéro.
-- Purge à 90 jours.
CREATE TABLE IF NOT EXISTS reseau_releves (
  m INTEGER NOT NULL,
  country TEXT NOT NULL,
  online INTEGER NOT NULL,
  playing INTEGER NOT NULL,
  PRIMARY KEY (m, country)
) WITHOUT ROWID;

-- Pic de connectés de chaque heure parmi les bornes qui envoient des statistiques (fenêtre glissante des battements de
-- stats_presence, qui ne vivent qu'un jour). h : heure (epoch). Calculé chaque heure par le cron. Purge à 90 jours.
CREATE TABLE IF NOT EXISTS stats_pic_heure (
  h INTEGER PRIMARY KEY,
  pic INTEGER NOT NULL
);

-- Le détail horaire du direct (stats_direct_tables, stats_direct_noms) agrégé PAR JOUR UTC une fois le jour fini :
-- tables, puis rubriques (sc), menus (mn) et fonctions (fn). Gardé 25 mois, sans identifiant.
CREATE TABLE IF NOT EXISTS stats_tables_jour (
  d TEXT NOT NULL,
  nom TEXT NOT NULL,
  g INTEGER NOT NULL DEFAULT 0,
  m INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (d, nom)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS stats_noms_jour (
  d TEXT NOT NULL,
  kind TEXT NOT NULL,
  nom TEXT NOT NULL,
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (d, kind, nom)
) WITHOUT ROWID;

-- Pic de connectés par jour UTC : bornes qui envoient des statistiques, réseau vu par la console (online) et joueurs
-- en partie (playing). NULL = pas de mesure ce jour-là (console fermée), jamais 0. Une ligne par jour agrégé : elle
-- sert aussi de repère au cron (jours déjà agrégés). Gardé 25 mois.
CREATE TABLE IF NOT EXISTS stats_pic_jour (
  d TEXT PRIMARY KEY,
  bornes INTEGER,
  reseau INTEGER,
  partie INTEGER
) WITHOUT ROWID;
