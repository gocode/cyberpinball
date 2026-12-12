// Boutons de Diapason (12/12/2026) : le joueur choisit le bouton de chaque couloir. Invariants : sans
// réglage, rien ne change ; un bouton ne joue qu'un couloir ; un bouton déjà pris s'échange, jamais
// refusé ; Exit reste la pause ; un bouton de volume qui joue un couloir ne règle pas le son.

import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import * as path from 'node:path';
import { assignRhythmButton, buttonKeys, DEFAULT_BUTTONS, parseRhythmButtons, rhythmButtonText, rhythmLayout, rhythmPageButtons, RHYTHM_ROLES, type ButtonsSource, type RhythmButtons } from '..';

const { createReservedButtons } = require(path.join(__dirname, '..', '..', '..', '..', 'app', 'dist', 'boutons-reserves.js'));

/** Une borne sans MagnaSave, avec des boutons de volume sur l'encodeur. */
const { leftMagna: _g, rightMagna: _d, ...SANS_MAGNA } = DEFAULT_BUTTONS;
const VOLUME = { buttons: { ...SANS_MAGNA, volumeDown: 'SDLJoy_03000000790000000600000000000000_1;9', volumeUp: 'SDLJoy_03000000790000000600000000000000_1;10' } };

/** Aucun bouton ne joue deux couloirs, et Exit n'en joue aucun. */
function unique(source: ButtonsSource, chosen?: RhythmButtons): void {
  const codes = RHYTHM_ROLES.flatMap((role) => rhythmLayout(source, chosen)[role]);
  assert.equal(new Set(codes).size, codes.length);
  assert.ok(!codes.includes(buttonKeys(source?.buttons).exit!));
}

test('sans réglage : les boutons de la borne, et la page garde ses noms', () => {
  const layout = rhythmLayout({});
  assert.deepEqual(layout.flipG, [DEFAULT_BUTTONS.leftFlipper]);
  assert.deepEqual(layout.start, [DEFAULT_BUTTONS.start]);
  const { boutons, noms } = rhythmPageButtons({});
  assert.deepEqual(noms, {});
  for (const id of ['leftFlipper', 'rightFlipper', 'leftMagna', 'rightMagna', 'start', 'plunger', 'exit'] as const) assert.equal(boutons[DEFAULT_BUTTONS[id]!], id);
  unique({});
});

test('les boutons de volume jouent les couloirs MagnaSave d’une borne qui n’en a pas', () => {
  assert.deepEqual(rhythmLayout(VOLUME).magnaG, []);
  let chosen = assignRhythmButton(VOLUME, undefined, 'magnaG', 'SDLJoy_03000000790000000600000000000000_1;9');
  chosen = assignRhythmButton(VOLUME, chosen, 'magnaD', 'SDLJoy_03000000790000000600000000000000_1;10');
  assert.deepEqual(chosen, { magnaG: 'volumeDown', magnaD: 'volumeUp' });
  const { boutons, noms } = rhythmPageButtons(VOLUME, chosen);
  assert.equal(boutons['SDLJoy_03000000790000000600000000000000_1;9'], 'leftMagna');
  assert.deepEqual(noms, { magnaG: 'Volume −', magnaD: 'Volume +' });
  // Boutons relevés à nouveau dans l'assistant : le couloir suit le bouton, pas son ancien numéro.
  const again: ButtonsSource = { buttons: { ...VOLUME.buttons, volumeDown: 'SDLJoy_03000000790000000600000000000000_1;4' } };
  assert.deepEqual(rhythmLayout(again, chosen).magnaG, ['SDLJoy_03000000790000000600000000000000_1;4']);
  unique(VOLUME, chosen);
});

test('un bouton déjà pris s’échange ; sans rien à échanger, l’autre couloir n’a plus de bouton', () => {
  const left = DEFAULT_BUTTONS.leftFlipper!;
  const magna = DEFAULT_BUTTONS.leftMagna!;
  const swapped = assignRhythmButton({}, undefined, 'magnaG', left);
  assert.deepEqual([rhythmLayout({}, swapped).magnaG, rhythmLayout({}, swapped).flipG], [[left], [magna]]);
  unique({}, swapped);
  // Échangés dans l'autre sens : les boutons prévus, donc plus rien de réglé.
  assert.equal(assignRhythmButton({}, swapped, 'magnaG', magna), undefined);
  const taken = assignRhythmButton(VOLUME, undefined, 'magnaG', left);
  assert.deepEqual([rhythmLayout(VOLUME, taken).magnaG, rhythmLayout(VOLUME, taken).flipG], [[left], []]);
  assert.equal(rhythmButtonText(VOLUME, rhythmLayout(VOLUME, taken).flipG), '');
});

test('le nudge perd seulement le bouton pris, et une touche hors borne est acceptée', () => {
  const chosen = assignRhythmButton({}, undefined, 'magnaG', DEFAULT_BUTTONS.nudgeCenter!);
  const layout = rhythmLayout({}, chosen);
  assert.ok(layout.nudge.length > 0 && !layout.nudge.includes(DEFAULT_BUTTONS.nudgeCenter!));
  assert.deepEqual(rhythmLayout({}, assignRhythmButton({}, undefined, 'lancer', 'KeyJ')).lancer, ['KeyJ']);
});

test('réglage relu : rôles inconnus et valeurs abîmées oubliés ; Exit ne joue jamais', () => {
  assert.deepEqual(parseRhythmButtons({ magnaG: 'volumeDown', flipG: 4, exit: 'KeyA', autre: 'x' }), { magnaG: 'volumeDown' });
  for (const raw of [undefined, null, 'x', {}, { flipG: '' }]) assert.equal(parseRhythmButtons(raw), undefined);
  unique({}, { flipG: 'exit', flipD: 'leftFlipper' });
});

test('bouton de volume pris par un morceau : muet jusqu’à son relâchement', () => {
  let playing = true;
  const buttons = createReservedButtons(() => playing);
  assert.equal(buttons.free('a', true), false);
  // Le morceau finit, la note encore tenue.
  playing = false;
  assert.equal(buttons.free('a', true), false);
  assert.equal(buttons.free('a', false), false);
  assert.equal(buttons.free('a', true), true, 'l’appui suivant règle le son');
});
