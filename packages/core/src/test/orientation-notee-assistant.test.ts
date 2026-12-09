// Signalement d'un joueur (6/12/2026) : Windows mis en portrait par lui-même, la question « Bureau
// Windows tourné par Cyber Pinball » (legacyOrientation) revenait après chaque passage dans
// l'assistant, et chaque réponse changeait l'orientation de Windows (donc celle de Pinball FX3).
// Cause : à l'enregistrement, l'assistant ne gardait playfield.windowsRotation que si l'écran n'était
// pas dans son orientation d'origine, et effaçait celle que la réponse avait notée.
// Invariant : l'assistant garde l'orientation de jeu déjà notée tant que rien ne la contredit, et ne
// change rien pour une borne qui n'en a pas.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { toPhysicalScreen } from '../fingerprint';
import { currentFlipperEdge, edgeAfterRotation, FLIPPER_EDGES, rotatedDisplay, rotationDelta } from '../layout';
import type { Cabinet, FlipperEdge, ObservedDisplay, Rotation } from '../model';
import { parseSimulatedDisplays } from '../offscreen';
import { legacyOrientation, ORIENTATION_FILE, playfieldWindowsRotation, rotateSimulated, SessionOrientation, sessionScreens, wantedOrientations, withSimulatedOrientations, readSimulatedOrientations } from '../sessionorientation';
import { vpxOrientationFix } from '../vpx';
import { emptyCabinet } from './fixtures';
import { REPO_ROOT } from './i18n-scan';

const ROTATIONS: Rotation[] = [0, 90, 180, 270];

/** Le calcul d'avant la correction, recopié tel quel pour comparer. */
function before(display: ObservedDisplay, origin: Rotation | undefined): Rotation | undefined {
  return origin !== undefined && display.rotation !== origin ? display.rotation : undefined;
}

const fixture = (name: string): ObservedDisplay[] => {
  const file = path.join(REPO_ROOT, 'packages', 'core', 'ecrans-simules', name);
  return parseSimulatedDisplays(JSON.parse(fs.readFileSync(file, 'utf8')), file);
};

/** Une borne que l'ancien assistant a configurée : le joueur a mis Windows à `playing` lui-même. */
function setup(name: string): { base: ObservedDisplay; playing: Rotation; edge: FlipperEdge; old: Cabinet } | undefined {
  for (const display of fixture(name)) {
    const straight = rotatedDisplay(display, rotationDelta(0, display.rotation));
    for (const edge of FLIPPER_EDGES) {
      const fix = vpxOrientationFix(straight, edge);
      if (!fix || fix.rotation === 0) continue;
      const turned = rotatedDisplay(straight, fix.rotation);
      const screen = toPhysicalScreen(turned);
      const savedEdge = edgeAfterRotation(edge, fix.rotation);
      const old: Cabinet = { ...emptyCabinet(), screens: [screen], roles: { playfield: screen.fingerprint }, playfield: { flipperEdge: savedEdge } };
      return { base: straight, playing: fix.rotation, edge: savedEdge, old };
    }
  }
  return undefined;
}

for (const name of ['borne.json', 'pc-dev.json', 'poste-deux-ecrans.json', 'un-ecran.json']) {
  for (const giveBack of [true, false]) {
    test(`${name} : la question ne revient pas après l'assistant (réponse giveBack=${giveBack})`, () => {
      const s = setup(name);
      if (!s) return;
      const { base, playing, old } = s;
      const fp = old.roles.playfield!;
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-notee-'));
      const file = path.join(dir, ORIENTATION_FILE);
      const sim = path.join(dir, 'sim.json');
      // Windows, tourné par le joueur lui-même, dans son réglage.
      rotateSimulated(sim, base.gdiName, playing, true);
      const displays = () => withSimulatedOrientations([base], readSimulatedOrientations(sim));
      const rotate = (gdi: string, rotation: Rotation, persist: boolean) => rotateSimulated(sim, gdi, rotation, persist);
      const launch = (cabinet: Cabinet) => {
        const session = new SessionOrientation({ file, screens: () => sessionScreens(displays(), cabinet), rotate });
        session.start(wantedOrientations(cabinet));
        return session;
      };

      let cabinet: Cabinet = old;
      let session = launch(cabinet);
      assert.deepEqual(legacyOrientation(cabinet, displays()[0]), { playing, origin: 0, desktopTurned: true }, 'la question s\'affiche');
      // La réponse du joueur (answerLegacy) : l'orientation de jeu est notée, Windows la rend ou la garde.
      cabinet = { ...cabinet, playfield: { ...cabinet.playfield!, windowsRotation: playing } };
      if (giveBack) session.giveBack(fp, 0);
      else session.want(fp, playing);
      session.handOver();

      for (let pass = 1; pass <= 3; pass++) {
        // L'assistant démarre, le joueur le parcourt sans rien changer, puis il enregistre.
        session = launch(cabinet);
        const display = displays()[0]!;
        const edge = currentFlipperEdge(cabinet, display)!;
        const origin = session.origin(fp);
        const layout = playfieldWindowsRotation({ display, origin, edge, previous: cabinet });
        assert.equal(layout, playing, `passage ${pass} : l'orientation de jeu notée est reprise`);
        if (!giveBack) assert.equal(before(display, origin), undefined, 'avant la correction, elle était effacée');
        cabinet = { ...cabinet, playfield: { flipperEdge: edge, windowsRotation: layout } };
        session.handOver();
        assert.equal(legacyOrientation(cabinet, displays()[0]), undefined, `passage ${pass} : la question ne revient pas`);
      }
    });
  }
}

test('une borne sans orientation notée : même résultat qu\'avant, pour toute rotation, origine, bord et modèle précédent', () => {
  const display = fixture('borne.json')[0]!;
  const fp = toPhysicalScreen(display).fingerprint;
  const origins: (Rotation | undefined)[] = [undefined, ...ROTATIONS];
  const previouses: (Cabinet | undefined)[] = [
    undefined,
    emptyCabinet(),
    ...[...FLIPPER_EDGES].map((e): Cabinet => ({ ...emptyCabinet(), screens: [toPhysicalScreen(display)], roles: { playfield: fp }, playfield: { flipperEdge: e } })),
  ];
  let count = 0;
  for (const rotation of ROTATIONS) {
    const shown = rotatedDisplay(display, rotationDelta(rotation, display.rotation));
    for (const origin of origins) {
      for (const previous of previouses) {
        for (const edge of FLIPPER_EDGES) {
          assert.equal(playfieldWindowsRotation({ display: shown, origin, edge, previous }), before(shown, origin), `rotation ${rotation}, origine ${origin}, bord ${edge}`);
          count++;
        }
      }
    }
  }
  assert.ok(count > 100);
});

test('une rotation de jeu nouvelle remplace l\'ancienne ; un autre écran, un autre bord ou une autre orientation ne la reprennent pas', () => {
  const display = fixture('borne.json')[0]!;
  const noted: Rotation = 90;
  const shown = rotatedDisplay(display, rotationDelta(noted, display.rotation));
  const screen = toPhysicalScreen(shown);
  const edge: FlipperEdge = 'bottom';
  const previous: Cabinet = { ...emptyCabinet(), screens: [screen], roles: { playfield: screen.fingerprint }, playfield: { flipperEdge: edge, windowsRotation: noted } };
  // Repris : même écran, même orientation, même bord, rien tourné par la session.
  assert.equal(playfieldWindowsRotation({ display: shown, origin: noted, edge, previous }), noted);
  // Nouvelle rotation de jeu (l'assistant a tourné l'écran) : elle remplace l'ancienne.
  const turned = rotatedDisplay(shown, 90);
  assert.equal(playfieldWindowsRotation({ display: turned, origin: noted, edge, previous }), turned.rotation);
  // Écran tourné par la session (origine différente) : sa rotation, comme avant.
  assert.equal(playfieldWindowsRotation({ display: shown, origin: 0, edge, previous }), noted);
  // Autre écran : empreinte différente.
  const other = { ...previous, roles: { playfield: 'autre-empreinte' } };
  assert.equal(playfieldWindowsRotation({ display: shown, origin: noted, edge, previous: other }), undefined);
  // Bord des flippers changé dans l'assistant.
  for (const e of FLIPPER_EDGES) {
    if (e !== currentFlipperEdge(previous, shown)) assert.equal(playfieldWindowsRotation({ display: shown, origin: noted, edge: e, previous }), undefined, `bord ${e}`);
  }
  // L'écran n'est plus dans l'orientation notée.
  const elsewhere = rotatedDisplay(shown, 180);
  assert.equal(playfieldWindowsRotation({ display: elsewhere, origin: elsewhere.rotation, edge, previous }), undefined);
});
