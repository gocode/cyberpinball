// Videos of a PuP-Pack drawn half a screen away on the backglass (Pulp Fiction and Back to the
// Future, 2 December 2026): their screen 5 (full DMD) is positioned on 2, and the plugin drew
// everything positioned on "5" inside that pack screen, on the backglass.
// Invariants: the source of a CustomPos names a physical display; a pack without such a chain
// keeps its places to the pixel; a display the cabinet lacks shows nothing (pup-layout.ts, and
// patch 18 of the compiled VPX).

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pupScreensIssues } from '../pup-check';
import { pupDrawnDisplays, pupLayout, pupPlacements } from '../pup-layout';
import { parseScreens, pupDmdRoot, pupWindows } from '../puppack';

const HEADER = 'ScreenNum,ScreenDes,PlayList,PlayFile,Loopit,Active,Priority,CustomPos';
const screens = (...lines: string[]) => parseScreens([HEADER, ...lines].join('\r\n'));
const line = (num: number, mode: string, customPos = '') => `${num},"Screen ${num}",,,,${mode},,${customPos ? `"${customPos}"` : ''}`;
const nums = (found: { num: number }[]) => found.map((p) => p.num);

test('chain 7 → 5 → 2: the screen positioned on 5 stays on the full DMD', () => {
  const pack = screens(line(2, 'ForceBack'), line(5, 'ForceBack', '2,0,50,100,50'), line(7, 'ForceBack', '5,10,20,30,40'));
  assert.equal(pupLayout(pack).display(7), 5);
  assert.equal(pupLayout(pack).display(5), 2);
  assert.deepEqual(pupPlacements(pack, 'dmd', 1920, 1080), [{ num: 7, x: 192, y: 216, w: 576, h: 432 }]);
  assert.deepEqual(pupPlacements(pack, 'backglass', 1920, 1080), [
    { num: 2, x: 0, y: 0, w: 1920, h: 1080 },
    { num: 5, x: 0, y: 540, w: 1920, h: 540 },
  ]);
});

test('without a chain, windows and rectangles are those of the pack as before', () => {
  const pack = screens(
    line(0, 'ForceBack'),
    line(1, 'Off'),
    line(2, 'ForceBack'),
    line(5, 'ForceBack', '5,0,0,100,100'),
    line(6, 'ForceBack'),
    line(11, 'ForceBack', '2,12.7,13.5,74.8,74.6'),
    line(12, 'ForcePop', '5,0,-28.65,100,100'),
    line(13, 'ForceBack', '11,0,0,50,50'),
    line(14, 'ForceBack', '7,1,2,3,4'),
    line(15, 'ForceBack'),
  );
  assert.deepEqual(pupPlacements(pack, 'topper', 1280, 720), [{ num: 0, x: 0, y: 0, w: 1280, h: 720 }]);
  // Screen 6 is not drawn: 2 has content and no screen links the two displays.
  assert.deepEqual(pupPlacements(pack, 'backglass', 1920, 1080), [
    { num: 2, x: 0, y: 0, w: 1920, h: 1080 },
    { num: 11, x: 243, y: 145, w: 1436, h: 805 },
    { num: 13, x: 0, y: 0, w: 960, h: 540 },
  ]);
  assert.deepEqual(pupPlacements(pack, 'dmd', 1920, 1080), [
    { num: 5, x: 0, y: 0, w: 1920, h: 1080 },
    { num: 12, x: 0, y: -309, w: 1920, h: 1080 },
  ]);
  // 7 is not a display: 14 follows the pack screen 7, which nothing places.
  assert.equal(pupLayout(pack).display(14), 7);
  // 15 has no position and is no display: nowhere.
  assert.equal(pupLayout(pack).display(15), 15);
});

test('a display the cabinet lacks shows nothing: no fallback on another window', () => {
  const pack = screens(line(2, 'ForceBack'), line(11, 'ForceBack', '5,0,0,100,100'), line(12, 'ForceBack', '3,0,0,100,100'), line(5, 'Off', '2,0,0,100,100'));
  // The backglass keeps only its own screen; 11 is for the full DMD, 12 for the playfield.
  assert.deepEqual(nums(pupPlacements(pack, 'backglass', 1920, 1080)), [2]);
  assert.deepEqual(nums(pupPlacements(pack, 'dmd', 1920, 1080)), [11]);
  assert.deepEqual(pupWindows(pack), { topper: false, backglass: true, dmd: true });
  assert.equal(pupDmdRoot(pack), 5);
  assert.deepEqual(pupDrawnDisplays(pupLayout(screens(line(12, 'ForceBack', '3,0,0,100,100'))), 'dmd'), []);
});

test('two displays of a window show together when the pack positions one on the other', () => {
  const pack = screens(line(2, 'ForceBack', '6,0,0,100,50'), line(6, 'ForceBack'), line(11, 'ForceBack', '2,0,0,100,100'));
  assert.deepEqual(pupDrawnDisplays(pupLayout(pack), 'backglass'), [2, 6]);
  assert.deepEqual(nums(pupPlacements(pack, 'backglass', 1920, 1080)), [2, 6, 11]);
});

test('flag 6 draws the screen inside its parent; screens positioned on each other go nowhere', () => {
  assert.equal(pupLayout(screens(line(2, 'ForceBack'), line(5, 'ForceBack', '2,0,0,100,100'), line(8, 'ForceBack', '5,0,0,50,50,6'))).display(8), 2);
  assert.equal(pupLayout(screens(line(7, 'ForceBack', '8,0,0,100,100'), line(8, 'ForceBack', '7,0,0,100,100'))).display(7), 8);
});

test('Pulp Fiction: 5 positioned on 2 and 2 on 5, the full DMD video leaves the backglass', () => {
  // Lines of the pack, in its order.
  const pack = screens(
    line(4, 'ForcePopBack', '2,15.4,18.3,69,62.6'),
    line(5, 'ForceBack', '2,0,0,100,100'),
    line(7, 'ForceBack', '5,0,0,100,100'),
    line(2, 'Off', '5,4.1,56,92,40.8'),
  );
  assert.deepEqual(nums(pupPlacements(pack, 'backglass', 1920, 1080)), [4, 5]);
  assert.deepEqual(pupPlacements(pack, 'dmd', 1920, 1080), [{ num: 7, x: 0, y: 0, w: 1920, h: 1080 }]);
});

test('check of a screens.pup: chain, repeated screen, overflow, unsupported source', () => {
  const pack = screens(
    line(2, 'ForceBack'),
    line(5, 'ForceBack', '2,0,0,100,100'),
    line(11, 'ForceBack', '5,0,0,100,100'),
    line(12, 'ForceBack', '2,50,0,60,100'),
    line(13, 'ForceBack', '99,0,0,100,100'),
    line(12, 'ForceBack', '2,50,0,60,100'),
  );
  assert.deepEqual(pupScreensIssues(pack), [
    { kind: 'duplicate', screen: 12 },
    { kind: 'chain', screen: 11, source: 5, sourceOn: 2 },
    { kind: 'overflow', screen: 12 },
    { kind: 'unsupportedSource', screen: 13, source: 99 },
  ]);
  // Source 99: the plugin ignores the position, the screen keeps its own number.
  assert.equal(pupLayout(pack).display(13), 13);
});
