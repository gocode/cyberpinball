// Jeu de rythme : règles d'une partie (app/renderer/rythme-moteur.js) : fenêtres de frappe, combo et
// multiplicateur, jauge et Envolée, accords, nudge, rang de fin.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';
import { REPO_ROOT } from './i18n-scan';

interface Evt {
  type: string;
  l?: string;
  jugement?: string;
  points?: number;
  mult?: number;
}
interface Partie {
  appui(l: string, t: number): Evt[];
  nudge(t: number): Evt[];
  lancer(t: number): Evt[];
  avance(t: number): Evt[];
  etat(): { score: number; combo: number; mult: number; jauge: number; envolee: number; compte: Record<string, number>; total: number };
  resultats(): { rang: string; etoiles: number; ecartMoyen: number; precision: number; plusLong: number };
}
// eslint-disable-next-line @typescript-eslint/no-require-imports
const M = require(path.join(REPO_ROOT, 'app/renderer/rythme-moteur.js')) as { creerPartie(p: object): Partie };

const QUATRE = ['magnaG', 'flipG', 'flipD', 'magnaD'];

function partition(notes: Array<{ t: number; l: string[]; n?: number }>, couloirs = QUATRE) {
  return { niveau: 'normal', couloirs, notes };
}

test('rythme : fenêtres Pile, Juste, Limite et Raté', () => {
  const m = M.creerPartie(partition([{ t: 1, l: ['flipG'] }, { t: 2, l: ['flipG'] }, { t: 3, l: ['flipG'] }, { t: 4, l: ['flipG'] }]));
  assert.equal(m.appui('flipG', 1.03)[0]!.jugement, 'pile');
  assert.equal(m.appui('flipG', 1.94)[0]!.jugement, 'juste');
  assert.equal(m.appui('flipG', 3.11)[0]!.jugement, 'limite');
  // Un appui loin de tout : sans effet ni pénalité.
  assert.equal(m.appui('flipG', 3.5)[0]!.type, 'vide');
  assert.equal(m.etat().combo, 3);
  const evts = m.avance(4.2);
  assert.deepEqual(evts.map((e) => e.type), ['rate']);
  assert.equal(m.etat().combo, 0);
  assert.deepEqual(m.etat().compte, { pile: 1, juste: 1, limite: 1, rate: 1 });
  assert.equal(m.etat().score, 300 + 200 + 100);
});

test('rythme : le mauvais bouton ne prend pas la note d\'un autre couloir', () => {
  const m = M.creerPartie(partition([{ t: 1, l: ['flipD'] }]));
  assert.equal(m.appui('flipG', 1)[0]!.type, 'vide');
  assert.equal(m.appui('flipD', 1.01)[0]!.jugement, 'pile');
});

test('rythme : multiplicateur aux paliers de combo, accords comptés par bouton', () => {
  const notes = Array.from({ length: 30 }, (_, i) => ({ t: 1 + i * 0.5, l: i % 2 ? ['flipG', 'flipD'] : ['magnaD'] }));
  const m = M.creerPartie(partition(notes));
  const paliers: number[] = [];
  for (const n of notes) for (const l of n.l) for (const e of m.appui(l, n.t)) if (e.type === 'palier') paliers.push(e.mult!);
  assert.deepEqual(paliers, [2, 3, 4]);
  assert.equal(m.etat().total, 45);
  assert.equal(m.etat().combo, 45);
  // 9 frappes × 300, 10 × 600, 10 × 900, 16 × 1 200.
  assert.equal(m.etat().score, 9 * 300 + 10 * 600 + 10 * 900 + 16 * 1200);
  const r = m.resultats();
  assert.equal(r.rang, 'virtuose');
  assert.equal(r.etoiles, 5);
  assert.equal(r.plusLong, 45);
});

test('rythme : jauge pleine, Envolée libérée par Lancer (pas un couloir) ou le nudge', () => {
  const notes = Array.from({ length: 60 }, (_, i) => ({ t: 1 + i * 0.25, l: [i % 2 ? 'flipG' : 'flipD'] }));
  const m = M.creerPartie(partition(notes));
  let pleine = false;
  for (const n of notes) for (const e of m.appui(n.l[0]!, n.t)) if (e.type === 'jauge') pleine = true;
  assert.ok(pleine);
  assert.equal(m.etat().jauge, 1);
  const e = m.lancer(16);
  assert.equal(e.at(-1)!.type, 'envolee');
  assert.equal(m.etat().jauge, 0);
  // Pendant l'Envolée, les points doublent.
  const m2 = M.creerPartie(partition([...notes, { t: 17, l: ['flipG'] }]));
  for (const n of notes) m2.appui(n.l[0]!, n.t);
  const avant = m2.etat().score;
  m2.nudge(16.5);
  m2.appui('flipG', 17);
  assert.equal(m2.etat().score - avant, 300 * 4 * 2);
  assert.ok(m2.avance(27).some((x) => x.type === 'finEnvolee'));
});

test('rythme : Lancer est un couloir aux niveaux à six boutons', () => {
  const m = M.creerPartie(partition([{ t: 1, l: ['lancer'] }], ['start', ...QUATRE, 'lancer']));
  assert.equal(m.lancer(1.02)[0]!.jugement, 'pile');
});

test('rythme : nudge de la partition, fenêtre de 150 ms', () => {
  const m = M.creerPartie(partition([{ t: 2, l: ['flipD'], n: 1 }]));
  m.appui('flipD', 2);
  const e = m.nudge(2.12);
  assert.equal(e[0]!.type, 'frappe');
  assert.equal(e[0]!.l, 'nudge');
  assert.equal(m.etat().combo, 2);
});

test('rythme : rang et écart moyen d\'un joueur en retard', () => {
  const notes = Array.from({ length: 20 }, (_, i) => ({ t: 1 + i, l: ['flipG'] }));
  const m = M.creerPartie(partition(notes));
  for (const n of notes) m.appui('flipG', n.t + 0.06);
  const r = m.resultats();
  assert.equal(r.ecartMoyen, 60);
  assert.equal(r.rang, 'apprenti');
  assert.equal(r.etoiles, 2);
});

// Dans les pages du jeu, t() traduit ; un paramètre « t » (un temps) la masque, et t('…') plante en pleine
// partie (le compte à rebours du départ, décembre 2026).
test('rythme : aucune fonction des pages du jeu ne masque t() par un paramètre t', () => {
  const fautes: string[] = [];
  for (const nom of ['rythme-piste.js', 'rythme-fronton.js', 'rythme-dmd.js', 'rythme-commun.js']) {
    const src = fs.readFileSync(path.join(REPO_ROOT, 'app/renderer', nom), 'utf8');
    for (const m of src.matchAll(/function\s*\w*\s*\(([^)]*)\)\s*\{|\(([^)]*)\)\s*=>\s*\{/g)) {
      const params = (m[1] ?? m[2] ?? '').split(',').map((p) => p.trim().replace(/\s*=.*$/, ''));
      if (!params.includes('t')) continue;
      let prof = 0;
      let fin = m.index + m[0].length - 1;
      for (; fin < src.length; fin++) {
        if (src[fin] === '{') prof++;
        else if (src[fin] === '}' && --prof === 0) break;
      }
      if (/\bt\(\s*['`]/.test(src.slice(m.index, fin))) fautes.push(`${nom}:${src.slice(0, m.index).split('\n').length}`);
    }
  }
  assert.deepEqual(fautes, []);
});
