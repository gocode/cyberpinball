// Pack et score ensemble dans la fenêtre du DMD (dmdpupscore.ts). Sur un FullDMD, un PuP-Pack qui dessine son écran 5
// (vidéo 16:9 pleine, rectangle noir vide en bas pour le score) cachait le score de la table : VPX 10.8.1 n'a qu'une
// fenêtre pour le DMD et le rendu de plus haute priorité y dessine seul. Invariants fixés ici :
// - Automatique donne « PuP-Pack et score » quand toutes les conditions sont réunies, sinon le comportement d'avant ;
//   une ligne Priority.PUP du joueur est respectée ; un plugin ancien (sans cette capacité) ne change rien ;
// - les quatre valeurs de la ligne du menu, par table, dans le .info ;
// - le rectangle du score : la place du score réglée pour la table, sinon le cadre du pack, sinon la bande 4:1 ; jamais la
//   place de la fenêtre du DMD, qui couvrait l'image du pack quand elle datait d'avant lui (The Big Lebowski, 11/12/2026) ;
// - les priorités de « PuP-Pack et score » sont retirées avant la réparation, qui les prendrait pour celles du joueur ;
// - en « PuP-Pack et score », le menu règle la place du score sans toucher à la fenêtre ;
// - une ancienne place ne rétrécit plus le pack : ses clés sont retirées du .ini quand la fenêtre garde toute sa zone ;
// - les quatre valeurs et la place du score changent pendant la partie (12/12/2026) : le plugin tient la fenêtre quel
//   que soit le réglage, un fichier lui dit quoi montrer ; sans réponse de sa part, le menu dit « à la prochaine partie » ;
// - la variable d'environnement qui porte le rectangle au plugin natif, lue de la même façon des deux côtés.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { dmdIniUpdate, dmdMenuAction, dmdMenuDirty, dmdMenuKey, dmdMenuPanel, dmdPlaceOf, markDmdGeneral, readDmdPlaces, saveDmdPlaces, scorePlaceOf, startDmdMenu, switchDmdMenuPlace, withDmdPlace, withoutScorePriorities, withScorePlace, writtenKey, type DmdMenuHost } from '../dmdplace';
import {
  DMD_SCORE_MODES,
  dmdScoreModeOf,
  nextDmdScoreMode,
  parseScoreEnv,
  pluginHasScoreOnPup,
  resolveDmdScore,
  SCORE_DIRECT_ENV,
  SCORE_DIRECT_FILE,
  SCORE_DIRECT_READY_SUFFIX,
  SCORE_ENV,
  SCORE_MODE_ENV,
  scoreEnvValue,
  scoreRect,
  scoreRectZone,
  scoreViewKeys,
  scoreZoneInWindow,
  withDmdScoreMode,
  type DmdScoreFacts,
} from '../dmdpupscore';
import { pupInDmdWindow, runningPupPacks } from '../fulldmdtable';
import { dmdFrontSkip } from '../pupdmdfront';
import { detectDmdFrame } from '../fulldmdframe';
import { encodePng } from '../png';
import { framedFullDmd } from './fixtures';

const FACTS: DmdScoreFacts = { fullDmd: true, packRoot: 5, drawsDmd: true, packWritesScore: false, dmdHidden: false, pluginCapable: true, playerPriority: false };
const full = { x: 0, y: 0, width: 1, height: 1 };

test('Automatique : le pack et le score ensemble seulement quand tout s’y prête', () => {
  assert.deepEqual(resolveDmdScore('auto', FACTS), { effect: 'both', automatic: true });
  for (const [what, over] of [
    ['borne sans FullDMD', { fullDmd: false }],
    ['pack sur l’écran 1 (DMD 4:1)', { packRoot: 1 as const }],
    ['table sans DMD', { drawsDmd: false }],
    ['pack qui écrit le score lui-même', { packWritesScore: true }],
    ['DMD masqué', { dmdHidden: true }],
    ['plugin ancien', { pluginCapable: false }],
    ['ligne Priority.PUP du joueur', { playerPriority: true }],
  ] as const) assert.equal(resolveDmdScore('auto', { ...FACTS, ...over }).effect, 'asIs', what);
  assert.equal(resolveDmdScore('auto', { ...FACTS, packRoot: undefined }).effect, 'asIs', 'pas de pack dans la fenêtre du DMD');
});

test('Automatique : le FullDMD du .directb2s qui montre le score passe devant le pack (Back to the Future, 13/12/2026)', () => {
  const b2s = { ...FACTS, b2sDmdScore: true };
  assert.deepEqual(resolveDmdScore('auto', b2s), { effect: 'score', automatic: true });
  assert.equal(resolveDmdScore('auto', { ...b2s, fullDmd: false, drawsDmd: false }).effect, 'score');
  for (const [what, over] of [
    ['pack qui écrit le score lui-même', { packWritesScore: true }],
    ['DMD masqué', { dmdHidden: true }],
    ['plugin ancien : la ligne Priority.PUP = 0 fait le travail', { pluginCapable: false }],
    ['ligne du joueur', { playerPriority: true }],
  ] as const) assert.equal(resolveDmdScore('auto', { ...b2s, ...over }).effect, 'asIs', what);
  // Le choix du joueur reste le sien.
  assert.equal(resolveDmdScore('both', b2s).effect, 'both');
  assert.equal(resolveDmdScore('pack', b2s).effect, 'pack');
});

test('les quatre valeurs : choix du joueur, ignoré sans pack ou sans plugin capable', () => {
  assert.equal(resolveDmdScore('both', FACTS).effect, 'both');
  assert.equal(resolveDmdScore('pack', FACTS).effect, 'pack');
  assert.equal(resolveDmdScore('score', FACTS).effect, 'score');
  // Choix explicite : même sur une borne sans FullDMD ou avec une ligne du joueur (c'est lui qui le veut).
  assert.equal(resolveDmdScore('both', { ...FACTS, fullDmd: false, playerPriority: true }).effect, 'both');
  assert.equal(resolveDmdScore('both', { ...FACTS, pluginCapable: false }).effect, 'asIs', 'plugin ancien : comportement d’avant, sans erreur');
  for (const mode of ['both', 'pack', 'score'] as const) assert.equal(resolveDmdScore(mode, { ...FACTS, packRoot: undefined }).effect, 'asIs', `${mode} sans pack`);
});

test('clés [ScoreView] : le plugin passe devant PUP, dans les bornes de VPX (0 à 100)', () => {
  assert.deepEqual(scoreViewKeys(true), { 'Priority.CyberPinballDmd.Pup': '100', 'Priority.PUP': '-1' });
  assert.deepEqual(scoreViewKeys(false), {});
});

test('le réglage est gardé par table dans le .info ; Automatique retire la clé', () => {
  assert.equal(dmdScoreModeOf(undefined), 'auto');
  assert.equal(dmdScoreModeOf({ CyberPinball: { dmdScore: 'inconnu' } } as never), 'auto');
  const info = withDmdScoreMode({ Title: 'T', CyberPinball: { withDressRecord: 1 } } as never, 'both') as { CyberPinball: Record<string, unknown> };
  assert.equal(info.CyberPinball.dmdScore, 'both');
  assert.equal(info.CyberPinball.withDressRecord, 1, 'le reste de la section est gardé');
  assert.equal(dmdScoreModeOf(info as never), 'both');
  const back = withDmdScoreMode(info as never, 'auto') as { CyberPinball: Record<string, unknown> };
  assert.equal('dmdScore' in back.CyberPinball, false);
  assert.equal('CyberPinball' in (withDmdScoreMode({ CyberPinball: { dmdScore: 'pack' } } as never, 'auto') as object), false, 'section vide retirée');
  const seen = new Set<string>();
  let mode = DMD_SCORE_MODES[0]!;
  for (let i = 0; i < DMD_SCORE_MODES.length; i++) {
    seen.add(mode);
    mode = nextDmdScoreMode(mode);
  }
  assert.equal(seen.size, 4);
  assert.equal(mode, 'auto', 'en boucle');
  assert.equal(nextDmdScoreMode('auto', -1), 'score');
});

test('rectangle du score : la place du score, sinon le cadre du pack, sinon la bande 4:1', () => {
  // Fenêtre du FullDMD : tout l'écran 1920 × 1080 ; place du score réglée 191,196 de 1535 × 675.
  const place = { x: 191 / 1920, y: 196 / 1080, width: 1535 / 1920, height: 675 / 1080 };
  const fromPlace = scoreRect({ place, window: full, frame: { x: 0.02, y: 0.54, width: 0.95, height: 0.42 } });
  assert.equal(fromPlace.source, 'place');
  assert.ok(Math.abs(fromPlace.rect.x - 191 / 1920) < 1e-9 && Math.abs(fromPlace.rect.width - 1535 / 1920) < 1e-9);
  // Une fenêtre qui n'est qu'une partie de l'écran : le rectangle est relatif à la fenêtre.
  const part = scoreRect({ place: { x: 0.5, y: 0.5, width: 0.25, height: 0.25 }, window: { x: 0.25, y: 0.25, width: 0.5, height: 0.5 } });
  assert.deepEqual(part.rect, { x: 0.5, y: 0.5, width: 0.5, height: 0.5 });
  const fromFrame = scoreRect({ window: full, frame: { x: 0.02, y: 0.54, width: 0.95, height: 0.42 } });
  assert.equal(fromFrame.source, 'frame');
  for (const k of ['x', 'y', 'width', 'height'] as const) assert.ok(Math.abs(fromFrame.rect[k] - { x: 0.02, y: 0.54, width: 0.95, height: 0.42 }[k]) < 1e-9, k);
  const band = scoreRect({ window: full, frame: null, windowSize: { width: 1920, height: 1080 } });
  assert.equal(band.source, 'band');
  assert.ok(Math.abs((band.rect.width * 1920) / (band.rect.height * 1080) - 4) < 1e-6, 'bande 4:1');
  assert.ok(Math.abs(band.rect.y + band.rect.height / 2 - 0.5) < 1e-9, 'centrée');
  assert.equal(scoreRect({ window: full, windowSize: { width: 2048, height: 512 } }).source, 'window', 'fenêtre déjà 4:1 : toute la fenêtre');
  // Une place absurde ne donne pas un rectangle vide.
  assert.notEqual(scoreRect({ place: { x: 0.9, y: 0.9, width: 0.01, height: 0.01 }, window: full, frame: null }).source, 'place');
});

test('rectangle du score : le cadre noir du média de l’écran 5 est trouvé (image synthétique faite comme le pack)', () => {
  const { image, inner } = framedFullDmd();
  const frame = detectDmdFrame(image);
  assert.ok(frame, 'cadre trouvé');
  assert.ok(Math.abs(frame!.x - inner.x / image.width) < 0.03 && Math.abs(frame!.y - inner.y / image.height) < 0.03, 'bon endroit');
  assert.equal(scoreRect({ window: full, frame }).source, 'frame');
});

test('le rectangle passe au plugin par l’environnement, relu à l’identique', () => {
  assert.equal(SCORE_ENV, 'CYBERPINBALL_PUP_SCORE');
  const rect = { x: 0.02, y: 0.54, width: 0.95, height: 0.42 };
  assert.equal(scoreEnvValue(rect), '20,540,970,960');
  assert.deepEqual(parseScoreEnv('20,540,970,960'), { x: 0.02, y: 0.54, width: 0.95, height: 0.42 });
  for (const bad of [undefined, '', '1,2,3', '0,0,1000', 'a,b,c,d', '600,0,500,1000', '0,0,1001,1000', '0,0,10,1000']) assert.equal(parseScoreEnv(bad), undefined, String(bad));
  assert.equal(pluginHasScoreOnPup(Buffer.from(`xx${SCORE_DIRECT_ENV}yy`, 'utf16le')), true);
  assert.equal(pluginHasScoreOnPup(Buffer.from(`xx${SCORE_ENV}yy`)), false, 'plugin d’avant le réglage en direct');
  assert.equal(pluginHasScoreOnPup(Buffer.from('plugin ancien')), false, 'plugin sans cette capacité');
});

test('une ancienne place ne rétrécit plus le pack : ses clés sont retirées, celles du joueur gardées', () => {
  const place = { ScoreViewOutput: '1', ScoreViewDisplay: '2', ScoreViewFullScreen: '0', ScoreViewWndX: '191', ScoreViewWndY: '196', ScoreViewWidth: '1535', ScoreViewHeight: '675', 'Priority.B2S': '0' };
  const ini = ['[ScoreView]', ...Object.entries(place).map(([k, v]) => `${k} = ${v}`), ''].join('\n');
  // « PuP-Pack et score » : la fenêtre garde toute sa zone, seules les priorités sont posées.
  const both = dmdIniUpdate(ini, scoreViewKeys(true), place);
  assert.ok(both.content !== undefined);
  for (const key of Object.keys(place)) assert.doesNotMatch(both.content!, new RegExp(`^${key}\\b`, 'm'), `${key} retirée`);
  assert.match(both.content!, /Priority\.CyberPinballDmd\.Pup\s*=\s*100/);
  assert.match(both.content!, /Priority\.PUP\s*=\s*-1/);
  assert.deepEqual(both.written, scoreViewKeys(true));
  // Le joueur a changé une valeur depuis : elle reste.
  const edited = ini.replace('ScoreViewWidth = 1535', 'ScoreViewWidth = 1000');
  assert.match(dmdIniUpdate(edited, scoreViewKeys(true), place).content!, /ScoreViewWidth\s*=\s*1000/);
  // Retour à Automatique sans pack : tout ce que nous avons posé s'en va.
  assert.equal(dmdIniUpdate(both.content!, undefined, both.written!).content, '');
});

test('réparation et réglage : « Score seul » veut le DMD devant le pack, les autres valeurs le pack allumé', () => {
  const screens = [{ num: 5, description: 'FullDMD', mode: 'Show' }];
  const cabinet = { dmd: true, fullDmd: true } as never;
  assert.equal(dmdFrontSkip({ cabinet, screens }), 'fulldmd-pack');
  assert.equal(dmdFrontSkip({ cabinet, screens, scoreMode: 'auto' }), 'fulldmd-pack');
  assert.equal(dmdFrontSkip({ cabinet, screens, scoreMode: 'score' }), undefined, 'ligne Priority.PUP = 0 gardée');
  assert.equal(dmdFrontSkip({ cabinet, screens, scoreMode: 'pack' }), 'score-choice');
  assert.equal(dmdFrontSkip({ cabinet, screens, scoreMode: 'both' }), 'score-choice');
  assert.equal(dmdFrontSkip({ cabinet: undefined, screens, scoreMode: 'pack' }), 'score-choice');
});

function menuHost(over: Partial<DmdMenuHost> = {}): DmdMenuHost {
  return {
    screens: [{ fingerprint: 'fp0', label: '1 · FullDMD', bounds: { x: 0, y: 0, width: 1920, height: 1080 } }],
    keys: { previous: ['ShiftLeft'], next: ['ShiftRight'], confirm: ['Digit1'], exit: ['Escape'], up: ['ControlLeft'], down: ['ControlRight'] },
    table: 'The Big Lebowski',
    configuration: 'Borne',
    ownPlace: false,
    live: true,
    ...over,
  };
}

const dmdPageLines = (host: DmdMenuHost) => {
  const s = startDmdMenu({ screen: 0, zone: { x: 0, y: 0, width: 1, height: 1 }, hidden: false });
  s.page = 'dmd';
  return { s, lines: dmdMenuPanel(host, s, (c) => c[0]!).sections.flatMap((x) => x.items) };
};

test('menu en partie : la ligne du score n’existe que si le pack dessine dans la fenêtre du DMD, et propose les quatre valeurs', () => {
  assert.equal(dmdPageLines(menuHost()).lines.some((l) => /PuP-Pack/.test(l.label)), false, 'table sans pack dans la fenêtre : ligne cachée');
  const host = menuHost({ dmdScore: { mode: 'auto', note: 'à la prochaine partie' } });
  const { s, lines } = dmdPageLines(host);
  const line = lines.find((l) => l.label === 'Score du DMD avec le PuP-Pack');
  assert.ok(line, 'ligne présente sur la page DMD');
  assert.equal(line!.value, 'Automatique');
  s.item = line!.index;
  const seen: string[] = [];
  const outcomes: unknown[] = [];
  for (let i = 0; i < 4; i++) {
    outcomes.push(dmdMenuKey(host, s, { code: 'Digit1' }));
    seen.push(host.dmdScore!.mode);
  }
  assert.deepEqual(seen, ['both', 'pack', 'score', 'auto']);
  assert.deepEqual(outcomes, [{ dmdScore: 'both' }, { dmdScore: 'pack' }, { dmdScore: 'score' }, { dmdScore: 'auto' }]);
  assert.equal(s.notice, 'à la prochaine partie', 'dit honnêtement quand le réglage prend effet');
  assert.ok(dmdMenuAction, 'actions tactiles : même chemin que les touches');
});

// Côté application (app/dist/dmd-score.js, compilé avant les tests).
test('application : plugin ancien ou absent = jamais « capable » ; réglage gardé dans le .info de la table', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const mod = require(path.resolve(__dirname, '../../../../app/dist/dmd-score.js')) as {
    pluginScoreCapable(appDir: string, version: string | undefined): boolean;
    saveDmdScoreMode(table: { infoFile: string }, mode: string): void;
    dmdScoreNote(mode: string, live: boolean): string;
  };
  const app = fs.mkdtempSync(path.join(os.tmpdir(), 'dmdscore-app-'));
  const folder = path.join(app, 'natif', 'cyberpinball-dmd');
  fs.mkdirSync(folder, { recursive: true });
  assert.equal(mod.pluginScoreCapable(app, '10.8.1'), false, 'plugin absent');
  fs.writeFileSync(path.join(folder, 'plugin-cyberpinballdmd64.dll'), 'MZ ancien plugin');
  assert.equal(mod.pluginScoreCapable(app, '10.8.1'), false, 'plugin ancien : repli sans erreur');
  fs.writeFileSync(path.join(folder, 'plugin-cyberpinballdmd64.dll'), Buffer.from(`MZ nouveau plugin ${SCORE_DIRECT_ENV}`, 'utf16le'));
  const later = new Date(Date.now() + 5000);
  fs.utimesSync(path.join(folder, 'plugin-cyberpinballdmd64.dll'), later, later);
  assert.equal(mod.pluginScoreCapable(app, '10.8.1'), true, 'plugin qui lit la variable du rectangle');
  const infoFile = path.join(app, 'table.info');
  mod.saveDmdScoreMode({ infoFile }, 'pack');
  assert.equal(dmdScoreModeOf(JSON.parse(fs.readFileSync(infoFile, 'utf8'))), 'pack');
  mod.saveDmdScoreMode({ infoFile }, 'auto');
  assert.equal(dmdScoreModeOf(JSON.parse(fs.readFileSync(infoFile, 'utf8'))), 'auto');
  for (const mode of DMD_SCORE_MODES) {
    assert.match(mod.dmdScoreNote(mode, false), /prochaine partie/);
    assert.match(mod.dmdScoreNote(mode, true), /tout de suite/);
  }
});

test('place du score : gardée à part de celle de la fenêtre, dans le même fichier', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dmdscore-places-'));
  const window = { screen: 'fp0', zone: { x: 0.1, y: 0.2, width: 0.8, height: 0.6 }, at: 'a' };
  const score = { screen: 'fp0', zone: { x: 0.02, y: 0.54, width: 0.94, height: 0.42 }, at: 'b' };
  saveDmdPlaces(dir, withScorePlace(withDmdPlace(readDmdPlaces(dir), 'borne', 't', window), 'borne', 't', score));
  const file = readDmdPlaces(dir);
  assert.deepEqual(dmdPlaceOf(file, 'borne', 't'), window);
  assert.deepEqual(scorePlaceOf(file, 'borne', 't'), score);
  const back = withScorePlace(file, 'borne', 't', undefined);
  assert.equal('scores' in back, false, 'plus rien à garder');
  assert.deepEqual(dmdPlaceOf(back, 'borne', 't'), window, 'la place de la fenêtre reste');
  assert.deepEqual(scorePlaceOf(withDmdPlace(file, 'borne', 't', undefined), 'borne', 't'), score);
});

test('place du score ramenée dans la fenêtre du pack, et zone d’écran du rectangle', () => {
  const window = { x: 0.25, y: 0.5, width: 0.5, height: 0.5 };
  assert.deepEqual(scoreRectZone({ x: 0, y: 0.5, width: 1, height: 0.5 }, window), { x: 0.25, y: 0.75, width: 0.5, height: 0.25 });
  assert.deepEqual(scoreZoneInWindow({ x: 0, y: 0, width: 0.25, height: 0.25 }, window), { x: 0.25, y: 0.5, width: 0.25, height: 0.25 });
  assert.deepEqual(scoreZoneInWindow({ x: 0, y: 0, width: 1, height: 1, aspect: 4 }, window), window, 'plus grande : réduite, format libéré');
});

test('priorités d’une partie en « PuP-Pack et score » retirées avant la réparation, jamais celles du joueur', () => {
  const keys = scoreViewKeys(true);
  const ini = '[ScoreView]\nPriority.CyberPinballDmd.Pup = 100\nPriority.PUP = -1\nMyTweak = 3\n';
  const next = withoutScorePriorities(ini, { ...keys, 'Priority.B2S': '0' })!;
  assert.doesNotMatch(next.content!, /Priority/);
  assert.match(next.content!, /MyTweak/);
  assert.deepEqual(next.written, { 'Priority.B2S': '0' });
  assert.equal(withoutScorePriorities('[ScoreView]\nPriority.PUP = 0\n', undefined), undefined, 'ligne du joueur');
  assert.equal(withoutScorePriorities('[ScoreView]\nPriority.PUP = 30\n', { 'Priority.PUP': '-1' })!.content, undefined, 'changée depuis : elle reste');
});

test('menu en « PuP-Pack et score » : la place réglée est celle du score, sur l’écran du pack', () => {
  const auto = { screen: 0, zone: { x: 0.02, y: 0.54, width: 0.94, height: 0.42 }, hidden: false };
  const second = { fingerprint: 'fp1', label: '2 · Fronton', bounds: { x: 1920, y: 0, width: 1920, height: 1080 } };
  const host = menuHost({ packScore: true, general: auto, live: 'à la prochaine partie' });
  host.screens.push(second);
  const { s, lines } = dmdPageLines(host);
  const titles = () => dmdMenuPanel(host, s, (c) => c[0]!).sections.map((x) => x.title);
  assert.ok(titles().includes('Position du score · cadre du PuP-Pack'));
  const labels = lines.map((l) => l.label);
  assert.ok(labels.includes('Score') && labels.includes('Revenir au cadre du PuP-Pack'));
  assert.ok(!labels.includes('DMD') && !labels.includes('Revenir à la position générale'));
  assert.doesNotMatch(dmdMenuPanel(host, s, (c) => c[0]!).mouse, /autre écran/);
  s.item = lines.find((l) => l.label === 'Écran')!.index;
  dmdMenuKey(host, s, { code: 'Digit1' });
  assert.equal(s.mode, undefined, 'l’écran ne se choisit pas');
  assert.match(s.notice!, /reste sur son écran/);
  s.spot = { screen: 0, zone: { x: 0.2, y: 0.2, width: 0.2, height: 0.2 }, hidden: false };
  dmdMenuAction(host, s, { op: 'grab', screen: 0 });
  dmdMenuAction(host, s, { op: 'drag', handle: 'move', rect: { x: 0.8, y: 0.2, width: 0.2, height: 0.2 }, pointer: { x: 1.5, y: 0.5 } });
  assert.equal(s.spot.screen, 0, 'tiré hors de l’écran : il y reste');
  host.ownPlace = true;
  assert.ok(titles().includes('Position du score · réglée pour cette table'));
  markDmdGeneral(host, s);
  assert.deepEqual(s.spot.zone, auto.zone);
  assert.match(s.notice!, /cadre du PuP-Pack/);
});

test('menu en partie : la note suit la valeur choisie et la fenêtre du pack n’est jamais rétrécie (code de l’application)', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../../../../app/src/in-game-menu.ts'), 'utf8');
  assert.match(source, /saveDmdScoreMode\(game\.table, out\.dmdScore\);[\s\S]{0,260}menu\.state\.notice = dmdScoreNote\(out\.dmdScore, live\);/);
  // Table UnSpike d'abord : sa fenêtre est celle du jeu Stern, jamais un pack (packScore y est faux).
  assert.match(source, /const vpx = (?:stern \? sternWindow\(\) : )?g\.spa \|\| \(packScore && !score\?\.live\) \? undefined : vpxWindow\(/, 'plugin muet : la fenêtre du pack ne bouge pas');
  assert.match(source, /const packScore = !stern && /, 'partie UnSpike : jamais de place du score sur un pack');
  assert.match(source, /const spot = pack \? \{ screen: shown\.screen, zone: pack\.window, hidden: false \} : shown;/, 'le pack garde toute la zone du DMD');
  const front = fs.readFileSync(path.resolve(__dirname, '../../../../app/src/frontend.ts'), 'utf8');
  assert.match(front, /const decision = [^;]*await decideTableDisplays\(table,[^;]*;\s*\/\/ Pack et score[^\n]*\n\s*const scorePlan = decision \? await planDmdScore\(/, 'la décision précède le score du DMD');
  assert.match(front, /applyDisplayDecision\(table, decision, activeVpxIni\(loc\)\)/, 'l’applicateur unique pose les clés en dernier');
});

/** La décision des médias (medias-releve.ts) puis le score du DMD qu'elle donne (dmd-score.ts), comme avant une partie. */
async function planFor(planDmdScore: (table: unknown, ctx: unknown, decision: unknown) => Promise<any>, p: ReturnType<typeof packTable>, facts: unknown = p.ctx.facts) { // eslint-disable-line @typescript-eslint/no-explicit-any
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { decideTableDisplays } = require(path.resolve(__dirname, '../../../../app/dist/medias-releve.js')) as { decideTableDisplays(table: unknown, ctx: unknown): Promise<unknown> };
  const ctx = { ...p.ctx, facts };
  return planDmdScore(p.table, ctx, await decideTableDisplays(p.table, { ...ctx, root: p.root }));
}

/** Une table avec un pack FullDMD (image pleine, cadre vide en bas), un plugin capable et une borne à FullDMD. */
function packTable() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dmdscore-plan-'));
  const folder = path.join(root, 'Table');
  const pack = path.join(folder, 'pupvideos', 'pack');
  fs.mkdirSync(path.join(pack, 'FullDMD'), { recursive: true });
  const { image, inner } = framedFullDmd();
  fs.writeFileSync(path.join(pack, 'FullDMD', 'fond.png'), encodePng(image));
  fs.writeFileSync(path.join(pack, 'screens.pup'), ['ScreenNum,ScreenDes,PlayList,PlayFile,Loopit,Active,Priority,CustomPos', '5,FullDMD,FullDMD,fond.png,,ForceBack,,"5,0,0,100,100"', ''].join('\r\n'));
  fs.writeFileSync(path.join(pack, 'triggers.pup'), 'ID,Active\r\n');
  const plugin = path.join(root, 'app', 'natif', 'cyberpinball-dmd');
  fs.mkdirSync(plugin, { recursive: true });
  fs.writeFileSync(path.join(plugin, 'plugin-cyberpinballdmd64.dll'), Buffer.from(SCORE_DIRECT_ENV, 'utf16le'));
  const dataDir = path.join(root, 'donnees');
  fs.mkdirSync(dataDir);
  const cabinet = { id: 'borne', name: 'Borne', screens: [{ fingerprint: 'fp0', widthPx: 1920, heightPx: 1080 }], roles: { dmd: 'fp0' }, dmdKind: 'fulldmd' };
  const table = { id: 'Table', folder, file: path.join(folder, 'Table.vpx'), infoFile: path.join(folder, 'Table.info'), info: {} };
  return { root, table, inner, image, dataDir, ini: path.join(folder, 'Table.ini'), ctx: { cabinet, dataDir, facts: { drawsDmd: true, pup: {} }, appDir: path.join(root, 'app'), vpxVersion: '10.8.1' } };
}

test('avant la partie : une place de fenêtre d’avant le pack ne déplace pas le score, la place du score si', async () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { planDmdScore, saveDmdScoreMode } = require(path.resolve(__dirname, '../../../../app/dist/dmd-score.js')) as {
    planDmdScore(table: unknown, ctx: unknown, decision: unknown): Promise<{ effect: string; keepWindow: boolean; source?: string; env: Record<string, string>; shown?: string; rect?: { y: number }; spot?: { auto: unknown; automatic: string; asIs: string } } | undefined>;
    saveDmdScoreMode(table: unknown, mode: string): void;
  };
  const p = packTable();
  const plan = () => planFor(planDmdScore as never, p) as ReturnType<typeof planDmdScore>;
  const old = { screen: 'fp0', zone: { x: 0.099, y: 0.181, width: 0.799, height: 0.625 }, at: 'a' };
  saveDmdPlaces(p.dataDir, withDmdPlace(readDmdPlaces(p.dataDir), 'borne', 'Table', old));
  const first = (await plan())!;
  assert.equal(first.effect, 'both');
  assert.equal(first.source, 'frame', 'le cadre du pack');
  assert.ok(Math.abs(first.rect!.y - p.inner.y / p.image.height) < 0.03);
  assert.equal(first.keepWindow, true);
  assert.equal(first.env[SCORE_MODE_ENV], 'both');
  assert.equal(first.env[SCORE_DIRECT_ENV], path.join(p.dataDir, SCORE_DIRECT_FILE));
  const score = { screen: 'fp0', zone: { x: 0.1, y: 0.6, width: 0.5, height: 0.3 }, at: 'b' };
  saveDmdPlaces(p.dataDir, withScorePlace(readDmdPlaces(p.dataDir), 'borne', 'Table', score));
  const placed = (await plan())!;
  assert.equal(placed.source, 'place');
  assert.equal(placed.env[SCORE_ENV], '100,600,600,900');
  assert.deepEqual(placed.spot!.auto, first.spot!.auto, '« revenir » ramène au cadre du pack');
  // Score masqué : le pack seul, et le menu garde de quoi le remontrer.
  saveDmdPlaces(p.dataDir, withScorePlace(readDmdPlaces(p.dataDir), 'borne', 'Table', { ...score, hidden: true }));
  const hidden = (await plan())!;
  assert.deepEqual([hidden.effect, hidden.shown, hidden.env[SCORE_MODE_ENV]], ['both', 'pack', 'pack']);
  assert.deepEqual(dmdPlaceOf(readDmdPlaces(p.dataDir), 'borne', 'Table'), old, 'les places restent');
  saveDmdScoreMode(p.table, 'score');
  const score2 = (await plan())!;
  assert.deepEqual([score2.effect, score2.shown, score2.keepWindow], ['score', 'score', false], 'le plugin tient la fenêtre : le pack peut revenir pendant la partie');
  assert.deepEqual([score2.spot!.automatic, score2.spot!.asIs], ['both', 'pack']);
  saveDmdScoreMode(p.table, 'pack');
  const pack = (await plan())!;
  assert.deepEqual([pack.effect, pack.shown, pack.keepWindow], ['pack', 'pack', true]);
  // Une ligne Priority.PUP dans le .ini n'est plus lue : les clés de source sont recalculées à chaque partie (medias-partie.ts, P1).
  saveDmdScoreMode(p.table, 'auto');
  fs.writeFileSync(p.ini, '[ScoreView]\nPriority.PUP = 30\n');
  assert.equal((await plan())!.effect, 'both');
});

test('avant la partie : FullDMD du .directb2s avec ses afficheurs, le plugin lui laisse la fenêtre et le menu garde les quatre valeurs', async () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { planDmdScore, dmdScoreRow } = require(path.resolve(__dirname, '../../../../app/dist/dmd-score.js')) as {
    planDmdScore(table: unknown, ctx: unknown, decision: unknown): Promise<{ effect: string; shown?: string; spot?: { automatic: string; asIs: string }; log: string }>;
    dmdScoreRow(table: unknown, facts: unknown): { mode: string } | undefined;
  };
  const p = packTable();
  const image = encodePng({ width: 16, height: 9, data: Buffer.alloc(16 * 9 * 4, 255) }).toString('base64');
  const b2s = (parent: string) =>
    fs.writeFileSync(path.join(p.table.folder, 'Table.directb2s'), `<DirectB2SData Version="1.23"><Scores>${[1, 2].map((id) => `<Score Parent="${parent}" ID="${id}" ReelType="Dream7LED14" Digits="16" DisplayState="0" />`).join('')}</Scores><Images><BackglassImage Value="${image}" /><DMDImage Value="${image}" /></Images></DirectB2SData>`);
  // Le pack porte le nom de la ROM : le plugin PUP le lance sans que le script en parle.
  const facts = { usesPinmame: true, roms: ['pack'], drawsDmd: true };
  b2s('DMD');
  const plan = await planFor(planDmdScore as never, p, facts);
  assert.deepEqual([plan.effect, plan.shown], ['score', 'score']);
  assert.deepEqual([plan.spot!.automatic, plan.spot!.asIs], ['score', 'pack']);
  assert.match(plan.log, /règle D1/);
  assert.deepEqual(dmdScoreRow(p.table, facts), { mode: 'auto' }, 'le réglage est proposé en partie');
  // Mêmes fichiers, afficheurs sur le fond : le pack et le score ensemble, comme avant.
  b2s('Backglass');
  assert.equal((await planFor(planDmdScore as never, p, facts)).effect, 'both');
});

test('en direct : chaque réglage et chaque place partent au plugin, seulement s’il a répondu pour cette partie', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dmdscore-direct-'));
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { prepareScoreDirect, startScoreDirect } = require(path.resolve(__dirname, '../../../../app/dist/score-direct.js')) as {
    prepareScoreDirect(dataDir: string, log: (l: string) => void): void;
    startScoreDirect(game: unknown, log: (l: string) => void): { live: boolean; effect: string; placesScore: boolean; switched: boolean; choose(mode: string): boolean; show(score?: unknown): void; end(): void };
  };
  const file = path.join(dir, SCORE_DIRECT_FILE);
  const ready = file + SCORE_DIRECT_READY_SUFFIX;
  const spot = { auto: full, window: full, effect: 'both', automatic: 'both', asIs: 'score', shown: 'both', rect: { x: 0.02, y: 0.54, width: 0.95, height: 0.42 } };
  const place = { zone: { x: 0.02, y: 0.54, width: 0.95, height: 0.42 }, hidden: false };
  fs.writeFileSync(ready, 'pid 41\nscore\n');
  const direct = startScoreDirect({ pid: 42, tableId: 'T', dataDir: dir, spot }, () => undefined);
  assert.equal(direct.live, false, 'la marque d’une autre partie');
  assert.equal(direct.choose('pack'), false);
  direct.show(place);
  assert.equal(fs.existsSync(file), false, 'rien d’écrit sans réponse');
  assert.equal(direct.effect, 'both', 'la partie garde ce qu’elle montre');
  fs.writeFileSync(ready, 'pid 42\nscore\n');
  direct.show(place);
  assert.equal(fs.existsSync(file), false, 'rien n’a changé : rien à dire');
  const sent = () => fs.readFileSync(file, 'utf8');
  direct.show({ ...place, zone: { x: 0.1, y: 0.1, width: 0.5, height: 0.25 } });
  assert.equal(sent(), 'pid 42\nmode both\nzone 100,100,600,350\n', 'la place suit le geste');
  direct.show({ ...place, hidden: true });
  assert.match(sent(), /^mode pack$/m, 'score masqué : le pack seul');
  assert.equal(direct.choose('score'), true);
  assert.deepEqual([direct.placesScore, direct.switched], [false, true], 'la place à régler devient celle de la fenêtre');
  direct.show();
  assert.match(sent(), /^mode score$/m);
  direct.choose('pack');
  assert.equal(direct.placesScore, true);
  direct.show(place);
  assert.match(sent(), /^mode pack$/m);
  direct.choose('auto');
  direct.show(place);
  assert.equal(sent(), 'pid 42\nmode both\nzone 20,540,970,960\n', 'Automatique : ce qu’il donne pour cette table');
  // Une table où Automatique ne change rien : ce que la fenêtre montrait d'avance.
  const asIs = startScoreDirect({ pid: 42, tableId: 'T', dataDir: dir, spot: { ...spot, automatic: 'asIs' } }, () => undefined);
  asIs.choose('auto');
  asIs.show();
  assert.match(sent(), /^mode score$/m);
  asIs.end();
  assert.equal(fs.existsSync(file), false);
  prepareScoreDirect(dir, () => undefined);
  assert.equal(fs.existsSync(ready), false, 'ni réglage ni marque pour la partie suivante');
});

test('en direct : la place du score et celle de la fenêtre gardent chacune leur réglage', () => {
  const window = { screen: 1, zone: { x: 0.1, y: 0.1, width: 0.5, height: 0.5 }, hidden: false };
  const onPack = { screen: 1, zone: { x: 0.02, y: 0.54, width: 0.9, height: 0.4 }, hidden: false };
  const s = startDmdMenu(onPack);
  s.spot.zone.x = 0.05;
  const left = switchDmdMenuPlace(s, { spot: window, saved: window });
  assert.deepEqual([s.spot, s.saved], [window, window]);
  assert.equal(dmdMenuDirty(s), false);
  switchDmdMenuPlace(s, left);
  assert.equal(s.spot.zone.x, 0.05, 'le réglage en cours est retrouvé');
  assert.equal(dmdMenuDirty(s), true);
});

test('entre deux parties : la fenêtre n’est dite au pack que si le réglage la lui laisse', () => {
  const p = packTable();
  const facts = { drawsDmd: true, pup: {} } as never;
  const says = (info: object, ini: string) => {
    fs.writeFileSync(p.table.infoFile, JSON.stringify(info));
    fs.writeFileSync(p.ini, ini);
    return pupInDmdWindow(p.table as never, facts);
  };
  const ours = '[ScoreView]\nPriority.CyberPinballDmd.Pup = 100\nPriority.PUP = -1\n';
  assert.equal(says({}, ours), true);
  assert.equal(says({ CyberPinball: { dmdScore: 'both' } }, ours), true);
  assert.equal(says({ CyberPinball: { dmdScore: 'score' } }, ours), false);
  // Le .ini et la trace de l'ancienne réparation ne sont plus lus : « Score seul » est le seul réglage qui retire la fenêtre au pack.
  assert.equal(says({ CyberPinball: { pup: { pack: { dmdFront: 'priorityPup' } } } }, ours), true);
  assert.equal(says({}, '[ScoreView]\nPriority.PUP = 0\n'), true);
});

test('pack livré coupé, rallumé par le .vbs joué : le score passe par-dessus et le réglage est proposé (The Big Lebowski, 12/12/2026)', async () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { planDmdScore, dmdScoreRow } = require(path.resolve(__dirname, '../../../../app/dist/dmd-score.js')) as {
    planDmdScore(table: unknown, ctx: unknown, decision: unknown): Promise<{ effect: string } | undefined>;
    dmdScoreRow(table: unknown, facts: unknown): { mode: string } | undefined;
  };
  const p = packTable();
  const coupe = { disabledBy: { variable: 'usePUP', value: 'False', line: 43 } };
  const essai = async (pups: object) => {
    const facts = { drawsDmd: true, ...pups };
    return [(await planFor(planDmdScore as never, p, facts))?.effect, dmdScoreRow(p.table, facts)?.mode];
  };
  assert.deepEqual(await essai({ pup: coupe, pupPlayed: {} }), ['both', 'auto']);
  assert.deepEqual(await essai({ pupPlayed: {} }), ['both', 'auto'], 'pack lancé par le seul .vbs');
  // Le script joué ne lance pas le pack : rien à superposer, rien à régler.
  assert.deepEqual(await essai({ pup: coupe }), [undefined, undefined]);
  assert.deepEqual(await essai({ pup: {}, pupPlayed: coupe }), [undefined, undefined]);
  assert.deepEqual(await essai({ pup: {}, pupPlayed: null }), [undefined, undefined]);
  // Le plugin PUP de VPX lance seul le pack nommé comme la ROM : il tourne quoi que dise le script (Back to the Future, 13/12/2026).
  assert.deepEqual(await essai({ usesPinmame: true, roms: ['PACK'] }), ['both', 'auto'], 'aucun PuP dans le script');
  assert.deepEqual(await essai({ usesPinmame: true, roms: ['pack'], pup: coupe }), ['both', 'auto'], 'PuP coupé dans le script');
  assert.deepEqual(await essai({ usesPinmame: true, roms: ['autre_l1'] }), [undefined, undefined], 'pack d’un autre nom');
  assert.deepEqual(await essai({ usesPinmame: false, roms: ['pack'] }), [undefined, undefined], 'table sans PinMAME');
  fs.mkdirSync(path.join(p.table.folder, 'pupvideos', 'autre'), { recursive: true });
  const rom = { usesPinmame: true, roms: ['pack'], drawsDmd: true } as never;
  assert.deepEqual(runningPupPacks(p.table as never, rom).map((d) => path.basename(d)), ['pack'], 'le seul pack de la ROM');
  assert.equal(runningPupPacks(p.table as never, undefined).length, 2, 'script inconnu : tous');
  fs.writeFileSync(p.ini, '');
  assert.equal(pupInDmdWindow(p.table as never, rom), true);
  fs.writeFileSync(p.ini, '[ScoreView]\nPriority.PUP = 0\n');
  assert.equal(pupInDmdWindow(p.table as never, rom), true, 'le .ini n’est plus lu');
});
