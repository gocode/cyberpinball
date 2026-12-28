// Score lu sur les afficheurs à segments de PinMAME (rapport du 15/12/2026 : tables à ROM dont la mémoire ne donne pas
// le score). Afficheurs inventés sur le modèle de ce que le plugin donne : un masque par élément, un bit par segment.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GameTracker, SEG_LAYOUT, inspectorSegs, SegScoreReader, segDigit, segNumber, segScoreBlocks, uniformScore, type SegDisplayFrame } from '../index';

const SEVEN = [0x3f, 0x06, 0x5b, 0x4f, 0x66, 0x6d, 0x7d, 0x07, 0x7f, 0x6f];
const NINE = [0x3f, 0x300, 0x5b, 0x4f, 0x66, 0x6d, 0x7d, 0x07, 0x7f, 0x6f];
const FOURTEEN = [0x443f, 0x2200, 0x085b, 0x084f, 0x0866, 0x086d, 0x087d, 0x0007, 0x087f, 0x086f];
const SIXTEEN = [0x44ff, 0x2200, 0x8877, 0x883f, 0x888c, 0x88bb, 0x88fb, 0x000f, 0x88ff, 0x88bf];

/** Un afficheur de n chiffres qui montre `value` (aligné à droite, éteint devant) ; null : éteint. */
function display(id: string, n: number, value: number | null, type: number = SEG_LAYOUT.SEG7, digits: readonly number[] = SEVEN): SegDisplayFrame {
  const text = value === null ? '' : String(value);
  const masks = Array.from({ length: n }, (_, i) => {
    const c = text[i - (n - text.length)];
    return c === undefined ? 0 : digits[Number(c)]!;
  });
  return { id, types: new Array<number>(n).fill(type), masks };
}

test('chiffres : 7 segments, 9 segments, 14 et 16 segments', () => {
  for (let d = 0; d < 10; d++) {
    assert.equal(segDigit(SEG_LAYOUT.SEG7, SEVEN[d]!), d, `7 segments ${d}`);
    assert.equal(segDigit(SEG_LAYOUT.SEG9, NINE[d]!), d, `9 segments ${d}`);
    assert.equal(segDigit(SEG_LAYOUT.SEG14, FOURTEEN[d]!), d, `14 segments ${d}`);
    assert.equal(segDigit(SEG_LAYOUT.SEG16, SIXTEEN[d]!), d, `16 segments ${d}`);
  }
  // Le point et la virgule ne changent pas le chiffre ; un 6 et un 9 sans trait du haut et du bas restent des chiffres.
  assert.equal(segDigit(SEG_LAYOUT.SEG7D, 0x3f | 0x80), 0);
  assert.equal(segDigit(SEG_LAYOUT.SEG7C, 0x06 | 0x80), 1);
  assert.equal(segDigit(SEG_LAYOUT.SEG14DC, 0x085b | 0x8000 | 0x80), 2);
  assert.equal(segDigit(SEG_LAYOUT.SEG7, 0x7c), 6);
  assert.equal(segDigit(SEG_LAYOUT.SEG7, 0x67), 9);
  assert.equal(segDigit(SEG_LAYOUT.SEG9C, 0x300 | 0x80), 1);
  // Éteint, lettre, segment seul : pas un chiffre.
  assert.equal(segDigit(SEG_LAYOUT.SEG7, 0), null);
  assert.equal(segDigit(SEG_LAYOUT.SEG7, 0x77), undefined); // A
  assert.equal(segDigit(SEG_LAYOUT.SEG16, 0xa07f), undefined); // @
  assert.equal(segDigit(SEG_LAYOUT.SEG7, 0x01), undefined);
});

test('nombre : éteint devant, jamais au milieu', () => {
  assert.equal(segNumber(display('a', 6, 1250).types, display('a', 6, 1250).masks), 1250);
  assert.equal(segNumber(display('a', 7, 0).types, display('a', 7, 0).masks), 0);
  assert.equal(segNumber(display('a', 6, null).types, display('a', 6, null).masks), null);
  const a14 = display('a', 8, 4_500_000, SEG_LAYOUT.SEG14, FOURTEEN);
  assert.equal(segNumber(a14.types, a14.masks), 4_500_000);
  const a16 = display('a', 8, 12_340, SEG_LAYOUT.SEG16, SIXTEEN);
  assert.equal(segNumber(a16.types, a16.masks), 12_340);
  // « 1 5 » : un trou entre deux chiffres, ce n'est pas un nombre.
  assert.equal(segNumber([0, 0, 0], [SEVEN[1]!, 0, SEVEN[5]!]), undefined);
  // Une lettre : pas un nombre.
  assert.equal(segNumber([0, 0, 0], [SEVEN[1]!, 0x77, SEVEN[5]!]), undefined);
});

test('afficheurs de score : des chiffres seulement, au moins cinq, dans l\'ordre de la ROM', () => {
  const alpha = display('alpha', 16, 1234, SEG_LAYOUT.SEG16, SIXTEEN);
  const list = [display('p1', 6, 0), display('credits', 2, 3), display('p2', 6, null), alpha, display('p3', 7, 15)];
  assert.deepEqual(segScoreBlocks(list).map((b) => b.id), ['p1', 'p2', 'p3']);
  assert.deepEqual(segScoreBlocks([display('x', 4, 1)]), []);
});

/** Une partie jouée sur des afficheurs : la suite des échantillons que le relevé donne au suivi. */
function play(frames: readonly { at: number; show: (number | null)[] }[], opts?: { idleMs?: number; warmupMs?: number }) {
  const reader = new SegScoreReader({ warmupMs: 0, ...opts });
  const tracker = new GameTracker();
  const ended: number[][] = [];
  for (const f of frames) {
    const r = reader.read(f.show.map((v, i) => display(`p${i + 1}`, 6, v)), f.at);
    assert.ok(r);
    const done = tracker.feed(r.sample);
    if (done) ended.push([...done.scores]);
  }
  return { tracker, ended, reader };
}

/** Une lecture se confirme à la seconde : chaque état est donné deux fois. */
const twice = (at: number, show: (number | null)[]) => [{ at, show }, { at: at + 500, show }];

test('une partie : zéro au Start, les scores montent, la table revient à l\'attente', () => {
  const frames = [
    ...twice(0, [15000, 200, null, null]), // la partie d'avant, montrée à l'attente
    ...twice(5000, [0, null, null, null]), // Start : remise à zéro
    ...twice(8000, [10, null, null, null]),
    ...twice(12000, [1500, null, null, null]),
    ...twice(20000, [48200, null, null, null]),
  ];
  // Plus rien ne bouge pendant des minutes : partie finie, puis rendue par le suivi.
  for (let t = 25000; t < 25000 + 200_000; t += 5000) frames.push(...twice(t, [48200, null, null, null]));
  const { tracker, ended } = play(frames);
  assert.deepEqual(ended, [[48200]]);
  const games = tracker.games();
  assert.equal(games.length, 1);
  assert.equal(games[0]!.scores[0], 48200);
  assert.equal(games[0]!.finished, true);
});

test('rien ne change à l\'attente : aucune partie, même avec des scores affichés', () => {
  const frames: { at: number; show: (number | null)[] }[] = [];
  for (let t = 0; t < 300_000; t += 1000) frames.push({ at: t, show: [15000, 200, null, null] });
  const { tracker } = play(frames);
  assert.deepEqual(tracker.games(), []);
});

test('afficheurs éteints puis rallumés à l\'attente (clignotement) : pas une partie', () => {
  const frames: { at: number; show: (number | null)[] }[] = [];
  for (let t = 0; t < 120_000; t += 4000) {
    frames.push(...twice(t, [15000, 200, null, null]));
    frames.push(...twice(t + 1500, [null, null, null, null]));
  }
  const { tracker } = play(frames);
  assert.deepEqual(tracker.games(), []);
});

test('table jamais jouée : afficheurs éteints ou à zéro, le premier point est une partie', () => {
  const { tracker } = play([...twice(0, [null, null, null, null]), ...twice(4000, [10, null, null, null]), ...twice(9000, [350, null, null, null])]);
  const games = tracker.games();
  assert.equal(games.length, 1);
  assert.equal(games[0]!.scores[0], 350);
  assert.equal(games[0]!.finished, false, 'VPX quitté en cours : gardée, non finie');
});

test('partie à plusieurs joueurs : un score par afficheur, dans l\'ordre', () => {
  const { tracker } = play([
    ...twice(0, [null, null, null, null]),
    ...twice(3000, [0, 0, null, null]),
    ...twice(6000, [100, 0, null, null]),
    ...twice(9000, [100, 250, null, null]),
    ...twice(12000, [900, 250, null, null]),
    ...twice(15000, [900, 4000, null, null]),
  ]);
  assert.deepEqual(tracker.games().map((g) => g.scores), [[900, 4000]]);
});

test('une autre partie tout de suite : les afficheurs retombent à zéro, la première est gardée', () => {
  const { tracker, ended } = play([
    ...twice(0, [null, null, null, null]),
    ...twice(4000, [500, null, null, null]),
    ...twice(8000, [7200, null, null, null]),
    ...twice(12000, [0, null, null, null]), // Start sans attendre la fin de la première
    ...twice(15000, [30, null, null, null]),
    ...twice(20000, [610, null, null, null]),
  ]);
  assert.deepEqual(ended, [[7200]]);
  assert.deepEqual(tracker.games().map((g) => g.scores[0]), [7200, 610]);
});

test('une lecture surprise à moitié allumée ne fait pas un score', () => {
  const reader = new SegScoreReader({ warmupMs: 0 });
  const tracker = new GameTracker();
  const feed = (at: number, d: SegDisplayFrame) => tracker.feed(reader.read([d], at)!.sample);
  feed(0, display('p1', 6, null));
  feed(1000, display('p1', 6, null));
  feed(2000, display('p1', 6, 120));
  feed(3000, display('p1', 6, 120));
  // Une seule lecture de 9 120 (un chiffre en plus, un instant) : écartée.
  feed(4000, display('p1', 6, 9120));
  feed(5000, display('p1', 6, 120));
  feed(6000, display('p1', 6, 130));
  feed(7000, display('p1', 6, 130));
  assert.equal(tracker.games()[0]!.scores[0], 130);
});

test('les premières secondes : la partie d\'avant que la ROM montre au démarrage ne compte pas', () => {
  const reader = new SegScoreReader({ warmupMs: 6000 });
  const tracker = new GameTracker();
  const feed = (at: number, v: number | null) => tracker.feed(reader.read([display('p1', 6, v)], at)!.sample);
  // La ROM montre 88 un instant, puis rien : ni partie, ni départ de partie sur un 88 que rien n'a remis à zéro.
  feed(0, 88);
  feed(1000, 88);
  feed(3000, null);
  feed(4000, null);
  feed(7000, null);
  feed(8000, null);
  assert.deepEqual(tracker.games(), []);
  feed(10000, 10);
  feed(10500, 10);
  assert.equal(tracker.games()[0]!.scores[0], 10);
});

test('table sans afficheur de score, ou autre jeu chargé', () => {
  const reader = new SegScoreReader({ warmupMs: 0 });
  assert.equal(reader.read([display('credits', 2, 1)], 0), undefined);
  assert.equal(reader.read([], 1000), undefined);
});

test('la page /api/segs de l\'inspector : lue telle quelle, une réponse bancale ne donne rien', () => {
  const page = { segs: [{ id: '12', hardware: 65536, frameId: 4, types: [0, 0, 1], masks: [0x3f, 0x06, 0x5b] }, { id: '13', types: [5], masks: [0x443f, 1] }, { id: 14, types: [0], masks: [1] }] };
  assert.deepEqual(inspectorSegs(page), [{ id: '12', types: [0, 0, 1], masks: [0x3f, 0x06, 0x5b] }]);
  for (const bad of [null, undefined, 'x', [], {}, { segs: 3 }, { segs: [null, 7, { id: 'a' }] }]) assert.deepEqual(inspectorSegs(bad), []);
  assert.deepEqual(inspectorSegs({ segs: [{ id: 'a', types: [0], masks: [-1] }] }), []);
});

// Rapport p8Fz65tjW6 (Canasta 86) : quatre afficheurs de sept chiffres qui montrent tous 2000000, un état d'affichage de la ROM.
function playWide(frames: readonly { at: number; show: (number | null)[] }[], opts?: { warmupMs?: number }) {
  const reader = new SegScoreReader({ warmupMs: 0, ...opts });
  const tracker = new GameTracker();
  const reads: NonNullable<ReturnType<SegScoreReader['read']>>[] = [];
  for (const f of frames) {
    const r = reader.read(f.show.map((v, i) => display(`p${i + 1}`, 7, v)), f.at);
    assert.ok(r);
    reads.push(r);
    tracker.feed(r.sample);
  }
  return { tracker, reads };
}

test('quatre afficheurs à 2000000 pendant 10 s : aucun score, et les masques bruts sont rendus pour le journal', () => {
  const frames = [...twice(0, [null, null, null, null]), ...twice(3000, [0, 0, 0, 0])];
  for (let t = 5000; t <= 15000; t += 1000) frames.push(...twice(t, [2_000_000, 2_000_000, 2_000_000, 2_000_000]));
  for (const warmupMs of [0, 6000]) {
    const { tracker, reads } = playWide(frames, { warmupMs });
    assert.deepEqual(tracker.games(), [], `warmup ${warmupMs}`);
    const rejected = reads.filter((r) => r.rejected);
    assert.ok(rejected.length > 0);
    assert.equal(rejected[0]!.rejected!.value, 2_000_000);
    assert.equal(rejected[0]!.rejected!.masks.length, 4);
    assert.deepEqual(rejected[0]!.rejected!.masks[0]!.masks, display('p1', 7, 2_000_000).masks);
    assert.ok(reads.every((r) => r.sample.scores.every((s) => s === 0)));
  }
});

test('nombre d\'attente recopié sur une partie des afficheurs (Canasta 86, 8 s après le chargement) : pas une partie', () => {
  const load = [...twice(0, [0, 0, 0, 0]), ...twice(7000, [0, 0, 0, 0])];
  const { tracker, reads } = playWide([
    ...load,
    ...twice(8000, [1_017_610, 0, 0, 0]),
    ...twice(10000, [1_017_610, 0, 1_017_610, 0]),
    ...twice(14000, [0, 0, 0, 0]),
    ...twice(16000, [1_017_610, 0, 0, 0]),
  ], { warmupMs: 6000 });
  assert.deepEqual(tracker.games(), []);
  assert.equal(reads.find((r) => r.rejected)?.rejected?.value, 1_017_610);
  // Les deux d'un coup, puis une vraie partie : elle seule est gardée.
  const next = playWide([
    ...load,
    ...twice(8000, [1_017_610, 0, 1_017_610, 0]),
    ...twice(12000, [0, 0, 0, 0]),
    ...twice(15000, [310, 0, 0, 0]),
    ...twice(20000, [48_210, 0, 0, 0]),
  ], { warmupMs: 6000 });
  assert.deepEqual(next.tracker.games().map((g) => g.scores), [[48_210]]);
});

test('le score d\'une vraie partie recopié sur un autre afficheur : la partie reste, la copie ne compte pas', () => {
  const { tracker } = playWide([
    ...twice(0, [null, null, null]),
    ...twice(3000, [0, 0, 0]),
    ...twice(6000, [310, 0, 0]),
    ...twice(9000, [1_017_610, 0, 0]),
    ...twice(12000, [1_017_610, 0, 1_017_610]),
  ]);
  assert.deepEqual(tracker.games().map((g) => g.scores), [[1_017_610]]);
});

test('deux joueurs au même premier coup (10 000) : une vraie partie', () => {
  const { tracker } = playWide([
    ...twice(0, [null, null, null]),
    ...twice(3000, [0, 0, 0]),
    ...twice(6000, [10_000, 0, 0]),
    ...twice(9000, [10_000, 10_000, 0]),
    ...twice(12000, [10_000, 35_000, 0]),
  ]);
  assert.deepEqual(tracker.games().map((g) => g.scores), [[10_000, 35_000]]);
});

test('1017610 / 0 / 1017610 après des points montés : deux joueurs à égalité, gardés', () => {
  const { tracker } = playWide([
    ...twice(0, [null, null, null]),
    ...twice(3000, [0, 0, 0]),
    ...twice(6000, [50_000, 0, 0]),
    ...twice(9000, [50_000, 0, 1_017_610]),
    ...twice(12000, [1_017_610, 0, 1_017_610]),
  ]);
  assert.deepEqual(tracker.games().map((g) => g.scores), [[1_017_610, 0, 1_017_610]]);
});

test('2000000 sur tous les afficheurs après une vraie partie : le score tenu ne bouge pas', () => {
  const { tracker } = playWide([
    ...twice(0, [null, null]),
    ...twice(3000, [0, 0]),
    ...twice(6000, [300, 0]),
    ...twice(9000, [1_017_610, 0]),
    ...twice(12000, [2_000_000, 2_000_000]),
    ...twice(15000, [2_000_000, 2_000_000]),
  ]);
  assert.deepEqual(tracker.games().map((g) => g.scores[0]), [1_017_610]);
});

test('un seul joueur à 2000000 : un score comme un autre (rien à comparer)', () => {
  const { tracker } = playWide([...twice(0, [null]), ...twice(3000, [0]), ...twice(6000, [10]), ...twice(9000, [2_000_000])]);
  assert.deepEqual(tracker.games().map((g) => g.scores), [[2_000_000]]);
});

test('uniformScore : plusieurs afficheurs au même nombre, au-dessus de zéro', () => {
  assert.equal(uniformScore([5, 5]), 5);
  assert.equal(uniformScore([5]), undefined);
  assert.equal(uniformScore([0, 0, 0]), undefined);
  assert.equal(uniformScore([5, 5, null]), undefined);
  assert.equal(uniformScore([5, 6]), undefined);
});
