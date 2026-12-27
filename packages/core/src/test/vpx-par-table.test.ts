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
import { vpxStartsUnspike } from '../unspike';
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
  launchedVpxKind(d: { game: Game | undefined }, globalTrial: boolean): 'own' | 'trial';
  decideTableVpx(o: { choice: 'own' | 'trial' | undefined; globalTrial: boolean; trialVersion: string | undefined; unspike: boolean; vpmu?: boolean }): { game: Game | undefined; note?: string; unspikeKept?: true };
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
  // La 10.9.0-7328 d'essai est le build Windows classique (Legacy_BGFX) : à l'essai sur la borne, elle démarre UnSpike ; un
  // VPX 10.9 sans cette garantie (une 10.9.1) ne le démarre pas.
  assert.deepEqual(d({ ...base, choice: 'trial', unspike: true }).game, { kind: 'trial', version: '10.9.0-7328' }, 'build classique : la table UnSpike peut partir avec lui');
  assert.deepEqual(d({ ...base, choice: undefined }), { game: undefined }, 'sans choix, borne en 10.8.1 : rien ne change');
  assert.deepEqual(d({ ...base, choice: undefined, globalTrial: true }), { game: undefined }, 'sans choix, mode d’essai de la borne : il s’applique');
  assert.deepEqual(d({ ...base, choice: 'trial' }), { game: { kind: 'trial', version: '10.9.0-7328' } });
  assert.deepEqual(d({ ...base, choice: 'own', globalTrial: true }), { game: { kind: 'own' } });
  const spike = d({ ...base, trialVersion: '10.9.1-8000', choice: undefined, globalTrial: true, unspike: true });
  assert.deepEqual(spike.game, { kind: 'own' });
  assert.match(spike.note ?? '', /UnSpike/, 'journalisé');
  assert.deepEqual(d({ ...base, choice: undefined, unspike: true }), { game: undefined }, 'borne en 10.8.1 : déjà le bon VPX');
  const chosenTrial = d({ ...base, trialVersion: '10.9.1-8000', choice: 'trial', unspike: true, globalTrial: true });
  assert.deepEqual(chosenTrial.game, { kind: 'own' }, 'choix explicite de l’essai : jamais, la 10.9 ne démarre pas UnSpike');
  assert.equal(chosenTrial.unspikeKept, true, 'la fiche le dit');
  assert.match(chosenTrial.note ?? '', /UnSpike\.Controller/, 'journalisé avec la raison');
  const missing = d({ ...base, choice: 'trial', trialVersion: undefined });
  assert.deepEqual(missing.game, { kind: 'own' }, 'VPX d’essai absent : VPX de Cyber Pinball');
  assert.ok(missing.note);
});

test('invariant : une table UnSpike ne part jamais sur un VPX sans UnSpike.Controller', () => {
  // vpxStartsUnspike : la 10.9 (API de plugins) ne crée pas UnSpike.Controller (Guardians, borne, 19 et 21/12/2026).
  assert.equal(vpxStartsUnspike('10.8.1-5436'), true);
  assert.equal(vpxStartsUnspike(undefined), true, 'version du VPX de Cyber Pinball inconnue : la 10.8');
  for (const v of ['10.9.0-7267', '10.9.1', '10.10.0', '11.0']) assert.equal(vpxStartsUnspike(v), false, v);
  assert.equal(vpxStartsUnspike('10.9.0-7328'), true, 'build Windows classique Legacy_BGFX (hypothèse à confirmer sur la borne)');
  for (const trialVersion of ['10.9.0-7267', '10.9.1-8000', undefined]) {
    for (const choice of ['own', 'trial', undefined] as const) {
      for (const globalTrial of [false, true]) {
        // tableVpxPlan : `unspike` vaut vrai quand l'essai jouerait la table (son choix ou le mode de la borne).
        const unspike = choice === 'trial' || (!choice && globalTrial);
        const decision = parTable.decideTableVpx({ choice, globalTrial, trialVersion, unspike });
        const kind = parTable.launchedVpxKind(decision, globalTrial);
        const version = decision.game?.kind === 'trial' ? decision.game.version : kind === 'trial' ? trialVersion : undefined;
        assert.ok(kind === 'own' || vpxStartsUnspike(version), JSON.stringify({ trialVersion, choice, globalTrial, kind, version }));
        if (unspike && (trialVersion || globalTrial)) assert.equal(decision.unspikeKept, true, `la fiche le dit : ${JSON.stringify({ trialVersion, choice, globalTrial })}`);
      }
    }
  }
});

test('décision : une table VPMU part toujours avec le VPX d’essai 10.9, quel que soit le choix', () => {
  const d = parTable.decideTableVpx;
  const base = { globalTrial: false, trialVersion: '10.9.0-7328', unspike: false, vpmu: true };
  for (const choice of [undefined, 'trial', 'own'] as const) assert.deepEqual(d({ ...base, choice }).game, { kind: 'trial', version: '10.9.0-7328' }, `choix ${choice ?? 'aucun'}`);
  assert.match(d({ ...base, choice: 'own' }).note ?? '', /VPMU/, 'le choix contourné est journalisé');
  assert.equal(d({ ...base, choice: undefined }).note, undefined);
  const none = d({ ...base, choice: undefined, trialVersion: undefined });
  assert.deepEqual(none.game, { kind: 'own' });
  assert.match(none.note ?? '', /VPMU/, 'refusée ensuite au lancement (vpmu-partie.ts)');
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

test('le VPX annoncé est celui qui se lance : choix, mode de la borne et règle UnSpike', () => {
  for (const choice of ['own', 'trial', undefined] as const) {
    for (const globalTrial of [false, true]) {
      for (const unspike of [false, true]) {
        const decision = parTable.decideTableVpx({ choice, globalTrial, trialVersion: '10.9.0-7328', unspike });
        const announced = parTable.launchedVpxKind(decision, globalTrial);
        // Ce que vpxInUse lance : la surcharge de la partie, sinon le mode de la borne.
        const launched = decision.game ? decision.game.kind : globalTrial ? 'trial' : 'own';
        assert.equal(announced, launched, JSON.stringify({ choice, globalTrial, unspike }));
      }
    }
  }
  const trialGlobal = (unspike: boolean, choice?: 'own' | 'trial', trialVersion = '10.9.1-8000') => parTable.launchedVpxKind(parTable.decideTableVpx({ choice, globalTrial: true, trialVersion, unspike }), true);
  assert.equal(trialGlobal(true), 'own', 'UnSpike sans choix, mode d’essai : 10.8.1');
  assert.equal(trialGlobal(false), 'trial', 'autre table sans choix : le mode de la borne');
  assert.equal(trialGlobal(true, 'trial'), 'own', 'UnSpike : même le choix explicite de la 10.9 reste en 10.8.1');
  // Le build Windows classique (Legacy_BGFX, 10.9.0-7328) à l'essai sur la borne : il démarre UnSpike, la table part avec lui.
  assert.equal(trialGlobal(true, undefined, '10.9.0-7328'), 'trial', 'build classique : UnSpike part avec la 10.9');
  assert.equal(parTable.launchedVpxKind(parTable.decideTableVpx({ choice: 'trial', globalTrial: false, trialVersion: undefined, unspike: false }), false), 'own', 'essai choisi mais non installé : 10.8.1');
});

test('les textes (Jouer, fiche) suivent le VPX lancé de la table', () => {
  const menu = require(path.join(REPO_ROOT, 'app', 'dist', 'autres-vpx-menu.js')) as {
    playedWithText(chosen: undefined, own: string, trial: { version: string; global: boolean }, choice: string | undefined, launched: { kind: 'own' | 'trial'; version: string | undefined; bySetting: boolean }): string;
  };
  const trial = { version: '10.9.0-7328', global: false };
  assert.match(menu.playedWithText(undefined, '10.8.1-5436', trial, 'essai', { kind: 'trial', version: undefined, bySetting: false }), /10\.9/);
  assert.match(menu.playedWithText(undefined, '10.8.1-5436', trial, undefined, { kind: 'own', version: undefined, bySetting: false }), /10\.8\.1/);
  assert.match(menu.playedWithText(undefined, '10.8.1-5436', { ...trial, global: true }, undefined, { kind: 'own', version: undefined, bySetting: false }), /10\.8\.1/, 'UnSpike sans choix en mode d’essai : 10.8.1');
});
