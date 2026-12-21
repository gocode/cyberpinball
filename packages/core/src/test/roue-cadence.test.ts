// Cadence de la roue quand un bouton reste tenu (21/11/2026). Un bouton tenu se répète toutes les 33 ms :
// la roue changeait de table 30 fois par seconde (état envoyé à chaque écran, son, glissement),
// illisible, la page du plateau occupée à 85 %. Invariants : une répétition ne fait tourner la roue
// qu'à 10 tables par seconde la première seconde ; un nouvel appui passe toujours, aussi rapide soit-il ;
// et l'écran des tables branche bien ce plafond sur précédent et suivant, avant tout envoi d'état.
// Accélération (20/12/2026) : 500 tables prenaient 50 s. Chaque table passe toujours au centre, une par
// cran (le joueur doit voir le jeu qu'il cherche) ; c'est la cadence qui monte, sur une grande
// collection seulement, jusqu'à WHEEL_FASTEST_MS entre deux tables. Ce qui coûte par cran est allégé en
// défilement rapide : glissement court, onde espacée.
// Régularité (21/12/2026) : un cran visé à l'horloge sur des répétitions de 33 ms donnait des crans
// rapprochés puis un trou, et un solénoïde sans rapport avec les images. Le cran se compte en
// répétitions (3, 2, puis 1) et le solénoïde claque à chaque table, raccourci en rafale.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';
import { REPO_ROOT } from './i18n-scan';

const { WheelRepeat, WHEEL_REPEAT_MS, WHEEL_FASTEST_MS, WHEEL_FAST_AFTER_MS, wheelInterval } = require(path.join(REPO_ROOT, 'app', 'dist', 'wheel-repeat.js')) as {
  WHEEL_REPEAT_MS: number;
  WHEEL_FASTEST_MS: number;
  WHEEL_FAST_AFTER_MS: number;
  wheelInterval(heldMs: number, count: number): number;
  WheelRepeat: new (every?: number, now?: () => number) => { take(repeat: boolean, count?: number): boolean };
};

/**
 * Bouton tenu `ms` (l'appui, puis une répétition tous les `every` ms, `jitter` ms d'avance ou de retard
 * une fois sur deux, comme la minuterie de Windows) : l'heure de chaque cran, d'une table chacun.
 */
function hold(count: number, ms: number, every = 33, jitter = 0): number[] {
  let clock = 0;
  const wheel = new WheelRepeat(WHEEL_REPEAT_MS, () => clock);
  const at = wheel.take(false, count) ? [0] : [];
  for (let n = 1; n * every <= ms; n++) {
    clock = n * every + (n % 2 ? jitter : -jitter);
    if (wheel.take(true, count)) at.push(clock);
  }
  return at;
}
/** Tables passées par seconde entre `from` et `to` ms de maintien. */
const rate = (at: number[], from: number, to: number) => (at.filter((t) => t > from && t <= to).length * 1000) / (to - from);

test('roue, bouton tenu : 10 tables par seconde la première seconde ; chaque nouvel appui passe', () => {
  assert.equal(WHEEL_REPEAT_MS, 100);
  for (const count of [20, 500]) {
    const crans = hold(count, WHEEL_FAST_AFTER_MS).length;
    assert.ok(crans >= 10 && crans <= 11, `${crans} crans la première seconde (${count} tables)`);
  }
  let clock = 0;
  const wheel = new WheelRepeat(WHEEL_REPEAT_MS, () => clock);
  // Appuis distincts très rapprochés (un joueur qui tapote) : tous passent.
  for (let i = 0; i < 5; i++) {
    clock += 20;
    assert.equal(wheel.take(false, 500), true, 'un nouvel appui n’est jamais écarté');
  }
  // Une répétition juste après un appui attend son tour.
  clock += 10;
  assert.equal(wheel.take(true, 500), false);
});

test('roue, bouton tenu : la cadence monte sur une grande collection, jamais sur une petite', () => {
  // L'intervalle ne fait que raccourcir pendant le maintien, jusqu'à WHEEL_FASTEST_MS.
  let previous = Infinity;
  for (let ms = 0; ms <= 6000; ms += 50) {
    const every = wheelInterval(ms, 500);
    assert.ok(every <= previous && every >= WHEEL_FASTEST_MS, `${every} ms à ${ms} ms de maintien`);
    previous = every;
  }
  assert.equal(wheelInterval(6000, 500), WHEEL_FASTEST_MS);
  // Pleine vitesse : 30 tables par seconde au clavier (répétition 33 ms), ce que permet le téléphone (70 ms).
  const keyboard = rate(hold(500, 8000), 4000, 8000);
  assert.ok(keyboard >= 24 && keyboard <= 1000 / WHEEL_FASTEST_MS + 0.5, `${keyboard} tables par seconde au clavier`);
  const phone = rate(hold(500, 8000, 70), 4000, 8000);
  assert.ok(phone >= 14, `${phone} tables par seconde au téléphone`);
  // Petite collection : la roue s'y traverse déjà vite, elle reste à 10 tables par seconde.
  const small = rate(hold(39, 8000), 4000, 8000);
  assert.ok(small >= 9.5 && small <= 10.5, `${small} tables par seconde sur 39 tables`);
});

test('roue, bouton tenu : les crans tombent à intervalle régulier, une répétition sur 3, puis 2, puis 1', () => {
  for (const jitter of [0, 2, 4]) {
    const at = hold(500, 6000, 33, jitter);
    // Répétitions par cran : seulement 3, 2 ou 1, et sans jamais revenir en arrière (pas de crans rapprochés puis d'un trou).
    const strides = at.slice(1).map((t, i) => Math.round((t - at[i]!) / 33));
    for (let i = 1; i < strides.length; i++) assert.ok(strides[i]! <= strides[i - 1]!, `gigue ${jitter} ms : ${strides.slice(Math.max(0, i - 4), i + 2)}`);
    assert.deepEqual([...new Set(strides.slice(1))], [3, 2, 1], `gigue ${jitter} ms`);
  }
});

test('roue, bouton tenu : une grande collection se traverse deux fois plus vite, sans sauter une table', () => {
  // Avant : 500 tables à 10 par seconde, 50 s. Une table par cran : il en faut autant que de tables.
  for (const [count, every, limit] of [[500, 33, 25_000], [1000, 33, 45_000], [500, 70, 40_000]] as const) {
    const at = hold(count, limit, every);
    assert.ok(at.length > count, `${count} tables (répétition ${every} ms) : ${at.length} crans en ${limit} ms`);
  }
});

test('roue : une répétition sans appui vu juste avant repart à 10 tables par seconde', () => {
  let clock = 0;
  const wheel = new WheelRepeat(WHEEL_REPEAT_MS, () => clock);
  wheel.take(false, 500);
  // Bien plus tard (appui reçu sur un autre écran), des répétitions arrivent sur la roue.
  clock = 60_000;
  assert.equal(wheel.take(true, 500), true);
  clock += 50;
  assert.equal(wheel.take(true, 500), false, 'pas de pleine vitesse sans maintien');
});

test('écran des tables : le plafond s’applique à précédent et suivant, avant l’envoi de l’état, une table par cran', () => {
  const src = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'frontend.ts'), 'utf8');
  const at = src.indexOf("case 'menu':");
  assert.ok(at > 0);
  const block = src.slice(at, src.indexOf("else if (button === 'confirm'", at));
  assert.match(
    block,
    /if \(\(button === 'previous' \|\| button === 'next'\) && !wheelRepeat\.take\(Boolean\(input\.isAutoRepeat\), collections\.shelf\(\)\.tables\.length\)\) return true;/,
    'répétition écartée : retour avant broadcast()',
  );
  assert.match(block, /moveSelection\(-1\)/);
  assert.match(block, /moveSelection\(1\)/);
  // Le solénoïde de la roue passe par wheelClick : un claquement par table, jamais sauté, avec l'écart au précédent.
  const move = src.slice(src.indexOf('function moveSelection('), src.indexOf('\n}\n', src.indexOf('function moveSelection(')));
  assert.doesNotMatch(move, /playUiSound\('solenoid'\)/);
  const from = src.indexOf('function wheelClick(');
  const click = src.slice(from, src.indexOf('\n}', from));
  assert.doesNotMatch(click, /return/, 'aucun claquement écarté');
  assert.match(click, /playUiSound\('solenoid', undefined, gap < WHEEL_PACE_MS \? gap : undefined\)/);
});

test('page de la roue : le défilement rapide raccourcit le glissement et espace les ondes', () => {
  const js = fs.readFileSync(path.join(REPO_ROOT, 'app', 'renderer', 'frontend.js'), 'utf8');
  const css = fs.readFileSync(path.join(REPO_ROOT, 'app', 'renderer', 'frontend.css'), 'utf8');
  const fastTime = Number(/const WHEEL_FAST_TIME = (\d+);/.exec(js)?.[1]);
  const cssTime = Number(/\.wheel-stage\.wheel-fast \{\s*--wheel-time: (\d+)ms;/.exec(css)?.[1]);
  assert.equal(cssTime, fastTime, 'même durée dans frontend.js et frontend.css');
  // Chaque logo se pose au centre avant le cran suivant.
  assert.ok(fastTime <= WHEEL_FASTEST_MS, `glissement de ${fastTime} ms pour un cran toutes les ${WHEEL_FASTEST_MS} ms`);
  // .wheel-fast vient après les styles de roue, qui fixent aussi --wheel-time à force égale.
  assert.ok(css.indexOf('.wheel-stage.wheel-fast {') > css.lastIndexOf('--wheel-time: 320ms;'));
  // Le défilement rapide se reconnaît à des appuis plus rapprochés que la cadence de la première seconde.
  const gap = Number(/const WHEEL_FAST_GAP_MS = (\d+);/.exec(js)?.[1]);
  assert.ok(gap < WHEEL_REPEAT_MS && gap > WHEEL_FASTEST_MS, `seuil ${gap} ms`);
  // L'arrêt (logo animé lu, halo) attend un vrai silence, pas la fin d'un glissement de 30 ms : une
  // répétition un peu en retard ne fait pas décoder un logo animé en pleine course.
  const land = Number(/const WHEEL_FAST_LAND_MS = (\d+);/.exec(js)?.[1]);
  const burst = Number(/const WHEEL_BURST_MS = (\d+);/.exec(js)?.[1]);
  assert.ok(burst > 0 && land >= burst && land > 2 * gap, `arrêt guetté ${land} ms après le dernier cran (médias : ${burst} ms)`);
});
