// Ordre et étapes passables de l'assistant de premier démarrage (retour d'un joueur du forum, 30/11/2026) :
// l'orientation vient en premier, chaque étape facultative se passe en disant ce qui arrive et où la
// refaire, les étapes obligatoires disent pourquoi, et tout se lit en français comme en anglais.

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

test('l’orientation est la première étape de la frise, avant les boutons', () => {
  for (const phase of ['orient', 'flip', 'size']) {
    const items = progress.progressView(phase, undefined)!;
    assert.equal(items[0]!.state, 'current', phase);
    assert.ok(items.slice(1).every((i) => i.state === 'todo'), phase);
  }
  const buttons = progress.progressView('buttonsChoice', undefined)!;
  assert.equal(buttons[0]!.state, 'done');
  assert.equal(buttons[1]!.state, 'current');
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
