// Jouer à plusieurs sur la même borne : les places choisies avant la partie, puis les scores et l'XP
// donnés à chacun après elle, et repris si on corrige (« Qui a joué ? »). Les écrans sont dans
// local-players-menu.ts, les fichiers des profils dans packages/core/src/local-players.ts.

import {
  assignScores,
  grantToProfile,
  GUEST_SEAT,
  holdScores,
  loadPendingScores,
  loadPlayerProfiles,
  loadScoreJournal,
  localOutcome,
  profileDir,
  revokeFromProfile,
  savePendingScores,
  scoreJournalFile,
  seatScores,
  seatsToPublish,
  sessionPlayers,
  type GameFacts,
  type GameGrant,
  type LocalOutcome,
  type PendingScore,
  type PlayedScore,
  type ProfilePublication,
  type RankedGame,
  type Seat,
} from '@cyberpinball/core';

export interface LocalPlayersHost {
  dataDir: string;
  /** Le profil en cours. */
  current(): string;
  /** Le journal des scores du profil en cours a été réécrit : le relire. */
  reloadScores(): void;
  /** Le niveau du profil en cours (level-tracker.ts) ; les autres s'écrivent dans leurs fichiers. */
  level: { gameEnded(f: GameFacts): { grant?: GameGrant } | undefined; takeBackGame(grant: GameGrant): void };
  /** Faux : aucun XP n'est donné (mode invité, essai sans opérateur). */
  levelsOpen(): boolean;
  /** Publie un score au classement en ligne, sous la clé de ce profil (packages/core/src/local-publish.ts). */
  publish(profile: string, score: PendingScore['score']): ProfilePublication['outcome'];
  /** La borne peut publier ; avant, la reprise de ce qui attendait patiente. */
  ready?: Promise<unknown>;
  log?(line: string): void;
}

/** Une partie à plusieurs finie, tant que ses joueurs peuvent encore être corrigés. */
export interface LocalGame {
  table: string;
  played: PlayedScore[];
  players: number;
  facts: GameFacts;
  chosen?: Seat[];
  /** Les places à qui scores et XP sont donnés ; absentes : rien n'est encore donné. */
  seats?: Seat[];
  grants: Map<string, GameGrant>;
  /** La version classée de la table ; undefined : cette partie ne va à aucun classement (mode invité, version illisible ; partie-comptee.ts). */
  online: Promise<RankedGame | undefined>;
  /** Ses scores sont partis : une correction ne les publie plus ailleurs. */
  sent?: boolean;
}

/** Ce qu'une place montre au bilan. */
export interface SeatResult {
  seat: Seat;
  /** Son meilleur score de la partie ; absent : aucun relevé. */
  score?: number;
  xp?: number;
  /** Bat son meilleur score d'avant sur cette table. */
  personalBest: boolean;
  /** Rang de ce score parmi tous ceux de la borne sur cette table (1 : le meilleur). */
  place?: number;
}

/** Un choix fait sur l'écran vaut pour la partie qui part aussitôt, pas pour une lancée plus tard. */
const ARMED_MS = 60_000;

export function createLocalPlayers(host: LocalPlayersHost) {
  let armed: { table: string; seats: Seat[]; at: number } | undefined;
  /** La dernière partie attribuée : ses joueurs peuvent encore être corrigés. */
  let open: LocalGame | undefined;

  const journal = (id: string) => loadScoreJournal(scoreJournalFile(profileDir(host.dataDir, id))).journal;
  const profiles = (seats: readonly Seat[] | undefined) => [...new Set((seats ?? []).filter((s) => s !== GUEST_SEAT))];
  const inGame = (game: LocalGame, p: PlayedScore) => game.played.some((q) => q.at === p.at && q.score === p.score && (q.player ?? 1) === (p.player ?? 1));

  function takeBack(game: LocalGame): void {
    for (const [id, grant] of game.grants) {
      if (id === host.current()) host.level.takeBackGame(grant);
      else revokeFromProfile(host.dataDir, id, grant);
    }
    game.grants.clear();
  }

  // ---------- Classement en ligne ----------

  const gameId = (game: LocalGame) => `${game.table}|${game.facts.at.toISOString()}`;

  /** Publie tout ce qui attend ; ce qu'on ne peut pas signer maintenant reste pour la prochaine fois. */
  function flush(): void {
    const waiting = loadPendingScores(host.dataDir);
    if (!waiting.length) return;
    const left = waiting.filter((s) => {
      try {
        return host.publish(s.profile, s.score) === 'later';
      } catch (error) {
        host.log?.(`Classements (${s.game}) : ${s.score.score} pas publié, gardé en attente (${(error as Error).message}).`); // i18n-ignore : journal
        return true;
      }
    });
    savePendingScores(host.dataDir, left);
  }

  // Une chose à la fois : l'attente d'une correction s'écrit toujours avant l'envoi demandé après elle.
  let chain: Promise<void> = Promise.resolve();
  function queue(step: () => void | Promise<void>): void {
    chain = chain.then(step).catch((error: Error) => host.log?.(`Classements, partie à plusieurs : ${error.message}`)); // i18n-ignore : journal
  }
  // Borne éteinte pendant le bilan, profil revenu : ce qui attendait part maintenant.
  queue(async () => {
    await host.ready;
    flush();
  });

  return {
    arm(table: string, seats: readonly Seat[]): void {
      armed = { table, seats: [...seats], at: Date.now() };
    },

    /** La partie qui démarre : les places choisies pour elle, une fois. */
    take(table: string): Seat[] | undefined {
      const chosen = armed;
      armed = undefined;
      return chosen && chosen.table === table && Date.now() - chosen.at < ARMED_MS ? chosen.seats : undefined;
    },

    /**
     * La séance finie : ce qu'il faut faire. 'solo' : rien, la partie suit son chemin habituel ;
     * sinon `game`, à donner tout de suite (apply) ou après « Qui a joué ? ».
     */
    finish(table: string, played: readonly PlayedScore[], counted: number | undefined, facts: GameFacts, chosen: Seat[] | undefined, online: Promise<RankedGame | undefined>): { outcome: LocalOutcome; game?: LocalGame } {
      const players = sessionPlayers(played, counted);
      const outcome = localOutcome(chosen, players);
      if (outcome === 'solo' || players === undefined) return { outcome: 'solo' };
      return { outcome, game: { table, played: [...played], players, facts, ...(chosen ? { chosen } : {}), grants: new Map(), online } };
    },

    /**
     * Donne scores et XP à `seats`, après avoir repris ce qui avait été donné : corriger ne compte
     * jamais deux fois. L'Invité ne reçoit rien. Au classement en ligne, rien ne part encore : les
     * scores attendent settle().
     */
    apply(game: LocalGame, seats: readonly Seat[]): void {
      takeBack(game);
      const holders = [host.current(), ...profiles(game.seats)];
      assignScores(host.dataDir, game.table, game.played, seats, host.current(), holders);
      host.reloadScores();
      game.seats = [...seats];
      open = game;
      if (!game.sent) {
        const to = [...seats];
        queue(async () => {
          const online = await game.online;
          holdScores(host.dataDir, gameId(game), online ? seatsToPublish(game.played, to, online) : []);
        });
      }
      if (!host.levelsOpen()) return;
      for (const id of profiles(seats)) {
        const scores = seats.flatMap((s, i) => (s === id ? seatScores(game.played, i).map((p) => p.score) : []));
        // Les records du tableau d'honneur ne disent pas à qui ils sont : aucun n'est compté.
        const facts: GameFacts = { ...game.facts, scores, entered: [] };
        try {
          const grant = id === host.current() ? host.level.gameEnded(facts)?.grant : grantToProfile(host.dataDir, id, facts);
          if (grant) game.grants.set(id, grant);
        } catch (error) {
          host.log?.(`Jouer à plusieurs (${game.table}) : niveau du profil ${id} pas mis à jour (${(error as Error).message}).`); // i18n-ignore : journal
        }
      }
    },

    /**
     * Les joueurs de la dernière partie ne changeront plus (bilan quitté, revanche, autre partie) : ses
     * scores partent au classement en ligne, chacun sous son profil.
     */
    settle(): void {
      if (open) open.sent = true;
      open = undefined;
      queue(flush);
    },

    /** Tout ce qui était demandé est écrit ou parti. */
    idle: (): Promise<void> => chain,

    /** Le bilan, place par place. */
    results(game: LocalGame): SeatResult[] {
      const seats = game.seats ?? [];
      const others = loadPlayerProfiles(host.dataDir).flatMap((p) => (journal(p.id).tables[game.table] ?? []).filter((s) => !inGame(game, s)));
      const bests = seats.map((_, i) => Math.max(0, ...seatScores(game.played, i).map((p) => p.score)));
      return seats.map((seat, i) => {
        const score = bests[i] || undefined;
        const gains = seat === GUEST_SEAT ? undefined : game.grants.get(seat)?.gains;
        const xp = gains?.reduce((a, g) => a + g.xp, 0);
        const mine = seat === GUEST_SEAT ? [] : (journal(seat).tables[game.table] ?? []).filter((s) => !inGame(game, s));
        const place = score === undefined || seat === GUEST_SEAT ? undefined : 1 + others.filter((s) => s.score > score).length + bests.filter((b, j) => b > score && seats[j] !== GUEST_SEAT).length;
        return {
          seat,
          ...(score !== undefined ? { score } : {}),
          ...(xp ? { xp } : {}),
          personalBest: score !== undefined && mine.length > 0 && score > Math.max(...mine.map((s) => s.score)),
          ...(place !== undefined ? { place } : {}),
        };
      });
    },
  };
}

export type LocalPlayers = ReturnType<typeof createLocalPlayers>;
