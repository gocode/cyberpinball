import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test, type TestContext } from 'node:test';
import { coinButton, sdlScancode, vpxInputSettings } from '../buttons';
import { BUTTONS_BACKUP_FILE, loadButtonsBackup, saveButtonsBackup } from '../buttons-backup';
import type { CabinetConfiguration, CabinetSet } from '../configurations';
import { carryCoins, COIN_LAYOUT, COINS_CHANGED_AT } from '../credit-reprise';
import { futurePinballJoystickKeys } from '../futurepinball-keys';
import { IniDocument } from '../ini';
import { defaultControllerSetting, vpxHeadsetInput, vpxMappingsFor } from '../manettes';
import type { Cabinet, CabinetButtons } from '../model';
import { CABINET_COINS_BACKUP, CABINET_COINS_LAYOUT2_BACKUP, CABINET_FILE, loadCabinetSet, saveCabinetSet } from '../store';

// Rangements des monnayeurs (credit-reprise.ts) : 1, « Crédit » sur Credit1 ; 2 (30/11 au 03/12/2026),
// « 1 crédit » sur Credit2 et « 1/2 crédit » sur Credit1 ; 3, retour au 1. Invariant : après la reprise,
// la touche qui envoyait Credit1 l'envoie toujours, et une borne à un seul monnayeur l'a sur Credit1.

const AVANT = '2026-11-20T10:00:00.000Z';
const APRES = '2026-12-01T10:00:00.000Z';
const NEUVE = COINS_CHANGED_AT + 3600_000;
const ANCIENNE = COINS_CHANGED_AT - 86_400_000;

const BASE: CabinetButtons = { leftFlipper: 'KeyA', rightFlipper: 'KeyS', start: 'Digit2', exit: 'KeyQ', plunger: 'KeyW' };
const JOY = (n: number) => `SDLJoy_03004c80fafa0000f700000000000000_1;${n}`;

const configuration = (id: string, buttons: CabinetButtons | undefined, updatedAt: string) =>
  ({ id, name: id, version: 1, updatedAt, ...(buttons && { buttons }) }) as unknown as CabinetConfiguration;
const ensemble = (...configurations: CabinetConfiguration[]): CabinetSet => ({ version: 2, configurations, active: configurations[0]!.id, updatedAt: APRES });
/** Un cabinet.json écrit au rangement 2 (0.2.6-essai.12 à 17), reprise 1 → 2 faite ou non. */
const rangement2 = (buttons: CabinetButtons, carried = true): CabinetSet => ({ ...ensemble(configuration('borne', buttons, APRES)), coinLayout: 2, ...(carried && { coinsCarried: true }) });
const boutons = (set: CabinetSet, i = 0) => set.configurations[i]!.buttons!;

function dossier(t: TestContext, set: unknown): string {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-monnayeurs-'));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  fs.writeFileSync(path.join(home, CABINET_FILE), JSON.stringify(set));
  return home;
}

const valeur = (keys: CabinetButtons, action: string, ini = '[Input]\n', written: Record<string, string> = {}) =>
  vpxInputSettings(keys, IniDocument.parse(ini), written).settings.find((s) => s.key === `Mapping.${action}`)?.value;

test('reprise : la borne de YZ2Z-DTN5 (« 1 crédit » seul, sur Credit2) retrouve sa pièce sur Credit1', () => {
  const repris = carryCoins(rangement2({ ...BASE, credit: JOY(2) }));
  assert.equal(boutons(repris).credit, JOY(2));
  assert.match(valeur(boutons(repris), 'Credit1')!, /SDLJoy_.*;2/);
  assert.equal(valeur(boutons(repris), 'Credit2'), 'Key;0', 'la même touche n’insère pas deux pièces');
  assert.equal(repris.coinLayout, COIN_LAYOUT);
});

test('reprise du rangement 2 : la touche qui envoyait Credit1 le garde et devient le monnayeur principal', () => {
  // Pièce rangée sous « 1/2 crédit » (Credit1) par la reprise du 02/12 : même pièce, bouton principal.
  const demi = carryCoins(rangement2({ ...BASE, credit2: JOY(2) }));
  assert.equal(boutons(demi).credit, JOY(2));
  assert.equal(boutons(demi).credit2, undefined);
  assert.equal(coinButton(boutons(demi)), 'credit', 'les aides citent le bouton principal');
  // Deux monnayeurs : chacun garde sa pièce.
  const deux = carryCoins(rangement2({ ...BASE, credit: 'Digit4', credit2: 'Digit5' }, false));
  assert.equal(valeur(boutons(deux), 'Credit1'), `Key;${sdlScancode('Digit5')}`);
  assert.equal(valeur(boutons(deux), 'Credit2'), `Key;${sdlScancode('Digit4')}`);
});

test('reprise : une borne d’avant le 30/11 garde ses touches telles quelles', () => {
  const seul = carryCoins(ensemble(configuration('borne', { ...BASE, credit: 'Digit3' }, AVANT)), NEUVE);
  assert.equal(boutons(seul).credit, 'Digit3');
  assert.equal(valeur(boutons(seul), 'Credit1'), `Key;${sdlScancode('Digit3')}`);
  const deux = carryCoins(ensemble(configuration('borne', { ...BASE, credit: 'Digit3', credit2: 'KeyU' }, AVANT)), NEUVE);
  assert.equal(valeur(boutons(deux), 'Credit1'), `Key;${sdlScancode('Digit3')}`);
  assert.equal(valeur(boutons(deux), 'Credit2'), `Key;${sdlScancode('KeyU')}`);
  // Borne ancienne réenregistrée au rangement 2 sans marque : pièce rangée sous « 1/2 crédit », gardée.
  const contourne = carryCoins(ensemble(configuration('borne', { ...BASE, credit2: JOY(3) }, APRES)), ANCIENNE);
  assert.equal(boutons(contourne).credit, JOY(3));
});

test('reprise : une borne réglée au rangement 2 sans marque a son monnayeur sur Credit1', () => {
  const neuve = carryCoins(ensemble(configuration('borne', { ...BASE, credit: 'Digit5' }, APRES)), NEUVE);
  assert.equal(valeur(boutons(neuve), 'Credit1'), `Key;${sdlScancode('Digit5')}`);
  assert.equal(neuve.coinLayout, COIN_LAYOUT);
  const deja = { ...neuve };
  assert.equal(carryCoins(deja), deja, 'au rangement actuel : rien ne bouge');
});

test('reprise : faite une seule fois, ancien cabinet.json gardé, configurations de la corbeille comprises', (t) => {
  const avant = { ...rangement2({ ...BASE, credit2: 'Digit3' }), trash: [{ ...configuration('vieille', { ...BASE, credit2: 'Digit4' }, APRES), deletedAt: APRES }] };
  const home = dossier(t, avant);
  const lu = loadCabinetSet(home)!;
  assert.equal(boutons(lu).credit, 'Digit3');
  assert.equal(lu.trash![0]!.buttons!.credit, 'Digit4');
  assert.equal(boutons(JSON.parse(fs.readFileSync(path.join(home, CABINET_COINS_LAYOUT2_BACKUP), 'utf8')) as CabinetSet).credit2, 'Digit3');
  assert.deepEqual(loadCabinetSet(home)!.configurations, lu.configurations, 'relu : rien ne s’échange de nouveau');
  saveCabinetSet(home, lu);
  assert.equal(boutons(loadCabinetSet(home)!).credit, 'Digit3');
});

test('reprise : le cabinet.json d’avant les configurations garde son crédit, une borne neuve est seulement marquée', (t) => {
  const v1 = dossier(t, { version: 1, updatedAt: AVANT, buttons: { ...BASE, credit: 'Digit3' } });
  assert.equal(boutons(loadCabinetSet(v1)!).credit, 'Digit3');
  const neuf = dossier(t, { ...ensemble(configuration('borne', { ...BASE, credit: 'Digit5' }, new Date().toISOString())), coinLayout: COIN_LAYOUT });
  assert.equal(boutons(loadCabinetSet(neuf)!).credit, 'Digit5');
  assert.ok(!fs.existsSync(path.join(neuf, CABINET_COINS_BACKUP)));
  assert.ok(!fs.existsSync(path.join(neuf, CABINET_COINS_LAYOUT2_BACKUP)));
});

test('reprise : [Input] écrit au rangement 2 passe sur Credit1', () => {
  const repris = boutons(carryCoins(rangement2({ ...BASE, credit: JOY(3) })));
  const fautif = { 'Input.Mapping.Credit1': 'Key;0', 'Input.Mapping.Credit2': `${JOY(3)} | Key;34` };
  const ini = `[Input]\nMapping.Credit1 = ${fautif['Input.Mapping.Credit1']}\nMapping.Credit2 = ${fautif['Input.Mapping.Credit2']}\n`;
  assert.equal(valeur(repris, 'Credit1', ini, fautif), `${JOY(3)} | Key;34`);
  assert.equal(valeur(repris, 'Credit2', ini, fautif), 'Key;0');
});

test('reprise : le relevé gardé avant une remise aux touches par défaut se rétablit sur Credit1', (t) => {
  const home = dossier(t, rangement2({ ...BASE, credit: 'Digit3' }));
  const ancien = { configuration: 'borne', at: AVANT, buttons: { ...BASE, credit: 'Digit6' } };
  fs.writeFileSync(path.join(home, BUTTONS_BACKUP_FILE), JSON.stringify(ancien));
  assert.equal(loadButtonsBackup(home, 'borne')!.buttons!.credit, 'Digit6', 'rangement 1 : tel quel');
  fs.writeFileSync(path.join(home, BUTTONS_BACKUP_FILE), JSON.stringify({ ...ancien, at: APRES, coinLayout: 2, buttons: { ...BASE, credit2: 'Digit6' } }));
  assert.equal(loadButtonsBackup(home, 'borne')!.buttons!.credit, 'Digit6', 'rangement 2 : la pièce Credit1 devient le monnayeur principal');
  saveButtonsBackup(home, { ...configuration('borne', { ...BASE, credit2: 'Digit7' }, APRES) } as Cabinet & { id: string });
  assert.equal(loadButtonsBackup(home, 'borne')!.buttons!.credit2, 'Digit7', 'gardé par cette version : tel quel');
});

test('reprise : le bouton « Crédit » du casque quitte Credit2 pour Credit1', () => {
  const touch = defaultControllerSetting('touch');
  const piece = vpxMappingsFor(touch).Credit1!;
  const settings = vpxHeadsetInput(`[Input]\nMapping.Credit2 = Key;33 | ${piece[0]}\n`, touch);
  assert.equal(settings.find((s) => s.key === 'Mapping.Credit2')?.value, 'Key;33');
  assert.match(settings.find((s) => s.key === 'Mapping.Credit1')!.value, /OpenXR/);
});

test('reprise : dans un jeu au clavier, chaque monnayeur de la borne insère la pièce', () => {
  const source = { buttons: { ...BASE, credit: JOY(1), credit2: JOY(2) } };
  const keys = futurePinballJoystickKeys(source, () => undefined);
  assert.deepEqual(keys.get(JOY(1)), ['Digit5']);
  assert.deepEqual(keys.get(JOY(2)), ['Digit5']);
});
