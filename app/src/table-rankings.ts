// Classements d'une table au tableau des scores (packages/core/src/rankings.ts) : les amis, le pays,
// le monde, sur la version exacte de ma table (empreintes du .vpx et du script, live-game.ts) et son
// nombre de billes. L'empreinte se calcule une fois, en arrière-plan ; l'écran se redessine à son
// arrivée. Un classement indisponible le dit, avec sa raison, jamais caché.
//
// Chaque joueur classé montre son avatar (celui d'un ami tel qu'on l'a reçu, sinon celui que porte
// son dernier score, demandé au réseau) et son statut : « En partie » ou « En ligne » quand sa borne
// est reliée à la mienne, « Hors ligne » pour un ami qui ne l'est pas, et pour un autre joueur sa
// dernière apparition sur le réseau (décidé le 10/11/2026 : sans liaison, on ne sait pas s'il joue).
//
// Sans electron à l'exécution : les tests du cœur le chargent avec un réseau d'essai.

import { avatarView, boardKey, invitedOf, levelOf, rankingBoard, relationOf, shownLevel, socialAgo, t, type AvatarView, type Presence, type RankingLine, type RankingPosition, type RankingScope, type RankingStore, type ScorePeriod, type PublicCard, type SocialState, type TableEntry } from '@cyberpinball/core';
import { breathe } from './event-loop-watch';

export interface TableRankingsOptions {
  net: {
    state(): SocialState;
    rankings(): RankingStore;
    country(): string | undefined;
    status(): { running: boolean };
    /** Borne du joueur reliée à la mienne en ce moment. */
    /** Le jour où cette borne a vu la carte publique d'un joueur pour la première fois (vraisemblance de son niveau). */
    cardFirstSeen?(key: string): string | undefined;
    /** Sa dernière carte publique reçue : ses XP d'aujourd'hui (son niveau), et ses personnes invitées (sa vraisemblance). */
    publicCard?(key: string): Pick<PublicCard, 'xp' | 'invited' | 'invitedTotal'> | undefined;
    online?(key: string): boolean;
    /** Présence d'un ami (en partie ou au menu). */
    presenceOf?(key: string): Presence | undefined;
    /** Avatar d'un ami, d'une demande en cours ou le mien, tel qu'on l'a (fichier). */
    avatarFile?(key: string): string | undefined;
    /** Avatar d'un joueur classé d'après l'empreinte de son score : le fichier, sinon demandé. */
    rankingAvatar?(key: string, hash: string): string | undefined;
  };
  /** Mes XP d'aujourd'hui (level-tracker.ts) : le niveau de ma ligne. */
  myXp?(): number | undefined;
  /** Version stricte d'une de mes tables (live-game.ts, versionOf). */
  versionOf(table: TableEntry): Promise<{ print?: string; script?: string }>;
  /** Billes par partie de ma table (ball-count.ts) ; undefined : inconnu. */
  ballsOf(table: TableEntry): Promise<number | undefined>;
  /** Une empreinte vient d'arriver : l'écran se redessine. */
  changed?(): void;
  /** Horloge (essais) : les périodes se comptent à partir d'elle. */
  now?(): Date;
}

/** Statut d'un joueur classé : ce que la borne en sait. */
export interface PlayerStatus {
  state: 'playing' | 'online' | 'offline' | 'seen';
  label: string;
}

export interface RankingViewLine extends RankingLine {
  /** Sa pastille : son image, sinon ses initiales sur sa teinte ; l'anneau de son palier si son niveau est connu. */
  face: AvatarView;
  /** Son niveau (levels.ts) ; `levelUnsure` : annoncé, mais invraisemblable pour son ancienneté (« ? »). */
  level?: number;
  levelUnsure?: true;
  /** Son statut ; absent : le mien, ou un joueur jamais vu sur le réseau. */
  status?: PlayerStatus;
}

export interface RankingView {
  lines: RankingViewLine[];
  /** Joueurs classés pendant la période (connus de cette borne). */
  players: number;
  /** Tous les joueurs de la période sont connus (moins que ce que la borne garde) : `players` est le compte exact. */
  complete?: boolean;
  /** Où se trouve le joueur de la borne ; absent : pas de score pendant la période. */
  me?: RankingPosition;
  /** Pourquoi ce classement ne se montre pas ; les lignes sont alors vides. */
  unavailable?: string;
  /** L'empreinte de la table se calcule encore : le classement viendra. */
  pending?: true;
  /** Ce qui se compare (la version, les billes), et l'état du réseau. */
  note?: string;
}

/** La version exacte d'une de mes tables (boardKey) et ses billes : en calcul, illisible, ou connue. */
export type TableVersion = { state: 'pending' } | { state: 'none' } | { state: 'ok'; board: string; balls?: number };
type Version = TableVersion;

export interface TableRankings {
  view(table: TableEntry, scope: Exclude<RankingScope, 'cabinet'>, period: ScorePeriod): RankingView;
  /** Sa version exacte : calculée une fois, en arrière-plan (l'écran se redessine à son arrivée). */
  version(table: TableEntry): TableVersion;
  /** Pastille, niveau et statut d'un joueur classé, pour un classement composé ailleurs (scores-menu.ts). */
  dress(line: RankingLine): RankingViewLine;
}

/**
 * Statut d'un autre joueur : « En partie » ou « En ligne » quand sa borne est reliée à la mienne,
 * « Hors ligne » pour un ami qui ne l'est pas, sinon sa dernière apparition sur le réseau. Partagé
 * par les classements des tables et celui des joueurs (rankings-menu.ts).
 */
export function playerStatus(net: Pick<TableRankingsOptions['net'], 'online' | 'presenceOf'>, state: SocialState, key: string, now: Date): PlayerStatus | undefined {
  const online = net.online?.(key) ?? false;
  const friend = relationOf(state, key) === 'friend';
  if (online) return friend && net.presenceOf?.(key)?.status === 'playing' ? { state: 'playing', label: t('En partie') } : { state: 'online', label: t('En ligne') };
  if (friend) return { state: 'offline', label: t('Hors ligne') };
  const seen = state.directory.find((d) => d.profile.key === key)?.seen;
  return seen ? { state: 'seen', label: t('Vu {ago}', { ago: socialAgo(seen, now) }) } : undefined;
}

/** Pendant qu'une collection se lit, l'écran est redessiné au plus à cette cadence ; toujours à la fin. */
const CHANGED_EVERY_MS = 500;

export function createTableRankings(opts: TableRankingsOptions): TableRankings {
  /** Version de chaque table, par fichier : calculée une fois par lancement (le .vpx peut changer, la borne redémarre). */
  const versions = new Map<string, Version>();
  /**
   * Une empreinte à la fois : le tableau global des Classements demande celles de toutes les tables,
   * et chacune lit son .vpx en entier (gardée ensuite, live-game.ts).
   */
  let queue: Promise<void> = Promise.resolve();
  /** Tables encore en file, et dernier redessin demandé : une collection entière n'en demande pas un par table. */
  let waiting = 0;
  let changedAt = 0;

  function versionOf(table: TableEntry): Version {
    const known = versions.get(table.file);
    if (known) return known;
    versions.set(table.file, { state: 'pending' });
    waiting++;
    queue = queue.then(async () => {
      // Les empreintes déjà connues reviennent aussitôt : sans pause, toute la collection passait d'un bloc.
      await breathe();
      try {
        const board = boardKey(await opts.versionOf(table));
        const balls = board ? await opts.ballsOf(table) : undefined;
        versions.set(table.file, board ? { state: 'ok', board, ...(balls ? { balls } : {}) } : { state: 'none' });
      } catch {
        versions.set(table.file, { state: 'none' });
      }
      waiting--;
      if (waiting && Date.now() - changedAt < CHANGED_EVERY_MS) return;
      changedAt = Date.now();
      opts.changed?.();
    });
    return versions.get(table.file)!;
  }

  /** Ses personnes invitées vérifiées sur sa carte (invitations.ts) : leurs XP sont hors plafond. */
  function invitedCount(key: string): number {
    const card = opts.net.publicCard?.(key);
    return card?.invited ? invitedOf(key, card.invited, card.invitedTotal).count : 0;
  }

  /** Pastille et statut de chaque joueur classé. */
  function dressed(line: RankingLine, state: SocialState, now: Date): RankingViewLine {
    const net = opts.net;
    const file = net.avatarFile?.(line.key) ?? (line.avatar ? net.rankingAvatar?.(line.key, line.avatar) : undefined);
    // Le niveau d'aujourd'hui, comme à l'écran « Joueurs » : mes XP, ou sa dernière carte publique ;
    // à défaut, les XP portés par le score (ceux du jour de la partie). Un score publié avant les
    // niveaux (17/11/2026), ou par une borne plus ancienne, n'en a pas : sans la carte, la ligne
    // n'aurait jamais de niveau (retour du 17/11/2026).
    const xp = (line.mine ? opts.myXp?.() : net.publicCard?.(line.key)?.xp) ?? line.xp;
    // Le mien tel quel ; celui d'un autre, s'il est vraisemblable depuis qu'on le connaît.
    const firstSeen = [line.since, net.cardFirstSeen?.(line.key)].filter((x): x is string => !!x).sort()[0];
    const level = xp === undefined ? undefined : line.mine ? levelOf(xp).level : shownLevel(xp, firstSeen, now, invitedCount(line.key));
    const face = { ...avatarView(line.key, line.name, file), ...(level ? { level } : {}) };
    const rank = { ...(level ? { level } : {}), ...(xp !== undefined && !level ? { levelUnsure: true as const } : {}) };
    if (line.mine) return { ...line, face, ...rank };
    const status = playerStatus(net, state, line.key, now);
    return { ...line, face, ...rank, ...(status ? { status } : {}) };
  }

  return {
    version: versionOf,
    dress: (line) => dressed(line, opts.net.state(), opts.now?.() ?? new Date()),
    view(table, scope, period) {
      const state = opts.net.state();
      if (!state.enabled) return { lines: [], players: 0, unavailable: t('Partage désactivé : Communauté > Partage et réseau') };
      const version = versionOf(table);
      if (version.state === 'pending') return { lines: [], players: 0, unavailable: t('Empreinte de la table en calcul…'), pending: true };
      if (version.state === 'none') return { lines: [], players: 0, unavailable: t('Version de la table illisible : pas de classement') };
      const country = opts.net.country();
      if (scope === 'country' && !country) return { lines: [], players: 0, unavailable: t('Pays non choisi : Mon profil > Modifier mon profil > Mon pays') };
      if (scope === 'friends' && !state.friends.length) return { lines: [], players: 0, unavailable: t('Aucun ami pour l’instant : Communauté > Trouver un joueur') };
      const now = opts.now?.() ?? new Date();
      const board = rankingBoard(
        opts.net.rankings(),
        { board: version.board, ...(version.balls ? { balls: version.balls } : {}), period, scope, ...(country ? { country } : {}), friends: new Set(state.friends.map((f) => f.key)), me: state.key.publicKey },
        now,
      );
      const same = version.balls ? t('Même version de la table que la tienne, {n} billes par partie', { n: version.balls }) : t('Même version de la table que la tienne');
      const shared = state.shareScores === false ? t('tes scores ne sont pas publiés') : undefined;
      const offline = opts.net.status().running ? undefined : t('hors ligne : d’après les scores déjà reçus');
      return { ...board, lines: board.lines.map((l) => dressed(l, state, now)), note: [same, shared, offline].filter(Boolean).join(' · ') };
    },
  };
}
