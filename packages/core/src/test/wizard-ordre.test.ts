// Ordre et étapes passables de l'assistant de premier démarrage (retour d'un joueur du forum, 30/11/2026) :
// les boutons de l'interface d'abord, puis les écrans, l'orientation, la disposition, le son et les boutons du jeu (ordre redemandé le
// 30/11/2026) ; chaque étape facultative se passe en disant ce qui arrive et où la refaire, les étapes obligatoires disent pourquoi, et tout se lit en français comme en anglais.

import assert from 'node:assert/strict';
import * as path from 'node:path';
import { test } from 'node:test';
import { setLanguage } from '../i18n';
import { REPO_ROOT } from './i18n-scan';
import { WIZARD_STEPS, skipStepLabel, skippableSteps, skippedNotice } from '../wizardsteps';

type Item = { label?: string; state: string };
const progress = require(path.join(REPO_ROOT, 'app', 'dist', 'wizard-progress.js')) as {
  progressView(phase: string, stepLabel: string | undefined, count?: string): Item[] | undefined;
};

test('ordre voulu de la frise : boutons de l’interface, écrans, orientation, disposition, son, boutons du jeu, puis le reste', () => {
  const current = (phase: string) => progress.progressView(phase, undefined)!.findIndex((i) => i.state === 'current');
  assert.equal(current('buttonsChoice'), 0, 'les boutons de l’interface d’abord : de quoi naviguer');
  assert.equal(current('navigation'), 0);
  assert.equal(current('assign'), 1, 'l’affectation des écrans, deuxième');
  for (const phase of ['orient', 'flip', 'size']) assert.equal(current(phase), 2, `${phase} : l’orientation, troisième`);
  assert.equal(current('arrange'), 3, 'la disposition des écrans, quatrième');
  for (const phase of ['setups', 'sound', 'channels']) assert.equal(current(phase), 4, `${phase} : le son, cinquième`);
  assert.equal(current('buttons'), 5, 'les boutons du jeu, sixièmes');
  for (const phase of ['advanced', 'advancedSummary']) assert.equal(current(phase), 6, `${phase} : les boutons avancés, septièmes (second écran des boutons du jeu)`);
  assert.equal(current('plunger'), 7);
  assert.equal(current('tilt'), 8);
  assert.equal(current('summary'), 9);
});

test('chaque étape facultative se passe : à quoi elle sert, ce qui arrive, où la refaire', () => {
  const skippable = skippableSteps();
  assert.ok(skippable.length >= 4, 'lanceur, tilt, disposition et son au moins');
  for (const lang of ['fr', 'en'] as const) {
    setLanguage(lang);
    for (const step of skippable) {
      const id = `${lang}:${step.id}`;
      assert.ok(step.explain && step.explain.length > 20, `${id} : explain`);
      assert.ok(step.skipEffect && step.skipEffect.length > 20, `${id} : skipEffect`);
      assert.ok(skippedNotice(step).includes(step.where), `${id} : le chemin pour y revenir`);
      assert.match(step.where, /^(Menu système|System menu) > /, `${id} : chemin du menu système`);
    }
    assert.ok(skipStepLabel().length > 10);
  }
  setLanguage('fr');
});

test('chaque étape obligatoire dit pourquoi on ne peut pas la passer', () => {
  const required = WIZARD_STEPS.filter((s) => s.required);
  assert.ok(required.length >= 4);
  for (const lang of ['fr', 'en'] as const) {
    setLanguage(lang);
    for (const step of required) assert.ok(step.why && step.why.length > 20, `${lang}:${step.id} : why`);
  }
  setLanguage('fr');
});

test('les textes anglais de l’ordre et des étapes passables ne sont pas du français', () => {
  const fr: string[] = [];
  const en: string[] = [];
  for (const lang of ['fr', 'en'] as const) {
    setLanguage(lang);
    const out = lang === 'fr' ? fr : en;
    out.push(skipStepLabel());
    for (const s of WIZARD_STEPS) out.push(s.where, s.explain ?? '', s.skipEffect ?? '', s.why ?? '');
  }
  setLanguage('fr');
  fr.forEach((text, i) => { if (text) assert.notEqual(en[i], text, `non traduit : ${text}`); });
});
