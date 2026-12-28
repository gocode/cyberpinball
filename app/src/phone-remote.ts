// Le téléphone comme télécommande de la borne (packages/core/src/remote.ts pour l'appairage, le
// chiffrement et la lecture des messages). La borne sert sur le réseau local la page du téléphone
// (app/renderer/telephone/*) et sa liaison WebSocket tant qu'un QR code est affiché ou qu'un
// téléphone est là. Trois endroits montrent le QR (RemoteSurface) : le bandeau du navigateur intégré
// « Récupérer », l'écran Menu système > Ma borne > Télécommande du téléphone, et le clavier à l'écran ;
// puis le téléphone à accepter, puis celui qui pilote.
//
// Ce que pilote le téléphone dépend de ce que la borne montre (RemoteMode) : la page du site quand
// « Récupérer » est ouvert (browser), le menu sinon (menu : ses boutons, son clavier à l'écran,
// l'envoi d'un fichier vers le dossier d'import), rien pendant une partie (game). La liaison vit tant
// que Cyber Pinball tourne ; elle se coupe quand le téléphone se déconnecte, qu'on le déconnecte à la
// borne, après REMOTE_IDLE_MS sans geste au menu, ou à la fermeture (close).
//
// Au navigateur :
// le téléphone pilote la fenêtre entière : la page du site (la vue sous le bandeau) et le bandeau
// lui-même (moteurs de recherche, champ de recherche, boutons : essai réel du 06/11/2026, on ne
// pouvait pas passer de Web à Images). Ses gestes y sont injectés comme ceux d'une souris et d'un
// clavier (sendInputEvent ; le texte en caractères, jamais insertText : page-input.ts), là où est
// le pointeur. Le pointeur est dessiné dans une fenêtre transparente posée sur toute la fenêtre,
// que les clics traversent (remote-pointer.ts) :
// il y glisse en douceur d'une position à la suivante, même quand le Wi-Fi livre les gestes par
// paquets. Le pointeur de Windows, lui, ne bouge pas. Un téléphone accepté n'accepte personne :
// tant qu'il pilote, un autre téléphone est refusé d'office (« un autre téléphone pilote »), le
// bandeau n'a alors ni Accepter ni Refuser. Jamais une touche qui fermerait la fenêtre (Échap). Le
// texte d'un champ est repris au téléphone pour y être modifié, jamais celui d'un mot de passe ni
// d'un champ secret (REMOTE_FOCUS_PROBE). C'est l'utilisateur qui tape.
//
// Au menu : les boutons passent par le chemin des touches de la borne (frontend.ts, remoteButton),
// portes du mode invité comprises ; le texte remplace celui du clavier à l'écran ; un fichier arrive
// en morceaux scellés (POST /envoi), écrit à part (.envoi-*.part) puis renommé dans le dossier
// d'import, jamais ailleurs, 2 Go au plus, place vérifiée.
//
// Réseau : en usage normal, l'écoute porte sur toutes les cartes, mais ne
// répond qu'aux adresses du réseau local (isLocalNetworkAddress), et seulement si la règle du
// pare-feu de Windows de Cyber Pinball est posée : elle vise CyberPinball.exe pour tous les ports
// (firewall.ts), le serveur, dans le même processus, en profite sans règle de plus ni invite. Sans
// elle, rien n'écoute (Windows afficherait son invite, que personne ne peut valider à la borne, et
// poserait des règles bloquantes qui couperaient aussi le réseau des amis) : le bloc reste visible,
// grisé avec la raison. Pendant un essai (réseau simulé ou coupé) :
// 127.0.0.1 seulement. Sans QR affiché ni téléphone, tout s'arrête : écoute, liaison, clés.
//
// Accès direct (11/11/2026, remote-menus.ts) : au menu, le téléphone reçoit l'écran affiché et ses
// entrées (« entries », puis « cursor » quand seul le choix bouge) et tous les menus rangés comme le
// menu système (« menus »). Il renvoie le rang d'une entrée et la version de l'écran (« pick »), ou
// l'identifiant d'un menu (« open ») : le menu (frontend.ts) vérifie tout, portes du mode invité
// comprises. Pendant une partie, seulement les réglages en partie.
//
// Classements (11/11/2026, remote-ranks.ts) : dans la vue Scores, le téléphone demande le tableau
// d'une table (« ranks » : un rang de la liste envoyée, une portée, une période) ; la borne envoie la
// liste de ses tables (« ranks-tables »), puis le tableau (« ranks »), et de nouveau quand il change,
// au menu comme pendant une partie, tant que la vue est ouverte (« ranks-off » à sa sortie). Les
// pastilles des joueurs sont servies par la borne sous un jeton (/avatars/…), les drapeaux sous
// /drapeaux/<code>.svg : la page ne joint jamais d'autre hôte.
//
// Téléphone gardé (10/11/2026) : accepté une fois, il revient sans QR ni acceptation (remote-kept.ts).
// Tant que la borne en garde un, elle écoute en continu, au menu comme en partie, sur REMOTE_PORT
// (fixe : le téléphone range sa clé par adresse et port), mais ne répond qu'à ses clés : un téléphone
// inconnu lit toujours le QR et attend d'être accepté. Le dernier venu prend la main ; l'autre
// l'apprend (« Un autre téléphone a pris la main ») et ne se reconnecte pas tout seul.

import * as fs from 'node:fs';
import * as http from 'node:http';
import * as os from 'node:os';
import * as path from 'node:path';
import * as crypto from 'node:crypto';
import type { BrowserWindow, WebContents, WebContentsView } from 'electron';
import { remoteTargetEvents } from './remote-target-events';
import {
  acceptWebSocket,
  cleanUploadName,
  createRemotePairing,
  formatSize,
  freeUploadName,
  openRemoteBytes,
  REMOTE_CHUNK,
  REMOTE_IDLE_MS,
  REMOTE_UPLOAD_IDLE_MS,
  REMOTE_UPLOAD_MAX,
  REMOTE_UPLOAD_SPARE,
  renameWithRetryAsync,
  uploadAad,
  isLocalNetworkAddress,
  keptFingerprint,
  keptNameProof,
  REMOTE_NAME_PATH,
  followLinks,
  language,
  localeOf,
  messagesOf,
  movePointer,
  openRemote,
  parsePhoneMessage,
  lanCandidates,
  pickLanAddress,
  remoteEntries,
  remoteEntriesShape,
  readRemoteField,
  REMOTE_CHALLENGE_BYTES,
  REMOTE_FOCUS_PROBE,
  REMOTE_MAX_FRAME,
  REMOTE_PORT,
  remoteUrl,
  sealRemote,
  smoothSpeed,
  socialNetMode,
  t,
  toBase64Url,
  fromBase64Url,
  wheelFor,
  type AvatarView,
  type FirewallState,
  type JukeboxPlayerView,
  type RemoteJukeboxOp,
  type RemoteVolumeCommand,
  type RemoteGroupAct,
  type RemoteInstantAct,
  type RemotePage,
  REMOTE_NEWS_IMAGE,
  mediaPathFromUrl,
  type KeptPhone,
  type KeptPhones,
  type RemoteNameFacts,
  type RemotePhoneNameResult,
  type PhoneMessage,
  type RemoteField,
  type RemoteButton,
  type RemoteCollections,
  type RemoteEntries,
  type RemoteEntry,
  type RemoteMenus,
  type RemoteNav,
  type RemotePairing,
  type RankingScope,
  type ScorePeriod,
  type WebSocketLink,
  readWholeFile,
} from '@cyberpinball/core';
import { settleWithin, typeChars } from './page-input';
import { placeSmallPointer, pointerWindow, SMALL_TIP } from './remote-pointer';
import { qrRows } from './remote-qr';
import type { MdnsResponder } from './mdns-responder';
import type { PhoneRelay } from './phone-relay';
import type { PhoneSameNetwork } from './phone-same-network';
import { createRemoteImages, REMOTE_IMAGE_PATH, type RemoteImage } from './remote-images';
import { remoteAvatar, type RemoteRanks } from './remote-ranks';
import type { RemoteLevel } from './level-menu';
import type { RemoteActivity } from './activity-menu';
import type { RemotePageView } from './phone-pages';
import { journalIncident } from './uncaught';
import type { RemoteVolumeState } from './cabinet-volume';
import { createPhoneMirror, type MirrorShot } from './phone-mirror';
import { createExternalFieldReader, type ExternalFieldReader } from './external-field';
import { cleanAddress, cleanText, createRemoteDiagnostic, type RemoteRefusal } from './phone-remote-diagnostic';

/** Où écouter : le réseau local réel, 127.0.0.1 seulement (essais), ou nulle part (réseau coupé). */
export type PhoneRemoteMode = 'lan' | 'loopback' | 'off';

/**
 * Le mode d'après celui du réseau des bornes (socialNetMode) : réseau réel en usage normal ;
 * 127.0.0.1 pendant un essai (réseau simulé, ou essai sans opérateur) ; rien quand le réseau a
 * été coupé exprès (CYBERPINBALL_RESEAU=non).
 */
export function phoneRemoteMode(env: NodeJS.ProcessEnv): PhoneRemoteMode {
  const asked = env.CYBERPINBALL_RESEAU?.toLowerCase();
  if (asked === 'non' || asked === 'off') return 'off';
  return socialNetMode(env) === 'public' ? 'lan' : 'loopback';
}

/** Écoute : toutes les cartes sur le réseau local réel, la machine seule pendant un essai. */
export function remoteListenHost(mode: 'lan' | 'loopback'): string {
  return mode === 'lan' ? '0.0.0.0' : '127.0.0.1';
}

/** Le bloc du bandeau : ce que acquire.js affiche (showRemote). */
export type RemoteBar =
  /** `help` : 90 s sans requête d'un téléphone, `line` est l'aide (même Wi-Fi, pas de 4G…) mise en avant. */
  | { phase: 'offer'; qr: string[]; url: string; title: string; line: string; help?: true }
  | { phase: 'pending'; code: string; title: string; line: string }
  | { phase: 'paired'; title: string; line: string }
  | { phase: 'off'; title: string; line: string };

/** Ce que pilote le téléphone : la page du navigateur intégré, le menu, ou rien (une partie). */
export type RemoteMode = 'browser' | 'menu' | 'game';

/** Où le QR code est affiché : bandeau de « Récupérer », écran de la télécommande, clavier à l'écran. */
export type RemoteSurface = 'browser' | 'menu' | 'keyboard';

/**
 * Le clavier à l'écran du menu, tel que le téléphone le remplit : un nom, une recherche, ou un mot
 * de passe (`password`, masqué au téléphone comme à la borne, un œil pour le lire).
 */
export interface MenuField {
  /** Change à chaque ouverture du clavier : le téléphone repart alors du texte de la borne. */
  id: number;
  kind: 'text' | 'number' | 'password';
  label: string;
  value: string;
}

/** Une entrée de l'écran montré au téléphone, ce qu'elle fait quand on la touche (absent : rien), et quand on la choisit sans l'activer. */
export type MenuEntry = RemoteEntry & { pick?: () => void; focus?: () => void };

/**
 * L'écran montré au téléphone (remote-menus.ts), ses entrées avec ce qu'elles font. Les images d'une
 * table (`art`) arrivent en adresses du protocole des médias : la télécommande les met sous jeton.
 * Les collections du menu des tables, chacune avec ce qu'elle fait quand on la choisit.
 */
export type MenuEntries = Omit<RemoteEntries, 'items' | 'collections'> & {
  items: MenuEntry[];
  collections?: Omit<RemoteCollections, 'items'> & { items: (RemoteCollections['items'][number] & { pick?: () => void })[] };
};

/**
 * La messagerie montrée au téléphone pendant une partie (chat-menu.ts) : le fil d'un ami (ses
 * derniers messages), les réactions et les phrases rapides. Le téléphone écrit sans toucher aux
 * boutons, qui restent à VPX.
 */
export interface RemoteChat {
  key: string;
  name: string;
  lines: { id: string; text: string; out: boolean; time: string; note?: string }[];
  /** « En train d'écrire » (typing.ts) : les pseudos de qui écrit en ce moment. */
  typing?: string[];
  reactions: { id: string; label: string }[];
  phrases: string[];
}

/** Une conversation de la rubrique Communauté (chat-menu.ts, remoteCommunity) : un ami, ou un ancien ami dont le fil reste lisible. */
export interface RemoteCommunityRow {
  /** Clé publique de l'ami (comme le fil de la partie) : de quoi lui écrire, jamais un chemin. */
  key: string;
  name: string;
  avatar: AvatarView;
  /** « En ligne · Dans le menu des tables », « En partie : … », « Vu il y a… ». */
  presence: string;
  state: 'online' | 'playing' | 'offline' | 'gone';
  /** Le dernier message (« Vous : … »), ou « Pas encore de message ». */
  last: string;
  when?: string;
  unread?: number;
  /** Refus, messages en attente, ancien ami. */
  note?: string;
  /** Un groupe (groups-menu.ts) : sa clé est « g: » et son identifiant ; il n'est pas dans « Joueurs ». */
  group?: true;
}

/** Le salon montré au téléphone : à l'ancienne, une ligne par message ; pourquoi on ne peut pas écrire. */
export interface RemoteRoom {
  /** Son identifiant (« monde », « pays-FR »), pour les gestes sur ses lignes. */
  room: string;
  name: string;
  /** Au-delà de cinq présents seulement (shownCrowd) : un salon presque vide ne se chiffre pas. */
  present?: number;
  /**
   * Chaque ligne : son identifiant et la clé de son auteur (son profil, les gestes), ses réactions en
   * pastilles (« 👍 2 · 😆 1 ») et la mienne ; masquée par la modération : `masked`, sans son texte.
   */
  lines: { id?: string; key?: string; time: string; nick?: string; hue?: number; text: string; kind: 'line' | 'me' | 'mention' | 'own' | 'sys' | 'masked'; reacts?: string; mine?: string; friend?: boolean }[];
  /** Les salons à choisir en tête (le mien, Monde, ceux où l'on parle), et les pays pour « Autres pays… ». */
  rooms?: { room: string; name: string; present?: number }[];
  countries?: string[];
  /** Les réactions et les raisons d'un signalement, dans la langue de la borne. */
  reactions?: { id: string; label: string }[];
  reasons?: { id: string; label: string }[];
  /** Le constat du dernier geste fait au téléphone (« Signalement envoyé aux modérateurs »). */
  notice?: { text: string; tone: 'ok' | 'warning' };
  phrases: string[];
  /** On ne peut pas écrire (règles à accepter à la borne, salons désactivés…) : pourquoi. */
  blocked?: string;
  /** « En train d'écrire » (typing.ts) : les pseudos de qui écrit en ce moment. */
  typing?: string[];
}

/** Le fil d'un ami ouvert au téléphone : jours, évènements de l'ami et messages, comme à la borne. */
export interface RemoteThread {
  key: string;
  name: string;
  avatar: AvatarView;
  presence: string;
  state: RemoteCommunityRow['state'];
  /** Ce qui arrive à ce qu'on écrit (en ligne, hors ligne, refus) : la ligne d'état du fil. */
  status: { text: string; detail?: string; tone: 'ok' | 'info' | 'warning' };
  /** On ne peut pas écrire : pourquoi (partage coupé, ancien ami…). */
  blocked?: string;
  /** « En train d'écrire » (typing.ts) : les pseudos de qui écrit en ce moment. */
  typing?: string[];
  /**
   * Chaque ligne ; dans un groupe, `author` : le pseudo de l'auteur d'un message reçu, au-dessus de sa bulle.
   * `quote` : la citation d'une réponse, en tête de la bulle (messages-citations.ts) ; `missing`, la mention
   * discrète d'un original disparu.
   */
  items: ({ kind: 'day'; text: string } | { kind: 'event'; text: string; time: string } | { kind: 'line'; id: string; text: string; out: boolean; meta: string; bubble: 'in' | 'out' | 'pending' | 'expired'; chips?: string[]; author?: string; quote?: { name: string; text: string; missing?: string } })[];
  reactions: { id: string; label: string }[];
  phrases: string[];
  /** Un groupe : sa table de la semaine et son classement en tête du fil, et son menu ⋮ (groups-menu.ts). */
  group?: RemoteGroupHead;
}

/** Ce qu'une ligne du téléphone dit d'un joueur : sa clé (son profil), son pseudo, son drapeau et un détail. */
export interface RemoteMember {
  key: string;
  name: string;
  flag?: string;
  detail: string;
  /** C'est moi. */
  me?: true;
}

/** Un groupe ouvert au téléphone, en plus de son fil (groups-menu.ts, remote). */
export interface RemoteGroupHead {
  g: string;
  /** La table de la semaine : « Jouer » la lance à la borne ; absente de la borne, grisé avec sa raison. */
  week?: { title: string; detail: string; reason?: string };
  /** Pas de table de la semaine : ce qu'il faut pour en avoir une. */
  noWeek?: string;
  /** Le classement du groupe sur la table de la semaine. */
  ranking: { rank: number; name: string; flag?: string; score: string; me?: true }[];
  /** Personne n'a encore de score : pourquoi. */
  rankingEmpty?: string;
  /** Menu ⋮ : les membres (leur profil), les amis à inviter (ou pourquoi personne), les notifications, quitter. */
  members: RemoteMember[];
  invitable: RemoteMember[];
  inviteReason?: string;
  muted: boolean;
  leave: string;
}

/** Les groupes au téléphone (groups-menu.ts, remoteGroups) : créer, les invitations reçues, les groupes publics. */
export interface RemoteGroups {
  /** Rien n'est possible (partage coupé) : pourquoi. */
  blocked?: string;
  /** « Créer un groupe » s'ouvre à la borne ; grisé avec sa raison. */
  create: { detail: string; reason?: string };
  invitations: { g: string; name: string; avatar: AvatarView; detail: string; reason?: string }[];
  /** L'annuaire, et mes groupes publics (« Déjà membre ») ; `preview` : ce que dit l'aperçu. */
  publics: { g: string; name: string; detail: string; avatars: AvatarView[]; member?: true; reason?: string; preview: string[] }[];
  /** Le constat du dernier geste fait au téléphone (« Bienvenue dans … », « 1 invitation envoyée »). */
  notice?: { text: string; tone: 'ok' | 'warning' };
}

/** Les parties en direct au téléphone (instant-menu.ts, remote), en tête de « Joueurs ». */
export interface RemoteInstant {
  /** Rien n'est possible (partage coupé, réseau en connexion) : pourquoi. */
  blocked?: string;
  /** Les parties ouvertes par d'autres : « Rejoindre », ou grisé avec sa raison (autre version de la table). */
  games: { id: string; title: string; detail: string; avatars: AvatarView[]; free: string; join?: true; reason?: string }[];
  /** Ouvrir une partie : la table choisie à la borne par défaut, les autres pour « Changer » (sur demande) ; grisé avec sa raison. */
  open?: { reason?: string; table?: { ref: string; title: string }; tables?: { ref: string; title: string }[]; min: number; max: number; text: string };
  /** Ma partie ouverte, en attente : les places, l'heure de fermeture, inviter des amis, l'annuler (ou la quitter). */
  mine?: { title: string; detail: string; seats: { name: string; avatar: AvatarView; me?: true }[]; max: number; status: string; closes: string; host: boolean; invitable: RemoteMember[]; inviteReason?: string; cancel: string; note: string };
}

/** La rubrique Communauté du téléphone : les conversations, le fil ouvert, ou pourquoi la messagerie est fermée. */
export interface RemoteCommunity {
  closed?: string;
  /** Messages non lus, pour la pastille de l'onglet. */
  unread: number;
  rows: RemoteCommunityRow[];
  thread?: RemoteThread;
  /** Le salon par pays montré au téléphone (rooms-menu.ts) : ses dernières lignes, ses présents, les phrases. */
  room?: RemoteRoom;
  /** Joueurs (community-menu.ts, remotePeople) : les demandes d'ami reçues, les filtres de la borne et les joueurs. */
  people?: RemotePeople;
  /** Le profil d'un joueur ouvert au téléphone (profile-open), tel que la borne le montre (phone-community.ts). */
  profile?: RemoteProfile;
  /** Groupes (groups-menu.ts) : créer, les invitations reçues, les groupes publics. */
  groups?: RemoteGroups;
  /** Parties en direct (instant-menu.ts) : celles des autres, en ouvrir une, la mienne. */
  instant?: RemoteInstant;
  /** Mon niveau en résumé, en tête des Scores (level-menu.ts). */
  level?: RemoteLevel;
  /** La page plein écran ouverte au téléphone (page-open) : Mon niveau, Mes badges, le barème. */
  page?: { kind: 'level' | 'badges' | 'rules'; view: RemotePageView };
  /** La cloche : les non-lus de l'Activité récente, et son journal quand la feuille est ouverte (activity-menu.ts). */
  activity?: RemoteActivity;
}

/** Un joueur de la liste « Joueurs », comme à la borne (Joueurs en ligne) : son drapeau, ce qu'il fait. */
export interface RemotePerson {
  key: string;
  name: string;
  avatar: AvatarView;
  /** L'image du drapeau (« drapeaux/fr.svg », ou celui de Cyber Pinball), servie par la borne. */
  flag: string;
  /** « En partie sur Neon Abyss · 2 tables en commun », « Vu il y a 3 h ». */
  detail: string;
  state: 'online' | 'playing' | 'offline';
}

/** La liste « Joueurs » : les demandes reçues, puis chaque filtre de la borne et ses groupes titrés. */
export interface RemotePeople {
  requests: { key: string; name: string; avatar: AvatarView; flag: string; detail: string }[];
  /** Les filtres (Tous, Mon pays, Sur mon réseau local, Mêmes tables) : le nombre, ou pourquoi il ne montre rien. */
  filters: { id: string; label: string; count?: string; disabled?: boolean }[];
  /** Pour chaque filtre, ses groupes : « Amis en ligne (2) », « Hors ligne (4) »… */
  groups: Record<string, { title: string; rows: RemotePerson[] }[]>;
  /** Pourquoi la liste est vide ou incomplète (partage coupé, connexion en cours). */
  note?: string;
}

/**
 * Le profil d'un joueur pour le téléphone : celui de la borne (profile-menu.ts, buildProfile), rangé
 * pour la page. Chaque action porte son identité dans l'écran de la borne (`act`) ; `where` dit ce qui
 * se passe au toucher : `here`, le profil change sur place ; `borne`, un écran s'ouvre à la borne
 * (inviter, sa bibliothèque) ; `thread`, le fil s'ouvre au téléphone ; `confirm`, le téléphone demande
 * d'abord (bloquer, retirer de mes amis).
 */
export interface RemoteProfile {
  key: string;
  name: string;
  avatar: AvatarView;
  flag?: string;
  /** « Expert · niveau 14 · Votre ami ». */
  subheading: string;
  /** Le constat de la dernière action (« Demande envoyée à Kiko »). */
  flash?: { text: string; detail?: string; tone?: string };
  /** Présence, bibliothèque, faits de sa carte, demande envoyée ou reçue. */
  rows: { text: string; detail?: string; tone?: string; icon?: string }[];
  level?: { text: string; detail?: string; progress?: number };
  badges?: { text: string; detail?: string; medals: { icon: string; rarity: string; label: string }[] };
  activity?: { title: string; rows: { text: string; detail?: string; icon?: string; likes?: number; liked?: boolean; act?: string }[] };
  groups?: { text: string; detail?: string; act: string }[];
  /** Ce qui reste réservé (« Table en cours… réservées à ses amis »), une activité masquée. */
  notes: string[];
  actions: { act: string; label: string; detail?: string; icon?: string; quiet?: boolean; primary?: boolean; where: 'here' | 'borne' | 'thread' | 'confirm' }[];
}

/**
 * Le Juke-box pour l'onglet du téléphone : le lecteur de la borne (jukebox-player.ts, remoteView),
 * toute la liste du niveau affiché ; fermé, ce que dit le médaillon et s'il s'ouvre.
 */
export interface RemoteJukebox {
  open: boolean;
  title: string;
  detail?: string;
  /** Le Juke-box ne s'ouvre pas d'ici : pourquoi (masqué de la roue, une partie…). */
  reason?: string;
  view?: JukeboxPlayerView;
  time?: { key: string; position: number; duration?: number; paused: boolean };
}

/** Ce que le menu donne à la télécommande (frontend.ts) : ce qu'il montre, ses boutons, son clavier, le dossier d'import. */
export interface MenuTarget {
  /** Le menu, ou une partie (VPX a les boutons). */
  phase(): 'menu' | 'game';
  /** L'écran affiché et ce qui y est choisi, montrés en tête de la page du téléphone ; `zone` : ce que fait MagnaSave ici. */
  screen(): { title: string; item?: string; zone?: string };
  field(): MenuField | undefined;
  /** Un bouton de la borne appuyé (`repeat` : tenu) ou relâché. */
  button(b: RemoteButton, down: boolean, repeat: boolean): void;
  setText(value: string): void;
  /** Entrée : le clavier à l'écran valide. */
  enter(): void;
  /** Le dossier où ranger un fichier envoyé, ou pourquoi c'est refusé (mode invité, pas de dossier). */
  uploadDir(): { dir: string } | { refused: string };
  /** Envoi en cours (pour le bandeau du menu), undefined quand il est fini ou abandonné. */
  uploading(p: { name: string; received: number; size: number } | undefined): void;
  /** Fichier rangé dans le dossier d'import sous ce nom. */
  uploaded(name: string): void;
  /** Le bloc de la télécommande a changé (QR renouvelé, téléphone à accepter) : redessiner le menu. */
  changed(): void;
  /**
   * Accès direct (remote-menus.ts) : l'écran affiché et ses entrées, à toucher au téléphone ; au menu
   * comme pendant une partie (réglages en partie). Sans lui, le téléphone n'a que les boutons.
   */
  entries?(opts?: { media?: boolean }): MenuEntries;
  /** Tous les menus, rangés comme le menu système (remoteMenuTree), ou pourquoi ils sont fermés. */
  menus?(): RemoteMenus;
  /** Ouvrir un menu par son identifiant (remoteMenuTarget) : la borne vérifie tout, et ne fait rien d'un identifiant inconnu ou fermé. */
  open?(id: string): void;
  /** Classements de chaque table (remote-ranks.ts, avec `images` de la télécommande), en lecture seule ; sans eux, la vue Scores le dit. */
  ranks?: RemoteRanks;
  /** Pendant une partie : le fil à montrer au téléphone (undefined : rien, réglage coupé ou aucun message). */
  chat?(): RemoteChat | undefined;
  /** Écrire à un ami, ou réagir à un de ses messages, depuis le téléphone ; la messagerie vérifie tout. */
  chatSend?(key: string, text: string): void;
  /** Une ligne écrite au téléphone dans le salon qu'il montre (`room` : celui choisi au téléphone, sinon celui de la borne). */
  roomSend?(text: string, room?: string): void;
  /** Un geste sur une ligne d'un salon (réagir, signaler…) ; la borne vérifie tout. */
  roomAct?(room: string, line: string, act: string, reason?: string): void;
  /**
   * « En train d'écrire » depuis un champ du téléphone (typing.ts) : à un ami (`key`), dans un groupe
   * (`key` « g: » et son identifiant) ou dans le salon qu'il montre (sans `key`) ; `on`, il reste du texte.
   */
  typing?(key: string | undefined, on: boolean, room?: string): void;
  chatReact?(key: string, target: string, kind: string): void;
  /** Communauté : les conversations, le fil ouvert (`open`) et le profil ouvert (`profile`) au téléphone ; sans elle, l'onglet le dit. */
  /** `page` : la page plein écran ouverte au téléphone (Mon niveau, Mes badges, le barème, l'Activité récente). */
  community?(open?: string, profile?: string, room?: string, page?: RemotePage): RemoteCommunity;
  /** Activité récente : une ligne touchée (sa référence), ou tout effacer ; la borne vérifie tout. */
  activityAct?(act: 'open' | 'clear', ref?: string): void;
  /** Une action du profil montré au téléphone (son identité dans l'écran de la borne) ; la borne vérifie tout. */
  profileAct?(key: string, act: string): void;
  /** Accepter ou refuser une demande d'ami reçue. */
  friendAnswer?(key: string, yes: boolean): void;
  /** Un geste sur un groupe (groups-menu.ts, remoteAct) ; la borne vérifie tout. */
  groupAct?(act: RemoteGroupAct, g?: string, key?: string): void;
  /** Un geste sur les parties en direct (instant-menu.ts, remoteAct) ; la borne vérifie tout. */
  instantAct?(act: RemoteInstantAct, opts: { id?: string; table?: string; count?: number; key?: string }): void;
  /** Juke-box : le lecteur de la borne pour l'onglet du téléphone, et ses commandes (vérifiées par la borne). */
  jukebox?(): RemoteJukebox;
  jukeboxAct?(op: RemoteJukeboxOp, key?: string, fraction?: number): void;
}

/** Ce que la fenêtre « Récupérer » donne à la télécommande pendant qu'elle est ouverte. */
export interface RemoteTarget {
  win: BrowserWindow;
  /** La vue de la page du site, sous le bandeau. */
  view: WebContentsView;
  /** Le bloc du bandeau a changé : le redessiner. */
  changed(): void;
  /** Le calque du pointeur vient d'être posé sur toute la fenêtre (paint-check.ts vérifie qu'il ne la cache pas). */
  overlaid?(): void;
  /** Retour, Avancer, Retour à la fiche, Fermer, Recharger. */
  nav(action: RemoteNav): void;
  /** Actions de la feuille « Plus » du téléphone (Retour à la fiche, Télécharger cette vidéo…). */
  actions(): { id: string; label: string }[];
  act(id: string): void;
  /** Recherche libre : le texte et le moteur de la page de résultats affichée, et les moteurs proposés. */
  search?(): { query: string; engine: string; engines: { id: string; label: string }[] } | undefined;
  /** Recherche libre : `engine` absent ou inconnu, celui de la page affichée. */
  runSearch?(query: string, engine?: string): void;
}

/**
 * La fenêtre d'un autre programme que le téléphone pilote par Windows : Microsoft Edge pendant la
 * connexion au compte YouTube (edge-login.ts). Le pavé tactile y déplace la vraie souris, sans
 * sortir de la fenêtre ; le clavier y tape comme un clavier. Aucune page n'est lue.
 */
export interface ExternalTarget {
  /** Titre et site montrés en tête du téléphone. */
  page(): { title: string; host: string };
  /** Rectangle de la fenêtre, pixels physiques du bureau : le pointeur n'en sort pas. */
  rect(): { x: number; y: number; width: number; height: number } | undefined;
  pointer(x: number, y: number): void;
  click(button: 'left' | 'right', count: number): void;
  /** Au sens de sendInputEvent d'Electron (wheelFor). */
  scroll(deltaX: number, deltaY: number): void;
  /** Zoom de la page d'un pas (boutons du miroir) : 1 agrandit, -1 rapetisse ; absent : les boutons ne font rien. */
  zoom?(dir: 1 | -1): void;
  /** Un doigt sur la fenêtre (injection tactile) pour les glissements du miroir ; absent : molette. Faux : Windows refuse, molette. */
  touch?(phase: 'down' | 'move' | 'up', x: number, y: number): boolean;
  /** Image de la fenêtre pour le miroir du téléphone (phone-mirror.ts) ; absent : pas de miroir, le pavé seul. */
  capture?(size: { width: number; height: number }, quality: number): Promise<MirrorShot | undefined>;
  /**
   * Processus de la fenêtre (Edge) : la télécommande y relève le champ qui a le clavier (external-field.ts),
   * pour masquer un mot de passe au téléphone. Absent : aucun champ connu, le clavier s'ouvre à la main.
   */
  pid?(): number | undefined;
  /** `del` retours arrière, puis `ins`. */
  text(del: number, ins: string): void;
  /** Tout le champ remplacé (Ctrl+A puis le texte). */
  set(value: string): void;
  key(key: 'Enter' | 'Tab' | 'Backspace' | 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown' | 'Space', shift: boolean): void;
  nav(action: RemoteNav): void;
  actions(): { id: string; label: string }[];
  act(id: string): void;
}

export interface PhoneRemoteOptions {
  mayReadImage?(file: string): boolean;
  allowControl?(): boolean;
  mode(): PhoneRemoteMode;
  /** Pour les essais : l'heure, le délai d'une page sans liaison (20 s) et celui de l'aide du QR (90 s). */
  now?: () => number;
  pageMs?: number;
  helpMs?: number;
  /** État de la règle du pare-feu de Cyber Pinball : relu à chaque essai d'écoute tant qu'il n'est pas « allowed » (une règle ajoutée à la main se voit sans relance). */
  firewall?(): Promise<FirewallState | undefined>;
  /** La phrase qui dit l'état réel et le profil du réseau (« autorisé seulement sur le réseau public, ton réseau est privé »). */
  firewallWhy?(): string | undefined;
  /** Cyber Pinball tourne-t-il depuis ses sources (electron.exe) : la règle vise CyberPinball.exe. */
  fromSources?: boolean;
  log?(line: string): void;
  /** Cartes réseau (essais) ; par défaut, celles de la machine. */
  interfaces?(): ReturnType<typeof os.networkInterfaces>;
  /** Dossier des pages (app/renderer). */
  rendererDir?: string;
  /** Inactivité au menu avant la coupure (essais) ; par défaut REMOTE_IDLE_MS. */
  idleMs?: number;
  /** Téléphones gardés par la borne (createKeptPhones) ; sans eux, chaque téléphone lit le QR. */
  kept?: KeptPhones;
  /** Lecture du champ d'une fenêtre externe (essais) ; par défaut, UI Automation dans un fil (external-field.ts). */
  externalField?: ExternalFieldReader;
  /** Port d'écoute ; par défaut REMOTE_PORT sur le réseau local, un port libre pendant un essai. */
  port?: number;
  /** Combien attendre que le port se libère avant d'en prendre un autre (essais) ; par défaut PORT_WAIT_MS. */
  portWaitMs?: number;
  /**
   * Le répondeur mDNS de Cyber Pinball (mdns-responder.ts) : le nom de la borne sur le réseau local
   * (« cyberpinball.local »), lancé sur la carte où la page est servie. Sans lui, pas de nom.
   */
  names?: Pick<MdnsResponder, 'start' | 'name' | 'facts' | 'phoneResult' | 'close'>;
  /**
   * L'adresse stable par Internet (phone-relay.ts) : la borne y déclare son adresse locale pour ses
   * téléphones gardés, et leur donne l'entrée stable de leur raccourci. Seulement sur le vrai réseau local.
   */
  relay?: Pick<PhoneRelay, 'update' | 'url' | 'state'>;
  /**
   * « Même réseau ? » du QR (phone-same-network.ts) : le QR passe par la page du service qui prévient le
   * téléphone d'un autre réseau, dès que le service a pris la déclaration de la borne ; sinon l'adresse directe.
   */
  sameNetwork?: Pick<PhoneSameNetwork, 'shown' | 'url'>;
  /**
   * Volume de la borne (cabinet-volume.ts) : une commande du téléphone, ou la simple lecture ;
   * `percent` : le niveau voulu de « set » (la réglette glissée). Le niveau qui en résulte, ou la
   * raison pour laquelle il ne se règle pas (`none`).
   */
  volume?(command: RemoteVolumeCommand, percent?: number): RemoteVolumeState;
  /** Captures pour un rapport (report-captures.ts) : les écrans de la borne ou une photo, pris au téléphone. */
  captures?: PhoneCaptures;
}

/** Ce que la télécommande demande aux captures pour un rapport (report-captures.ts). */
export interface PhoneCaptures {
  /** Capture tous les écrans de la borne ; le texte d'un échec, sinon undefined. */
  screens(): Promise<string | undefined>;
  /** Une photo reçue du téléphone ; le texte d'un refus, sinon undefined. */
  photo(data: Buffer): string | undefined;
  /** Dossier où une photo arrive, effacée aussitôt lue. */
  photoDir(): string;
  drop(id?: string): void;
  /** Ouvre « Signaler un problème » à la borne. */
  report(): void;
  /** Ce que montre la feuille des captures au téléphone (vignettes en base64). */
  view(): RemoteCapturesView;
  onChange(listener: () => void): void;
}

export interface RemoteCapturesView {
  items: { id: string; label: string; kind: 'screen' | 'photo'; size: number; w: number; h: number; d: string }[];
  /** Combien sont parties dans le formulaire de rapport ouvert à la borne. */
  joined: number;
  /** Un rapport commencé attend à la borne : les captures le rejoindront (« Reprendre ton rapport »). */
  draft?: true;
}

/**
 * Fichiers servis au téléphone, et rien d'autre : ses pages (app/renderer/telephone, à part des
 * écrans de la borne), le thème, la langue, les icônes et la police de la borne. Tous dans
 * app/renderer, le seul dossier livré tel quel avec l'application et avec chaque mise à jour légère
 * (scripts/fabriquer.mjs) : un fichier pris ailleurs manquerait sur la borne alors que les essais,
 * lancés depuis le dépôt, le trouveraient (telecommande.test.ts fixe cet invariant).
 */
export const PHONE_FILES: Readonly<Record<string, string>> = {
  '/': 'telephone/telephone.html',
  '/telephone.css': 'telephone/telephone.css',
  '/telephone.js': 'telephone/telephone.js',
  '/telephone-core.js': 'telephone/telephone-core.js',
  '/telephone-bas.js': 'telephone/telephone-bas.js',
  '/telephone-ranks.js': 'telephone/telephone-ranks.js',
  '/telephone-community.js': 'telephone/telephone-community.js',
  '/telephone-groupes.js': 'telephone/telephone-groupes.js',
  '/telephone-niveau.js': 'telephone/telephone-niveau.js',
  '/telephone-jukebox.js': 'telephone/telephone-jukebox.js',
  '/telephone-retour.js': 'telephone/telephone-retour.js',
  '/telephone-miroir.js': 'telephone/telephone-miroir.js',
  '/telephone-plein-ecran.js': 'telephone/telephone-plein-ecran.js',
  '/telephone-immersif.js': 'telephone/telephone-immersif.js',
  '/telephone-volume.js': 'telephone/telephone-volume.js',
  '/telephone-captures.js': 'telephone/telephone-captures.js',
  // La pastille d'un joueur, dessinée comme à la borne (vue Scores).
  '/avatar.js': 'avatar.js',
  // Les badges officiels (CyberLevels.badgeSvg), dessinés au téléphone comme à la borne (profil d'un joueur).
  '/niveau.js': 'niveau.js',
  '/theme.css': 'theme.css',
  '/i18n.js': 'i18n.js',
  '/icons.js': 'icons.js',
  '/polices/saira/Saira-wdth-wght.ttf': 'polices/saira/Saira-wdth-wght.ttf',
  // Icônes du raccourci sur l'écran d'accueil, opaques (scripts/icone.mjs) : iPhone (180 px), Android (192 px).
  '/icone-180.png': 'telephone/icone-180.png',
  '/icone-192.png': 'telephone/icone-192.png',
};
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.ttf': 'font/ttf',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
};
/** Drapeau d'un pays (app/renderer/drapeaux, flagSrc) : deux lettres, ou celui de Cyber Pinball (NO_COUNTRY_FLAG) ; rien d'autre. */
const FLAG_PATH = /^\/drapeaux\/([a-z]{2}|cyberpinball)\.svg$/;
/** Une image sous son jeton (remote-images.ts) : pastille d'un joueur, pochette, miniature d'une table. */
const IMAGE_PATH = new RegExp(`^${REMOTE_IMAGE_PATH}([A-Za-z0-9_-]{22})$`);
/** Port de la télécommande encore pris (relève, mise à jour) : attendu jusqu'à 45 s, essayé chaque seconde. */
const PORT_WAIT_MS = 45_000;
const PORT_RETRY_MS = 1_000;
/** L'adresse stable relue au plus toutes les 30 s par le battement de la télécommande (phone-relay.ts ne fait rien tant que rien ne change). */
const RELAY_CHECK_MS = 30_000;
/** Écoute qui n'a pas pu s'ouvrir : nouveaux essais après 5 s, 15 s, 30 s, puis chaque minute. */
const LISTEN_RETRY_MS = [5_000, 15_000, 30_000, 60_000];
/** Au plus, images réduites gardées en mémoire (une miniature se redemande à chaque passage dans la liste). */
const RESIZED_MAX = 400;
/** Versions d'écran dont la forme est gardée : un toucher arrive bien avant que tant d'écrans soient partis. */
const ENTRIES_SHAPES_KEPT = 8;
/** Les classements sont relus au plus à ce rythme pendant que la vue Scores est ouverte (sauf demande du téléphone). */
const RANKS_MS = 1000;
/** Au plus, connexions ouvertes en même temps (un téléphone, sa reconnexion, un curieux). */
const MAX_LINKS = 4;
/** Un geste injecté dans la page rend la main au plus tard après ce délai (page tombée, qui ne répond plus). */
const INJECT_MAX_MS = 3000;
/** Lecture du champ d'un cadre : au plus ce délai. */
const PROBE_MAX_MS = 2000;
/** Relevé du champ qui a le clavier dans la page, tant qu'un téléphone pilote. */
const FIELD_POLL_MS = 700;
/** Un clic droit du téléphone : le menu de la page qui suit dans ce délai lui revient. */
const MENU_MS = 1500;
/** Où vont les gestes : la page du site, ou le bandeau au-dessus d'elle. */
type Zone = 'page' | 'bar';
/** L'arbre des menus est relu au plus à ce rythme (sauf à la liaison et au changement de mode). */
const MENUS_MS = 1500;
/** Flipper tenu au téléphone : après ce délai, l'appui se répète (le menu accélère comme sous un vrai bouton). */
const HOLD_DELAY_MS = 400;
const HOLD_REPEAT_MS = 70;
/** Un bouton qui reste tenu plus longtemps est relâché (doigt perdu, téléphone en veille). */
const HOLD_MAX_MS = 20_000;


/** Les adresses de cette machine : le téléphone l'a jointe par l'une d'elles (en-tête Host). */
function ownAddresses(interfaces: ReturnType<typeof os.networkInterfaces>): Set<string> {
  const out = new Set(['127.0.0.1', 'localhost', '::1']);
  for (const list of Object.values(interfaces)) for (const i of list ?? []) out.add(i.address.toLowerCase());
  return out;
}

/** Une liaison ouverte avec le téléphone, après son premier message. */
interface Link {
  ws: WebSocketLink;
  key: Buffer;
  /** Défi de la borne (données associées des messages du téléphone), défi du téléphone (des nôtres). */
  inbound: Buffer;
  outbound: Buffer;
  seqIn: number;
  seqOut: number;
}

/** Un fichier qui arrive du téléphone : écrit dans `part` (caché), renommé à la fin dans le dossier d'import. */
interface Upload {
  id: string;
  link: Link;
  dir: string;
  name: string;
  part: string;
  file: fs.promises.FileHandle;
  size: number;
  received: number;
  index: number;
  last: number;
  busy: boolean;
  /** Une photo pour un rapport (report-captures.ts), pas un fichier pour le dossier d'import. */
  shot?: boolean;
}

/** Une photo pour un rapport arrive déjà réduite par le téléphone : au-delà, ce n'en est pas une. */
export const REMOTE_PHOTO_MAX = 20 * 1024 * 1024;

/** Un rapport donné au téléphone se télécharge pendant 10 minutes. */
export const REPORT_MS = 10 * 60_000;

export function createPhoneRemote(opts: PhoneRemoteOptions) {
  /**
   * Les images de la page sous jeton (remote-images.ts) : pastilles, pochettes, miniatures. La
   * télécommande seule les sert (« /images/<jeton> ») : chaque vue de la page reçoit les siennes d'ici.
   */
  const images = createRemoteImages();
  const log = opts.log ?? ((line: string) => console.log(line));
  const rendererDir = opts.rendererDir ?? path.join(__dirname, '..', 'renderer');
  const interfaces = opts.interfaces ?? os.networkInterfaces;
  /** Pourquoi un téléphone n'arrive pas : refus journalisés, page sans liaison, aide du QR (phone-remote-diagnostic.ts). */
  const diag = createRemoteDiagnostic({ log, ...(opts.now ? { now: opts.now } : {}), ...(opts.pageMs ? { pageMs: opts.pageMs } : {}), ...(opts.helpMs ? { helpMs: opts.helpMs } : {}) });

  let target: RemoteTarget | undefined;
  let detachTargetEvents: (() => void) | undefined;
  /** Fenêtre d'un autre programme (Edge), pilotée par Windows ; passe après « Récupérer ». */
  let external: ExternalTarget | undefined;
  /** Le fil n'est lancé qu'à la première lecture : une fenêtre externe et un téléphone connecté. */
  const externalField = opts.externalField ?? createExternalFieldReader();
  let menu: MenuTarget | undefined;
  /** Endroits qui montrent le QR code maintenant. */
  const surfaces = new Set<RemoteSurface>();
  let pairing: RemotePairing | undefined;
  let server: http.Server | undefined;
  let address: { host: string; port: number } | undefined;
  let unavailable: string | undefined;
  /** L'indisponibilité vient d'une règle du pare-feu à poser : l'écran de la télécommande propose « Autoriser ». */
  let firewallFix = false;
  /** La liaison du téléphone accepté (ou qui attend), une seule. */
  let active: Link | undefined;
  const sockets = new Set<import('node:stream').Duplex>();
  const links = new Set<WebSocketLink>();
  /**
   * Miroir de la fenêtre externe (Edge) au téléphone, en option au pavé tactile (phone-mirror.ts).
   * Il ne capture que si le téléphone l'a demandé, qu'il est relié et accepté, et que la fenêtre
   * sait se capturer ; le pavé (move, click, scroll) n'en sait rien.
   */
  const mirror = createPhoneMirror({
    live: () => Boolean(active && pairing?.session() === 'paired' && !target && external?.capture && mode() === 'browser'),
    rect: () => external?.rect(),
    capture: async (size, quality) => external?.capture?.(size, quality),
    send: (message) => {
      if (active) sendTo(active, message);
    },
    pointer: (x, y) => external?.pointer(x, y),
    click: (button, count) => external?.click(button, count),
    wheel: (dx, dy) => external?.scroll(dx, dy),
    zoom: (dir) => external?.zoom?.(dir),
    touch: (phase, x, y) => external?.touch?.(phase, x, y) === true,
    log,
  });
  let ticker: NodeJS.Timeout | undefined;
  let lastBar = '';
  let lastPhase: string | undefined;
  let qr: { url: string; rows: string[] } | undefined;
  /** Fenêtre transparente du pointeur, sur toute la fenêtre « Récupérer » ; seulement pendant qu'un téléphone pilote. */
  let pointer: BrowserWindow | undefined;
  /** Le grand calque cache la page sur ce PC (paint-check.ts) : une petite fenêtre, déplacée, à la place. */
  let pointerSmall = false;
  let pointerShown = false;
  /** Pointeur, en pixels du contenu de la fenêtre (bandeau compris). */
  let at = { x: 0, y: 0 };
  /** Dernier rectangle de fenêtre journalisé pour le pavé (un changement se note, pas chaque geste). */
  let padRect = '';
  /** Vitesse lissée des derniers gestes (smoothSpeed), et l'heure du dernier. */
  let speed: number | undefined;
  let lastMoveAt = 0;
  /** Où vont le texte et les touches : là où le téléphone a cliqué en dernier. */
  let typingIn: Zone = 'page';
  /** Sous le pointeur au dernier geste : quitter une zone la fait sortir du survol. */
  let hoverIn: Zone | undefined;
  let field: RemoteField | undefined;
  let fieldSent = 'null';
  /** Un clic, Tab ou Entrée a pu changer de champ : le prochain relevé renvoie le champ et son texte. */
  let fieldFresh = false;
  let pageSent = '';
  let menuUntil = 0;
  /** Actions du menu de la page (clic droit du téléphone), par identifiant. */
  let menuItems = new Map<string, () => void>();
  /** Gestes du téléphone en cours d'injection : un à la fois, dans l'ordre ; oubliés quand le mode change. */
  let queue: Promise<void> = Promise.resolve();
  let generation = 0;
  /** Ouverture de l'écoute : une écoute lancée pour une ouverture précédente se referme. */
  let wakeRun = 0;
  /** Dernier mode, écran et champ envoyés au téléphone. */
  let modeSent: RemoteMode | undefined;
  let screenSent = '';
  /**
   * Écran envoyé au téléphone (message « entries ») : son contenu, sa version, ce que fait chaque
   * entrée. Le téléphone renvoie la version et le rang (« pick ») : un rang d'un écran dépassé est ignoré,
   * sauf si cet écran a gardé sa forme (remoteEntriesShape : mêmes entrées, seul un détail a changé).
   */
  let entriesSent = '';
  let entriesVersion = 0;
  /** Forme des dernières versions envoyées (ENTRIES_SHAPES_KEPT au plus). */
  const entriesShapes = new Map<number, string>();
  /** Un rang touché sous la version `v` vaut pour l'écran envoyé maintenant. */
  const sameScreen = (v: number): boolean => v === entriesVersion || (entriesShapes.has(v) && entriesShapes.get(v) === entriesShapes.get(entriesVersion));
  let entriesPicks: ((() => void) | undefined)[] = [];
  let cursorSent = -2;
  /** Pendant une partie, les boutons du téléphone pilotent les réglages en partie ouverts. */
  let gameButtons = false;
  /** Arbre des menus envoyé, et quand : relu au plus toutes les MENUS_MS (ses détails comptent tables et téléchargements). */
  let menusSent = '';
  /** Dernier fil de la messagerie envoyé au téléphone (pendant une partie). */
  let chatSent = '';
  let communitySent = '';
  /** Nouvel essai d'écoute prévu, et combien déjà depuis le réveil. */
  let listenRetry: NodeJS.Timeout | undefined;
  /** L'écoute a dû prendre un autre port que le sien (dernier recours) : le QR le dit. */
  let portElsewhere = false;
  /** L'adresse de la borne a changé depuis la dernière écoute (DHCP) : l'ancienne, que le QR mentionne. */
  let addressMoved: string | undefined;
  let listenTries = 0;
  /** Dernières cartes réseau décrites au journal (une ligne par changement). */
  let lanSeen: string | undefined;
  /** Dernière relecture de l'adresse stable (RELAY_CHECK_MS). */
  let relayAt = 0;
  /** Nom de la borne sur le réseau local (« cyberpinball.local »), une fois annoncé (mdns-responder.ts). */
  const localName = () => opts.names?.name();
  /** Ce que chaque téléphone a déjà dit du nom pendant ce lancement : le journal ne le répète pas. */
  const nameHeard = new Set<string>();
  /** Ce que fait chaque collection de l'écran envoyé ; le téléphone regarde-t-il la grille (images des frontons) ? */
  let collectionPicks: (undefined | (() => void))[] = [];
  let entriesFocus: (undefined | (() => void))[] = [];
  let wantsMedia = false;
  let jukeboxSent = '';
  /** Le temps du morceau envoyé, et quand : le téléphone l'avance seul, la borne ne le renvoie qu'en cas d'écart. */
  let jukeboxTime: { key: string; position: number; paused: boolean; at: number } | undefined;
  let communityAt = 0;
  let communityTimer: NodeJS.Timeout | undefined;
  /** Le fil ouvert au téléphone (clé d'un ami), ou la liste. */
  let communityOpen: string | undefined;
  /** Le profil ouvert au téléphone (clé d'un joueur), ou aucun. */
  let profileOpen: string | undefined;
  /** La page plein écran de la Communauté ouverte au téléphone, ou aucune. */
  let pageOpen: RemotePage | undefined;
  /** Le salon choisi au téléphone, ou celui de la borne. */
  let roomOpen: string | undefined;
  let menusAt = 0;
  let menusTimer: NodeJS.Timeout | undefined;
  /**
   * Vue Scores ouverte au téléphone : la portée, la période, et la table qu'il a choisie (son
   * fichier, gardé à la borne) ; sans table choisie, il suit celle de la borne.
   */
  let ranksWatch: { scope: RankingScope; period: ScorePeriod; file?: string; all?: true } | undefined;
  /** Liste des tables envoyée : sa version (change avec ses lignes), ses fichiers dans l'ordre, ce qui est parti. */
  let ranksVersion = 0;
  let ranksItems = '';
  let ranksFiles: string[] = [];
  let ranksTablesSent = '';
  let ranksSent = '';
  let ranksAt = 0;
  let ranksTimer: NodeJS.Timeout | undefined;
  /** Dernier geste du téléphone (hors ping) : au menu, sans geste pendant REMOTE_IDLE_MS, la liaison se coupe. */
  let lastActivity = Date.now();
  /** Boutons de la borne tenus au téléphone : la répétition, et l'arrêt de sûreté. */
  const holds = new Map<RemoteButton, { timer: NodeJS.Timeout; until: number }>();
  /** Envoi d'un fichier en cours, un seul, lié à la connexion qui l'a demandé. */
  let upload: Upload | undefined;
  const kept = opts.kept;
  /** Cyber Pinball se ferme : plus rien ne relance l'écoute (un dernier redessin du menu montrerait encore le QR). */
  let closed = false;
  /** Une borne qui garde un téléphone écoute en continu, tant que le menu tourne. */
  const keepListening = () => Boolean(menu && kept?.size());

  // --- Bandeau ---------------------------------------------------------------

  function bar(): RemoteBar | undefined {
    // Écoute continue pour les téléphones gardés : sans endroit qui montre le QR ni téléphone, pas de bloc (ni de clé de QR).
    if (!surfaces.size && !pairing?.session()) return undefined;
    if (unavailable) return { phase: 'off', title: t('Télécommande'), line: unavailable };
    if (!pairing || !address) return { phase: 'off', title: t('Télécommande'), line: t('Préparation…') };
    const view = pairing.view();
    if (view.phase === 'offer') {
      // Le QR passe par la page « même réseau ? » du service quand il a pris la déclaration de la borne, sinon l'adresse directe.
      opts.sameNetwork?.shown(address);
      const url = opts.sameNetwork?.url(address, view.key) ?? remoteUrl(address.host, address.port, view.key);
      // La matrice d'un QR ne change qu'avec lui : le bandeau se redessine quatre fois par seconde pendant un téléchargement.
      if (qr?.url !== url) qr = { url, rows: qrRows(url) };
      diag.qrShown();
      // 90 s sans aucune requête d'un téléphone : l'aide prend la place de la phrase ordinaire.
      if (diag.helpDue()) return { phase: 'offer', qr: qr.rows, url, title: t('Toujours rien ?'), line: t('Même Wi-Fi que la borne : ni 4G, ni Wi-Fi invité, l’option qui isole les appareils désactivée sur la box'), help: true };
      return {
        phase: 'offer',
        qr: qr.rows,
        url,
        title: t('Télécommande'),
        line: portElsewhere
          ? t('Port habituel pris par un autre programme : les téléphones gardés doivent scanner ce QR une fois')
          : addressMoved
            ? t('Adresse de la borne changée : un téléphone gardé par l’ancienne adresse doit scanner ce QR une fois')
            : t('Scanne avec ton téléphone, sur le même Wi-Fi que la borne'),
      };
    }
    const device = view.device === 'Téléphone' ? t('Téléphone') : view.device; // i18n-ignore : nom par défaut (remote.ts, deviceLabel)
    if (view.phase === 'pending') return { phase: 'pending', code: view.code, title: t('Même code ?'), line: device };
    return { phase: 'paired', title: t('Téléphone connecté'), line: device };
  }

  /** Redessine le bandeau si le bloc a changé (QR renouvelé, délai d'acceptation dépassé). */
  function tick(): void {
    diag.tick();
    const now = bar();
    const b = JSON.stringify(now ?? null);
    if (b === lastBar) return;
    // Le téléphone attendait, et le délai est passé : refusé.
    if (lastPhase === 'pending' && now?.phase === 'offer' && active) endLink(active, 'refused');
    lastBar = b;
    lastPhase = now?.phase;
    target?.changed();
    menu?.changed();
  }

  /** Ce que pilote le téléphone maintenant. */
  function mode(): RemoteMode {
    if (target || external) return 'browser';
    return menu ? menu.phase() : 'browser';
  }

  // --- Serveur -----------------------------------------------------------------

  function securityHeaders(host: string): Record<string, string> {
    // La page ouverte par l'adresse demande la preuve du nom local (moveToName, telephone.js).
    const name = localName();
    const nameSrc = name && address ? ` http://${name}:${address.port}` : '';
    return {
      'Content-Security-Policy': `default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; connect-src 'self' ws://${host}${nameSrc}; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'X-Frame-Options': 'DENY',
      'Cache-Control': 'no-store',
    };
  }

  /**
   * Le catalogue de la langue, réduit aux textes de la page du téléphone ; avec lui, les réseaux de
   * « Nous suivre » (core/follow.ts) dans cette langue : le menu ⋮ du téléphone en fait des liens.
   */
  function catalogue(): string {
    const lang = language();
    // Les pages du téléphone qu'il sert (PHONE_FILES) : un script ajouté a ses textes sans qu'on y pense.
    const page = Object.values(PHONE_FILES)
      .filter((f) => /^telephone\/.*\.(js|html)$/.test(f))
      .map((f) => fs.readFileSync(path.join(rendererDir, f), 'utf8'))
      .join('\n');
    const messages = Object.fromEntries(Object.entries(messagesOf(lang)).filter(([k]) => page.includes(k)));
    const follow = followLinks(lang).map(({ network, icon, name, url, purpose }) => ({ network, icon, name, url, purpose }));
    return `window.cyberI18n = ${JSON.stringify({ language: lang, locale: localeOf(lang), messages })};\nwindow.cyberFollow = ${JSON.stringify(follow)};\n`;
  }

  /**
   * Requête venue d'ailleurs que du réseau local, ou adressée à un autre nom que la borne (rebond
   * DNS) : refusée. La borne se nomme par ses adresses, ou par son nom local (« cyberpinball.local », mdns-responder.ts).
   */
  function allowed(req: http.IncomingMessage): boolean {
    return denial(req) === undefined;
  }

  /** Pourquoi une requête est refusée par allowed() ; undefined si elle est permise. */
  function denial(req: http.IncomingMessage): RemoteRefusal | undefined {
    if (!isLocalNetworkAddress(req.socket.remoteAddress)) return { cause: 'outside' };
    const host = String(req.headers.host ?? '').toLowerCase();
    const m = /^\[?([0-9a-f.:]+|localhost|[a-z0-9-]{1,63}\.local)\]?:(\d+)$/.exec(host);
    if (!address) return { cause: 'notready' };
    if (!m) return { cause: 'host', host };
    if (Number(m[2]) !== address.port) return { cause: 'port', port: Number(m[2]), listening: address.port };
    if (!(ownAddresses(interfaces()).has(m[1]!) || m[1] === localName())) return { cause: 'host', host };
    return undefined;
  }

  /**
   * Preuve du nom (GET /nom?f=…&n=…) : la page, ouverte par l'adresse, demande à la machine que
   * désigne le nom local si elle garde sa clé (f, keptFingerprint) ; la réponse (keptNameProof sur
   * son défi n) le prouve sans rien dire de la clé. Lisible seulement d'une page servie par une
   * adresse du réseau local sur le port de la borne (CORS) : la sienne, ou celle qu'elle avait avant
   * que le routeur la change (l'onglet resté ouvert la retrouve ainsi par son nom) ; sinon rien.
   */
  function serveNameProof(req: http.IncomingMessage, res: http.ServerResponse): void {
    const q = new URLSearchParams((req.url ?? '').split('?')[1] ?? '');
    const f = q.get('f') ?? '';
    const nonce = fromBase64Url(q.get('n') ?? '', 12);
    const origin = String(req.headers.origin ?? '');
    const o = /^http:\/\/(\d{1,3}(?:\.\d{1,3}){3}):(\d+)$/.exec(origin);
    const fromPage = Boolean(o && address && Number(o[2]) === address.port && (ownAddresses(interfaces()).has(o[1]!) || (isLocalNetworkAddress(o[1]) && o[1] !== '127.0.0.1')));
    const phone = fromPage && nonce && /^[A-Za-z0-9_-]{22}$/.test(f) ? kept?.keys().find((k) => keptFingerprint(k.key) === f) : undefined;
    // La page lit aussi le refus : une autre borne au même nom dit ainsi « pas cette clé » (le
    // téléphone l'annonce), plutôt qu'un nom qui semblerait injoignable.
    const cors = fromPage ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' } : {};
    if (!phone || !nonce) {
      res.writeHead(404, { ...securityHeaders(String(req.headers.host)), 'Content-Type': 'text/plain; charset=utf-8', ...cors }).end();
      return;
    }
    res
      .writeHead(200, { ...securityHeaders(String(req.headers.host)), 'Content-Type': 'application/json; charset=utf-8', ...cors })
      .end(req.method === 'HEAD' ? undefined : JSON.stringify({ p: keptNameProof(phone.key, nonce) }));
  }

  /**
   * Rapport de la fiche technique donné au téléphone connecté (offerReport) : servi sous un jeton
   * tiré au hasard, à l'adresse de ce téléphone seulement, pendant REPORT_MS. Le rapport est déjà
   * anonymisé ; il passe en clair sur le réseau local (la page est en HTTP), comme un téléchargement.
   */
  let report: { token: string; name: string; data: Buffer; address: string; until: number } | undefined;

  function serveReport(req: http.IncomingMessage, res: http.ServerResponse, url: string): void {
    const m = /^\/rapport\/([A-Za-z0-9_-]{24})\/[^/]+$/.exec(url);
    const from = String(req.socket.remoteAddress ?? '').replace(/^::ffff:/, '');
    const r = report;
    const ok = m && r && m[1] === r.token && Date.now() < r.until && from === r.address.replace(/^::ffff:/, '');
    if (!ok) {
      res.writeHead(404, { ...securityHeaders(String(req.headers.host)), 'Content-Type': 'text/plain; charset=utf-8' }).end();
      return;
    }
    log(`Télécommande : rapport téléchargé par le téléphone (${formatSize(r.data.length)}).`); // i18n-ignore : journal
    res
      .writeHead(200, {
        ...securityHeaders(String(req.headers.host)),
        'Content-Type': 'application/zip',
        'Content-Length': String(r.data.length),
        'Content-Disposition': `attachment; filename="${r.name.replace(/[^\w.-]/g, '_')}"`,
      })
      .end(req.method === 'HEAD' ? undefined : r.data);
  }

  function serve(req: http.IncomingMessage, res: http.ServerResponse): void {
    const url = (req.url ?? '/').split('?')[0]!;
    const denied = denial(req);
    if (!denied && req.method === 'POST' && url.startsWith('/envoi/')) {
      diag.heard();
      return void receiveChunk(req, res, url);
    }
    if (!denied && (req.method === 'GET' || req.method === 'HEAD') && url.startsWith('/rapport/')) {
      diag.heard();
      return serveReport(req, res, url);
    }
    if (denied || (req.method !== 'GET' && req.method !== 'HEAD')) {
      // Jamais de refus muet : la cause va au journal (une ligne par adresse et par cause).
      diag.refused(req.socket.remoteAddress, denied ?? { cause: 'method', method: String(req.method) });
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8', Connection: 'close' }).end();
      return;
    }
    // La page, ou l'une de ses pièces : le téléphone est arrivé jusqu'ici ; une liaison doit suivre (20 s).
    if (url === '/') diag.pageServed(req.socket.remoteAddress);
    else diag.heard();
    if (url === REMOTE_NAME_PATH) return serveNameProof(req, res);
    const headers = securityHeaders(String(req.headers.host));
    if (url === '/catalogue.js') {
      res.writeHead(200, { ...headers, 'Content-Type': TYPES['.js']! }).end(req.method === 'HEAD' ? undefined : catalogue());
      return;
    }
    // Un drapeau (deux lettres, ou Cyber Pinball), ou une image sous son jeton (pastille, pochette, miniature) ; rien d'autre du disque.
    const flag = FLAG_PATH.exec(url);
    const token = IMAGE_PATH.exec(url)?.[1];
    // L'aperçu d'une nouveauté (app/renderer/nouveautes), sous son propre nom : livré avec l'application.
    const news = REMOTE_NEWS_IMAGE.test(url.slice(1)) ? url.slice(1) : undefined;
    const image: RemoteImage | undefined = flag ? { file: path.join(rendererDir, 'drapeaux', `${flag[1]}.svg`) } : news ? { file: path.join(rendererDir, news) } : token ? images.get(token) : undefined;
    if (image) {
      if (opts.mayReadImage?.(image.file) === false) return void res.writeHead(404, headers).end();
      readImage(image, token, (body, type) => {
        if (!body || opts.mayReadImage?.(image.file) === false) return void res.writeHead(404, { ...headers, 'Content-Type': 'text/plain; charset=utf-8' }).end();
        // Une image ne change pas sous son jeton : le téléphone la garde le temps de la liaison.
        res.writeHead(200, { ...headers, 'Content-Type': type, 'Cache-Control': 'private, max-age=3600' }).end(req.method === 'HEAD' ? undefined : body);
      });
      return;
    }
    const file = Object.hasOwn(PHONE_FILES, url) ? PHONE_FILES[url] : undefined;
    if (!file) {
      res.writeHead(404, { ...headers, 'Content-Type': 'text/plain; charset=utf-8' }).end();
      return;
    }
    // lecture entière : page du téléphone livrée avec Cyber Pinball
    fs.readFile(path.join(rendererDir, file), (error, body) => {
      if (error) return void res.writeHead(500, headers).end();
      res.writeHead(200, { ...headers, 'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream' }).end(req.method === 'HEAD' ? undefined : body);
    });
  }

  /** Images réduites, par jeton (les plus anciennes oubliées au-delà de RESIZED_MAX). */
  const resized = new Map<string, { body: Buffer; type: string }>();

  /**
   * Une image à servir : le fichier tel quel, ou réduit (plus grand côté `max`) par Electron quand il
   * est plus grand : en PNG pour un PNG (un médaillon garde sa transparence), en JPEG sinon ; sans
   * Electron (essais du cœur), tel quel. Illisible : rien.
   */
  function readImage(image: RemoteImage, token: string | undefined, done: (body: Buffer | undefined, type: string) => void): void {
    const type = TYPES[path.extname(image.file).toLowerCase()] ?? 'application/octet-stream';
    const kept = token ? resized.get(token) : undefined;
    if (kept) return done(kept.body, kept.type);
    // lecture entière : image de média (roue, fronton), quelques Mo
    fs.readFile(image.file, (error, body) => {
      if (error) return done(undefined, type);
      if (!image.max || type === TYPES['.svg']) return done(body, type);
      try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const native = (require('electron') as typeof import('electron')).nativeImage;
        const picture = native?.createFromBuffer(body);
        const size = picture?.getSize();
        if (!picture || !size || picture.isEmpty() || Math.max(size.width, size.height) <= image.max) return done(body, type);
        const reduced = size.width >= size.height ? picture.resize({ width: image.max, quality: 'good' }) : picture.resize({ height: image.max, quality: 'good' });
        const png = type === TYPES['.png'];
        const small = { body: png ? reduced.toPNG() : reduced.toJPEG(82), type: png ? type : TYPES['.jpg']! };
        if (token) {
          if (resized.size >= RESIZED_MAX) resized.delete(resized.keys().next().value!);
          resized.set(token, small);
        }
        done(small.body, small.type);
      } catch {
        done(body, type);
      }
    });
  }

  function upgrade(req: http.IncomingMessage, socket: import('node:stream').Duplex, head: Buffer): void {
    const origin = String(req.headers.origin ?? '');
    const host = String(req.headers.host).toLowerCase();
    const refused: RemoteRefusal | undefined =
      denial(req) ?? ((req.url ?? '') !== '/liaison' ? { cause: 'path', path: String(req.url) } : origin !== `http://${host}` ? { cause: 'origin', origin, host } : links.size >= MAX_LINKS ? { cause: 'full' } : undefined);
    if (refused) {
      diag.refused(req.socket.remoteAddress, refused);
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
      return;
    }
    const ws = acceptWebSocket(req, socket, { maxPayload: REMOTE_MAX_FRAME, head });
    if (!ws) return;
    diag.linked(req.socket.remoteAddress);
    links.add(ws);
    ws.onClose(() => {
      links.delete(ws);
      if (active?.ws === ws) {
        mirror.stop();
        if (upload?.link === active) void abortUpload(undefined);
        active = undefined;
        showPointer(false);
        releaseButtons();
      }
    });
    const inbound = crypto.randomBytes(REMOTE_CHALLENGE_BYTES);
    ws.send(JSON.stringify({ t: 'challenge', n: toBase64Url(inbound) }));
    let link: Link | undefined;
    ws.onText((frame) => {
      if (!pairing) return ws.close();
      if (!link) {
        link = hello(ws, inbound, frame, String(req.headers.host ?? '').toLowerCase());
        return;
      }
      const raw = openRemote(link.key, link.inbound, frame);
      const message = parsePhoneMessage(raw);
      if (!message || message.s <= link.seqIn) {
        // Trame d'une autre clé, rejouée, ou demande hors de ce qui est permis : liaison coupée (le téléphone se reconnecte).
        const what = !raw ? 'trame illisible' : !message ? `demande refusée (${String((raw as { t?: unknown }).t).slice(0, 12)})` : 'trame rejouée'; // i18n-ignore : journal
        log(`Télécommande : liaison coupée, ${what}.`); // i18n-ignore : journal
        return ws.close(1008);
      }
      link.seqIn = message.s;
      if (link !== active) return;
      handle(link, message);
    });
  }

  /** Premier message d'une connexion : quelle clé l'ouvre, et la suite. */
  function hello(ws: WebSocketLink, inbound: Buffer, frame: string, via = ''): Link | undefined {
    const result = pairing!.hello((key) => openRemote(key, inbound, frame));
    const message = result?.message;
    const outbound = message ? fromBase64Url(message.c, REMOTE_CHALLENGE_BYTES) : undefined;
    if (!result) {
      // Aucune clé connue n'ouvre ce message : la page du téléphone le dit (scanner de nouveau).
      log(`Télécommande : liaison refusée depuis ${ws.address}, aucune clé connue n'ouvre son message (${frame.length} car.).`); // i18n-ignore : journal
      ws.send(JSON.stringify({ t: 'unknown' }));
      ws.close(1008);
      return undefined;
    }
    if (message?.t !== 'hello' || message.s !== 1 || !outbound) {
      ws.close(1008);
      return undefined;
    }
    if (result.kind === 'stale') {
      // Clé d'un ancien QR : périmé, déjà servi, ou un autre téléphone pilote. Dit au téléphone, sous cette clé.
      log(`Télécommande : QR code ${result.why === 'expired' ? 'périmé' : result.why === 'used' ? 'déjà servi' : 'refusé, un autre téléphone pilote'} présenté par ${ws.address}.`); // i18n-ignore : journal
      ws.send(sealRemote(result.key, outbound, { t: 'end', why: result.why, s: 1 }));
      ws.close(1008);
      return undefined;
    }
    const link: Link = { ws, key: result.key, inbound, outbound, seqIn: 1, seqOut: 0 };
    // Un téléphone gardé prend la main : celui qui pilotait l'apprend, et ne revient pas tout seul.
    if (active && active.ws !== ws) {
      if (result.kind === 'kept' && result.replaced) endLink(active, 'replaced');
      else active.ws.close();
    }
    active = link;
    if (result.kind === 'kept') {
      const byName = /\.local:\d+$/.test(via) ? `, par le nom ${via.replace(/:\d+$/, '')}` : ''; // i18n-ignore : journal
      log(`Télécommande : téléphone gardé (${result.device}) reconnecté depuis ${ws.address}${byName}${result.replaced ? ', il prend la main' : ''}.`); // i18n-ignore : journal
      kept?.seen(result.id);
      ready(link);
    } else if (result.kind === 'claimed') {
      log(`Télécommande : un téléphone (${String(message.device ?? '').slice(0, 40)}) a lu le QR code depuis ${ws.address} ; à accepter à la borne.`); // i18n-ignore : journal
      sendTo(link, { t: 'wait', code: result.code, k: toBase64Url(result.session) });
      link.key = result.session;
    } else if (result.phase === 'pending') sendTo(link, { t: 'wait', code: result.code });
    else ready(link);
    tick();
    return link;
  }

  function sendTo(link: Link, message: Record<string, unknown>): void {
    link.ws.send(sealRemote(link.key, link.outbound, { ...message, s: ++link.seqOut }));
  }

  /** Les captures pour un rapport (vignettes), envoyées quand elles changent, dans tous les modes. */
  let shotsSent = '';
  function pushShots(force = false): void {
    const c = opts.captures;
    if (!c || !active || pairing?.session() !== 'paired') return;
    let v: RemoteCapturesView;
    try {
      v = c.view();
    } catch (error) {
      journalIncident('Télécommande : captures illisibles pour le téléphone', error); // i18n-ignore : journal
      return;
    }
    const key = `${v.items.map((i) => i.id).join(',')}|${v.joined}|${v.draft ? 1 : 0}`;
    if (!force && key === shotsSent) return;
    shotsSent = key;
    sendTo(active, { t: 'shots', items: v.items, joined: v.joined, ...(v.draft ? { draft: true } : {}) });
  }
  opts.captures?.onChange(() => pushShots());

  function endLink(link: Link, why: 'refused' | 'ended' | 'closed' | 'idle' | 'quit' | 'replaced' | 'forgotten'): void {
    if (upload?.link === link) void abortUpload(undefined);
    sendTo(link, { t: 'end', why });
    link.ws.close();
    if (active === link) {
      mirror.stop();
      active = undefined;
      releaseButtons();
    }
    showPointer(false);
  }

  // --- Téléphone accepté ----------------------------------------------------

  function ready(link: Link): void {
    // `kept` : la borne garde ce téléphone, il range sa clé pour revenir sans QR.
    // `name` : le nom local de la borne ; le téléphone gardé y passe s'il le joint (preuve /nom), pour
    // la retrouver même si le DHCP change son adresse.
    // `nameIssue` : la borne n'a pas de nom sur le réseau ; la page le dit une fois, et reste sur l'adresse.
    const isKept = Boolean(pairing?.current()?.kept);
    const name = isKept ? localName() : undefined;
    const nameIssue = isKept && !name ? 'none' : undefined;
    // `relay` : l'entrée stable du raccourci (https://…/b/<id>), qui retrouve la borne quelle que soit
    // son adresse ; seulement une fois que le service a accepté la déclaration de la borne.
    const relay = isKept ? opts.relay?.url() : undefined;
    sendTo(link, { t: 'ready', kept: isKept, ...(name ? { name } : {}), ...(nameIssue ? { nameIssue } : {}), ...(relay ? { relay } : {}) });
    lastActivity = Date.now();
    // Une liaison neuve : le miroir est à redemander (la page le fait dès qu'elle reçoit la page), et la vue Scores redemande ce qu'elle montre (« ranks »).
    mirror.stop();
    ranksWatch = undefined;
    communityOpen = undefined;
    profileOpen = undefined;
    pageOpen = undefined;
    roomOpen = undefined;
    wantsMedia = false;
    pushState(true);
  }

  /** Mode, puis ce que le mode montre : la page et son champ, ou l'écran du menu et son clavier. */
  function pushState(force = false): void {
    if (!active || pairing?.session() !== 'paired') return;
    const m = mode();
    if (force || m !== modeSent) {
      modeSent = m;
      // Ce qui était en cours d'injection pour l'autre mode est oublié ; un bouton tenu, relâché.
      generation++;
      releaseButtons();
      pageSent = '';
      fieldSent = 'null';
      screenSent = '';
      entriesSent = '';
      cursorSent = -2;
      menusSent = '';
      ranksTablesSent = '';
      ranksSent = '';
      chatSent = '';
      communitySent = '';
      jukeboxSent = '';
      jukeboxTime = undefined;
      sendTo(active, { t: 'mode', mode: m });
      force = true;
    }
    pushShots(force);
    showPointer(m === 'browser');
    if (m === 'browser') {
      pushPage(force);
      pushField(force);
      return;
    }
    pushScreen(force);
    pushMenuField(force);
    pushEntries(force);
    pushMenus(force);
    pushRanks(force);
    pushChat(force);
    pushCommunity(force);
    pushJukebox(force);
  }

  /** Une image du Juke-box (adresse du protocole des médias) sous jeton, réduite à `max` pixels ; rien d'autre. */
  function thumb(url: string | undefined, max: number): string | undefined {
    const file = url ? mediaPathFromUrl(url) : undefined;
    return file ? images.src(file, max) : undefined;
  }

  /**
   * Juke-box : le lecteur quand il change (niveau, liste, morceau, modes), et le temps du morceau quand
   * il s'écarte de ce que le téléphone en déduit (pause, avance, morceau suivant). Les images partent
   * sous jeton, réduites (miniatures 160 px, pochette 480 px).
   */
  function pushJukebox(force = false): void {
    if (!active || !menu?.jukebox || pairing?.session() !== 'paired' || mode() === 'browser') return;
    let j: RemoteJukebox;
    try {
      j = menu.jukebox();
    } catch (error) {
      journalIncident('Télécommande : Juke-box illisible pour le téléphone', error); // i18n-ignore : journal
      return;
    }
    const v = j.view;
    const shown = {
      open: j.open,
      title: j.title,
      ...(j.detail ? { detail: j.detail } : {}),
      ...(j.reason ? { reason: j.reason } : {}),
      ...(v
        ? {
            level: v.level,
            header: v.header,
            ...(v.empty ? { empty: v.empty } : {}),
            rows: v.list.rows.map(({ image, mosaic, focus: _f, ...r }) => {
              const src = thumb(image, 160);
              const tiles = mosaic?.map((m) => thumb(m, 120)).filter((m): m is string => Boolean(m));
              return { ...r, ...(src ? { image: src } : {}), ...(tiles?.length ? { mosaic: tiles } : {}) };
            }),
            ...(v.now
              ? (({ image, seeking: _s, ...now }) => {
                  const src = thumb(image, 480);
                  return { now: { ...now, ...(src ? { image: src } : {}) } };
                })(v.now)
              : {}),
          }
        : {}),
    };
    const text = JSON.stringify(shown);
    if (force || text !== jukeboxSent) {
      jukeboxSent = text;
      sendTo(active, { t: 'jukebox', ...shown });
    }
    const time = v?.now ? j.time : undefined;
    if (!time || time.key !== v?.now?.key) {
      if (jukeboxTime) sendTo(active, { t: 'jb-time' });
      jukeboxTime = undefined;
      return;
    }
    const now = Date.now();
    const guess = jukeboxTime && jukeboxTime.key === time.key ? jukeboxTime.position + (jukeboxTime.paused ? 0 : (now - jukeboxTime.at) / 1000) : undefined;
    if (!force && guess !== undefined && jukeboxTime!.paused === time.paused && Math.abs(guess - time.position) < 1.5) return;
    jukeboxTime = { key: time.key, position: time.position, paused: time.paused, at: now };
    sendTo(active, { t: 'jb-time', key: time.key, position: time.position, ...(time.duration !== undefined ? { duration: time.duration } : {}), paused: time.paused });
  }

  /**
   * Communauté : les conversations (et la pastille des non-lus), le fil ouvert ; relues au plus toutes
   * les MENUS_MS, envoyées quand elles changent. Les pastilles partent sous jeton (remote-images.ts).
   */
  function pushCommunity(force = false): void {
    if (!active || !menu?.community || pairing?.session() !== 'paired' || mode() === 'browser') return;
    const now = Date.now();
    if (!force && now - communityAt < MENUS_MS) {
      if (!communityTimer) {
        communityTimer = setTimeout(() => {
          communityTimer = undefined;
          pushCommunity();
        }, MENUS_MS - (now - communityAt));
        communityTimer.unref?.();
      }
      return;
    }
    clearTimeout(communityTimer);
    communityTimer = undefined;
    communityAt = now;
    let c: RemoteCommunity;
    try {
      c = menu.community(communityOpen, profileOpen, roomOpen, pageOpen);
    } catch (error) {
      journalIncident('Télécommande : messagerie illisible pour le téléphone', error); // i18n-ignore : journal
      return;
    }
    const face = (a: AvatarView): AvatarView => remoteAvatar(images, a);
    // Chaque pastille sous un jeton de la télécommande : jamais un chemin de la borne.
    const people = c.people
      ? {
          ...c.people,
          requests: c.people.requests.map((r) => ({ ...r, avatar: face(r.avatar) })),
          groups: Object.fromEntries(Object.entries(c.people.groups).map(([id, groups]) => [id, groups.map((g) => ({ ...g, rows: g.rows.map((r) => ({ ...r, avatar: face(r.avatar) })) }))])),
        }
      : undefined;
    const groups = c.groups
      ? {
          ...c.groups,
          invitations: c.groups.invitations.map((i) => ({ ...i, avatar: face(i.avatar) })),
          publics: c.groups.publics.map((p) => ({ ...p, avatars: p.avatars.map(face) })),
        }
      : undefined;
    const instant = c.instant
      ? {
          ...c.instant,
          games: c.instant.games.map((g) => ({ ...g, avatars: g.avatars.map(face) })),
          ...(c.instant.mine ? { mine: { ...c.instant.mine, seats: c.instant.mine.seats.map((s) => ({ ...s, avatar: face(s.avatar) })) } } : {}),
        }
      : undefined;
    const shown: RemoteCommunity = {
      ...c,
      rows: c.rows.map((r) => ({ ...r, avatar: face(r.avatar) })),
      ...(people ? { people } : {}),
      ...(groups ? { groups } : {}),
      ...(instant ? { instant } : {}),
      ...(c.thread ? { thread: { ...c.thread, avatar: face(c.thread.avatar) } } : {}),
      ...(c.profile ? { profile: { ...c.profile, avatar: face(c.profile.avatar) } } : {}),
    };
    const text = JSON.stringify(shown);
    if (!force && text === communitySent) return;
    communitySent = text;
    sendTo(active, { t: 'community', ...shown });
  }

  /**
   * Vue Scores : la liste des tables, puis le tableau montré, quand ils changent (une partie
   * finie, un score reçu d'une autre borne, la table choisie à la borne). Relus au plus toutes les
   * RANKS_MS ; un changement venu entre-temps part à la fin du délai.
   */
  function pushRanks(force = false): void {
    if (!active || !menu || !ranksWatch || pairing?.session() !== 'paired' || mode() === 'browser') return;
    const now = Date.now();
    if (!force && now - ranksAt < RANKS_MS) {
      if (!ranksTimer) {
        ranksTimer = setTimeout(() => {
          ranksTimer = undefined;
          pushRanks();
        }, RANKS_MS - (now - ranksAt));
        ranksTimer.unref?.();
      }
      return;
    }
    clearTimeout(ranksTimer);
    ranksTimer = undefined;
    ranksAt = now;
    const ranks = menu.ranks;
    if (!ranks) {
      const text = 'absent';
      if (text !== ranksSent) sendTo(active, { t: 'ranks', v: ranksVersion, i: -1, follow: true, scope: ranksWatch.scope, period: ranksWatch.period, empty: { title: t('Classements indisponibles'), detail: t('Cette borne ne tient pas de tableau des scores.') } });
      ranksSent = text;
      return;
    }
    let tables: ReturnType<RemoteRanks['tables']>;
    let shown: ReturnType<RemoteRanks['board']>;
    let allShown: ReturnType<RemoteRanks['all']> | undefined;
    try {
      tables = ranks.tables();
      // La table choisie au téléphone a disparu (supprimée à la borne) : il suit de nouveau celle de la borne.
      if (ranksWatch.file && !tables.files.includes(ranksWatch.file)) ranksWatch = { scope: ranksWatch.scope, period: ranksWatch.period };
      shown = ranksWatch.all ? { empty: { title: '', detail: '' } } : ranks.board(ranksWatch.file, ranksWatch.scope, ranksWatch.period);
      if (ranksWatch.all) allShown = ranks.all(ranksWatch.scope, ranksWatch.period);
    } catch (error) {
      journalIncident('Télécommande : classements illisibles pour le téléphone', error); // i18n-ignore : journal
      return;
    }
    const { files, ...list } = tables;
    const items = JSON.stringify(list.items);
    if (items !== ranksItems) {
      ranksItems = items;
      ranksVersion++;
      ranksFiles = files;
    }
    const listText = JSON.stringify({ v: ranksVersion, ...list });
    if (force || listText !== ranksTablesSent) {
      ranksTablesSent = listText;
      sendTo(active, { t: 'ranks-tables', v: ranksVersion, ...list });
    }
    // Toutes les tables : une ligne par table, chacune par son rang dans la liste envoyée.
    if (allShown) {
      const all = 'all' in allShown ? { all: allShown.all } : { empty: allShown.empty };
      const allText = JSON.stringify({ v: ranksVersion, scope: ranksWatch.scope, period: ranksWatch.period, ...all });
      if (!force && allText === ranksSent) return;
      ranksSent = allText;
      sendTo(active, { t: 'ranks', v: ranksVersion, i: -1, follow: false, every: true, scope: ranksWatch.scope, period: ranksWatch.period, ...all });
      return;
    }
    const i = shown.file ? ranksFiles.indexOf(shown.file) : -1;
    const content = 'board' in shown ? { board: shown.board } : { empty: shown.empty };
    const text = JSON.stringify({ v: ranksVersion, i, follow: !ranksWatch.file, scope: ranksWatch.scope, period: ranksWatch.period, ...content });
    if (!force && text === ranksSent) return;
    ranksSent = text;
    sendTo(active, { t: 'ranks', v: ranksVersion, i, follow: !ranksWatch.file, scope: ranksWatch.scope, period: ranksWatch.period, ...content });
  }

  /** Le téléphone ouvre la vue Scores, ou y change de table, de portée ou de période. */
  function watchRanks(m: Extract<PhoneMessage, { t: 'ranks' }>): void {
    if (mode() === 'browser') return;
    // Un rang de la liste envoyée ; une liste dépassée depuis : la table reste celle d'avant.
    const picked = m.table && m.table.v === ranksVersion ? ranksFiles[m.table.i] : undefined;
    const keep = m.table && m.table.v !== ranksVersion ? ranksWatch?.file : undefined;
    const file = picked ?? keep;
    // « Toutes les tables » garde la table choisie pour le retour à « Une table ».
    ranksWatch = { scope: m.scope, period: m.period, ...(file ? { file } : m.all ? (ranksWatch?.file ? { file: ranksWatch.file } : {}) : {}), ...(m.all ? { all: true as const } : {}) };
    pushRanks(true);
  }

  /** Pendant une partie : le fil de la messagerie, envoyé quand il change (null : plus rien à montrer). */
  function pushChat(force = false): void {
    if (!active || !menu?.chat || pairing?.session() !== 'paired') return;
    let chat: RemoteChat | undefined;
    try {
      chat = mode() === 'game' ? menu.chat() : undefined;
    } catch (error) {
      journalIncident('Télécommande : fil de la messagerie illisible pour le téléphone', error); // i18n-ignore : journal
      return;
    }
    const text = JSON.stringify(chat ?? null);
    if (!force && text === chatSent) return;
    chatSent = text;
    sendTo(active, { t: 'chat', chat: chat ?? null });
  }

  /**
   * L'écran affiché et ses entrées (accès direct) : tout l'écran quand son contenu change (nouvelle
   * version), seulement l'entrée choisie quand elle seule bouge (un flipper sur une longue liste).
   */
  function pushEntries(force = false): void {
    if (!active || !menu?.entries || pairing?.session() !== 'paired') return;
    let e: MenuEntries;
    try {
      e = menu.entries({ media: wantsMedia });
    } catch (error) {
      journalIncident('Télécommande : écran du front-end illisible pour le téléphone', error); // i18n-ignore : journal
      return;
    }
    gameButtons = mode() === 'game' && e.kind === 'ingame' && Boolean(e.buttons);
    // Une entrée sans geste part grisée : le téléphone ne propose rien que la borne ne ferait pas. Les
    // images d'une table, sous jeton et réduites (médaillon 128 px, fronton 360 px).
    const art = (a: MenuEntry['art']) => {
      const wheel = thumb(a?.wheel, 128);
      const media = thumb(a?.media, 360);
      const small = thumb(a?.thumb, 120);
      return wheel || media || small ? { art: { ...(wheel ? { wheel } : {}), ...(media ? { media } : {}), ...(small ? { thumb: small } : {}) } } : {};
    };
    const collections = e.collections ? { ...e.collections, items: e.collections.items.map(({ pick: _p, ...c }) => c) } : undefined;
    const shown = remoteEntries({
      ...e,
      items: e.items.map(({ pick, focus: _f, art: a, ...rest }) => ({ ...(pick ? rest : { ...rest, quiet: true }), ...art(a) })),
      ...(collections ? { collections } : {}),
    });
    const { current, ...content } = shown;
    const text = JSON.stringify(content);
    if (force || text !== entriesSent) {
      entriesSent = text;
      entriesVersion++;
      entriesShapes.set(entriesVersion, remoteEntriesShape(shown));
      if (entriesShapes.size > ENTRIES_SHAPES_KEPT) entriesShapes.delete(entriesShapes.keys().next().value!);
      entriesPicks = e.items.slice(0, shown.items.length).map((i) => i.pick);
      entriesFocus = e.items.slice(0, shown.items.length).map((i) => i.focus);
      collectionPicks = e.collections?.items.map((c) => c.pick) ?? [];
      cursorSent = current;
      sendTo(active, { t: 'entries', v: entriesVersion, ...shown });
      return;
    }
    if (current === cursorSent) return;
    cursorSent = current;
    sendTo(active, { t: 'cursor', v: entriesVersion, current });
  }

  /**
   * Tous les menus de la borne (remoteMenuTree) : relus au plus toutes les MENUS_MS, envoyés quand ils
   * changent. Un changement venu entre-temps (mode invité activé…) part à la fin du délai, jamais perdu.
   */
  function pushMenus(force = false): void {
    if (!active || !menu?.menus || pairing?.session() !== 'paired') return;
    const now = Date.now();
    if (!force && now - menusAt < MENUS_MS) {
      if (!menusTimer) {
        menusTimer = setTimeout(() => {
          menusTimer = undefined;
          pushMenus();
        }, MENUS_MS - (now - menusAt));
        menusTimer.unref?.();
      }
      return;
    }
    clearTimeout(menusTimer);
    menusTimer = undefined;
    menusAt = now;
    let menus: RemoteMenus;
    try {
      menus = menu.menus();
    } catch (error) {
      journalIncident('Télécommande : arbre des menus illisible pour le téléphone', error); // i18n-ignore : journal
      return;
    }
    const text = JSON.stringify(menus);
    if (!force && text === menusSent) return;
    menusSent = text;
    sendTo(active, { t: 'menus', ...menus });
  }

  function pushScreen(force = false): void {
    if (!active || !menu) return;
    const sc = menu.screen();
    const state = { title: sc.title.slice(0, 120), item: (sc.item ?? '').slice(0, 120), zone: (sc.zone ?? '').slice(0, 40) };
    const text = JSON.stringify(state);
    if (!force && text === screenSent) return;
    screenSent = text;
    sendTo(active, { t: 'screen', ...state });
  }

  /** Le clavier à l'écran : il part avec son texte ; un mot de passe (`password`) y reste masqué au téléphone. */
  function pushMenuField(force = false): void {
    if (!active || !menu) return;
    const f = mode() === 'menu' ? menu.field() : undefined;
    const state = f ? { id: f.id, kind: f.kind, label: f.label.slice(0, 60), value: f.value.slice(0, 512) } : null;
    const text = JSON.stringify(state);
    if (!force && text === fieldSent) return;
    fieldSent = text;
    sendTo(active, { t: 'field', field: state });
  }

  function pageState(): Record<string, unknown> | undefined {
    if (!target && external) {
      const p = external.page();
      // `mirror` : le miroir de la fenêtre est possible ; la page du téléphone n'en propose le bouton que dans ce cas.
      return { page: { title: p.title.slice(0, 120), host: p.host, canBack: true, canForward: false }, actions: external.actions(), ...(external.capture ? { mirror: true } : {}) };
    }
    if (!target || target.view.webContents?.isDestroyed() !== false) return undefined;
    const wc = target.view.webContents;
    let host = '';
    try {
      host = new URL(wc.getURL()).hostname.replace(/^www\./, '');
    } catch {
      host = '';
    }
    const search = target.search?.();
    return {
      page: { title: wc.getTitle().slice(0, 120), host, canBack: wc.navigationHistory.canGoBack(), canForward: wc.navigationHistory.canGoForward() },
      actions: target.actions(),
      ...(search ? { search } : {}),
    };
  }

  function pushPage(force = false): void {
    if (!active || pairing?.session() !== 'paired' || (!target && !external)) return;
    const state = pageState();
    const text = JSON.stringify(state ?? null);
    if (!state || (!force && text === pageSent)) return;
    pageSent = text;
    sendTo(active, { t: 'page', ...state });
  }

  /**
   * Le champ qui a le clavier part au téléphone quand il change (autre champ, autre libellé), ou
   * après un clic, Tab ou Entrée, avec son texte, que le téléphone reprend. Pas à chaque relevé :
   * le texte change pendant qu'on tape au téléphone, et le renvoyer effacerait ce qui est en route.
   */
  function pushField(force = false): void {
    if (!active || pairing?.session() !== 'paired' || (!target && !external)) return;
    const key = JSON.stringify(field ? { where: typingIn, kind: field.kind, label: field.label } : null);
    if (!force && !fieldFresh && key === fieldSent) return;
    fieldSent = key;
    fieldFresh = false;
    sendTo(active, { t: 'field', field: field ?? null });
  }

  /** Le champ qui a le clavier, là où le téléphone tape (page ou bandeau), dans le premier cadre qui en a un. */
  async function probeField(fresh = false): Promise<void> {
    if (fresh) fieldFresh = true;
    const contents = typingContents();
    if (!target || !contents || pairing?.session() !== 'paired') return;
    // Le cadre qui a le focus d'abord ; sans focus nulle part (fenêtre en arrière-plan), le champ resté actif.
    let found: RemoteField | undefined;
    // Le cadre principal d'une page tombée ou en train de changer de processus est « disposé » : sa
    // lecture lève. Rejet non traité à chaque battement jusqu'au 10/11/2026 ; ici, pas de champ.
    let frames: Electron.WebFrameMain[];
    try {
      frames = contents.mainFrame.framesInSubtree;
    } catch {
      frames = [];
    }
    for (const frame of frames) {
      let one: RemoteField | undefined;
      try {
        one = readRemoteField(await settleWithin(frame.executeJavaScript(REMOTE_FOCUS_PROBE), PROBE_MAX_MS));
      } catch {
        one = undefined;
      }
      if (one && (one.focused || !found)) found = one;
      if (found?.focused) break;
    }
    field = found && { kind: found.kind, label: found.label, ...(found.value !== undefined ? { value: found.value } : {}) };
    pushField();
    pushPage();
  }

  /**
   * Le champ qui a le clavier dans la fenêtre externe (Edge), demandé à Windows : sa nature seulement
   * (mot de passe ou texte), jamais son texte. Un mot de passe y est ainsi masqué au téléphone.
   */
  async function probeExternalField(): Promise<void> {
    const ext = external;
    const pid = ext?.pid?.();
    if (!ext || !pid || target || !active || pairing?.session() !== 'paired') return;
    const kind = await externalField.read(pid);
    if (external !== ext || target) return;
    field = kind ? { kind, label: '' } : undefined;
    pushField();
  }

  // --- Injection dans la page -------------------------------------------------

  function wc(): WebContents | undefined {
    const contents = target?.view.webContents;
    return contents && !contents.isDestroyed() ? contents : undefined;
  }

  /** Toute la fenêtre « Récupérer » : le pointeur va du bandeau au bas de la page. */
  function area(): { width: number; height: number } {
    const [width, height] = target && !target.win.isDestroyed() ? target.win.getContentSize() : [1, 1];
    return { width: Math.max(1, width ?? 1), height: Math.max(1, height ?? 1) };
  }

  function zoneContents(zone: Zone): WebContents | undefined {
    const contents = zone === 'bar' ? target?.win.webContents : target?.view.webContents;
    return contents && !contents.isDestroyed() ? contents : undefined;
  }

  /** Là où vont le texte et les touches du téléphone. */
  function typingContents(): WebContents | undefined {
    return zoneContents(typingIn);
  }

  /** Ce qui est sous le pointeur : la page (coordonnées de la page) ou le bandeau (celles de la fenêtre). */
  function under(): { zone: Zone; contents: WebContents; x: number; y: number } | undefined {
    if (!target) return undefined;
    const page = target.view.getBounds();
    const zone: Zone = at.x >= page.x && at.x < page.x + page.width && at.y >= page.y && at.y < page.y + page.height ? 'page' : 'bar';
    const contents = zoneContents(zone);
    if (!contents) return undefined;
    return zone === 'page' ? { zone, contents, x: Math.round(at.x - page.x), y: Math.round(at.y - page.y) } : { zone, contents, x: Math.round(at.x), y: Math.round(at.y) };
  }

  /** La souris sur place, là où est le pointeur ; la zone quittée sort du survol. */
  function hover(): ReturnType<typeof under> {
    const here = under();
    if (!here) return undefined;
    if (hoverIn && hoverIn !== here.zone) zoneContents(hoverIn)?.sendInputEvent({ type: 'mouseLeave', x: -1, y: -1 });
    hoverIn = here.zone;
    here.contents.sendInputEvent({ type: 'mouseMove', x: here.x, y: here.y });
    return here;
  }

  function key(contents: WebContents, keyCode: string, modifiers: ('shift')[] = []): void {
    contents.sendInputEvent({ type: 'keyDown', keyCode, modifiers });
    // Entrée et Espace ont aussi leur caractère : sans lui, un formulaire ne part pas.
    if (keyCode === 'Return') contents.sendInputEvent({ type: 'char', keyCode: '\r', modifiers });
    if (keyCode === 'Space') contents.sendInputEvent({ type: 'char', keyCode: ' ', modifiers });
    contents.sendInputEvent({ type: 'keyUp', keyCode, modifiers });
  }

  const KEY_CODES = { Enter: 'Return', Tab: 'Tab', Backspace: 'Backspace', ArrowLeft: 'Left', ArrowRight: 'Right', ArrowUp: 'Up', ArrowDown: 'Down', Space: 'Space' } as const;

  /**
   * Du texte là où est le curseur : un saut de ligne (zone de texte) par la touche Entrée, le reste
   * caractère par caractère (typeChars : accents, émojis), comme un clavier. Jamais insertText : sans
   * élément qui a le focus dans la page (après Tab, ou quand la page déplace le focus, comme celle de
   * Google entre ses étapes), il faisait tomber le rendu de la page (PinCab, 10/11/2026).
   */
  function typeText(contents: WebContents, text: string): void {
    for (const [i, part] of text.split('\n').entries()) {
      if (i) key(contents, 'Return');
      if (part) typeChars(contents, part);
    }
  }

  async function inject(message: PhoneMessage): Promise<void> {
    if (opts.allowControl?.() === false) return;
    if (mode() !== 'browser') return injectMenu(message);
    if (!target && external) return injectExternal(external, message);
    if (!target || !wc()) return;
    switch (message.t) {
      case 'move': {
        const now = Date.now();
        speed = smoothSpeed(speed, message, now - lastMoveAt);
        lastMoveAt = now;
        at = movePointer(at, { ...message, speed }, area());
        hover();
        placePointer();
        return;
      }
      case 'click': {
        if (message.button === 'right') menuUntil = Date.now() + MENU_MS;
        const here = hover();
        if (!here) return;
        // Le texte et les touches suivront là où l'on a cliqué : la page, ou le bandeau (son champ de recherche).
        typingIn = here.zone;
        here.contents.focus();
        here.contents.sendInputEvent({ type: 'mouseDown', x: here.x, y: here.y, button: message.button, clickCount: message.count });
        here.contents.sendInputEvent({ type: 'mouseUp', x: here.x, y: here.y, button: message.button, clickCount: message.count });
        flashPointer();
        setTimeout(() => void probeField(true), 180);
        return;
      }
      case 'scroll': {
        const { deltaX, deltaY } = wheelFor(message);
        // Toujours la page (le bandeau ne défile pas), au plus près du pointeur s'il est dans le bandeau.
        const contents = zoneContents('page');
        if (!contents) return;
        const page = target.view.getBounds();
        const x = Math.round(Math.min(Math.max(at.x - page.x, 0), page.width - 1));
        const y = Math.round(Math.min(Math.max(at.y - page.y, 0), page.height - 1));
        // La souris d'abord sur place : après un chargement, Chromium perd une molette qu'aucun mouvement n'a précédée (banc du 06/11/2026).
        contents.sendInputEvent({ type: 'mouseMove', x, y });
        contents.sendInputEvent({ type: 'mouseWheel', x, y, deltaX, deltaY, hasPreciseScrollingDeltas: true, canScroll: true });
        return;
      }
      case 'text': {
        const contents = typingContents();
        if (!contents) return;
        contents.focus();
        for (let i = 0; i < message.del; i++) key(contents, 'Backspace');
        typeText(contents, message.ins);
        return;
      }
      case 'set': {
        // Champ repris au téléphone : tout son texte, remplacé par celui du téléphone, comme un
        // collage (Ctrl+A puis le texte, ou Effacer s'il est vide). Juste où que le curseur soit
        // dans le champ de la borne et où que l'on ait corrigé sur le téléphone.
        const contents = typingContents();
        if (!contents) return;
        contents.focus();
        contents.sendInputEvent({ type: 'keyDown', keyCode: 'A', modifiers: ['control'] });
        contents.sendInputEvent({ type: 'keyUp', keyCode: 'A', modifiers: ['control'] });
        if (message.value) typeText(contents, message.value);
        else key(contents, 'Backspace');
        return;
      }
      case 'key': {
        const contents = typingContents();
        if (!contents) return;
        contents.focus();
        key(contents, KEY_CODES[message.key], message.shift ? ['shift'] : []);
        if (message.key === 'Tab' || message.key === 'Enter') setTimeout(() => void probeField(true), 180);
        return;
      }
      case 'nav':
        target.nav(message.action);
        return;
      case 'act': {
        const fromMenu = menuItems.get(message.id);
        if (fromMenu) {
          menuItems = new Map();
          return fromMenu();
        }
        target.act(message.id);
        return;
      }
      case 'search':
        target.runSearch?.(message.query, message.engine);
        return;
      default:
        return;
    }
  }

  /** Dans la fenêtre d'un autre programme : la vraie souris, sans sortir de la fenêtre, et le clavier de Windows. */
  function injectExternal(ext: ExternalTarget, message: PhoneMessage): void {
    switch (message.t) {
      case 'move': {
        const r = ext.rect();
        if (!r) return;
        // Le pavé couvre le rectangle de la fenêtre : s'il est petit, le pointeur est coincé ; le journal le dit.
        const rectKey = `${Math.round(r.width)} × ${Math.round(r.height)} en ${Math.round(r.x)}, ${Math.round(r.y)}`;
        if (rectKey !== padRect) {
          padRect = rectKey;
          log(`Télécommande : pavé tactile sur une fenêtre de ${rectKey}.`); // i18n-ignore : journal
        }
        const now = Date.now();
        speed = smoothSpeed(speed, message, now - lastMoveAt);
        lastMoveAt = now;
        at = movePointer(at, { ...message, speed }, { width: Math.max(1, r.width), height: Math.max(1, r.height) });
        ext.pointer(r.x + at.x, r.y + at.y);
        return;
      }
      case 'click': {
        const r = ext.rect();
        if (r) ext.pointer(r.x + at.x, r.y + at.y);
        ext.click(message.button === 'right' ? 'right' : 'left', message.count);
        return;
      }
      case 'scroll': {
        const { deltaX, deltaY } = wheelFor(message);
        ext.scroll(deltaX, deltaY);
        return;
      }
      case 'text':
        ext.text(message.del, message.ins);
        return;
      case 'set':
        ext.set(message.value);
        return;
      case 'key':
        ext.key(message.key, Boolean(message.shift));
        return;
      case 'nav':
        ext.nav(message.action);
        return;
      case 'act':
        ext.act(message.id);
        return;
      default:
        return;
    }
  }

  /** Les boutons du téléphone pilotent-ils la borne : au menu, ou les réglages en partie ouverts pendant une partie. */
  function buttonsLive(): boolean {
    return mode() === 'menu' || (mode() === 'game' && gameButtons);
  }

  /** Au menu : les boutons, le clavier à l'écran, l'envoi, l'accès direct. Les gestes du navigateur arrivés en retard sont ignorés. */
  function injectMenu(message: PhoneMessage): void {
    if (opts.allowControl?.() === false) return;
    if (!menu) return;
    switch (message.t) {
      case 'btn':
        if (buttonsLive()) button(message.b, message.down);
        return;
      case 'pick': {
        // Une entrée de l'écran que le téléphone a reçu ; l'écran a changé depuis : rien (le nouveau est déjà parti).
        if (!sameScreen(message.v)) return;
        const pick = entriesPicks[message.i];
        if (!pick) return;
        releaseButtons();
        pick();
        return;
      }
      case 'focus': {
        if (!sameScreen(message.v)) return;
        const focus = entriesFocus[message.i];
        if (!focus) return;
        releaseButtons();
        focus();
        return;
      }
      case 'collection': {
        // Une collection de l'écran reçu ; l'écran a changé depuis : rien.
        if (!sameScreen(message.v)) return;
        const pick = collectionPicks[message.i];
        if (!pick) return;
        releaseButtons();
        pick();
        return;
      }
      case 'open':
        // L'identifiant est vérifié par le menu (remoteMenuTarget, mode invité) ; jamais pendant « Récupérer ».
        if (mode() === 'browser') return;
        log(`Télécommande : menu « ${message.id} » demandé depuis le téléphone.`); // i18n-ignore : journal
        releaseButtons();
        menu.open?.(message.id);
        return;
      case 'chat-send':
        // Au menu (Communauté) comme pendant une partie : la borne vérifie l'ami, le texte, le mode invité et ses réglages.
        menu.chatSend?.(message.key, message.text);
        pushCommunity(true);
        return;
      case 'chat-react':
        menu.chatReact?.(message.key, message.target, message.kind);
        pushCommunity(true);
        return;
      case 'room-send':
        menu.roomSend?.(message.text, roomOpen);
        pushCommunity(true);
        return;
      case 'room-act':
        // La borne retrouve la ligne dans ce salon et vérifie le geste (rooms-menu.ts, remoteAct).
        menu.roomAct?.(message.room, message.line, message.a, message.reason);
        pushCommunity(true);
        return;
      case 'profile-act':
        // L'action est retrouvée par son identité dans le profil refait par la borne ; elle vérifie tout.
        menu.profileAct?.(message.key, message.a);
        pushCommunity(true);
        return;
      case 'friend-answer':
        menu.friendAnswer?.(message.key, message.yes);
        pushCommunity(true);
        return;
      case 'group-act':
        // La borne retrouve le groupe et vérifie le geste (groups-menu.ts, remoteAct).
        menu.groupAct?.(message.a, message.g, message.key);
        pushCommunity(true);
        return;
      case 'activity-act':
        // La borne retrouve la ligne par sa référence (activity-menu.ts, remoteOpen) ; effacer, déjà confirmé au téléphone.
        menu.activityAct?.(message.a, message.ref);
        pushCommunity(true);
        return;
      case 'instant-act':
        // La borne retrouve la partie, la table ou l'ami, et vérifie le geste (instant-menu.ts, remoteAct).
        menu.instantAct?.(message.a, { ...(message.id ? { id: message.id } : {}), ...(message.table ? { table: message.table } : {}), ...(message.count ? { count: message.count } : {}), ...(message.key ? { key: message.key } : {}) });
        pushCommunity(true);
        return;
      case 'typing':
        // Le menu vérifie tout (ami, membre, salon, réglages) ; un signal de trop n'envoie rien (au plus un toutes les 3 s).
        menu.typing?.(message.key, message.on, roomOpen);
        return;
      case 'set':
        // Le clavier à l'écran n'a qu'une ligne : un saut de ligne (permis pour une zone de texte d'une page) y devient une espace.
        if (mode() === 'menu') menu.setText(message.value.replace(/\n/g, ' '));
        return;
      case 'key':
        if (mode() === 'menu' && message.key === 'Enter') menu.enter();
        return;
      default:
        return;
    }
  }

  /**
   * La page dit ce qu'elle a obtenu du nom : passée par lui, nom injoignable depuis ce téléphone
   * (pas de « .local » avant Android 12, Wi-Fi qui isole les appareils), ou autre borne au même nom.
   * Le seul témoin du dernier maillon : gardé pour la Santé, dit une fois au journal.
   */
  function phoneNameResult(result: RemotePhoneNameResult): void {
    const device = pairing?.current()?.device ?? t('Téléphone');
    opts.names?.phoneResult(result, device);
    const said = `${device}:${result}`;
    if (nameHeard.has(said)) return;
    nameHeard.add(said);
    const name = localName() ?? '?';
    log(
      result === 'ok'
        ? `Télécommande : le téléphone gardé (${device}) passe par le nom ${name}.` // i18n-ignore : journal
        : result === 'other'
          ? `Télécommande : pour le téléphone gardé (${device}), le nom ${name} mène à une autre machine, qui n'a pas sa clé ; il reste sur l'adresse IP.` // i18n-ignore : journal
          : `Télécommande : le téléphone gardé (${device}) ne joint pas la borne par son nom ${name} (navigateur d'Android, sans mDNS, ou Wi-Fi qui isole les appareils) ; il reste sur l'adresse IP.`, // i18n-ignore : journal
    );
    tick();
    menu?.changed();
  }

  function handle(link: Link, message: PhoneMessage): void {
    if (message.t === 'bye') {
      log('Télécommande : le téléphone s’est déconnecté.'); // i18n-ignore : journal
      mirror.stop();
      if (upload?.link === link) void abortUpload(undefined);
      pairing?.end();
      link.ws.close();
      active = undefined;
      showPointer(false);
      releaseButtons();
      tick();
      settle();
      return;
    }
    if (pairing?.session() !== 'paired' || message.t === 'ping') return;
    // Ce que la page a obtenu du nom : pas un geste (l'inactivité ne repart pas).
    if (message.t === 'name') return phoneNameResult(message.r);
    // Miroir : l'accusé d'une image n'est pas un geste non plus ; la demande, les appuis et les glissements en sont.
    if (message.t === 'mirror-ack') return mirror.ack(message.n);
    lastActivity = Date.now();
    if (message.t === 'mirror') return mirror.request(message.on, { w: message.w, h: message.h });
    if (message.t === 'tap') return mirror.tap(message);
    if (message.t === 'mscroll') return mirror.scroll(message);
    if (message.t === 'mzoom') return mirror.zoom(message);
    // L'envoi ne passe pas par la file des gestes : sa réponse ne doit pas attendre une injection.
    if (message.t === 'up') return void startUpload(link, message);
    // Les classements non plus : une lecture, sans geste injecté à la borne.
    if (message.t === 'ranks') return watchRanks(message);
    // Grille du menu des tables : la borne joint (ou cesse de joindre) l'image du fronton de chaque table.
    if (message.t === 'grid') {
      wantsMedia = message.on;
      pushEntries();
      return;
    }
    // Volume de la borne : dans tous les modes (menu, partie, applications) ; le niveau repart aussitôt.
    if (message.t === 'vol') {
      let state: RemoteVolumeState = { none: t('Le son de la borne ne se règle pas d’ici : aucune sortie audio trouvée.') };
      try {
        state = opts.volume?.(message.c, message.p) ?? state;
      } catch (error) {
        journalIncident('Télécommande : volume de la borne illisible', error); // i18n-ignore : journal
        state = { none: t('Le son de la borne ne se règle pas d’ici : Windows ne répond pas ({raison}).', { raison: (error as Error).message }) };
      }
      // La réglette dit toujours pourquoi : `none` (rien à régler) ou `note` (réglé, avec un bémol).
      sendTo(link, 'none' in state ? { t: 'volume', none: state.none } : { t: 'volume', percent: state.percent, muted: state.muted, ...(state.note ? { note: state.note } : {}) });
      return;
    }
    // Captures pour un rapport : dans tous les modes (menu, partie, navigateur) ; la liste repart d'elle-même (pushShots).
    if (message.t === 'shots') {
      const c = opts.captures;
      if (!c) return sendTo(link, { t: 'shots-no', text: t('Captures indisponibles sur cette borne.') });
      void c.screens().then(
        (text) => void (text && active === link && sendTo(link, { t: 'shots-no', text })),
        (error: unknown) => journalIncident('Télécommande : capture des écrans impossible', error), // i18n-ignore : journal
      );
      return;
    }
    if (message.t === 'shots-drop') return opts.captures?.drop(message.id);
    // « Signaler un problème » à la borne : au menu seulement (la borne vérifie aussi le mode invité).
    if (message.t === 'shots-report') {
      if (mode() === 'menu') opts.captures?.report();
      return;
    }
    // Juke-box : une commande du lecteur, vérifiée par la borne ; ce qui change part aussitôt.
    if (message.t === 'jb') {
      if (mode() === 'browser') return;
      releaseButtons();
      menu?.jukeboxAct?.(message.op, message.key, message.fraction);
      pushJukebox();
      return;
    }
    // Communauté : le fil ouvert au téléphone (aucun geste injecté) ; son contenu part aussitôt.
    if (message.t === 'chat-open') {
      communityOpen = message.key;
      pushCommunity(true);
      return;
    }
    // Le salon choisi au téléphone (ou celui de la borne) : son journal part aussitôt.
    if (message.t === 'room-open') {
      roomOpen = message.room;
      pushCommunity(true);
      return;
    }
    // Une page plein écran ouverte (ou refermée) au téléphone : la borne en envoie le détail tant qu'elle l'est.
    if (message.t === 'page-open') {
      pageOpen = message.page;
      pushCommunity(true);
      return;
    }
    // Le profil d'un joueur ouvert (ou refermé) au téléphone : la borne l'envoie tant qu'il l'est.
    if (message.t === 'profile-open') {
      profileOpen = message.key;
      pushCommunity(true);
      return;
    }
    if (message.t === 'ranks-off') {
      ranksWatch = undefined;
      clearTimeout(ranksTimer);
      ranksTimer = undefined;
      return;
    }
    if (message.t === 'up-cancel') {
      if (upload?.link === link) {
        log('Télécommande : envoi annulé depuis le téléphone.'); // i18n-ignore : journal
        void abortUpload(undefined);
      }
      return;
    }
    const run = generation;
    // Un geste qui échoue (page fermée ou tombée entre-temps) est noté et oublié ; un geste qui ne
    // répond plus ne bloque pas les suivants (une page tombée ne rend jamais la main).
    queue = queue.then(() => (run === generation ? settleWithin(inject(message), INJECT_MAX_MS) : undefined)).catch((error: unknown) => journalIncident(`Télécommande : geste non transmis à la page (${message.t})`, error)); // i18n-ignore : journal
  }

  // --- Boutons de la borne, tenus au téléphone ----------------------------------

  function button(b: RemoteButton, down: boolean): void {
    if (!menu) return;
    const held = holds.get(b);
    if (!down) {
      if (!held) return;
      clearTimeout(held.timer);
      holds.delete(b);
      menu.button(b, false, false);
      return;
    }
    if (held) return;
    menu.button(b, true, false);
    // Les flippers se répètent quand ils sont tenus ; Start, Exit et MagnaSave non (Start tenu ne relance rien).
    const repeats = b === 'previous' || b === 'next';
    const entry = { timer: undefined as unknown as NodeJS.Timeout, until: Date.now() + HOLD_MAX_MS };
    const again = () => {
      if (holds.get(b) !== entry) return;
      if (Date.now() > entry.until || !buttonsLive()) return button(b, false);
      if (repeats) menu?.button(b, true, true);
      entry.timer = setTimeout(again, repeats ? HOLD_REPEAT_MS : 1000);
    };
    entry.timer = setTimeout(again, repeats ? HOLD_DELAY_MS : 1000);
    holds.set(b, entry);
  }

  /** Relâche à la borne tout bouton tenu au téléphone (liaison coupée, autre mode). */
  function releaseButtons(): void {
    for (const b of [...holds.keys()]) button(b, false);
  }

  // --- Envoi d'un fichier vers le dossier d'import ------------------------------

  async function startUpload(link: Link, m: Extract<PhoneMessage, { t: 'up' }>): Promise<void> {
    const no = (text: string) => {
      if (active === link) sendTo(link, { t: 'up-no', text });
    };
    if (!menu) return no(t('Envoi indisponible : ouvre le front-end de la borne.'));
    if (upload) return no(t('Un envoi est déjà en cours.'));
    // Une photo pour un rapport : dans un dossier de passage, jamais dans le dossier d'import (ni son droit, ni son bandeau).
    const shot = m.to === 'shot';
    if (shot && !opts.captures) return no(t('Photos pour un rapport indisponibles sur cette borne.'));
    const where = shot ? { dir: opts.captures!.photoDir() } : menu.uploadDir();
    if ('refused' in where) return no(where.refused);
    if (m.size < 1) return no(t('Fichier vide : rien à envoyer.'));
    const max = shot ? REMOTE_PHOTO_MAX : REMOTE_UPLOAD_MAX;
    if (m.size > max) return no(t('Fichier trop volumineux. Maximum : {max}.', { max: formatSize(max) }));
    const name = cleanUploadName(m.name);
    if (!name) return no(t('Nom de fichier illisible : renomme-le sur le téléphone.'));
    const dir = path.resolve(where.dir);
    let file: fs.promises.FileHandle;
    const id = toBase64Url(crypto.randomBytes(8));
    const part = path.join(dir, `.envoi-${id}.part`);
    try {
      fs.mkdirSync(dir, { recursive: true });
      const disk = fs.statfsSync(dir);
      const free = disk.bavail * disk.bsize;
      if (free < m.size + REMOTE_UPLOAD_SPARE) return no(t('Espace insuffisant sur la borne : {free} libres.', { free: formatSize(Math.max(0, free)) }));
      file = await fs.promises.open(part, 'wx');
    } catch (error) {
      log(`Télécommande : envoi impossible dans ${dir} (${(error as Error).message}).`); // i18n-ignore : journal
      return no(shot ? t('La borne ne peut pas recevoir la photo : son dossier de données est inaccessible.') : t('Le dossier d’import de la borne est inaccessible.'));
    }
    if (active !== link || upload) {
      await file.close().catch(() => undefined);
      fs.rmSync(part, { force: true });
      return;
    }
    upload = { id, link, dir, name, part, file, size: m.size, received: 0, index: 0, last: Date.now(), busy: false, ...(shot ? { shot } : {}) };
    log(`Télécommande : réception d'un${shot ? 'e photo pour un rapport' : ' fichier'} du téléphone (${formatSize(m.size)}).`); // i18n-ignore : journal
    sendTo(link, { t: 'up-ready', id, chunk: REMOTE_CHUNK });
    if (!shot) menu.uploading({ name, received: 0, size: m.size });
  }

  /** Une photo pour un rapport, toute reçue : lue, effacée, puis réduite et gardée avec les captures. */
  async function finishShot(u: Upload): Promise<void> {
    let text: string | undefined;
    try {
      await u.file.close();
      // Bornée comme l'envoi qu'elle a accepté (REMOTE_PHOTO_MAX).
      text = opts.captures!.photo(readWholeFile(u.part, REMOTE_PHOTO_MAX));
    } catch (error) {
      log(`Télécommande : photo reçue, mais illisible (${(error as Error).message}).`); // i18n-ignore : journal
      text = t('La borne n’a pas pu lire cette photo.');
    }
    fs.rmSync(u.part, { force: true });
    if (active !== u.link) return;
    sendTo(u.link, text ? { t: 'up-no', text } : { t: 'up-done', name: u.name, shot: true });
  }

  /** Abandon : le fichier partiel est effacé ; `text` part au téléphone s'il est encore là. */
  async function abortUpload(text: string | undefined): Promise<void> {
    const u = upload;
    if (!u) return;
    upload = undefined;
    menu?.uploading(undefined);
    if (text && active === u.link) sendTo(u.link, { t: 'up-no', text });
    await u.file.close().catch(() => undefined);
    fs.rmSync(u.part, { force: true });
  }

  function reply(res: http.ServerResponse, status: number): void {
    res.writeHead(status, { ...securityHeaders(String(res.req.headers.host)), 'Content-Type': 'text/plain; charset=utf-8', ...(status >= 400 ? { Connection: 'close' } : {}) }).end();
  }

  /**
   * Un morceau d'envoi : POST /envoi/<envoi>/<rang>, scellé sous la clé de la liaison, données
   * associées liées à la connexion et au rang (uploadAad). Les morceaux arrivent dans l'ordre,
   * chacun de la taille attendue ; le dernier reçu, le fichier est renommé dans le dossier d'import.
   */
  async function receiveChunk(req: http.IncomingMessage, res: http.ServerResponse, url: string): Promise<void> {
    const m = /^\/envoi\/([A-Za-z0-9_-]{11})\/(\d{1,7})$/.exec(url);
    const origin = req.headers.origin;
    const u = upload;
    const index = m ? Number(m[2]) : -1;
    const length = Number(req.headers['content-length']);
    if (!m || (origin !== undefined && origin !== `http://${String(req.headers.host).toLowerCase()}`) || !u || u.id !== m[1] || u.busy || active !== u.link) {
      req.resume();
      return reply(res, 409);
    }
    const expected = Math.min(REMOTE_CHUNK, u.size - u.received);
    if (index !== u.index || !Number.isSafeInteger(length) || length !== expected + 28) {
      req.resume();
      await abortUpload(t('La borne a interrompu l’envoi.'));
      return reply(res, 400);
    }
    u.busy = true;
    const parts: Buffer[] = [];
    let got = 0;
    let over = false;
    req.on('data', (chunk: Buffer) => {
      got += chunk.length;
      if (got > length) over = true;
      else parts.push(chunk);
    });
    await new Promise<void>((resolve) => {
      req.on('end', resolve);
      req.on('error', resolve);
      req.on('close', resolve);
    });
    if (upload !== u) return reply(res, 409);
    u.busy = false;
    const body = Buffer.concat(parts);
    const plain = !over && body.length === length ? openRemoteBytes(u.link.key, uploadAad(u.link.inbound, u.id, index), body) : undefined;
    if (!plain || plain.length !== expected) {
      log('Télécommande : morceau d’envoi refusé (illisible, rejoué ou d’une autre connexion).'); // i18n-ignore : journal
      await abortUpload(t('La borne a interrompu l’envoi.'));
      return reply(res, 403);
    }
    try {
      await u.file.write(plain, 0, plain.length, u.received);
    } catch (error) {
      log(`Télécommande : écriture impossible (${(error as Error).message}).`); // i18n-ignore : journal
      await abortUpload(t('Le dossier d’import de la borne est inaccessible.'));
      return reply(res, 500);
    }
    u.received += plain.length;
    u.index++;
    u.last = Date.now();
    lastActivity = u.last;
    if (u.received < u.size) {
      if (!u.shot) menu?.uploading({ name: u.name, received: u.received, size: u.size });
      return reply(res, 204);
    }
    await finishUpload(u);
    reply(res, 204);
  }

  /** Tout est reçu : le fichier prend son nom dans le dossier d'import (un autre s'il est pris). */
  async function finishUpload(u: Upload): Promise<void> {
    upload = undefined;
    if (u.shot) return finishShot(u);
    menu?.uploading(undefined);
    try {
      await u.file.close();
      const name = freeUploadName(u.name, (candidate) => fs.existsSync(path.join(u.dir, candidate)));
      const final = path.join(u.dir, name);
      // Le nom est nettoyé (cleanUploadName) : il reste dans le dossier d'import, sans rien d'un chemin.
      if (path.dirname(path.resolve(final)) !== path.resolve(u.dir)) throw new Error('nom hors du dossier d’import'); // i18n-ignore : journal
      await renameWithRetryAsync(u.part, final);
      log(`Télécommande : fichier reçu du téléphone, rangé dans le dossier d'import (${formatSize(u.size)}).`); // i18n-ignore : journal
      if (active === u.link) sendTo(u.link, { t: 'up-done', name });
      menu?.uploaded(name);
    } catch (error) {
      log(`Télécommande : fichier reçu, mais impossible à ranger (${(error as Error).message}).`); // i18n-ignore : journal
      fs.rmSync(u.part, { force: true });
      if (active === u.link) sendTo(u.link, { t: 'up-no', text: t('Le dossier d’import de la borne est inaccessible.') });
    }
  }

  // --- Pointeur ---------------------------------------------------------------

  /** Fenêtre du pointeur, transparente, sur toute la fenêtre « Récupérer » (remote-pointer.ts). */
  function makePointer(next: RemoteTarget): void {
    const loaded = (p: BrowserWindow) => {
      if (pointer !== p) return;
      placePointer(true);
      if (!pointerSmall) next.overlaid?.();
    };
    pointer = pointerWindow(next.win, rendererDir, loaded, pointerSmall ? at : undefined);
  }

  /** Change de pointeur (grand calque ou petite fenêtre), tout de suite s'il est affiché. */
  function resizePointer(small: boolean): void {
    if (pointerSmall === small) return;
    const shown = pointerShown;
    closePointer();
    pointerSmall = small;
    if (shown) showPointer(true);
  }

  function pointerSend(message: Record<string, unknown>): void {
    if (pointer && !pointer.isDestroyed()) pointer.webContents.send('pointer', message);
  }

  /** Où est la pointe ; `jump` : sans glisser jusque-là (première liaison, retour après une coupure). */
  function placePointer(jump = false): void {
    if (!pointerSmall) return pointerSend({ x: at.x, y: at.y, show: pointerShown, jump });
    if (pointer && target) placeSmallPointer(pointer, target.win, at);
    pointerSend({ x: SMALL_TIP, y: SMALL_TIP, show: pointerShown, jump: true });
  }

  function showPointer(on: boolean): void {
    // Seulement au navigateur (pushState : showPointer(mode === 'browser')), et sa fenêtre n'existe
    // que pendant ce temps : sans téléphone, rien n'est posé sur la page.
    if (!on || !target) return closePointer();
    pointerShown = true;
    // Au milieu de la page à la première liaison ; il reste où on l'a laissé après une coupure.
    if (!at.x && !at.y) {
      const page = target.view.getBounds();
      at = { x: page.x + page.width / 2, y: page.y + page.height / 2 };
    }
    if (!pointer || pointer.isDestroyed()) makePointer(target);
    else placePointer(true);
  }

  function flashPointer(): void {
    pointerSend({ flash: true });
  }

  function closePointer(): void {
    const p = pointer;
    pointer = undefined;
    pointerShown = false;
    // close(), jamais destroy() : voir game-notice.ts (dispose).
    if (p && !p.isDestroyed()) p.close();
  }

  // --- Ouverture et fermeture du navigateur intégré ------------------------------

  async function listen(mode: PhoneRemoteMode, run: number): Promise<void> {
    if (mode === 'off') {
      unavailable = t('Indisponible : réseau coupé sur cette borne (CYBERPINBALL_RESEAU)');
      return;
    }
    const host = mode === 'lan' ? pickLanAddress(interfaces()) : '127.0.0.1';
    if (mode === 'lan') {
      // Les cartes écartées (virtuelles, lien local) : le journal dit sur quoi le QR a été choisi, une fois par changement.
      const seen = lanCandidates(interfaces())
        .map((c) => `${cleanText(c.name, 40)} ${c.address}${c.skipped ? ` (écartée : ${c.skipped === 'virtual' ? 'carte virtuelle' : 'lien local'})` : ''}`) // i18n-ignore : journal
        .join(' ; ');
      if (seen !== lanSeen) {
        lanSeen = seen;
        log(`Télécommande : cartes du réseau local vues : ${seen || 'aucune'} ; adresse du QR : ${host ?? 'aucune'}.`); // i18n-ignore : journal
      }
    }
    if (!host) {
      unavailable = t('Indisponible : aucun réseau local (Wi-Fi ou câble)');
      return;
    }
    if (mode === 'lan') {
      const state = await opts.firewall?.();
      firewallFix = false;
      if (state !== 'allowed') {
        const why = opts.fromSources ? undefined : opts.firewallWhy?.();
        firewallFix = !opts.fromSources && state !== undefined && state !== 'unknown';
        unavailable = opts.fromSources
          ? t('Indisponible : lancé depuis les sources, que le pare-feu de Windows n’autorise pas')
          : why
            ? t('Indisponible : {why}', { why })
            : t('Indisponible : pare-feu de Windows à autoriser (« Partage et réseau »)');
        log(`Télécommande : pas d'écoute, la règle du pare-feu de Cyber Pinball est « ${state ?? 'inconnue'} ».`); // i18n-ignore : journal
        return;
      }
    }
    const s = http.createServer(serve);
    s.on('upgrade', (req, socket, head) => upgrade(req, socket, head));
    s.on('connection', (socket) => {
      // Rien d'Internet : une adresse hors du réseau local est coupée avant même de lire sa demande.
      if (!isLocalNetworkAddress(socket.remoteAddress)) {
        diag.refused(socket.remoteAddress, { cause: 'outside' });
        return void socket.destroy();
      }
      sockets.add(socket);
      socket.on('close', () => sockets.delete(socket));
    });
    s.headersTimeout = 10_000;
    s.requestTimeout = 15_000;
    // Port fixe sur le réseau local (le téléphone gardé y retrouve sa clé) ; pris par un autre
    // programme, un port libre : le QR marche toujours, un téléphone gardé devra le scanner de nouveau.
    const wanted = opts.port ?? (mode === 'lan' ? REMOTE_PORT : 0);
    const bind = (port: number) =>
      new Promise<void>((resolve, reject) => {
        s.once('error', reject);
        s.listen(port, remoteListenHost(mode), () => {
          s.off('error', reject);
          resolve();
        });
      });
    // Une écoute dépassée (endormie ou relancée entre-temps) ne garde rien ouvert et ne touche à rien.
    const stale = () => run !== wakeRun || closed;
    portElsewhere = false;
    try {
      await bind(wanted);
    } catch (error) {
      if (!wanted || (error as NodeJS.ErrnoException).code !== 'EADDRINUSE') throw error;
      // Le port est pris : d'ordinaire l'ancien processus d'une relève (mise à jour, relance) qui finit
      // de sortir. On attend qu'il le rende : un téléphone gardé y retrouve sa clé (le stockage de son
      // navigateur va avec l'adresse et le port). Un port libre en dernier recours seulement.
      log(`Télécommande : port ${wanted} encore pris, attente de sa libération (un ancien Cyber Pinball qui se ferme).`); // i18n-ignore : journal
      const until = Date.now() + (opts.portWaitMs ?? PORT_WAIT_MS);
      let bound = false;
      while (!bound && Date.now() < until) {
        await new Promise((r) => setTimeout(r, PORT_RETRY_MS));
        if (stale()) return;
        try {
          await bind(wanted);
          bound = true;
          log(`Télécommande : port ${wanted} libéré, écoute reprise.`); // i18n-ignore : journal
        } catch (again) {
          if ((again as NodeJS.ErrnoException).code !== 'EADDRINUSE') throw again;
        }
      }
      if (!bound) {
        log(`Télécommande : port ${wanted} toujours pris par un autre programme, écoute sur un port libre en dernier recours (les téléphones gardés devront scanner le QR).`); // i18n-ignore : journal
        await bind(0);
        portElsewhere = true;
      }
    }
    if (stale() || server) {
      s.close();
      return;
    }
    const port = (s.address() as { port: number }).port;
    server = s;
    address = { host, port };
    unavailable = undefined;
    log(`Télécommande : page du téléphone servie sur ${host}:${port} (${mode === 'lan' ? 'réseau local' : 'essai, 127.0.0.1'}).`); // i18n-ignore : journal
    // Adresse changée depuis la dernière écoute (DHCP, redémarrage) : un téléphone gardé par l'ancienne
    // adresse ne retrouve plus la page ; passé par le nom local, il revient seul.
    addressMoved = mode === 'lan' ? kept?.noteAddress(host) : undefined;
    if (addressMoved) log(`Télécommande : adresse de la borne changée (${addressMoved} → ${host}) ; un iPhone gardé passé par le nom de la borne revient seul ; un téléphone Android, ou ouvert par l'ancienne adresse, scanne le QR une fois.`); // i18n-ignore : journal
    if (mode === 'lan') void opts.names?.start(host);
    // L'adresse stable : la borne déclare la nouvelle adresse à ses téléphones gardés.
    relayAt = Date.now();
    opts.relay?.update(address);
  }

  /**
   * Un QR va s'afficher : la télécommande se réveille (appairage neuf, écoute). Rien si elle l'est déjà.
   * L'écoute qui n'a pas pu s'ouvrir (exception, pas encore de réseau au démarrage, pare-feu pas encore
   * autorisé) est retentée seule, de plus en plus espacée (LISTEN_RETRY_MS) : jamais figée jusqu'au
   * prochain redémarrage. L'utilisateur lit une phrase claire ; le détail d'une exception va au journal.
   */
  function wake(): void {
    if (pairing || closed) return;
    const run = ++wakeRun;
    pairing = createRemotePairing({ kept: () => kept?.keys() ?? [] });
    unavailable = undefined;
    lastBar = '';
    lastPhase = undefined;
    listenTries = 0;
    diag.reset();
    attemptListen(run);
  }

  function attemptListen(run: number): void {
    clearTimeout(listenRetry);
    listenRetry = undefined;
    void listen(opts.mode(), run)
      .catch((error: Error) => {
        unavailable = t('Indisponible : la télécommande n’a pas pu démarrer ; nouvel essai dans un instant.');
        journalIncident('Télécommande : écoute impossible', error); // i18n-ignore : journal
      })
      .finally(() => {
        if (run !== wakeRun) return closeServer();
        clearInterval(ticker);
        ticker = setInterval(heartbeat, FIELD_POLL_MS);
        ticker.unref?.();
        tick();
        // Pas d'écoute (sauf réseau coupé exprès) : nouvel essai, de plus en plus espacé.
        if (server || closed || opts.mode() === 'off') return;
        const wait = LISTEN_RETRY_MS[Math.min(listenTries++, LISTEN_RETRY_MS.length - 1)]!;
        listenRetry = setTimeout(() => {
          if (run !== wakeRun || server || closed) return;
          log(`Télécommande : nouvel essai d'écoute (${listenTries}).`); // i18n-ignore : journal
          attemptListen(run);
        }, wait);
        listenRetry.unref?.();
      });
  }

  /** Toutes les 700 ms : QR à renouveler, champ de la page, mode et écran du menu, inactivité, envoi en panne. */
  function heartbeat(): void {
    tick();
    // L'adresse stable, relue de temps en temps (téléphones changés, renouvellement hebdomadaire, nouvel essai).
    if (Date.now() - relayAt > RELAY_CHECK_MS) {
      relayAt = Date.now();
      opts.relay?.update(address);
    }
    if (target) void probeField();
    else if (external) void probeExternalField();
    // L'écran du menu part à chaque redessin (menuChanged) : ici, seulement un changement de mode.
    if (mode() !== modeSent) pushState();
    // Pendant une partie, rien ne redessine le menu : les réglages en partie (ouverts ou non) sont relus ici.
    else if (mode() === 'game') {
      pushEntries();
      // Et le fil de la messagerie : un message arrivé pendant la partie se lit au téléphone.
      pushChat();
    }
    // Les classements changent sans redessin du menu (un score reçu d'une autre borne, une présence) : relus ici aussi.
    if (mode() !== 'browser') pushRanks();
    // La messagerie aussi (un message reçu, une présence) : la pastille de l'onglet et le fil ouvert suivent.
    if (mode() !== 'browser') pushCommunity();
    // Et le Juke-box : le temps du morceau, un morceau qui s'enchaîne sans redessin du menu.
    if (mode() !== 'browser') pushJukebox();
    const now = Date.now();
    if (mode() !== 'menu') lastActivity = now;
    else if (active && pairing?.session() === 'paired' && now - lastActivity > (opts.idleMs ?? REMOTE_IDLE_MS)) {
      log('Télécommande : téléphone déconnecté après 20 minutes sans geste.'); // i18n-ignore : journal
      endLink(active, 'idle');
      pairing.end();
      tick();
      settle();
      return;
    }
    if (upload && !upload.busy && now - upload.last > REMOTE_UPLOAD_IDLE_MS) {
      log('Télécommande : envoi abandonné, plus rien reçu du téléphone.'); // i18n-ignore : journal
      void abortUpload(t('Envoi interrompu : plus rien reçu du téléphone.'));
    }
  }

  /** Plus de QR affiché ni de téléphone : l'écoute s'arrête, les clés sont oubliées. Un téléphone qui attendait, sans code à comparer, est refusé. */
  function settle(): void {
    if (!pairing) return;
    if (!surfaces.size && pairing.session() === 'pending') {
      log('Télécommande : plus de code affiché, téléphone en attente refusé.'); // i18n-ignore : journal
      if (active) endLink(active, 'refused');
      pairing.end();
    }
    if (surfaces.size || pairing.session() || keepListening()) return;
    sleep();
  }

  function sleep(why: 'closed' | 'quit' = 'closed'): void {
    if (!pairing) return;
    wakeRun++;
    clearTimeout(listenRetry);
    listenRetry = undefined;
    generation++;
    if (active) endLink(active, why);
    active = undefined;
    void abortUpload(undefined);
    releaseButtons();
    clearInterval(ticker);
    ticker = undefined;
    clearTimeout(menusTimer);
    menusTimer = undefined;
    clearTimeout(ranksTimer);
    ranksTimer = undefined;
    ranksWatch = undefined;
    clearTimeout(communityTimer);
    communityTimer = undefined;
    communityOpen = undefined;
    profileOpen = undefined;
    pageOpen = undefined;
    roomOpen = undefined;
    // Les jetons des images ne valent plus rien : la prochaine liaison en reçoit d'autres.
    images.reset();
    resized.clear();
    closeServer();
    pairing = undefined;
    unavailable = undefined;
    diag.reset();
    lastBar = '';
    lastPhase = undefined;
    modeSent = undefined;
    log(why === 'quit' ? 'Télécommande : Cyber Pinball se ferme, écoute arrêtée.' : 'Télécommande : plus de QR code ni de téléphone, écoute arrêtée.'); // i18n-ignore : journal
    target?.changed();
    menu?.changed();
  }

  /** Le navigateur intégré s'ouvre : son bandeau montre le QR, le téléphone connecté passe au pavé tactile. */
  function attach(next: RemoteTarget): void {
    if (target) detach();
    target = next;
    surfaces.add('browser');
    at = { x: 0, y: 0 };
    speed = undefined;
    typingIn = 'page';
    hoverIn = undefined;
    field = undefined;
    const contents = next.view.webContents;
    // Une page nouvelle : son titre, Retour et Avancer vont au téléphone.
    detachTargetEvents = remoteTargetEvents(contents, next.win, {
      page: () => pushPage(),
      field: () => void probeField(),
      closed: () => {
        if (target === next) detach();
        closePointer();
      },
    });
    wake();
    pushState();
    tick();
  }

  function closeServer(): void {
    const s = server;
    server = undefined;
    address = undefined;
    for (const ws of links) ws.close();
    for (const socket of sockets) socket.destroy();
    sockets.clear();
    s?.close();
  }

  /**
   * Le navigateur intégré se ferme. Avec le menu (setMenu), le téléphone connecté revient à ses
   * boutons ; sans lui (essais du navigateur seul), la liaison est coupée, les clés oubliées.
   */
  function detach(): void {
    if (!target) return;
    detachTargetEvents?.();
    detachTargetEvents = undefined;
    target = undefined;
    surfaces.delete('browser');
    menuItems = new Map();
    closePointer();
    typingIn = 'page';
    hoverIn = undefined;
    if (!menu) {
      if (pairing) sleep('closed');
      log('Télécommande : navigateur intégré fermé, liaison coupée.'); // i18n-ignore : journal
      return;
    }
    log('Télécommande : navigateur intégré fermé, le téléphone revient au front-end.'); // i18n-ignore : journal
    pushState();
    settle();
    tick();
  }

  /** Un écran du menu montre le QR (écran de la télécommande, clavier à l'écran), ou plus. */
  function show(surface: Exclude<RemoteSurface, 'browser'>, on: boolean): void {
    if (on === surfaces.has(surface)) return;
    if (on) {
      surfaces.add(surface);
      wake();
      tick();
      return;
    }
    surfaces.delete(surface);
    settle();
    tick();
  }

  /** La fenêtre d'un autre programme s'ouvre (Edge) : le téléphone connecté passe au pavé tactile. */
  function attachExternal(next: ExternalTarget): void {
    mirror.stop();
    external = next;
    // Le QR code d'association vit tant qu'Edge est ouvert : l'écran de connexion le montre en grand.
    surfaces.add('browser');
    const r = next.rect();
    at = r ? { x: r.width / 2, y: r.height / 2 } : { x: 0, y: 0 };
    speed = undefined;
    field = undefined;
    wake();
    pushState();
    tick();
  }

  function detachExternal(next?: ExternalTarget): void {
    if (!external || (next && next !== external)) return;
    mirror.stop();
    external = undefined;
    if (!target) field = undefined;
    if (!target) surfaces.delete('browser');
    log('Télécommande : fenêtre externe fermée, le téléphone revient au front-end.'); // i18n-ignore : journal
    pushState();
    settle();
    tick();
  }

  return {
    /** Les images de la page sous jeton : à donner aux classements (et à chaque vue qui montre une image). */
    images,
    attach,
    detach,
    attachExternal,
    detachExternal,
    show,
    /** Le menu de Cyber Pinball (frontend.ts) : le téléphone le pilote quand « Récupérer » est fermé. */
    setMenu(next: MenuTarget): void {
      menu = next;
      // Un téléphone gardé peut revenir dès le démarrage. Réveil différé : setMenu est appelé pendant
      // l'initialisation du menu, et l'écoute lit ses options (le pare-feu…) ; jamais avant que tout
      // le module appelant soit initialisé.
      setImmediate(() => {
        if (keepListening()) wake();
      });
    },
    /** Le menu a changé (écran, choix, clavier, partie) : le téléphone suit. Appelé à chaque redessin. */
    menuChanged: () => pushState(),
    /** Ce que pilote le téléphone connecté ; undefined sans téléphone accepté. */
    connected: (): RemoteMode | undefined => (active && pairing?.session() === 'paired' ? mode() : undefined),
    /** Cyber Pinball se ferme : le téléphone l'apprend, rien n'écoute plus. */
    close(): void {
      closed = true;
      externalField.stop();
      opts.names?.close();
      surfaces.clear();
      sleep('quit');
    },
    bar,
    /** Start à la borne, ou « Accepter » : le téléphone qui attend peut piloter. Faux s'il n'y en avait pas. */
    accept(): boolean {
      if (!pairing?.accept()) return false;
      // Accepté une fois, gardé : il reviendra sans QR (sa clé de session devient la sienne).
      const now = pairing.current();
      if (kept && now) pairing.markKept(kept.add(now.key, now.device, now.prev));
      // Un téléphone de plus : la déclaration de l'adresse stable l'inclut, avant même qu'il la demande.
      if (kept && now) opts.relay?.update(address);
      log(`Télécommande : téléphone accepté à la borne${kept ? ', gardé' : ''}.`); // i18n-ignore : journal
      if (active) ready(active);
      tick();
      return true;
    },
    /** Un téléphone attend, et ce QR-ci (cet endroit) montre son code : Start l'accepte, Exit le refuse. */
    pendingOn: (surface: RemoteSurface) => pairing?.session() === 'pending' && surfaces.has(surface),
    /** Exit à la borne, ou « Refuser » : le téléphone qui attend est refusé. Faux s'il n'y en avait pas. */
    refuse(): boolean {
      if (pairing?.session() !== 'pending') return false;
      log('Télécommande : téléphone refusé à la borne.'); // i18n-ignore : journal
      if (active) endLink(active, 'refused');
      pairing.end();
      tick();
      settle();
      return true;
    },
    /** « Déconnecter » : le téléphone qui pilote ne pilote plus, un QR neuf s'affiche. */
    end(): void {
      if (pairing?.session() !== 'paired') return;
      log('Télécommande : téléphone déconnecté depuis la borne.'); // i18n-ignore : journal
      if (active) endLink(active, 'ended');
      pairing.end();
      tick();
      settle();
    },
    pending: () => pairing?.session() === 'pending',
    /** L'écoute est refusée par le pare-feu de Windows : l'écran de la télécommande propose de l'autoriser. */
    firewallToAllow: () => firewallFix && !server,
    /** Nouvel essai d'écoute tout de suite (règle du pare-feu posée depuis l'écran de la télécommande). */
    retryListen(): void {
      if (!pairing || server || closed || opts.mode() === 'off') return;
      attemptListen(wakeRun);
    },
    /** Le nom de la borne sur le réseau (Santé, écran de la télécommande) ; undefined avant l'annonce. */
    nameFacts: (): RemoteNameFacts | undefined => opts.names?.facts(),
    /**
     * L'adresse stable par Internet (phone-relay.ts) : active, déclarée, et sinon pourquoi ; undefined
     * hors du vrai réseau local (essais) ou sans téléphones gardés possibles.
     */
    relayState: () => (opts.relay && kept ? opts.relay.state() : undefined),
    /** Active ou coupe l'adresse stable ; coupée, la borne demande au service d'effacer sa déclaration. */
    setRelayOn(on: boolean): void {
      if (!kept || !opts.relay) return;
      kept.setRelayOn(on);
      log(`Télécommande : adresse stable par Internet ${on ? 'activée' : 'coupée'} à la borne.`); // i18n-ignore : journal
      opts.relay.update(address);
      menu?.changed();
    },
    /** Téléphones gardés (le plus récemment vu d'abord), et celui qui pilote. */
    keptPhones(): (KeptPhone & { connected: boolean })[] {
      const now = active && pairing?.session() === 'paired' ? pairing.current()?.kept : undefined;
      return (kept?.list() ?? []).map((p) => ({ ...p, connected: p.id === now }));
    },
    /** « Oublier » : sa clé ne vaut plus rien ; s'il pilotait, il est déconnecté. */
    forget(id: string): void {
      if (!kept?.forget(id)) return;
      log('Télécommande : un téléphone gardé a été oublié à la borne.'); // i18n-ignore : journal
      // Son entrée quitte la déclaration de l'adresse stable : il ne retrouve même plus l'adresse.
      opts.relay?.update(address);
      if (pairing?.current()?.kept === id) {
        if (active) endLink(active, 'forgotten');
        pairing.end();
      }
      tick();
      settle();
      menu?.changed();
    },
    /**
     * Le menu de la page (clic droit) : s'il suit un clic droit du téléphone, ses actions partent
     * au téléphone (vrai), le menu de Windows n'y serait pas atteignable.
     */
    offerMenu(items: { id: string; label: string; run: () => void }[]): boolean {
      if (!active || Date.now() > menuUntil || pairing?.session() !== 'paired' || !target) return false;
      menuUntil = 0;
      menuItems = new Map(items.map((i) => [i.id, i.run]));
      sendTo(active, { t: 'menu', items: items.map(({ id, label }) => ({ id, label })) });
      return true;
    },
    /** La page ou ses actions ont changé (téléchargement, page vidéo) : le téléphone suit. */
    pageChanged: () => pushPage(),
    /** Le téléphone qui pilote : son nom (« Android · Chrome »). */
    phoneName: (): string | undefined => (active && pairing?.session() === 'paired' ? pairing.current()?.device : undefined),
    /**
     * Rapport de la fiche technique : le téléphone connecté reçoit son adresse de téléchargement, le
     * lien qui prépare un e-mail et le résumé à copier. Faux sans téléphone connecté.
     */
    offerReport(r: { name: string; data: Buffer; summary: string; mailto: string }): boolean {
      if (!active || pairing?.session() !== 'paired') return false;
      const token = toBase64Url(crypto.randomBytes(18));
      report = { token, name: r.name, data: r.data, address: active.ws.address, until: Date.now() + REPORT_MS };
      sendTo(active, { t: 'report', url: `/rapport/${token}/${encodeURIComponent(r.name)}`, name: r.name, size: r.data.length, mailto: r.mailto, summary: r.summary });
      log(`Télécommande : rapport proposé au téléphone (${formatSize(r.data.length)}).`); // i18n-ignore : journal
      return true;
    },
    /** Pour les essais : adresse servie, position du pointeur (contenu de la fenêtre, bandeau compris), sa fenêtre. */
    address: () => address,
    pointerAt: () => ({ ...at }),
    pointerWindow: () => pointer,
    /** Le grand calque du pointeur cache la page (paint-check.ts) : un petit le remplace ; false s'il n'est pas affiché. */
    shrinkPointer(): boolean {
      if (pointerSmall || !pointer || pointer.isDestroyed()) return false;
      resizePointer(true);
      return true;
    },
    /** Il n'y était pour rien : le grand calque revient. */
    widenPointer: () => resizePointer(false),
    /** Pour les essais : l'envoi en cours. */
    uploadState: () => (upload ? { name: upload.name, received: upload.received, size: upload.size, part: upload.part } : undefined),
  };
}

export type PhoneRemote = ReturnType<typeof createPhoneRemote>;
