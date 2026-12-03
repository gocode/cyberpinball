import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ADVANCED_BUTTONS, BUTTONS, buttonInfo, buttonKeys, buttonProblems, COIN_BUTTONS, DEFAULT_BUTTONS, sdlScancode, vpxInputSettings } from '../buttons';
import { IniDocument } from '../ini';
import { setLanguage } from '../i18n';
import { defaultControllerSetting, VPX_HEADSET_MAPPINGS, vpxMappingsFor } from '../manettes';
import type { CabinetButtons } from '../model';

// Le monnayeur principal envoie Credit1 de VPX (AddCreditKey, touche 5 de VPX et de PinUP Popper) : la seule
// pièce que toutes les tables lisent. Du 30/11 au 03/12/2026, il envoyait Credit2 : les tables originales qui
// n'écoutent qu'AddCreditKey refusaient la pièce, et les ROM la payaient au tarif de leur deuxième
// monnayeur (4, 2 ou 1 1/4 crédit, ou rien). Borne YZ2Z-DTN5, 02/12/2026.

const BASE: CabinetButtons = { leftFlipper: 'KeyA', rightFlipper: 'KeyS', start: 'Digit2', exit: 'KeyQ', plunger: 'KeyW' };
const valeur = (keys: CabinetButtons, action: string) =>
  vpxInputSettings(keys, IniDocument.parse('[Input]\n'), {}).settings.find((s) => s.key === `Mapping.${action}`)?.value;

test('monnayeur principal : le bouton affiché d’office envoie Credit1, les autres monnayeurs sont avancés', () => {
  assert.deepEqual(buttonInfo('credit').vpx, ['Credit1']);
  assert.ok(!buttonInfo('credit').advanced);
  assert.equal(DEFAULT_BUTTONS.credit, 'Digit5');
  assert.deepEqual(['credit2', 'credit3', 'credit4'].map((id) => buttonInfo(id as 'credit2').vpx), [['Credit2'], ['Credit3'], ['Credit4']]);
  for (const id of ['credit2', 'credit3', 'credit4']) assert.ok(ADVANCED_BUTTONS.some((b) => b.id === id), id);
  assert.equal(DEFAULT_BUTTONS.credit2, undefined, 'le deuxième monnayeur n’a pas de touche d’office');
});

test('monnayeur principal : aucun monnayeur ne se nomme par un prix, à l’écran comme dans les messages', () => {
  setLanguage('fr');
  assert.deepEqual(COIN_BUTTONS.map((id) => buttonInfo(id).label), ['Crédit', 'Monnayeur 2', 'Monnayeur 3', 'Monnayeur 4']);
  assert.doesNotMatch(buttonProblems(BASE).join(' '), /1\/2|1 crédit|Petite pièce/);
  setLanguage('en');
  assert.deepEqual(COIN_BUTTONS.map((id) => buttonInfo(id).label), ['Coin', 'Coin slot 2', 'Coin slot 3', 'Coin slot 4']);
  setLanguage('fr');
});

test('monnayeur principal : une borne par défaut met la pièce sur 5 (Credit1) et laisse Credit2 sans touche', () => {
  assert.equal(valeur({ ...DEFAULT_BUTTONS }, 'Credit1'), `Key;${sdlScancode('Digit5')}`);
  assert.equal(valeur({ ...DEFAULT_BUTTONS }, 'Credit2'), 'Key;0', 'une valeur vide rendrait la touche 4 à VPX');
  assert.equal(valeur({ ...DEFAULT_BUTTONS, credit2: 'KeyU' }, 'Credit2'), `Key;${sdlScancode('KeyU')}`);
  assert.deepEqual(buttonKeys({ ...BASE, credit: 'Digit3', credit2: 'KeyU' }), { ...BASE, credit: 'Digit3', credit2: 'KeyU' });
});

test('monnayeur principal : le bouton Crédit des manettes du casque envoie Credit1', () => {
  assert.ok(VPX_HEADSET_MAPPINGS.Credit1?.length, 'Credit1 lié');
  assert.equal(VPX_HEADSET_MAPPINGS.Credit2, undefined);
  assert.deepEqual(vpxMappingsFor(defaultControllerSetting('touch')).Credit1, VPX_HEADSET_MAPPINGS.Credit1);
});

test('monnayeur principal : libellés et aides traduits, avec le tarif des tables', () => {
  for (const id of ['credit', 'credit2'] as const) {
    const b = BUTTONS.find((x) => x.id === id)!;
    setLanguage('fr');
    const fr = [b.label, b.how ?? ''];
    setLanguage('en');
    const en = [b.label, b.how ?? ''];
    setLanguage('fr');
    assert.notDeepEqual(en, fr, `${id} traduit`);
    assert.match(fr[1]!, /tarif/, id);
  }
});
