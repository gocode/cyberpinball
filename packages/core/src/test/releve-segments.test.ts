// Relevé du score d'une table à ROM sur les afficheurs à segments de PinMAME (rapport du 15/12/2026), dernier recours :
// le choix de ce secours (table-scores.ts segments()), l'inspector posé sans toucher à memmaps
// (solo-inspector-setup.ts) et le suivi de la page /api/segs (segment-score-watch.ts). Les tables que la mémoire de leur
// ROM ou leur script relève ne passent jamais par là.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { mock, test } from 'node:test';
import { REPO_ROOT } from './i18n-scan';
import { fakeTableScoresOptions } from './doublures';
import { cacheRealMaps, realMemory } from './memoires-rom';
import { SEG_LAYOUT, setLanguage, soloInspectPlan, type TableEntry, type TrackedGame } from '../index';

setLanguage('fr');

interface Watch {
  games(): TrackedGame[];
  readable(): boolean;
  stop(): TrackedGame[];
}
const { createTableScores } = require(path.join(REPO_ROOT, 'app', 'dist', 'table-scores.js')) as {
  createTableScores(opts: object): {
    segments(table: TableEntry): boolean;
    solo(table: TableEntry): unknown;
    noteUnread(table: TableEntry): void;
    clearUnread(table: TableEntry): void;
    board(table: TableEntry, period: 'all'): { unreadable?: boolean };
    snapshot(table: TableEntry): unknown;
    finish(table: TableEntry, snapshot: unknown, game: { tracked?: TrackedGame[] }): Promise<object[]>;
  };
};
const { prepareSegmentInspector, restoreSoloInspector } = require(path.join(REPO_ROOT, 'app', 'dist', 'solo-inspector-setup.js')) as {
  prepareSegmentInspector(o: { dataDir: string; ini: string; port: number; log?(line: string): void }): { restore(): void } | undefined;
  restoreSoloInspector(dataDir: string, log?: (line: string) => void): void;
};
const { watchSegmentScores } = require(path.join(REPO_ROOT, 'app', 'dist', 'segment-score-watch.js')) as {
  watchSegmentScores(opts: { port: number; log?(line: string): void; onGame?(g: TrackedGame, finished: boolean): void; onPlay?(): void; now?(): number; fetch?: typeof fetch }): Watch;
};
const { scoresSummary } = require(path.join(REPO_ROOT, 'app', 'dist', 'scoreboard-menu.js')) as {
  scoresSummary(all: object, today: object): string;
};

function cabinet(maps: Record<string, string>, extra?: (cache: string) => void) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'releve-segments-'));
  const folder = path.join(dir, 'tables', 'Essai');
  fs.mkdirSync(folder, { recursive: true });
  const file = path.join(folder, 'Essai.vpx');
  fs.writeFileSync(file, '');
  const cache = path.join(dir, 'data', 'cache', 'cartes-memoire');
  if (Object.keys(maps).length) cacheRealMaps(cache, maps);
  extra?.(cache);
  const table: TableEntry = { id: 'Essai/Essai.vpx', emulator: 'vpx', file, folder, title: 'Essai', infoFile: path.join(folder, 'Essai.info'), info: {} };
  const scores = (roms: string[], more: object = {}) => createTableScores(fakeTableScoresOptions({ dataDir: path.join(dir, 'data'), romsOf: () => roms, ...more }));
  return { dir, table, scores };
}

test('secours : une ROM sans carte publiée (index lu, ROM absente) se lit sur les afficheurs', () => {
  const { dir, table, scores } = cabinet({ mb_106b: 'mb_106' });
  try {
    assert.equal(scores(['coneyis']).solo(table), undefined);
    assert.equal(scores(['coneyis']).segments(table), true);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('secours : une carte dont l’inspector ne lit pas l’état de jeu se lit sur les afficheurs', () => {
  const { dir, table, scores } = cabinet({}, (cache) => {
    fs.mkdirSync(cache, { recursive: true });
    fs.writeFileSync(path.join(cache, 'index.json'), JSON.stringify({ paragon: 'maps/bally/paragon.map.json' }));
    fs.writeFileSync(path.join(cache, 'maps_bally_paragon.map.json'), JSON.stringify({ _metadata: { platform: 'bally' }, adjustments: {} }));
    fs.writeFileSync(path.join(cache, 'platform_bally.json'), JSON.stringify({ endian: 'big', memory_layout: [] }));
  });
  try {
    const s = scores(['paragon']);
    assert.equal(s.solo(table), undefined, 'aucun relevé par la mémoire');
    assert.equal(s.segments(table), true);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('secours : jamais pour une table que la mémoire de sa ROM relève déjà', () => {
  assert.ok(soloInspectPlan(realMemory('mb_106')).ok, 'la carte de Monster Bash se relève en direct');
  const { dir, table, scores } = cabinet({ mb_106b: 'mb_106' });
  try {
    const s = scores(['mb_106b']);
    assert.ok(s.solo(table), 'relevé par la mémoire');
    assert.equal(s.segments(table), false, 'pas de secours : rien ne change pour cette table');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('secours : pas tant que la carte peut encore arriver, ni sans ROM, ni pour une table UnSpike ou d’un autre émulateur', () => {
  // Index des cartes jamais téléchargé, ou carte listée mais pas encore téléchargée : la mémoire peut encore relever la table.
  const bare = cabinet({});
  const listed = cabinet({}, (cache) => {
    fs.mkdirSync(cache, { recursive: true });
    fs.writeFileSync(path.join(cache, 'index.json'), JSON.stringify({ afm_113b: 'maps/williams/afm.json' }));
  });
  try {
    assert.equal(bare.scores(['afm_113b']).segments(bare.table), false, 'index pas téléchargé');
    assert.equal(listed.scores(['afm_113b']).segments(listed.table), false, 'carte pas téléchargée');
    assert.equal(listed.scores([]).segments(listed.table), false, 'sans ROM : le script de la table (script-score-watch.ts)');
    assert.equal(listed.scores(['coneyis'], { spikeRecords: () => ({}) }).segments(listed.table), false, 'UnSpike');
    assert.equal(listed.scores(['coneyis']).segments({ ...listed.table, emulator: 'fp' } as unknown as TableEntry), false);
    assert.equal(listed.scores(['coneyis']).segments(listed.table), true, 'ROM absente de l’index : pas de carte à attendre');
  } finally {
    fs.rmSync(bare.dir, { recursive: true, force: true });
    fs.rmSync(listed.dir, { recursive: true, force: true });
  }
});

test('fiche : « ne peut pas encore être relevé » tant qu’aucune partie n’a gardé de score, jamais après', async () => {
  const { dir, table, scores } = cabinet({});
  try {
    const s = scores(['coneyis']);
    assert.equal(s.board(table, 'all').unreadable, undefined);
    s.noteUnread(table);
    const board = s.board(table, 'all');
    assert.equal(board.unreadable, true);
    assert.match(scoresSummary({ ...board, lines: [], games: 0 }, { lines: [], games: 0 }), /ne peut pas encore être relevé/);
    // Une partie relevée plus tard : le message tombe de lui-même.
    const t0 = Date.now() - 600_000;
    await s.finish(table, s.snapshot(table), { tracked: [{ startedAt: t0, endedAt: t0 + 60_000, scores: [48_200], ball: 3, finished: true }] });
    assert.equal(s.board(table, 'all').unreadable, undefined);
    s.noteUnread(table);
    s.clearUnread(table);
    assert.equal(s.board(table, 'all').unreadable, undefined);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('inspector des afficheurs : seul le VPinballX.ini change le temps de la partie, memmaps jamais touché', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'inspector-segments-'));
  try {
    const ini = path.join(dir, 'VPinballX.ini');
    const before = '[Player]\r\nSyncMode = 1\r\n\r\n[Plugin.Inspector]\r\nEnable = 0\r\nport = 2000\r\n\r\n[Editor]\r\nX = 1\r\n';
    fs.writeFileSync(ini, before);
    const memmaps = path.join(dir, 'table', 'pinmame', 'memmaps');
    fs.mkdirSync(memmaps, { recursive: true });
    const mine = '{"mon_jeu":"mes-cartes/ma-carte.json"}';
    fs.writeFileSync(path.join(memmaps, 'index.json'), mine);
    const lines: string[] = [];
    const setup = prepareSegmentInspector({ dataDir: dir, ini, port: 2114, log: (l) => lines.push(l) })!;
    assert.match(fs.readFileSync(ini, 'utf8'), /Enable = 1/);
    assert.equal(fs.readFileSync(path.join(memmaps, 'index.json'), 'utf8'), mine, 'le dossier memmaps du joueur est intact pendant la partie');
    assert.deepEqual(fs.readdirSync(memmaps), ['index.json']);
    setup.restore();
    assert.equal(fs.readFileSync(ini, 'utf8'), before);
    assert.equal(fs.readFileSync(path.join(memmaps, 'index.json'), 'utf8'), mine, 'ni son index.json à la remise');
    assert.equal(fs.existsSync(path.join(dir, 'inspector-solo.json')), false, 'la note est retirée');
    // Arrêt brutal : la note suffit à tout remettre au démarrage suivant, sans effacer l'index du joueur.
    prepareSegmentInspector({ dataDir: dir, ini, port: 2115 });
    assert.match(fs.readFileSync(ini, 'utf8'), /2115/);
    restoreSoloInspector(dir);
    assert.equal(fs.readFileSync(ini, 'utf8'), before);
    assert.equal(fs.readFileSync(path.join(memmaps, 'index.json'), 'utf8'), mine);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

/** La page /api/segs : un afficheur de score à six chiffres, plus un petit afficheur (crédits). */
const SEVEN = [0x3f, 0x06, 0x5b, 0x4f, 0x66, 0x6d, 0x7d, 0x07, 0x7f, 0x6f];
function page(score: number | null): object {
  const text = score === null ? '' : String(score);
  const masks = Array.from({ length: 6 }, (_, i) => {
    const c = text[i - (6 - text.length)];
    return c === undefined ? 0 : SEVEN[Number(c)]!;
  });
  return {
    segs: [
      { id: '9', hardware: 65536, frameId: 1, types: new Array<number>(6).fill(SEG_LAYOUT.SEG7), masks },
      { id: '10', hardware: 65536, frameId: 1, types: [SEG_LAYOUT.SEG7, SEG_LAYOUT.SEG7], masks: [SEVEN[0]!, SEVEN[1]!] },
    ],
  };
}

test('suivi de /api/segs : les parties de la session, la quittée en cours gardée, rien d’écrit ailleurs', async () => {
  mock.timers.enable({ apis: ['setInterval'] });
  try {
    let clock = 0;
    let current: object = page(null);
    let status = 200;
    const asked: string[] = [];
    const lines: string[] = [];
    const ended: [number[], boolean][] = [];
    let plays = 0;
    const fakeFetch = (async (url: string) => {
      asked.push(String(url));
      return new Response(JSON.stringify(current), { status });
    }) as unknown as typeof fetch;
    const watch = watchSegmentScores({ port: 2114, now: () => clock, fetch: fakeFetch, log: (l) => lines.push(l), onGame: (g, finished) => ended.push([g.scores, finished]), onPlay: () => plays++ });
    // Une lecture toutes les 500 ms : deux lectures identiques pour retenir un nombre.
    const step = async (ms: number) => {
      for (let t = 0; t < ms; t += 500) {
        clock += 500;
        mock.timers.tick(500);
        await new Promise((resolve) => setImmediate(resolve));
        await new Promise((resolve) => setImmediate(resolve));
      }
    };
    await step(8000);
    assert.equal(watch.readable(), true, 'afficheur de score trouvé');
    assert.ok(asked.every((u) => u === 'http://127.0.0.1:2114/api/segs'), 'une seule page lue, en lecture');
    current = page(0);
    await step(2000);
    current = page(48_200);
    await step(3000);
    assert.equal(plays, 1);
    current = page(61_500);
    await step(3000);
    const games = watch.stop();
    assert.deepEqual(games.map((g) => [g.scores[0], g.finished]), [[61_500, false]]);
    assert.deepEqual(ended.map(([s, f]) => [s[0], f]), [[61_500, false]]);
    assert.ok(lines.some((l) => l.includes('afficheurs')), lines.join('\n'));
  } finally {
    mock.timers.reset();
  }
});

test('suivi de /api/segs : un VPX qui ne connaît pas la page ne relève rien et le dit une fois', async () => {
  mock.timers.enable({ apis: ['setInterval'] });
  try {
    const lines: string[] = [];
    const fakeFetch = (async () => new Response('', { status: 404 })) as unknown as typeof fetch;
    const watch = watchSegmentScores({ port: 2114, now: () => 0, fetch: fakeFetch, log: (l) => lines.push(l) });
    for (let i = 0; i < 6; i++) {
      mock.timers.tick(500);
      await new Promise((resolve) => setImmediate(resolve));
    }
    assert.equal(watch.readable(), false);
    assert.deepEqual(watch.stop(), []);
    assert.equal(lines.filter((l) => l.includes('/api/segs')).length, 1, lines.join('\n'));
  } finally {
    mock.timers.reset();
  }
});
