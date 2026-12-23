// PuP-Pack joué par une table de Future Pinball sur borne (19/12/2026) : le DMD recopié par dmdext ne recouvre pas
// celui du pack, les fenêtres de PinUpPlayer.exe sont posées sur leurs écrans et passées devant le fronton du jeu.
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { REPO_ROOT } from './i18n-scan';
import { describeUnusablePacks, futurePinballPackScreens, futurePinballPupPlan } from '../futurepinball-pup';

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}
interface Win {
  handle: bigint;
  pid: number;
  title: string;
  className: string;
  visible: boolean;
  minimized: boolean;
  rect: Rect;
}

const watchModule = require(path.join(REPO_ROOT, 'app', 'dist', 'futurepinball-pup.js')) as {
  MAX_PUP_MOVES: number;
  MAX_PUP_RAISES: number;
  createFuturePinballPupWatch(opts: {
    pupPids(): number[];
    gamePids(): (number | undefined)[];
    roleRect(role: 'topper' | 'backglass' | 'dmd'): Rect | undefined;
    windows(): Win[];
    moveWindow(w: Win, r: Rect): boolean;
    raiseWindow(w: Win): boolean;
    stopDmdMirror?(): void;
    log(line: string): void;
  }): { tick(): void; roles(): string[] };
};

const BACKGLASS: Rect = { x: 5760, y: 101, width: 1920, height: 1080 };
const DMD: Rect = { x: 3840, y: 90, width: 1920, height: 1080 };
const roleRect = (role: 'topper' | 'backglass' | 'dmd') => (role === 'backglass' ? BACKGLASS : role === 'dmd' ? DMD : undefined);

const win = (handle: bigint, pid: number, title: string, rect: Rect, className = 'x'): Win => ({ handle, pid, title, className, visible: true, minimized: false, rect });

/** Pile de la partie MOTU : le fronton de Future Pinball (pid 7) au-dessus de la fenêtre du fronton de PinUP Player (pid 9, en (3840, 0) d'après son ini). */
const motu = () => [
  win(10n, 7, 'Future Pinball - Backbox Display', { ...BACKGLASS }, 'FuturePinball'),
  win(11n, 9, 'PUPSCREEN2', { x: 3840, y: 0, width: 1920, height: 1080 }),
  win(12n, 9, 'PUPSCREEN5', { x: 5760, y: 0, width: 1920, height: 1080 }),
  win(1n, 7, 'Future Pinball', { x: 0, y: 0, width: 3840, height: 2160 }, 'FuturePinball'),
];

test('plan : chaque fenêtre de PinUpPlayer posée sur l\'écran de son rôle, les écrans inconnus laissés', () => {
  const windows = [...motu(), win(13n, 9, 'PUPSCREEN3', { x: 0, y: 0, width: 3840, height: 2160 }), win(14n, 9, 'PinUP Player', { x: 1, y: 1, width: 10, height: 10 })];
  const plan = futurePinballPupPlan({ windows, pupPids: [9], gamePids: [7], roleRect });
  assert.deepEqual(
    plan.place.map((p) => [p.window.title, p.role, p.to]),
    [['PUPSCREEN2', 'backglass', BACKGLASS], ['PUPSCREEN5', 'dmd', DMD]],
    'le fronton en (3840, 0) va sur l\'écran du fronton, le FullDMD en (5760, 0) sur l\'écran du DMD (l\'inverse de PinUpPlayer.ini)',
  );
  assert.deepEqual(plan.roles, ['backglass', 'dmd']);
});

test('plan : le fronton de Future Pinball au-dessus du pack est dépassé, pas le plateau qui ne le recouvre pas', () => {
  const plan = futurePinballPupPlan({ windows: motu(), pupPids: [9], gamePids: [7], roleRect });
  assert.deepEqual(plan.raise.map((r) => [r.window.title, r.over.title]), [['PUPSCREEN2', 'Future Pinball - Backbox Display']]);
  // Le pack déjà au-dessus : rien à relever.
  const [fp, a, b, main] = motu();
  const above = futurePinballPupPlan({ windows: [a!, b!, fp!, main!], pupPids: [9], gamePids: [7], roleRect });
  assert.deepEqual(above.raise, []);
  // Une fenêtre qui n'est ni du jeu ni de dmdext (le front-end, une infobulle) n'est pas dépassée.
  const stranger = futurePinballPupPlan({ windows: [win(99n, 55, 'autre', { ...BACKGLASS }), a!, b!], pupPids: [9], gamePids: [7], roleRect });
  assert.deepEqual(stranger.raise, []);
});

test('plan : fenêtre réduite, cachée ou sans écran de rôle : laissée', () => {
  const [, a] = motu();
  assert.deepEqual(futurePinballPupPlan({ windows: [{ ...a!, minimized: true }], pupPids: [9], gamePids: [7], roleRect }).place, []);
  assert.deepEqual(futurePinballPupPlan({ windows: [a!], pupPids: [9], gamePids: [7], roleRect: () => undefined }).place, []);
  assert.deepEqual(futurePinballPupPlan({ windows: [a!], pupPids: [], gamePids: [7], roleRect }).roles, []);
});

function watchFixture(windows: () => Win[], pup = [9]) {
  const lines: string[] = [];
  const moves: string[] = [];
  const raises: string[] = [];
  let dmdStops = 0;
  const watch = watchModule.createFuturePinballPupWatch({
    pupPids: () => pup,
    gamePids: () => [7, undefined],
    roleRect,
    windows,
    moveWindow: (w, r) => (moves.push(`${w.title}:${r.x},${r.y}`), true),
    raiseWindow: (w) => (raises.push(w.title), true),
    stopDmdMirror: () => void dmdStops++,
    log: (line) => lines.push(line),
  });
  return { watch, lines, moves, raises, stops: () => dmdStops };
}

test('suivi : PinUpPlayer.exe posé et passé devant le fronton, dmdext arrêté une fois quand le pack prend l\'écran DMD', () => {
  const f = watchFixture(motu);
  f.watch.tick();
  f.watch.tick();
  assert.deepEqual(f.moves.slice(0, 2), ['PUPSCREEN2:5760,101', 'PUPSCREEN5:3840,90']);
  assert.deepEqual(f.raises, ['PUPSCREEN2', 'PUPSCREEN2']);
  assert.equal(f.stops(), 1, 'dmdext arrêté une seule fois');
  assert.ok(f.lines.some((l) => /PuP-Pack dessine le DMD/.test(l)));
  assert.ok(f.lines.some((l) => /PUPSCREEN2 de PinUP Player passée devant/.test(l)));
  assert.deepEqual(f.watch.roles(), ['backglass', 'dmd']);
});

test('suivi : un pack qui ne dessine que le fronton laisse dmdext tourner ; pas de PinUP Player, rien à faire', () => {
  const f = watchFixture(() => motu().filter((w) => w.title !== 'PUPSCREEN5'));
  f.watch.tick();
  assert.equal(f.stops(), 0);
  const none = watchFixture(motu, []);
  none.watch.tick();
  assert.deepEqual([none.moves, none.raises], [[], []]);
});

test('suivi : un jeu qui reprendrait sa place ne déclenche pas de bataille sans fin', () => {
  const f = watchFixture(motu);
  for (let i = 0; i < 200; i++) f.watch.tick();
  assert.equal(f.moves.filter((m) => m.startsWith('PUPSCREEN2')).length, watchModule.MAX_PUP_MOVES);
  assert.equal(f.raises.length, watchModule.MAX_PUP_RAISES);
});

test('packs de la table : le DMD du pack (écran 5) ou le fronton sont lus dans son screens.pup', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fp-pup-'));
  try {
    assert.deepEqual(futurePinballPackScreens(dir), { packs: [], backglass: false, fullDmd: false, unusable: [], usable: false }, 'aucun pupvideos');
    const header = 'ScreenNum,ScreenDes,PlayList,PlayFile,Loopit,Active,Priority,CustomPos\r\n';
    const pack = (name: string, lines: string) => {
      fs.mkdirSync(path.join(dir, 'pupvideos', name), { recursive: true });
      fs.writeFileSync(path.join(dir, 'pupvideos', name, 'screens.pup'), header + lines);
    };
    pack('fronton', '2,Backglass,,,0,ForceON,0,\r\n');
    assert.deepEqual(futurePinballPackScreens(dir), { packs: ['fronton'], backglass: true, fullDmd: false, unusable: [], usable: true });
    pack('dmd', '5,FullDMD,,,0,ForceON,0,\r\n');
    const both = futurePinballPackScreens(dir);
    assert.equal(both.fullDmd, true);
    assert.deepEqual(both.packs.sort(), ['dmd', 'fronton']);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('branchement : dmdext épargné quand le pack de la table dessine le DMD, le suivi de PinUP Player tourne chaque seconde avec celui du fronton', () => {
  const frontend = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'frontend.ts'), 'utf8');
  const zen = frontend.slice(frontend.indexOf('async function playPinballFx('), frontend.indexOf('async function play(table'));
  // Le PinUP Player de la borne est décrit (un pack sans pilote ne compte pas), sauf quand Cyber Pup joue le pack à sa place.
  assert.match(zen, /futurePinballPackScreens\(table\.folder, fpPackPinup\(table\.file, table\.folder\)\)/, 'les écrans du pack suivent la décision de Cyber Pup');
  const launch = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'cyberpup-launch.ts'), 'utf8');
  assert.match(launch, /pupVideos: pinupPupVideos\(\)/, 'sans Cyber Pup, le PinUP Player de la borne est décrit');
  assert.match(zen, /describeUnusablePacks\(fpPackScreens\)/);
  assert.match(zen, /fp && !\(fpPackScreens\?\.unusable\.length && !fpPackScreens\.usable\)\s*\? createFuturePinballPupWatch/, 'pas de suivi de PinUP Player quand aucun pack ne peut tourner');
  assert.match(zen, /wantsDmd: Boolean\(menuAssignments\.dmd\) && !fpPackScreens\?\.fullDmd/);
  assert.match(zen, /fp\?\.dmdMirror && !fpPackScreens\?\.fullDmd && !fpCut \? startDmdMirror/);
  assert.match(zen, /const pupWatch =\s*simulated === undefined && command && fp && !\(fpPackScreens\?\.unusable\.length && !fpPackScreens\.usable\)\s*\? createFuturePinballPupWatch\(\{\s*pupPids,\s*gamePids: \(\) => \[launched\?\.pid, dmdMirror\?\.pid\(\)\]/);
  assert.match(zen, /raiseWindow: \(w\) => setTopmost\(w, true\)/, 'sans activer la fenêtre : le jeu garde le clavier');
  assert.match(zen, /backboxWatch\?\.tick\(\);[^]*?pupWatch\?\.tick\(\);/);
  // pupPids couvre PinUpPlayer.exe ET PinUpDisplay.exe (PINUP_PLAYER_PROCESSES), plus seulement ce dernier.
  assert.match(zen, /const pupPids = pupPlayerPids;/);
});

// Classe de problème (PinCab, 19/12/2026) : un PuP-Pack qui ne peut pas tourner était traité comme s'il dessinait. Le pack
// FP_PE_MOTU_CE exige PinUP Player 2.0 (usePuPDriver.ini : Driver = PinUPDisplayX2.exe), la borne n'a que la 1.5 : la table
// affichait "Pinup Player version is incorrect", le fronton restait vide et dmdext était sauté.
test('un pack qui exige PinUP Player 2.0 sans son pilote ne compte ni pour le fronton ni pour le DMD', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fp-pup-driver-'));
  try {
    const header = 'ScreenNum,ScreenDes,PlayList,PlayFile,Loopit,Active,Priority,CustomPos\r\n';
    const pack = path.join(dir, 'table', 'pupvideos', 'FP_PE_MOTU_CE');
    fs.mkdirSync(pack, { recursive: true });
    fs.writeFileSync(path.join(pack, 'screens.pup'), header + '2,Backglass,,,0,ForceON,0,\r\n5,FullDMD,,,0,ForceON,0,\r\n');
    fs.writeFileSync(path.join(pack, 'usePuPDriver.ini'), '; pilote\r\n[PINUP]\r\nDriver = PinUPDisplayX2.exe\r\n');
    const system = path.join(dir, 'PinUPSystem');
    fs.mkdirSync(path.join(system, 'PUPVideos'), { recursive: true });
    fs.writeFileSync(path.join(system, 'PinUpPlayer.exe'), '');
    const table = path.join(dir, 'table');
    const pinup = { pupVideos: path.join(system, 'PUPVideos') };
    // Sans description de PinUP Player : comme avant (le pack dessine).
    assert.equal(futurePinballPackScreens(table).fullDmd, true);
    // PinUP Player 1.5 (pas de PinUPDisplayX2.exe) : le pack est inutilisable.
    const without = futurePinballPackScreens(table, pinup);
    assert.deepEqual(without, { packs: ['FP_PE_MOTU_CE'], backglass: false, fullDmd: false, unusable: [{ pack: 'FP_PE_MOTU_CE', driver: 'PinUPDisplayX2.exe' }], usable: false });
    assert.match(describeUnusablePacks(without).join('\n'), /PinUP Player 2\.0 \(PinUPDisplayX2\.exe\)[^]*dmdext/);
    // PinUP Player 2.0 installé : le pack dessine.
    fs.writeFileSync(path.join(system, 'PinUPDisplayX2.exe'), '');
    const withDriver = futurePinballPackScreens(table, pinup);
    assert.deepEqual([withDriver.backglass, withDriver.fullDmd, withDriver.unusable.length, withDriver.usable], [true, true, 0, true]);
    // Un pilote 1.5 demandé (ou pas de usePuPDriver.ini) : jamais inutilisable.
    fs.writeFileSync(path.join(pack, 'usePuPDriver.ini'), '[PINUP]\r\nDriver=PinUPDisplayX.exe\r\n');
    fs.rmSync(path.join(system, 'PinUPDisplayX2.exe'));
    assert.equal(futurePinballPackScreens(table, pinup).unusable.length, 0);
    fs.rmSync(path.join(pack, 'usePuPDriver.ini'));
    assert.equal(futurePinballPackScreens(table, pinup).fullDmd, true);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
