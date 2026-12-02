// Étape « Son » de l'assistant (01/12/2026) : chaque sortie audio réellement présente (carte son, HDMI ou DisplayPort
// de chaque écran, USB-C du DMD…) a son propre test, joué seul. Constaté sur la borne : 2 tests au lieu de 4, et deux
// endroits qui sonnaient ensemble. Les sorties sont simulées (CYBERPINBALL_AUDIO_OUTPUTS), les écrans aussi :
// l'assistant tourne hors écran, sans son réel, et son journal d'essai dit chaque test joué.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { soundTarget } from '../audio';
import type { ObservedAudioOutput } from '../model';
import { ORIENTATION, runWizard, SCREENS, skip } from './clavier-reel-outils';
import { removeTempDir } from './temp-dir';

const output = (n: number, desc: string, itf: string, formFactor: number, container?: string): ObservedAudioOutput => ({
  endpointId: `{0.0.0.00000000}.{son-tests-${n}}`,
  friendlyName: `${desc} (${itf})`,
  deviceDesc: desc,
  interfaceName: itf,
  bus: 'HDAUDIO',
  formFactor,
  channels: 2,
  channelMask: 0x3,
  ...(container && { containerId: container }),
});

test('deux écrans de même nom ont chacun leur cible : jamais deux tests sur la même sortie', () => {
  const all = [
    output(1, 'Haut-parleurs', 'Realtek High Definition Audio', 1),
    output(2, 'PL4380UH', 'NVIDIA High Definition Audio', 9),
    output(3, 'PL4380UH', 'NVIDIA High Definition Audio', 9),
    output(4, 'TYPEC', 'NVIDIA High Definition Audio', 9),
  ];
  const targets = all.map((o) => ({ name: o.friendlyName, ...soundTarget(all, o) }));
  assert.deepEqual(targets, [
    { name: all[0]!.friendlyName, rank: 0, same: 1 },
    { name: all[1]!.friendlyName, rank: 0, same: 2 },
    { name: all[2]!.friendlyName, rank: 1, same: 2 },
    { name: all[3]!.friendlyName, rank: 0, same: 1 },
  ]);
  assert.equal(new Set(targets.map((x) => `${x.name}#${x.rank}`)).size, all.length, 'autant de cibles que de sorties');
});

test('pas à pas : un test par sortie présente, chacun avec sa clé, aucun doublon', { skip, timeout: 290_000 }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-son-tests-'));
  try {
    const displays = JSON.parse(fs.readFileSync(SCREENS, 'utf8')) as { containerId?: string }[];
    const ids = [1, 2, 3, 4].map((n) => `{11111111-2222-4333-8444-55555555555${n}}`);
    displays.forEach((d, i) => {
      d.containerId = ids[i];
    });
    fs.writeFileSync(path.join(dir, 'ecrans.json'), JSON.stringify(displays));
    // La carte son, le playfield (HDMI), un fronton et un DMD (USB-C) : quatre sorties, quatre écrans.
    const outputs = [
      output(1, 'Haut-parleurs', 'Realtek High Definition Audio', 1),
      output(2, 'Ecran A', 'NVIDIA High Definition Audio', 9, ids[3]),
      output(3, 'Ecran B', 'NVIDIA High Definition Audio', 9, ids[1]),
      output(4, 'APT TYPEC', 'NVIDIA High Definition Audio', 9, ids[2]),
    ];
    fs.writeFileSync(path.join(dir, 'sorties.json'), JSON.stringify(outputs));
    const out = runWizard(
      path.join(dir, 'home'),
      // Boutons de l'interface, écrans, orientation, puis « Régler pas à pas » (après les propositions) et la réponse proposée à chaque sortie.
      ['Clavier:Enter', ...ORIENTATION, ...stepByStep(), ...outputs.map(() => 'Clavier:Enter'), 'CtrlQ'],
      [],
      { CYBERPINBALL_DISPLAYS: path.join(dir, 'ecrans.json'), CYBERPINBALL_AUDIO_OUTPUTS: path.join(dir, 'sorties.json') },
    );
    const played = [...out.matchAll(/^Son demandé (sortie:\S+) /gm)].map((m) => m[1]!);
    // L'ordre dépend des rôles proposés (fronton, plateau d'abord) : seule compte la liste, sans manque ni doublon.
    assert.deepEqual(
      [...played].sort(),
      outputs.map((o) => `sortie:${o.endpointId}`).sort(),
      'un test par sortie, joué seul, chacun une fois',
    );
  } finally {
    removeTempDir(dir);
  }
});

test('vérification rapide : toutes les paires de la carte en 7.1 sonnent, même celle où rien n’est détecté', { skip, timeout: 290_000 }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-son-paires-'));
  try {
    // Arrière déclarée en façade et branchée, côtés sans câble détecté.
    const card: ObservedAudioOutput = {
      ...output(5, 'Haut-parleurs', 'Realtek High Definition Audio', 1),
      channels: 8,
      channelMask: 0x63f,
      jacks: [
        { channelMapping: 0x3, color: 0, geoLocation: 1, connected: true, presenceDetect: true },
        { channelMapping: 0x30, color: 0, geoLocation: 2, connected: true, presenceDetect: true },
        { channelMapping: 0x600, color: 0, geoLocation: 1, connected: false, presenceDetect: true },
      ],
    };
    fs.writeFileSync(path.join(dir, 'sorties.json'), JSON.stringify([card]));
    const out = runWizard(
      path.join(dir, 'home'),
      // La première configuration proposée (SSF), puis la réponse en surbrillance à chaque paire.
      ['Clavier:Enter', ...ORIENTATION, 'Clavier:Enter', 'Clavier:Enter', 'Clavier:Enter', 'Clavier:Enter', 'CtrlQ'],
      [],
      { CYBERPINBALL_AUDIO_OUTPUTS: path.join(dir, 'sorties.json') },
    );
    const played = [...out.matchAll(/^Son demandé canaux:\S+:(front|rear|side) /gm)].map((m) => m[1]!);
    assert.deepEqual(played, ['front', 'rear', 'side'], out);
  } finally {
    removeTempDir(dir);
  }
});

/**
 * Des propositions au pas à pas : la liste est circulaire, « ← Revenir » en dernière ligne et « Aucune ne
 * correspond : régler pas à pas » juste avant ; deux fois le flipper gauche depuis la première ligne, puis Start.
 */
function stepByStep(): string[] {
  return ['Clavier:ShiftLeft', 'Clavier:ShiftLeft', 'Clavier:Enter'];
}
