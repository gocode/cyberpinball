// Ordre de l'assistant complet sur une borne neuve (30/11/2026) : boutons de l'interface, affectation des écrans, orientation
// du playfield, disposition des écrans, son, boutons du jeu, puis le reste. Rendu hors écran, sans clavier ni souris réels : les boutons sont ceux des encodeurs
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

test('borne neuve : boutons de l’interface, puis les écrans, l’orientation, la disposition, et enfin le son', { skip, timeout: 290_000 }, () => {
  assert.equal(phaseOf(play([KEEP], true)), 'assign', 'les écrans juste après les boutons de l’interface');
  assert.equal(phaseOf(play([KEEP, KEEP, KEEP, KEEP, KEEP], true)), 'orient', 'l’orientation du playfield après le dernier rôle d’écran');
  assert.equal(phaseOf(play([KEEP, KEEP, KEEP, KEEP, KEEP, KEEP, KEEP], true)), 'arrange', 'la disposition après l’orientation');
  assert.equal(phaseOf(play([KEEP, ...ORIENTATION], true)), 'setups', 'le son après la disposition');
});

test('borne neuve sans sortie audio à régler : de l’orientation, l’assistant passe aux boutons du jeu', { skip, timeout: 290_000 }, () => {
  assert.equal(phaseOf(play([KEEP, ...ORIENTATION], false)), 'buttonsSummary');
});

test('le son choisi (la carte stéréo, sans rien à essayer) mène aux boutons du jeu, pas au récapitulatif', { skip, timeout: 290_000 }, () => {
  // Trouvé au test de parcours : la proposition validée envoyait droit au récapitulatif, sans les boutons du jeu.
  assert.equal(phaseOf(play([KEEP, ...ORIENTATION, KEEP], true)), 'buttonsSummary');
});

test('chaque retour arrière ramène à l’étape précédente de l’ordre', { skip, timeout: 290_000 }, () => {
  assert.equal(phaseOf(play([KEEP, BACK], false)), 'buttonsChoice', 'du premier écran aux boutons de l’interface');
  assert.equal(phaseOf(play([KEEP, KEEP, BACK], false)), 'assign', 'd’un rôle d’écran au précédent');
  assert.equal(phaseOf(play([KEEP, KEEP, KEEP, KEEP, KEEP, BACK], false)), 'assign', 'de l’orientation au dernier rôle d’écran');
  assert.equal(phaseOf(play([KEEP, KEEP, KEEP, KEEP, KEEP, KEEP, KEEP, BACK], false)), 'size', 'de la disposition à l’orientation');
  assert.equal(phaseOf(play([KEEP, ...ORIENTATION, BACK], true)), 'arrange', 'du son à la disposition');
  assert.equal(phaseOf(play([KEEP, ...ORIENTATION, BACK], false)), 'arrange', 'des boutons du jeu, sans son, à la disposition');
  assert.equal(phaseOf(play([KEEP, ...ORIENTATION, KEEP, BACK], true)), 'setups', 'des boutons du jeu au son');
  // Les boutons du jeu ont deux écrans (1/12/2026) : le récapitulatif ordinaire, puis les boutons avancés.
  const toAdvanced = [KEEP, ...ORIENTATION, KEEP];
  assert.equal(phaseOf(play(toAdvanced, false)), 'advancedSummary', 'du récapitulatif des boutons du jeu aux boutons avancés');
  assert.equal(phaseOf(play([...toAdvanced, BACK], false)), 'buttonsSummary', 'des boutons avancés aux boutons du jeu');
  const toTilt = [...toAdvanced, KEEP];
  assert.equal(phaseOf(play(toTilt, false)), 'tilt');
  assert.equal(phaseOf(play([...toTilt, BACK], false)), 'advancedSummary', 'du tilt aux boutons avancés (lanceur sans rien à régler)');
  assert.equal(phaseOf(play([...toTilt, KEEP], false)), 'summary', 'du tilt au récapitulatif');
  assert.equal(phaseOf(play([...toTilt, KEEP, BACK], false)), 'tilt', 'du récapitulatif au tilt');
});
