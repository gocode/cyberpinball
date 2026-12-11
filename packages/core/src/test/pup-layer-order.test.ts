// Fond plein écran listé après l'écran des vidéos (issue 17 de brentgl : The Addams Family, Stargate).
// Invariants : le plugin PUP dessine les écrans d'un niveau dans l'ordre de screens.pup (PinUP Player gardait
// les fonds derrière) ; seul un fond sûr (ForceBack, plein écran, nom underlay/backglass, image par défaut
// opaque) est remonté, dans screens.pup et dans la copie de chaque option ; un overlay à fenêtres transparentes,
// un ForcePopBack ou une image inconnue restent en place.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { diagnose, scriptFacts } from '../doctor';
import { applyOps } from '../fileops';
import { layerImage, pupLayerOrder, type LayerImage } from '../pup-layer-order';
import { parseScreens } from '../puppack';
import { scanTables } from '../tables';
import { layeredPack } from './fixtures';

const SCRIPT = 'Const cGameName="afm_113b"\r\nLoadVPM "01560000", "WPC.VBS", 3.26\r\nController.GameName = cGameName\r\nSet PuPlayer = CreateObject("PinUpPlayer.PinDisplay")\r\nPuPlayer.B2SInit "", cGameName\r\n';
const TABLE = 'Attack from Mars (Bally 1995)';
const OPTION = 'Option 1 - BG, DMD, Topper';
const order = (text: string) => parseScreens(text).map((s) => s.num);

function table(image: 'opaque' | 'transparent'): { dir: string; pack: string } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-layers-'));
  const folder = path.join(dir, TABLE);
  const pack = path.join(folder, 'pupvideos', 'afm_113b');
  fs.mkdirSync(path.join(folder, 'pinmame', 'roms'), { recursive: true });
  fs.writeFileSync(path.join(folder, `${TABLE}.vpx`), 'vpx');
  fs.writeFileSync(path.join(folder, `${TABLE}.directb2s`), 'b2s');
  fs.writeFileSync(path.join(folder, 'pinmame', 'roms', 'afm_113b.zip'), 'rom');
  fs.writeFileSync(path.join(folder, `${TABLE}.info`), '{}');
  fs.mkdirSync(pack, { recursive: true });
  layeredPack(pack, image, [OPTION]);
  fs.writeFileSync(path.join(pack, `${OPTION}.bat`), `xcopy /y "PuP-Pack_Options\\${OPTION}\\*"\r\n`);
  return { dir, pack };
}

const findings = (dir: string) => diagnose(scanTables(dir)[0]!, { tablesDir: dir, script: scriptFacts(SCRIPT) }).filter((f) => f.code === 'pupLayerOrder');

test('The Addams Family : l’underlay plein écran remonte devant l’écran des vidéos, dans le pack et dans l’option', () => {
  const { dir, pack } = table('opaque');
  const [finding] = findings(dir);
  assert.ok(finding?.fix, 'constat réparable attendu');
  assert.equal(finding.severity, 'warning');
  applyOps(finding.fix.ops, { trashDir: `${dir}-corbeille` });
  for (const file of [path.join(pack, 'screens.pup'), path.join(pack, 'PuP-Pack_Options', OPTION, 'screens.pup')]) {
    const text = fs.readFileSync(file, 'latin1');
    assert.deepEqual(order(text), [0, 15, 13], file);
    // Seule la place de la ligne change : mêmes colonnes, mêmes fins de ligne.
    assert.ok(text.includes('15,Underlays,Underlays,logo.png,0,ForceBack,,"2,0,0,100,100"\r\n13,Backglass Videos'), file);
  }
  assert.deepEqual(findings(dir), []);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('overlay à fenêtre transparente listé après les vidéos : rien n’est dit ni touché', () => {
  const { dir, pack } = table('transparent');
  const before = fs.readFileSync(path.join(pack, 'screens.pup'), 'latin1');
  assert.deepEqual(findings(dir), []);
  assert.equal(fs.readFileSync(path.join(pack, 'screens.pup'), 'latin1'), before);
  assert.equal(layerImage(pack, parseScreens(before).find((s) => s.num === 15)!), 'transparent');
  fs.rmSync(dir, { recursive: true, force: true });
});

const HEAD = 'ScreenNum,ScreenDes,PlayList,PlayFile,Loopit,Active,Priority,CustomPos';
const videos = '13,Backglass Videos,,,0,ForceBack,,"2,21.56,11.33,55.12,73.44"';
const pack = (...lines: string[]) => [HEAD, ...lines, ''].join('\r\n');
const as = (image: LayerImage) => () => image;

test('ce qui n’est pas un fond sûr reste en place', () => {
  const underlay = (mode: string, name = 'Underlays', pos = '"2,0,0,100,100"') => `15,${name},U,logo.png,0,${mode},,${pos}`;
  // ForcePopBack : le plugin le renvoie lui-même au fond à chaque lecture, l'ordre du fichier ne décide pas.
  let found = pupLayerOrder(pack(videos.replace('ForceBack', 'ForcePopBack'), underlay('ForcePopBack')), as('opaque'));
  assert.equal(found.moves.length, 0);
  assert.equal(found.doubts.length, 1);
  // Niveau différent (vidéos ForceBack, fond ForcePopBack) : dessiné après de toute façon.
  assert.equal(pupLayerOrder(pack(videos, underlay('ForcePopBack')), as('opaque')).moves.length, 0);
  // ForcePop et ForceOn : niveau au-dessus, déjà devant.
  for (const mode of ['ForcePop', 'ForceOn']) assert.equal(pupLayerOrder(pack(videos, underlay(mode)), as('opaque')).moves.length, 0);
  // Pas un fond par son nom, pas plein écran, ou listé avant : intact.
  assert.equal(pupLayerOrder(pack(videos, underlay('ForceBack', 'Frame')), as('opaque')).moves.length, 0);
  assert.equal(pupLayerOrder(pack(videos, underlay('ForceBack', 'Underlays', '"2,0,0,100,50"')), as('opaque')).moves.length, 0);
  assert.equal(pupLayerOrder(pack(underlay('ForceBack'), videos), as('opaque')).moves.length, 0);
  // D'un autre parent : ils ne se recouvrent pas.
  assert.equal(pupLayerOrder(pack(videos, underlay('ForceBack', 'Underlays', '"0,0,0,100,100"')), as('opaque')).moves.length, 0);
  // Image inconnue : signalé seulement.
  found = pupLayerOrder(pack(videos, underlay('ForceBack')), as('unknown'));
  assert.equal(found.moves.length, 0);
  assert.equal(found.doubts.length, 1);
  assert.equal(found.text, pack(videos, underlay('ForceBack')));
  // Sans image par défaut : le fond passe par une playlist (passe 0), rien à dire.
  found = pupLayerOrder(pack(videos, '15,Underlays,,,0,ForceBack,,"2,0,0,100,100"'), as('unknown'));
  assert.equal(found.moves.length + found.doubts.length, 0);
});

test('Stargate : écran 19 « Backglass » après l’écran 12 « BackglassVideos », ligne sans fin de ligne finale', () => {
  const text = [HEAD, '12,BackglassVideos,,,0,ForceBack,,"2,10,10,80,80"', '14,Other,,,0,ForceBack,,"2,5,5,10,10"', '19,Backglass,bg,bg.png,0,ForceBack,,"2,0,0,100,100"'].join('\r\n');
  const found = pupLayerOrder(text, as('opaque'));
  assert.deepEqual(order(found.text), [19, 12, 14]);
  assert.ok(found.text.endsWith('\r\n'));
});
