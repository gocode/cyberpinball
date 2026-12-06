// Notifications du menu des tables : un seul mécanisme pour tout ce qui arrive pendant qu'on
// choisit une table (un ami qui se connecte, une demande d'ami, un téléchargement fini…).
//
// - Les évènements sont nommés (NoticeKind) et viennent de deux relevés comparés d'un instant à
//   l'autre : celui du réseau des amis (socialNotices) et celui de la file des téléchargements
//   (downloadNotices). Une nouvelle source n'ajoute qu'un relevé et une règle (NOTICE_RULES).
// - Une seule notification à l'écran, jamais d'empilement : la file attend, par priorité. Les
//   évènements d'un même genre arrivés ensemble (ou pendant qu'une autre se montre) n'en font
//   qu'une (« 3 amis viennent de se connecter ») ; trois genres ou plus qui attendent ensemble,
//   au retour d'une partie par exemple, font un résumé unique (« 4 nouveautés »).
// - Rien ne se montre quand l'écran ne s'y prête pas (partie, chargement, mode attente, mode
//   invité, écran plein, constat bref déjà affiché) : l'évènement attend, puis expire (ttl) ou
//   n'a plus lieu d'être (l'ami est reparti, la demande a reçu sa réponse : `still`).
// - Le même évènement n'est pas redit avant un délai (connexions qui vont et viennent).
// - La partie entre amis (livenotices.ts : une invitation, un invité accepte ou décline, un
//   joueur quitte, la partie est finie) est attendue par le joueur : ses notifications passent
//   avant tout, jamais dans un résumé, même notifications coupées (NoticeRule.live).
// - Certaines se montrent partout, pas seulement au menu des tables : dans le menu système et
//   par-dessus VPX pendant une partie (NoticeRule.away : la partie entre amis, l'invitation, un
//   ami qui se connecte ; essai réel du 04/11/2026). Ailleurs qu'au menu des tables, seules
//   elles se montrent (NoticeContext.away), les autres attendent. Jamais sur l'écran de la partie,
//   qui le dit déjà, sauf réglage « Masquer les notifications pendant les parties » (frontend.ts).
// - Une notification peut avoir son son (NoticeRule.sound), joué à son entrée à l'écran : un
//   seul pour un regroupement, jamais redit avant le délai de l'évènement.
// Le processus principal (app/src/menu-notices.ts) fournit l'horloge et dessine `view`.

import { formatNumber, laterNumber, say, t, tLater, tn, type StoredText } from './i18n';
import type { IconName } from './icons';
import type { DownloadJob } from './downloadqueue';
import type { SocialEvent, SocialState, Presence } from './social';
import type { FriendsListSync } from './friendpresence';
import type { UiSoundId } from './uisounds';
import type { LiveInviteEnd } from './livegame';
import type { ChallengeStage } from './challenges';

export type NoticeKind =
  | 'live-invite'
  | 'live-invite-ended'
  | 'live-finished'
  | 'live-cancelled'
  | 'live-accepted'
  | 'live-joined'
  | 'live-declined'
  | 'live-left'
  | 'friend-message'
  | 'player-like'
  | 'player-invited'
  | 'idea-shipped'
  | 'team-reply'
  | 'program-open'
  | 'stereo-flat'
  | 'rom-not-started'
  | 'room-mention'
  | 'room-line'
  | 'room-report'
  | 'group-message'
  | 'group-mention'
  | 'group-invite'
  | 'place-taken'
  | 'challenge'
  | 'friend-request' | 'friend-accepted' | 'download-failed' | 'download-done' | 'friend-online' | 'friend-playing' | 'friend-record' | 'friend-badge';

/** Bleu méta : une information ; vert : une réussite ; ambre : à voir ; rouge : bloqué. */
export type NoticeTone = 'ok' | 'info' | 'warning' | 'error';

/** Ce qu'un clic sur la notification ouvre (action du menu des tables). */
export type NoticeAct =
  | { type: 'friends' }
  | { type: 'friend-requests' }
  | { type: 'downloads' }
  | { type: 'live-game' }
  | { type: 'activity' }
  | { type: 'messages' }
  | { type: 'my-profile' }
  | { type: 'rooms' }
  | { type: 'moderation' }
  | { type: 'groups' }
  | { type: 'team-threads' }
  /** Une place prise (overtakes.ts) : « Reprendre ma place » lance la table ; `key` : la notification (placeTakenKey). */
  | { type: 'place-taken'; key?: string }
  /** Un défi (challenges.ts) : son écran ; `id` : le défi. */
  | { type: 'challenge'; id?: string };

export interface NoticeEvent {
  kind: NoticeKind;
  /** Ce qui est annoncé (clé de l'ami, identifiant du téléchargement, de l'évènement) : jamais deux fois le même. */
  key: string;
  /** Moment de l'évènement (ms). */
  at: number;
  /** Nom de l'ami. */
  who?: string;
  /** Clé du joueur dont parle l'évènement : sa pastille (avatar.ts) dans la notification. */
  player?: string;
  /**
   * La conversation d'un message : l'identifiant du groupe (group-message), du salon (room-mention).
   * Activité récente regroupe sur une ligne les messages d'une même conversation (activity.ts).
   */
  thread?: string;
  /**
   * Titre de la table, nom du téléchargement. Gardé dans l'Activité récente (activity.ts) :
   * un texte de l'interface y reste un LaterText, dit dans la langue du moment par noticeText.
   */
  subject?: StoredText;
  /** Précision : score, place, raison d'un échec, nom d'un badge (même règle que `subject`). */
  extra?: StoredText;
  /** Provenance d'un téléchargement (l'ami, le site). */
  from?: string;
  /** Partie entre amis : pourquoi un invité ne vient pas, ou pourquoi un joueur ne joue plus (livenotices.ts). */
  reason?: LiveNoticeReason;
  /** Invitation reçue qui prend fin sans ma réponse : pourquoi (annulée, partie lancée, expirée, hors ligne). */
  end?: LiveInviteEnd;
  /** Partie entre amis finie : je la gagne (`who` : le gagnant, sinon), ou ma place au classement. */
  won?: true;
  place?: { rank: number; of: number };
  /** Un défi (challenges.ts) : l'étape annoncée ; `thread` : le défi, une ligne d'Activité pour lui seul. */
  stage?: ChallengeStage;
}

/** Évènement dont les textes gardés sont dits (noticeText). */
type SaidEvent = Omit<NoticeEvent, 'subject' | 'extra'> & { subject?: string; extra?: string };

/** Invitation sans la même version, sans la table, occupé, sans réponse, passé hors ligne ; partie pas démarrée. */
export type LiveNoticeReason = 'missing' | 'other-version' | 'busy' | 'expired' | 'offline' | 'failed';

export interface NoticeRule {
  /** Plus petit : plus urgent. */
  priority: number;
  /** Au-delà, un évènement qui n'a pas pu se montrer est oublié. */
  ttlMs: number;
  /** Le même évènement (genre + key) n'est pas redit avant ce délai. */
  quietMs: number;
  icon: IconName;
  tone: NoticeTone;
  act: NoticeAct;
  /**
   * Partie entre amis : le joueur attend ces nouvelles (essai réel du 31/10/2026, « il faut très
   * vite une notification »). Elles passent avant tout, seules (jamais dans un résumé), même
   * notifications coupées, et se montrent aussi dans le menu système et par-dessus VPX, un peu
   * plus longtemps (NOTICE_LIVE_SHOW_MS).
   */
  live?: true;
  /**
   * Se montre partout, pas seulement au menu des tables : dans le menu système et par-dessus VPX
   * pendant une partie (essai réel du 04/11/2026 : « tout le temps, y compris pendant les parties »).
   */
  away?: true;
  /** Son joué à son entrée à l'écran (uisounds.ts). */
  sound?: UiSoundId;
  /** Attente avant de se montrer (NOTICE_GATHER_MS par défaut) : 0 pour ce qui doit paraître avec son son. */
  gatherMs?: number;
  /**
   * Reste à l'écran jusqu'à ce délai (au lieu de NOTICE_SHOW_MS), mais cède sa place dès qu'une autre
   * attend (après NOTICE_SHOW_MS) ou quand elle n'a plus lieu d'être (le salon ouvert).
   */
  holdMs?: number;
  /** false : n'entre pas au journal d'Activité récente (les lignes d'un salon y resteraient en double). */
  journal?: false;
}

const MIN = 60_000;

export const NOTICE_RULES: Readonly<Record<NoticeKind, NoticeRule>> = {
  // Une invitation : son carillon sonne à son arrivée (frontend.ts, onInvite), la notification paraît avec lui.
  'live-invite': { priority: 0, ttlMs: 2 * MIN, quietMs: 24 * 60 * MIN, icon: 'gamepad', tone: 'ok', act: { type: 'live-game' }, live: true, away: true, gatherMs: 0 },
  // Une invitation reçue qui prend fin sans ma réponse : sa notification (et sa carte) partent, celle-ci dit pourquoi.
  'live-invite-ended': { priority: 1, ttlMs: 10 * MIN, quietMs: 24 * 60 * MIN, icon: 'close', tone: 'warning', act: { type: 'live-game' }, live: true, away: true, sound: 'news', gatherMs: 0 },
  'live-finished': { priority: 0, ttlMs: 60 * MIN, quietMs: 24 * 60 * MIN, icon: 'star', tone: 'ok', act: { type: 'live-game' }, live: true, away: true, sound: 'news' },
  'live-cancelled': { priority: 1, ttlMs: 10 * MIN, quietMs: 24 * 60 * MIN, icon: 'close', tone: 'warning', act: { type: 'live-game' }, live: true, away: true, sound: 'news' },
  'live-accepted': { priority: 2, ttlMs: 10 * MIN, quietMs: 24 * 60 * MIN, icon: 'gamepad', tone: 'ok', act: { type: 'live-game' }, live: true, away: true, sound: 'news' },
  // Un joueur, ami ou non, rejoint ma partie en direct (instantgames.ts).
  'live-joined': { priority: 2, ttlMs: 10 * MIN, quietMs: 24 * 60 * MIN, icon: 'gamepad', tone: 'ok', act: { type: 'live-game' }, live: true, away: true, sound: 'news' },
  'live-declined': { priority: 3, ttlMs: 10 * MIN, quietMs: 24 * 60 * MIN, icon: 'gamepad', tone: 'info', act: { type: 'live-game' }, live: true, away: true, sound: 'news' },
  'live-left': { priority: 4, ttlMs: 10 * MIN, quietMs: 24 * 60 * MIN, icon: 'gamepad', tone: 'warning', act: { type: 'live-game' }, live: true, away: true, sound: 'news' },
  // Un message d'un ami (messagerie, chat.ts) : partout, par-dessus VPX compris ; ceux qui arrivent ensemble n'en font qu'une.
  'friend-message': { priority: 9, ttlMs: 60 * MIN, quietMs: MIN, icon: 'message', tone: 'info', act: { type: 'messages' }, away: true, sound: 'news' },
  // Un « J'aime » sur mon activité publique (publicprofile.ts) : au menu, regroupés, jamais un par un.
  // Mon pseudo cité dans un salon (rooms.ts) : partout, par-dessus VPX compris si le réglage le permet.
  'room-mention': { priority: 9, ttlMs: 30 * MIN, quietMs: MIN, icon: 'globe', tone: 'info', act: { type: 'rooms' }, away: true, sound: 'news' },
  // Une ligne dans un de mes salons (16/11/2026) : au menu seulement, sans son ; tenue jusqu'à deux minutes,
  // oubliée au-delà si elle n'a pas pu se montrer. Le salon garde la ligne : rien au journal d'Activité récente.
  'room-line': { priority: 14, ttlMs: 2 * MIN, quietMs: MIN, icon: 'globe', tone: 'info', act: { type: 'rooms' }, holdMs: 2 * MIN, journal: false },
  // Un message dans un de mes groupes (groups.ts) : partout, par-dessus VPX compris, comme la messagerie.
  'group-message': { priority: 9, ttlMs: 60 * MIN, quietMs: MIN, icon: 'group', tone: 'info', act: { type: 'groups' }, away: true, sound: 'news' },
  // Un membre me mentionne dans un groupe (citations.ts, 20/11/2026) : avant un message ordinaire, partout,
  // même groupe en sourdine ; elle remplace la notification ordinaire de ce message.
  'group-mention': { priority: 8, ttlMs: 60 * MIN, quietMs: MIN, icon: 'group', tone: 'info', act: { type: 'groups' }, away: true, sound: 'news' },
  // Une invitation dans un groupe : dans le front-end, comme une demande d'ami.
  'group-invite': { priority: 10, ttlMs: 60 * MIN, quietMs: 24 * 60 * MIN, icon: 'friend-request', tone: 'warning', act: { type: 'groups' }, sound: 'news' },
  // Un joueur passe devant moi sur une version que j'ai jouée (overtakes.ts, 21/11/2026) : partout, par-dessus
  // VPX compris si le réglage le permet ; une fois par table et par jour (la clé porte le jour) ; Start sur sa
  // ligne d'Activité, ou un clic, lance la table (« Reprendre ma place »).
  'place-taken': { priority: 7, ttlMs: 60 * MIN, quietMs: 24 * 60 * MIN, icon: 'trophy', tone: 'warning', act: { type: 'place-taken' }, away: true, sound: 'news' },
  // Un défi (challenges.ts, 22/11/2026) : reçu, battu par l'autre, plus que 6 h, résultat, refus. Partout, par-dessus
  // VPX compris si le réglage le permet ; chaque étape une fois (sa clé), une seule ligne d'Activité par défi (thread).
  challenge: { priority: 7, ttlMs: 6 * 60 * MIN, quietMs: MIN, icon: 'trophy', tone: 'warning', act: { type: 'challenge' }, away: true, sound: 'news' },
  // Un signalement reçu par un modérateur : au menu, regroupés.
  'room-report': { priority: 8, ttlMs: 60 * MIN, quietMs: MIN, icon: 'alert', tone: 'warning', act: { type: 'moderation' }, sound: 'news' },
  'player-like': { priority: 18, ttlMs: 60 * MIN, quietMs: MIN, icon: 'thumb-up', tone: 'ok', act: { type: 'my-profile' } },
  // Une personne que j'ai invitée a fini sa première partie (invitations.ts) : un vrai moment, avec son son.
  'player-invited': { priority: 12, ttlMs: 24 * 60 * MIN, quietMs: MIN, icon: 'friend-add', tone: 'ok', act: { type: 'my-profile' }, sound: 'news' },
  // Une de mes propositions est passée « fait » (feedback.ts, contributions).
  // Un autre programme de borne ouvert pendant la partie (PinUP Popper, dmdext… : coexistence.ts, programsDuringGame),
  // même accepté au démarrage : il peut prendre le processeur, le disque ou le DMD réel par moments (17/11/2026, joueur venu
  // de PinUP Popper : arrêts de 1 à 2 s sur presque toutes les tables). Par-dessus VPX, une fois par jour et par programme.
  'program-open': { priority: 6, ttlMs: 10 * MIN, quietMs: 24 * 60 * MIN, icon: 'alert', tone: 'warning', act: { type: 'activity' }, away: true, journal: false },
  // Une partie lancée en relief NVIDIA qui se joue à plat (anaglyph-menu.ts, prepareGame) : la raison par-dessus VPX,
  // sinon le joueur ne voit qu'une table sans relief (PinCab, 25/11/2026 : 3D Fix Manager resté ouvert). Une fois par raison et par heure.
  'stereo-flat': { priority: 5, ttlMs: 10 * MIN, quietMs: 60 * MIN, icon: 'alert', tone: 'warning', act: { type: 'activity' }, away: true, journal: false },
  // La ROM de la table n'a pas démarré (romstart.ts, lue dans vpinball.log pendant la partie) : VPX reste ouvert sur
  // une table muette, sans DMD (Twilight Zone d'un joueur, 05/12/2026 : tz_94ch absente). Par-dessus VPX, dès que le
  // journal le dit ; à la sortie, l'écran de la table donne le fichier et le correctif. Une fois par table et par ROM.
  'rom-not-started': { priority: 3, ttlMs: 10 * MIN, quietMs: MIN, icon: 'alert', tone: 'error', act: { type: 'activity' }, away: true, journal: false },
  'idea-shipped': { priority: 12, ttlMs: 24 * 60 * MIN, quietMs: MIN, icon: 'sparkle', tone: 'ok', act: { type: 'my-profile' }, sound: 'news' },
  // L'équipe répond à un rapport ou à une proposition du joueur (feedback-threads.ts) : partout, comme
  // un message d'ami ; un clic ouvre l'échange (team-threads-menu.ts).
  'team-reply': { priority: 8, ttlMs: 24 * 60 * MIN, quietMs: MIN, icon: 'message', tone: 'ok', act: { type: 'team-threads' }, away: true, sound: 'news' },
  'friend-request': { priority: 10, ttlMs: 60 * MIN, quietMs: 24 * 60 * MIN, icon: 'friend-request', tone: 'warning', act: { type: 'friend-requests' } },
  'friend-accepted': { priority: 11, ttlMs: 60 * MIN, quietMs: 24 * 60 * MIN, icon: 'friends', tone: 'ok', act: { type: 'friends' } },
  'download-failed': { priority: 12, ttlMs: 60 * MIN, quietMs: 60 * MIN, icon: 'alert', tone: 'error', act: { type: 'downloads' } },
  'download-done': { priority: 13, ttlMs: 30 * MIN, quietMs: 60 * MIN, icon: 'check', tone: 'ok', act: { type: 'downloads' } },
  'friend-online': { priority: 14, ttlMs: 10 * MIN, quietMs: 15 * MIN, icon: 'friends', tone: 'info', act: { type: 'friends' }, away: true, sound: 'friend' },
  'friend-record': { priority: 15, ttlMs: 30 * MIN, quietMs: 24 * 60 * MIN, icon: 'star', tone: 'ok', act: { type: 'friends' } },
  'friend-badge': { priority: 16, ttlMs: 30 * MIN, quietMs: 24 * 60 * MIN, icon: 'medal', tone: 'ok', act: { type: 'friends' } },
  'friend-playing': { priority: 17, ttlMs: 5 * MIN, quietMs: 20 * MIN, icon: 'play', tone: 'info', act: { type: 'friends' } },
};

/** Notification de la partie entre amis (NoticeRule.live). */
export const isLiveNotice = (kind: NoticeKind): boolean => NOTICE_RULES[kind].live === true;
/** Notification qui se montre partout, menu système et partie compris (NoticeRule.away). */
export const isAwayNotice = (kind: NoticeKind): boolean => NOTICE_RULES[kind].away === true;

/** Durée à l'écran, départ (fondu de frontend.css, .notice-toast.leaving) et pause avant la suivante. */
export const NOTICE_SHOW_MS = 6_000;
/** La partie entre amis : le temps de la voir en jouant une autre table. */
export const NOTICE_LIVE_SHOW_MS = 10_000;
export const NOTICE_LEAVE_MS = 400;
export const NOTICE_GAP_MS = 800;
/** Un évènement attend ce délai avant de se montrer : ceux qui arrivent dans la foulée le rejoignent. */
export const NOTICE_GATHER_MS = 1_200;
/** Trois genres ou plus qui attendent ensemble : un seul résumé. */
export const NOTICE_DIGEST_KINDS = 3;
/** Au plus tant d'évènements en attente (les moins urgents, puis les plus anciens, partent). */
export const NOTICE_PENDING_MAX = 40;
/** Longueur du titre et de la précision : chacun tient sur une ligne (frontend.css, .notice-toast). */
export const NOTICE_TITLE_MAX = 40;
export const NOTICE_DETAIL_MAX = 56;
/** Un nom d'ami ou un titre de table dans une phrase. */
const NAME_MAX = 16;
const SUBJECT_MAX = 34;

/** Ce que le menu des tables dessine (app/renderer/frontend.js, noticeToast). */
export interface NoticeView {
  /** Le même id d'un rendu à l'autre : la notification ne rejoue pas son entrée. */
  id: string;
  icon: IconName;
  tone: NoticeTone;
  title: string;
  detail?: string;
  act?: NoticeAct;
  /** Partie entre amis (NoticeRule.live) : reste même notifications coupées. */
  live?: true;
  /** Se dessine aussi dans le menu système et par-dessus VPX (NoticeRule.away). */
  away?: true;
  /** Son de son entrée (NoticeRule.sound). */
  sound?: UiSoundId;
  /** En train de s'estomper. */
  leaving?: boolean;
  /** Le joueur dont elle parle, quand elle n'en annonce qu'un : sa pastille à la place de l'icône. */
  player?: { key: string; name: string };
}

/** Réglage du menu système (mediaview.ts, MenuMediaSettings.notices). */
export type NoticesMode = 'all' | 'count' | 'off';
export const NOTICES_MODES: readonly NoticesMode[] = ['all', 'count', 'off'];

// ---------------------------------------------------------------------------
// Textes

/** Coupe au mot près sans le dépasser, avec « … » ; jamais au milieu d'un caractère composé. */
export function shortened(text: string, max: number): string {
  const chars = [...text.trim()];
  if (chars.length <= max) return chars.join('');
  return chars.slice(0, Math.max(1, max - 1)).join('').trimEnd() + '…';
}

/** « Bruno, Chloé et David », puis « Bruno, Chloé et 3 autres » dans la longueur permise. */
export function nameList(names: readonly string[], max = NOTICE_DETAIL_MAX): string {
  const all = [...new Set(names.map((n) => shortened(n, NAME_MAX)))];
  const join = (shown: string[], rest: number) => {
    if (!rest) return shown.length > 1 ? t('{list} et {last}', { list: shown.slice(0, -1).join(', '), last: shown[shown.length - 1]! }) : (shown[0] ?? '');
    return tn(rest, '{list} et {n} autre', '{list} et {n} autres', { list: shown.join(', ') });
  };
  for (let shown = all.length; shown >= 1; shown--) {
    const text = join(all.slice(0, shown), all.length - shown);
    if ([...text].length <= max) return text;
  }
  return shortened(join(all.slice(0, 1), all.length - 1), max);
}

/** Les sujets à la suite, « · » entre eux, dans la longueur permise. */
function subjectList(subjects: readonly string[]): string {
  const all = [...new Set(subjects.filter(Boolean))];
  const fits = (s: string) => [...s].length <= NOTICE_DETAIL_MAX;
  // Le plus de sujets entiers possible ; ceux qui ne tiennent pas, « … » à la suite.
  for (let shown = all.length; shown >= 1; shown--) {
    const text = all.slice(0, shown).join(' · ') + (shown < all.length ? ' · …' : '');
    if (fits(text)) return text;
  }
  return all.length ? shortened(all[0]!, NOTICE_DETAIL_MAX) : '';
}

const capitalized = (s: string | undefined) => (s ? s.charAt(0).toLocaleUpperCase() + s.slice(1) : '');

/**
 * « Bruno et Léa ont accepté » : les noms, entiers et distincts, quand ils tiennent dans la place
 * que laisse le reste de la phrase ; sinon le nombre (« 3 invités ont accepté ») : un nom ne se
 * coupe pas, et deux joueurs aux noms raccourcis pareils ne se fondent pas en un.
 */
function namesTitle(said: (names: string) => string, counted: () => string, events: readonly NoticeEvent[]): string {
  const room = NOTICE_TITLE_MAX - [...said('')].length;
  const all = events.map((e) => e.who ?? '?');
  const whole = all.every((name) => [...name].length <= NAME_MAX) && new Set(all).size === all.length;
  const names = nameList(all, 200);
  return whole && [...names].length <= room ? said(names) : counted();
}

/** Pourquoi un invité ne vient pas, en une courte phrase (« N’a pas cette table »). */
function reasonText(reason: LiveNoticeReason | undefined): string | undefined {
  switch (reason) {
    case 'missing':
      return t('N’a pas cette table');
    case 'other-version':
      return t('N’a pas la même version');
    case 'busy':
      return t('Occupé pour l’instant');
    case 'expired':
      return t('Pas de réponse');
    case 'offline':
      return t('Passé hors ligne : invitation retirée');
    case 'failed':
      return t('Sa partie n’a pas démarré');
    default:
      return undefined;
  }
}

/** La même raison, en deux ou trois mots, dans la liste d'un regroupement (« David : pas la table »). */
function reasonShort(reason: LiveNoticeReason | undefined): string | undefined {
  switch (reason) {
    case 'missing':
      return t('pas la table');
    case 'other-version':
      return t('autre version');
    case 'busy':
      return t('occupé');
    case 'expired':
      return t('pas de réponse');
    case 'offline':
      return t('hors ligne');
    case 'failed':
      return t('pas démarrée');
    default:
      return undefined;
  }
}

/** Où retrouver la partie entre amis au clavier ou aux boutons : son entrée, en tête de « Mes amis ». */
const livePath = () => t('Menu système > Communauté > Joueurs');

/**
 * Titre et précision d'un groupe d'évènements du même genre (le premier est le plus ancien).
 * `full` : le texte entier, rien de raccourci (Activité récente, activity.ts) ; sans lui, chacun
 * tient sur la ligne de la notification.
 */
export function noticeText(kind: NoticeKind, stored: readonly NoticeEvent[], opts: { full?: boolean } = {}): { title: string; detail?: string } {
  // Textes gardés (LaterText) dits dans la langue du moment.
  const events: SaidEvent[] = stored.map(({ subject, extra, ...e }) => ({ ...e, ...(subject !== undefined ? { subject: say(subject) } : {}), ...(extra !== undefined ? { extra: say(extra) } : {}) }));
  const one = events.length === 1 ? events[0] : undefined;
  const n = events.length;
  const full = opts.full === true;
  const names = () => nameList(events.map((e) => e.who ?? '?'), full ? Number.MAX_SAFE_INTEGER : NOTICE_DETAIL_MAX);
  const who = (e: SaidEvent) => (full ? (e.who ?? '?') : shortened(e.who ?? '?', NAME_MAX));
  const subject = (e: SaidEvent) => (full ? (e.subject ?? '') : shortened(e.subject ?? '', SUBJECT_MAX));
  const fit = (r: { title: string; detail?: string }) => (full ? { title: r.title, ...(r.detail ? { detail: r.detail } : {}) } : { title: shortened(r.title, NOTICE_TITLE_MAX), ...(r.detail ? { detail: shortened(r.detail, NOTICE_DETAIL_MAX) } : {}) });
  switch (kind) {
    case 'live-invite':
      return fit(one ? { title: t('{name} t’invite à rejoindre une partie', { name: who(one) }), ...(one.subject ? { detail: subject(one) } : {}) } : { title: tn(n, '{n} invitation à une partie', '{n} invitations à une partie'), detail: names() });
    case 'live-invite-ended': {
      // La dernière fin dit tout : une seule invitation par hôte à la fois.
      const last = events[events.length - 1]!;
      const name = who(last);
      const said: Record<LiveInviteEnd, { title: string; detail?: string }> = {
        cancelled: { title: t('{name} a annulé son invitation', { name }) },
        started: { title: t('{name} a lancé la partie sans toi', { name }) },
        replaced: { title: t('{name} a changé de table', { name }) },
        expired: { title: t('Invitation de {name} expirée', { name }), detail: t('Pas de réponse en deux minutes') },
        offline: { title: t('Invitation de {name} retirée', { name }), detail: t('Tu semblais hors ligne de son côté') },
        'host-offline': { title: t('{name} est passé hors ligne', { name }), detail: t('Son invitation est retirée') },
        full: { title: t('La partie de {name} est complète', { name }) },
      };
      const r = said[last.end ?? 'cancelled'];
      return fit({ title: r.title, ...(r.detail ? { detail: r.detail } : last.subject ? { detail: subject(last) } : {}) });
    }
    case 'live-joined':
      return fit({ title: one ? t('{name} a rejoint ta partie', { name: who(one) }) : namesTitle((names) => t('{names} ont rejoint ta partie', { names }), () => tn(n, '{n} joueur a rejoint ta partie', '{n} joueurs ont rejoint ta partie'), events), detail: t('Elle part d’elle-même dès qu’elle est complète') });
    case 'live-accepted':
      return fit({ title: one ? t('{name} a accepté ton invitation', { name: who(one) }) : namesTitle((names) => t('{names} ont accepté', { names }), () => tn(n, '{n} invité a accepté', '{n} invités ont accepté'), events), detail: t('Pour lancer : {path}', { path: livePath() }) });
    case 'live-declined': {
      if (one) {
        const reason = reasonText(one.reason);
        const title = one.reason === 'expired' ? t('Pas de réponse de {name}', { name: who(one) }) : one.reason === 'offline' ? t('{name} est passé hors ligne', { name: who(one) }) : t('{name} a décliné ton invitation', { name: who(one) });
        const detail = one.reason === 'offline' ? t('Invitation retirée') : one.reason !== 'expired' ? reason : undefined;
        return fit({ title, ...(detail ? { detail } : {}) });
      }
      return fit({ title: namesTitle((names) => t('{names} ont décliné', { names }), () => tn(n, '{n} invité a décliné', '{n} invités ont décliné'), events), detail: subjectList(events.map((e) => [who(e), reasonShort(e.reason)].filter(Boolean).join(' : '))) });
    }
    case 'live-left':
      return fit({ title: one ? (one.reason === 'failed' ? t('La partie de {name} n’a pas démarré', { name: who(one) }) : t('{name} a quitté la partie', { name: who(one) })) : namesTitle((names) => t('{names} ont quitté la partie', { names }), () => tn(n, '{n} joueur a quitté la partie', '{n} joueurs ont quitté la partie'), events), ...(events[0]?.subject ? { detail: subject(events[0]) } : {}) });
    case 'live-cancelled':
      return fit({ title: t('{name} a annulé la partie', { name: who(events[events.length - 1]!) }), ...(events[0]?.subject ? { detail: subject(events[0]) } : {}) });
    case 'live-finished': {
      // La dernière : une seule partie entre amis à la fois.
      const last = events[events.length - 1]!;
      const title = last.won ? t('Partie entre amis : tu gagnes !') : last.who ? t('Partie entre amis : {name} gagne', { name: who(last) }) : t('Partie entre amis terminée');
      // Le chemin des résultats d'abord : c'est lui qui reste quand la place manque (frontend.js, fitNotice).
      const place = !last.won && last.place ? t('toi : place {rank} sur {n}', { rank: last.place.rank, n: last.place.of }) : undefined;
      return fit({ title, detail: [t('Menu système > Communauté'), place].filter(Boolean).join(' · ') });
    }
    case 'friend-message': {
      // Le dernier message en précision : c'est lui qu'on veut lire.
      const last = events[events.length - 1]!;
      const same = events.every((e) => e.who === last.who);
      if (one) return fit({ title: t('Message de {name}', { name: who(one) }), ...(one.extra ? { detail: one.extra } : {}) });
      return fit(same ? { title: tn(n, '{n} message de {name}', '{n} messages de {name}', { name: who(last) }), ...(last.extra ? { detail: last.extra } : {}) } : { title: tn(n, '{n} message de tes amis', '{n} messages de tes amis'), detail: names() });
    }
    case 'room-mention': {
      // `subject` : le salon ; `extra` : la ligne.
      const last = events[events.length - 1]!;
      if (one) return fit({ title: t('{name} te cite · {room}', { name: who(one), room: one.subject ?? '' }), ...(one.extra ? { detail: one.extra } : {}) });
      return fit({ title: tn(n, '{n} mention dans les salons', '{n} mentions dans les salons'), detail: last.extra ? `${who(last)} : ${last.extra}` : names() });
    }
    case 'room-line': {
      // `subject` : le salon ; `extra` : la ligne ; `who` : son auteur.
      const last = events[events.length - 1]!;
      const rooms = [...new Set(events.map((e) => e.subject ?? ''))];
      if (one) return fit({ title: t('{name} · {room}', { name: who(one), room: one.subject ?? '' }), ...(one.extra ? { detail: one.extra } : {}) });
      const title = rooms.length === 1 ? tn(n, '{n} nouveau message · {room}', '{n} nouveaux messages · {room}', { room: rooms[0]! }) : tn(n, '{n} nouveau message dans les salons', '{n} nouveaux messages dans les salons');
      return fit({ title, detail: last.extra ? `${who(last)} : ${last.extra}` : names() });
    }
    case 'group-message': {
      // `subject` : le groupe ; `extra` : le message ; `who` : son auteur.
      const last = events[events.length - 1]!;
      const groups = [...new Set(events.map((e) => e.subject ?? ''))];
      if (one) return fit({ title: t('{name} · {group}', { name: who(one), group: one.subject ?? '' }), ...(one.extra ? { detail: one.extra } : {}) });
      const title = groups.length === 1 ? tn(n, '{n} nouveau message · {group}', '{n} nouveaux messages · {group}', { group: groups[0]! }) : tn(n, '{n} nouveau message dans tes groupes', '{n} nouveaux messages dans tes groupes');
      return fit({ title, detail: last.extra ? `${who(last)} : ${last.extra}` : names() });
    }
    case 'group-mention': {
      // `subject` : le groupe ; `extra` : le message ; `who` : qui me mentionne.
      const last = events[events.length - 1]!;
      const groups = [...new Set(events.map((e) => e.subject ?? ''))];
      if (one) return fit({ title: t('{name} t’a mentionné dans {group}', { name: who(one), group: one.subject ?? '' }), ...(one.extra ? { detail: one.extra } : {}) });
      const title = groups.length === 1 ? tn(n, '{n} mention · {group}', '{n} mentions · {group}', { group: groups[0]! }) : tn(n, '{n} mention dans tes groupes', '{n} mentions dans tes groupes');
      return fit({ title, detail: last.extra ? `${who(last)} : ${last.extra}` : names() });
    }
    case 'group-invite':
      // `subject` : le groupe.
      return fit(one ? { title: t('{name} t’invite dans « {group} »', { name: who(one), group: one.subject ?? '' }), detail: t('Communauté › Groupes') } : { title: tn(n, '{n} invitation dans un groupe', '{n} invitations dans des groupes'), detail: names() });
    case 'place-taken': {
      // `who` : celui qui me passe devant ; `subject` : la table ; `extra` : les scores et ma place.
      if (one) {
        const long = t('{name} t’a dépassé sur {table}', { name: who(one), table: one.subject ?? '' });
        if (full || [...long].length <= NOTICE_TITLE_MAX) return fit({ title: long, ...(one.extra ? { detail: one.extra } : {}) });
        return fit({ title: t('{name} t’a dépassé', { name: who(one) }), detail: [subject(one), one.extra].filter(Boolean).join(' · ') });
      }
      return fit({ title: tn(n, 'On t’a dépassé sur {n} table', 'On t’a dépassé sur {n} tables'), detail: subjectList(events.map((e) => t('{name} · {table}', { name: who(e), table: subject(e) }))) });
    }
    case 'challenge': {
      // `who` : l'autre joueur ; `subject` : la table ; `extra` : les scores, le temps qui reste, les XP ; `stage` : l'étape.
      if (!one) return fit({ title: tn(n, '{n} nouvelle de tes défis', '{n} nouvelles de tes défis'), detail: subjectList(events.map((e) => t('{name} · {table}', { name: who(e), table: subject(e) }))) });
      const name = who(one);
      const title = (() => {
        switch (one.stage) {
          case 'beaten':
            return t('{name} a battu ton score : à toi', { name });
          case 'expiring':
            return t('Défi contre {name} : plus que 6 h', { name });
          case 'won':
            return t('Défi gagné contre {name}', { name });
          case 'lost':
            return t('Défi perdu contre {name}', { name });
          case 'expired':
            return t('Défi expiré : {name} n’a pas joué', { name });
          case 'declined':
            return t('{name} a refusé ton défi', { name });
          default:
            return t('{name} te défie', { name });
        }
      })();
      return fit({ title, detail: [subject(one), one.extra].filter(Boolean).join(' · ') });
    }
    case 'room-report': {
      const last = events[events.length - 1]!;
      if (one) return fit({ title: t('Signalement · {room}', { room: one.subject ?? '' }), ...(one.extra ? { detail: one.extra } : {}) });
      return fit({ title: tn(n, '{n} signalement à traiter', '{n} signalements à traiter'), ...(last.extra ? { detail: last.extra } : {}) });
    }
    case 'player-like': {
      // `subject` : ce qui est aimé (« Comet Chaser · 14 210 500 », un badge).
      const last = events[events.length - 1]!;
      if (one) return fit({ title: t('{name} aime ton activité', { name: who(one) }), ...(one.subject ? { detail: subject(one) } : {}) });
      return fit({ title: namesTitle((names) => t('{names} aiment ton activité', { names }), () => tn(n, '{n} « J’aime » sur ton activité', '{n} « J’aime » sur ton activité'), events), ...(last.subject ? { detail: subject(last) } : {}) });
    }
    case 'player-invited':
      // `who` : la personne invitée.
      return fit(one ? { title: t('{name}, que tu as invité, vient de finir sa première partie', { name: who(one) }), detail: t('Elle compte parmi tes personnes invitées') } : { title: tn(n, '{n} personne invitée a fini sa première partie', '{n} personnes invitées ont fini leur première partie'), detail: names() });
    case 'program-open':
      // `subject` : les programmes ouverts (« PinUP Popper et dmdext »).
      return fit({ title: t('Ouvert pendant la partie : {names}', { names: events[events.length - 1]!.subject ?? '' }), detail: t('Il peut ralentir la partie : ferme-le') });
    case 'stereo-flat':
      // `subject` : la raison (titre du manque, nvidia3dVisionIssues).
      return fit({ title: t('Partie à plat, sans relief'), detail: events[events.length - 1]!.subject ?? '' });
    case 'rom-not-started': {
      // `subject` : la ROM ; `extra` : les fichiers que PinMAME n'a pas trouvés (vide s'il n'en a nommé aucun).
      const last = events[events.length - 1]!;
      return fit({ title: t('La ROM « {rom} » n’a pas démarré', { rom: last.subject ?? '' }), detail: last.extra ? t('Manque dans son zip : {files}', { files: last.extra }) : t('Ferme la table : la suite te dit quoi faire') });
    }
    case 'idea-shipped':
      // `subject` : le titre de la proposition.
      return fit(one ? { title: t('Ton idée est arrivée dans Cyber Pinball'), ...(one.subject ? { detail: subject(one) } : {}) } : { title: tn(n, '{n} de tes idées est arrivée dans Cyber Pinball', '{n} de tes idées sont arrivées dans Cyber Pinball'), detail: subjectList(events.map(subject)) });
    case 'team-reply': {
      // `subject` : le fil (titre du rapport, de la proposition) ; `extra` : la réponse.
      const last = events[events.length - 1]!;
      if (one) return fit({ title: t('L’équipe te répond'), detail: one.extra ?? subject(one) });
      return fit({ title: tn(n, '{n} réponse de l’équipe', '{n} réponses de l’équipe'), detail: last.extra ?? subjectList(events.map(subject)) });
    }
    case 'friend-online':
      return fit(one ? { title: t('{name} vient de se connecter', { name: who(one) }) } : { title: tn(n, '{n} ami vient de se connecter', '{n} amis viennent de se connecter'), detail: names() });
    case 'friend-request':
      return fit(one ? { title: t('Demande d’ami : {name}', { name: who(one) }), detail: t('Menu système > Communauté > Joueurs > Demandes d’amis') } : { title: tn(n, '{n} demande d’ami', '{n} demandes d’ami'), detail: names() });
    case 'friend-accepted':
      return fit(one ? { title: t('{name} a accepté ta demande', { name: who(one) }), detail: t('Vous êtes maintenant amis') } : { title: tn(n, '{n} demande acceptée', '{n} demandes acceptées'), detail: names() });
    case 'friend-playing':
      return fit(one ? { title: t('{name} lance une partie', { name: who(one) }), ...(one.subject ? { detail: subject(one) } : {}) } : { title: tn(n, '{n} ami lance une partie', '{n} amis lancent une partie'), detail: names() });
    case 'friend-record':
      return fit(one ? { title: t('Nouveau record de {name}', { name: who(one) }), detail: [subject(one), one.extra].filter(Boolean).join(' · ') } : { title: tn(n, '{n} record de tes amis', '{n} records de tes amis'), detail: names() });
    case 'friend-badge':
      return fit(one ? { title: t('Badge de {name}', { name: who(one) }), ...(one.extra ? { detail: one.extra } : {}) } : { title: tn(n, '{n} badge pour tes amis', '{n} badges pour tes amis'), detail: names() });
    case 'download-done':
      return fit(one ? { title: t('Téléchargement fini'), detail: [subject(one), one.from ? t('de {name}', { name: full ? one.from : shortened(one.from, NAME_MAX) }) : ''].filter(Boolean).join(' · ') } : { title: tn(n, '{n} téléchargement fini', '{n} téléchargements finis'), detail: subjectList(events.map(subject)) });
    case 'download-failed':
      // La cause d'abord : c'est elle qui doit rester lisible quand la place manque.
      return fit(one ? { title: t('Téléchargement bloqué'), detail: [capitalized(one.extra), subject(one)].filter(Boolean).join(' · ') } : { title: tn(n, '{n} téléchargement bloqué', '{n} téléchargements bloqués'), detail: subjectList(events.map(subject)) });
  }
}

/** Une ligne du résumé : « 2 amis connectés », « 1 téléchargement fini »… */
function digestPart(kind: NoticeKind, n: number): string {
  switch (kind) {
    // La partie entre amis n'entre jamais dans un résumé (NoticeRule.live) : sa part, au cas où.
    case 'live-invite':
      return tn(n, '{n} invitation', '{n} invitations');
    case 'live-invite-ended':
      return tn(n, '{n} invitation retirée', '{n} invitations retirées');
    case 'live-finished':
      return tn(n, '{n} partie entre amis finie', '{n} parties entre amis finies');
    case 'live-cancelled':
      return tn(n, '{n} partie annulée', '{n} parties annulées');
    case 'live-accepted':
      return tn(n, '{n} invitation acceptée', '{n} invitations acceptées');
    case 'live-joined':
      return tn(n, '{n} joueur arrivé', '{n} joueurs arrivés');
    case 'live-declined':
      return tn(n, '{n} invitation déclinée', '{n} invitations déclinées');
    case 'live-left':
      return tn(n, '{n} joueur parti', '{n} joueurs partis');
    case 'friend-message':
      return tn(n, '{n} message', '{n} messages');
    case 'player-like':
      return tn(n, '{n} « J’aime »', '{n} « J’aime »');
    case 'player-invited':
      return tn(n, '{n} personne invitée', '{n} personnes invitées');
    case 'program-open':
      return tn(n, '{n} programme ouvert', '{n} programmes ouverts');
    case 'stereo-flat':
      return tn(n, '{n} partie à plat', '{n} parties à plat');
    case 'rom-not-started':
      return tn(n, '{n} ROM non démarrée', '{n} ROM non démarrées');
    case 'idea-shipped':
      return tn(n, '{n} idée arrivée', '{n} idées arrivées');
    case 'team-reply':
      return tn(n, '{n} réponse de l’équipe', '{n} réponses de l’équipe');
    case 'room-mention':
      return tn(n, '{n} mention', '{n} mentions');
    case 'room-line':
      return tn(n, '{n} message de salon', '{n} messages de salon');
    case 'room-report':
      return tn(n, '{n} signalement', '{n} signalements');
    case 'place-taken':
      return tn(n, '{n} place prise', '{n} places prises');
    case 'challenge':
      return tn(n, '{n} défi', '{n} défis');
    case 'group-message':
      return tn(n, '{n} message de groupe', '{n} messages de groupe');
    case 'group-mention':
      return tn(n, '{n} mention dans un groupe', '{n} mentions dans un groupe');
    case 'group-invite':
      return tn(n, '{n} invitation dans un groupe', '{n} invitations dans des groupes');
    case 'friend-online':
      return tn(n, '{n} ami connecté', '{n} amis connectés');
    case 'friend-request':
      return tn(n, '{n} demande d’ami', '{n} demandes d’ami');
    case 'friend-accepted':
      return tn(n, '{n} nouvel ami', '{n} nouveaux amis');
    case 'friend-playing':
      return tn(n, '{n} partie lancée', '{n} parties lancées');
    case 'friend-record':
      return tn(n, '{n} record', '{n} records');
    case 'friend-badge':
      return tn(n, '{n} badge', '{n} badges');
    case 'download-done':
      return tn(n, '{n} téléchargement fini', '{n} téléchargements finis');
    case 'download-failed':
      return tn(n, '{n} téléchargement bloqué', '{n} téléchargements bloqués');
  }
}

/** Résumé de plusieurs genres, du plus urgent au moins urgent. */
export function digestText(groups: readonly { kind: NoticeKind; events: readonly NoticeEvent[] }[]): { title: string; detail: string } {
  const total = groups.reduce((sum, g) => sum + g.events.length, 0);
  return { title: tn(total, '{n} nouveauté', '{n} nouveautés'), detail: subjectList(groups.map((g) => digestPart(g.kind, g.events.length))) };
}

// ---------------------------------------------------------------------------
// File

export interface NoticeContext {
  /** Le menu des tables est à l'écran, rien ne s'y oppose (partie, attente, invité, écran plein, constat). */
  canShow: boolean;
  /** L'évènement a-t-il encore lieu d'être (l'ami encore en ligne, la demande encore là) ? */
  still?: (e: NoticeEvent) => boolean;
  /**
   * Ailleurs qu'au menu des tables (menu système, par-dessus VPX) : seulement ce qui se montre
   * partout (NoticeRule.away). Les autres attendent ; celle qui se montrait part tout de suite.
   */
  away?: boolean;
}

export interface NoticeTick {
  view?: NoticeView;
  /** Quand rappeler tick (ms, même horloge) ; undefined : rien n'attend. */
  nextAt?: number;
  /**
   * La notification qui vient d'entrer à l'écran, à ce tick seulement : ses évènements, et si elle
   * les résume (« 4 nouveautés ») sans les dire. Activité récente (activity.ts) tient pour lus ceux
   * qui ont été dits, pas ceux d'un résumé.
   */
  entered?: { events: readonly NoticeEvent[]; digest: boolean };
}

interface Showing {
  id: string;
  view: NoticeView;
  shownAt: number;
  showMs: number;
  /** Tenue longtemps (NoticeRule.holdMs) : les évènements qu'elle dit, pour savoir s'ils ont encore lieu d'être. */
  held?: readonly NoticeEvent[];
}

export interface NoticeCenter {
  push(events: readonly NoticeEvent[]): void;
  /** L'état à l'instant `now` : la notification à dessiner, et quand repasser. */
  tick(now: number, ctx: NoticeContext): NoticeTick;
  /** Dit ailleurs (un bandeau) : pas redit avant son délai, retiré s'il attendait. */
  said(kind: NoticeKind, key: string, at: number): void;
  /** Tout oublier (réglage coupé) ; `keep` : ce qui reste quand même (la partie entre amis). */
  clear(keep?: (e: NoticeEvent) => boolean): void;
  /** Évènements en attente (essais, journal). */
  pending(): readonly NoticeEvent[];
}

const byUrgency = (a: NoticeEvent, b: NoticeEvent) => NOTICE_RULES[a.kind].priority - NOTICE_RULES[b.kind].priority || a.at - b.at;
const identity = (e: Pick<NoticeEvent, 'kind' | 'key'>) => `${e.kind}|${e.key}`;

export function createNoticeCenter(): NoticeCenter {
  let pending: NoticeEvent[] = [];
  /** Dernière fois qu'un évènement a été annoncé (ou retenu pour l'être), par genre + key. */
  const said = new Map<string, number>();
  let showing: Showing | undefined;
  /** Fin du dernier départ : la suivante attend NOTICE_GAP_MS. */
  let freeAt = 0;
  let serial = 0;

  function push(events: readonly NoticeEvent[]): void {
    for (const e of events) {
      const id = identity(e);
      const last = said.get(id);
      if (last !== undefined && e.at - last < NOTICE_RULES[e.kind].quietMs) continue;
      if (pending.some((p) => identity(p) === id)) continue;
      said.set(id, e.at);
      pending.push(e);
    }
    if (pending.length > NOTICE_PENDING_MAX) pending = [...pending].sort(byUrgency).slice(0, NOTICE_PENDING_MAX);
  }

  function tick(now: number, ctx: NoticeContext): NoticeTick {
    const still = ctx.still ?? (() => true);
    pending = pending.filter((e) => now - e.at <= NOTICE_RULES[e.kind].ttlMs && still(e));
    // Plus le droit de se montrer (partie lancée, écran plein ouvert) : celle à l'écran est vue, elle part tout de suite.
    if (!ctx.canShow) {
      if (showing) freeAt = now;
      showing = undefined;
      return { nextAt: nextExpiry() };
    }
    // Hors du menu des tables : celle qui se montrait et n'est pas de la partie entre amis est vue, elle part.
    if (ctx.away && showing && !showing.view.away) {
      freeAt = now;
      showing = undefined;
    }
    if (showing) {
      // Tenue longtemps : elle part dès qu'elle n'a plus lieu d'être, ou, passé NOTICE_SHOW_MS, dès qu'une autre
      // attend. Son départ, une fois décidé, est figé (showMs raccourci) : il ne recule plus d'un passage à l'autre.
      if (showing.held) {
        const waiting = (ctx.away ? pending.filter((e) => isAwayNotice(e.kind)) : pending).length > 0;
        const early = !showing.held.some(still) ? now : waiting ? Math.max(showing.shownAt + NOTICE_SHOW_MS, now) : undefined;
        if (early !== undefined && early < showing.shownAt + showing.showMs) {
          showing = { ...showing, showMs: early - showing.shownAt };
          delete showing.held;
        }
      }
      const leaveAt = showing.shownAt + showing.showMs;
      const goneAt = leaveAt + NOTICE_LEAVE_MS;
      if (now < leaveAt) return { view: showing.view, nextAt: leaveAt };
      if (now < goneAt) return { view: { ...showing.view, leaving: true }, nextAt: goneAt };
      showing = undefined;
      freeAt = goneAt;
    }
    const ready = ctx.away ? pending.filter((e) => isAwayNotice(e.kind)) : pending;
    if (!ready.length) return ctx.away ? { nextAt: nextExpiry() } : {};
    // Le plus ancien attend d'avoir rassemblé ceux qui arrivent dans la foulée (une invitation, non : elle paraît avec son carillon).
    const readyAt = Math.max(freeAt + NOTICE_GAP_MS, Math.min(...ready.map((e) => e.at + (NOTICE_RULES[e.kind].gatherMs ?? NOTICE_GATHER_MS))));
    if (now < readyAt) return { nextAt: readyAt };
    const groups = groupsOf(ready);
    let view: Omit<NoticeView, 'id'>;
    let entered: NonNullable<NoticeTick['entered']>;
    // La partie entre amis passe d'abord, seule (NoticeRule.live) ; les autres genres, en résumé s'ils sont trois ou plus.
    if (!NOTICE_RULES[groups[0]!.kind].live && groups.length >= NOTICE_DIGEST_KINDS) {
      // Résumé : tout ce qui attend, en une fois ; un clic ouvre Activité récente, qui les dit chacun en entier.
      const text = digestText(groups);
      view = { icon: 'info', tone: 'info', title: text.title, detail: text.detail, act: { type: 'activity' } };
      entered = { events: groups.flatMap((g) => g.events), digest: true };
      pending = [];
    } else {
      const group = groups[0]!;
      const rule = NOTICE_RULES[group.kind];
      // Un seul joueur en cause (le dernier évènement pour une fin d'invitation) : sa pastille.
      const players = [...new Set(group.events.map((e) => e.player))];
      const lone = players.length === 1 && players[0] ? group.events.find((e) => e.player === players[0]) : undefined;
      view = {
        icon: rule.icon,
        tone: rule.tone,
        ...noticeText(group.kind, group.events),
        ...(lone ? { player: { key: lone.player!, name: lone.who ?? '?' } } : {}),
        // Une place prise : la table de la plus récente (un clic la lance).
        act:
          rule.act.type === 'place-taken' ? { type: 'place-taken', key: group.events[group.events.length - 1]!.key }
          // Un défi : celui de la plus récente nouvelle (un clic ouvre son écran).
          : rule.act.type === 'challenge' ? { type: 'challenge', ...(group.events[group.events.length - 1]!.thread ? { id: group.events[group.events.length - 1]!.thread! } : {}) }
          : rule.act,
        ...(rule.live ? { live: true as const } : {}),
        ...(rule.away ? { away: true as const } : {}),
        ...(rule.sound ? { sound: rule.sound } : {}),
      };
      entered = { events: group.events, digest: false };
      pending = pending.filter((e) => e.kind !== group.kind);
    }
    serial++;
    const hold = entered.digest ? undefined : NOTICE_RULES[groups[0]!.kind].holdMs;
    const showMs = hold ?? (view.live ? NOTICE_LIVE_SHOW_MS : NOTICE_SHOW_MS);
    showing = { id: `n${serial}`, view: { id: `n${serial}`, ...view }, shownAt: now, showMs, ...(hold ? { held: entered.events } : {}) };
    return { view: showing.view, nextAt: now + showMs, entered };
  }

  function nextExpiry(): number | undefined {
    if (!pending.length) return undefined;
    return Math.min(...pending.map((e) => e.at + NOTICE_RULES[e.kind].ttlMs)) + 1;
  }

  return {
    push,
    tick,
    said: (kind, key, at) => {
      said.set(identity({ kind, key }), at);
      pending = pending.filter((e) => identity(e) !== identity({ kind, key }));
    },
    clear: (keep) => {
      pending = keep ? pending.filter(keep) : [];
      if (showing && !(keep && showing.view.live)) showing = undefined;
    },
    pending: () => pending,
  };
}

/** Les évènements par genre, du plus urgent au moins urgent ; chaque groupe dans l'ordre d'arrivée. */
function groupsOf(events: readonly NoticeEvent[]): { kind: NoticeKind; events: NoticeEvent[] }[] {
  const map = new Map<NoticeKind, NoticeEvent[]>();
  for (const e of [...events].sort((a, b) => a.at - b.at)) map.set(e.kind, [...(map.get(e.kind) ?? []), e]);
  return [...map.entries()].map(([kind, list]) => ({ kind, events: list })).sort((a, b) => NOTICE_RULES[a.kind].priority - NOTICE_RULES[b.kind].priority);
}

// ---------------------------------------------------------------------------
// Relevés : ce qui a changé d'un instant à l'autre

/** Relevé du réseau des amis, fait par le processus principal (social-net.ts). */
export interface SocialSnapshot {
  /** Partage activé. */
  enabled: boolean;
  /** Amis : clé → nom. */
  friends: ReadonlyMap<string, string>;
  /** Amis reliés en ce moment : clé → présence (undefined tant qu'elle n'est pas reçue). */
  online: ReadonlyMap<string, Presence | undefined>;
  /** Demandes reçues : clé → nom. */
  incoming: ReadonlyMap<string, string>;
  /** Demandes envoyées : clés. */
  outgoing: ReadonlySet<string>;
  /** Évènements des amis déjà vus : identifiants. */
  events: ReadonlySet<string>;
}

export function socialSnapshot(state: SocialState, online: (key: string) => boolean, presenceOf: (key: string) => Presence | undefined): SocialSnapshot {
  const friends = new Map(state.friends.map((f) => [f.key, f.name]));
  return {
    enabled: state.enabled,
    friends,
    online: new Map(state.friends.filter((f) => online(f.key)).map((f) => [f.key, presenceOf(f.key)])),
    incoming: new Map(state.incoming.map((r) => [r.key, r.name])),
    outgoing: new Set(state.outgoing.map((r) => r.key)),
    events: new Set(state.friends.flatMap((f) => f.events.map((e) => e.id))),
  };
}

/**
 * Juste après le démarrage, les amis déjà en ligne se relient à la borne : c'est elle qui arrive,
 * pas eux. Leurs connexions ne sont pas annoncées (la pastille les compte).
 */
export const NOTICE_STARTUP_QUIET_MS = 10_000;

/** Un record ou un badge plus vieux que ça (renvoyé par un ami qui se reconnecte) n'est pas une nouvelle. */
export const FRIEND_EVENT_FRESH_MS = 15 * MIN;

/**
 * Ce qui a changé dans le réseau des amis entre deux relevés. Le premier relevé (prev
 * undefined) ne dit rien : ce qui était déjà là au démarrage n'est pas une nouvelle.
 */
export function socialNotices(prev: SocialSnapshot | undefined, next: SocialSnapshot, state: Pick<SocialState, 'friends'>, now: number): NoticeEvent[] {
  if (!prev || !next.enabled) return [];
  const out: NoticeEvent[] = [];
  const name = (key: string) => next.friends.get(key) ?? next.incoming.get(key) ?? '?';
  for (const [key, presence] of next.online) {
    // Un ami tout juste accepté est annoncé comme tel (ou pas du tout, si c'est nous qui avons accepté).
    if (!prev.friends.has(key)) continue;
    if (!prev.online.has(key)) out.push({ kind: 'friend-online', key, at: now, who: name(key), player: key });
    // Une partie lancée par un ami déjà en ligne (sa présence passe à « playing »).
    else if (presence?.status === 'playing' && prev.online.get(key)?.status !== 'playing' && prev.online.get(key) !== undefined)
      out.push({ kind: 'friend-playing', key: `${key}|${presence.since}`, at: now, who: name(key), player: key, ...(presence.table ? { subject: presence.table.title } : {}) });
  }
  for (const [key, who] of next.incoming) if (!prev.incoming.has(key)) out.push({ kind: 'friend-request', key, at: now, who, player: key });
  for (const key of next.friends.keys()) if (prev.outgoing.has(key) && !prev.friends.has(key)) out.push({ kind: 'friend-accepted', key, at: now, who: name(key), player: key });
  for (const f of state.friends) {
    if (!prev.friends.has(f.key)) continue; // un nouvel ami envoie ses derniers évènements : déjà annoncé comme ami
    for (const e of f.events) {
      if (prev.events.has(e.id) || now - Date.parse(e.at) > FRIEND_EVENT_FRESH_MS) continue;
      const ev = friendEventNotice(f.name, e, now);
      if (ev) out.push({ ...ev, player: f.key });

    }
  }
  return out;
}

function friendEventNotice(who: string, e: SocialEvent, now: number): NoticeEvent | undefined {
  if (e.kind === 'record' && e.table && e.score !== undefined) {
    const extra = e.rank === 1 ? laterNumber(e.score) : tLater('place {rank}', { rank: e.rank ?? '?' });
    return { kind: 'friend-record', key: e.id, at: now, who, subject: e.table.title, extra };
  }
  // Le nom du badge se dit à l'affichage, gardé par son identifiant (badges.ts, registerTextRef).
  if (e.kind === 'badge' && e.badge) return { kind: 'friend-badge', key: e.id, at: now, who, extra: { ref: 'badge', id: e.badge } };
  return undefined;
}

/** Relevé de la file des téléchargements : identifiant → état. */
export type DownloadSnapshot = ReadonlyMap<string, DownloadJob['state']>;

export function downloadSnapshot(jobs: readonly DownloadJob[]): DownloadSnapshot {
  return new Map(jobs.map((j) => [j.id, j.state]));
}

/**
 * Téléchargements finis ou bloqués depuis le relevé précédent. Ceux qu'un écran fait tourner
 * sous les yeux de l'utilisateur (attached : VPX, mise à jour, yt-dlp) ne sont pas annoncés :
 * leur écran le dit. Le premier relevé ne dit rien (ce qui était fini au démarrage).
 */
export function downloadNotices(prev: DownloadSnapshot | undefined, jobs: readonly DownloadJob[], now: number, reason: (j: DownloadJob) => StoredText | undefined = () => undefined): NoticeEvent[] {
  if (!prev) return [];
  const out: NoticeEvent[] = [];
  for (const j of jobs) {
    const before = prev.get(j.id);
    if (j.attached || before === j.state) continue;
    const from = j.source.label ? { from: j.source.label } : {};
    if (j.state === 'done' && before !== undefined) out.push({ kind: 'download-done', key: j.id, at: now, subject: j.title, ...from });
    else if (j.state === 'failed') {
      const extra = reason(j);
      out.push({ kind: 'download-failed', key: j.id, at: now, subject: j.title, ...from, ...(extra ? { extra } : {}) });
    }
  }
  return out;
}

/** Pastille des amis en ligne ; undefined quand aucun ami n'est en ligne (ou le partage coupé). */
/**
 * Pastille des amis en ligne. Pendant la recherche des amis (démarrage, liaison tombée :
 * friendpresence.ts), elle se montre même à zéro et le dit : un ami absent n'est pas encore sûr.
 */
export function friendsOnlineView(snap: SocialSnapshot, sync: FriendsListSync = 'settled'): { count: number; title: string; searching?: boolean } | undefined {
  const searching = (sync === 'searching' || sync === 'updating') && snap.friends.size > 0;
  if (!snap.enabled || (!snap.online.size && !searching)) return undefined;
  const names = [...snap.online.keys()].map((k) => snap.friends.get(k) ?? '?');
  const title = names.length ? tn(names.length, '{n} ami en ligne : {names}', '{n} amis en ligne : {names}', { names: nameList(names, 200) }) : t('Aucun ami en ligne pour l’instant');
  return searching ? { count: names.length, title: t('{seen} · recherche en cours', { seen: title }), searching: true } : { count: names.length, title };
}
