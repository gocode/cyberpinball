// Backbox de Future Pinball réparti sur le fronton et l'écran du DMD (19/12/2026) : zones, proportions, décision, mode de BAM.
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { REPO_ROOT } from './i18n-scan';
import { BAM_BACKUP_SUFFIX, BAM_CFG_SIZE, backboxModeShowsAll, bamCfgWithBackboxMode, ensureFuturePinballBackboxMode, readBamBackboxMode } from '../futurepinball-bam';
import { backboxCutPieces, backboxWindowFits, backboxZonesOf, backboxZoneRect, containRect, createBackboxLoadGate, decideBackboxCut, describeBackboxCutSkipped, NEVER_HUNG_MS, PINEVENT_V2_ZONES } from '../futurepinball-decoupe';

const SCREEN = { width: 1920, height: 1080 };

test('découpe : les zones PinEvent V2 retombent sur les rectangles relevés sur la borne (1920 × 1080)', () => {
  assert.deepEqual(backboxZoneRect(PINEVENT_V2_ZONES.translite, SCREEN), { x: 460, y: 0, width: 996, height: 628 });
  assert.deepEqual(backboxZoneRect(PINEVENT_V2_ZONES.panel, SCREEN), { x: 692, y: 738, width: 528, height: 282 });
});

test('découpe : les zones suivent la taille de la fenêtre (même proportion), jamais de pixels codés en dur', () => {
  const small = backboxZoneRect(PINEVENT_V2_ZONES.translite, { width: 1280, height: 720 });
  assert.deepEqual(small, { x: 307, y: 0, width: 664, height: 419 });
  const big = backboxZoneRect(PINEVENT_V2_ZONES.panel, { width: 3840, height: 2160 });
  assert.deepEqual(big, { x: 1384, y: 1476, width: 1056, height: 564 });
});

test('découpe : une zone tient en entier sur son écran, centrée, proportions gardées (la preuve de la borne)', () => {
  // Translite 996 × 628 sur 1920 × 1080 : 1713 × 1080 centré en x=103 ; panneau 528 × 282 : 1920 × 1025 en y=27.
  assert.deepEqual(containRect({ width: 996, height: 628 }, SCREEN), { x: 103, y: 0, width: 1713, height: 1080 });
  assert.deepEqual(containRect({ width: 528, height: 282 }, SCREEN), { x: 0, y: 27, width: 1920, height: 1025 });
  for (const [w, h] of [[996, 628], [528, 282], [100, 900], [3000, 600]] as const) {
    const r = containRect({ width: w, height: h }, SCREEN);
    assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.width <= SCREEN.width && r.y + r.height <= SCREEN.height, `${w}×${h} dans l'écran`);
    assert.ok(Math.abs(r.width / r.height - w / h) < 0.02 * (w / h) + 0.01, `${w}×${h} proportions`);
  }
});

test('découpe : la fenêtre du jeu doit être 16/9 ; sinon aucune pièce', () => {
  assert.equal(backboxWindowFits({ width: 1920, height: 1080 }), true);
  assert.equal(backboxWindowFits({ width: 1280, height: 720 }), true);
  assert.equal(backboxWindowFits({ width: 1920, height: 1200 }), false);
  assert.equal(backboxWindowFits({ width: 1000, height: 1000 }), false);
  assert.equal(backboxWindowFits({ width: 0, height: 0 }), false);
  assert.deepEqual(backboxCutPieces(PINEVENT_V2_ZONES, { width: 1920, height: 1200 }, SCREEN, SCREEN), []);
  const pieces = backboxCutPieces(PINEVENT_V2_ZONES, SCREEN, SCREEN, SCREEN);
  assert.deepEqual(pieces.map((p) => p.role), ['backglass', 'dmd']);
  // Le translite occupe tout le fronton (étiré, sans bande noire) ; le panneau garde ses proportions sur l'écran du DMD.
  assert.deepEqual(pieces[0]!.dest, { x: 0, y: 0, width: 1920, height: 1080 });
  assert.deepEqual(pieces[1]!.dest, { x: 0, y: 27, width: 1920, height: 1025 });
  // Quel que soit l'écran du fronton (4K, 1280 × 1024…), le translite le remplit en entier.
  for (const screen of [{ width: 3840, height: 2160 }, { width: 1280, height: 1024 }, SCREEN]) {
    assert.deepEqual(backboxCutPieces(PINEVENT_V2_ZONES, SCREEN, screen, SCREEN)[0]!.dest, { x: 0, y: 0, width: screen.width, height: screen.height });
  }
});

test('découpe : la famille se lit dans le script ou le nom du fichier de la table', () => {
  assert.equal(backboxZonesOf("'FullDMD - PinEvent V2 only supports FullDMD!\r\n", 'x.fpt'), PINEVENT_V2_ZONES);
  assert.equal(backboxZonesOf(undefined, "Masters (PinEvent V2, FizX - 1.41).fpt"), PINEVENT_V2_ZONES);
  assert.equal(backboxZonesOf('Sub Table_Init\r\nEnd Sub', 'Autre table.fpt'), undefined);
  assert.equal(backboxZonesOf('PinEvent V1 seulement', 'Autre.fpt'), undefined);
});

const facts = (over: Partial<Parameters<typeof decideBackboxCut>[0]> = {}) => ({ script: 'PinEvent V2', tableFile: 't.fpt', backglassScreen: SCREEN, dmdScreen: SCREEN, packDraws: false, bamShowsAll: true, ...over });

test('découpe : seulement avec fronton ET DMD, sans PuP-Pack qui dessine, famille connue, BAM montrant tout', () => {
  assert.deepEqual(decideBackboxCut(facts()), { cut: true, zones: PINEVENT_V2_ZONES });
  assert.deepEqual(decideBackboxCut(facts({ backglassScreen: undefined })), { cut: false, reason: 'no-backglass' });
  assert.deepEqual(decideBackboxCut(facts({ dmdScreen: undefined })), { cut: false, reason: 'no-dmd' });
  assert.deepEqual(decideBackboxCut(facts({ packDraws: true })), { cut: false, reason: 'pup-pack' });
  assert.deepEqual(decideBackboxCut(facts({ script: 'rien', tableFile: 'z.fpt' })), { cut: false, reason: 'unknown-family' });
  assert.deepEqual(decideBackboxCut(facts({ bamShowsAll: false })), { cut: false, reason: 'bam-mode' });
  for (const reason of ['no-backglass', 'no-dmd', 'pup-pack', 'unknown-family', 'bam-mode'] as const) assert.ok(describeBackboxCutSkipped(reason).length > 5);
});

function cfg(mode: number): Buffer {
  const b = Buffer.alloc(BAM_CFG_SIZE);
  for (let i = 0; i < b.length; i++) b[i] = (i * 31 + 7) & 0xff;
  b.writeInt32LE(mode, 0x910);
  return b;
}
function bamDir(files: Record<string, Buffer>): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-decoupe-'));
  for (const [rel, data] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), data);
  }
  return dir;
}
const bamFacts = (dir: string) => ({ bamDir: dir, tableName: 'T', backglass: true, packDrawsBackglass: false, wanted: 'backglass' as const });
const modeOf = (dir: string) => readBamBackboxMode(fs.readFileSync(path.join(dir, 'cfg', 'T.cfg')));

test('BAM « Backglass » (mode 2) : réglé depuis « import from FP », jamais par-dessus un mode choisi, repris depuis notre Full width', () => {
  const fresh = bamDir({ 'cfg/T.cfg': cfg(0) });
  const done = ensureFuturePinballBackboxMode(bamFacts(fresh));
  assert.equal(done.action, 'written');
  assert.equal(modeOf(fresh), 2);
  assert.deepEqual(fs.readFileSync(path.join(fresh, 'cfg', 'T.cfg')), bamCfgWithBackboxMode(cfg(0), 2));
  assert.deepEqual(fs.readFileSync(path.join(fresh, 'cfg', 'T.cfg' + BAM_BACKUP_SUFFIX)), cfg(0));
  assert.equal(backboxModeShowsAll(done), true);
  // Deuxième partie : déjà réglé, ça montre tout.
  const again = ensureFuturePinballBackboxMode(bamFacts(fresh));
  assert.deepEqual(again, { action: 'skipped', reason: 'already-set' });
  assert.equal(backboxModeShowsAll(again), true);

  // Un joueur qui a choisi un autre mode est obéi, et la découpe n'a pas lieu.
  const chosen = bamDir({ 'cfg/T.cfg': cfg(3) });
  const refused = ensureFuturePinballBackboxMode(bamFacts(chosen));
  assert.deepEqual(refused, { action: 'skipped', reason: 'mode-chosen', detail: '3' });
  assert.equal(backboxModeShowsAll(refused), false);
  assert.equal(modeOf(chosen), 3);

  // Notre ancien Full width (sauvegarde déjà posée) est repris, sans écraser la sauvegarde d'origine.
  const old = bamDir({ 'cfg/T.cfg': cfg(0) });
  ensureFuturePinballBackboxMode({ bamDir: old, tableName: 'T', backglass: true, packDrawsBackglass: false });
  assert.equal(modeOf(old), 4);
  const migrated = ensureFuturePinballBackboxMode(bamFacts(old));
  assert.equal(migrated.action, 'written');
  assert.equal(modeOf(old), 2);
  assert.deepEqual(fs.readFileSync(path.join(old, 'cfg', 'T.cfg' + BAM_BACKUP_SUFFIX)), cfg(0), 'la sauvegarde reste celle d\'origine');

  // Un Full width choisi à la main (aucune sauvegarde de nous) reste.
  const manual = bamDir({ 'cfg/T.cfg': cfg(4) });
  assert.equal(ensureFuturePinballBackboxMode(bamFacts(manual)).action, 'skipped');
  assert.equal(modeOf(manual), 4);
});

test('découpe : branchée dans la partie de Future Pinball, sans dmdext ni déplacement du fronton, écrans noirs dessous', () => {
  const frontend = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'frontend.ts'), 'utf8');
  assert.match(frontend, /const fpCut = fpCutWanted\?\.cut && fpCutBam && backboxModeShowsAll\(fpCutBam\) \? fpCutWanted : undefined;/);
  assert.match(frontend, /wantsDmd: Boolean\(menuAssignments\.dmd\) && !fpPackScreens\?\.fullDmd && !fpCut,/, 'pas de dmdext quand le panneau va sur le DMD');
  assert.match(frontend, /fp\?\.dmdMirror && !fpPackScreens\?\.fullDmd && !fpCut \? startDmdMirror/);
  assert.match(frontend, /const backboxWatch =\s*simulated === undefined && command && fp && !fpCut/, 'la fenêtre du jeu n\'est pas déplacée quand la découpe a lieu');
  assert.match(frontend, /backboxCut\?\.tick\(\);/);
  assert.match(frontend, /backboxCut\?\.stop\(\);\s*fpLoading\?\.stop\(\);\s*backboxCutRoles = new Set\(\);/, 'miniatures désinscrites à la fin de la partie');
  assert.match(frontend, /blank: backboxCutRoles\.has\(r\) \|\| blankGameDmd\(/, 'nos écrans sont noirs sous les miniatures');
  assert.match(frontend, /ignored: \(stack\) => backboxCut\?\.sourceOf\(stack\) \}/, 'la fenêtre découpée n\'occupe aucun écran (suivi des écrans occupés)');
  const app = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'futurepinball-decoupe.ts'), 'utf8');
  assert.doesNotMatch(app, /setWindowBounds|moveWindow|minimi[sz]e|ShowWindow/, 'la fenêtre du jeu n\'est ni déplacée ni réduite');
});

test('découpe : rien n\'est posé pendant le chargement de la table (logo du jeu), la découpe démarre au retour de la réponse du jeu', () => {
  const gate = createBackboxLoadGate();
  const at = (s: number) => s * 1000;
  // Pas encore de fenêtre du jeu : rien.
  assert.deepEqual(gate.step({ windows: false, hung: false, now: at(0) }), { ready: false });
  // Fenêtres ouvertes, le jeu répond encore (début du chargement) : pas prêt, même après plusieurs relevés.
  for (let s = 1; s <= 5; s++) assert.equal(gate.step({ windows: true, hung: false, now: at(s) }).ready, false, `à ${s} s`);
  // Le jeu charge la table : fenêtre qui ne répond plus, tout le chargement.
  for (let s = 6; s <= 50; s++) assert.equal(gate.step({ windows: true, hung: true, now: at(s) }).ready, false, `chargement à ${s} s`);
  assert.equal(gate.hungSeen(), true);
  // Un seul relevé qui répond ne suffit pas (soubresaut), deux de suite oui.
  assert.equal(gate.step({ windows: true, hung: false, now: at(51) }).ready, false);
  assert.equal(gate.step({ windows: true, hung: true, now: at(52) }).ready, false, 'le compteur repart de zéro');
  assert.equal(gate.step({ windows: true, hung: false, now: at(53) }).ready, false);
  assert.deepEqual(gate.step({ windows: true, hung: false, now: at(54) }), { ready: true, reason: 'answers-again' });
  // Une fois prête, la porte le reste (pas de retour en arrière en pleine partie, même si le jeu rame 5 s).
  assert.deepEqual(gate.step({ windows: true, hung: true, now: at(80) }), { ready: true, reason: 'answers-again' });
  assert.deepEqual(gate.step({ windows: false, hung: false, now: at(81) }), { ready: true, reason: 'answers-again' });
});

test('découpe : une table qui se charge sans jamais bloquer le jeu est tenue pour chargée après NEVER_HUNG_MS (jamais avant)', () => {
  const gate = createBackboxLoadGate();
  gate.step({ windows: false, hung: false, now: 0 });
  gate.step({ windows: true, hung: false, now: 3000 });
  // Le délai court depuis la PREMIÈRE fenêtre du jeu, pas depuis le lancement.
  assert.equal(gate.step({ windows: true, hung: false, now: 3000 + NEVER_HUNG_MS - 1000 }).ready, false);
  assert.deepEqual(gate.step({ windows: true, hung: false, now: 3000 + NEVER_HUNG_MS }), { ready: true, reason: 'never-hung' });
  assert.ok(NEVER_HUNG_MS > 5000, 'plus que les 5 s après lesquelles Windows déclare la fenêtre bloquée');
});

test('découpe : le chargement est branché (rôles noirs et fenêtre du jeu écartée de l\'occupation seulement une fois la découpe démarrée)', () => {
  const frontend = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'frontend.ts'), 'utf8');
  assert.match(frontend, /onStart: \(\) => \{\s*backboxCutRoles = new Set<RoleId>\(\['backglass', 'dmd'\]\);\s*broadcast\(\);\s*\},/, 'nos écrans ne passent au noir qu\'au départ de la découpe');
  assert.doesNotMatch(frontend, /if \(backboxCut\) backboxCutRoles = /, 'pas de rôles noirs dès le lancement : le chargement montre le fronton du front-end et le logo du jeu');
  const app = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'futurepinball-decoupe.ts'), 'utf8');
  assert.match(app, /if \(!opts\.loaded\(\)\) \{\s*hold\(all, pid\);\s*return;\s*\}/, 'aucune miniature avant la fin du chargement (seulement nos fenêtres tenues devant le jeu)');
  assert.match(app, /sourceOf: \(stack\) => \(opts\.loaded\(\) \? pick\(stack\)\?\.game : undefined\)/, 'avant, la fenêtre du jeu occupe l\'écran du DMD comme avant');
  assert.match(frontend, /loaded: \(\) => fpLoading\?\.loaded\(\) \?\? false,/, 'la découpe lit le chargement du jeu');
});

test('chargement : la partie ne passe à « playing » qu\'une fois la table chargée, l\'écran de chargement garde le playfield', () => {
  const frontend = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'frontend.ts'), 'utf8');
  // La 1re fenêtre du jeu n'est pas la table (noire sur le playfield, PinCab 19/12/2026) : onPlaying attend la fin du chargement.
  assert.match(frontend, /const onGameOpened = \(\) => \{\s*gameOpened = true;\s*if \(!fpLoading \|\| fpLoading\.loaded\(\)\) startPlaying\(\);\s*\};/);
  assert.match(frontend, /onLoaded: \(\) => \{\s*if \(gameOpened\) startPlaying\(\);\s*\},/, 'ou à la fin du chargement, si la fenêtre du jeu est déjà là');
  assert.match(frontend, /onExitPressed: showZenExitHint, onPlaying: onGameOpened, onForeground,/, 'le lanceur signale la fenêtre du jeu, pas la partie');
  assert.match(frontend, /fpLoading\?\.tick\(\);\s*backboxCut\?\.tick\(\);/, 'le chargement est relevé avant la découpe');
  assert.match(frontend, /fpLoading\?\.stop\(\);/, 'le premier plan est rendu à la fin de la partie');
  const app = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'futurepinball-chargement.ts'), 'utf8');
  assert.match(app, /createBackboxLoadGate\(\)/, 'la même porte que la découpe');
  assert.match(app, /setTopmost\(ours, true\)/, 'notre fenêtre du playfield passe devant la fenêtre noire du jeu');
  // Table chargée, puis écrans du PuP-Pack ouverts (sans pack, ou au délai dépassé : aussitôt), frosty-euler 23/12/2026.
  assert.match(app, /if \(verdict\.ready\) \{[^]*?const pack = packWait\.step\(opts\.packScreensOpen\?\.\(\), now\(\)\);\s*if \(pack\.wait\) \{[^]*?\} else \{\s*loaded = true;\s*release\(\);/, 'rendue au jeu dès que la table est chargée et les écrans du pack ouverts');
  assert.doesNotMatch(app, /setWindowBounds|moveWindow|minimi[sz]e|ShowWindow/, 'la fenêtre du jeu n\'est ni déplacée ni réduite');
});

test('chargement : les écrans parlent de la table lancée, comme le chargement d\'une table VPX (jamais la roue vide)', () => {
  const frontend = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'frontend.ts'), 'utf8');
  // Un seul rendu pour tous les jeux : la phase « loading » de viewFor, alimentée par la table lancée (`playing`), pas par la roue.
  assert.match(frontend, /const launched = loading \? playing : undefined;/, 'la table lancée prime sur la sélection de la roue');
  assert.match(frontend, /const choosing = launched \? false : profileChoosing\(\);/, 'le choix du joueur en attente ne cache pas la table lancée');
  assert.match(frontend, /const table = launched \?\? \(/, 'la carte de chargement vient de la table lancée');
  assert.match(frontend, /table: launched \? describe\(launched, true\) : choosing \?/, 'le playfield dessine l\'écran de chargement de cette table');
  assert.match(frontend, /profileChoosing\(\) && !\(state\.phase === 'loading' && playing\)/, 'le fronton et le DMD montrent les médias de la table lancée');
  assert.match(frontend, /if \(\(state\.phase === 'playing' \|\| state\.phase === 'loading'\) && table\.id === playing\?\.id\) return true;\s*if \(profileChoosing\(\)\) return false;/, 'la table lancée n\'est jamais « Table verrouillée » ni sans médias, même si le choix du joueur attend (essai du 19/12/2026)');
  // Future Pinball ne fait pas un chargement à part : il garde la phase « loading » (écran de chargement partagé avec VPX).
  assert.doesNotMatch(frontend, /phase: 'loading-fp'|phase === 'fp-loading'/, 'aucune phase propre à Future Pinball');
});

test('premier plan : aucun nettoyage du premier plan ne ferme une fenêtre principale ni ne ferme l\'application, et ce que la partie pose, elle le rend', () => {
  const read = (file: string) => fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', file), 'utf8');
  const frontend = read('frontend.ts');
  const lifetime = read('app-lifetime.ts');
  const at = frontend.indexOf('function closeTopmostWindows(): void {');
  assert.ok(at > 0);
  const body = frontend.slice(at, frontend.indexOf('\n}\n', at));
  // Jamais de win.close() direct : une fenêtre annexe se ferme par closeWindowWithoutQuitting, une fenêtre principale ne se ferme pas.
  assert.doesNotMatch(body, /\bwin\.close\(\)/, 'aucune fermeture directe');
  assert.match(body, /if \(isMainWindow\(win\)\) \{[\s\S]*?win\.setAlwaysOnTop\(false\);\s*continue;\s*\}/, 'une fenêtre de rôle perd seulement son premier plan');
  assert.ok(body.indexOf('isMainWindow(win)') < body.indexOf('closeWindowWithoutQuitting(win)'), 'la fenêtre principale est écartée avant toute fermeture');
  // Une fermeture voulue par Cyber Pinball ne ferme jamais l'application (ni « fenêtre principale », ni « dernière fenêtre de la barre des tâches »).
  assert.match(lifetime, /win\.on\('closed', \(\) => \{\s*if \(closedByUs\.has\(win\)\) return;/, 'fermée par nous : aucune sortie de l\'application');
  assert.match(lifetime, /export function closeWindowWithoutQuitting\(win: BrowserWindow\): boolean \{\s*if \(win\.isDestroyed\(\) \|\| mainWindows\.has\(win\)\) return false;\s*closedByUs\.add\(win\);\s*win\.close\(\);/, 'une fenêtre principale n\'est jamais fermée par ce chemin');
  // Tout premier plan posé par la partie est rendu à sa fin : la découpe suit ce qu'elle a levé, la retenue du chargement aussi.
  const cut = read('futurepinball-decoupe.ts');
  assert.match(cut, /&& setTopmost\(ours, true\)\) raised\.set\(ours\.handle, ours\);/, 'la découpe note chaque fenêtre qu\'elle passe devant le jeu');
  assert.match(cut, /stop\(\) \{[^}]*release\(\);\s*\},/, 'la fin de la partie défait le premier plan de la découpe');
  assert.match(cut, /function release\(\): void \{\s*for \(const w of raised\.values\(\)\) setTopmost\(w, false\);\s*raised\.clear\(\);/);
  const loading = read('futurepinball-chargement.ts');
  assert.match(loading, /if \(raised\) setTopmost\(raised, false\);/);
  assert.match(loading, /stop: release,/, 'la retenue du chargement se rend aussi à la fin de la partie (sortie pendant le chargement)');
  assert.match(frontend, /const result = await game\.done;[\s\S]{0,4000}backboxCut\?\.stop\(\);\s*fpLoading\?\.stop\(\);/, 'les deux sont rendus après la fin du jeu, quelle que soit sa sortie');
});

test('découpe : pendant le chargement, nos fenêtres du fronton et du DMD restent devant celle du jeu (ni logo, ni backbox réuni avant la découpe)', () => {
  const cut = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'futurepinball-decoupe.ts'), 'utf8');
  // Avant « chargée », chaque relevé tient nos fenêtres devant celles du jeu qui les recouvrent (toutes les tables, tous les écrans).
  assert.match(cut, /if \(!opts\.loaded\(\)\) \{\s*hold\(all, pid\);\s*return;\s*\}/, 'le relevé du chargement tient les fenêtres devant le jeu');
  const at = cut.indexOf('function hold(');
  assert.ok(at > 0);
  const body = cut.slice(at, cut.indexOf('\n  }\n', at));
  assert.match(body, /for \(const role of \['backglass', 'dmd'\] as const\)/, 'les deux rôles découpés');
  assert.match(body, /overlaps\(g\.rect, ours\.rect\)/, 'seulement ce que le jeu recouvre : aucune table ni taille d\'écran codée en dur');
  assert.match(body, /index\(ours\) > highest[\s\S]*setTopmost\(ours, true\)/, 'jamais devant une fenêtre déjà devant, et rendu à la fin par raised');
  assert.match(body, /raised\.set\(ours\.handle, ours\)/);
  // Sans miniature à montrer (jeu introuvable, fenêtre qui n'est pas 16/9), le jeu se montre comme avant la découpe.
  const tick = cut.slice(cut.indexOf('tick() {'), cut.indexOf('/** Rend le premier plan'));
  assert.equal((tick.match(/release\(\);/g) ?? []).length, 2, 'la découpe rend le premier plan quand elle ne pose rien');
});
