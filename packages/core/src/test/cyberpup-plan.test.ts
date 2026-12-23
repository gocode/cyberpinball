// Cyber Pup : qui joue le PuP-Pack d'une table Future Pinball, avec quels écrans, et ce que son journal dit.
// Cas de référence : MOTU Collector's Edition sur la borne (19/12/2026), pack FP_PE_MOTU_CE v1.4 (pilote
// PinUPDisplayX2.exe) face à PinUP Player 1.5 : « Pinup Player version is incorrect », pack coupé.
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';
import { REPO_ROOT } from './i18n-scan';
import {
  cyberPupArgs,
  cyberPupModeOf,
  cyberPupScreenArgs,
  describeCyberPupEnd,
  describeCyberPupEvent,
  describeFpPupPlayer,
  fpPupPlayer,
  parseCyberPupEvent,
  type FpPupInput,
} from '../cyberpup-plan';
import type { FpPackState } from '../fp-pupack';

const ready = { kind: 'ready', name: 'FP_PE_MOTU_CE', required: 'FP_PE_MOTU_CE - v1.4', version: 'FP_PE_MOTU_CE - v1.4' } as const;
const driverMissing = { kind: 'driver-missing', name: 'FP_PE_MOTU_CE', driver: 'PinUPDisplayX2.exe' } as const;
const base: Omit<FpPupInput, 'state' | 'pupVideos'> = { exe: 'C:\\app\\natif\\cyberpup\\cyberpup.exe', plugin: 'C:\\vpx\\plugins\\pup' };

test('PinUP Player qui convient au pack : il le joue, Cyber Pup ne part pas', () => {
  assert.deepEqual(fpPupPlayer({ ...base, state: ready, pupVideos: 'C:\\vPinball\\PinUPSystem\\PUPVideos' }), { player: 'pinup', pupVideos: 'C:\\vPinball\\PinUPSystem\\PUPVideos' });
});

test('PinUP Player trop ancien pour le pack (MOTU sur la borne) : Cyber Pup le joue', () => {
  assert.deepEqual(fpPupPlayer({ ...base, state: driverMissing, pupVideos: 'C:\\vPinball\\PinUPSystem\\PUPVideos' }), { player: 'cyberpup', pack: 'FP_PE_MOTU_CE', why: 'driver-missing' });
});

test('PinUP Player absent : Cyber Pup joue le pack rangé avec la table', () => {
  assert.deepEqual(fpPupPlayer({ ...base, state: ready, pupVideos: undefined }), { player: 'cyberpup', pack: 'FP_PE_MOTU_CE', why: 'no-pinup' });
});

test('aucun pack prêt (absent, désactivé, mauvaise version) : personne ne joue, même en mode forcé', () => {
  const states: FpPackState[] = [
    { kind: 'none' },
    { kind: 'unknown' },
    { kind: 'absent', name: 'X' },
    { kind: 'disabled', name: 'X' },
    { kind: 'wrong-version', name: 'X', required: 'X - v2', found: 'X - v1' },
    { kind: 'misnamed', name: 'X', found: ['Y'] },
  ];
  for (const state of states) {
    assert.deepEqual(fpPupPlayer({ ...base, state, pupVideos: undefined }), { player: 'none' }, state.kind);
    assert.deepEqual(fpPupPlayer({ ...base, state, pupVideos: undefined, mode: 'cyberpup' }), { player: 'none' }, state.kind);
  }
});

test('Cyber Pup nécessaire mais impossible : dit pourquoi (programme ou plugin de VPX)', () => {
  assert.deepEqual(fpPupPlayer({ state: ready, pupVideos: undefined, exe: undefined, plugin: 'p' }), { player: 'unavailable', pack: 'FP_PE_MOTU_CE', problem: 'exe' });
  assert.deepEqual(fpPupPlayer({ state: ready, pupVideos: undefined, exe: 'e', plugin: undefined }), { player: 'unavailable', pack: 'FP_PE_MOTU_CE', problem: 'plugin' });
  assert.match(describeFpPupPlayer({ player: 'unavailable', pack: 'P', problem: 'plugin' })!, /plugin PuP de VPX/);
});

test('mode imposé : cyberpup même avec un PinUP Player qui convient ; pinup jamais Cyber Pup', () => {
  const pinup = 'C:\\PUPVideos';
  assert.deepEqual(fpPupPlayer({ ...base, state: ready, pupVideos: pinup, mode: 'cyberpup' }), { player: 'cyberpup', pack: 'FP_PE_MOTU_CE', why: 'forced' });
  assert.deepEqual(fpPupPlayer({ ...base, state: driverMissing, pupVideos: pinup, mode: 'pinup' }), { player: 'none' });
  assert.deepEqual(fpPupPlayer({ ...base, state: ready, pupVideos: pinup, mode: 'pinup' }), { player: 'pinup', pupVideos: pinup });
  assert.equal(cyberPupModeOf(' CyberPup '), 'cyberpup');
  assert.equal(cyberPupModeOf('pinup'), 'pinup');
  assert.equal(cyberPupModeOf(undefined), 'auto');
  assert.equal(cyberPupModeOf('n importe quoi'), 'auto');
});

test('écrans : un --ecran par rôle que le joueur a, à sa place, rien pour un rôle absent ou vide', () => {
  const rects = { backglass: { x: 1920, y: 0, width: 1920, height: 1080 }, dmd: { x: 3840, y: 0.4, width: 1280.6, height: 390 }, topper: { x: 0, y: 0, width: 0, height: 0 } };
  assert.deepEqual(cyberPupScreenArgs((r) => rects[r]), ['--ecran', 'fronton=1920,0,1920,1080', '--ecran', 'dmd=3840,0,1281,390']);
  assert.deepEqual(cyberPupScreenArgs(() => undefined), []);
  // Borne à 4 écrans : le topper aussi.
  assert.deepEqual(cyberPupScreenArgs((r) => (r === 'topper' ? { x: -1280, y: 0, width: 1280, height: 400 } : undefined)), ['--ecran', 'topper=-1280,0,1280,400']);
});

test('arguments complets : plugin, table, journal, écrans ; hors écran et muet seulement sur demande', () => {
  const a = cyberPupArgs({ plugin: 'P', table: 'T.fpt', journal: 'J', screens: ['--ecran', 'dmd=0,0,10,10'] });
  assert.deepEqual(a, ['--plugin', 'P', '--table', 'T.fpt', '--journal', 'J', '--ecran', 'dmd=0,0,10,10']);
  assert.deepEqual(cyberPupArgs({ plugin: 'P', table: 'T', journal: 'J', screens: [], offscreen: true, muted: true }).slice(-2), ['--hors-ecran', '--muet']);
});

test('événements : une ligne JSON par événement, le reste ignoré sans erreur', () => {
  assert.deepEqual(parseCyberPupEvent('{"evt":"pret","version":"0.2.7","pid":12}'), { evt: 'pret', version: '0.2.7', pid: 12 });
  assert.equal(parseCyberPupEvent('texte'), undefined);
  assert.equal(parseCyberPupEvent('{"evt":'), undefined);
  assert.equal(parseCyberPupEvent('{"pas":"d evenement"}'), undefined);
  assert.deepEqual(describeCyberPupEvent({ evt: 'inconnu' }), []);
  assert.match(describeCyberPupEvent({ evt: 'non_pris_en_charge', fonction: 'setWidth' }).join(''), /setWidth n'est pas pris en charge/);
  assert.match(describeCyberPupEvent({ evt: 'erreur', message: 'faute', fonction: 'B2SData' }).join(''), /erreur dans B2SData : faute/);
});

test('bilan de fin : écrans, son et appels non pris en charge', () => {
  const line = describeCyberPupEnd({ evt: 'fin', appels: 120, ecrans: { fronton: { ouvert: true, rendus: 40 }, topper: { ouvert: false } }, son: { echantillons: 9600, flux: 2 }, non_pris_en_charge: { setWidth: 3 } });
  assert.match(line, /120 appels/);
  assert.match(line, /fronton ouvert, 40 images/);
  assert.match(line, /topper jamais dessiné/);
  assert.match(line, /son joué \(2 flux\)/);
  assert.match(line, /setWidth × 3/);
  assert.match(describeCyberPupEnd({ evt: 'fin' }), /aucun écran ; aucun son\.$/);
  // Temps de réponse à la table (bille qui saccade quand Cyber Pup répond lentement).
  assert.match(describeCyberPupEnd({ evt: 'fin', reponse: { max_ms: 3, lentes: 0, boucle_max_ms: 2 } }), /réponse à la table : 3 ms au plus, 0 au-delà de 4 ms, fil principal occupé 2 ms au plus/);
});

test('rendu des écrans : jamais sur le fil qui répond à la table', () => {
  // Future Pinball attend chaque appel COM ; le fil principal de Cyber Pup (appartement unique) les sert. Un rendu
  // logiciel de 1920 × 1080 sur ce fil figeait la bille à chaque image (borne, 22/12/2026).
  const src = fs.readFileSync(path.join(REPO_ROOT, 'packages/cyberpup/src/ecrans.h'), 'utf8');
  const frame = src.slice(src.indexOf('bool Frame()'), src.indexOf('void Present()'));
  assert.ok(frame.length > 0, 'Frame() trouvée');
  assert.doesNotMatch(frame, /Rasterize\(|SetDIBitsToDevice/, 'Frame() ne dessine pas : elle remet la liste au fil de rendu');
  assert.match(frame, /Submit\(\)/);
  assert.match(src, /void Worker\(\)[\s\S]*Rasterize\(job, rect\)/, 'le fil de rendu dessine');
});

test('branchement : Cyber Pup est livré, lancé avant la table, suivi comme PinUP Player et arrêté avec la partie', () => {
  const read = (f: string) => fs.readFileSync(path.join(REPO_ROOT, f), 'utf8');
  assert.match(read('scripts/paquet-application.mjs'), /'natif\/cyberpup\/cyberpup\.exe'/);
  assert.match(read('scripts/fabriquer.mjs'), /buildCyberPup/);
  const frontend = read('app/src/frontend.ts');
  assert.match(frontend, /startCyberPup\(table\.file/);
  assert.match(frontend, /\.concat\(cyberPupPids\(\)\)/);
  assert.match(frontend, /stopCyberPup\(\)/);
  assert.match(frontend, /futurePinballPackScreens\(table\.folder, fpPackPinup\(/);
  // Les fenêtres de Cyber Pup portent les titres que le suivi reconnaît (pupScreenRole : PUPSCREEN0, 2 et 5).
  const host = read('packages/cyberpup/src/cyberpup.cpp');
  for (const title of ['PUPSCREEN0', 'PUPSCREEN2', 'PUPSCREEN5']) assert.ok(host.includes(title), title);
});
