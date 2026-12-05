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

function partition(notes: Array<{ t: number; l: string[]; n?: number; d?: number; s?: number }>, couloirs = QUATRE) {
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
  assert.deepEqual(paliers, [2, 4]);
  assert.equal(m.etat().total, 45);
  assert.equal(m.etat().combo, 45);
  // Paliers à 10 et 25 : 9 frappes × 300, 15 × 600, 21 × 1 200.
  assert.equal(m.etat().score, 9 * 300 + 15 * 600 + 21 * 1200);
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
  // Combo de 61 : ×8, doublé par l'Envolée.
  assert.equal(m2.etat().score - avant, 300 * 8 * 2);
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

test('rythme : paliers ×2, ×4, ×8 à 10, 25 et 50, Ovation à chaque centaine', () => {
  const notes = Array.from({ length: 200 }, (_, i) => ({ t: 1 + i * 0.3, l: [i % 2 ? 'flipG' : 'flipD'] }));
  const m = M.creerPartie(partition(notes));
  const vus: string[] = [];
  for (const n of notes) for (const e of m.appui(n.l[0]!, n.t)) if (e.type === 'palier' || e.type === 'ovation') vus.push(`${e.type}@${m.etat().combo}`);
  assert.deepEqual(vus, ['palier@10', 'palier@25', 'palier@50', 'ovation@100', 'ovation@200']);
  assert.equal(m.etat().mult, 8);
});

test('rythme : note tenue jusqu\'au bout, ou lâchée trop tôt sans casser le combo', () => {
  const notes = [
    { t: 1, l: ['flipG'], d: 1 },
    { t: 3, l: ['flipG'], d: 1 },
    { t: 5, l: ['flipD'] },
  ];
  const m = M.creerPartie(partition(notes)) as Partie & { relache(l: string, t: number): Evt[] };
  assert.ok(m.appui('flipG', 1).some((e) => e.type === 'tenueDebut'));
  // Tenue jusqu'au bout : elle s'achève seule, 200 points par seconde tenue.
  const fin = m.avance(2.2).find((e) => e.type === 'tenueFin') as Evt | undefined;
  assert.ok(fin);
  assert.equal(fin.points, 200);
  assert.equal(m.etat().score, 300 + 200);
  // La deuxième, lâchée à mi-chemin : la moitié des points, combo intact.
  m.appui('flipG', 3);
  const lachee = m.relache('flipG', 3.5).find((e) => e.type === 'tenueLachee');
  assert.equal(lachee?.points, 100);
  assert.equal(m.etat().combo, 2);
  // Un lâcher à 100 ms de la fin compte comme tenu.
  const m2 = M.creerPartie(partition([{ t: 1, l: ['flipG'], d: 1 }])) as Partie & { relache(l: string, t: number): Evt[] };
  m2.appui('flipG', 1);
  assert.ok(m2.relache('flipG', 1.9).some((e) => e.type === 'tenueFin'));
});

test('rythme : solo réussi (bonus et quart de Résonance) ou perdu sur un raté', () => {
  const notes = Array.from({ length: 8 }, (_, i) => ({ t: 1 + i * 0.5, l: [i % 2 ? 'flipG' : 'flipD'], s: 1 }));
  const m = M.creerPartie(partition(notes));
  const types: string[] = [];
  for (const n of notes) for (const e of m.appui(n.l[0]!, n.t)) types.push(e.type);
  assert.equal(types.filter((x) => x === 'soloDebut').length, 1);
  assert.equal(types.filter((x) => x === 'solo').length, 1);
  assert.equal(m.etat().score, 8 * 300 + 1000);
  assert.ok(Math.abs(m.etat().jauge - (8 * 0.02 + 0.25)) < 1e-9);
  // Une note manquée : le solo est perdu, pas de bonus.
  const m2 = M.creerPartie(partition(notes));
  const types2: string[] = [];
  notes.forEach((n, i) => {
    if (i !== 3) for (const e of m2.appui(n.l[0]!, n.t)) types2.push(e.type);
  });
  assert.equal(types2.filter((x) => x === 'soloRate').length, 1);
  assert.ok(!types2.includes('solo'));
});

test('rythme : niveaux ouverts, un à un, au rang Musicien', () => {
  const N = M as unknown as { niveauxOuverts(m: object, o: string[]): string[] };
  const ordre = ['eveil', 'normal', 'difficile', 'virtuose'];
  assert.deepEqual(N.niveauxOuverts({}, ordre), ['eveil']);
  assert.deepEqual(N.niveauxOuverts({ 'a:eveil': { rang: 'apprenti' } }, ordre), ['eveil']);
  assert.deepEqual(N.niveauxOuverts({ 'a:eveil': { rang: 'musicien' } }, ordre), ['eveil', 'normal']);
  assert.deepEqual(N.niveauxOuverts({ 'a:eveil': { rang: 'virtuose' }, 'b:normal': { rang: 'soliste' } }, ordre), ['eveil', 'normal', 'difficile']);
  // Un niveau déjà joué (avant le déblocage) reste ouvert, avec ceux d'en dessous.
  assert.deepEqual(N.niveauxOuverts({ 'a:difficile': { rang: 'auditeur' } }, ordre), ['eveil', 'normal', 'difficile']);
  // Le meilleur rang compte, même s'il n'a pas fait le meilleur score.
  assert.deepEqual(N.niveauxOuverts({ 'a:eveil': { rang: 'apprenti', rangMax: 'musicien' } }, ordre), ['eveil', 'normal']);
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
  for (const nom of ['rythme-piste.js', 'rythme-fronton.js', 'rythme-dmd.js', 'rythme-commun.js', 'rythme-ambiance.js', 'rythme-sons.js']) {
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

// 05/12/2026, sur la borne : « Bouton 5 du joystick » dans la rangée des niveaux écrasait les onglets,
// et la barre d'aide sortait de l'écran. Les noms des boutons, de longueur libre, ne vont que dans
// la barre du bas, qui passe à la ligne.
test('rythme : des noms de boutons longs ne débordent ni des onglets de niveau ni de la barre d\'aide', () => {
  const js = fs.readFileSync(path.join(REPO_ROOT, 'app/renderer/rythme-piste.js'), 'utf8');
  const css = fs.readFileSync(path.join(REPO_ROOT, 'app/renderer/rythme.css'), 'utf8');
  const niveaux = js.slice(js.indexOf('function niveauxHtml('), js.indexOf('function rendChoix('));
  assert.ok(niveaux.length > 0, 'niveauxHtml introuvable');
  assert.doesNotMatch(niveaux, /nomsNav/, 'un nom de bouton dans la rangée des niveaux');
  const regle = (sel: string) => css.match(new RegExp(`(?:^|\\n)${sel.replace('.', '\\.')}\\s*\\{([^}]*)\\}`))?.[1] ?? '';
  assert.match(regle('.gestes'), /flex-wrap:\s*wrap/, '.gestes doit passer à la ligne');
  assert.match(regle('.niveau'), /min-width:\s*0/, '.niveau doit pouvoir rétrécir');
  assert.doesNotMatch(regle('.niveau small'), /nowrap/, 'le détail d\'un niveau doit pouvoir passer à la ligne');
});
