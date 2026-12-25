// DMD réel muet pendant les jeux Zen et Future Pinball (rapports du 20 au 22/12/2026) : dmdserver gardait la carte
// (PIN2DMD, ZeDMD, Pixelcade) pendant que le jeu ouvrait le DMD lui-même (dmdext, DmdDevice.ini, DOFLinx).
// Invariant : aucun chemin de lancement d'un jeu ne démarre sans lâcher le DMD réel, et chaque jeu le rend à la fin.
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';
import { REPO_ROOT } from './i18n-scan';

const frontend = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'frontend.ts'), 'utf8').replace(/\r\n/g, '\n');

/** Le corps de la fonction (de sa déclaration jusqu'à l'appel du lanceur) qui contient `index`. */
function bodyBefore(index: number): string {
  const start = Math.max(frontend.lastIndexOf('\nasync function ', index), frontend.lastIndexOf('\nfunction ', index));
  assert.ok(start >= 0, 'fonction englobante introuvable');
  return frontend.slice(start, index);
}

test('chaque lanceur de jeu est précédé du lâcher du DMD réel, dans sa fonction', () => {
  const launchers = [...frontend.matchAll(/\b(launchVpx|launchPinballFx)\(\{/g)];
  assert.ok(launchers.length >= 2, 'les lanceurs de VPX et des jeux de Zen sont trouvés');
  for (const m of launchers) {
    const body = bodyBefore(m.index!);
    assert.match(body, /await (handDmdToVpx|handDmdToGame)\(\)/, `${m[1]} : le DMD réel doit être lâché avant le lancement`);
  }
});

test('tout lanceur de jeu du front-end est connu de ce contrôle', () => {
  // Un nouveau lanceur (autre émulateur) doit être ajouté à la liste ci-dessus ET lâcher le DMD réel.
  const calls = new Set([...frontend.matchAll(/(?<![.\w])(launch[A-Z]\w*)\(\{\s*(?:exe|command)\b/g)].map((m) => m[1]));
  for (const name of calls) assert.ok(['launchVpx', 'launchPinballFx'].includes(name!), `${name} lance un jeu sans que le DMD réel soit contrôlé : l'ajouter au contrôle`);
});

test('le DMD réel est rendu à la fin : même chemin pour VPX et pour les autres jeux', () => {
  assert.equal([...frontend.matchAll(/menuDmdServer\(\)\.resume\(\)/g)].length, 0, 'la reprise passe par takeDmdBack, pas par un appel isolé');
  assert.ok([...frontend.matchAll(/takeDmdBack\(\)/g)].length >= 3, 'VPX, fin du jeu de Zen et garde de sortie');
  // Garde : toute sortie de playPinballFx (échec, arrêt, exception) rend le DMD.
  const guard = /async function playPinballFx\([^\n]*\n([\s\S]*?)\n}\n/.exec(frontend);
  assert.ok(guard, 'playPinballFx est un garde autour de la partie');
  assert.match(guard[1]!, /try \{[\s\S]*playPinballFxGame[\s\S]*\} finally \{[\s\S]*takeDmdBack\(\)/);
});

test('handDmdToGame : le serveur lâche l’afficheur et s’arrête (le jeu ne passe pas par lui)', () => {
  const server = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'dmd-server.ts'), 'utf8').replace(/\r\n/g, '\n');
  assert.match(server, /export function handDmdToGame\(\): Promise<void> \{\s*return menuDmdServer\(\)\.handOver\(false\);/);
  assert.match(server, /export function takeDmdBack\(\): void \{\s*menuDmdServer\(\)\.resume\(\);\s*applyMenuDmdServer\(\);/);
});
