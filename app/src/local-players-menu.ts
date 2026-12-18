// Les écrans de « Jouer à plusieurs » : le choix des
// joueurs depuis la fiche, « Qui a joué ? » après la partie, puis le bilan. L'attribution elle-même
// est dans local-players.ts.

import {
  childTableAllowed,
  GUEST_SEAT,
  initialSeats,
  loadChildSettings,
  loadLocalGroup,
  loadPlayerProfiles,
  LOCAL_SEATS_MAX,
  LOCAL_SEATS_MIN,
  locale,
  proposedSeats,
  rotateSeats,
  saveLocalGroup,
  seatChoices,
  t,
  type AvatarView,
  type GameFacts,
  type NavigationKeys,
  type PlayedScore,
  type PlayerProfile,
  type RankedGame,
  type Seat,
  type TableEntry,
} from '@cyberpinball/core';
import type { Input } from 'electron';
import type { Action, Built, Row, Section } from './library';
import type { LocalGame, LocalPlayers } from './local-players';
import { profileCard } from './profiles-bridge';
import { profileName } from './profile-picker';

export interface LocalPlayersMenuHost {
  players: LocalPlayers;
  dataDir: string;
  library: { openCustom(build: () => Built, at?: number, table?: string): void; leave(): void };
  /** Le profil en cours. */
  current(): string;
  /** Les profils sont allumés et le mode invité ne l'est pas. */
  available(): boolean;
  /** Les collections de la borne, pour les tables permises à un profil Enfant. */
  groups(): Parameters<typeof childTableAllowed>[2];
  keys(): NavigationKeys;
  /** La table donne le score de chaque joueur. */
  perPlayer(table: TableEntry): boolean;
  /** Lance la table, menu fermé (Revanche). */
  play(table: TableEntry): void;
  openScores(table: TableEntry, back: () => void): void;
}

/** La place qu'on retire du choix d'avant la partie. */
const EMPTY = '';

export function createLocalPlayersMenu(host: LocalPlayersMenuHost) {
  // Choix d'avant la partie.
  let pick: { table: TableEntry; seats: Seat[]; back(): void; launch(): void; open?: number } | undefined;
  // « Qui a joué ? » et le bilan.
  let after: { table: TableEntry; game: LocalGame; seats: Seat[]; open?: number; was?: Seat } | undefined;

  const profiles = (): PlayerProfile[] => loadPlayerProfiles(host.dataDir).filter((p) => p.type !== 'invite');

  /** Ceux qui peuvent jouer cette table, et les profils Enfant à qui elle n'est pas permise. */
  function sorted(table: TableEntry): { open: string[]; shut: string[] } {
    const groups = host.groups();
    const open: string[] = [];
    const shut: string[] = [];
    for (const p of profiles()) (p.id === host.current() || p.type !== 'enfant' || childTableAllowed(loadChildSettings(host.dataDir, p.id), table.id, groups) ? open : shut).push(p.id);
    return { open, shut };
  }
  const candidates = (table: TableEntry): string[] => sorted(table).open;

  /** Les profils qu'on ne peut pas choisir, chacun avec sa raison : jamais un profil absent sans un mot. */
  function shutSection(table: TableEntry): Section[] {
    const rows = sorted(table).shut.map((id): Row => {
      const { name } = who(id);
      return { text: name, detail: t('Table pas permise à {name}', { name }), ...person(id), tone: 'quiet' };
    });
    return rows.length ? [{ kind: 'local-shut', options: true, rows }] : [];
  }

  function who(seat: Seat): { name: string; avatar?: AvatarView } {
    const profile = seat === GUEST_SEAT ? undefined : profiles().find((p) => p.id === seat);
    if (!profile) return { name: t('Invité') };
    const card = profileCard(host.dataDir, profile);
    return { name: profileName(card), avatar: card.avatar };
  }

  const names = (seats: readonly Seat[]): string => new Intl.ListFormat(locale(), { type: 'conjunction' }).format(seats.map((s) => who(s).name));
  const person = (seat: Seat): Partial<Row> => {
    const { avatar } = who(seat);
    return avatar ? { avatar } : { icon: 'guest' };
  };
  const number = (score: number): string => score.toLocaleString(locale());

  /** Flippers : changer la place ouverte ; Valider ou Retour la referme. */
  function selectorKeys(input: Input, choices: Seat[], value: Seat, set: (seat: Seat) => void, close: () => void): boolean {
    const k = host.keys();
    const step = k.previous.includes(input.code) || input.code === 'ArrowLeft' ? -1 : k.next.includes(input.code) || input.code === 'ArrowRight' ? 1 : 0;
    const done = k.confirm.includes(input.code) || k.exit.includes(input.code);
    if (!step && !done) return false;
    if (input.type !== 'keyDown' || (done && input.isAutoRepeat)) return true;
    if (step) set(choices[(Math.max(0, choices.indexOf(value)) + step + choices.length) % choices.length]!);
    else close();
    return true;
  }

  // ---------- Avant la partie ----------

  /** La ligne de la fiche, sous « Jouer » ; absente avec un seul profil ou en mode invité. */
  function action(table: TableEntry, back: () => void, launch: () => void): Action | undefined {
    if (!host.available() || profiles().length < LOCAL_SEATS_MIN) return undefined;
    const label = t('Jouer à plusieurs');
    if (!host.perPlayer(table)) return { label, detail: t('Pas sur cette table : elle ne donne pas le score de chaque joueur'), tone: 'quiet', icon: 'friends', door: 'sheet.friends', run: () => undefined };
    const known = profiles().map((p) => p.id);
    const last = loadLocalGroup(host.dataDir).filter((s) => s !== host.current() && (s === GUEST_SEAT || known.includes(s)));
    return {
      label,
      detail: last.length ? t('Sur cette borne, chacun avec son profil · la dernière fois avec {names}', { names: names(last) }) : t('Sur cette borne, chacun avec son profil'),
      icon: 'friends',
      door: 'sheet.friends',
      opens: false, // choix des joueurs d'une partie, pour une table précise : un geste avant la partie, rien à y chercher
      run: () => openChoice(table, back, launch),
    };
  }

  function openChoice(table: TableEntry, back: () => void, launch: () => void): void {
    const seats = initialSeats(host.current(), candidates(table), loadLocalGroup(host.dataDir));
    pick = { table, seats, back, launch };
    // Le curseur sur « Lancer la partie » : deux appuis depuis la fiche quand le groupe n'a pas changé.
    // Devant « Lancer » : une entrée par place, sauf celle du joueur en cours, et l'ajout.
    host.library.openCustom(choiceScreen, seats.length - 1 + (seats.length < LOCAL_SEATS_MAX ? 1 : 0), table.file);
  }

  const redrawChoice = (at?: number): void => host.library.openCustom(choiceScreen, at, pick!.table.file);

  function choiceScreen(): Built {
    const state = pick!;
    const { seats, open } = state;
    const locked = (i: number) => seats[i] === host.current();
    const rows: Row[] = [];
    const actions: Action[] = [];
    seats.forEach((seat, i) => {
      const name = seat === EMPTY ? t('Personne') : who(seat).name;
      const row: Row = { text: t('Joueur {n}', { n: i + 1 }), ...(seat === EMPTY ? { icon: 'close' } : person(seat)), aside: open === i ? `‹ ${name} ›` : name, current: open === i };
      // Le joueur en cours joue forcément : sa place se change avec « Changer l'ordre ».
      if (!locked(i)) {
        row.pick = true;
        row.action = actions.length;
        actions.push({ key: `seat${i}`, label: row.text, run: () => { state.open = i; redrawChoice(); } });
      }
      rows.push(row);
    });
    if (seats.length < LOCAL_SEATS_MAX && open === undefined) {
      const at = seats.length;
      rows.push({ text: t('Joueur {n}', { n: at + 1 }), detail: t('Ajouter un profil ou un invité'), icon: 'plus', pick: true, action: actions.length });
      actions.push({
        key: 'add',
        label: t('Ajouter un joueur'),
        run: () => {
          seats.push(seatChoices(seats, at, candidates(state.table))[0]!);
          state.open = at;
          redrawChoice(actions.findIndex((a) => a.key === 'add'));
        },
      });
    }
    const enough = seats.length >= LOCAL_SEATS_MIN;
    const title = seats.length === 4 ? t('Lancer la partie à quatre') : seats.length === 3 ? t('Lancer la partie à trois') : t('Lancer la partie à deux');
    actions.push({
      key: 'launch',
      label: title,
      detail: enough ? t('{name} commence', { name: who(seats[0]!).name }) : t('Ajoute d’abord un joueur'),
      ...(enough ? {} : { tone: 'quiet' as const }),
      icon: 'play',
      run: () => {
        if (seats.length < LOCAL_SEATS_MIN) return;
        saveLocalGroup(host.dataDir, seats);
        host.players.arm(state.table.id, seats);
        pick = undefined;
        state.launch();
      },
    });
    if (enough) {
      actions.push({
        key: 'order',
        label: t('Changer l’ordre'),
        detail: t('{name} commence', { name: who(rotateSeats(seats)[0]!).name }),
        icon: 'refresh',
        run: () => {
          state.seats = rotateSeats(seats);
          redrawChoice(actions.findIndex((a) => a.key === 'order'));
        },
      });
    }
    const back = () => { pick = undefined; state.back(); };
    actions.push({ label: t('Retour'), run: back });
    return {
      heading: t('Jouer à plusieurs'),
      subheading: state.table.title,
      lead: t('Chaque score ira au profil de son joueur. Les joueurs jouent chacun leur tour, bille par bille.'),
      variant: 'local-players',
      sections: [{ kind: 'local-seats', options: true, rows }, ...shutSection(state.table)],
      actions,
      back,
      ...(open === undefined
        ? {}
        : {
            keys: (input: Input) => {
              const choices = seatChoices(seats, open, candidates(state.table));
              // Une place en plus du joueur en cours peut se retirer.
              if (seats.length > 1) choices.push(EMPTY);
              return selectorKeys(input, choices, seats[open]!, (seat) => (seats[open] = seat), () => {
                state.open = undefined;
                if (seats[open] === EMPTY) seats.splice(open, 1);
                redrawChoice();
              });
            },
          }),
    };
  }

  // ---------- Après la partie ----------

  /**
   * La séance finie : le bilan, ou « Qui a joué ? ». Faux : partie à un, rien à montrer (le retour
   * de partie habituel suit).
   */
  function gameOver(table: TableEntry, played: readonly PlayedScore[], counted: number | undefined, facts: GameFacts, chosen: Seat[] | undefined, online: Promise<RankedGame | undefined>): boolean {
    if (!host.available()) return false;
    const { outcome, game } = host.players.finish(table.id, played, counted, facts, chosen, online);
    if (!game) return false;
    const current = host.current();
    after = { table, game, seats: proposedSeats(game.players, chosen, current, candidates(table), loadLocalGroup(host.dataDir)) };
    if (outcome === 'assign') {
      host.players.apply(game, after.seats);
      openResults();
    } else openWho();
    return true;
  }

  function openWho(): void {
    const state = after!;
    // La place la moins sûre ouverte d'entrée : la première qui n'est pas celle du joueur en cours.
    const first = state.seats.findIndex((s) => s !== host.current());
    state.open = first < 0 ? undefined : first;
    state.was = state.open === undefined ? undefined : state.seats[state.open];
    host.library.openCustom(whoScreen, Math.max(0, first), state.table.file);
  }

  const redrawWho = (at?: number): void => host.library.openCustom(whoScreen, at, after!.table.file);

  function confirm(seats: readonly Seat[]): void {
    const state = after!;
    state.seats = [...seats];
    state.open = undefined;
    saveLocalGroup(host.dataDir, seats);
    host.players.apply(state.game, seats);
    openResults();
  }

  function whoScreen(): Built {
    const state = after!;
    const { seats, game, open } = state;
    const best = (i: number) => Math.max(0, ...game.played.filter((p) => (p.player ?? 1) === i + 1).map((p) => p.score));
    const rows: Row[] = seats.map((seat, i) => {
      const { name } = who(seat);
      return {
        text: t('Joueur {n}', { n: i + 1 }),
        detail: best(i) ? number(best(i)) : t('Pas de score relevé'),
        ...person(seat),
        aside: open === i ? `‹ ${name} ›` : name,
        current: open === i,
        pick: true,
        action: i,
      };
    });
    const actions: Action[] = seats.map((_, i) => ({
      key: `seat${i}`,
      label: t('Joueur {n}', { n: i + 1 }),
      run: () => {
        state.open = i;
        state.was = seats[i];
        redrawWho();
      },
    }));
    // Les scores se gardent toujours : on ne demande que les noms (14/12/2026). Un score à ne donner à
    // personne : sa place sur Invité.
    actions.push({ key: 'results', label: t('Voir le bilan'), icon: 'check', run: () => confirm(seats) });
    // Retour : les noms affichés valent, comme le bouton ; en correction, rien ne change.
    const back = () => (game.seats ? openResults() : confirm(seats));
    return {
      heading: t('Qui a joué ?'),
      subheading: t('{table} · fin de partie', { table: state.table.title }),
      lead: seats.length === 2 ? t('Cette partie s’est jouée à deux. À qui va chaque score ?') : seats.length === 3 ? t('Cette partie s’est jouée à trois. À qui va chaque score ?') : t('Cette partie s’est jouée à quatre. À qui va chaque score ?'),
      variant: 'local-players',
      sections: [{ kind: 'local-seats', options: true, rows }, ...shutSection(state.table)],
      actions,
      back,
      ...(open === undefined
        ? {}
        : {
            keys: (input: Input) =>
              selectorKeys(input, [...candidates(state.table), GUEST_SEAT], seats[open]!, (seat) => (seats[open] = seat), () => {
                // Un profil déjà assis ailleurs : les deux places s'échangent.
                const other = seats.findIndex((s, i) => i !== open && s === seats[open] && s !== GUEST_SEAT);
                if (other >= 0) seats[other] = state.was!;
                state.open = undefined;
                redrawWho(seats.length);
              }),
          }),
    };
  }

  function openResults(): void {
    host.library.openCustom(resultsScreen, 0, after!.table.file);
  }

  function resultsScreen(): Built {
    const state = after!;
    const results = host.players.results(state.game);
    const top = Math.max(0, ...results.map((r) => r.score ?? 0));
    const winners = results.filter((r) => r.score === top && top > 0);
    const ordered = results.map((r, i) => ({ r, i })).sort((a, b) => (b.r.score ?? -1) - (a.r.score ?? -1));
    const rows: Row[] = ordered.map(({ r }, rank) => {
      const badges: string[] = [];
      if (r.personalBest) badges.push(t('Record perso'));
      if (r.place === 1) badges.push(t('Meilleur score de la borne'));
      else if (r.place === 2) badges.push(t('2e meilleur score'));
      else if (r.place === 3) badges.push(t('3e meilleur score'));
      if (r.xp) badges.push(t('+ {xp} XP', { xp: number(r.xp) }));
      return {
        label: String(rank + 1),
        text: who(r.seat).name,
        // Au bilan, l'invité a aussi sa pastille : les cartes gardent la même taille.
        avatar: who(r.seat).avatar ?? { initials: t('Invité').slice(0, 1), hue: 210 },
        badges,
        aside: r.score === undefined ? '—' : number(r.score),
        current: r.score === top && top > 0,
      };
    });
    // La revanche : le perdant commence.
    const loser = ordered[ordered.length - 1]!.i;
    const again = [...state.seats.slice(loser), ...state.seats.slice(0, loser)];
    // Bilan quitté : les joueurs ne se corrigent plus, les scores partent au classement en ligne.
    const leave = () => {
      after = undefined;
      host.players.settle();
      host.library.leave();
    };
    const actions: Action[] = [
      {
        key: 'again',
        label: t('Revanche'),
        detail: t('{name} commence', { name: who(again[0]!).name }),
        icon: 'play',
        run: () => {
          const table = state.table;
          after = undefined;
          host.players.settle();
          saveLocalGroup(host.dataDir, again);
          host.players.arm(table.id, again);
          host.play(table);
        },
      },
      { key: 'fix', label: t('Corriger les joueurs'), detail: t('Si un score est allé au mauvais profil'), icon: 'account', opens: false /* correction après une partie : un geste */, run: openWho },
      { key: 'scores', label: t('Tableau des scores'), icon: 'trophy', opens: false /* tableau d'une table précise, hors du Menu système */, run: () => host.openScores(state.table, openResults) },
      { key: 'wheel', label: t('Retour à la roue'), icon: 'close', run: leave },
    ];
    return {
      heading: winners.length === 1 ? t('{name} gagne', { name: who(winners[0]!.seat).name }) : winners.length ? t('Égalité !') : t('Partie finie'),
      subheading: t('{table} · fin de partie', { table: state.table.title }),
      variant: 'local-players',
      sections: [{ kind: 'local-results', rows }],
      actions,
      back: leave,
    };
  }

  return { action, gameOver };
}

export type LocalPlayersMenu = ReturnType<typeof createLocalPlayersMenu>;
