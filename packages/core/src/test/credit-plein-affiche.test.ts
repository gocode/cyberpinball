import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ADVANCED_BUTTONS, BUTTONS, buttonInfo, buttonKeys, DEFAULT_BUTTONS, sdlScancode, vpxInputSettings } from '../buttons';
import { IniDocument } from '../ini';
import { setLanguage } from '../i18n';
import type { CabinetButtons } from '../model';

// Le bouton affiché d'office donne le crédit plein (Credit2 de VPX) ; la petite pièce (Credit1, souvent
// un demi-crédit selon le tarif de la table) est dans les boutons avancés.

const BASE: CabinetButtons = { leftFlipper: 'KeyA', rightFlipper: 'KeyS', start: 'Digit2', exit: 'KeyQ', plunger: 'KeyW' };
const valeur = (keys: CabinetButtons, action: string) =>
  vpxInputSettings(keys, IniDocument.parse('[Input]\n'), {}).settings.find((s) => s.key === `Mapping.${action}`)?.value;

test('crédit plein : le bouton affiché d’office envoie Credit2, la petite pièce est avancée et envoie Credit1', () => {
  assert.deepEqual(buttonInfo('credit').vpx, ['Credit2']);
  assert.ok(!buttonInfo('credit').advanced);
  assert.equal(DEFAULT_BUTTONS.credit, 'Digit5');
  assert.deepEqual(buttonInfo('credit2').vpx, ['Credit1']);
  assert.ok(ADVANCED_BUTTONS.some((b) => b.id === 'credit2'));
  assert.equal(DEFAULT_BUTTONS.credit2, undefined, 'la petite pièce n’a pas de touche d’office');
});

test('crédit plein : une borne par défaut met le crédit plein sur 5 et laisse la petite pièce sans touche', () => {
  assert.equal(valeur({ ...DEFAULT_BUTTONS }, 'Credit2'), `Key;${sdlScancode('Digit5')}`);
  assert.equal(valeur({ ...DEFAULT_BUTTONS }, 'Credit1'), 'Key;0', 'une valeur vide rendrait la touche 5 à VPX');
  const avec = { ...DEFAULT_BUTTONS, credit2: 'KeyU' };
  assert.equal(valeur(avec, 'Credit1'), `Key;${sdlScancode('KeyU')}`);
});

test('crédit plein : un cabinet.json existant garde ses touches', () => {
  const ancien: CabinetButtons = { ...BASE, credit: 'Digit3', credit2: 'KeyU' };
  assert.deepEqual(buttonKeys(ancien), ancien);
});

test('crédit plein : libellés et aides traduits, avec la mise en garde sur le tarif des tables', () => {
  for (const id of ['credit', 'credit2'] as const) {
    const b = BUTTONS.find((x) => x.id === id)!;
    setLanguage('fr');
    const fr = [b.label, b.how ?? ''];
    setLanguage('en');
    const en = [b.label, b.how ?? ''];
    setLanguage('fr');
    assert.notDeepEqual(en, fr, `${id} traduit`);
    assert.match(fr[1]!, /tarif de la table/, id);
  }
});
