// Écrans de Future Pinball en partie (18/12/2026), trois défauts relevés sur une borne :
//  1. la fenêtre de fronton du jeu restait PETITE au milieu de l'écran du DMD, le fronton gardant l'image du
//     front-end : posée sur tout l'écran du fronton pendant la partie (futurepinball-backbox) ;
//  2. le DMD n'était pas recopié sur l'écran DMD : dmdext absent de l'installation gérée (futurepinball-dmdext) ;
//  3. le composant dmdext du manifeste : GPL-2.0, jamais livré avec l'installateur, empreinte fixée.
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import {
  describeFuturePinballDmdStatus,
  describeFuturePinballHud,
  describeGameWindow,
  futurePinballBackboxTargets,
  futurePinballDmdMirror,
  futurePinballDmdStatus,
  futurePinballOwnWindows,
  futurePinballPlayfieldWindow,
  prepareFuturePinballDmdext,
  type BackboxWindowLike,
  type Rect,
} from '../index';
import { REPO_ROOT } from './i18n-scan';

const PLAYFIELD: Rect = { x: 0, y: 0, width: 3840, height: 2160 };
const DMD: Rect = { x: 3840, y: 90, width: 1920, height: 1080 };
const BACKGLASS: Rect = { x: 5760, y: 101, width: 1920, height: 1080 };

let handles = 0n;
function win(pid: number, rect: Rect, extra: Partial<BackboxWindowLike> = {}): BackboxWindowLike {
  return { handle: ++handles, pid, title: 'Future Pinball', className: 'FuturePinball', visible: true, minimized: false, rect, ...extra };
}

test('fronton : la petite fenêtre du jeu au milieu de l’écran du DMD est posée sur tout l’écran du fronton', () => {
  const main = win(7, PLAYFIELD);
  const small = win(7, { x: 4300, y: 400, width: 640, height: 360 });
  const other = win(8, { x: 100, y: 100, width: 300, height: 200 }); // un autre processus : jamais touché
  const targets = futurePinballBackboxTargets([main, small, other], 7, PLAYFIELD, BACKGLASS);
  assert.deepEqual(targets, [{ window: small, to: BACKGLASS }]);
  assert.notEqual(targets[0]!.to, BACKGLASS, 'une copie : la place du rôle n’est pas partagée');
});

test('fronton : la fenêtre du playfield n’est jamais déplacée, même seule ou plus petite que son écran', () => {
  const only = win(7, { x: 10, y: 10, width: 1280, height: 720 });
  assert.deepEqual(futurePinballBackboxTargets([only], 7, PLAYFIELD, BACKGLASS), [], 'une seule fenêtre : c’est le playfield');
  const windowed = win(7, { x: 500, y: 300, width: 1600, height: 900 });
  const small = win(7, { x: 4300, y: 400, width: 640, height: 360 });
  assert.equal(futurePinballPlayfieldWindow([small, windowed], PLAYFIELD), windowed, 'celle qui recouvre l’écran du playfield');
  assert.deepEqual(futurePinballBackboxTargets([small, windowed], 7, PLAYFIELD, BACKGLASS).map((t) => t.window), [small]);
  // Aucune ne recouvre le playfield : la plus grande reste le playfield.
  const far = win(7, { x: 4000, y: 0, width: 1600, height: 900 });
  assert.equal(futurePinballPlayfieldWindow([small, far], PLAYFIELD), far);
});

test('fronton : déjà sur son écran, réduite, invisible, ou borne sans fronton : rien n’est déplacé', () => {
  const main = win(7, PLAYFIELD);
  assert.deepEqual(futurePinballBackboxTargets([main, win(7, BACKGLASS)], 7, PLAYFIELD, BACKGLASS), [], 'déjà en place');
  assert.deepEqual(futurePinballBackboxTargets([main, win(7, DMD, { minimized: true })], 7, PLAYFIELD, BACKGLASS), [], 'réduite');
  assert.deepEqual(futurePinballBackboxTargets([main, win(7, DMD, { visible: false })], 7, PLAYFIELD, BACKGLASS), [], 'invisible');
  assert.deepEqual(futurePinballBackboxTargets([main, win(7, { x: 4300, y: 400, width: 640, height: 360 })], 7, PLAYFIELD, undefined), [], 'borne sans fronton : le jeu fait comme il veut');
  assert.deepEqual(futurePinballBackboxTargets([main, win(7, { x: 4300, y: 400, width: 0, height: 0 })], 7, PLAYFIELD, BACKGLASS), [], 'sans taille');
  assert.deepEqual(futurePinballBackboxTargets([main, win(7, { x: 4300, y: 400, width: 640, height: 360 }, { className: 'Autre' })], 7, PLAYFIELD, BACKGLASS), [], 'ni la classe du jeu ni « Backbox » : pas une fenêtre de fronton');
  assert.equal(futurePinballBackboxTargets([main, win(7, { x: 4300, y: 400, width: 640, height: 360 }, { className: 'Autre', title: 'Future Pinball - Backbox' })], 7, PLAYFIELD, BACKGLASS).length, 1, 'titrée « Backbox »');
});

test('fronton : les fenêtres du jeu sont décrites au journal (titre, classe, place) pour trancher la cause', () => {
  const line = describeGameWindow(win(7, { x: 4300, y: 400, width: 640, height: 360 }, { framed: true }));
  assert.match(line, /Future Pinball.*\[FuturePinball\].*640 × 360 en \(4300, 400\)/);
  assert.match(line, /avec cadre/);
  assert.equal(futurePinballOwnWindows([win(7, PLAYFIELD), win(8, PLAYFIELD)], 7).length, 1);
});

function tmp(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'cp-fpdmd-'));
}
function touch(file: string, content = ''): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}

test('DMD recopié : dmdext téléchargé, son DmdDevice.ini et le FP Intercept posés à côté du jeu, sans rien écraser', () => {
  const root = tmp();
  const dmdext = path.join(root, 'tools', 'dmdext');
  const game = path.join(root, 'game');
  touch(path.join(dmdext, 'dmdext.exe'));
  touch(path.join(dmdext, 'ini-template', 'DmdDevice.ini'), '[virtualdmd]\nenabled = true\n');
  touch(path.join(dmdext, 'Future Pinball', 'OpenGL32.dll'), 'intercept');
  touch(path.join(game, 'Future Pinball.exe'));
  assert.deepEqual(futurePinballDmdStatus({ gameDir: game }, [dmdext]), { ok: false, reason: 'no-ini', dir: dmdext });
  assert.equal(futurePinballDmdMirror({ gameDir: game }, 'D:\\t\\Masters.fpt', fs.existsSync, [dmdext]), undefined, 'sans DmdDevice.ini : rien ne se lance');

  const done = prepareFuturePinballDmdext(dmdext, game);
  assert.deepEqual(done, { ini: 'written', intercept: 'written', errors: [] });
  assert.equal(fs.readFileSync(path.join(dmdext, 'DmdDevice.ini'), 'utf8'), '[virtualdmd]\nenabled = true\n');
  assert.equal(fs.readFileSync(path.join(game, 'OpenGL32.dll'), 'utf8'), 'intercept');
  assert.deepEqual(futurePinballDmdStatus({ gameDir: game }, [dmdext]), { ok: true, dir: dmdext, intercept: true });
  assert.equal(describeFuturePinballDmdStatus(futurePinballDmdStatus({ gameDir: game }, [dmdext])), undefined, 'tout est en place : rien à dire');
  const mirror = futurePinballDmdMirror({ gameDir: game }, 'D:\\t\\Masters of the Universe.fpt', fs.existsSync, [dmdext]);
  assert.equal(mirror?.file, path.join(dmdext, 'dmdext.exe'));
  assert.deepEqual(mirror?.args.slice(0, 2), ['mirror', '--source=futurepinball']);
  assert.equal(mirror?.args.at(-1), `--use-ini=${path.join(dmdext, 'DmdDevice.ini')}`);

  // Le DmdDevice.ini du joueur et un OpenGL32.dll déjà là ne sont jamais écrasés.
  fs.writeFileSync(path.join(dmdext, 'DmdDevice.ini'), 'du joueur');
  fs.writeFileSync(path.join(game, 'OpenGL32.dll'), 'autre');
  assert.deepEqual(prepareFuturePinballDmdext(dmdext, game), { ini: 'present', intercept: 'present', errors: [] });
  assert.equal(fs.readFileSync(path.join(dmdext, 'DmdDevice.ini'), 'utf8'), 'du joueur');
  assert.equal(fs.readFileSync(path.join(game, 'OpenGL32.dll'), 'utf8'), 'autre');
});

test('DMD recopié : ce qui manque est dit au journal, jamais un DMD silencieusement absent', () => {
  const root = tmp();
  const game = path.join(root, 'game');
  touch(path.join(game, 'Future Pinball.exe'));
  assert.deepEqual(futurePinballDmdStatus({ gameDir: game }), { ok: false, reason: 'no-dmdext' });
  assert.match(describeFuturePinballDmdStatus({ ok: false, reason: 'no-dmdext' })!, /dmdext est absent/);
  touch(path.join(game, 'dmdext.exe'));
  touch(path.join(game, 'DmdDevice.ini'));
  const status = futurePinballDmdStatus({ gameDir: game });
  assert.deepEqual(status, { ok: true, dir: game, intercept: false });
  assert.match(describeFuturePinballDmdStatus(status)!, /OpenGL32\.dll/, 'dmdext sans le FP Intercept : le DMD recopié resterait vide');
  const noIni = tmp();
  touch(path.join(noIni, 'dmdext.exe'));
  assert.match(describeFuturePinballDmdStatus(futurePinballDmdStatus({ gameDir: noIni }))!, /sans son DmdDevice\.ini/);
  // Une archive sans modèle ni intercept : dit, sans erreur.
  const bare = tmp();
  touch(path.join(bare, 'dmdext.exe'));
  assert.deepEqual(prepareFuturePinballDmdext(bare, game), { ini: 'no-template', intercept: 'no-source', errors: [] } satisfies ReturnType<typeof prepareFuturePinballDmdext>);
  // Une copie qui échoue est dite, et la partie se lance quand même.
  const failing = prepareFuturePinballDmdext(bare, path.join(root, 'autre'), {
    exists: (p) => /ini-template|Future Pinball[\\/]OpenGL32/.test(p) || false,
    copy: () => {
      throw new Error('accès refusé');
    },
  });
  assert.equal(failing.ini, 'failed');
  assert.equal(failing.intercept, 'failed');
  assert.equal(failing.errors.length, 2);
});

test('composant dmdext du manifeste : GPL-2.0, téléchargé à la demande chez son auteur, jamais livré avec l’installateur', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'packages', 'installer', 'components.json'), 'utf8').replace(/^\uFEFF/, '')) as { components: { id: string; distribution: string; url: string; sha256: string; size: number; license: string; source?: string; installDir: string; executable?: string }[] };
  const dmdext = manifest.components.find((c) => c.id === 'dmdext');
  assert.ok(dmdext, 'composant dmdext');
  assert.equal(dmdext.distribution, 'on-demand', 'jamais embarqué : la GPL ne nous oblige à rien d’autre qu’à ne pas modifier ni lier');
  assert.match(dmdext.url, /^https:\/\/github\.com\/freezy\/dmd-extensions\/releases\/download\//);
  assert.match(dmdext.sha256, /^[0-9a-f]{64}$/);
  assert.ok(dmdext.size > 1_000_000);
  assert.match(dmdext.license, /^GPL-2\.0/);
  assert.equal(dmdext.source, 'https://github.com/freezy/dmd-extensions', 'son code source est donné');
  assert.equal(dmdext.executable, 'dmdext.exe');
  // Aucun programme de dmdext dans ce que l'installateur livre (extraResources, fichiers du paquet).
  const builder = fs.readdirSync(path.join(REPO_ROOT, 'app')).filter((f) => /electron-builder|builder\.(json|ya?ml)/i.test(f));
  for (const f of builder) assert.doesNotMatch(fs.readFileSync(path.join(REPO_ROOT, 'app', f), 'utf8'), /dmdext/i, `${f} ne livre pas dmdext`);
});

test('branchement : veille du fronton chaque seconde pendant la partie, dmdext préparé avant elle, rien en partie simulée', () => {
  const frontend = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'frontend.ts'), 'utf8');
  const zen = frontend.slice(frontend.indexOf('async function playPinballFx('), frontend.indexOf('async function play(table'));
  assert.match(zen, /const backboxWatch =\s*simulated === undefined && command && fp && !fpCut\s*\? createFuturePinballBackboxWatch\(\{[^}]*pid: \(\) => launched\?\.pid,[^}]*roleRect: \(role\) => roleRects\.find\(\(r\) => r\.role === role\)\?\.rect,[^}]*moveWindow: setWindowBounds,/);
  assert.match(zen, /setInterval\(\(\) => \{\s*const stack = \(\) => listWindows\(\(w\) => w\.visible\);\s*backboxWatch\?\.tick\(\);/);
  assert.match(zen, /ensureFuturePinballDmdext\(loc\.root, fpInstalled, \{ wantsDmd: Boolean\(menuAssignments\.dmd\)/, 'dmdext seulement sur une borne qui a un écran DMD');
  assert.match(zen, /fpInstalled && loc\.root && mode === undefined && !simulatedDisplays\(\)/, 'ni réglage d’affichage, ni essai simulé');
  assert.match(zen, /dmdextDirs: fpDmdextDirs/);
});

test('minuteurs : aucun rappel créé avant le lancement du jeu ne lit `game` (const pas encore initialisée : ReferenceError au 1er tick, PinCab 19/12/2026)', () => {
  const frontend = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'frontend.ts'), 'utf8');
  const zen = frontend.slice(frontend.indexOf('async function playPinballFx('), frontend.indexOf('async function play(table'));
  const launch = zen.search(/\n  const game =\s*\n\s*simulated !== undefined \|\| !command/);
  assert.ok(launch > 0, 'le lancement du jeu est repéré');
  const before = zen.slice(0, launch).replace(/\/\/.*$/gm, '');
  // Avant lui, seule la fin automatique d'une partie d'essai (appelée par le jeu une fois lancé) nomme `game`.
  const reads = [...before.matchAll(/(?<![\w.])game\.(\w+)/g)].map((m) => m[1]);
  assert.deepEqual(reads.filter((r) => r !== 'stop'), [], 'les minuteurs lisent `launched?.pid`');
  assert.match(zen.slice(launch), /^[^]{0,900}?\n  launched = game;/, 'le jeu lancé est rangé dans `launched` aussitôt');
});

test('HUD : sur une borne à fronton ou à écran DMD le cadre et le logo sont dits au journal, un PC de bureau n’en entend pas parler', () => {
  assert.equal(describeFuturePinballHud({ backglass: false, dmd: false, bam: true }), undefined, 'PC de bureau : rien dit, rien touché');
  assert.match(describeFuturePinballHud({ backglass: true, dmd: true, bam: true })!, /fronton et écran DMD.*Hide overlays.*Hide FP logo.*Reality\.dat/);
  assert.match(describeFuturePinballHud({ backglass: false, dmd: true, bam: false })!, /écran DMD ; sans BAM/);
  // Invariant : tant qu'aucune source ne démontre la place de ces réglages, rien n'écrit dans les fichiers cfg de BAM.
  const sources = ['futurepinball-hud.ts', 'futurepinball-dmdext.ts', 'futurepinball-backbox.ts'].map((f) => fs.readFileSync(path.join(REPO_ROOT, 'packages', 'core', 'src', f), 'utf8')).join('\n');
  assert.doesNotMatch(sources.replace(/\/\/.*$/gm, ''), /path\.join\([^)]*['"`]BAM['"`]/, 'aucune écriture dans BAM\\*.cfg d’après une supposition');
  const frontend = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'frontend.ts'), 'utf8');
  assert.match(frontend, /describeFuturePinballHud\(\{ backglass: Boolean\(menuAssignments\.backglass\), dmd: Boolean\(menuAssignments\.dmd\), bam: Boolean\(fpInstall\?\.loader\) \}\)/);
});
