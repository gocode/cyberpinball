// Garde (27/12/2026) : quatre tests lents tombaient sous la charge d'une suite complète puis passaient seuls
// (debogage-chromium, gpu-ecran-noir, ecrans-rapides-gerer-1 et -2). Ce que ce fichier fixe : leurs attentes portent sur un état
// (réponse de la page, verrou de la borne d'essai, temps de processeur), jamais sur une durée ou une horloge murale fixe.
// Fiche : interne/problemes/mesures-et-essais.md, « Tests lents instables sous charge ».

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';
import { REPO_ROOT } from './i18n-scan';

const SRC = path.join(REPO_ROOT, 'packages', 'core', 'src', 'test');
const read = (file: string): string | undefined => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : undefined);

test('le coût du mode débogage se juge au temps de processeur, pas à l’horloge murale', () => {
  const src = read(path.join(SRC, 'debogage-chromium.test.ts'));
  assert.ok(src, 'debogage-chromium.test.ts présent');
  assert.match(src, /process\.cpuUsage\(/, 'temps de processeur du processus');
  assert.doesNotMatch(src, /hrtime/, 'plus de chronomètre mural autour de debug.tick()');
});

test('le banc du GPU remesure tant que la page ne répond pas, au lieu de compter un nombre fixe d’essais', () => {
  const src = read(path.join(SRC, 'gpu-ecran-noir.test.ts'));
  assert.ok(src, 'gpu-ecran-noir.test.ts présent');
  assert.match(src, /const answered = async/, 'mesure reprise jusqu’à une vraie réponse');
  assert.doesNotMatch(src, /await check\('/, 'plus de mesure unique : toutes passent par answered()');
});

test('la borne d’essai des écrans rapides est écrite par un seul lancement, sous verrou, pas sous délai', () => {
  const file = path.join(REPO_ROOT, 'interne', 'demos', 'banc-ecrans-rapides.cjs');
  const src = read(file);
  if (!src) return; // interne/ absent d'un dépôt publié : rien à garder.
  assert.match(src, /\.verrou/, 'verrou de la racine');
  assert.doesNotMatch(src, /waited < 240_000/, 'plus d’attente bornée à 4 min sur la date d’un dossier');
});
