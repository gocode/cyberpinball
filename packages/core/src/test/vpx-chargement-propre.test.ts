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
import { coverAbovePlayer, coverReleaseMove, holdLoadingScreen, holeLine, loadingVerdict, vpxDrawsOwnLoading, vpxLaunchLog, vpxLoadFinished, VPX_LOAD_HOLD_BLIND_MS, VPX_LOAD_HOLD_MAX_MS } from '../index';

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
  assert.match(src, /vpxDrawsOwnLoading\(opts\.version\) \|\| opts\.sternHold \? opts\.cover\?\.\(\)/);
  assert.match(src, /loadingVerdict\(/);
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

// --- Table UnSpike (21/12/2026) : l'écran de chargement devant du lancement aux boutons rendus, sous 10.8 comme 10.9 ---
// Borne, Jaws en 10.8 : la fenêtre de VPX (3,9 s) valait « table à l'écran » : le chargement était retiré, la
// priorité de VPX montée (arrêt de 167 ms), puis la retenue Stern le remettait 110 ms plus tard : la table
// se voyait un instant. Guardians en 10.9 : la couverture rendait la main au repère du journal, la retenue Stern
// reprenait la même fenêtre et les deux se disputaient l'ordre. Un seul tenant, levé quand les boutons sont lus.

const GAME_108 = '';

test('retenue Stern : ni la fenêtre de VPX ni son journal ne libèrent la couverture, 10.8 comme 10.9', () => {
  for (const vpxOwnLoading of [false, true]) {
    for (const [sinceMs, log] of [[0, ''], [1000, GAME], [20_000, DONE], [VPX_LOAD_HOLD_MAX_MS + 1, DONE]] as const) {
      assert.equal(loadingVerdict({ sternHolding: true, vpxOwnLoading, sinceMs, log }), 'hold', `${vpxOwnLoading} ${sinceMs}`);
    }
  }
  // Retenue levée (boutons lus) : 10.8 libère aussitôt, 10.9 suit son journal.
  assert.equal(loadingVerdict({ sternHolding: false, vpxOwnLoading: false, sinceMs: 0, log: GAME_108 }), 'release');
  assert.equal(loadingVerdict({ sternHolding: false, vpxOwnLoading: true, sinceMs: 1000, log: GAME }), 'hold');
  assert.equal(loadingVerdict({ sternHolding: false, vpxOwnLoading: true, sinceMs: 1000, log: DONE }), 'release');
});

test('invariant : table UnSpike, aucun instant sans écran de chargement devant du lancement aux boutons rendus', () => {
  const { createLoadCover } = require(path.join(REPO_ROOT, 'app', 'dist', 'vpx-cover.js')) as { createLoadCover: (handle: bigint, log: (l: string) => void, api: never) => any };
  for (const own of [false, true]) {
    const s = fakeStack([other(), cover()]);
    const logs: string[] = [];
    const c = createLoadCover(COVER, (l: string) => logs.push(l), s.api as never);
    assert.equal(c.start(), true);
    let sternHolding = true;
    let playing = false;
    let released = false;
    const covered = () => s.order()[0] === COVER;
    const frames: boolean[] = [];
    // Un tour de 250 ms (launcher.ts) : même décision que le lanceur.
    for (let t = 0; t <= 30_000; t += 250) {
      if (t === 3_900) s.stack().splice(1, 0, player()); // la fenêtre de VPX paraît (10.8 : table prête ; 10.9 : son chargement)
      if (t === 25_000) sternHolding = false; // la machine Stern lit ses boutons
      if (!released) {
        const verdict = t < 3_900 ? 'hold' : loadingVerdict({ sternHolding, vpxOwnLoading: own, sinceMs: t - 3_900, log: own ? (t > 10_000 ? DONE : GAME) : '' });
        if (verdict === 'hold') c.keep(['Visual Pinball Player']);
        else {
          if (own || true) assert.equal(sternHolding, false, 'jamais libérée avant les boutons');
          c.release(['Visual Pinball Player']);
          released = true;
          playing = true;
        }
      }
      if (!released) frames.push(covered());
      if (t < 25_000) assert.equal(playing, false, `onPlaying jamais avant les boutons (t=${t})`);
    }
    assert.ok(frames.length > 90 && frames.every(Boolean), 'devant à chaque tour, du lancement aux boutons');
    assert.equal(c.holes, 0, 'aucun trou vu');
    assert.equal(playing, true);
    assert.ok(s.order().indexOf(PLAYER) < s.order().indexOf(COVER), 'rendue sous VPX aux boutons');
    assert.match(holeLine(c.holes, 25_000), /aucun trou/);
  }
});

test('un trou (VPX passé devant en premier plan permanent) est remis devant et compté', () => {
  const { createLoadCover } = require(path.join(REPO_ROOT, 'app', 'dist', 'vpx-cover.js')) as { createLoadCover: (handle: bigint, log: (l: string) => void, api: never) => any };
  const s = fakeStack([cover(), other()]);
  const c = createLoadCover(COVER, () => {}, s.api as never);
  c.start();
  s.stack().unshift(player(true));
  c.keep(['Visual Pinball Player']);
  assert.equal(c.holes, 1);
  assert.equal(s.order()[0], COVER);
  assert.match(holeLine(c.holes, 4000), /^\[avertissement\] Chargement : 1 instant\(s\) sans écran/);
});

test('câblage : un seul tenant (couverture du lanceur), priorité de VPX aux boutons rendus seulement', () => {
  const src = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'launcher.ts'), 'utf8');
  assert.match(src, /vpxDrawsOwnLoading\(opts\.version\) \|\| opts\.sternHold \? opts\.cover\?\.\(\)/, 'la couverture est posée au lancement pour toute table UnSpike');
  assert.match(src, /loadingVerdict\(\{ sternHolding/);
  assert.match(src, /holeLine\(cover\.holes/);
  const front = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'frontend.ts'), 'utf8');
  assert.match(front, /active: \(\) => sternBoot !== undefined, held: endLaunch[^]*sternHold, onClosing/);
  assert.match(front, /launcherHolds \? undefined : coverGame\(/, 'la retenue Stern ne pose pas une seconde couverture sur la même fenêtre');
  assert.match(front, /watchSternReady\(sternGame, sternLaunched, game\.pid, played\.file, \(\) => game\.coverActive\?\.\(\) === true\)/);
  // onPlaying (priorité de VPX, tuneGameProcess) n'est appelé qu'une fois la retenue levée : le lanceur ne l'appelle pas tant que la couverture tient.
  assert.match(src, /if \(!cover\?\.active\) \{\s+playingSince = Date\.now\(\);/);
  assert.match(front, /table est à l.{1,2}écran avant la fin de la retenue/, 'ligne de journal qui dit un trou');
});

test('une machine Stern qui ne démarre jamais : la couverture tenue jusqu\'aux boutons est levée au plafond, le joueur est prévenu', () => {
  const R = require(path.join(__dirname, '..', '..', '..', '..', 'app', 'dist', 'unspike-ready.js'));
  const logFile = path.join(fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'cp-plafond-')), 'vpx.log');
  let clock = Date.now();
  let held = false; // sternBoot !== undefined
  const timeouts: number[] = [];
  const lines: string[] = [];
  const watch = R.startSpikeReady({
    logFile, since: clock, everyMs: 3_600_000, now: () => clock,
    cover: { show: () => { held = true; }, close: () => { held = false; } },
    log: (l: string) => lines.push(l), onTimeout: (s: number) => void timeouts.push(s),
  });
  const verdict = (version: string) => loadingVerdict({ sternHolding: held, vpxOwnLoading: vpxDrawsOwnLoading(version), sinceMs: R.SPIKE_READY_CAP_MS * 2, log: '' });
  for (const version of ['10.8.1-5436', '10.9.0-7328']) assert.equal(verdict(version), 'hold', `${version} : retenue tant que le plafond n'est pas passé`);
  clock += R.SPIKE_READY_CAP_MS;
  watch.poll();
  assert.equal(held, false, 'la couverture est levée au plafond');
  assert.deepEqual(timeouts, [60]);
  for (const version of ['10.8.1-5436', '10.9.0-7328']) assert.equal(verdict(version) === 'hold' && !vpxDrawsOwnLoading(version), false, `${version} : plus retenue par Stern`);
  assert.equal(loadingVerdict({ sternHolding: false, vpxOwnLoading: false, sinceMs: 0, log: '' }), 'release', 'sans retenue Stern ni écran propre de VPX, rien ne tient');
  const src = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'frontend.ts'), 'utf8');
  assert.match(src, /onTimeout: \(\) => \{ sternStuck = true; broadcast\(\); \}/, 'le plafond lève sternStuck');
  assert.match(src, /La machine Stern ne démarre pas\. Appuie sur Exit pour quitter la table\./, 'message clair au joueur');
  assert.match(src, /sternStuck && zone\.place === 'over'\) gameNotices\.line\(sternStuckNotice\(\)\)/, 'le message est affiché');
  assert.match(lines.join('\n'), /écran de chargement levé/);
});
