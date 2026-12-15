// Les scores de la table centrée sur la roue (14/12/2026, app/src/wheel-scores.ts ; rendu :
// app/renderer/scores-roue.js). Ce que le test fixe : le réglage choisit la présentation (ou rien), rien
// n'est dit pendant un défilement, au chargement ni sous un écran qui couvre la roue ; une table jamais
// jouée et le monde hors ligne ont leur repli ; le classement est par jeu (identifiant VPS, billes).

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';
import { emptyRankings, type RankedScore, type RankingStore } from '../rankings';
import { REPO_ROOT } from './i18n-scan';

const BOARD = `${'a'.repeat(64)}:`;
const ME = 'moi'.padEnd(44, '=');
const AT = '2026-12-01T10:00:00.000Z';

// Les types sont décrits ici (comme les autres tests de app/dist) : le projet core n'importe jamais app/src.
interface Tile { state: string; name?: string; score?: string; rank?: string; note?: string }
interface WheelView {
  mode: string;
  key: string;
  scope: string;
  played: boolean;
  online: boolean;
  tiles: [Tile, Tile, Tile];
  chips: { rank: string; of: string }[];
  target?: { name?: string; gap?: string; note?: string };
  foot?: string;
  goals?: { kind: string; state: string; now?: string; name?: string; score?: string; gap?: string; next?: string; note?: string }[];
}
interface Wheel {
  SETTLE_MS: number;
  createWheelScores(host: Record<string, unknown>): { view(input: unknown): unknown };
}
const wheel = require(path.join(REPO_ROOT, 'app', 'dist', 'wheel-scores.js')) as Wheel;

let n = 0;
function score(key: string, value: number, over: Partial<RankedScore> = {}): RankedScore {
  n++;
  return { key: key.padEnd(44, '='), name: key, country: 'FR', board: BOARD, balls: 3, table: { title: 'Essai', year: 1990, vpsId: 'jeu1' }, score: value, at: AT, how: 'rom', sig: `s${n}`, ...over };
}

const table = { id: 't1', file: 'essai.vpx', title: 'Essai', info: { Info: { VPSId: 'jeu1', Title: 'Essai', Year: 1990 } } } as never;
const other = { id: 't2', file: 'autre.vpx', title: 'Autre', info: { Info: { VPSId: 'jeu2', Title: 'Autre', Year: 1991 } } } as never;

interface Setup {
  mode?: 'window' | 'full' | 'band' | 'off';
  scores?: RankedScore[];
  online?: boolean;
  best?: number;
  cabinet?: { score: number; name: string; me?: true }[];
  objective?: unknown;
  friends?: { key: string }[];
}

function make(setup: Setup = {}) {
  let clock = 1_000_000;
  let changed = 0;
  const store: RankingStore = { ...emptyRankings(), scores: setup.scores ?? [] };
  const service = wheel.createWheelScores({
    mode: () => setup.mode ?? 'window',
    net: { state: () => ({ friends: setup.friends ?? [], blocked: [], key: { publicKey: ME }, name: 'moi', enabled: true }) as never, rankings: () => store, country: () => 'FR' },
    online: () => setup.online ?? true,
    rankings: { version: () => ({ state: 'ok', board: BOARD, balls: 3 }) as never, dress: () => ({ face: { initials: 'AL', hue: 120 } }) as never },
    daily: { goalOf: () => ({ state: 'ok', objective: setup.objective }) as never, face: () => ({ initials: 'SA', hue: 30 }) as never },
    myBest: () => setup.best,
    cabinet: () => setup.cabinet ?? [],
    changed: () => changed++,
    now: () => clock,
  });
  return {
    service,
    view: (input: Partial<{ table: unknown; phase: string; covered: boolean }> = {}) => service.view({ table: table as never, phase: 'menu', covered: false, ...input } as never),
    settle: () => (clock += wheel.SETTLE_MS + 50),
    advance: (ms: number) => (clock += ms),
    changed: () => changed,
  };
}

const full = (v: unknown) => v as WheelView;

test('mode Masqués, ou pas de table : aucune vue', () => {
  const off = make({ mode: 'off' });
  off.settle();
  assert.equal(off.view(), undefined);
  assert.equal(make().view({ table: undefined }), undefined);
});

test('jamais pendant le chargement, ni sous un écran qui couvre la roue, ni hors de la roue', () => {
  const m = make({ scores: [score('alex', 500)] });
  m.view();
  m.settle();
  assert.ok(full(m.view()).tiles, 'la roue arrêtée montre les scores');
  assert.equal(m.view({ phase: 'loading' }), undefined);
  assert.equal(m.view({ phase: 'playing' }), undefined);
  assert.equal(m.view({ covered: true }), undefined);
});

test('la roue qui défile : rien tant que la table n’est pas restée un instant, puis une vue, et le rendu est prévenu', () => {
  const m = make({ scores: [score('alex', 500)] });
  assert.deepEqual(m.view(), { key: 'essai.vpx', pending: true });
  m.advance(wheel.SETTLE_MS - 50);
  assert.deepEqual(m.view({ table: other }), { key: 'autre.vpx', pending: true }, 'une autre table repart de zéro');
  m.advance(wheel.SETTLE_MS - 50);
  assert.deepEqual(m.view({ table: other }), { key: 'autre.vpx', pending: true });
  m.advance(100);
  assert.ok(!('pending' in (m.view({ table: other }) as object)));
});

test('la roue arrêtée prévient le rendu pour qu’il redemande la vue', async () => {
  const m = make();
  m.view();
  assert.equal(m.changed(), 0);
  await new Promise((resolve) => setTimeout(resolve, wheel.SETTLE_MS + 120));
  assert.equal(m.changed(), 1);
});

test('une table jamais jouée : « Pas encore joué », le score d’entrée du classement et aucune place', () => {
  const crowd = Array.from({ length: 100 }, (_, i) => score(`j${i}`, 1000 + i));
  const m = make({ scores: crowd });
  m.view();
  m.settle();
  const v = full(m.view());
  assert.equal(v.played, false);
  assert.equal(v.tiles[0].state, 'empty');
  assert.match(v.tiles[0].note ?? '', /Pas encore joué/);
  assert.match(v.foot ?? '', /Une partie et tu entres au classement/);
  assert.match(v.foot ?? '', /score d’entrée/, 'le centième du monde : ce qu’il faut battre pour entrer');
  assert.equal(v.chips[0]!.rank, '—');
});

test('hors ligne : le monde reste là, grisé, et les places du monde sont des tirets', () => {
  const m = make({ online: false, best: 4200, scores: [score('alex', 500), score('moi', 4200, { key: ME })] });
  m.view();
  m.settle();
  const v = full(m.view());
  assert.equal(v.online, false);
  assert.equal(v.tiles[2].state, 'offline');
  assert.match(v.tiles[2].note ?? '', /Hors ligne/);
  assert.equal(v.tiles[0].state, 'ok', 'ton record se lit sans réseau');
  assert.equal(v.tiles[0].rank, '—');
  assert.ok(v.chips.every((c) => c.rank === '—' && c.of === '—'));
  assert.match(v.foot ?? '', /hors ligne/);
  assert.equal(v.target, undefined);
});

test('classement par jeu : l’identifiant VPS réunit les versions, ma place et le record du monde viennent de là', () => {
  const m = make({
    best: 300,
    cabinet: [{ score: 800, name: 'Sam' }],
    scores: [score('alex', 900), score('sam', 800, { board: `${'b'.repeat(64)}:` }), score('moi', 300, { key: ME }), score('autre', 99999, { table: { title: 'Autre', vpsId: 'jeu2' } })],
  });
  m.view();
  m.settle();
  const v = full(m.view());
  assert.equal(v.played, true);
  assert.equal(v.mode, 'window');
  assert.equal(v.scope, '3 billes');
  assert.match(v.tiles[2].score ?? '', /^900$/, 'le record du monde est celui du jeu, pas celui d’une autre table');
  assert.equal(v.tiles[2].name, 'alex');
  assert.equal(v.tiles[0].score, '300');
  assert.match(v.tiles[0].rank ?? '', /3e mondial/);
  assert.equal(v.tiles[1].name, 'Sam');
  assert.match(v.tiles[1].rank ?? '', /2e/, 'le record de la borne est classé au monde quand il y est publié');
  assert.equal(v.chips[0]!.rank, '3e');
  assert.equal(v.chips[0]!.of, '3');
  assert.equal(v.chips.length, 2, 'monde et pays ; les amis seulement quand tu en as');
});

test('« À battre » : le joueur au-dessus de toi et l’écart ; premier : personne à battre', () => {
  const above = make({ best: 300, scores: [score('alex', 900), score('moi', 300, { key: ME })], objective: { target: { key: 'k', name: 'Alex', score: 900, country: 'FR' }, gap: 600, players: 2 } });
  above.view();
  above.settle();
  const v = full(above.view());
  assert.equal(v.target?.name, 'Alex');
  assert.match(v.target?.gap ?? '', /^\+600$/);
  const first = make({ best: 900, scores: [score('moi', 900, { key: ME })], objective: { leader: true, players: 1 } });
  first.view();
  first.settle();
  assert.match(full(first.view()).target?.note ?? '', /premier/);
});

test('complet : qui passer pour gagner une place dans le monde, le pays et sur la borne', () => {
  const m = make({
    mode: 'full',
    best: 300,
    cabinet: [{ score: 800, name: 'Sam' }, { score: 500, name: 'Lea' }, { score: 300, name: 'moi', me: true }],
    scores: [score('alex', 900, { country: 'US' }), score('bob', 700), score('cleo', 400, { country: 'US' }), score('moi', 300, { key: ME })],
  });
  m.view();
  m.settle();
  const goals = full(m.view()).goals!;
  assert.deepEqual(goals.map((g) => g.kind), ['world', 'country', 'cab']);
  // Le joueur juste au-dessus, pas le premier : l'écart et la place gagnée.
  assert.deepEqual([goals[0]!.now, goals[0]!.name, goals[0]!.gap, goals[0]!.next], ['Tu es 4e', 'cleo', '+100', '3e']);
  assert.deepEqual([goals[1]!.now, goals[1]!.name, goals[1]!.gap, goals[1]!.next], ['Tu es 2e', 'bob', '+400', '1er']);
  assert.deepEqual([goals[2]!.now, goals[2]!.name, goals[2]!.gap, goals[2]!.next], ['Tu es 3e', 'Lea', '+200', '2e']);
});

test('complet : premier, jamais joué et hors ligne se disent sur la ligne du niveau', () => {
  const settled = (setup: Setup) => {
    const m = make({ mode: 'full', ...setup });
    m.view();
    m.settle();
    return full(m.view()).goals!;
  };
  const first = settled({ best: 900, cabinet: [{ score: 900, name: 'moi', me: true }], scores: [score('moi', 900, { key: ME }), score('bob', 700)] });
  assert.ok(first.every((g) => g.state === 'first' && /premier/.test(g.note ?? '')));
  const never = settled({ cabinet: [{ score: 800, name: 'Sam' }], scores: [score('alex', 900), score('bob', 700)] });
  assert.deepEqual([never[0]!.name, never[0]!.score, never[0]!.gap, never[0]!.now], ['bob', '700', undefined, undefined], 'sans score : le dernier du classement, sans écart');
  assert.equal(never[2]!.name, 'Sam');
  const off = settled({ online: false, best: 300, cabinet: [{ score: 800, name: 'Sam' }], scores: [score('alex', 900)] });
  assert.deepEqual(off.map((g) => g.state), ['offline', 'offline', 'ok'], 'la borne se lit sans réseau');
  const empty = settled({});
  assert.deepEqual(empty.map((g) => g.state), ['empty', 'empty', 'empty']);
});

test('le réglage choisit la présentation, et un changement de réglage change l’identité de la vue', () => {
  const win = make({ mode: 'window' });
  const band = make({ mode: 'band' });
  const all = make({ mode: 'full' });
  for (const m of [win, band, all]) {
    m.view();
    m.settle();
  }
  assert.deepEqual([win, band, all].map((m) => full(m.view()).mode), ['window', 'band', 'full']);
  assert.notEqual(full(win.view()).key, full(band.view()).key);
});

test('la vue d’une table est gardée quelques secondes, puis relue', () => {
  const m = make({ scores: [score('alex', 500)] });
  m.view();
  m.settle();
  const first = m.view();
  assert.equal(m.view(), first, 'même objet : rien n’est recalculé à chaque diffusion');
  m.advance(4000);
  assert.notEqual(m.view(), first);
});

test('le rendu : attend l’arrêt de la roue, ne lit aucune touche et se laisse traverser', () => {
  const js = fs.readFileSync(path.join(REPO_ROOT, 'app', 'renderer', 'scores-roue.js'), 'utf8');
  assert.match(js, /SETTLE_MS = 600/);
  assert.doesNotMatch(js, /keydown|keyup|gamepad|addEventListener/, 'aucune capture des flippers');
  const css = fs.readFileSync(path.join(REPO_ROOT, 'app', 'renderer', 'scores-roue.css'), 'utf8');
  assert.match(css, /#wheel-scores\s*{[^}]*pointer-events:\s*none/);
  const html = fs.readFileSync(path.join(REPO_ROOT, 'app', 'renderer', 'frontend.html'), 'utf8');
  assert.match(html, /id="wheel-scores"/);
  assert.ok(html.indexOf('scores-roue.js') < html.indexOf('frontend.js'), 'scores-roue.js est chargé avant frontend.js');
});
