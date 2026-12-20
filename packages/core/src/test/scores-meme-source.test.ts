// Une table de Future Pinball qui donne un score se comporte comme une table de VPX : la fiche ouvre son tableau des
// scores, le tableau ne dit pas « aucun tableau d'honneur lisible », et la mention « pas encore lus » n'existe plus
// (partie jouée sur la borne le 19/12/2026 : le score était pris, mais la fiche restait grisée, le tableau muet et les
// classements refusés « VPX d'essai »). Cause : chaque écran décidait seul si une table de Future Pinball a des scores.
// Invariant : tous passent par scores-source.ts ; seuls les jeux de Zen (Pinball FX, FX3, Midnight) restent sans scores.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { describeTableFile, givesScores, playedWithVpx, readsEveryGame, scoreSource, type PlayedScore, type TableEntry } from '../index';
import { fakeLibraryHost, fakeTableScoresOptions } from './doublures';
import { REPO_ROOT } from './i18n-scan';
import { runElectron } from './electron-run';
import { removeTempDir } from './temp-dir';

interface Row {
  label: string;
  detail?: string;
  tone?: string;
}
interface Library {
  openSheet(table: TableEntry): void;
  handleKey(input: { code: string; type: 'keyDown'; isAutoRepeat: boolean }, fromPhone?: boolean): boolean;
  view(): { heading: string; cursor: number; actions: Row[]; scoreboard?: { note?: string; lines?: unknown[] } } | undefined;
}
interface Board {
  everyGame: boolean;
  unreadable?: boolean;
  lines: unknown[];
}
interface ScoresService {
  keep(table: TableEntry, scores: PlayedScore[]): PlayedScore[];
  noteUnread(table: TableEntry): void;
  clearUnread(table: TableEntry): void;
  board(table: TableEntry, period: 'all' | 'today' | 'week' | 'year'): Board;
}
const app = (name: string) => require(path.join(REPO_ROOT, 'app', 'dist', name));
const { createTableScores } = app('table-scores.js') as { createTableScores(opts: unknown): ScoresService };
const { scoreboardView, scoresSummary } = app('scoreboard-menu.js') as {
  scoreboardView(boards: (period: 'all' | 'today' | 'week' | 'year') => Board, period: 'all'): { note?: string; lines: unknown[] };
  scoresSummary(all: Board, today: Board): string;
};

const GAME = (emulator: string) => ({ vpx: 'vpx', futurepinball: 'fpt', pinballfx: 'pinballfx' })[emulator]!;
const key = (library: Library, code: string) => library.handleKey({ type: 'keyDown', code, isAutoRepeat: false });

/** Une table de ce jeu, sa fiche ouverte, et le service des scores qui la sert (une partie gardée si `played`). */
function sheet(emulator: 'vpx' | 'futurepinball' | 'pinballfx', played: boolean): { library: Library; table: TableEntry; scores: ScoresService; close(): void } {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-scores-source-'));
  const file = path.join(root, 'Demo.' + GAME(emulator));
  fs.writeFileSync(file, emulator === 'pinballfx' ? '{"PinballFX":{"Table":108}}' : '{}');
  const table = describeTableFile(root, file);
  const scores = createTableScores(fakeTableScoresOptions({ dataDir: path.join(root, 'data'), romsOf: () => [] }));
  if (played) scores.keep(table, [{ at: new Date().toISOString(), score: 10_830_000, initials: 'ABC', how: 'rom' }]);
  const keys = { previous: ['ArrowLeft'], next: ['ArrowRight'], confirm: ['Enter'], exit: ['Escape'] };
  // Chargée ici : library.js a besoin d'Electron, le reste du fichier tourne sous Node.
  const { createLibrary } = app('library.js') as { createLibrary(host: unknown): Library };
  const library = createLibrary(fakeLibraryHost({ root, dataDir: root, tables: () => [table], keys: () => keys, scores: (entry: TableEntry, period: 'all') => scores.board(entry, period) }));
  library.openSheet(table);
  return { library, table, scores, close: () => removeTempDir(root) };
}

const row = (library: Library, label: string) => library.view()!.actions.find((r) => r.label === label);

export function parcours(): void {
  for (const emulator of ['vpx', 'futurepinball'] as const) {
    // Sans partie encore : la ligne est là, ouverte, sans raison de ne pas relever les scores.
    const empty = sheet(emulator, false);
    try {
      const line = row(empty.library, 'Tableau des scores');
      assert.ok(line, `${emulator} : la fiche a sa ligne « Tableau des scores »`);
      assert.notEqual(line.tone, 'quiet', `${emulator} : la ligne n’est pas grisée`);
      assert.doesNotMatch(line.detail ?? '', /pas encore lus|ne donne pas/, `${emulator} : aucune raison de ne pas lire les scores`);
    } finally {
      empty.close();
    }
    // Une partie gardée : le record sur la fiche, le tableau qui s'ouvre, sans mention de limite.
    const done = sheet(emulator, true);
    try {
      assert.match(row(done.library, 'Tableau des scores')?.detail ?? '', /Record/, `${emulator} : la fiche dit le record`);
      for (let at = 0; at < done.library.view()!.actions.length && done.library.view()!.actions[done.library.view()!.cursor]?.label !== 'Tableau des scores'; at++) key(done.library, 'ArrowRight');
      key(done.library, 'Enter');
      const view = done.library.view()!;
      assert.equal(view.heading, 'Tableau des scores', `${emulator} : Valider ouvre le tableau des scores`);
      assert.ok(view.scoreboard?.lines?.length, `${emulator} : le tableau montre la partie`);
      // Une table VPX sans ROM ni script n'a vraiment rien à relever (limite légitime) ; Future Pinball relit chaque partie.
      if (emulator === 'futurepinball') assert.doesNotMatch(view.scoreboard?.note ?? '', /ne peuvent pas être relevés|ne peut pas encore/, `${emulator} : le tableau ne dit pas que ses scores sont illisibles`);
    } finally {
      done.close();
    }
  }
  // Témoin : un jeu de Zen ne donne pas ses scores, la ligne reste grisée avec sa raison.
  const zen = sheet('pinballfx', false);
  try {
    const line = row(zen.library, 'Tableau des scores');
    assert.equal(line?.tone, 'quiet');
    assert.match(line?.detail ?? '', /ne donne pas ses scores/);
  } finally {
    zen.close();
  }
  console.log('fiche : tableau des scores ouvert pour VPX et Future Pinball, grisé pour Pinball FX');
}

test('une seule règle dit quel jeu donne ses scores', () => {
  assert.deepEqual(['vpx', 'futurepinball', 'pinballfx', 'pinballfx3', 'pinballfxmidnight', undefined].map((e) => scoreSource(e)), ['vpx', 'futurepinball', 'none', 'none', 'none', 'vpx']);
  assert.deepEqual(['vpx', 'futurepinball', 'pinballfx'].map((e) => givesScores(e)), [true, true, false]);
  // Le VPX d'essai ne touche que les parties jouées avec VPX.
  assert.deepEqual(['vpx', 'futurepinball', 'pinballfx'].map((e) => playedWithVpx(e)), [true, false, false]);
  assert.deepEqual(['vpx', 'futurepinball', 'pinballfx'].map((e) => readsEveryGame(e)), [false, true, false]);
});

test('tableau d’une table de Future Pinball : chaque partie se relit, la mention « non lus » tombe avec le premier score', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-scores-source-board-'));
  try {
    const file = path.join(root, 'Demo.fpt');
    fs.writeFileSync(file, '{}');
    const table = describeTableFile(root, file);
    const scores = createTableScores(fakeTableScoresOptions({ dataDir: path.join(root, 'data'), romsOf: () => [] }));
    // La mémoire du jeu manquait : la fiche le dit, comme pour VPX.
    scores.noteUnread(table);
    const unread = scores.board(table, 'all');
    assert.equal(unread.unreadable, true);
    assert.match(scoresSummary(unread, unread), /ne peut pas encore être relevé/);
    // Un score lu : plus de mention, ni sur la fiche, ni sous le tableau.
    scores.clearUnread(table);
    scores.keep(table, [{ at: new Date().toISOString(), score: 200_000, how: 'rom' }]);
    const board = scores.board(table, 'all');
    assert.equal(board.unreadable, undefined);
    assert.equal(board.everyGame, true);
    assert.doesNotMatch(scoresSummary(board, board), /ne peut pas encore/);
    assert.equal(scoreboardView(() => board, 'all').note, undefined, 'aucune limite sous le tableau');
    // Même un « pas lu » noté après coup ne l'emporte pas sur une partie gardée.
    scores.noteUnread(table);
    assert.equal(scores.board(table, 'all').unreadable, undefined);
  } finally {
    removeTempDir(root);
  }
});

function electronPath(): string | undefined {
  try {
    return require(require.resolve('electron', { paths: [REPO_ROOT] })) as string;
  } catch {
    return undefined;
  }
}

if (process.versions.electron) {
  parcours();
} else {
  const electron = electronPath();
  test('fiche : le tableau des scores d’une table de Future Pinball s’ouvre comme celui de VPX', { skip: process.platform !== 'win32' || !electron, timeout: 60_000 }, () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-scores-source-electron-'));
    try {
      const program = path.join(dir, 'bench.cjs');
      fs.writeFileSync(
        program,
        [
          'const { app } = require("electron");',
          'app.setPath("userData", ' + JSON.stringify(path.join(dir, 'chromium')) + ');',
          'try { require(' + JSON.stringify(__filename) + '); app.exit(0); }',
          'catch (error) { console.error(error); app.exit(1); }',
        ].join('\n'),
      );
      const env: NodeJS.ProcessEnv = { ...process.env, CYBERPINBALL_HORS_ECRAN: '1', CYBERPINBALL_RESEAU: 'off', CYBERPINBALL_HOME: dir, CYBERPINBALL_ROOT: dir };
      delete env.ELECTRON_RUN_AS_NODE;
      delete env.CYBERPINBALL_A_L_ECRAN;
      const result = runElectron(electron!, [program, '--user-data-dir=' + path.join(dir, 'chromium')], { dir, env, cwd: REPO_ROOT, timeout: 45_000 });
      const output = result.stdout + result.stderr;
      assert.equal(result.status, 0, output);
      assert.match(output, /fiche : tableau des scores ouvert pour VPX et Future Pinball/);
    } finally {
      removeTempDir(dir);
    }
  });
}
