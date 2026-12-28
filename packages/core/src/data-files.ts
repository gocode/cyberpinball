// Registre des fichiers de données : tout ce que Cyber Pinball écrit sous le dossier des données
// (<racine>\data, locations.ts), déclaré une fois avec sa portée.
//
// Portée « machine » : propre à la borne (écrans, commandes, son, DOF, LED, VR, caches, journaux),
// la même quel que soit le joueur. Portée « profil » : propre à un joueur (identité, amis, niveau,
// scores, collections, apparence de la roue). « mixte » : les deux dans le même fichier, chaque clé
// classée à part (medias.json, MENU_MEDIA_SCOPES). Le profil principal garde ses fichiers où ils
// sont ; ceux d'un autre profil auront la même arborescence sous son propre dossier.
//
// AJOUTER UN FICHIER : une ligne ici, avec sa portée ; test/registre-donnees.test.ts refuse un nom
// construit sur le dossier des données qui n'y est pas. Ce registre sert aussi à la sauvegarde
// (backup.ts), à la copie du compte (account.ts) et à sa suppression (app/src/account-delete.ts).

import * as path from 'node:path';
import type { BackupPart } from './backup';
import type { MenuMediaSettings } from './mediaview';

export type DataScope = 'machine' | 'profil' | 'mixte';

export interface DataEntry {
  /**
   * Chemin relatif au dossier des données, séparateur « / ». Un dossier finit par « / ». « * »
   * remplace une partie du nom.
   */
  path: string;
  scope: DataScope;
  /**
   * Partie d'une sauvegarde (backup.ts). Absent : jamais sauvegardé. Pour un dossier, vaut pour
   * les fichiers qu'il garde.
   */
  backup?: BackupPart;
  /** Entre dans le paquet du compte (account.ts : copie de secours et coffre). */
  inBundle?: true;
  /** Effacé par « Supprimer mon compte » et avant la reprise d'un autre compte (account-delete.ts). */
  erased?: true;
  /**
   * Effacé par « Supprimer mon compte » seulement : la reprise d'un compte en décide elle-même
   * (writeAccountBundle garde le niveau du même compte).
   */
  erasedOnDelete?: true;
  /**
   * Dossier dont chaque fichier se déclare à part (amis\, retours\) : sa portée ne suffit pas à
   * dire ce qu'on y pose. Les autres dossiers couvrent tout leur contenu.
   */
  strict?: true;
}

type Extra = Omit<DataEntry, 'path' | 'scope'>;
const machine = (path: string, extra: Extra = {}): DataEntry => ({ path, scope: 'machine', ...extra });
const profile = (path: string, extra: Extra = {}): DataEntry => ({ path, scope: 'profil', ...extra });

const CABINET: Extra = { backup: 'cabinet' };
const SETTINGS: Extra = { backup: 'settings' };
const FRIENDS: Extra = { backup: 'friends' };

export const DATA_ENTRIES: readonly DataEntry[] = [
  // ----- Borne : écrans, boutons, son, VPX -----
  machine('cabinet.json', CABINET),
  // Réglages des PuP-Packs et DMDDevice.ini gardés par mode de jeu, VR ou écrans (modeconfig.ts).
  machine('modes/', SETTINGS),
  machine('cabinet-v1.json', CABINET),
  machine('cabinet-avant-monnayeurs.json', CABINET),
  machine('cabinet-monnayeurs-credit2.json', CABINET),
  machine('vpx-owned.json', CABINET),
  machine('borne.json', CABINET),
  machine('boutons-precedents.json', SETTINGS),
  machine('orientation-ecrans.json'),
  machine('ecrans-simules-orientation.json', SETTINGS),
  machine('positions-dmd.json', SETTINGS),
  machine('dmd-roue.json', SETTINGS),
  machine('dmd-pinballfx.json', SETTINGS),
  machine('dmdserver.ini'),
  // Dernière partie à DMD sans client VPX au serveur du DMD (dmd-reel-partie.ts) : propre à la borne.
  machine('dmd-reel-partie.json'),
  // Journal des réparations du DMD (dmd-reparation.ts), pour revenir en arrière : chemins et registre de ce Windows, jamais sauvegardé.
  machine('reparations-dmd.json'),
  // Statistiques d'usage anonymes (statistiques.ts) : le journal des jours à envoyer, propre à la borne, jamais sauvegardé.
  machine('statistiques.json'),
  machine('reglages-windows.json', SETTINGS),
  machine('autres-vpx.json', SETTINGS),
  machine('vpx-essai.json', SETTINGS),
  machine('vpx-essai-memoire/'),
  // Constructions du VPX d'essai déjà remplacées par celle du manifeste (vpx-essai-migration.ts) : propre à la machine, c'est elle qui porte les constructions.
  machine('vpx-essai-migration.json'),
  machine('future-pinball.json', SETTINGS),
  machine('pinball-fx3.json', SETTINGS),
  machine('pinball-fx.json', SETTINGS),
  machine('pinball-fx-midnight.json', SETTINGS),
  machine('pinballfx3-orientation-prevenu'),
  machine('pinballfx3-frontons/'),
  machine('pinballfx3-fronton-partie/'),
  machine('pinballfx-pack/'),
  machine('qualite-vpx.json', SETTINGS),
  // Pré-réglage de VPX choisi ou appris par table (qualite-vpx-table.ts), et l'INI à part de la partie qui l'applique.
  machine('qualite-vpx-tables.json', SETTINGS),
  machine('partie-vpx/'),
  machine('volumes-relatifs.json', SETTINGS),
  machine('volumes-rom.json', SETTINGS),
  machine('volumes-sorties.json', SETTINGS),
  machine('volumes-sorties-a-rendre.json', SETTINGS),
  // Mixeur des sorties : le volume de Windows voulu pour chaque sortie (par configuration de borne), et les volumes de
  // Windows d'avant, notés tant que Cyber Pinball tourne pour les rendre à sa fermeture (app/src/mixeur-volumes.ts).
  machine('volumes-mixeur.json', SETTINGS),
  machine('volumes-windows-notes.json', SETTINGS),
  machine('son-direct.txt'),
  machine('score-direct.txt'),
  machine('audio-defaut-avant-jeu.json', SETTINGS),
  machine('registre-vp10-avant-jeu.json', SETTINGS),
  machine('inspector-solo.json', SETTINGS),
  machine('tour-par-tour.json'),
  machine('barres-des-taches-masquees'),
  machine('dof-evenements.json', SETTINGS),
  machine('led-mx/', SETTINGS),
  machine('led-animations.json', SETTINGS),
  machine('led-roms.json', SETTINGS),
  machine('vr/'),
  machine('anaglyphe/'),
  machine('vision3d/'),
  machine('cadrage-historique.json', SETTINGS),
  machine('cadrage-vue-perso.json', SETTINGS),
  machine('cadrage-origine-rattrapage.json', SETTINGS),
  machine('vpx-classique-pov/'),
  machine('scoreview/'),
  machine('regles-en-partie.json', SETTINGS),
  machine('enregistrement.json', SETTINGS),
  machine('enregistrement/'),
  machine('enregistrements/', { backup: 'vpx' }),
  machine('modenuit.json', SETTINGS),
  machine('debogage.json', SETTINGS),

  // ----- Borne : Windows, mode dédié, mises à jour, sauvegardes -----
  machine('borne-dediee/'),
  machine('relance-start/'),
  machine('defender.json', SETTINGS),
  machine('mise-a-jour.json'),
  machine('mise-a-jour-echecs.json'),
  machine('preversions.json', SETTINGS),
  machine('migration-vpx-gere.json', SETTINGS),
  machine('reprise-sauvegardes.json', SETTINGS),
  machine('releve-demarrage.json', SETTINGS),
  machine('backups/'),
  machine('sauvegardes/'),
  machine('sauvegardes.json'),
  machine('sauvegardes-empreintes.json'),
  machine('restauration/'),
  machine('restauration-derniere.json'),
  machine('secours/'),

  // ----- Borne : bibliothèque, téléchargements, jeux -----
  machine('telechargements.json'),
  machine('telechargements-recus.json'),
  machine('acquisition.json', SETTINGS),
  machine('mediadb.json', SETTINGS),
  machine('mises-a-jour-tables.json', SETTINGS),
  machine('empreintes-tables.json'),
  machine('mises-en-route-rom.json', SETTINGS),
  machine('fiches-demandees.json', SETTINGS),
  machine('fiches-remarques.json', SETTINGS),
  machine('fiches-releve.json', SETTINGS),
  machine('jeux.json', SETTINGS),
  machine('jeux-images/'),
  machine('Jeux/'),
  machine('emulateurs.json', SETTINGS),
  machine('emulators/'),
  machine('unspike.json', SETTINGS),
  machine('unspike-ecran.json'),
  machine('unspike-reglages.json'),
  machine('unspike-preparation.json'),
  // Réglages de VPinballX.ini posés pour une partie et remis ensuite (partie-ini.ts : VPMU, plugin DOF coupé).
  machine('partie-ini.json'),
  // VPMU (vpmu-partie.ts) : machines Stern réglées et leur NVRAM d'origine.
  machine('vpmu/'),
  machine('applications-icones/'),
  machine('Musique/'),
  machine('Rythme/'),
  machine('juke-box/'),
  machine('plugins/'),
  machine('plugins-reglages/'),
  machine('parcours.json', SETTINGS),

  // ----- Borne : la liste des profils ; chacun des ajoutés a son dossier (profiles.ts) -----
  machine('profils.json', SETTINGS),
  // Les joueurs de la dernière partie à plusieurs sur cette borne (local-players.ts).
  machine('joueurs-locaux.json', SETTINGS),
  // Les scores d'une partie à plusieurs qui attendent que ses joueurs soient fixés (local-publish.ts).
  machine('scores-a-publier.json'),
  // Même arborescence que le dossier des données, pour les seuls fichiers « profil » du joueur.
  // Sauvegardé fichier par fichier, selon l'entrée de chacun (backup.ts).
  profile('profils/'),

  // ----- Borne : accès, textes, mémoire des écrans -----
  machine('telephones.json', SETTINGS),
  // Passage d'une photo envoyée du téléphone pour un rapport (report-captures.ts) : lue puis effacée aussitôt.
  machine('photos-rapport/'),
  machine('conditions.json', SETTINGS),
  machine('mode-invite.json', SETTINGS),
  // Les sorties laissées à l'invité : quitter, éteindre, redémarrer (guest-exits.ts).
  machine('invite-sorties.json', SETTINGS),
  machine('controle-parental.json', SETTINGS),
  machine('language.json', SETTINGS),
  machine('format-heure.json', SETTINGS),
  // Dernière entrée choisie du Menu système : plus écrite depuis le 13/12/2026 (il s'ouvre toujours sur « Tables »),
  // gardée ici pour les bornes qui l'ont encore.
  machine('menu-systeme.json', SETTINGS),
  // Relu une fois par didacticiel.ts, plus écrit depuis le 27/12/2026.
  machine('astuce-reglages-partie.json', SETTINGS),
  machine('didacticiels.json', SETTINGS),

  // ----- Borne : caches, journaux, brouillons -----
  machine('cache/'),
  machine('cache-info-tables.json'),
  machine('video-logiciel.json'), // décodage vidéo logiciel noté par la borne dont le décodeur matériel se bloque
  machine('amis/verdicts-medias.json'),
  machine('adblock/'),
  machine('logs/'),
  // Cyber Pup (app/src/cyberpup-launch.ts) : son journal et les appels de la table, dernière partie seulement.
  machine('cyberpup/'),
  machine('rapports/'),
  machine('staging/'),
  machine('tmp/'),
  machine('trash/'),
  machine('sandbox/'),
  machine('sans-racine/'),
  machine('reseau-simule/'),
  machine('edge-youtube/'),
  machine('edge-apps/'),
  // Tables a confirmer (a-confirmer.ts) : les questions de l'import en masse gardees pour plus tard.
  machine('a-confirmer.json'),
  machine('a-verifier.json'),
  machine('import-journal/'),
  machine('import-journal/etat.json'),
  machine('import-journal/travail.json'),
  machine('import-suite/'),
  machine('import-suite/suite.json'),
  machine('import-suite/etat.json'),

  // ----- Les deux portées -----
  { path: 'medias.json', scope: 'mixte', backup: 'settings' },

  // ----- Joueur : identité et compte -----
  profile('social.json', { ...FRIENDS, inBundle: true, erased: true }),
  profile('compte.json', { ...SETTINGS, inBundle: true, erased: true }),
  // Le dossier entier s'efface ; seul l'avatar du joueur entre dans le paquet.
  profile('avatars/', { ...FRIENDS, inBundle: true, erased: true }),
  profile('classements.json', { ...SETTINGS, erased: true }),
  // L'état de la ligue et les scores en attente d'envoi : propres au joueur, effacés avec lui.
  profile('ligue.json', { ...SETTINGS, erased: true }),
  profile('restrictions-enfant.json', SETTINGS),

  // ----- Joueur : amis\ -----
  profile('amis/', { ...FRIENDS, strict: true }),
  profile('amis/niveau.json', { ...FRIENDS, inBundle: true, erasedOnDelete: true }),
  profile('amis/messagerie.json', { ...FRIENDS, erased: true }),
  profile('amis/salons.json', { ...FRIENDS, erased: true }),
  profile('amis/profils.json', { ...FRIENDS, erased: true }),
  profile('amis/records.json', { ...FRIENDS, erased: true }),
  profile('amis/parties.json', { ...FRIENDS, erased: true }),
  // Mes salons, les personnes que j'ai invitées, mes défis et mes parties du jour portent ma clé : ils partent avec le compte.
  profile('amis/groupes.json', { ...FRIENDS, erased: true }),
  profile('amis/invitations.json', { ...FRIENDS, erased: true }),
  profile('amis/moderation.json', FRIENDS),
  profile('amis/oublis.json', FRIENDS),
  profile('amis/defis.json', { ...FRIENDS, erased: true }),
  profile('amis/parties-du-jour.json', { ...FRIENDS, erased: true }),
  profile('amis/empreintes.json', FRIENDS),
  profile('amis/scripts-empreintes.json', FRIENDS),
  profile('amis/scores-en-partie.json', FRIENDS),
  profile('amis/notifications-en-partie.json', FRIENDS),
  // Ce qu'un ami a envoyé : se redemande, jamais sauvegardé.
  profile('amis/recus/'),
  profile('amis/tables/'),
  // Ancien emplacement du niveau, écrit par la reprise d'un compte jusqu'à la version 0.2.6 :
  // repris dans amis\ au démarrage (levels.ts, adoptOrphanLevels).
  profile('niveau.json', { ...SETTINGS, erasedOnDelete: true }),

  // ----- Joueur : jeu, roue, contributions -----
  profile('scores.json', { backup: 'scores' }),
  // Retrait des faux scores des afficheurs (segscore-purge.ts) : copie d'avant, et marque « fait une fois ».
  profile('scores.json.avant-faux-scores'),
  machine('purge-faux-scores.json'),
  // Favoris, parties et temps de jeu d'un profil ajouté (profile-stats.ts) ; le principal les a dans les .info.
  profile('stats-tables.json', { backup: 'scores' }),
  // Image choisie pour la tuile d'un profil (profile-admin.ts).
  profile('portraits/', SETTINGS),
  profile('tableau-des-scores.json', SETTINGS),
  profile('activite.json', SETTINGS),
  profile('collections.json', SETTINGS),
  profile('juke-box.json', SETTINGS),
  profile('applications.json', SETTINGS),
  profile('rythme.json', SETTINGS),
  profile('table-surprise.json', SETTINGS),
  profile('catalogue-filtres.json', SETTINGS),
  profile('nouveautes.json', SETTINGS),
  // Le souhait d'être prévenu à l'ouverture du Catalogue des créateurs (app/src/catalogue-attente.ts).
  profile('catalogue.json', SETTINGS),
  // L'invitation à l'avant-première du Catalogue et son index (app/src/creator-catalog.ts) : ils suivent la clé du profil.
  profile('catalogue-avant-premiere.json', { ...SETTINGS, erased: true }),
  // La création en cours de description (app/src/creator-work-menu.ts) ; les parties reçues d'une création
  // installée (creator-install.ts) et les aperçus gardés (creator-previews.ts).
  profile('catalogue-brouillon.json', { ...SETTINGS, erased: true }),
  profile('catalogue-recu/'),
  // Les empreintes des fichiers déjà installés, relues seulement s'ils changent (app/src/creator-recognition.ts).
  profile('catalogue-empreintes.json'),
  profile('catalogue-apercus/'),
  // Les images de la galerie des créations, gardées sur le PC invité (creator-gallery-images.ts) : l'identifiant est immuable.
  profile('catalogue-galerie/'),
  // Les vidéos d'aperçu du Catalogue, gardées sous leur empreinte après vérification (creator-videos.ts).
  profile('catalogue-videos/'),
  profile('retours.json', SETTINGS),
  profile('retours-fils.json', SETTINGS),
  profile('retours/', { strict: true }),
  profile('retours/contributions.json'),
  profile('retours/attente/'),
  profile('retours/envoyes/'),
];

const isDir = (e: DataEntry): boolean => e.path.endsWith('/');
const bare = (p: string): string => p.replace(/\/$/, '').toLowerCase();
const matches = (pattern: string, name: string): boolean =>
  new RegExp(`^${pattern.split('*').map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('[^/]*')}$`, 'i').test(name);

/** L'entrée déclarée la plus proche : le chemin lui-même, sinon un dossier qui le contient. */
export function nearestDataEntry(rel: string): { entry: DataEntry; exact: boolean } | undefined {
  const parts = rel.replace(/\\/g, '/').replace(/\/+$/, '').split('/');
  for (let n = parts.length; n > 0; n--) {
    const name = parts.slice(0, n).join('/');
    const entry = DATA_ENTRIES.find((e) => (n === parts.length || isDir(e)) && matches(bare(e.path), name));
    if (entry) return { entry, exact: n === parts.length };
  }
  return undefined;
}

/**
 * L'entrée qui couvre ce chemin (relatif au dossier des données, « / ») : le fichier ou le dossier
 * lui-même, sinon le plus proche dossier déclaré qui couvre son contenu. undefined : non déclaré.
 */
export function dataEntryOf(rel: string): DataEntry | undefined {
  const found = nearestDataEntry(rel);
  return found && (found.exact || !found.entry.strict) ? found.entry : undefined;
}

/** Chemins complets des entrées retenues, sous ce dossier de données. */
export function dataPaths(dataDir: string, keep: (e: DataEntry) => boolean): string[] {
  // registre-donnees : ignoré — chemins tirés du registre lui-même
  return DATA_ENTRIES.filter(keep).map((e) => path.join(dataDir, ...bare(e.path).split('/')));
}

/** Portée de chaque réglage de medias.json : le type exige qu'aucune clé ne manque. */
export const MENU_MEDIA_SCOPES: Readonly<Record<keyof MenuMediaSettings, 'machine' | 'profil'>> = {
  // La borne : volumes, mode attente, horaires, mode nuit, DMD, performances, sorties du son.
  game: 'machine',
  musicVolume: 'machine',
  videoVolume: 'machine',
  launchVolume: 'machine',
  uiSoundsVolume: 'machine',
  attractDelay: 'machine',
  attractInterval: 'machine',
  attractSound: 'machine',
  attractCredits: 'machine',
  downloadQuality: 'machine',
  dmd: 'machine',
  dmdColor: 'machine',
  fullDmdBackdrop: 'machine',
  frontGrille: 'machine',
  jukeboxAudio: 'machine',
  hours: 'machine',
  nightMode: 'machine',
  // L'ouverture se joue avant qu'un joueur soit choisi.
  intro: 'machine',
  // Le joueur : sa roue, son style, ce qu'il entend et ce qu'on lui signale.
  music: 'profil',
  uiSounds: 'profil',
  cinema: 'profil',
  menuLayout: 'profil',
  tableOrder: 'profil',
  startTable: 'profil',
  wheelStart: 'profil',
  wheelMotion: 'profil',
  wheelScores: 'profil',
  tableColor: 'profil',
  jukebox: 'profil',
  applications: 'profil',
  games: 'profil',
  community: 'profil',
  arena: 'profil',
  catalogue: 'profil',
  collectionsMedallion: 'profil',
  medallionOrder: 'profil',
  medallionOrderVersion: 'profil',
  jukeboxVisualizer: 'profil',
  notices: 'profil',
};
