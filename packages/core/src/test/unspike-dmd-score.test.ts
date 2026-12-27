import * as assert from 'node:assert/strict';
import { test } from 'node:test';

import { DMD_RESUME_MS, DMD_SETTLE_MS, DmdScoreTracker, encodeGrayPng, isMisreadGroup, otsu, parseDmdScore, prepareForOcr, readDmdScore, type DmdReading, type OcrLine } from '../unspike-dmd-score';

const word = (text: string, height = 60, top = 10) => ({ text, left: 0, top, width: text.length * 20, height });
const line = (...texts: string[]): OcrLine => ({ words: texts.map((t) => word(t)) });
const score = (value: number): DmdReading => ({ kind: 'score', value });
const none: DmdReading = { kind: 'none' };

test('parseDmdScore : séparateurs de milliers, jamais de doute', () => {
  assert.equal(parseDmdScore('1 234 567'), 1234567);
  assert.equal(parseDmdScore('1 234 567'), 1234567);
  assert.equal(parseDmdScore('1,234,567'), 1234567);
  assert.equal(parseDmdScore('1.234.567'), 1234567);
  assert.equal(parseDmdScore('1234567'), 1234567);
  assert.equal(parseDmdScore('12 345'), 12345);
  assert.equal(parseDmdScore('987 650 000 000'), 987650000000);
  // Doute : aucune valeur.
  assert.equal(parseDmdScore('1 234 56'), undefined, 'groupe irrégulier');
  assert.equal(parseDmdScore('1,234.567'), undefined, 'séparateurs mêlés');
  assert.equal(parseDmdScore('1 2O4 567'), undefined, 'lettre O');
  assert.equal(parseDmdScore('0'), undefined);
  assert.equal(parseDmdScore('7'), undefined, 'un chiffre');
  assert.equal(parseDmdScore('01 234'), undefined, 'zéro devant');
  assert.equal(parseDmdScore('1 234 567 890 123 456'), undefined, 'trop long');
  assert.equal(parseDmdScore('BALL 2'), undefined);
  assert.equal(parseDmdScore(''), undefined);
});

test('readDmdScore : un seul nombre de score à l\'écran, sinon rien', () => {
  assert.deepEqual(readDmdScore([line('BALL', '2'), line('12', '345', '670')]), { kind: 'score', value: 12345670 });
  // Le crédit, la bille, les initiales ne sont pas des scores.
  assert.deepEqual(readDmdScore([line('CREDITS', '1'), line('FREE', 'PLAY')]), { kind: 'none' });
  // Plusieurs joueurs : deux scores visibles → aucune lecture.
  assert.equal(readDmdScore([line('1', '200', '000'), line('3', '350', '000')]).kind, 'ambiguous');
  // Le même nombre lu deux fois (reflet, double ligne) reste un seul score.
  assert.deepEqual(readDmdScore([line('1', '200', '000'), line('1', '200', '000')]), { kind: 'score', value: 1200000 });
  // Un mot de texte coupe la suite : « P1 1 200 000 » donne le nombre, « 1 200 000 PTS » aussi.
  assert.deepEqual(readDmdScore([line('P1', '1', '200', '000')]), { kind: 'score', value: 1200000 });
  assert.deepEqual(readDmdScore([line('1', '200', '000', 'PTS')]), { kind: 'score', value: 1200000 });
});

/** Une lecture toutes les 1,5 s. */
function play(tracker: DmdScoreTracker, from: number, readings: DmdReading[]): number {
  let at = from;
  for (const r of readings) {
    tracker.feed(at, r);
    at += 1500;
  }
  return at;
}
const times = (n: number, r: DmdReading): DmdReading[] => Array.from({ length: n }, () => r);

test('suivi : un score ne compte qu\'après trois lectures identiques', () => {
  const t = new DmdScoreTracker();
  play(t, 0, [score(1_000_000), score(1_500_000), score(1_500_000), none]);
  assert.deepEqual(t.games(), [], 'jamais trois fois de suite : aucun score');
  play(t, 10_000, [...times(3, score(1_500_000)), ...times(3, score(2_400_000))]);
  const g = t.games();
  assert.equal(g.length, 1);
  assert.deepEqual(g[0]!.scores, [2_400_000]);
  assert.equal(g[0]!.finished, false, 'partie en cours');
});

test('suivi : la partie finit quand le score disparaît, son score est le dernier confirmé', () => {
  const t = new DmdScoreTracker();
  let at = play(t, 0, [...times(3, score(500_000)), ...times(4, score(3_200_000))]);
  at = play(t, at, times(Math.ceil(DMD_SETTLE_MS / 1500) + 1, none));
  const g = t.games();
  assert.equal(g.length, 1);
  assert.deepEqual(g[0]!.scores, [3_200_000]);
  assert.equal(g[0]!.finished, true);
});

test('suivi : une animation sans score au milieu ne coupe pas la partie', () => {
  const t = new DmdScoreTracker();
  let at = play(t, 0, times(4, score(800_000)));
  at = play(t, at, times(Math.ceil(DMD_SETTLE_MS / 1500) + 2, none)); // animation de 20 s : la partie est « finie »...
  at = play(t, at, times(4, score(1_900_000))); // ...le score revient, plus haut : même partie
  const g = t.games();
  assert.equal(g.length, 1);
  assert.deepEqual(g[0]!.scores, [1_900_000]);
  assert.equal(g[0]!.finished, false);
});

test('suivi : une autre partie commence plus bas, après le score d\'avant encore affiché', () => {
  const t = new DmdScoreTracker();
  let at = play(t, 0, times(4, score(4_000_000)));
  at = play(t, at, times(Math.ceil(DMD_SETTLE_MS / 1500) + 1, none));
  at = play(t, at, times(5, score(4_000_000))); // l'attente montre encore la partie d'avant : ignoré
  assert.equal(t.games().length, 1);
  at = play(t, at, times(3, score(30_000)));
  const g = t.games();
  assert.equal(g.length, 2);
  assert.deepEqual(g.map((x) => x.scores[0]), [4_000_000, 30_000]);
});

test('suivi : une baisse confirmée dans la partie = doute, aucun score', () => {
  const t = new DmdScoreTracker();
  play(t, 0, [...times(3, score(2_000_000)), ...times(3, score(900_000)), ...times(3, score(2_500_000))]);
  assert.deepEqual(t.games(), []);
  assert.match(t.drainNotes().join(' '), /plus bas/);
  assert.deepEqual(t.stop(100_000), [], 'ni à la fermeture');
});

test('suivi : plusieurs nombres de score à l\'écran (plusieurs joueurs) = aucune partie gardée', () => {
  const t = new DmdScoreTracker();
  play(t, 0, [...times(3, score(2_000_000)), { kind: 'ambiguous', values: [2_000_000, 1_000_000] }, ...times(3, score(2_000_000))]);
  assert.deepEqual(t.games(), []);
  assert.match(t.drainNotes().join(' '), /plusieurs/);
});

test('suivi : VPX quitté, la partie en cours est gardée, non finie', () => {
  const t = new DmdScoreTracker();
  const at = play(t, 0, times(4, score(777_000)));
  const games = t.stop(at);
  assert.equal(games.length, 1);
  assert.deepEqual(games[0]!.scores, [777_000]);
  assert.equal(games[0]!.finished, false);
});

test('suivi : retour d\'un score trop tard, ou plus bas, est une autre partie', () => {
  const t = new DmdScoreTracker();
  let at = play(t, 0, times(4, score(5_000_000)));
  at = play(t, at, times(Math.ceil((DMD_RESUME_MS + 5000) / 1500), none));
  play(t, at, times(4, score(6_000_000)));
  assert.equal(t.games().length, 2, 'plus de 90 s : une autre partie');
});

test('image : seuil d\'Otsu et PNG', () => {
  const g = new Uint8Array(200).fill(10);
  g.fill(240, 100);
  const t = otsu(g);
  assert.ok(t >= 10 && t < 240);
  const png = encodeGrayPng({ width: 10, height: 5, data: new Uint8Array(50).fill(128) });
  assert.equal(png.subarray(1, 4).toString('latin1'), 'PNG');
  assert.ok(png.includes(Buffer.from('IDAT')) && png.includes(Buffer.from('IEND')));
});

test('image : la préparation agrandit, met une marge, rend du noir sur du blanc (texte lumineux sur fond sombre)', () => {
  const width = 100;
  const height = 40;
  const data = new Uint8Array(width * height * 4);
  for (let i = 0; i < data.length; i += 4) data[i + 3] = 255; // fond noir
  for (let y = 15; y < 25; y++) for (let x = 20; x < 80; x++) data.set([40, 180, 255, 255], (y * width + x) * 4); // un trait ambre
  for (const variant of ['binaire', 'gris'] as const) {
    const out = prepareForOcr({ width, height, data }, variant);
    assert.ok(out.width > width && out.height > height, variant);
    assert.equal(out.data[0], 255, `${variant} : marge claire`);
    const dark = out.data.filter((v) => v < 100).length;
    assert.ok(dark > 0 && dark < out.data.length / 2, `${variant} : le texte est la part sombre (${dark})`);
  }
});

test('readDmdScore : un nombre collé à un fragment mal lu (zéro barré) est un doute, jamais un score tronqué', () => {
  assert.deepEqual(readDmdScore([line('12', '345', '67e')]), { kind: 'ambiguous', values: [] });
  assert.deepEqual(readDmdScore([line('12', '345', 'e')]), { kind: 'ambiguous', values: [] });
  assert.deepEqual(readDmdScore([line('PLAYER', '12', '345', '670')]), score(12345670));
});

const misread: DmdReading = { kind: 'ambiguous', values: [] };

test('readDmdScore : un groupe entier mal lu (« 3 350 eee », « 100 200 ooo ») ne laisse jamais un score tronqué', () => {
  for (const suffix of ['ooo', 'OOO', 'o0O', 'O00', 'eee', 'E0e', '5ee', 'lll', 'ooo.ooo']) {
    assert.deepEqual(readDmdScore([line('100', '200', suffix)]), misread, suffix);
  }
  assert.deepEqual(readDmdScore([line('l', '200', '000')]), misread, 'début mal lu');
  assert.deepEqual(readDmdScore([line('2ee', '350', '000')]), misread, 'premier groupe mal lu');
  // Un nombre est là, sans aucun morceau lisible comme un score.
  assert.deepEqual(readDmdScore([line('1', 'eee', 'eee')]), misread);
  assert.deepEqual(readDmdScore([line('2ee', 'eee')]), misread);
  // Du vrai texte à côté du score ne gêne pas.
  assert.deepEqual(readDmdScore([line('100', '200', '000')]), score(100200000));
  for (const text of ['PTS', 'BIG', 'POINTS', 'BONUS']) assert.deepEqual(readDmdScore([line('100', '200', text)]), score(100200), text);
  assert.deepEqual(readDmdScore([line('P1', '200', '000')]), score(200000));
  assert.deepEqual(readDmdScore([line('SEE', 'ALL')]), none);
  assert.equal(isMisreadGroup('000'), false);
  assert.equal(isMisreadGroup('eeee'), false);
});

test('readDmdScore : un groupe omis par la reconnaissance se voit dans l\'image (« 80 660 500 » rendu « 80 660 »)', () => {
  const draw = (...boxes: [number, number, number, number][]) => {
    const image = { width: 900, height: 120, data: new Uint8Array(900 * 120).fill(255) };
    for (const [x0, y0, x1, y1] of boxes) for (let y = y0; y < y1; y++) image.data.fill(0, y * 900 + x0, y * 900 + x1);
    return image;
  };
  const digits = (from: number, n: number) => Array.from({ length: n }, (_, i): [number, number, number, number] => [from + i * 50, 30, from + i * 50 + 40, 90]);
  const words = [{ text: '80', left: 300, top: 30, width: 90, height: 60 }, { text: '660', left: 440, top: 30, width: 140, height: 60 }];
  const number = [...digits(300, 2), ...digits(440, 3)];
  const read = (image: ReturnType<typeof draw>, extra: OcrLine[] = []) => readDmdScore([{ words }, ...extra], image);
  assert.deepEqual(read(draw(...number)), score(80660));
  assert.deepEqual(read(draw(...number, ...digits(630, 3))), misread, 'groupe omis à droite');
  assert.deepEqual(read(draw(...number, ...digits(110, 3))), misread, 'groupe omis à gauche');
  assert.deepEqual(read(draw(...number, [630, 30, 770, 90])), misread, 'chiffres collés entre eux');
  assert.deepEqual(read(draw(...number, [620, 0, 640, 120], [650, 0, 670, 120])), score(80660), 'filets de cadre');
  assert.deepEqual(read(draw(...number, [590, 80, 598, 100], [610, 80, 618, 100])), score(80660), 'virgules');
  const pts: OcrLine = { words: [{ text: 'PTS', left: 630, top: 30, width: 140, height: 60 }] };
  assert.deepEqual(read(draw(...number, ...digits(630, 3)), [pts]), score(80660), 'texte reconnu');
});

test('suivi : un nombre mal lu suspend le score, une lecture sûre le rétablit', () => {
  const t = new DmdScoreTracker();
  let at = play(t, 0, [...times(3, score(900_000)), ...times(4, misread)]);
  assert.deepEqual(t.games(), [], 'le score affiché a changé : 900 000 est peut-être dépassé');
  assert.match(t.drainNotes().join(' '), /mal lu/);
  at = play(t, at, times(3, score(1_000_000)));
  assert.deepEqual(t.games().map((g) => g.scores[0]), [1_000_000]);
  at = play(t, at, times(Math.ceil(DMD_SETTLE_MS / 1500) + 2, misread));
  assert.deepEqual(t.stop(at), [], 'mal lu jusqu\'à la fin : jamais le score d\'avant');
});
