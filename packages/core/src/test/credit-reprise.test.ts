import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test, type TestContext } from 'node:test';
import { coinButton, sdlScancode, vpxInputSettings } from '../buttons';
import { BUTTONS_BACKUP_FILE, loadButtonsBackup, saveButtonsBackup } from '../buttons-backup';
import type { CabinetConfiguration, CabinetSet } from '../configurations';
import { carryCoins, COIN_LAYOUT, COINS_CHANGED_AT, headsetCoin } from '../credit-reprise';
import { futurePinballJoystickKeys } from '../futurepinball-keys';
import { IniDocument } from '../ini';
import { defaultControllerSetting, vpxHeadsetInput, vpxMappingsFor } from '../manettes';
import type { Cabinet, CabinetButtons } from '../model';
import { CABINET_COINS_BACKUP, CABINET_FILE, loadCabinetSet, saveCabinetSet } from '../store';

// Une borne réglée avant le « crédit plein » garde chaque touche sur la pièce de VPX qu'elle envoyait :
// « Crédit » (Credit1 d'alors) se range sous « 1/2 crédit », qui envoie Credit1.

const AVANT = '2026-11-20T10:00:00.000Z';
const APRES = '2026-12-01T10:00:00.000Z';
const NEUVE = COINS_CHANGED_AT + 3600_000;
const ANCIENNE = COINS_CHANGED_AT - 86_400_000;

const BASE: CabinetButtons = { leftFlipper: 'KeyA', rightFlipper: 'KeyS', start: 'Digit2', exit: 'KeyQ', plunger: 'KeyW' };
const JOY = (n: number) => `SDLJoy_03004c80fafa0000f700000000000000_1;${n}`;

const configuration = (id: string, buttons: CabinetButtons | undefined, updatedAt: string) =>
  ({ id, name: id, version: 1, updatedAt, ...(buttons && { buttons }) }) as unknown as CabinetConfiguration;
const ensemble = (...configurations: CabinetConfiguration[]): CabinetSet => ({ version: 2, configurations, active: configurations[0]!.id, updatedAt: APRES });
const boutons = (set: CabinetSet, i = 0) => set.configurations[i]!.buttons!;

function dossier(t: TestContext, set: unknown): string {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-monnayeurs-'));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  fs.writeFileSync(path.join(home, CABINET_FILE), JSON.stringify(set));
  return home;
}

const valeur = (keys: CabinetButtons, action: string, ini = '[Input]\n', written: Record<string, string> = {}) =>
  vpxInputSettings(keys, IniDocument.parse(ini), written).settings.find((s) => s.key === `Mapping.${action}`)?.value;

test('reprise : la touche du « Crédit » d’avant reste sur Credit1 de VPX', () => {
  const repris = carryCoins(ensemble(configuration('borne', { ...BASE, credit: 'Digit3' }, AVANT)), NEUVE);
  assert.equal(boutons(repris).credit2, 'Digit3');
  assert.equal(boutons(repris).credit, undefined);
  assert.equal(coinButton(boutons(repris)), 'credit2', 'les aides citent la touche qui paie');
  assert.equal(valeur(boutons(repris), 'Credit1'), `Key;${sdlScancode('Digit3')}`);
  assert.equal(valeur(boutons(repris), 'Credit2'), 'Key;0', 'la même touche n’insère pas deux pièces');
  assert.equal(repris.coinsCarried, true);
});

test('reprise : deux monnayeurs d’avant, ou le deuxième seul, gardent chacun leur pièce', () => {
  const deux = carryCoins(ensemble(configuration('borne', { ...BASE, credit: 'Digit3', credit2: 'KeyU' }, AVANT)), NEUVE);
  assert.equal(valeur(boutons(deux), 'Credit1'), `Key;${sdlScancode('Digit3')}`);
  assert.equal(valeur(boutons(deux), 'Credit2'), `Key;${sdlScancode('KeyU')}`);
  const seul = carryCoins(ensemble(configuration('borne', { ...BASE, credit2: 'KeyU' }, AVANT)), NEUVE);
  assert.equal(valeur(boutons(seul), 'Credit2'), `Key;${sdlScancode('KeyU')}`);
  assert.equal(boutons(seul).credit2, undefined);
});

test('reprise : une borne ancienne réenregistrée depuis est reprise aussi, sauf un « 1/2 crédit » seul posé depuis', () => {
  // Une configuration plus ancienne, ou le dossier des données, disent que la borne existait.
  const parConfiguration = carryCoins(ensemble(configuration('borne', { ...BASE, credit: JOY(3) }, APRES), configuration('bureau', undefined, AVANT)), NEUVE);
  assert.equal(boutons(parConfiguration).credit2, JOY(3));
  const parDossier = carryCoins(ensemble(configuration('borne', { ...BASE, credit: JOY(3) }, APRES)), ANCIENNE);
  assert.equal(boutons(parDossier).credit2, JOY(3));
  // Pièce déplacée sur le deuxième bouton après la mise à jour pour la retrouver : elle y reste.
  const contourne = carryCoins(ensemble(configuration('borne', { ...BASE, credit2: JOY(3) }, APRES)), ANCIENNE);
  assert.equal(boutons(contourne).credit2, JOY(3));
  assert.equal(boutons(contourne).credit, undefined);
});

test('reprise : une borne réglée avec le menu actuel ne bouge pas', () => {
  const neuve = carryCoins(ensemble(configuration('borne', { ...BASE, credit: 'Digit5' }, APRES)), NEUVE);
  assert.equal(boutons(neuve).credit, 'Digit5');
  assert.equal(neuve.coinsCarried, undefined);
  assert.equal(neuve.coinLayout, COIN_LAYOUT);
});

test('reprise : faite une seule fois, ancien cabinet.json gardé, configurations de la corbeille comprises', (t) => {
  const avant = { ...ensemble(configuration('borne', { ...BASE, credit: 'Digit3' }, AVANT)), trash: [{ ...configuration('vieille', { ...BASE, credit: 'Digit4' }, AVANT), deletedAt: AVANT }] };
  const home = dossier(t, avant);
  const lu = loadCabinetSet(home)!;
  assert.equal(boutons(lu).credit2, 'Digit3');
  assert.equal(lu.trash![0]!.buttons!.credit2, 'Digit4');
  assert.equal(boutons(JSON.parse(fs.readFileSync(path.join(home, CABINET_COINS_BACKUP), 'utf8')) as CabinetSet).credit, 'Digit3');
  assert.deepEqual(loadCabinetSet(home)!.configurations, lu.configurations, 'relu : rien ne s’échange de nouveau');
  saveCabinetSet(home, lu);
  assert.equal(boutons(loadCabinetSet(home)!).credit2, 'Digit3');
});

test('reprise : le cabinet.json d’avant les configurations est repris, une borne neuve est seulement marquée', (t) => {
  const v1 = dossier(t, { version: 1, updatedAt: AVANT, buttons: { ...BASE, credit: 'Digit3' } });
  assert.equal(boutons(loadCabinetSet(v1)!).credit2, 'Digit3');
  // Dossier créé maintenant (après le changement) : réglé avec le menu actuel.
  const neuf = dossier(t, ensemble(configuration('borne', { ...BASE, credit: 'Digit5' }, new Date().toISOString())));
  assert.equal(boutons(loadCabinetSet(neuf)!).credit, 'Digit5');
  assert.ok(!fs.existsSync(path.join(neuf, CABINET_COINS_BACKUP)));
});

test('reprise : [Input] écrit par les versions fautives revient sur la pièce d’avant', () => {
  const repris = boutons(carryCoins(ensemble(configuration('borne', { ...BASE, credit: JOY(3) }, AVANT)), NEUVE));
  const fautif = { 'Input.Mapping.Credit1': 'Key;0', 'Input.Mapping.Credit2': `${JOY(3)} | Key;34` };
  const ini = `[Input]\nMapping.Credit1 = ${fautif['Input.Mapping.Credit1']}\nMapping.Credit2 = ${fautif['Input.Mapping.Credit2']}\n`;
  assert.equal(valeur(repris, 'Credit1', ini, fautif), `${JOY(3)} | Key;34`);
  assert.equal(valeur(repris, 'Credit2', ini, fautif), 'Key;0');
});

test('reprise : le relevé gardé avant une remise aux touches par défaut se rétablit sur les mêmes pièces', (t) => {
  const home = dossier(t, ensemble(configuration('borne', { ...BASE, credit: 'Digit3' }, AVANT)));
  const ancien = { configuration: 'borne', at: AVANT, buttons: { ...BASE, credit: 'Digit6' } };
  fs.writeFileSync(path.join(home, BUTTONS_BACKUP_FILE), JSON.stringify(ancien));
  assert.equal(loadButtonsBackup(home, 'borne')!.buttons!.credit2, 'Digit6');
  saveButtonsBackup(home, { ...configuration('borne', { ...BASE, credit: 'Digit7' }, APRES) } as Cabinet & { id: string });
  assert.equal(loadButtonsBackup(home, 'borne')!.buttons!.credit, 'Digit7', 'gardé par cette version : tel quel');
});

test('reprise : le bouton « Crédit » du casque garde sa pièce sur une borne reprise', () => {
  const touch = defaultControllerSetting('touch');
  const repris = carryCoins(ensemble(configuration('borne', { ...BASE, credit: 'Digit3' }, AVANT)), NEUVE);
  assert.equal(headsetCoin(repris), 'Credit1');
  assert.equal(headsetCoin(undefined), 'Credit2');
  const piece = vpxMappingsFor(touch).Credit2!;
  assert.deepEqual(vpxMappingsFor(touch, 'Credit1').Credit1, piece);
  // Partie préparée par une version fautive : la liaison quitte Credit2 pour Credit1.
  const settings = vpxHeadsetInput(`[Input]\nMapping.Credit2 = Key;33 | ${piece[0]}\n`, touch, 'Credit1');
  assert.equal(settings.find((s) => s.key === 'Mapping.Credit2')?.value, 'Key;33');
  assert.match(settings.find((s) => s.key === 'Mapping.Credit1')!.value, /OpenXR/);
});

test('reprise : dans un jeu au clavier, chaque monnayeur de la borne insère la pièce', () => {
  const source = { buttons: { ...BASE, credit: JOY(1), credit2: JOY(2) } };
  const keys = futurePinballJoystickKeys(source, () => undefined);
  assert.deepEqual(keys.get(JOY(1)), ['Digit5']);
  assert.deepEqual(keys.get(JOY(2)), ['Digit5']);
});
