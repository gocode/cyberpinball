// Réglages d'un PuP-Pack par mode de jeu (VR, écrans) : un instantané des seuls fichiers de réglage par mode,
// remis au lancement. Signalement de Nesta78 (essai.11) : passer de la VR aux écrans obligeait à tout reconfigurer.
// Données d'essai inventées.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { activeMode, captureMode, configFilesOf, modeStoreDir, modeSummary, setModeOption, syncMode } from '../modeconfig';

function tmp(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-modes-'));
}

function pack(): { root: string; store: string; dir: string } {
  const dir = tmp();
  const root = path.join(dir, 'pupvideos', 'demo_pack');
  fs.mkdirSync(path.join(root, 'Attract'), { recursive: true });
  fs.writeFileSync(path.join(root, 'screens.pup'), 'ecrans-3');
  fs.writeFileSync(path.join(root, 'playlists.pup'), 'listes');
  fs.writeFileSync(path.join(root, 'Attract', 'loop.mp4'), 'MEDIA-GROS');
  return { root, store: modeStoreDir(path.join(dir, 'data'), root), dir };
}

const read = (root: string, rel: string) => fs.readFileSync(path.join(root, rel), 'utf8');

test('les fichiers de réglage : les .pup de la racine, jamais les médias', () => {
  const { root, dir } = pack();
  assert.deepEqual(configFilesOf(root).sort(), ['playlists.pup', 'screens.pup']);
  fs.rmSync(dir, { recursive: true });
});

test('premier instantané pris tel quel, puis chaque mode retrouve ses réglages', () => {
  const { root, store, dir } = pack();
  const files = configFilesOf(root);
  assert.equal(syncMode(root, store, 'screens', files).action, 'first');
  assert.equal(activeMode(store), 'screens');
  // Premier lancement en VR : l'instantané de la VR est pris tel quel ; le joueur y règle ensuite son pack.
  const toVr = syncMode(root, store, 'vr', files);
  assert.equal(toVr.action, 'first');
  assert.equal(read(root, 'screens.pup'), 'ecrans-3');
  fs.writeFileSync(path.join(root, 'screens.pup'), 'vr-1');
  // Retour aux écrans : ses réglages reviennent, les médias n'ont pas bougé.
  const back = syncMode(root, store, 'screens', files);
  assert.equal(back.action, 'switched');
  assert.equal(read(root, 'screens.pup'), 'ecrans-3');
  assert.equal(read(root, path.join('Attract', 'loop.mp4')), 'MEDIA-GROS');
  // Un réglage fait dans un mode change l'instantané de ce mode, pas de l'autre.
  fs.writeFileSync(path.join(root, 'screens.pup'), 'ecrans-4');
  assert.equal(syncMode(root, store, 'screens', files).action, 'kept');
  syncMode(root, store, 'vr', files);
  assert.equal(read(root, 'screens.pup'), 'vr-1');
  syncMode(root, store, 'screens', files);
  assert.equal(read(root, 'screens.pup'), 'ecrans-4');
  // Seuls des fichiers de réglage sont gardés.
  assert.ok(!fs.existsSync(path.join(store, 'vr', 'files', 'Attract')));
  fs.rmSync(dir, { recursive: true });
});

test('un fichier absent de l’instantané reste en place ; une option retenue pour l’autre mode change son instantané', () => {
  const { root, store, dir } = pack();
  const files = configFilesOf(root);
  syncMode(root, store, 'screens', files);
  fs.mkdirSync(path.join(root, 'Options'));
  fs.writeFileSync(path.join(root, 'Options', 'opt2.pup'), 'option-deux');
  captureMode(root, store, 'vr', files);
  setModeOption(root, store, 'vr', files, [{ from: path.join('Options', 'opt2.pup'), to: 'screens.pup' }], 'Option 2');
  assert.equal(modeSummary(store).vr?.option, 'Option 2');
  assert.equal(read(root, 'screens.pup'), 'ecrans-3', 'le pack en place ne bouge pas');
  fs.writeFileSync(path.join(root, 'extra.pup'), 'nouveau');
  syncMode(root, store, 'vr', files);
  assert.equal(read(root, 'screens.pup'), 'option-deux');
  assert.equal(read(root, 'extra.pup'), 'nouveau');
  fs.rmSync(dir, { recursive: true });
});
