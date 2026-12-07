// Sorties du son de la copie VPX 10.7/10.6 gérée (29/11/2026, PinCab, Halloween : SoundDeviceBG = 1 désignait l'écran
// du DMD depuis que Windows avait réordonné ses sorties, la musique en sortait). Invariants : les numéros sont recalés
// par le NOM de la sortie de l'étape « Son » dans la liste DirectSound ; jamais le numéro 0 (périphérique principal) ;
// rien n'est écrit quand le numéro est déjà le bon ou que la sortie manque à la liste ; seulement pour une copie
// gérée, avant la partie, par le port de l'emprunt : ce registre est aussi celui du VPX de l'autre installation et est
// rendu à la fin (registre-emprunt.test.ts).

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';
import { vp10SoundPlan } from '../vp10-son';
import type { CabinetAudio, ObservedAudioOutput } from '../model';
import { REPO_ROOT } from './i18n-scan';

const DEVICES = [
  'Périphérique audio principal',
  'TYPEC (NVIDIA High Definition Audio)',
  'PL4380UH (NVIDIA High Definition Audio)',
  'Haut-parleurs (High Definition Audio Device)',
  'Digital Audio (S/PDIF) (High Definition Audio Device)',
  'Casque (Oculus Virtual Audio Device)',
];

const out = (endpointId: string, friendlyName: string) => ({ endpointId, friendlyName, deviceDesc: friendlyName.split(' (')[0]! }) as ObservedAudioOutput;
const SPEAKERS = out('{0.0.0.00000000}.{aaaa}', 'Haut-parleurs (High Definition Audio Device)');
const DMD = out('{0.0.0.00000000}.{bbbb}', 'TYPEC (NVIDIA High Definition Audio)');

const audio = (roles: CabinetAudio['roles'], lastSeen = false): CabinetAudio => ({
  outputs: [SPEAKERS, DMD].map((o) => ({ endpointId: o.endpointId, label: o.friendlyName, lastSeen: lastSeen ? o : undefined })),
  roles,
  playfieldMode: 'stereo',
});

test('VPX 10.7 (Halloween, 29/11/2026) : numéros de sortie recalés par le nom de la sortie de l\'étape « Son »', () => {
  const both = audio({ backglass: SPEAKERS.endpointId, playfield: SPEAKERS.endpointId });
  assert.deepEqual(vp10SoundPlan({ SoundDeviceBG: 1, SoundDevice: 4 }, both, [SPEAKERS, DMD], DEVICES), [
    { name: 'SoundDeviceBG', from: 1, to: 3, device: SPEAKERS.friendlyName },
    { name: 'SoundDevice', from: 4, to: 3, device: SPEAKERS.friendlyName },
  ]);
  // Déjà les bons numéros (casse de la clé indifférente) : rien.
  assert.deepEqual(vp10SoundPlan({ sounddevicebg: 3, SoundDevice: 3 }, both, [SPEAKERS], DEVICES), []);
  // Valeur absente : écrite.
  assert.deepEqual(vp10SoundPlan({}, audio({ backglass: SPEAKERS.endpointId }), [SPEAKERS], DEVICES), [{ name: 'SoundDeviceBG', from: undefined, to: 3, device: SPEAKERS.friendlyName }]);
  // Sortie débranchée : son nom vient de la dernière observation.
  assert.deepEqual(vp10SoundPlan({ SoundDeviceBG: 1 }, audio({ backglass: SPEAKERS.endpointId }, true), [], DEVICES).map((c) => c.to), [3]);
  // Sortie absente de la liste DirectSound, rôle non réglé, étape « Son » jamais faite : rien n'est touché.
  assert.deepEqual(vp10SoundPlan({ SoundDeviceBG: 1 }, audio({ backglass: SPEAKERS.endpointId }), [SPEAKERS], DEVICES.slice(0, 3)), []);
  assert.deepEqual(vp10SoundPlan({ SoundDeviceBG: 1 }, audio({}), [SPEAKERS], DEVICES), []);
  assert.deepEqual(vp10SoundPlan({ SoundDeviceBG: 1 }, undefined, [SPEAKERS], DEVICES), []);
  // Jamais le numéro 0, même si le périphérique principal porte le même nom.
  assert.deepEqual(vp10SoundPlan({}, audio({ backglass: SPEAKERS.endpointId }), [SPEAKERS], [SPEAKERS.friendlyName]), []);
});

test('VPX 10.7 : écriture dans le registre de la copie gérée, avant la partie seulement', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { alignVp10Sound } = require(path.join(REPO_ROOT, 'app', 'dist', 'vp10-son.js')) as {
    alignVp10Sound: (facts: { label: string; audio: CabinetAudio | undefined; outputs: ObservedAudioOutput[]; devices: string[] | undefined; log: (line: string) => void; registry: { read: () => Record<string, number | string>; write: (key: string, name: string, value: number) => void; delete: () => void } }) => void;
  };
  const values: Record<string, number | string> = { SoundDeviceBG: 1, SoundDevice: 4, Display: 1 };
  const lines: string[] = [];
  const registry = { read: () => ({ ...values }), write: (_key: string, name: string, value: number) => void (values[name] = value), delete: () => undefined };
  const facts = { label: 'VPX 10.7.4', audio: audio({ backglass: SPEAKERS.endpointId, playfield: SPEAKERS.endpointId }), outputs: [SPEAKERS, DMD], devices: DEVICES, log: (l: string) => lines.push(l), registry };
  alignVp10Sound(facts);
  assert.deepEqual(values, { SoundDeviceBG: 3, SoundDevice: 3, Display: 1 });
  assert.equal(lines.length, 2);
  assert.match(lines[0]!, /SoundDeviceBG 1 \(« TYPEC/);
  // Liste DirectSound illisible : rien.
  values.SoundDeviceBG = 1;
  alignVp10Sound({ ...facts, devices: undefined });
  assert.equal(values.SoundDeviceBG, 1);
  // Une erreur d'écriture ne fait pas échouer la partie.
  alignVp10Sound({ ...facts, registry: { read: registry.read, write: () => { throw new Error('refus'); }, delete: () => undefined } });
  assert.match(lines.at(-1)!, /non recalées \(refus\)/);

  const frontend = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'frontend.ts'), 'utf8');
  assert.match(frontend, /if \(vp10Loan && otherVpx\) \{[^]*?alignVp10Sound\(\{[^\n]*devices: directSoundDevices\(\)[^\n]*registry: vp10Loan\.port/, 'recalage avant la partie, seulement pour la copie gérée, par le port de l\'emprunt (registre-emprunt.test.ts)');
  assert.ok(frontend.indexOf('alignVp10Sound({') < frontend.indexOf(': launchVpx({'), 'recalage avant le lancement de VPX');
});
