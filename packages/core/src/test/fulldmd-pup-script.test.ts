// FullDMD de jeu déclaré par le script (10 décembre 2026). Stranger Things 4 LPE : le screens.pup de
// l'option laisse l'écran 5 éteint (« Option 2 »), mais le script appelle « PuPlayer.Init pBackglass, ... »
// avec « Const pBackglass = 5 » : le plugin PUP remplace alors la ligne par un écran en mode Show, sans
// CustomPos (vpinball.log : « Replacing previously defined PUP screen »), et le dessine dans la fenêtre
// du DMD. Le FullDMD de jeu (vidéo plein cadre) se retrouvait enfermé dans la petite bande de
// l'habillage, par-dessus le média de décoration.
// Invariants : un pack dont le script déclare l'écran 1 ou 5 l'emporte sur l'habillage (raison
// pupScript, lisible), la place du DMD de l'habillage est rendue, celle réglée par le joueur est gardée ;
// une table sans pack, un pack d'un autre écran, un pack désactivé ou retiré au PuP par le .ini gardent
// leur comportement.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { scriptFacts } from '../doctor';
import { applyOps } from '../fileops';
import { cachedFrame, frameCacheFile, fullDmdReasonLabel, pngFrame } from '../fulldmdframe';
import { dressingOps, dressScreen, tableDressing, type DressOptions } from '../fulldmdtable';
import type { Cabinet, PhysicalScreen } from '../model';
import { encodePng } from '../png';
import { pupScriptFacts } from '../puppack';
import { scanTables } from '../tables';
import { scriptCode } from '../vbscript';
import { framedFullDmd } from './fixtures';

const screen = (fingerprint: string, label: string): PhysicalScreen => ({ fingerprint, strength: 'strong', label, widthPx: 1920, heightPx: 1080, widthCm: 48, heightCm: 27 });

function cabinet(): Cabinet {
  return {
    version: 1,
    screens: [screen('PF', 'Generic PnP Monitor (1920 × 1080)'), screen('DMD', 'PLX2283HSU (1920 × 1080)')],
    roles: { playfield: 'PF', dmd: 'DMD' },
    dmdKind: 'fulldmd',
    vpx: { iniPath: 'VPinballX.ini' },
    updatedAt: '',
  };
}

const TABLE = 'Stranger Things 4 LPE';
const SCREENS_OFF5 = 'ScreenNum,ScreenDes,PlayList,PlayFile,Loopit,Active,Priority,CustomPos\r\n1,DMD,,,0,off,,\r\n5,Music2,,,0,off,,\r\n10,"PuP 10",,,0,ForceBack,,"2,0,0,100,100"\r\n';
const script = (screenNum: number, extra = '') => `Const pBackglass=${screenNum}\t'IF you are using a full dmd\r\nSet PuPlayer = CreateObject("PinUpPlayer.PinDisplay")\r\nPuPlayer.Init pBackglass,"STRANGERTHINGS4"\r\n${extra}`;

function tableWith(opts: { script: string; pack?: boolean; ini?: string; iniOfDressing?: boolean }) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-fulldmd-pup-'));
  const folder = path.join(root, 'tables', TABLE);
  fs.mkdirSync(path.join(folder, 'medias'), { recursive: true });
  fs.writeFileSync(path.join(folder, `${TABLE}.vpx`), 'vpx');
  fs.writeFileSync(path.join(folder, `${TABLE}.info`), '{}');
  fs.writeFileSync(path.join(folder, 'medias', `(FullDMD) ${TABLE}.png`), encodePng(framedFullDmd({ width: 1920, height: 1080 }).image));
  if (opts.pack !== false) {
    const pack = path.join(folder, 'pupvideos', 'STRANGERTHINGS4');
    fs.mkdirSync(pack, { recursive: true });
    fs.writeFileSync(path.join(pack, 'screens.pup'), SCREENS_OFF5);
  }
  if (opts.ini) fs.writeFileSync(path.join(folder, `${TABLE}.ini`), opts.ini);
  const facts = scriptFacts(opts.script + '\r\nLoadVPM "01560000", "SAM.VBS", 3.26\r\nController.GameName = "x"\r\n');
  const entry = () => scanTables(path.join(root, 'tables'))[0]!;
  const options = (over: Partial<DressOptions> = {}): DressOptions => {
    const cab = cabinet();
    return { screen: dressScreen(cab), root, cabinet: cab, facts, b2sFullDmd: false, frameOf: (media) => cachedFrame(frameCacheFile(path.join(root, 'data')), media) ?? pngFrame(media), ...over };
  };
  return { root, folder, entry, options, facts };
}

const reasonOf = (d: ReturnType<typeof tableDressing>) => (d.plan.dressed ? 'habillé' : d.plan.reason);

test('script : les écrans déclarés par Init sont lus (littéral, constante), pas ceux d’une variable inconnue', () => {
  const facts = (code: string) => pupScriptFacts(scriptCode(code))?.initScreens;
  assert.deepEqual(facts(script(5)), [5]);
  assert.deepEqual(facts('Set P = CreateObject("PinUpPlayer.PinDisplay")\r\nP.Init 1, "pack"\r\nP.Init 4, "pack"\r\n'), [1, 4]);
  // Écran calculé ou réaffecté : inconnu, rien n'est supposé.
  assert.equal(facts('Dim s\r\ns = GetScreen()\r\nSet P = CreateObject("PinUpPlayer.PinDisplay")\r\nP.Init s, "pack"\r\n'), undefined);
  assert.equal(facts(script(2) + 'pBackglass = n\r\n'), undefined);
  // Le même nom d'écran en commentaire n'est pas une affectation.
  assert.deepEqual(facts(script(2)), [2]);
});

test('invariant : le FullDMD de jeu du pack déclaré par le script l’emporte sur l’habillage, et la place est rendue', () => {
  const dressed = tableWith({ script: script(2) });
  const before = tableDressing(dressed.entry(), dressed.options());
  assert.equal(reasonOf(before), 'habillé');
  applyOps(dressingOps(dressed.entry(), before).ops, { trashDir: path.join(dressed.root, 'corbeille') });
  assert.ok(tableDressing(dressed.entry(), dressed.options()).ours, 'place de l’habillage écrite');
  fs.rmSync(dressed.root, { recursive: true });

  // Même table, script qui déclare l'écran 5 : plus d'habillage.
  const t = tableWith({ script: script(5) });
  const opts = t.options();
  const d = tableDressing(t.entry(), opts);
  assert.deepEqual(d.plan, { dressed: false, reason: 'pupScript' });
  assert.match(fullDmdReasonLabel('pupScript'), /FullDMD/);
  assert.equal(dressingOps(t.entry(), d).ops.length, 0, 'jamais posé : rien à écrire');

  // Habillage posé avant par une version qui ne savait pas : rendu (restored), le reste du .ini gardé.
  const old = tableWith({ script: script(2) });
  const placed = tableDressing(old.entry(), old.options());
  applyOps(dressingOps(old.entry(), placed).ops, { trashDir: path.join(old.root, 'corbeille') });
  const iniPath = path.join(old.folder, `${TABLE}.ini`);
  fs.writeFileSync(iniPath, fs.readFileSync(iniPath, 'utf8') + '\r\n[Player]\r\nScreenPlayerZ = 70\r\n');
  fs.writeFileSync(path.join(old.folder, `${TABLE}.vbs`), script(5));
  const updated = tableDressing(old.entry(), old.options({ facts: scriptFacts(script(5) + '\r\nLoadVPM "01560000", "SAM.VBS", 3.26\r\nController.GameName = "x"\r\n') }));
  assert.ok(updated.ours);
  const restored = dressingOps(old.entry(), updated);
  assert.equal(restored.state, 'restored');
  applyOps(restored.ops, { trashDir: path.join(old.root, 'corbeille') });
  const ini = fs.readFileSync(iniPath, 'utf8');
  assert.doesNotMatch(ini, /ScoreViewWnd|ScoreViewWidth|ScoreViewHeight/);
  assert.match(ini, /ScreenPlayerZ = 70/);
  fs.rmSync(old.root, { recursive: true });
  fs.rmSync(t.root, { recursive: true });
});

test('garanties : sans pack, autre écran, pack désactivé, PuP retiré par le .ini, place du joueur', () => {
  const run = (o: Parameters<typeof tableWith>[0], over?: Partial<DressOptions>) => {
    const t = tableWith(o);
    const d = tableDressing(t.entry(), t.options(over));
    const out = { reason: reasonOf(d), state: dressingOps(t.entry(), d).state };
    fs.rmSync(t.root, { recursive: true });
    return out;
  };
  // Table sans pack dans son dossier : l'habillage reste.
  assert.equal(run({ script: script(5), pack: false }).reason, 'habillé');
  // Le script déclare le backglass (2, option sans FullDMD) : l'habillage reste.
  assert.equal(run({ script: script(2) }).reason, 'habillé');
  // Pack désactivé voulu par le script (usePUP = False) : il ne compte pas.
  assert.equal(run({ script: 'Dim usePUP\r\nusePUP = False\r\nIf usePUP Then\r\nSet P = CreateObject("PinUpPlayer.PinDisplay")\r\nP.Init 5, "pack"\r\nEnd If\r\n' }).reason, 'habillé');
  // Le .ini n'est plus lu pour savoir qui tient la fenêtre : une ligne Priority.PUP = 0 est recalculée à chaque partie (medias-applique.ts).
  assert.equal(run({ script: script(5), ini: '[ScoreView]\r\nPriority.PUP = 0\r\n' }).reason, 'pupScript');
  // Script inconnu : on ne suppose rien.
  assert.equal(run({ script: script(5) }, { facts: undefined }).reason, 'habillé');
  // Place réglée en partie par le joueur : gardée, jamais rendue ni écrasée.
  const kept = run({ script: script(5), ini: '[ScoreView]\r\nScoreViewFullScreen = 0\r\nScoreViewWndX = 120\r\nScoreViewWndY = 40\r\nScoreViewWidth = 800\r\nScoreViewHeight = 200\r\n' });
  assert.equal(kept.reason, 'pupScript');
  assert.ok(['kept', 'unchanged'].includes(kept.state), kept.state);
  // Fond du FullDMD du joueur : les autres tables le gardent, celle-ci n'a plus de bande par-dessus son pack.
  assert.equal(run({ script: script(2) }, { backdrop: 'always' }).reason, 'habillé');
  assert.equal(run({ script: script(5) }, { backdrop: 'always' }).reason, 'pupScript');
});

test('Grille du fronton en « DMD seul » : pas d’habillage FullDMD en partie, la place posée dans le cadre est rendue', () => {
  const t = tableWith({ script: script(2) });
  const apply = (ops: ReturnType<typeof dressingOps>['ops']) => {
    for (const op of ops) if (op.op === 'write') fs.writeFileSync(op.path, op.content);
  };
  // Borne FullDMD : le DMD de la table est posé dans le cadre de son média FullDMD.
  const dressed = tableDressing(t.entry(), t.options());
  assert.equal(reasonOf(dressed), 'habillé');
  const placed = dressingOps(t.entry(), dressed);
  assert.equal(placed.state, 'placed');
  apply(placed.ops);
  // La grille montre le DMD seul : la partie aussi, sur toute la zone (Medieval Madness, PinCab d'essai, 21/12/2026).
  const cab = cabinet();
  const only = tableDressing(t.entry(), t.options({ screen: dressScreen(cab, { dmdOnly: true }) }));
  assert.equal(reasonOf(only), 'notFullDmd');
  assert.equal(only.media, undefined);
  assert.equal(dressingOps(t.entry(), only).state, 'restored');
  fs.rmSync(t.root, { recursive: true });
});
