// Applicateur unique des médias en partie (app/src/medias-applique.ts) : les clés de source de VPX posées d'après la
// décision, recalculées à chaque partie (une ligne sans trace, comme Stargate, n'est jamais un choix du joueur), et les
// marques d'avant retirées une fois.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { IniDocument } from '../ini';
import { readDmdPlaces, saveDmdPlaces, withDmdPlace } from '../dmdplace';
import { decideDisplays, type DisplayFacts } from '../medias-partie';

const mod = require(path.resolve(__dirname, '../../../../app/dist/medias-applique.js')) as {
  applyDisplayDecision(table: { file: string }, decision: { plan: ReturnType<typeof decideDisplays>; facts: DisplayFacts }, globalIni: string | undefined): { settings: { parkDmd: boolean; plugin?: string }; changed: boolean };
  releaseLegacyMedias(table: { id: string; infoFile: string }, ctx: { dataDir: string; configuration: string | undefined }): string[];
  describeDisplayPlan(plan: ReturnType<typeof decideDisplays>): string;
};

const GLOBAL = '[Backglass]\r\nPriority.PUP = 100\r\nPriority.B2S = 50\r\n\r\n[ScoreView]\r\nPriority.PUP = 100\r\nPriority.B2S = 50\r\nPriority.ScoreView = 10\r\nPriority.Nixie = 10\r\n\r\n[Topper]\r\nPriority.PUP = 100\r\n\r\n[Plugin.B2S]\r\nScoreViewDMDOverlay = 1\r\n';

function facts(over: Partial<DisplayFacts> = {}): DisplayFacts {
  return { cabinet: { dmd: 'fulldmd', topper: false }, drawsDmd: true, media: { backglass: true, fullDmd: true, fullDmdFrame: false, topper: false }, pluginCapable: true, ...over };
}

function workspace(): { dir: string; vpx: string; ini: string; global: string; dataDir: string } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-medias-applique-'));
  const vpx = path.join(dir, 'Table.vpx');
  const global = path.join(dir, 'VPinballX.ini');
  fs.writeFileSync(vpx, '');
  fs.writeFileSync(global, GLOBAL);
  return { dir, vpx, ini: path.join(dir, 'Table.ini'), global, dataDir: path.join(dir, 'data') };
}

test('Back to the Future : le FullDMD du .directb2s passe devant le pack, sans incrustation, et une ligne sans trace est remplacée', () => {
  const w = workspace();
  // Une ancienne réparation a laissé Priority.PUP = 0 sans trace : ce n'est pas un choix du joueur, la décision la recalcule.
  fs.writeFileSync(w.ini, '[Player]\r\nScreenPlayerY = -2.27\r\n\r\n[ScoreView]\r\nPriority.PUP = 0\r\n');
  const f = facts({ b2s: { fullDmd: true, fullDmdScore: true, backglassScore: false }, pack: { backglass: true, dmd: true, topper: false, playfield: [], writesScore: false } });
  const decision = { plan: decideDisplays(f), facts: f };
  const first = mod.applyDisplayDecision({ file: w.vpx }, decision, w.global);
  assert.equal(first.changed, true);
  assert.equal(first.settings.parkDmd, false);
  const doc = IniDocument.parse(fs.readFileSync(w.ini, 'utf8'));
  assert.equal(doc.get('Player', 'ScreenPlayerY'), '-2.27', 'le reste du .ini est gardé');
  assert.equal(doc.get('ScoreView', 'Priority.B2S'), '100');
  assert.equal(doc.get('ScoreView', 'Priority.PUP'), '-1');
  assert.equal(doc.get('Plugin.B2S', 'ScoreViewDMDOverlay'), '0');
  // Recalculé à chaque partie : la seconde application ne change plus rien.
  assert.equal(mod.applyDisplayDecision({ file: w.vpx }, decision, w.global).changed, false);
  fs.rmSync(w.dir, { recursive: true, force: true });
});

test('sans rien à poser : les clés tenues sont retirées, le .ini vidé disparaît', () => {
  const w = workspace();
  fs.writeFileSync(w.ini, '[ScoreView]\r\nPriority.PUP = 0\r\nPriority.B2S = 0\r\n');
  const f = facts({ drawsDmd: false, media: { backglass: false, fullDmd: false, fullDmdFrame: false, topper: false } });
  const result = mod.applyDisplayDecision({ file: w.vpx }, { plan: decideDisplays(f), facts: f }, w.global);
  assert.equal(result.changed, true);
  assert.equal(fs.existsSync(w.ini), false);
  fs.rmSync(w.dir, { recursive: true, force: true });
});

test('marques d’avant : la place masquée par Cyber Pinball et l’incrustation coupée sont retirées, la place du joueur est gardée', () => {
  const w = workspace();
  fs.mkdirSync(w.dataDir, { recursive: true });
  const zone = { x: 0, y: 0, width: 1, height: 1 };
  const infoFile = path.join(w.dir, 'Table.info');
  const table = { id: 'Table', infoFile };
  // Place masquée posée par nous : même date que la trace.
  fs.writeFileSync(infoFile, JSON.stringify({ CyberPinball: { b2sOverlayOff: true, b2sDmdHide: { borne: '2026-12-01T10:00:00Z' }, dmdScore: 'both' } }));
  saveDmdPlaces(w.dataDir, withDmdPlace(readDmdPlaces(w.dataDir), 'borne', 'Table', { screen: 'fp1', zone, hidden: true, at: '2026-12-01T10:00:00Z' }));
  const lines = mod.releaseLegacyMedias(table, { dataDir: w.dataDir, configuration: 'borne' });
  assert.equal(lines.length, 2);
  assert.equal(readDmdPlaces(w.dataDir).places?.borne?.Table, undefined);
  const info = JSON.parse(fs.readFileSync(infoFile, 'utf8')).CyberPinball;
  assert.deepEqual(info, { dmdScore: 'both' });
  assert.deepEqual(mod.releaseLegacyMedias(table, { dataDir: w.dataDir, configuration: 'borne' }), [], 'une seconde fois : rien à retirer');
  // Place masquée par le joueur (autre date que la trace) : gardée.
  fs.writeFileSync(infoFile, JSON.stringify({ CyberPinball: { b2sDmdHide: { borne: '2026-12-01T10:00:00Z' } } }));
  saveDmdPlaces(w.dataDir, withDmdPlace(readDmdPlaces(w.dataDir), 'borne', 'Table', { screen: 'fp1', zone, hidden: true, at: '2026-12-05T08:00:00Z' }));
  mod.releaseLegacyMedias(table, { dataDir: w.dataDir, configuration: 'borne' });
  assert.equal(readDmdPlaces(w.dataDir).places?.borne?.Table?.hidden, true);
  fs.rmSync(w.dir, { recursive: true, force: true });
});

test('journal : une ligne par écran qui a des éléments', () => {
  const f = facts({ b2s: { fullDmd: true, fullDmdScore: true, backglassScore: false } });
  const line = mod.describeDisplayPlan(decideDisplays(f));
  assert.match(line, /DMD D\d/);
});
