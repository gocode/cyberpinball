// Les boutons de navigation de l'assistant (Précédent, Suivant, Valider, Retour) : le joueur les a
// relevés sous leur nom, l'assistant les lui dit sous ce nom, jamais par « bouton 7 » ni par les noms
// du jeu (« Flippers », « Start », « Exit ») qui ne sont pas ceux de ses boutons. Ces quatre boutons,
// seuls, font avancer, reculer, valider et sortir dans chaque étape ; la souris et le clavier restent.
//
// Invariants gardés ici :
//  1. aucun texte de l'assistant ne nomme un bouton de navigation par son numéro ni par un nom du jeu ;
//  2. un bouton de joystick se dit par son nom seul, une touche du clavier par son nom et sa touche,
//     en français comme en anglais ;
//  3. avec ces quatre boutons seuls, chaque étape se parcourt dans les deux sens (essai hors écran).

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { GAME_KEYS, INTERFACE_KEYS, moveName, NAVIGATION_ROLES, navigationName } from '../buttons';
import { setLanguage } from '../i18n';
import { loadCabinet, saveCabinet } from '../store';
import { cabinetIn, runWizard, skip } from './clavier-reel-outils';
import { REPO_ROOT, scanCode } from './i18n-scan';
import { removeTempDir } from './temp-dir';

const JOY = (button: number) => `SDLJoy_${'0'.repeat(32)}_0;${button}`;

/** Sources de l'assistant : tout texte qu'elles disent au joueur. */
const WIZARD_FILES = ['wizard.ts', 'wizard-controls.ts', 'plunger-step.ts', 'tilt-step.ts', 'button-test.ts', 'arrange.ts'].map((f) => path.join('app', 'src', f));

test('assistant : aucun texte ne nomme un bouton de navigation par son numéro ni par un nom du jeu', () => {
  const found: string[] = [];
  for (const file of WIZARD_FILES) {
    const src = fs.readFileSync(path.join(REPO_ROOT, file), 'utf8');
    for (const use of scanCode(file, src).keys) {
      // « bouton 7 » : le numéro d'un bouton de joystick ne dit rien au joueur (il l'a relevé sous un nom).
      if (/\bbouton\s*\d+\b/i.test(use.key)) found.push(`${file}:${use.line} numéro de bouton : « ${use.key} »`);
      // « Flippers : … Start : … Exit ({exit}) » : ce ne sont pas les noms des boutons de l'interface.
      if (/\b(?:Flippers?|Start|Exit)\s*(?:\(|:)/.test(use.key)) found.push(`${file}:${use.line} nom du jeu : « ${use.key} »`);
    }
  }
  assert.deepEqual(found, [], `\n${found.join('\n')}\n`);
});

test('assistant : un bouton de joystick se dit par son nom, une touche du clavier par son nom et sa touche, en français et en anglais', () => {
  try {
    for (const [lang, names] of [
      ['fr', { previous: 'Précédent', next: 'Suivant', confirm: 'Valider', back: 'Retour' }],
      ['en', { previous: 'Previous', next: 'Next', confirm: 'Confirm', back: 'Back' }],
    ] as const) {
      setLanguage(lang);
      for (const role of NAVIGATION_ROLES) {
        const name = navigationName(role);
        assert.doesNotMatch(name, /\d/, `${lang} ${role} : un nom sans numéro`);
        assert.equal(navigationName(role, JOY(7)), name, `${lang} ${role} : un joystick n'a que son nom`);
        assert.match(navigationName(role, 'ShiftLeft'), new RegExp(`^${name} \\(.+\\)$`), `${lang} ${role} : le nom, puis la touche`);
      }
      assert.equal(navigationName('previous'), names.previous);
      assert.equal(navigationName('back'), names.back);
      // Les consignes se déplacent avec ces boutons : leur nom, jamais « Bouton 7 ».
      for (const role of ['previous', 'next', 'confirm', 'exit'] as const) {
        assert.doesNotMatch(moveName(INTERFACE_KEYS, role, JOY(7)), /\d|bouton|button/i, `${lang} ${role}`);
        assert.doesNotMatch(moveName(GAME_KEYS, role, JOY(8)), /\d|bouton 8/i, `${lang} jeu ${role}`);
      }
    }
  } finally {
    setLanguage('fr');
  }
});

test('assistant : les quatre boutons de navigation sont les quatre rôles obligatoires de l’interface', () => {
  assert.deepEqual(
    [...NAVIGATION_ROLES],
    INTERFACE_KEYS.items.filter((b) => b.required).map((b) => b.id),
  );
  assert.deepEqual(Object.keys(INTERFACE_KEYS.move).sort(), ['confirm', 'exit', 'next', 'previous']);
});

// --- Essai hors écran : l'assistant piloté par ces quatre boutons seuls ------------------------------------------

const PREVIOUS = 'Clavier:KeyJ';
const NEXT = 'Clavier:KeyL';
const CONFIRM = 'Clavier:KeyK';
const BACK = 'Clavier:KeyU';

const phaseOf = (output: string): string | undefined => /Assistant : « Quitter sans enregistrer \? » \((\w+)\)/.exec(output)?.[1];

/** Borne dont les quatre boutons de navigation sont relevés (J, L, K, U), puis ces gestes, puis Ctrl+Q : l'étape atteinte. */
function play(gestures: string[], args: string[] = []): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-nav-boutons-'));
  try {
    const home = path.join(dir, 'home');
    cabinetIn(home);
    const cabinet = loadCabinet(home)!;
    cabinet.navigation = { previous: 'KeyJ', next: 'KeyL', confirm: 'KeyK', back: 'KeyU' };
    saveCabinet(home, cabinet);
    return phaseOf(runWizard(home, [...gestures, 'CtrlQ'], args)) ?? 'aucune';
  } finally {
    removeTempDir(dir);
  }
}

test('assistant : les quatre boutons seuls font avancer et reculer à chaque étape', { skip, timeout: 290_000 }, () => {
  // Valider : de l'écran des boutons à l'affectation des écrans, puis jusqu'à l'orientation.
  assert.equal(play([CONFIRM]), 'assign', 'Valider garde les boutons : les écrans');
  assert.equal(play([CONFIRM, CONFIRM, CONFIRM, CONFIRM, CONFIRM]), 'orient', 'Valider : jusqu’à l’orientation');
  // Retour : recule d'une étape, jamais ne quitte.
  assert.equal(play([CONFIRM, BACK]), 'buttonsChoice', 'Retour : du premier écran aux boutons');
  assert.equal(play([CONFIRM, CONFIRM, BACK]), 'assign', 'Retour : d’un rôle d’écran au précédent');
  assert.equal(play([CONFIRM, CONFIRM, CONFIRM, CONFIRM, CONFIRM, BACK]), 'assign', 'Retour : de l’orientation au dernier rôle d’écran');
  // Suivant et Précédent choisissent sans sortir de l'étape.
  assert.equal(play([CONFIRM, NEXT, PREVIOUS]), 'assign', 'Suivant puis Précédent : même étape');
});

test('assistant : au récapitulatif, Précédent et Suivant choisissent un bouton d’action du pied, Valider le presse', { skip, timeout: 290_000 }, () => {
  const summary = [CONFIRM, CONFIRM]; // orientation puis taille : le récapitulatif de l'étape seule
  const only = ['--playfield'];
  assert.equal(play(summary, only), 'summary', 'le récapitulatif');
  // Valider sans toucher au curseur : Enregistrer.
  // Après l'enregistrement, l'assistant se ferme sans poser la question de sortie : « aucune » étape.
  assert.equal(play([...summary, CONFIRM], only), 'aucune', 'Valider : enregistrer');
  // Suivant : Recommencer (qui n'avait ni touche ni geste) ; Valider reprend l'étape au début.
  assert.equal(play([...summary, NEXT, CONFIRM], only), 'orient', 'Suivant puis Valider : recommencer');
  // Suivant deux fois (Recommencer, puis Revenir en bouclant) : Valider recule d'une étape, sans rien changer.
  assert.equal(play([...summary, NEXT, NEXT, CONFIRM], only), 'size', 'Suivant ×2 puis Valider : revenir');
  // Précédent : Revenir.
  assert.equal(play([...summary, PREVIOUS, CONFIRM], only), 'size', 'Précédent puis Valider : revenir');
  // Le curseur boucle : Précédent puis Suivant ramène sur Enregistrer.
  assert.equal(play([...summary, PREVIOUS, NEXT, CONFIRM], only), 'aucune', 'Précédent puis Suivant : enregistrer');
});

test('assistant : un écran resté sans rôle, la question « Noir » ou « Laisser à Windows », aux quatre boutons aussi', { skip, timeout: 290_000 }, () => {
  // Playfield et fronton gardés, ni DMD ni topper (dernier choix : aucun écran) : deux écrans restent libres.
  const free = [CONFIRM, CONFIRM, CONFIRM, PREVIOUS, CONFIRM, PREVIOUS, CONFIRM];
  assert.equal(play(free), 'unused', 'la question se pose');
  assert.equal(play([...free, NEXT, CONFIRM]), 'orient', 'la réponse validée : l’étape suivante');
  assert.equal(play([...free, CONFIRM, BACK]), 'unused', 'Retour : de l’orientation à la question');
  assert.equal(play([...free, BACK]), 'assign', 'Retour : de la question au dernier rôle d’écran');
});
