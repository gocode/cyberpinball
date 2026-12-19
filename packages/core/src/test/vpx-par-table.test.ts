// VPX par table (app/src/vpx-par-table.ts, vpx-essai.ts) : le VPX de Cyber Pinball (10.8.1) ou le VPX d'essai (10.9 bêta)
// choisi pour chaque table, sans choix = mode de la borne, sauf les tables UnSpike que la 10.9 bêta ne démarre pas ;
// le VPX d'une partie suit la table (INI, profil de table), puis la borne retrouve son mode.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { REPO_ROOT } from './i18n-scan';
import { componentPaths } from '../locations';
import { engineChoiceOf, OWN_VPX_CHOICE, readOtherVpx, repairReplacedOtherVpx, shownVpxChoice, TRIAL_VPX_CHOICE, withVpxChoice } from '../autres-vpx';

interface Entry {
  id: string;
  version: string;
  trial?: boolean;
  installDir: string;
  sha256: string;
  size: number;
}
type Game = { kind: 'own' } | { kind: 'trial'; version: string };
const essai = require(path.join(REPO_ROOT, 'app', 'dist', 'vpx-essai.js')) as {
  writeTrialChoice(dataDir: string, version: string | undefined): void;
  setGameVpx(next: Game | undefined): void;
  installedTrialVpx(root: string | undefined, dataDir: string, opts?: { manifest?: Entry[] }): { version: string } | undefined;
  vpxInUse(loc: { root: string; dataDir: string }, opts?: { manifest?: Entry[] }): { version: string; trial: boolean } | undefined;
};
const parTable = require(path.join(REPO_ROOT, 'app', 'dist', 'vpx-par-table.js')) as {
  decideTableVpx(o: { choice: 'own' | 'trial' | undefined; globalTrial: boolean; trialVersion: string | undefined; unspike: boolean }): { game: Game | undefined; note?: string };
};

const tmp = (prefix: string) => fs.mkdtempSync(path.join(os.tmpdir(), prefix));

test('le choix de la table : cyberpinball et essai se lisent, se montrent, s’écrivent et ne sont jamais réparés', () => {
  const info = withVpxChoice({}, TRIAL_VPX_CHOICE);
  assert.equal(engineChoiceOf(info, 'a.vpx'), 'trial');
  assert.equal(engineChoiceOf(withVpxChoice(info, OWN_VPX_CHOICE), 'a.vpx'), 'own');
  assert.equal(engineChoiceOf(withVpxChoice(info, undefined), 'a.vpx'), undefined, 'sans choix : le mode de la borne');
  assert.equal(shownVpxChoice(info, [], 'a.vpx'), TRIAL_VPX_CHOICE);
  assert.equal(shownVpxChoice({ CyberPinball: { vpx: 'vpx-10.7.4' } }, [], 'a.vpx'), undefined, 'un VPX retiré ne compte plus');
  // La réparation au démarrage ne prend pas ces valeurs pour un autre VPX remplacé.
  const dir = tmp('cp-parvpx-');
  const infoFile = path.join(dir, 'a.info');
  fs.writeFileSync(infoFile, JSON.stringify(info));
  const lines: string[] = [];
  assert.equal(repairReplacedOtherVpx(dir, '10.8.1-5436', [{ file: path.join(dir, 'a.vpx'), infoFile, info }], (l) => lines.push(l)), 0);
  assert.deepEqual(readOtherVpx(dir), []);
  assert.equal(JSON.parse(fs.readFileSync(infoFile, 'utf8')).CyberPinball.vpx, TRIAL_VPX_CHOICE);
});

test('décision : le choix de la table passe avant le mode de la borne ; une table UnSpike sans choix reste en 10.8.1', () => {
  const d = parTable.decideTableVpx;
  const base = { globalTrial: false, trialVersion: '10.9.0-7328', unspike: false };
  assert.deepEqual(d({ ...base, choice: undefined }), { game: undefined }, 'sans choix, borne en 10.8.1 : rien ne change');
  assert.deepEqual(d({ ...base, choice: undefined, globalTrial: true }), { game: undefined }, 'sans choix, mode d’essai de la borne : il s’applique');
  assert.deepEqual(d({ ...base, choice: 'trial' }), { game: { kind: 'trial', version: '10.9.0-7328' } });
  assert.deepEqual(d({ ...base, choice: 'own', globalTrial: true }), { game: { kind: 'own' } });
  const spike = d({ ...base, choice: undefined, globalTrial: true, unspike: true });
  assert.deepEqual(spike.game, { kind: 'own' });
  assert.match(spike.note ?? '', /UnSpike/, 'journalisé');
  assert.deepEqual(d({ ...base, choice: undefined, unspike: true }), { game: undefined }, 'borne en 10.8.1 : déjà le bon VPX');
  assert.deepEqual(d({ ...base, choice: 'trial', unspike: true, globalTrial: true }).game, { kind: 'trial', version: '10.9.0-7328' }, 'choix explicite respecté');
  const missing = d({ ...base, choice: 'trial', trialVersion: undefined });
  assert.deepEqual(missing.game, { kind: 'own' }, 'VPX d’essai absent : VPX de Cyber Pinball');
  assert.ok(missing.note);
});

test('le VPX d’une partie : posé pour la table, retiré ensuite, le mode de la borne reste celui du fichier de choix', () => {
  const root = tmp('cp-parvpx-racine-');
  const data = tmp('cp-parvpx-data-');
  const own: Entry = { id: 'vpx', version: '10.8.1-1', installDir: 'emulators/vpx', sha256: '', size: 0 };
  const trial: Entry = { id: 'vpx', version: '10.9.0-1', trial: true, installDir: 'emulators/vpx', sha256: '', size: 0 };
  const manifest = [own, trial];
  const loc = { root, dataDir: data };
  fs.mkdirSync(componentPaths(root, 'emulators/vpx', '10.9.0-1').version, { recursive: true });
  assert.equal(essai.installedTrialVpx(root, data, { manifest })?.version, '10.9.0-1', 'installée, même sans mode d’essai de la borne');
  assert.equal(essai.vpxInUse(loc, { manifest })?.trial === true, false, 'borne en 10.8.1');
  try {
    essai.setGameVpx({ kind: 'trial', version: '10.9.0-1' });
    assert.equal(essai.vpxInUse(loc, { manifest })?.version, '10.9.0-1', 'la table a choisi l’essai');
    essai.writeTrialChoice(data, '10.9.0-1');
    essai.setGameVpx({ kind: 'own' });
    assert.equal(essai.vpxInUse(loc, { manifest })?.trial === true, false, 'la table a choisi 10.8.1 malgré le mode d’essai de la borne');
  } finally {
    essai.setGameVpx(undefined);
  }
  assert.equal(essai.vpxInUse(loc, { manifest })?.version, '10.9.0-1', 'la partie finie : le mode de la borne');
});
