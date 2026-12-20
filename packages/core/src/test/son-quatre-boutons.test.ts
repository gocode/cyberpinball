// Étape « Son » de l'assistant (app/src/wizard.ts) : quatre boutons pour tout. Chaque question est une
// liste de réponses, une seule en surbrillance ; les flippers la déplacent, Start valide, Exit revient.
// Avant le 29/11/2026, chaque réponse était un bouton de la borne affiché comme une touche : l'écran
// montrait des boutons qui semblaient se choisir aux flippers et ne le pouvaient pas. Ce test empêche
// d'y revenir : aucune commande « bouton = réponse » dans les écrans du son.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';
import { REPO_ROOT } from './i18n-scan';

const wizard = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'wizard.ts'), 'utf8');

/** Le corps d'une fonction de premier niveau, jusqu'à la fonction suivante. */
function body(name: string): string {
  const start = wizard.search(new RegExp(`^function ${name}\\(`, 'm'));
  assert.ok(start >= 0, `fonction ${name}`);
  const next = wizard.slice(start + 1).search(/^(?:async )?function |^const |^interface /m);
  return wizard.slice(start, next < 0 ? undefined : start + 1 + next);
}

test('son : chaque écran de question est une liste de réponses, sans commande liée à un bouton', () => {
  for (const name of ['soundView', 'setupsScreen']) {
    const code = body(name);
    assert.doesNotMatch(code, /controls\(/, `${name} : une réponse n'est plus un bouton de la borne`);
    assert.doesNotMatch(code, /hint: t\(/, `${name} : la même aide partout (SOUND_HINT)`);
  }
  // Question de la sortie, carte stéréo, vérification rapide, paires une à une, « D'où vient ce son ? », « Son des jeux sans choix de sortie ».
  assert.equal(body('soundView').match(/buttons: soundAnswersView\(\)/g)?.length, 6);
});

test('son : les flippers déplacent la surbrillance, Start valide, Exit et Retour arrière reviennent', () => {
  const keys = body('handleSoundAnswerKey');
  assert.match(keys, /KEYS\.previous\)\) wizard\.sound!\.choice = \{ key: question\.key, index: \(at - 1 \+ count\) % count \}/);
  assert.match(keys, /KEYS\.next\)\) wizard\.sound!\.choice = \{ key: question\.key, index: \(at \+ 1\) % count \}/);
  assert.match(keys, /KEYS\.confirm\)\) answerSound\(question\.answers\[at\]!\.role\)/);
  assert.match(keys, /KEYS\.exit\) \|\| is\(KEYS\.back\)\) answerSound\('back'\)/);
  // Une seule réponse en surbrillance, et chacune cliquable.
  assert.match(body('soundAnswersView'), /selected: index === at, act: \{ type: 'button', index \}/);
  // Chaque question finit par « ← Revenir » : Exit n'est jamais la seule façon de revenir.
  const question = body('soundQuestion');
  assert.match(question, /const back: SoundAnswer = \{ label: t\('← Revenir'\), role: 'back' \}/);
  assert.equal(question.match(/answers: \[/g)?.length, 7);
  assert.equal(question.match(/, back\]|back,\r?\n/g)?.length, 7, 'la sortie, la carte (deux états), la vérification rapide, les paires, « D’où vient ce son ? » et « Son des jeux sans choix de sortie »');
});
