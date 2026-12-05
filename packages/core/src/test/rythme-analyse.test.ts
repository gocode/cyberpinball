// Jeu de rythme : analyse d'un morceau et partitions (app/renderer/rythme-analyse.js).
// Un morceau fabriqué ici, au tempo connu (grosse caisse sur chaque temps, caisse claire sur 2 et 4,
// charleston en croches, une mélodie), doit donner son tempo, des temps calés sur les coups, et des
// partitions jouables à chaque niveau (une main, un bouton ; écarts tenus ; nudges espacés ; main libre
// pendant une note tenue ; solos d'un seul tenant).

import assert from 'node:assert/strict';
import * as path from 'node:path';
import { test } from 'node:test';
import { REPO_ROOT } from './i18n-scan';

type Niveau = 'eveil' | 'normal' | 'difficile' | 'virtuose';
interface Note {
  t: number;
  l: string[];
  n?: number;
  d?: number;
  s?: number;
}
interface Partition {
  niveau: string;
  couloirs: string[];
  notes: Note[];
}
interface Analyse {
  version: number;
  duree: number;
  bpm: number;
  temps: number[];
  fortsTemps: number[];
  attaques: Array<{ t: number; b: number; force: number }>;
  intensite: number[];
  forme: number[];
}
interface Module {
  FREQUENCE: number;
  ORDRE_NIVEAUX: Niveau[];
  MAIN: Record<string, string>;
  NIVEAUX: Record<Niveau, { tenue: number; solo: number }>;
  TENUE_MAX: number;
  analyser(e: Float32Array, sr: number, prog?: (f: number, etape: string) => void): Analyse;
  partition(a: Analyse, niveau: string): Partition;
  partitions(a: Analyse): Record<Niveau, Partition>;
  jouable(p: Partition): string[];
}

// eslint-disable-next-line @typescript-eslint/no-require-imports
const R = require(path.join(REPO_ROOT, 'app/renderer/rythme-analyse.js')) as Module;

/** Générateur pseudo-aléatoire fixe : le morceau est le même à chaque essai. */
function hasard(graine: number): () => number {
  let s = graine >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Un morceau de `duree` secondes à `bpm`, qui commence au temps `debut` ; calme sur le premier quart. */
function morceau(bpm: number, duree: number, debut = 0.25): Float32Array {
  const sr = R.FREQUENCE;
  const out = new Float32Array(Math.round(duree * sr));
  const alea = hasard(7);
  const periode = 60 / bpm;
  const ajoute = (t0: number, longueur: number, f: (u: number, i: number) => number) => {
    const i0 = Math.round(t0 * sr);
    const n = Math.round(longueur * sr);
    for (let i = 0; i < n && i0 + i < out.length; i++) out[i0 + i]! += f(i / sr, i);
  };
  const gammes = [220, 247, 262, 294, 330, 349, 392, 440];
  for (let k = 0; debut + k * periode < duree; k++) {
    const t = debut + k * periode;
    const calme = t < duree / 4;
    // Grosse caisse : sinus qui descend de 120 à 50 Hz.
    ajoute(t, 0.25, (u) => Math.sin(2 * Math.PI * (50 * u + 70 * (1 - Math.exp(-u * 30)) / 30)) * Math.exp(-u * 14) * (k % 4 === 0 ? 0.9 : 0.7));
    // Caisse claire sur 2 et 4 : bruit.
    if (k % 2 === 1 && !calme) ajoute(t, 0.18, (u) => (alea() * 2 - 1) * Math.exp(-u * 22) * 0.35);
    // Charleston en croches : bruit court, aigu (dérivée du bruit).
    if (!calme) {
      for (const d of [0, 0.5]) {
        let avant = 0;
        ajoute(t + d * periode, 0.05, (u) => {
          const x = alea() * 2 - 1;
          const y = x - avant;
          avant = x;
          return y * Math.exp(-u * 90) * 0.12;
        });
      }
    }
    // Mélodie : une note par temps, carrée adoucie.
    const f = gammes[(k * 3 + (k >> 2)) % gammes.length]!;
    ajoute(t, periode * 0.9, (u) => Math.sign(Math.sin(2 * Math.PI * f * u)) * Math.min(1, u * 200) * Math.exp(-u * 4) * 0.08);
  }
  return out;
}

test('rythme : le tempo et les temps d\'un morceau à 120 BPM', () => {
  const etapes = new Set<string>();
  const a = R.analyser(morceau(120, 40), R.FREQUENCE, (_f, etape) => etapes.add(etape));
  assert.ok(Math.abs(a.bpm - 120) <= 2, `tempo trouvé : ${a.bpm}`);
  assert.ok(Math.abs(a.duree - 40) < 0.01);
  for (const e of ['attaques', 'tempo', 'temps', 'partitions']) assert.ok(etapes.has(e), `étape ${e} annoncée`);
  // Les temps tombent sur les coups de grosse caisse (0,25 + k × 0,5 s), à 35 ms près pour la plupart.
  const proches = a.temps.filter((t) => {
    const k = Math.round((t - 0.25) / 0.5);
    return Math.abs(t - (0.25 + k * 0.5)) <= 0.035;
  });
  assert.ok(proches.length >= a.temps.length * 0.85, `${proches.length} temps calés sur ${a.temps.length}`);
  assert.ok(a.temps.length >= 70 && a.temps.length <= 82, `${a.temps.length} temps pour 40 s à 120 BPM`);
  // Les temps forts : un sur quatre.
  assert.ok(Math.abs(a.fortsTemps.length - a.temps.length / 4) <= 2);
  // Intensité : le premier quart (calme) sous la suite.
  const moyenne = (v: number[]) => v.reduce((s, x) => s + x, 0) / v.length;
  assert.ok(moyenne(a.intensite.slice(10, 90)) < moyenne(a.intensite.slice(150, 390)), 'le début calme est moins intense');
  assert.equal(a.forme.length, 480);
});

test('rythme : un autre tempo (96 BPM) est retrouvé', () => {
  const a = R.analyser(morceau(96, 30), R.FREQUENCE);
  assert.ok(Math.abs(a.bpm - 96) <= 2, `tempo trouvé : ${a.bpm}`);
});

test('rythme : les partitions sont jouables et vont crescendo', () => {
  const a = R.analyser(morceau(128, 45), R.FREQUENCE);
  const p = R.partitions(a);
  let avant = 0;
  for (const niveau of R.ORDRE_NIVEAUX) {
    const part = p[niveau];
    assert.deepEqual(R.jouable(part), [], `${niveau} jouable`);
    assert.ok(part.notes.length > avant, `${niveau} : ${part.notes.length} notes, plus que le niveau d'avant (${avant})`);
    avant = part.notes.length;
    // Notes dans l'ordre, dans le morceau.
    for (let i = 1; i < part.notes.length; i++) assert.ok(part.notes[i]!.t > part.notes[i - 1]!.t);
    assert.ok(part.notes.every((n) => n.t >= 0 && n.t <= a.duree));
    // Tous les couloirs du niveau servent, et aucun autre.
    const servis = new Set(part.notes.flatMap((n) => n.l));
    assert.deepEqual([...servis].sort(), [...part.couloirs].sort(), `${niveau} : couloirs servis`);
  }
  assert.ok(p.eveil.notes.every((n) => n.l.length === 1), 'Éveil sans accord');
  assert.ok(p.normal.notes.some((n) => n.l.length === 2), 'Normal a des accords');
  assert.ok(p.virtuose.notes.some((n) => n.n), 'Virtuose a des nudges');
  assert.ok(!p.difficile.notes.some((n) => n.n), 'pas de nudge avant Virtuose');
  // Densité : Éveil autour d'une note par seconde, Virtuose bien plus.
  assert.ok(p.eveil.notes.length / a.duree < 1.3);
  assert.ok(p.virtuose.notes.length / a.duree > 2.2);
});

test('rythme : chaque niveau a des notes tenues et un solo', () => {
  const a = R.analyser(morceau(128, 45), R.FREQUENCE);
  const p = R.partitions(a);
  for (const niveau of R.ORDRE_NIVEAUX) {
    const notes = p[niveau].notes;
    const tenues = notes.filter((n) => n.d);
    assert.ok(tenues.length >= 2, `${niveau} : ${tenues.length} notes tenues`);
    for (const n of tenues) {
      assert.equal(n.l.length, 1, `${niveau} : tenue d'un seul bouton`);
      assert.ok(n.d! >= R.NIVEAUX[niveau].tenue - 1e-6 && n.d! <= R.TENUE_MAX + 1e-6, `${niveau} : tenue de ${n.d} s`);
    }
    // Un solo (45 s de morceau), de la taille du niveau, d'un seul tenant, dans un passage intense.
    const solo = notes.filter((n) => n.s);
    assert.equal(solo.length, R.NIVEAUX[niveau].solo, `${niveau} : solo de ${solo.length} notes`);
    assert.ok(solo.every((n) => n.s === 1));
    const i0 = notes.indexOf(solo[0]!);
    assert.deepEqual(notes.slice(i0, i0 + solo.length), solo, `${niveau} : solo d'un seul tenant`);
    assert.ok(solo[0]!.t >= 12, `${niveau} : pas de solo dans le calme du début`);
  }
  // Progressivité : les tenues d'Éveil sont au moins aussi longues qu'en Virtuose.
  const plusCourte = (niveau: Niveau) => Math.min(...p[niveau].notes.filter((n) => n.d).map((n) => n.d!));
  assert.ok(plusCourte('eveil') >= plusCourte('virtuose'));
});

test('rythme : jouable() relève une partition injouable', () => {
  const fautes = R.jouable({
    niveau: 'normal',
    couloirs: ['magnaG', 'flipG', 'flipD', 'magnaD'],
    notes: [
      { t: 1, l: ['flipG', 'magnaG'] },
      { t: 1.05, l: ['flipD'] },
      { t: 2, l: ['lancer'] },
      { t: 3, l: ['flipD'], n: 1 },
    ],
  });
  assert.ok(fautes.some((f) => f.includes('deux boutons pour une main')));
  assert.ok(fautes.some((f) => f.includes('trop près')));
  assert.ok(fautes.some((f) => f.includes('couloir lancer absent')));
  assert.ok(fautes.some((f) => f.includes('nudge hors du niveau')));
  // Une note tenue occupe sa main ; un solo ne se coupe pas en deux.
  const tenues = R.jouable({
    niveau: 'normal',
    couloirs: ['magnaG', 'flipG', 'flipD', 'magnaD'],
    notes: [
      { t: 1, l: ['flipG'], d: 1, s: 1 },
      { t: 1.5, l: ['flipD'], s: 1 },
      { t: 1.6, l: ['magnaG'] },
      { t: 2, l: ['flipD', 'magnaG'], d: 0.5 },
      { t: 3, l: ['magnaD'], s: 1 },
    ],
  });
  assert.ok(tenues.some((f) => f.startsWith('1.6') && f.includes('encore sur une note tenue')), tenues.join(' / '));
  assert.ok(tenues.some((f) => f.includes('note tenue sur un accord')));
  assert.ok(tenues.some((f) => f.includes('solo 1 en morceaux')));
  assert.ok(!tenues.some((f) => f.startsWith('1.5')), "l'autre main reste libre");
});

test('rythme : un silence ne casse rien', () => {
  const a = R.analyser(new Float32Array(R.FREQUENCE * 5), R.FREQUENCE);
  const p = R.partitions(a);
  for (const niveau of R.ORDRE_NIVEAUX) assert.deepEqual(R.jouable(p[niveau]), []);
  assert.equal(p.normal.notes.length, 0);
});
