// Pack FullDMD éteint par la réparation « garder le DMD de la table devant le PuP-Pack » (brentgl, issue 22,
// 10/12/2026 : Aerosmith option 6 « FullDMD and Original B2S », Elvira eatpm_l4). Leur .ini portait
// [ScoreView] Priority.PUP = 0 : le plugin PUP n'avait plus la fenêtre du DMD.
// Invariants : la réparation ne s'applique pas quand il n'y a rien à garder devant (FullDMD et pack sur l'écran 5,
// DMD de jeu masqué) ; une ligne que Cyber Pinball a posée là est retirée seule, celle du joueur jamais ;
// une fois la ligne retirée, l'écran 5 du pack est dessiné dans la fenêtre du DMD.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { diagnose, pupMemory, repairPupForPlay, scriptFacts, type DoctorContext } from '../doctor';
import { pupInDmdWindow } from '../fulldmdtable';
import { IniDocument } from '../ini';
import { dmdFrontSkip, withoutOwnPriorityPup } from '../pupdmdfront';
import { pupDrawnDisplays, pupLayout } from '../pup-layout';
import { parseScreens, pupWindows, type PupCabinet } from '../puppack';
import { readInfo, scanTables } from '../tables';
import { vpxWithScript } from './fixtures';

const HEADER = 'ScreenNum,ScreenDes,PlayList,PlayFile,Loopit,Active,Priority,CustomPos';
/** Aerosmith option 6 : écrans 2 et 12 et surimpression 13 posés sur l'écran 5 (FullDMD). */
const AEROSMITH = [HEADER, '2,Backglass,Backglass,bg.mp4,1,ForceBack,,"5,12.9,13.6,73.5,73.5"', '5,FullDMD,,,,ForceBack,,"5,0,0,100,100"', '12,Video,,,,ForcePop,,"5,12.9,13.6,73.5,73.5"', '13,Overlay,,,,ForceBack,,"5,0,0,100,100"', ''].join('\r\n');
const SCRIPT = [
  'usePUP = True',
  'Const cGameName = "aerosmith"',
  'Set PuPlayer = CreateObject("PinUpPlayer.PinDisplay")',
  'PuPlayer.B2SInit "", "Aerosmith2019PUP"',
  'Set Controller = CreateObject("VPinMAME.Controller")',
  '',
].join('\r\n');

const FULLDMD: PupCabinet = { backglass: true, dmd: true, topper: true, dmdRatio: 16 / 9, fullDmd: true, backglassRatio: 16 / 9 };
const REALDMD: PupCabinet = { backglass: true, dmd: true, topper: false, dmdRatio: 4, fullDmd: false, backglassRatio: 16 / 9 };

function setup(ini?: string, info?: object): { tablesDir: string; folder: string; iniFile: string; entry: () => ReturnType<typeof scanTables>[number]; ctx: (extra?: Partial<DoctorContext>) => DoctorContext } {
  const tablesDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-dmdfront-'));
  const folder = path.join(tablesDir, 'Aerosmith (Original 2019)');
  const pack = path.join(folder, 'pupvideos', 'Aerosmith2019PUP');
  fs.mkdirSync(path.join(pack, 'Backglass'), { recursive: true });
  fs.writeFileSync(path.join(pack, 'screens.pup'), AEROSMITH);
  fs.writeFileSync(path.join(pack, 'triggers.pup'), 'ID,Active\r\n');
  fs.writeFileSync(path.join(folder, 'Aerosmith_2019.vpx'), vpxWithScript(SCRIPT));
  const iniFile = path.join(folder, 'Aerosmith_2019.ini');
  if (ini !== undefined) fs.writeFileSync(iniFile, ini);
  fs.writeFileSync(path.join(folder, 'Aerosmith (Original 2019).info'), JSON.stringify(info ?? {}));
  const entry = () => scanTables(tablesDir)[0]!;
  return { tablesDir, folder, iniFile, entry, ctx: (extra) => ({ tablesDir, script: scriptFacts(SCRIPT), cabinet: FULLDMD, ...extra }) };
}
const codes = (list: { code: string }[]) => list.map((f) => f.code);
const done = (t: { tablesDir: string }) => {
  fs.rmSync(t.tablesDir, { recursive: true, force: true });
  fs.rmSync(`${t.tablesDir}-corbeille`, { recursive: true, force: true });
};

test('Aerosmith option 6 : l’écran 5 du pack est dessiné dans la fenêtre du DMD, le fronton et le topper restent vides', () => {
  const screens = parseScreens(AEROSMITH);
  // Plugin PUP : la fenêtre du DMD montre l'écran 5 (puis 1) ; tout ce qui est posé sur 5 y est dessiné.
  assert.deepEqual(pupDrawnDisplays(pupLayout(screens), 'dmd'), [5]);
  assert.deepEqual(pupWindows(screens), { topper: false, backglass: false, dmd: true });
  assert.equal([2, 5, 12, 13].every((n) => pupLayout(screens).display(n) === 5), true);
  assert.equal(dmdFrontSkip({ cabinet: FULLDMD, screens }), 'fulldmd-pack');
  assert.equal(dmdFrontSkip({ cabinet: REALDMD, screens }), undefined);
  assert.equal(dmdFrontSkip({ cabinet: REALDMD, screens, dmdHidden: true }), 'dmd-hidden');
});

test('FullDMD et pack sur l’écran 5 : jamais « DMD de la table devant le pack »', () => {
  const t = setup();
  assert.ok(!codes(diagnose(t.entry(), t.ctx())).includes('pupHidesDmd'));
  assert.deepEqual(repairPupForPlay(t.entry(), t.ctx(), { trashDir: `${t.tablesDir}-corbeille` }), []);
  assert.ok(!fs.existsSync(t.iniFile));
  done(t);
});

test('DMD de jeu masqué : rien à garder devant, le pack garde la fenêtre même sur un vrai DMD', () => {
  const t = setup();
  assert.ok(!codes(diagnose(t.entry(), t.ctx({ cabinet: REALDMD, dmdHidden: true }))).includes('pupHidesDmd'));
  // Le DMD de jeu visible, borne à vrai DMD : la réparation reste proposée, avec sa trace dans le .info.
  const found = diagnose(t.entry(), t.ctx({ cabinet: REALDMD })).find((f) => f.code === 'pupHidesDmd')!;
  assert.match(found.detail, /retire la ligne « Priority\.PUP = 0 »/);
  assert.deepEqual(repairPupForPlay(t.entry(), t.ctx({ cabinet: REALDMD }), { trashDir: `${t.tablesDir}-corbeille` }).map((f) => f.code), ['pupHidesDmd']);
  assert.equal(IniDocument.parse(fs.readFileSync(t.iniFile, 'utf8')).get('ScoreView', 'Priority.PUP'), '0');
  assert.equal(pupMemory(readInfo(t.entry().infoFile), 'Aerosmith2019PUP')?.dmdFront, 'priorityPup');
  // Puis le joueur masque le DMD : la ligne posée par la réparation est retirée, la trace aussi.
  assert.deepEqual(repairPupForPlay(t.entry(), t.ctx({ cabinet: REALDMD, dmdHidden: true }), { trashDir: `${t.tablesDir}-corbeille` }).map((f) => f.code), ['pupDmdFrontUndo']);
  assert.ok(!fs.existsSync(t.iniFile), 'le .ini vidé part à la corbeille');
  assert.equal(pupMemory(readInfo(t.entry().infoFile), 'Aerosmith2019PUP')?.dmdFront, undefined);
  done(t);
});

test('ligne déjà posée par la version 0.2.6 (Priority.PUP et clés de la place du DMD) : retirée, le reste du .ini gardé', () => {
  const ini = '[Player]\r\nScreenPlayerY = -2.27\r\n\r\n[ScoreView]\r\nScoreViewOutput = 1\r\nScoreViewWidth = 640\r\nPriority.B2S = 0\r\nPriority.PUP = 0\r\n';
  const t = setup(ini);
  assert.deepEqual(repairPupForPlay(t.entry(), t.ctx(), { trashDir: `${t.tablesDir}-corbeille` }).map((f) => f.code), ['pupDmdFrontUndo']);
  const after = IniDocument.parse(fs.readFileSync(t.iniFile, 'utf8'));
  assert.equal(after.get('ScoreView', 'Priority.PUP'), undefined);
  assert.equal(after.get('ScoreView', 'Priority.B2S'), '0');
  assert.equal(after.get('Player', 'ScreenPlayerY'), '-2.27');
  // Le pack est de nouveau dans la fenêtre du DMD pour le fond de partie FullDMD.
  assert.equal(pupInDmdWindow(t.entry(), scriptFacts(SCRIPT)), true);
  done(t);
});

// Suite de l'issue 22 : retirer la ligne rendait la fenêtre au pack même quand le .directb2s a son propre FullDMD, avec
// les afficheurs du score dessus (Back to the Future, 13/12/2026 : panneau « Destination Time » recouvert par le pack).
test('FullDMD du .directb2s qui montre le score : il reste devant le pack, la ligne est posée et n’est plus retirée', () => {
  const screens = parseScreens(AEROSMITH);
  assert.equal(dmdFrontSkip({ cabinet: FULLDMD, screens, b2sDmdScore: true }), undefined);
  assert.equal(dmdFrontSkip({ cabinet: FULLDMD, screens, b2sDmdScore: false }), 'fulldmd-pack', 'sans afficheurs : le pack garde la fenêtre');
  // Un choix du joueur passe avant : pack voulu, ou DMD masqué.
  for (const scoreMode of ['pack', 'both'] as const) assert.equal(dmdFrontSkip({ cabinet: FULLDMD, screens, b2sDmdScore: true, scoreMode }), 'score-choice');
  assert.equal(dmdFrontSkip({ cabinet: FULLDMD, screens, b2sDmdScore: true, dmdHidden: true }), 'dmd-hidden');
  const t = setup();
  const ops = { trashDir: `${t.tablesDir}-corbeille` };
  // Table abîmée par la version d'avant (ligne retirée) : la réparation la repose, puis n'y touche plus.
  assert.deepEqual(repairPupForPlay(t.entry(), t.ctx({ b2sDmdScore: true }), ops).map((f) => f.code), ['pupHidesDmd']);
  assert.equal(IniDocument.parse(fs.readFileSync(t.iniFile, 'utf8')).get('ScoreView', 'Priority.PUP'), '0');
  assert.deepEqual(repairPupForPlay(t.entry(), t.ctx({ b2sDmdScore: true }), ops), []);
  assert.equal(pupInDmdWindow(t.entry(), scriptFacts(SCRIPT)), false);
  // Le .directb2s remplacé par un autre, sans afficheurs : la fenêtre revient au pack.
  assert.deepEqual(repairPupForPlay(t.entry(), t.ctx(), ops).map((f) => f.code), ['pupDmdFrontUndo']);
  done(t);
});

test('valeur du joueur : jamais effacée', () => {
  // Sans trace, avec une clé que Cyber Pinball n'écrit pas : le joueur a réglé la table lui-même.
  const own = '[ScoreView]\r\nPriority.PUP = 0\r\nMyTweak = 3\r\n';
  const t = setup(own);
  assert.deepEqual(repairPupForPlay(t.entry(), t.ctx(), { trashDir: `${t.tablesDir}-corbeille` }), []);
  assert.equal(fs.readFileSync(t.iniFile, 'utf8'), own);
  assert.equal(withoutOwnPriorityPup(own, false), undefined);
  // Même .ini avec la trace de la réparation : la ligne est à elle, retirée.
  assert.equal(withoutOwnPriorityPup(own, true), '[ScoreView]\r\nMyTweak = 3\r\n');
  // Autre valeur que 0 : jamais touchée.
  assert.equal(withoutOwnPriorityPup('[ScoreView]\r\nPriority.PUP = 100\r\n', true), undefined);
  done(t);
});

test('même avec la trace, le choix 0 d’un joueur sur une borne à vrai DMD n’est pas défait', () => {
  const t = setup('[ScoreView]\r\nPriority.PUP = 0\r\n', { CyberPinball: { pup: { Aerosmith2019PUP: { dmdFront: 'priorityPup' } } } });
  // Vrai DMD, DMD de jeu affiché : la réparation est légitime, la ligne reste.
  assert.ok(!codes(diagnose(t.entry(), t.ctx({ cabinet: REALDMD }))).includes('pupDmdFrontUndo'));
  done(t);
});

// Suite de l'issue 22 (brentgl, 0.2.6) : deux conditions que le joueur croyait nécessaires.
test('écran 5 éteint (Off) avec des enfants posés sur 5 : le plugin PUP corrigé les dessine, le modèle les compte', () => {
  // Big Trouble, Child's Play, IT… : « 5,x,y,w,h » alors que la ligne 5 est Off. Plugin PUP corrigé
  // (correctif 18, PUPManager::Render) : une fenêtre dessine les écrans dont l'affichage (GetWindowScreenNum) est le sien ;
  // le mode du parent n'y entre pas, seul celui de l'écran dessiné (PUPScreen::Render).
  const pack = parseScreens([HEADER, '5,FullDMD,,,,Off,,', '11,Video,,,,ForceBack,,"5,10,10,80,80"', '12,Overlay,,,,ForceBack,,"5,0,0,100,100"', ''].join('\r\n'));
  assert.deepEqual(pupDrawnDisplays(pupLayout(pack), 'dmd'), [5]);
  assert.equal(pupWindows(pack).dmd, true);
  // Sans enfant vivant, l'écran 5 éteint ne dessine rien.
  assert.equal(pupWindows(parseScreens([HEADER, '5,FullDMD,,,,Off,,', '11,Video,,,,Off,,"5,0,0,100,100"', ''].join('\r\n'))).dmd, false);
});

test('Priority.B2S et Priority.ScoreView : la ligne Priority.PUP retirée, le pack passe devant sans qu’on touche aux autres', () => {
  // Défauts du plugin : PUP 100, B2S 50, ScoreView 10 (le plus haut passe en premier). Seule la ligne PUP = 0 les inversait.
  const ini = '[ScoreView]\r\nPriority.PUP = 0\r\nPriority.B2S = 20\r\nPriority.ScoreView = 5\r\n';
  const next = IniDocument.parse(withoutOwnPriorityPup(ini, true)!);
  assert.equal(next.get('ScoreView', 'Priority.PUP'), undefined);
  assert.equal(next.get('ScoreView', 'Priority.B2S'), '20');
  assert.equal(next.get('ScoreView', 'Priority.ScoreView'), '5');
  // Une valeur du joueur (autre que 0) ou une ligne du joueur sans trace n'est jamais retirée.
  assert.equal(withoutOwnPriorityPup('[ScoreView]\r\nPriority.PUP = 30\r\n', true), undefined);
  assert.equal(withoutOwnPriorityPup('[ScoreView]\r\nPriority.PUP = 0\r\nPriority.ScoreView = 5\r\n', false), undefined);
});
