-- Base D1 des retours des joueurs (liaison RETOURS de worker.mjs), nommée « cyberpinball-retours ».
-- Rejouable : node scripts/service-telephone.mjs d1 (ou deployer) l'applique à chaque fois.
-- Aucune adresse IP : une borne n'y figure que par sa clé publique Ed25519 (hexadécimal), que le
-- service ne rend jamais, et par le pseudo que son joueur signe avec ses propositions et ses votes.

-- Le tableau public des propositions. `author` : clé publique de la borne qui l'a publiée ; `t` : date
-- signée par la borne ; `at`, `updated` : dates du service (millisecondes). `merged_into` : la
-- proposition qui l'a absorbée (doublon fusionné par l'administrateur).
CREATE TABLE IF NOT EXISTS propositions (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  text TEXT NOT NULL DEFAULT '',
  lang TEXT NOT NULL,
  author TEXT NOT NULL,
  t INTEGER NOT NULL,
  at INTEGER NOT NULL,
  updated INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'new',
  hidden INTEGER NOT NULL DEFAULT 0,
  merged_into TEXT,
  reply TEXT
);
-- Quota de propositions par borne sur 24 heures.
CREATE INDEX IF NOT EXISTS propositions_author ON propositions (author, at);
-- Doublons fusionnés dans une proposition.
CREATE INDEX IF NOT EXISTS propositions_merged ON propositions (merged_into);

-- Le fil de réponses d'une proposition (commentaires.mjs, 07/12/2026) : `author` est la clé publique
-- de la borne qui a écrit, ou 'admin' pour l'équipe. `lang` : langue notée à l'envoi. `hidden` :
-- masqué par l'administrateur.
CREATE TABLE IF NOT EXISTS commentaires (
  id TEXT PRIMARY KEY,
  proposition TEXT NOT NULL,
  author TEXT NOT NULL,
  text TEXT NOT NULL,
  lang TEXT NOT NULL,
  at INTEGER NOT NULL,
  hidden INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS commentaires_proposition ON commentaires (proposition, at);
-- Quota de messages par borne sur 24 heures.
CREATE INDEX IF NOT EXISTS commentaires_author ON commentaires (author, at);
-- L'ancienne réponse unique de l'équipe (propositions.reply, vidée depuis) devient le premier message du fil.
INSERT OR IGNORE INTO commentaires (id, proposition, author, text, lang, at)
  SELECT id, id, 'admin', reply, lang, updated FROM propositions WHERE reply IS NOT NULL;
UPDATE propositions SET reply = NULL WHERE reply IS NOT NULL;

-- Traductions des messages du fil : mêmes règles que « traductions » ci-dessous.
CREATE TABLE IF NOT EXISTS traductions_commentaires (
  commentaire TEXT NOT NULL,
  lang TEXT NOT NULL,
  source TEXT NOT NULL,
  text TEXT,
  ok INTEGER NOT NULL DEFAULT 0,
  at INTEGER NOT NULL,
  PRIMARY KEY (commentaire, lang)
);

-- Traductions automatiques des propositions (Workers AI, 19/11/2026) : une ligne par proposition et
-- par langue de l'interface autre que l'originale. `source` : empreinte de l'original traduit (titre,
-- description) ; une proposition modifiée a une autre empreinte, sa traduction est refaite. `ok` = 0 :
-- traduction en cours ou échouée à la date `at`, retentée plus tard ; les champs restent alors vides.
-- La colonne `reply` ne sert plus.
CREATE TABLE IF NOT EXISTS traductions (
  proposition TEXT NOT NULL,
  lang TEXT NOT NULL,
  source TEXT NOT NULL,
  title TEXT,
  text TEXT,
  reply TEXT,
  ok INTEGER NOT NULL DEFAULT 0,
  at INTEGER NOT NULL,
  PRIMARY KEY (proposition, lang)
);

-- Une voix par borne et par proposition. `at` : date signée du dernier vote (une date plus ancienne est un rejeu).
CREATE TABLE IF NOT EXISTS votes (
  proposition TEXT NOT NULL,
  voter TEXT NOT NULL,
  at INTEGER NOT NULL,
  PRIMARY KEY (proposition, voter)
);

-- Pseudo et pays signés d'une borne (champ `who` d'une proposition ou d'un vote, 18/11/2026) : la liste
-- nomme l'auteur d'une proposition, /api/soutiens ceux qui la soutiennent. `t` : date signée de la
-- dernière écriture (une plus ancienne ne remplace rien). Effacé avec le compte (/api/oubli).
CREATE TABLE IF NOT EXISTS noms_retours (
  pk TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  country TEXT,
  t INTEGER NOT NULL
);

-- Réactions aux Nouveautés du front-end (packages/core/src/news.ts) : une par borne et par nouveauté,
-- l'une des sept réactions des messages. `at` : date signée de la dernière (une date plus ancienne est un rejeu).
CREATE TABLE IF NOT EXISTS reactions_nouveautes (
  item TEXT NOT NULL,
  voter TEXT NOT NULL,
  kind TEXT NOT NULL,
  at INTEGER NOT NULL,
  PRIMARY KEY (item, voter)
);

-- Rapports chiffrés (boîtes scellées « CPR1 ») : le service ne peut pas les lire. Ni auteur ni adresse.
CREATE TABLE IF NOT EXISTS rapports (
  id TEXT PRIMARY KEY,
  at INTEGER NOT NULL,
  size INTEGER NOT NULL,
  data BLOB NOT NULL
);
CREATE INDEX IF NOT EXISTS rapports_at ON rapports (at);

-- Réponses de l'équipe dans le fil d'un rapport (21/11/2026) : des boîtes scellées « CPM1 » pour la clé
-- de réponse du fil, que seule la borne qui a envoyé le rapport peut ouvrir. `fil` : identifiant tiré
-- au hasard par la borne, connu seulement d'elle et de l'équipe. Gardées un an.
CREATE TABLE IF NOT EXISTS reponses (
  id TEXT PRIMARY KEY,
  fil TEXT NOT NULL,
  at INTEGER NOT NULL,
  data BLOB NOT NULL
);
CREATE INDEX IF NOT EXISTS reponses_fil ON reponses (fil, at);
CREATE INDEX IF NOT EXISTS reponses_at ON reponses (at);

-- Demandes de fiches de règles en français (packages/core/src/rulesheets.ts), regroupées par jeu VPS :
-- `count` : combien de fois demandée ; `state` : demandee, redigee, relue ou publiee. `text` : le texte de
-- règles reçu, effacé dès la fiche écrite ; `items` : noms et positions des éléments du plateau (JSON).
-- Ni auteur, ni clé, ni adresse : rien ne dit qui a demandé.
CREATE TABLE IF NOT EXISTS fiches_demandes (
  vps TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  version TEXT NOT NULL DEFAULT '',
  count INTEGER NOT NULL,
  state TEXT NOT NULL DEFAULT 'demandee',
  text TEXT NOT NULL DEFAULT '',
  items TEXT NOT NULL DEFAULT '[]',
  width INTEGER NOT NULL DEFAULT 0,
  height INTEGER NOT NULL DEFAULT 0,
  at INTEGER NOT NULL,
  updated INTEGER NOT NULL,
  auto INTEGER NOT NULL DEFAULT 0
);

-- Relevé automatique des fiches (migrations/2026-12-16-fiches-releve-auto.sql) : `auto` ci-dessus compte les envois
-- automatiques d'un jeu (`count` : ceux des joueurs) ; un compte par jour ; un seau de 16 bits par borne et par jour
-- (empreinte salée du jour, jamais l'adresse) pour estimer les bornes distinctes sans en garder aucune.
CREATE TABLE IF NOT EXISTS fiches_jours (
  jour TEXT PRIMARY KEY,
  demandes INTEGER NOT NULL DEFAULT 0,
  auto INTEGER NOT NULL DEFAULT 0,
  nouvelles INTEGER NOT NULL DEFAULT 0
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS fiches_bornes (
  jour TEXT NOT NULL,
  seau INTEGER NOT NULL,
  PRIMARY KEY (jour, seau)
) WITHOUT ROWID;

-- Remarques des joueurs sur les fiches de règles (rejouable : CREATE ... IF NOT EXISTS seulement). Anonyme : ni auteur, ni adresse.
-- `text` est effacé dès que la remarque est traitée (state = 'traitee').
CREATE TABLE IF NOT EXISTS fiches_remarques (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  vps TEXT NOT NULL,
  lang TEXT NOT NULL,
  rev INTEGER NOT NULL,
  kind TEXT NOT NULL,
  text TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'recue',
  at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS fiches_remarques_etat ON fiches_remarques (state, at);

-- Signatures déjà reçues (clé publique ou « admin », date signée), gardées vingt minutes : un rejeu est refusé.
CREATE TABLE IF NOT EXISTS signatures (
  pk TEXT NOT NULL,
  t INTEGER NOT NULL,
  PRIMARY KEY (pk, t)
);
CREATE INDEX IF NOT EXISTS signatures_t ON signatures (t);

-- Coffres des comptes (packages/core/src/vault.ts) : une copie chiffrée du compte d'un joueur, que le
-- service ne peut pas ouvrir, rangée sous sa clé publique. `t` : date signée du dernier envoi (un
-- envoi plus ancien est refusé) ; `at` : date du service.
CREATE TABLE IF NOT EXISTS coffres (
  pk TEXT PRIMARY KEY,
  data BLOB NOT NULL,
  hash TEXT NOT NULL,
  t INTEGER NOT NULL,
  at INTEGER NOT NULL
);

-- Mot de passe facultatif d'un coffre : l'identifiant réservé (le pseudo, sans casse), le sel de
-- scrypt, l'empreinte SHA-256 de la preuve du mot de passe et l'enveloppe de la clé des données.
-- Ni le mot de passe ni la clé : le service ne peut pas ouvrir le coffre.
CREATE TABLE IF NOT EXISTS coffres_mdp (
  login TEXT PRIMARY KEY,
  pk TEXT NOT NULL UNIQUE,
  salt BLOB NOT NULL,
  auth TEXT NOT NULL,
  wrap BLOB NOT NULL,
  at INTEGER NOT NULL
);

-- Essais manqués d'ouverture par identifiant, gardés une heure : au-delà de dix, l'identifiant attend.
CREATE TABLE IF NOT EXISTS coffres_essais (
  login TEXT NOT NULL,
  at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS coffres_essais_login ON coffres_essais (login, at);

-- Statistiques d'usage anonymes (packages/service-telephone/statistiques.mjs, 10/12/2026). Une ligne par lot :
-- un jour d'une installation, SANS identifiant d'installation (rien ne relie deux lignes à une même borne),
-- ni adresse IP, ni nom de profil. Socle : jour, pays, lancements, parties, profils actifs, rubriques, menus,
-- semaine d'installation (co) d'une installation neuve (nw : son premier lot), wk : premier lot de la semaine
-- de cette installation. Options (NULL quand le joueur les a coupées) : version/mises à jour/plantages,
-- tables, matériel (un lot par semaine), fonctions (nouvelles de la semaine). Purge au-delà de 13 mois (cron horaire).
CREATE TABLE IF NOT EXISTS stats_lots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  day TEXT NOT NULL,
  country TEXT,
  nw INTEGER NOT NULL DEFAULT 0,
  co TEXT,
  wk INTEGER NOT NULL DEFAULT 0,
  s INTEGER NOT NULL,
  g INTEGER NOT NULL,
  pl INTEGER NOT NULL,
  sc TEXT NOT NULL,
  mn TEXT NOT NULL,
  ver TEXT, -- la version du JOUR MESURÉ (la dernière lancée ce jour-là), pas celle qui envoie : un jour fini part le lendemain ou plus tard, parfois après une mise à jour
  u INTEGER,
  c INTEGER,
  tb TEXT,
  hw TEXT,
  fn TEXT,
  gt TEXT, -- option « tables » : {"vpx":[parties,minutes],…}, un type de jeu (liste fermée) par clé ; NULL : lot d'une version qui ne le compte pas, jamais « zéro » (migrations/2026-12-12-types-de-jeux-et-versions-vpx.sql)
  vx TEXT  -- option « tables » : {"10.8.1":parties,"inconnue":parties}, la version de l'exécutable de VPX réellement lancée ; NULL comme gt
);
CREATE INDEX IF NOT EXISTS stats_lots_day ON stats_lots (day);
CREATE INDEX IF NOT EXISTS stats_lots_co ON stats_lots (co);

-- Le direct : « connectés maintenant » et « depuis minuit ». Toujours sans identifiant ni aucune ligne par borne.
-- stats_presence : le nombre de battements reçus pendant une minute, par pays et par version (une borne bat
-- toutes les 3 minutes : les battements des 3 dernières minutes sont les bornes en ligne). Purge à 1 jour.
CREATE TABLE IF NOT EXISTS stats_presence (
  m INTEGER NOT NULL,
  country TEXT NOT NULL,
  ver TEXT NOT NULL,
  n INTEGER NOT NULL,
  PRIMARY KEY (m, country, ver)
);
-- stats_presence_lente : la même chose pour les bornes qui battent toutes les 15 minutes (ev.p = 15) : leur battement compte 15 minutes
-- d'« en ligne ». Sans rowid : une seule écriture par battement. Purge à 1 jour. (migrations/2026-12-12-presence-lente.sql)
CREATE TABLE IF NOT EXISTS stats_presence_lente (
  m INTEGER NOT NULL,
  country TEXT NOT NULL,
  ver TEXT NOT NULL,
  n INTEGER NOT NULL,
  PRIMARY KEY (m, country, ver)
) WITHOUT ROWID;
-- stats_jour : la source UNIQUE des connexions, installations actives, nouvelles, parties, joueurs, pays et versions
-- par jour. Les différences envoyées par les bornes s'additionnent par jour UTC, pays et version : premier envoi du jour
-- de chaque installation (j), installations neuves (n), lancements (s), parties (g), profils nouveaux (pl). Aucun
-- identifiant, une ligne par jour, pays et version. Purge à 13 mois, comme les lots. (L'ancienne stats_direct, par heure,
-- n'est plus lue ni écrite.)
CREATE TABLE IF NOT EXISTS stats_jour (
  d TEXT NOT NULL,
  country TEXT NOT NULL,
  ver TEXT NOT NULL,
  j INTEGER NOT NULL DEFAULT 0,
  n INTEGER NOT NULL DEFAULT 0,
  s INTEGER NOT NULL DEFAULT 0,
  g INTEGER NOT NULL DEFAULT 0,
  pl INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (d, country, ver)
);
CREATE TABLE IF NOT EXISTS stats_direct_tables (
  h INTEGER NOT NULL,
  nom TEXT NOT NULL,
  g INTEGER NOT NULL DEFAULT 0,
  m INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (h, nom)
);
-- stats_direct_noms : rubriques (sc), menus (mn) et fonctions (fn) du direct, par heure : le jour en cours apparaît dans toutes
-- les cartes sans attendre le lot du lendemain. Sans identifiant. Purge à 3 jours ; seul le jour UTC en cours est lu.
CREATE TABLE IF NOT EXISTS stats_direct_noms (
  h INTEGER NOT NULL,
  kind TEXT NOT NULL,
  nom TEXT NOT NULL,
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (h, kind, nom)
);

-- ─── Réseau des bornes vu par la console, et historique par jour (11/12/2026 ; migrations/2026-12-11-reseau-et-historique.sql) ───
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

-- Tables installées sur les bornes qui envoient des statistiques (option « tables », migrations/2026-12-16-tables-installees.sql).
-- stats_parc_envois : la liste brute du jour, une ligne par borne et par jour UTC. k : clé tirée au hasard par la borne
-- chaque jour (jamais la même d'un jour à l'autre, aucun identifiant durable) ; un renvoi le même jour remplace la ligne,
-- la borne compte une fois. l : JSON [[identifiant VPS, fichier VPS, version] ou [empreinte SHA-256, titre], …] (une table
-- reconnue par VPS, sinon l'empreinte de son fichier et un titre nettoyé tiré du nom). Agrégée par le cron une fois le jour
-- fini puis effacée ; plafond de 2 jours quoi qu'il arrive.
CREATE TABLE IF NOT EXISTS stats_parc_envois (
  d TEXT NOT NULL,
  k TEXT NOT NULL,
  l TEXT NOT NULL,
  PRIMARY KEY (d, k)
);
-- Agrégats par jour UTC, sans identifiant, gardés 25 mois : bornes qui ont envoyé leur liste (le dénominateur), bornes
-- qui ont chaque table (identifiant VPS), et chaque fichier et version d'une table.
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
-- Tables hors catalogue VPS (migrations/2026-12-16-tables-hors-vps.sql) : bornes qui ont chaque fichier (empreinte SHA-256)
-- ce jour-là. titre : celui qu'au moins 3 bornes ont envoyé pour ce fichier ce jour-là, sinon '' (un nom de fichier
-- personnel n'est jamais gardé). Gardés 25 mois, comme les autres agrégats.
CREATE TABLE IF NOT EXISTS stats_parc_fichiers (
  d TEXT NOT NULL,
  empreinte TEXT NOT NULL,
  titre TEXT NOT NULL,
  n INTEGER NOT NULL,
  PRIMARY KEY (d, empreinte)
) WITHOUT ROWID;

-- Accusé d'archivage des statistiques en direct par le VPS (migrations/2026-12-15-archive-stats.sql) : jusqu'où (minute epoch,
-- fin exclue) le détail est archivé. purgeStats ne l'efface que jusque-là, plafond de 7 jours quoi qu'il arrive.
CREATE TABLE IF NOT EXISTS stats_archive_accuse (
  cle TEXT PRIMARY KEY,
  jusqua INTEGER NOT NULL,
  at INTEGER NOT NULL
) WITHOUT ROWID;

-- ─── Catalogue des créateurs, phase 0 : avant-première sur invitation (migrations/2026-12-11-catalogue-avant-premiere.sql) ───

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

-- Index publié par canal (« avant-premiere » seulement, pour l'instant) : document signé, numéro croissant.
CREATE TABLE IF NOT EXISTS cat_index (
  canal TEXT NOT NULL,
  numero INTEGER NOT NULL,
  document TEXT NOT NULL,
  signature TEXT NOT NULL,
  at INTEGER NOT NULL,
  PRIMARY KEY (canal, numero)
);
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
-- Journal de l'administration : décisions et leur motif.
CREATE TABLE IF NOT EXISTS cat_journal (
  at INTEGER NOT NULL,
  action TEXT NOT NULL,
  cible TEXT NOT NULL,
  motif TEXT,
  signature TEXT
);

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

-- Galerie d'une création (catalogue-images.mjs) : les images de présentation, dont les octets sont dans le seau R2
-- IMAGES (clés g/<id> et g/<id>.m). `compte` NULL : le compte est effacé, le prochain sweep efface l'image.
CREATE TABLE IF NOT EXISTS cat_images (
  id TEXT PRIMARY KEY,
  compte TEXT,
  type TEXT NOT NULL,
  taille INTEGER NOT NULL,
  largeur INTEGER NOT NULL,
  hauteur INTEGER NOT NULL,
  sha256 TEXT NOT NULL,
  mini_taille INTEGER NOT NULL,
  mini_sha256 TEXT NOT NULL,
  mini_type TEXT NOT NULL,
  cree INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS cat_images_compte ON cat_images (compte, sha256);
-- Les créations qui montrent une image (une image peut servir plusieurs versions d'une création).
CREATE TABLE IF NOT EXISTS cat_images_oeuvres (
  image TEXT NOT NULL,
  oeuvre TEXT NOT NULL,
  PRIMARY KEY (image, oeuvre)
);
CREATE INDEX IF NOT EXISTS cat_images_oeuvres_oeuvre ON cat_images_oeuvres (oeuvre);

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

-- Lien de soutien d'un créateur (§ 14, point 9) : https de son choix, jamais rendu qu'à la console et à l'index signé. Absent : pas de lien.
CREATE TABLE IF NOT EXISTS cat_soutiens (
  compte TEXT PRIMARY KEY,
  lien TEXT NOT NULL,
  at INTEGER NOT NULL
);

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
-- La ligue (ligue.mjs) : saisons et leur réservoir de tables, inscrits, semaines tirées, votes,
-- meilleurs scores (`held` = 1 : mis de côté, invraisemblable), résultats clos et signés.
CREATE TABLE IF NOT EXISTS ligue_saisons (id TEXT PRIMARY KEY, debut INTEGER NOT NULL, semaines INTEGER NOT NULL, reservoir TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS ligue_joueurs (saison TEXT NOT NULL, pk TEXT NOT NULL, id TEXT NOT NULL, name TEXT NOT NULL, country TEXT, at INTEGER NOT NULL, PRIMARY KEY (saison, pk));
CREATE TABLE IF NOT EXISTS ligue_semaines (saison TEXT NOT NULL, n INTEGER NOT NULL, tables TEXT NOT NULL, vote TEXT NOT NULL, PRIMARY KEY (saison, n));
CREATE TABLE IF NOT EXISTS ligue_votes (saison TEXT NOT NULL, n INTEGER NOT NULL, pk TEXT NOT NULL, board TEXT NOT NULL, PRIMARY KEY (saison, n, pk));
CREATE TABLE IF NOT EXISTS ligue_scores (saison TEXT NOT NULL, n INTEGER NOT NULL, pk TEXT NOT NULL, board TEXT NOT NULL, held INTEGER NOT NULL DEFAULT 0, score INTEGER NOT NULL, at TEXT NOT NULL, recu INTEGER NOT NULL, PRIMARY KEY (saison, n, pk, board, held));
CREATE TABLE IF NOT EXISTS ligue_resultats (saison TEXT NOT NULL, n INTEGER NOT NULL, body TEXT NOT NULL, sig TEXT NOT NULL, PRIMARY KEY (saison, n));
-- Demandes de l'ancienne adresse du Catalogue renvoyées au VPS (catalogue-renvoi.mjs), par jour : plus aucune pendant quatorze jours, le renvoi se retire.
CREATE TABLE IF NOT EXISTS renvois_catalogue (
  jour TEXT PRIMARY KEY,
  n INTEGER NOT NULL
);
-- Clés propres au service, tirées par lui à leur premier usage et jamais rendues. « meme-reseau » : la clé HMAC des
-- jetons du QR de la télécommande (meme-reseau.mjs), une seule écriture pour toute la vie du service.
CREATE TABLE IF NOT EXISTS cles_service (
  nom TEXT PRIMARY KEY,
  valeur TEXT NOT NULL
);
-- Adresse stable des téléphones (routes /api/b/<id>), jadis dans KV : une ligne par borne, `expire` en millisecondes
-- (60 jours après la dernière déclaration ; effacée par la tâche horaire). `vide` : la borne a retiré tous ses téléphones.
-- Le curseur du ménage du seau d'images (catalogue-images.mjs) est dans cles_service, nom « cat-images-curseur ».
CREATE TABLE IF NOT EXISTS adresses_telephones (
  id TEXT PRIMARY KEY,
  b TEXT NOT NULL,
  s TEXT NOT NULL,
  vide INTEGER NOT NULL DEFAULT 0,
  expire INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS adresses_telephones_expire ON adresses_telephones (expire);
