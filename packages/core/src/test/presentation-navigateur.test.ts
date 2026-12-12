// Fenêtre « Récupérer » noire sur la borne d'un joueur (rapports des 10 et 12/12/2026) : le relevé de peinture
// (paint-probe.ts) lit l'image composée par Windows ; quand elle est noire, la fenêtre essaie d'autres présentations
// l'une après l'autre, remesure, retient celle qui marche. Invariants : le repli ne part que sur du noir mesuré,
// dans un ordre fixe, s'arrête au premier succès ; le noir d'une page sombre ne déclenche rien.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';
import {
  BLACK_VERDICTS,
  gpuDriverLabel,
  isBlackVerdict,
  isPresentation,
  keepsFullScreen,
  nextPresentation,
  nvidiaRelease,
  PRESENTATIONS,
  recreatesWindow,
  settlePresentation,
  startPresentation,
  staysOnTop,
  type Presentation,
} from '../acquire-presentation';
import { imageStats, paintVerdict, type ImageStats, type PaintVerdictCode } from '../paint-probe';
import { setLanguage } from '../i18n';
import { REPO_ROOT } from './i18n-scan';

setLanguage('fr');

const APP = path.join(REPO_ROOT, 'app');
const read = (...parts: string[]) => fs.readFileSync(path.join(REPO_ROOT, ...parts), 'utf8');

/** Image BGRA de 100 × 100 : noire, ou avec `lit` pixels clairs au début. */
function stats(lit: number): ImageStats {
  const data = new Uint8Array(100 * 100 * 4);
  for (let p = 0; p < 100 * 100; p++) data.set(p < lit ? [230, 230, 230, 255] : [8, 8, 7, 255], p * 4);
  return imageStats(data, 100, 100)!;
}

/** Joue le repli avec une série de lectures données dans l'ordre ; rend le déroulé. */
async function play(start: Presentation, first: PaintVerdictCode, readings: PaintVerdictCode[], handsOver = false) {
  const applied: Presentation[] = [];
  const result = await settlePresentation(start, first, {
    apply: (next) => {
      applied.push(next);
      return !(handsOver && next === 'recree');
    },
    measure: async () => readings.shift() ?? 'screen-black',
  });
  return { applied, result };
}

test('l’ordre des présentations va de l’origine à la fenêtre recréée', () => {
  assert.deepEqual([...PRESENTATIONS], ['standard', 'ajuste', 'sans-sommet', 'recree']);
  assert.equal(nextPresentation('standard'), 'ajuste');
  assert.equal(nextPresentation('ajuste'), 'sans-sommet');
  assert.equal(nextPresentation('sans-sommet'), 'recree');
  assert.equal(nextPresentation('recree'), undefined);
  assert.ok(isPresentation('ajuste') && !isPresentation('plein') && !isPresentation(undefined));
});

test('chaque présentation dit son plein écran, son premier plan et sa recréation', () => {
  assert.deepEqual(PRESENTATIONS.map(keepsFullScreen), [true, false, false, false]);
  assert.deepEqual(PRESENTATIONS.map(staysOnTop), [true, true, false, false]);
  assert.deepEqual(PRESENTATIONS.map(recreatesWindow), [false, false, false, true]);
});

test('seuls le compositeur arrêté, le bandeau noir et le bureau noir comptent comme du noir', () => {
  assert.deepEqual([...BLACK_VERDICTS].sort(), ['bar-blank', 'frames-stopped', 'screen-black']);
  for (const code of ['ok', 'page-blank', 'render-ok-screen-unknown', 'unknown'] as PaintVerdictCode[]) {
    assert.equal(isBlackVerdict(code), false, `${code} ne déclenche pas le repli`);
  }
});

test('le départ : affichage compatible, sinon présentation retenue, sinon l’origine', () => {
  assert.equal(startPresentation({}), 'standard');
  assert.equal(startPresentation({ retained: 'ajuste' }), 'ajuste');
  assert.equal(startPresentation({ compat: true }), 'sans-sommet');
  assert.equal(startPresentation({ compat: true, retained: 'recree' }), 'sans-sommet', 'le choix du joueur passe avant la retenue');
});

test('aucun essai quand la lecture n’est pas du noir (une page sombre ne change rien)', async () => {
  for (const code of ['ok', 'page-blank', 'unknown', 'render-ok-screen-unknown'] as PaintVerdictCode[]) {
    const { applied, result } = await play('standard', code, []);
    assert.deepEqual(applied, [], code);
    assert.equal(result.chosen, 'standard');
  }
});

test('le repli essaie les présentations dans l’ordre et s’arrête à la première qui rend l’image', async () => {
  const { applied, result } = await play('standard', 'screen-black', ['bar-blank', 'ok']);
  assert.deepEqual(applied, ['ajuste', 'sans-sommet']);
  assert.equal(result.chosen, 'sans-sommet');
  assert.deepEqual(result.steps, [
    { presentation: 'ajuste', code: 'bar-blank' },
    { presentation: 'sans-sommet', code: 'ok' },
  ]);
});

test('le repli part de la présentation en cours, jamais de plus loin en arrière', async () => {
  const { applied, result } = await play('ajuste', 'frames-stopped', ['ok']);
  assert.deepEqual(applied, ['sans-sommet']);
  assert.equal(result.chosen, 'sans-sommet');
});

test('quand rien ne marche, tout est essayé une fois et rien n’est retenu', async () => {
  const { applied, result } = await play('standard', 'screen-black', ['screen-black', 'screen-black', 'frames-stopped']);
  assert.deepEqual(applied, ['ajuste', 'sans-sommet', 'recree']);
  assert.equal(result.chosen, undefined);
  assert.equal(result.last, 'frames-stopped');
});

test('la fenêtre recréée prend le relais : le repli s’arrête sans lecture de l’ancienne fenêtre', async () => {
  const { applied, result } = await play('standard', 'bar-blank', ['bar-blank', 'bar-blank'], true);
  assert.deepEqual(applied, ['ajuste', 'sans-sommet', 'recree']);
  assert.equal(result.handedOver, 'recree');
  assert.equal(result.chosen, undefined);
});

test('une page noire seule (bandeau peint) n’est pas un défaut d’affichage', () => {
  const lit = stats(3000);
  const code = paintVerdict({ bar: lit, page: stats(0), barFrames: 60, pageFrames: 60, screen: lit }).code;
  assert.ok(!isBlackVerdict(code), `lu « ${code} »`);
});

test('le texte de la lecture « ok » ne prétend plus que le défaut est après Windows', () => {
  const lit = stats(3000);
  const verdict = paintVerdict({ bar: lit, page: lit, barFrames: 60, pageFrames: 60, screen: lit });
  assert.equal(verdict.code, 'ok');
  assert.ok(!/c’est après Windows/.test(verdict.text), verdict.text);
  assert.ok(/Affichage compatible/.test(verdict.text), 'renvoie au réglage manuel : ' + verdict.text);
});

test('le pilote graphique se lit pour le journal : NVIDIA avec son numéro connu du joueur', () => {
  assert.equal(nvidiaRelease('32.0.16.2147'), '621.47');
  assert.equal(nvidiaRelease('31.0.15.5222'), '552.22');
  assert.equal(nvidiaRelease('bizarre'), undefined);
  assert.equal(gpuDriverLabel({ gpuDevice: [{ vendorId: 0x8086, driverVersion: '31.0.101.1' }, { active: true, vendorId: 0x10de, driverVersion: '32.0.16.2147' }] }), 'NVIDIA 621.47 (32.0.16.2147)');
  assert.equal(gpuDriverLabel({ gpuDevice: [{ vendorId: 0x1002, driverVersion: '31.0.21.1' }] }), 'AMD 31.0.21.1');
  assert.equal(gpuDriverLabel(undefined), undefined);
  assert.equal(gpuDriverLabel({ gpuDevice: [] }), undefined);
});

test('le mode fenêtré de coverDisplay : une ligne de moins, jamais de plein écran', () => {
  const { coverProblem, snugRect } = require(path.join(APP, 'dist', 'cover-display.js')) as {
    coverProblem(state: { fullScreen: boolean; bounds: Rect }, wanted: Rect, windowed?: boolean): string | undefined;
    snugRect(bounds: Rect): Rect;
  };
  type Rect = { x: number; y: number; width: number; height: number };
  const screen = { x: 0, y: 0, width: 1920, height: 1080 };
  assert.deepEqual(snugRect(screen), { x: 0, y: 0, width: 1920, height: 1079 });
  assert.equal(coverProblem({ fullScreen: false, bounds: snugRect(screen) }, screen, true), undefined);
  assert.ok(coverProblem({ fullScreen: true, bounds: screen }, screen, true), 'le plein écran n’est pas la présentation voulue');
  assert.ok(coverProblem({ fullScreen: false, bounds: { x: 0, y: 0, width: 1280, height: 720 } }, screen, true), 'trop petite');
  // Le mode d'origine ne change pas : plein écran exigé.
  assert.equal(coverProblem({ fullScreen: true, bounds: screen }, screen), undefined);
  assert.ok(coverProblem({ fullScreen: false, bounds: screen }, screen));
});

test('la fenêtre « Récupérer » branche le repli et ne remet pas le premier plan hors des présentations qui le gardent', () => {
  const win = read('app', 'src', 'acquire-window.ts');
  assert.ok(/startPresentation\(\{ compat: events\.presentation\?\.compat\(\), retained: events\.presentation\?\.retained\(\) \}\)/.test(win), 'départ : compat puis retenue');
  assert.ok(/coverDisplay\(win, bounds, !keepsFullScreen\(presentationNow\)\)/.test(win), 'placement selon la présentation');
  assert.ok(/retain: \(p\) => events\.presentation\?\.retain\(p\)/.test(win), 'la présentation qui marche est retenue');
  // Les deux endroits où keepInFront force le premier plan absolu dépendent de la présentation.
  assert.ok(/if \(staysOnTop\(presentationNow\)\) win\.setAlwaysOnTop\(true, 'screen-saver'\)/.test(win), 'raise()');
  assert.ok(/!staysOnTop\(presentationNow\)\) return;/.test(win), 'apply(move)');
  // Aucun autre setAlwaysOnTop(true) sans lire la présentation (création et applyPresentation passent par staysOnTop).
  const forced = win.split('\n').filter((l) => /setAlwaysOnTop\(true/.test(l));
  assert.equal(forced.length, 1, forced.join('\n'));
  // Le repli ne recrée pas la fenêtre pendant un téléchargement : il serait perdu.
  assert.ok(/downloads\.size \|\| grabs\.size/.test(win));
});

test('le journal donne la présentation et le pilote graphique sur la même ligne que la lecture', () => {
  const check = read('app', 'src', 'paint-check.ts');
  assert.ok(/→ \$\{verdict\.code\} : \$\{verdict\.text\} ; présentation : \$\{presentationText\(hooks\.current\(\)\)\} ; pilote graphique : \$\{gpuDriver/.test(check));
  assert.ok(/isBlackVerdict\(verdict\.code\) && \(!isShown\(win\) \|\| win\.isMinimized\(\)\)/.test(check), 'pas de repli pour une fenêtre cachée');
});

test('le réglage « Affichage compatible » existe, en français et en anglais, et sa retenue se sauve', () => {
  const catalog = read('app', 'src', 'catalog.ts');
  assert.ok(/label: t\('Affichage compatible'\)/.test(catalog));
  assert.ok(/l\.compatDisplay = !l\.compatDisplay \|\| undefined/.test(catalog));
  const en = read('packages', 'core', 'src', 'i18n', 'en', 'catalog.ts');
  assert.ok(/'Affichage compatible': 'Compatible display'/.test(en));
  const acq = read('packages', 'core', 'src', 'acquisition.ts');
  assert.ok(/compatDisplay\?: boolean/.test(acq) && /presentation\?: Presentation/.test(acq));
});
