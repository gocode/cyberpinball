// Étape « Essai et noms des boutons » (app/src/button-test.ts) : chaque entrée de la carte est une case
// qui s'allume et compte les appuis. Les boutons essayés sont aussi ceux qui naviguent : un appui court
// n'est qu'un essai ; un bouton tenu 2 s ouvre son menu (son nom) ; Start tenu 4 s enregistre et quitte,
// Exit tenu 4 s quitte sans enregistrer. Demandes du 28 et du 29/11/2026.

import assert from 'node:assert/strict';
import * as path from 'node:path';
import { afterEach, test } from 'node:test';
import { setButtonNames } from '../button-names';
import { REPO_ROOT } from './i18n-scan';

interface Pin {
  id: string;
  group: string;
  title: string;
  sub: string;
  roles: string;
  count: number;
  state: string;
  target: boolean;
  hold?: { fill: number; label: string; leaving: boolean };
  act: { type: string; index: number };
}
interface Step {
  names: Record<string, string>;
  text: string;
  mode: string;
  stage: string;
  target?: string;
  option: number;
  done?: string;
  hold?: { code: string; at: number; role: string };
  counts: Map<string, number>;
  down: Set<string>;
  pins: { code: string; group: string; short: string }[];
}
type Keys = { previous: boolean; next: boolean; confirm: boolean; back: boolean };
type Outcome = 'stay' | 'save' | 'quit';
const test_ = require(path.join(REPO_ROOT, 'app', 'dist', 'button-test.js')) as {
  HOLD_MENU_MS: number;
  HOLD_LEAVE_MS: number;
  HOLD_SHOWN_MS: number;
  CHOICE_ROWS: number;
  startButtonTest(names: Record<string, string> | undefined, devices: unknown[], buttons: Record<string, string> | undefined, navigation: Record<string, string> | undefined): Step;
  buttonTestKey(step: Step, keys: Keys, code: string, repeat: boolean, now: number, typed?: string): Outcome;
  buttonTestUp(step: Step, code: string, now: number): void;
  buttonTestClick(step: Step, what: { row: number } | { action: string }, now?: number): Outcome;
  buttonTestTick(step: Step, now: number): 'none' | 'changed' | 'save' | 'quit';
  testedCount(step: Step): { tested: number; total: number };
  namesToSave(step: Step): Record<string, string>;
  buttonTestView(step: Step, save: string, keys: { confirm: string }, now?: number): { name: string; keyboard: boolean; pins: Pin[]; buttons?: { label: string; selected: boolean }[]; actions?: { id: string; keys: string; selected: boolean }[]; step: string; hint: string };
};

const DEVICE = { id: 'SDLJoy_03000000fa190000ed00000000000000_1', name: 'Pinscape Controller', buttons: 3, axes: 2, hats: 1 };
const code = (n: number) => `${DEVICE.id};${n}`;
const NONE: Keys = { previous: false, next: false, confirm: false, back: false };
const START: Keys = { ...NONE, confirm: true };
const EXIT: Keys = { ...NONE, back: true };
const view = (step: Step, now = 0) => test_.buttonTestView(step, 'Enregistrer', { confirm: '1' }, now);

/** Ouvre le menu d'un bouton comme à la souris : un clic sur sa case. */
const openMenu = (step: Step, c: string) => {
  const row = step.pins.findIndex((p) => p.code === c);
  assert.ok(row >= 0, `case de ${c}`);
  test_.buttonTestClick(step, { row });
  assert.equal(step.mode, 'choose');
  assert.equal(step.target, c);
};

afterEach(() => setButtonNames({}));

test('essai : une case par bouton et par direction de croix de la carte, muettes au départ', () => {
  const step = test_.startButtonTest(undefined, [DEVICE], undefined, undefined);
  assert.equal(step.pins.length, 3 + 4);
  assert.ok(step.pins.every((p) => p.group === 'Pinscape Controller'));
  assert.deepEqual(test_.testedCount(step), { tested: 0, total: 7 });
  assert.ok(view(step).pins.every((p) => p.state === 'idle' && p.count === 0));
});

test('essai : un appui allume la case et la compte, le relâchement l’éteint, une touche tenue ne recompte pas', () => {
  const step = test_.startButtonTest(undefined, [DEVICE], undefined, undefined);
  test_.buttonTestKey(step, NONE, code(1), false, 0);
  assert.equal(view(step).pins.find((p) => p.id === code(1))!.state, 'lit');
  test_.buttonTestKey(step, NONE, code(1), true, 0);
  assert.equal(step.counts.get(code(1)), 1);
  test_.buttonTestUp(step, code(1), 10);
  test_.buttonTestKey(step, NONE, code(1), false, 20);
  assert.equal(step.counts.get(code(1)), 2);
  test_.buttonTestUp(step, code(1), 30);
  assert.equal(view(step).pins.find((p) => p.id === code(1))!.state, 'last');
  test_.buttonTestKey(step, NONE, code(2), false, 40);
  test_.buttonTestUp(step, code(2), 50);
  assert.equal(view(step).pins.find((p) => p.id === code(1))!.state, 'tested');
  assert.deepEqual(test_.testedCount(step), { tested: 2, total: 7 });
});

test('essai : une touche du clavier inconnue de la carte reçoit sa case, les boutons déjà nommés ou réglés aussi', () => {
  const step = test_.startButtonTest({ KeyN: 'Bouton vert dessous' }, [], { leftFlipper: 'ShiftLeft' }, undefined);
  assert.deepEqual(step.pins.map((p) => p.code).sort(), ['KeyN', 'ShiftLeft']);
  assert.ok(step.pins.every((p) => p.group === 'Clavier'));
  assert.match(view(step).step, /0 sur 2/);
  test_.buttonTestKey(step, NONE, 'KeyQ', false, 0);
  assert.ok(step.pins.some((p) => p.code === 'KeyQ'));
  const shift = view(step).pins.find((p) => p.id === 'ShiftLeft')!;
  assert.match(shift.roles, /Jeu : /);
  assert.equal(view(step).pins.find((p) => p.id === 'KeyN')!.title, 'Bouton vert dessous');
});

test('gestes : un appui court de Start, d’Exit ou d’un flipper n’est qu’un essai', () => {
  const step = test_.startButtonTest(undefined, [DEVICE], undefined, undefined);
  for (const [keys, c] of [[START, 'Digit1'], [EXIT, 'Escape'], [{ ...NONE, next: true }, 'ShiftRight']] as const) {
    assert.equal(test_.buttonTestKey(step, keys, c, false, 0), 'stay');
    assert.equal(test_.buttonTestTick(step, 100), 'none', 'rien à montrer tout de suite');
    test_.buttonTestUp(step, c, test_.HOLD_MENU_MS - 1);
    assert.equal(step.mode, 'test', `${c} relâché avant 2 s`);
    assert.equal(step.counts.get(c), 1, `${c} est compté comme essai`);
  }
});

test('gestes : un bouton tenu 2 s ouvre son menu, et sa répétition ne fait pas défiler le menu', () => {
  const step = test_.startButtonTest(undefined, [DEVICE], undefined, undefined);
  test_.buttonTestKey(step, { ...NONE, next: true }, 'ShiftRight', false, 1000);
  // La case se remplit pendant le maintien.
  assert.equal(test_.buttonTestTick(step, 1000 + test_.HOLD_SHOWN_MS), 'changed');
  const filling = view(step, 1000 + test_.HOLD_MENU_MS / 2).pins.find((p) => p.id === 'ShiftRight')!;
  assert.ok(filling.hold && filling.hold.fill > 0.4 && filling.hold.fill < 0.6 && !filling.hold.leaving);
  assert.match(view(step, 1000 + test_.HOLD_MENU_MS / 2).step, /son menu/);
  assert.equal(test_.buttonTestTick(step, 1000 + test_.HOLD_MENU_MS), 'changed');
  assert.equal(step.mode, 'choose');
  assert.equal(step.target, 'ShiftRight');
  // Le flipper toujours tenu : sa répétition est ignorée jusqu'au relâchement.
  test_.buttonTestKey(step, { ...NONE, next: true }, 'ShiftRight', true, 3100);
  test_.buttonTestKey(step, { ...NONE, next: true }, 'ShiftRight', false, 3200);
  assert.equal(step.option, 0);
  test_.buttonTestUp(step, 'ShiftRight', 3300);
  assert.equal(step.mode, 'choose', 'le relâchement laisse le menu ouvert');
  test_.buttonTestKey(step, { ...NONE, next: true }, 'ShiftRight', false, 3400);
  assert.equal(step.option, 1, 'appuyé de nouveau, il descend dans le menu');
});

test('gestes : Start tenu 4 s enregistre et quitte, relâché entre 2 et 4 s ouvre son menu', () => {
  const step = test_.startButtonTest(undefined, [DEVICE], undefined, undefined);
  test_.buttonTestKey(step, START, 'Digit1', false, 0);
  assert.equal(test_.buttonTestTick(step, 2500), 'changed');
  assert.equal(step.mode, 'test', 'Start ne quitte pas l’essai à 2 s');
  const pin = view(step, 2500).pins.find((p) => p.id === 'Digit1')!;
  assert.equal(pin.hold?.leaving, true);
  assert.match(pin.hold!.label, /Enregistrer/);
  assert.match(view(step, 2500).step, /enregistrer et quitter/);
  test_.buttonTestUp(step, 'Digit1', 3000);
  assert.equal(step.mode, 'choose');
  assert.equal(step.target, 'Digit1');
  // Revenir à l'essai, puis tenir Start jusqu'au bout.
  test_.buttonTestKey(step, EXIT, 'Escape', false, 4000);
  test_.buttonTestUp(step, 'Escape', 4100);
  assert.equal(step.mode, 'test');
  test_.buttonTestKey(step, START, 'Digit1', false, 10_000);
  assert.equal(test_.buttonTestTick(step, 10_000 + test_.HOLD_LEAVE_MS - 1), 'changed');
  assert.equal(test_.buttonTestTick(step, 10_000 + test_.HOLD_LEAVE_MS), 'save');
  assert.equal(test_.buttonTestTick(step, 10_000 + test_.HOLD_LEAVE_MS + 100), 'none', 'une seule fois');
  test_.buttonTestUp(step, 'Digit1', 15_000);
  assert.equal(step.mode, 'test', 'le relâchement après l’enregistrement n’ouvre rien');
});

test('gestes : Exit tenu 4 s quitte sans enregistrer', () => {
  const step = test_.startButtonTest(undefined, [DEVICE], undefined, undefined);
  test_.buttonTestKey(step, EXIT, 'Escape', false, 0);
  const pin = view(step, 3000).pins.find((p) => p.id === 'Escape')!;
  assert.match(pin.hold!.label, /Quitter/);
  assert.match(view(step, 3000).step, /sans enregistrer/);
  assert.equal(test_.buttonTestTick(step, test_.HOLD_LEAVE_MS), 'quit');
});

test('gestes : un clic sur une case ouvre son menu, « Enregistrer » se clique, sans jamais être en surbrillance', () => {
  const step = test_.startButtonTest(undefined, [DEVICE], undefined, undefined);
  const actions = view(step).actions!;
  assert.deepEqual(actions.map((a) => a.id), ['save']);
  assert.equal(actions[0]!.selected, false);
  assert.match(actions[0]!.keys, /1 maintenu 4 s/);
  assert.ok(view(step).pins.every((p, index) => p.act.index === index));
  openMenu(step, code(2));
  assert.equal(view(step).actions, undefined, 'dans un menu, rien d’autre que ses choix');
  assert.equal(test_.buttonTestClick(step, { action: 'save' }), 'save');
});

test('noms : le menu d’un bouton propose un nom prêt, choisi aux flippers et à Start', () => {
  const step = test_.startButtonTest(undefined, [DEVICE], undefined, undefined);
  test_.buttonTestKey(step, NONE, code(2), false, 0);
  test_.buttonTestTick(step, test_.HOLD_MENU_MS);
  assert.equal(step.target, code(2));
  assert.equal(view(step).pins.length, 0, 'les choix prennent la place des cases');
  // Départ : nom prêt, repère et place, écrire, revenir à l'essai (le dernier choix revient toujours).
  const root = view(step).buttons!;
  assert.equal(root.length, 4);
  assert.match(root[root.length - 1]!.label, /Revenir/);
  test_.buttonTestKey(step, START, 'Digit1', false, 2100);
  assert.equal(step.stage, 'ready');
  // Flipper droit : un cran plus loin que « Flipper gauche ».
  test_.buttonTestKey(step, { ...NONE, next: true }, 'ShiftRight', false, 2200);
  assert.equal(view(step).buttons![1]!.selected, true);
  test_.buttonTestKey(step, START, 'Digit1', false, 2300);
  assert.equal(step.mode, 'test');
  assert.equal(step.names[code(2)], 'Flipper droit');
  assert.match(step.done!, /Flipper droit/);
  assert.equal(view(step).pins.find((p) => p.id === code(2))!.title, 'Flipper droit');
  assert.match(view(step).pins.find((p) => p.id === code(2))!.sub, /3/, 'le numéro d’origine reste dessous');
});

test('noms : un repère puis une place composent « Bouton rouge devant » ; un nom pris passe à l’autre bouton', () => {
  const step = test_.startButtonTest({ [code(0)]: 'Bouton rouge devant' }, [DEVICE], undefined, undefined);
  openMenu(step, code(1));
  test_.buttonTestClick(step, { row: 1 });
  assert.equal(step.stage, 'marker');
  test_.buttonTestClick(step, { row: 0 });
  assert.equal(step.stage, 'position');
  test_.buttonTestClick(step, { row: 0 });
  assert.equal(step.names[code(1)], 'Bouton rouge devant');
  assert.equal(step.names[code(0)], undefined, 'le premier bouton perd ce nom');
  assert.deepEqual(test_.namesToSave(step), { [code(1)]: 'Bouton rouge devant' });
});

test('noms : retirer un nom, revenir d’un niveau avec Exit, revenir à l’essai par la dernière ligne', () => {
  const step = test_.startButtonTest({ [code(0)]: 'Flipper gauche' }, [DEVICE], undefined, undefined);
  openMenu(step, code(0));
  // Un bouton nommé propose de retirer son nom.
  assert.equal(view(step).buttons!.length, 5);
  test_.buttonTestClick(step, { row: 3 });
  assert.deepEqual(test_.namesToSave(step), {});
  assert.match(step.done!, /plus de nom/);
  // Exit remonte : des places au repère, puis au départ, puis à l'essai.
  openMenu(step, code(1));
  test_.buttonTestClick(step, { row: 1 });
  test_.buttonTestKey(step, EXIT, 'Escape', false, 6);
  assert.equal(step.stage, 'root');
  test_.buttonTestKey(step, EXIT, 'Escape', false, 7);
  assert.equal(step.mode, 'test');
  assert.deepEqual(test_.namesToSave(step), {}, 'rien n’a été nommé');
  // La dernière ligne du départ revient aussi à l'essai, aux flippers et à Start.
  openMenu(step, code(1));
  test_.buttonTestKey(step, { ...NONE, previous: true }, 'ShiftLeft', false, 8);
  test_.buttonTestKey(step, START, 'Digit1', false, 9);
  assert.equal(step.mode, 'test');
});

test('noms : la liste des noms prêts ne montre que quelques lignes autour du choix, et un clic vise la bonne', () => {
  const step = test_.startButtonTest(undefined, [DEVICE], undefined, undefined);
  openMenu(step, code(0));
  test_.buttonTestClick(step, { row: 0 });
  assert.equal(step.stage, 'ready');
  const rows = () => view(step).buttons as { label: string; selected: boolean; act: { index: number } }[];
  assert.equal(rows().length, test_.CHOICE_ROWS);
  assert.equal(rows()[0]!.act.index, 0);
  // Le choix descend : la fenêtre le suit, et le choix reste toujours dans ce qui est montré.
  for (let i = 0; i < 12; i++) {
    test_.buttonTestKey(step, { ...NONE, next: true }, 'ShiftRight', false, 10 + i);
    assert.equal(rows().filter((r) => r.selected).length, 1, `choix ${step.option}`);
  }
  assert.match(view(step).name, /sur/, 'où l’on en est dans la liste');
  // Un clic sur une ligne montrée choisit cette ligne, pas celle de même rang dans la liste entière.
  const shown = rows()[1]!;
  test_.buttonTestClick(step, { row: shown.act.index });
  assert.equal(step.names[code(0)], shown.label);
});

test('noms : un nom à soi s’écrit aux flippers et à Start, ou à la souris, avec « Valider » au bout', () => {
  const step = test_.startButtonTest(undefined, [DEVICE], undefined, undefined);
  openMenu(step, code(2));
  test_.buttonTestClick(step, { row: 2 });
  assert.equal(step.stage, 'text');
  const keys = () => view(step).buttons as { label: string; selected: boolean }[];
  assert.equal(view(step).keyboard, true);
  assert.equal(keys()[0]!.label, 'A', 'la première lettre est une majuscule');
  assert.match(view(step).name, /Nom/);
  // À la souris : la majuscule, puis la touche suivante en minuscule.
  test_.buttonTestClick(step, { row: 0 });
  assert.equal(step.text, 'A');
  assert.equal(keys()[0]!.label, 'a');
  // Aux flippers : le droit avance, Start écrit.
  test_.buttonTestKey(step, { ...NONE, next: true }, 'ShiftRight', false, 4);
  test_.buttonTestKey(step, START, 'Digit1', false, 5);
  assert.equal(step.text, 'Ab');
  // Le flipper gauche, depuis le début de la liste, arrive sur « Valider » ; il valide.
  test_.buttonTestClick(step, { row: 0 });
  assert.equal(step.text, 'Aba');
  test_.buttonTestKey(step, { ...NONE, previous: true }, 'ShiftLeft', false, 7);
  assert.equal(keys().filter((k) => k.selected).length, 1);
  assert.equal(keys()[keys().length - 1]!.selected, true);
  assert.match(keys()[keys().length - 1]!.label, /Valider/);
  test_.buttonTestKey(step, START, 'Digit1', false, 8);
  assert.equal(step.mode, 'test');
  assert.equal(step.names[code(2)], 'Aba');
  assert.equal(step.text, '', 'la saisie est remise à zéro');
});

test('noms : au clavier, la lettre tapée s’écrit, Retour arrière efface, Entrée valide, sans compter comme essai', () => {
  const step = test_.startButtonTest({ [code(1)]: 'Flipper gauche' }, [DEVICE], undefined, undefined);
  const pins = step.pins.length;
  openMenu(step, code(1));
  test_.buttonTestClick(step, { row: 2 });
  assert.equal(step.text, 'Flipper gauche', 'un bouton déjà nommé se corrige : son nom est repris');
  for (const char of ' à') test_.buttonTestKey(step, NONE, char === ' ' ? 'Space' : 'KeyQ', false, 3, char);
  test_.buttonTestKey(step, NONE, 'Backspace', false, 4);
  test_.buttonTestKey(step, NONE, 'Backspace', false, 5, 'Backspace');
  assert.equal(step.text, 'Flipper gauche');
  // Taper n'ajoute aucune case et ne compte pas comme essai.
  assert.equal(step.pins.length, pins, 'taper n’ajoute aucune case');
  assert.equal(step.counts.has('KeyQ'), false);
  // Une touche sans caractère (F5) n'écrit rien : c'est un appui comme un autre.
  test_.buttonTestKey(step, NONE, 'F5', false, 6, 'F5');
  assert.equal(step.text, 'Flipper gauche');
  // Exit abandonne l'écriture sans rien changer.
  test_.buttonTestKey(step, EXIT, 'Escape', false, 7);
  assert.equal(step.stage, 'root');
  assert.equal(step.names[code(1)], 'Flipper gauche');
  // Un nom neuf, tapé, validé par Entrée ; un nom trop long est coupé à sa limite.
  test_.buttonTestClick(step, { row: 2 });
  for (let i = 0; i < 60; i++) test_.buttonTestKey(step, NONE, 'KeyX', true, 9, 'x');
  assert.equal([...step.text].length, 14 + 26, 'la longueur permise est tenue');
  test_.buttonTestKey(step, NONE, 'Enter', false, 10);
  assert.equal(step.mode, 'test');
  assert.equal([...step.names[code(1)]!].length, 40);
});

test('écran : le titre dit le geste, le fil compte les boutons essayés, rien d’autre à lire en bas', () => {
  const step = test_.startButtonTest(undefined, [DEVICE], undefined, undefined);
  const v = view(step);
  assert.match(v.name, /garde-le appuyé/);
  assert.equal(v.hint, '');
  assert.match(v.step, /0 sur 7|7/);
  test_.buttonTestKey(step, NONE, code(0), false, 0);
  assert.match(view(step).step, /1 sur 7/);
});
