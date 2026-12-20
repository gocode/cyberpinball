// VPX 10.9 (PinCab, 19/12/2026, 10.9.0-7328) montre sa fenêtre de jeu dès le chargement et y dessine son
// propre écran (logo « Visual pinball », barre « PREPARING »). Cyber Pinball retirait le sien dès que cette
// fenêtre existait. Invariants : sous 10.9 la fenêtre ne vaut pas « table à l'écran » tant que le journal ne
// dit pas « Startup done » puis « Static PreRender done » ; sous 10.8 rien ne change ; la retenue n'est jamais
// sans fin ; le journal d'une partie précédente ne compte pas. Et surtout (20/12/2026, première version figée
// sur la borne) : c'est la fenêtre de Cyber Pinball qui passe devant, jamais celle de VPX qui est déplacée.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';
import { REPO_ROOT } from './i18n-scan';
import { coverAbovePlayer, coverReleaseMove, holdLoadingScreen, vpxDrawsOwnLoading, vpxLaunchLog, vpxLoadFinished, VPX_LOAD_HOLD_BLIND_MS, VPX_LOAD_HOLD_MAX_MS } from '../index';

const at = (s: number) => new Date(2026, 11, 19, 18, 55, s, 0).getTime();
const line = (s: number, text: string) => `2026-12-19 18:55:${String(s).padStart(2, '0')}.000 INFO  [Main] [X::Y@1] ${text}`;
const GAME = [line(34, 'Starting VPX - v10.9.0 Beta (Rev. 7328)'), line(36, 'Playfield window gained focus'), line(37, 'Loading Textures... 83%')].join('\n');
const DONE = [GAME, line(41, 'Startup done'), line(41, 'Performing prerendering of static parts.'), line(42, 'Static PreRender done')].join('\n');

test('seul un VPX 10.9 ou plus dessine son chargement', () => {
  assert.equal(vpxDrawsOwnLoading('10.9.0-7328'), true);
  assert.equal(vpxDrawsOwnLoading('10.10.0'), true);
  assert.equal(vpxDrawsOwnLoading('11.0.0'), true);
  assert.equal(vpxDrawsOwnLoading('10.8.1-5436'), false);
  assert.equal(vpxDrawsOwnLoading('10.7.4'), false);
  assert.equal(vpxDrawsOwnLoading(undefined), false);
});

test('la table n\'est dessinée qu\'après « Startup done » puis « Static PreRender done »', () => {
  assert.equal(vpxLoadFinished(GAME), false);
  assert.equal(vpxLoadFinished([GAME, line(41, 'Startup done')].join('\n')), false);
  assert.equal(vpxLoadFinished(DONE), true);
  // 10.8 : le prérendu est noté avant « Startup done », il ne suffit pas.
  assert.equal(vpxLoadFinished([line(40, 'Static PreRender done'), line(41, 'Startup done')].join('\n')), false);
});

test('retenue : tant que le chargement n\'est pas fini ; libérée à la fin', () => {
  assert.equal(holdLoadingScreen({ sinceMs: 1000, log: GAME }), 'hold');
  assert.equal(holdLoadingScreen({ sinceMs: 1000, log: DONE }), 'release');
});

test('retenue jamais sans fin : journal muet ou jamais prêt', () => {
  assert.equal(holdLoadingScreen({ sinceMs: VPX_LOAD_HOLD_BLIND_MS - 1, log: '' }), 'hold');
  assert.equal(holdLoadingScreen({ sinceMs: VPX_LOAD_HOLD_BLIND_MS, log: '' }), 'release');
  assert.equal(holdLoadingScreen({ sinceMs: VPX_LOAD_HOLD_BLIND_MS + 1, log: GAME }), 'hold');
  assert.equal(holdLoadingScreen({ sinceMs: VPX_LOAD_HOLD_MAX_MS, log: GAME }), 'release');
});

test('le journal d\'une partie précédente ne compte pas', () => {
  const old = [line(10, 'Starting VPX - v10.9.0'), line(15, 'Startup done'), line(16, 'Static PreRender done')].join('\n');
  assert.equal(vpxLaunchLog(old, at(34)), '');
  assert.equal(vpxLoadFinished(vpxLaunchLog(old + '\n' + GAME, at(34))), false);
  assert.equal(vpxLoadFinished(vpxLaunchLog(old + '\n' + DONE, at(34))), true);
});

// --- La couverture : une fenêtre de Cyber Pinball devant VPX, rendue sous lui ---

type Win = { handle: bigint; title: string; visible: boolean; minimized: boolean; topmost: boolean };
const COVER = 100n;
const PLAYER = 200n;
const OTHER = 300n;

/** Une pile de fenêtres de Windows (la plus haute d'abord) et les deux appels que la couverture y fait. */
function fakeStack(initial: Win[]) {
  let stack = [...initial];
  const moves: string[] = [];
  const api = {
    list: (filter: (w: any) => boolean) => stack.filter(filter),
    setTopmost: (w: Win, on: boolean) => {
      const at = stack.findIndex((x) => x.handle === w.handle);
      const [self] = stack.splice(at, 1);
      self!.topmost = on;
      if (on) stack.unshift(self!);
      else stack.splice(stack.findIndex((x) => !x.topmost), 0, self!);
      moves.push(`setTopmost ${w.handle} ${on}`);
      return true;
    },
    placeBelow: (w: Win, after: Win) => {
      const at = stack.findIndex((x) => x.handle === w.handle);
      const [self] = stack.splice(at, 1);
      self!.topmost = after.topmost;
      stack.splice(stack.findIndex((x) => x.handle === after.handle) + 1, 0, self!);
      moves.push(`placeBelow ${w.handle} sous ${after.handle}`);
      return true;
    },
  };
  return { api, moves, order: () => stack.map((w) => w.handle), stack: () => stack };
}
const cover = (): Win => ({ handle: COVER, title: 'Cyber Pinball — Playfield', visible: true, minimized: false, topmost: false });
const player = (topmost = false): Win => ({ handle: PLAYER, title: 'Visual Pinball Player', visible: true, minimized: false, topmost });
const other = (): Win => ({ handle: OTHER, title: 'Bureau', visible: true, minimized: false, topmost: false });

test('couverture : devant VPX dès le lancement, rangée sous lui au repère, VPX jamais déplacé', async () => {
  const { createLoadCover } = require(path.join(REPO_ROOT, 'app', 'dist', 'vpx-cover.js')) as { createLoadCover: (handle: bigint, log: (l: string) => void, api: never) => any; COVER_VERIFY_TRIES: number };
  const s = fakeStack([other(), cover()]);
  const logs: string[] = [];
  const c = createLoadCover(COVER, (l) => logs.push(l), s.api as never);
  assert.equal(c.start(), true);
  assert.equal(s.order()[0], COVER, 'devant tout dès le lancement, avant que VPX existe');
  // La fenêtre de VPX paraît, au premier plan ordinaire : elle ne passe pas devant la couverture.
  s.stack().splice(1, 0, player());
  c.keep(['Visual Pinball Player']);
  assert.deepEqual(s.order().slice(0, 2), [COVER, PLAYER]);
  assert.deepEqual(s.moves.filter((m) => m.includes(String(PLAYER))), [], 'VPX n\'est jamais déplacé');
  // Le repère du journal : la couverture se range juste sous VPX et perd le premier plan permanent.
  c.release(['Visual Pinball Player']);
  assert.deepEqual(s.order().slice(0, 2), [PLAYER, COVER]);
  assert.equal(s.stack().find((w) => w.handle === COVER)!.topmost, false);
  assert.equal(c.verify(['Visual Pinball Player']).above, true);
  assert.deepEqual(s.moves.filter((m) => m.includes(String(PLAYER)) && !m.includes('sous')), [], 'aucun appel sur la fenêtre de VPX lui-même');
});

test('couverture : VPX passé devant pendant le chargement est dépassé de nouveau ; au repère, VPX au premier plan permanent', async () => {
  const { createLoadCover } = require(path.join(REPO_ROOT, 'app', 'dist', 'vpx-cover.js')) as { createLoadCover: (handle: bigint, log: (l: string) => void, api: never) => any; COVER_VERIFY_TRIES: number };
  const s = fakeStack([cover(), other()]);
  const c = createLoadCover(COVER, () => {}, s.api as never);
  c.start();
  // VPX se met au premier plan permanent, devant la couverture.
  s.stack().unshift(player(true));
  c.keep(['Visual Pinball Player']);
  assert.equal(s.order()[0], COVER, 'la couverture est repassée devant');
  // Au repère, VPX est au premier plan permanent : la couverture le quitte (sinon elle resterait devant).
  assert.equal(coverReleaseMove({ topmost: true }), 'untop');
  c.release(['Visual Pinball Player']);
  assert.equal(s.stack().find((w) => w.handle === COVER)!.topmost, false);
  assert.ok(s.order().indexOf(PLAYER) < s.order().indexOf(COVER));
});

test('couverture : une couverture encore devant VPX après la libération est remise dessous, puis on abandonne', async () => {
  const { createLoadCover, COVER_VERIFY_TRIES } = require(path.join(REPO_ROOT, 'app', 'dist', 'vpx-cover.js')) as { createLoadCover: (handle: bigint, log: (l: string) => void, api: never) => any; COVER_VERIFY_TRIES: number };
  // Windows ne tient pas l'ordre demandé : la couverture reste devant.
  const stuck = fakeStack([cover(), player()]);
  const c = createLoadCover(COVER, () => {}, { ...stuck.api, placeBelow: () => true, setTopmost: () => true } as never);
  c.release(['Visual Pinball Player']);
  let last = c.verify(['Visual Pinball Player']);
  for (let i = 1; i < COVER_VERIFY_TRIES - 1; i++) last = c.verify(['Visual Pinball Player']);
  assert.equal(last.giveUp, false);
  assert.equal(c.verify(['Visual Pinball Player']).giveUp, true, 'dernier recours : ramener VPX au premier plan');
});

test('couverture : annulée (partie finie avant la libération), elle quitte le premier plan permanent', async () => {
  const { createLoadCover } = require(path.join(REPO_ROOT, 'app', 'dist', 'vpx-cover.js')) as { createLoadCover: (handle: bigint, log: (l: string) => void, api: never) => any; COVER_VERIFY_TRIES: number };
  const s = fakeStack([other(), cover()]);
  const c = createLoadCover(COVER, () => {}, s.api as never);
  c.start();
  c.cancel();
  assert.equal(s.stack().find((w) => w.handle === COVER)!.topmost, false);
  assert.equal(c.active, false);
});

test('couverture : fenêtre absente ou réduite, rien n\'est retenu', async () => {
  const { createLoadCover } = require(path.join(REPO_ROOT, 'app', 'dist', 'vpx-cover.js')) as { createLoadCover: (handle: bigint, log: (l: string) => void, api: never) => any; COVER_VERIFY_TRIES: number };
  assert.equal(createLoadCover(COVER, () => {}, fakeStack([other()]).api as never).start(), false);
  assert.equal(createLoadCover(COVER, () => {}, fakeStack([{ ...cover(), minimized: true }]).api as never).start(), false);
});

test('pile : la couverture est devant la fenêtre de jeu', () => {
  const stack = [{ handle: 1n, topmost: true }, { handle: 2n, topmost: false }];
  assert.equal(coverAbovePlayer(stack, 1n, 2n), true);
  assert.equal(coverAbovePlayer(stack, 2n, 1n), false);
  assert.equal(coverAbovePlayer(stack, 9n, 2n), false);
  assert.equal(coverReleaseMove({ topmost: false }), 'below-player');
});

test('le launcher couvre le chargement sans jamais déplacer la fenêtre de VPX', () => {
  const src = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'launcher.ts'), 'utf8');
  assert.match(src, /vpxDrawsOwnLoading\(opts\.version\) \? opts\.cover\?\.\(\)/);
  assert.match(src, /holdLoadingScreen\(/);
  // La leçon du 20/12/2026 : VPX descendu sous Cyber Pinball ne remontait plus (table figée derrière l'écran).
  assert.doesNotMatch(src, /placeWindowBelow\(player/);
  assert.doesNotMatch(src, /setTopmost\(player/);
  // Pas de reprise du premier plan, de « partie à l'écran » ni de relais avant la fin de la retenue.
  assert.match(src, /player && !playingSince && !failure/);
  assert.match(src, /player && !failure && !cover\?\.active && player\.title !== VR_PREVIEW_TITLE/);
  assert.match(src, /player && playingSince && !foreground && !failure/);
  // Une partie qui finit pendant la retenue rend le premier plan permanent.
  assert.match(src.slice(src.indexOf('const finish = (exitCode')), /^[^]{0,200}cover\?\.cancel\(\)/);
  const front = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'frontend.ts'), 'utf8');
  assert.match(front, /cover: playfieldHandle/);
  const mod = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'vpx-cover.ts'), 'utf8');
  assert.doesNotMatch(mod.replace(/^\s*\/\/.*$/gm, ''), /bringToFront|closeWindow|hideWindow/, 'la couverture ne touche jamais à l\'activation de VPX');
});
