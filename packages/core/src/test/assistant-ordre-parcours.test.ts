// Ordre de l'assistant complet sur une borne neuve (30/11/2026) : boutons de l'interface, orientation des écrans, son,
// boutons du jeu, puis le reste. Rendu hors écran, sans clavier ni souris réels : les boutons sont ceux des encodeurs
// (Entrée, Maj), simulés par l'autopilote ; chaque essai s'arrête par Ctrl+Q, dont la question dit l'étape atteinte.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import type { ObservedAudioOutput } from '../model';
import { ORIENTATION, runWizard, skip } from './clavier-reel-outils';
import { removeTempDir } from './temp-dir';

/** Une carte son ordinaire (stéréo) : l'étape « Son » a donc quelque chose à régler. */
const CARD: ObservedAudioOutput = {
  endpointId: '{0.0.0.00000000}.{ordre-parcours}',
  friendlyName: 'Haut-parleurs (Realtek High Definition Audio)',
  deviceDesc: 'Haut-parleurs',
  interfaceName: 'Realtek High Definition Audio',
  bus: 'HDAUDIO',
  formFactor: 1,
  channels: 2,
  channelMask: 0x3,
  jacks: [{ channelMapping: 0x3, color: 0, geoLocation: 1, connected: true }],
};

const KEEP = 'Clavier:Enter';
const BACK = 'Clavier:Backspace';

/** Joue ces gestes sur une borne neuve, puis Ctrl+Q : la sortie de l'assistant. */
function play(gestures: string[], withSound: boolean): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-ordre-parcours-'));
  try {
    const home = path.join(dir, 'home');
    const extra: NodeJS.ProcessEnv = {};
    if (withSound) {
      const file = path.join(dir, 'avec-son.json');
      fs.writeFileSync(file, JSON.stringify([CARD]));
      extra.CYBERPINBALL_AUDIO_OUTPUTS = file;
    }
    return runWizard(home, [...gestures, 'CtrlQ'], [], extra);
  } finally {
    removeTempDir(dir);
  }
}

const phaseOf = (output: string): string | undefined => /Assistant : « Quitter sans enregistrer \? » \((\w+)\)/.exec(output)?.[1];

test('borne neuve : les boutons de l’interface passent avant tout, puis l’orientation, puis le son', { skip, timeout: 290_000 }, () => {
  const output = play([KEEP, ...ORIENTATION], true);
  assert.equal(phaseOf(output), 'setups', output);
});

test('borne neuve sans sortie audio à régler : de l’orientation, l’assistant passe aux boutons du jeu', { skip, timeout: 290_000 }, () => {
  const output = play([KEEP, ...ORIENTATION], false);
  assert.equal(phaseOf(output), 'buttonsSummary', output);
});

test('le son choisi (la carte stéréo, sans rien à essayer) mène aux boutons du jeu, pas au récapitulatif', { skip, timeout: 290_000 }, () => {
  // Trouvé au test de parcours : la proposition validée envoyait droit au récapitulatif, sans les boutons du jeu.
  const output = play([KEEP, ...ORIENTATION, KEEP], true);
  assert.equal(phaseOf(output), 'buttonsSummary', output);
});

test('retour arrière : du son à l’orientation, des boutons du jeu au son ou, sans son, à l’orientation', { skip, timeout: 290_000 }, () => {
  assert.equal(phaseOf(play([KEEP, ...ORIENTATION, BACK], true)), 'size', 'du son à l’orientation');
  assert.equal(phaseOf(play([KEEP, ...ORIENTATION, BACK], false)), 'size', 'des boutons du jeu, sans son, à l’orientation');
});
