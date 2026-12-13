// Jouer à plusieurs, pendant la partie (packages/core/src/localboard.ts) : sur le fronton, la bande
// pendant la bille et le grand tableau entre deux billes (renderer/local-board.html) ; sur le DMD,
// quelques secondes quand il montre l'écran de score. Sans fronton ni topper, un encart d'une ligne
// par joueur au bas du plateau : jamais le grand tableau sur le plateau. Fenêtres transparentes, sans
// focus, que les clics traversent (game-notice.ts).

import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  duelWins,
  EndCardKeys,
  windowsVk,
  type EndCardButtons,
  GameTracker,
  GUEST_SEAT,
  LiveBoardFlash,
  liveBoardPlacement,
  loadPlayerProfiles,
  loadScoreJournal,
  LocalBoard,
  type LocalBoardSetup,
  localBoardDmd,
  ownScores,
  profileDir,
  scoreJournalFile,
  t,
  type GameSample,
  type LiveBoardScreens,
  type LiveBoardView,
  type LocalBoardPlayer,
  type LocalBoardView,
  type Rect,
  type Seat,
  type TrackedGame,
} from '@cyberpinball/core';
import { keysDown } from '@cyberpinball/win-displays';
import type { BrowserWindow } from 'electron';
import type { DmdWatch } from './dmd-watch';
import { alive, dispose, overlay, raise, type Overlay } from './game-notice';
import { joystickButtonsHeld, watchJoystickButtons } from './joystick-input';
import { checkLayout } from './layout-check';
import { isShown } from './offscreen';
import { profileName } from './profile-picker';
import { profileCard } from './profiles-bridge';

const TICK_MS = 500;
/** Une page du DMD reste ce temps avant la suivante. */
const DMD_PAGE_MS = 2000;

export interface LocalBoardHost {
  dataDir: string;
  /** La table (TableEntry.id). */
  table: string;
  /** Le profil en cours. */
  current: string;
  /** Places choisies avant la partie (local-players.ts). */
  seats?: readonly Seat[];
  /** Billes par partie, quand la table le dit. */
  /** Billes par partie, lues sans retarder le lancement de VPX. */
  balls?: Promise<number | undefined>;
  screens(): LiveBoardScreens | undefined;
  /** Cyber Pinball inscrit lui-même les joueurs (auto-join.ts). */
  auto?(): boolean;
  /** Lecture du DMD (dmd-watch.ts), ouverte à la première partie à plusieurs ; absente : rien sur le DMD. */
  watchDmd?(): DmdWatch | undefined;
  dmdColor(): string | undefined;
  coveredBy?(win: BrowserWindow): string | undefined;
  captureDir?: string;
  log(line: string): void;
  /**
   * La revanche depuis la table : les boutons de l'interface (touches de Valider et de Retour, noms à dire,
   * et les touches du jeu qui servent aux initiales) et ce que fait chaque choix. Absent : le bilan seul.
   */
  rematch?: {
    confirm: { codes: string[]; name: string };
    back: { codes: string[]; name: string };
    /** Flippers et Start : tant qu'ils servent, les initiales ne sont pas validées. */
    game: string[];
    /** La revanche peut se lancer d'ici (inscription automatique suivie au relevé, Start condamné). */
    available(): boolean;
    /** Les initiales sont validées : Start ne passe plus à la table. */
    settled(): void;
    /** Valider : mêmes joueurs, `order` = le joueur du choix de départ à chaque place. */
    again(order: readonly number[]): void;
    /** Retour : la table se ferme. */
    leave(): void;
  };
}

export interface LocalBoardSession {
  /** L'ordre des joueurs de la partie commencée à `startedAt` (revanches) ; undefined : celui du choix. */
  orderOf(startedAt: number): readonly number[] | undefined;
  /** Un relevé de la table, et la partie que le suivi tient en cours. */
  sample(sample: GameSample, current: TrackedGame | undefined): void;
  /** Une partie est allée à son terme. */
  end(game: TrackedGame): void;
  /** La table se ferme. */
  close(): void;
}

function players(host: LocalBoardHost): { player(index: number): LocalBoardPlayer; duel?: [number, number] } {
  const profiles = loadPlayerProfiles(host.dataDir).filter((p) => p.type !== 'invite');
  const journal = (id: string) => loadScoreJournal(scoreJournalFile(profileDir(host.dataDir, id))).journal.tables[host.table] ?? [];
  const seatOf = (i: number): Seat | undefined => (host.seats ? host.seats[i] : i === 0 ? host.current : undefined);
  const profileOf = (i: number) => profiles.find((p) => p.id === seatOf(i));
  const known = new Map<number, LocalBoardPlayer>();
  const player = (i: number): LocalBoardPlayer => {
    let found = known.get(i);
    if (found) return found;
    const profile = profileOf(i);
    if (profile) {
      const card = profileCard(host.dataDir, profile);
      found = { name: profileName(card), ...(card.avatar ? { avatar: card.avatar } : {}), bests: ownScores(journal(profile.id)).map((p) => p.score) };
    } else found = { name: seatOf(i) === GUEST_SEAT ? t('Invité') : t('Joueur {n}', { n: i + 1 }), bests: [] };
    known.set(i, found);
    return found;
  };
  // Le face-à-face ne se compte qu'entre deux profils.
  const [a, b] = [profileOf(0), profileOf(1)];
  return { player, ...(a && b ? { duel: duelWins(journal(a.id), journal(b.id)) } : {}) };
}

/** La vue en une ligne par joueur, pour l'encart du plateau (game-notice.html). */
function asRows(view: LocalBoardView): LiveBoardView {
  const row = (name: string, avatar: LocalBoardPlayer['avatar'], score: string, short: string, me: boolean, lead: boolean) => ({ name, ...(avatar ? { avatar } : {}), score, detail: short, short, ball: 0, done: false, me, lead });
  if (view.mode === 'band') {
    const { me } = view;
    return { mode: 'board', title: me.ball, rows: [row(me.who.name, me.who.avatar, me.score, '', true, me.leads), ...view.others.map((o) => row(o.who.name, o.who.avatar, o.score, '', false, o.lead))] };
  }
  return { mode: 'board', title: view.hero.kicker, rows: view.rows.map((r) => row(r.who.name, r.who.avatar, r.score ?? '', '', r.who.name === view.hero.who.name, Boolean(r.lead))) };
}

/**
 * Essais (partie simulée, qui n'exécute aucun script) : le relevé rejoué d'un fichier, deux fois par
 * seconde comme un vrai. Étapes `{ ms, inGame, ball, scores, player?, players? }`, depuis le lancement.
 */
export function replayLocalGame(session: LocalBoardSession, file: string): () => void {
  const steps = JSON.parse(fs.readFileSync(file, 'utf8')) as (Omit<GameSample, 'at'> & { ms: number })[];
  const tracker = new GameTracker();
  const start = Date.now();
  const timer = setInterval(() => {
    const at = Date.now();
    const step = steps.findLast((s) => s.ms <= at - start);
    if (!step) return;
    const { ms: _ms, ...sample } = step;
    const ended = tracker.feed({ ...sample, at });
    session.sample({ ...sample, at }, tracker.currentGame());
    if (ended?.finished) session.end(ended);
  }, 500);
  return () => clearInterval(timer);
}

export function localBoardSession(host: LocalBoardHost): LocalBoardSession {
  const who = players(host);
  const chosen = host.seats?.length;
  const choice = host.rematch;
  const setup: LocalBoardSetup = {
    ...(chosen ? { chosen } : {}),
    player: who.player,
    ...(who.duel ? { duel: who.duel } : {}),
    ...(host.auto ? { auto: () => host.auto!() } : {}),
    ...(choice ? { buttons: { confirm: choice.confirm.name, back: choice.back.name }, rematchable: () => choice.available() } : {}),
  };
  const board = new LocalBoard(setup);
  void host.balls?.then((balls) => { if (balls) setup.balls = balls; }, () => {});
  let fronton: Overlay | undefined;
  let insert: Overlay | undefined;
  let points: Overlay | undefined;
  let timer: NodeJS.Timeout | undefined;
  let dmd: DmdWatch | undefined;
  let dmdAsked = false;
  let flash: LiveBoardFlash | undefined;
  let since: number | undefined;
  let told = '';
  let closed = false;
  const captured = new Set<string>();
  let keys: EndCardKeys | undefined;
  let keyTimer: NodeJS.Timeout | undefined;
  let stopJoystick: (() => void) | undefined;

  /** Après le tableau de fin : attend que les initiales soient validées, puis Valider (revanche) ou Retour (sortir). */
  function listen(): void {
    stopListening();
    if (!choice || !board.hasOffer()) return;
    const k = new EndCardKeys(Date.now());
    keys = k;
    const read = (): EndCardButtons => {
      const codes = (list: string[]) => list.filter((c) => !c.startsWith('SDLJoy_')).map(windowsVk).filter((v): v is number => v !== undefined);
      let down: number[] = [];
      try {
        down = keysDown([...new Set([...codes(choice.confirm.codes), ...codes(choice.back.codes), ...codes(choice.game)])]);
      } catch {
        down = []; // API de Windows indisponible
      }
      const pad = new Set(joystickButtonsHeld());
      const held = (list: string[]) => list.some((c) => (c.startsWith('SDLJoy_') ? pad.has(c) : down.includes(windowsVk(c) ?? -1)));
      // Valider et Retour d'abord : un bouton qui sert aux deux (Start) vaut Valider.
      return { left: held(choice.confirm.codes), right: held(choice.back.codes), start: held(choice.game) };
    };
    const poll = () => {
      if (keys !== k || closed) return;
      const event = k.feed(Date.now(), read());
      if (event === 'show') {
        if (board.arm()) {
          host.log('Jouer à plusieurs : initiales validées, revanche et sortie offertes.'); // i18n-ignore : journal
          choice.settled();
          tick();
        } else stopListening();
      } else if (event === 'left' || event === 'right') {
        stopListening();
        if (!board.offered(Date.now())) return;
        if (event === 'left') {
          const order = board.rematch();
          if (!order) return;
          host.log(`Jouer à plusieurs : revanche, ordre ${order.join(',')}.`); // i18n-ignore : journal
          choice.again(order);
          tick();
        } else {
          host.log('Jouer à plusieurs : sortie de la table.'); // i18n-ignore : journal
          choice.leave();
        }
      }
    };
    stopJoystick = watchJoystickButtons(() => poll());
    keyTimer = setInterval(poll, 50);
    keyTimer.unref?.();
  }

  function stopListening(): void {
    if (keyTimer) clearInterval(keyTimer);
    keyTimer = undefined;
    stopJoystick?.();
    stopJoystick = undefined;
    keys?.close();
    keys = undefined;
  }

  function layer(o: Overlay | undefined, bounds: Rect | undefined, page: string): Overlay | undefined {
    const key = JSON.stringify(bounds);
    if (alive(o) && o.key !== key) dispose(o);
    if (!bounds) return undefined;
    if (alive(o) && o.key === key) return o;
    return overlay(bounds, key, () => tick(), page);
  }

  function send(o: Overlay, state: object, name: string): void {
    if (!o.loaded) return;
    const key = JSON.stringify(state);
    if (key !== o.last) {
      o.last = key;
      o.win.webContents.send('notice:state', state);
    }
    if (!isShown(o.win)) raise(o);
    else if (host.coveredBy?.(o.win)) raise(o);
    capture(o, name);
  }

  /** Essais : une capture de chaque état, et le garde-fou de mise en page. */
  function capture(o: Overlay, name: string): void {
    if (!host.captureDir || captured.has(name)) return;
    captured.add(name);
    setTimeout(() => void snapshot(o, name), 300);
  }

  async function snapshot(o: Overlay, name: string): Promise<void> {
    if (!alive(o)) return;
    fs.mkdirSync(host.captureDir!, { recursive: true });
    fs.writeFileSync(path.join(host.captureDir!, `a-plusieurs-${name}.png`), (await o.win.webContents.capturePage()).toPNG()); // i18n-ignore : nom de fichier des essais
    const problems = await checkLayout(o.win.webContents);
    host.log(`Jouer à plusieurs (${name}) : ${problems.length ? problems.join(' ; ') : 'mise en page conforme'}.`); // i18n-ignore : journal
  }

  function hide(): void {
    for (const o of [fronton, insert, points]) dispose(o);
    fronton = insert = points = undefined;
    since = undefined;
  }

  function tick(): void {
    if (closed) return;
    const now = Date.now();
    const view = board.view(now);
    if (!view) return hide();
    if (!dmdAsked) {
      dmdAsked = true;
      dmd = host.watchDmd?.();
    }
    const found = host.screens();
    const screens = found && { ...found, dmdReadable: dmd?.readable() ?? false };
    const count = view.mode === 'band' ? view.n : view.rows.length;
    const placement = screens ? liveBoardPlacement(screens, count, 'auto', Boolean(dmd)) : {};
    const role = placement.band?.role;
    const zone = role === 'backglass' || role === 'topper' ? (screens?.zones?.[role] ?? screens?.free.find((f) => f.role === role)?.zone) : undefined;
    const state = view.mode === 'band' ? (view.overtake ? 'tete' : 'bande') : view.state;
    const line = `${state}, ${view.mode === 'band' ? view.me.who.name : view.hero.who.name}, ${zone ? role : placement.band ? 'plateau' : 'aucun écran'}`; // i18n-ignore : journal
    if (line !== told) {
      told = line;
      host.log(`Jouer à plusieurs : ${line}.`); // i18n-ignore : journal
    }

    fronton = layer(fronton, zone, 'local-board.html');
    if (alive(fronton)) send(fronton, { view }, view.mode === 'panel' && view.rematch?.choices ? `${state}-revanche` : state);
    const low = !zone ? placement.band : undefined;
    insert = layer(insert, low?.bounds, 'game-notice.html');
    if (alive(insert) && low) send(insert, { view: { ...asRows(view), layout: 'insert' }, rotation: low.rotation }, `plateau-${state}`);

    const pages = localBoardDmd(view);
    flash ??= new LiveBoardFlash(now);
    const on = placement.dmd && flash.visibleKey(pages.key, now, dmd?.verdict().scoreScreen ?? false) ? placement.dmd : undefined;
    if (on) since ??= now;
    else since = undefined;
    points = layer(points, on, 'game-notice.html');
    if (alive(points)) {
      const page = Math.floor((now - since!) / DMD_PAGE_MS) % pages.pages.length;
      send(points, { view: { mode: 'board', layout: 'dmd', dots: Array.from(pages.pages[page]!), color: host.dmdColor() }, rotation: 0 }, `dmd-${state}${page ? `-${page + 1}` : ''}`);
    }
  }

  return {
    orderOf: (startedAt) => board.orderOf(startedAt),
    sample(sample, current) {
      if (closed) return;
      if (sample.inGame && keys) stopListening();
      board.feed(sample, current, Date.now());
      dmd?.game({ inGame: sample.inGame, ...(sample.player ? { score: sample.scores[sample.player - 1] ?? 0 } : {}) });
      if (!timer) {
        timer = setInterval(tick, TICK_MS);
        timer.unref?.();
      }
      tick();
    },
    end(game) {
      if (closed) return;
      board.end(game, Date.now());
      listen();
      tick();
    },
    close() {
      closed = true;
      stopListening();
      if (timer) clearInterval(timer);
      hide();
      dmd?.stop();
    },
  };
}
