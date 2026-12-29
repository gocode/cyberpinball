// Deux pièges du rapport du 20/12/2026 (AC/DC, VPX 10.9.0-7328), données inventées.
// Invariants :
// - ROM incomplète : un plantage qui suit « <fichier> NOT FOUND » + « the game might not run correctly » est
//   attribué au zip (écran, journal, constat), jamais au PuP-Pack qui démarrait au même moment ;
// - 3D stéréo : Stereo3D <> 0 dans l'ini de la table ou de la borne est mis à 0 pour la partie, par la copie
//   passée à VPX ; rien à faire quand elle est déjà éteinte, et le constat du médecin le dit.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { diagnoseVpxFailure, effectiveStereoMode, flatStereoGameSettings, IniDocument, applyVpxSettings } from '../index';
import { REPO_ROOT } from './i18n-scan';

const at = (time: string, text: string) => `2026-12-20 17:${time} INFO  [Main] ${text}`;
const TAIL = [
  at('42:43.857', '[PinMAME::SetGameName@149] Game found: name=demo_100, description=Démo (V1), manufacturer=Acme, year=2018'),
  at('42:43.910', '[PinMAME::OnLogMessage@256] osd_display_loading_rom_message(): loading demo_100.bin...'),
  at('42:43.929', '[PinMAME::OnLogMessage@260] display_rom_load_results():'),
  'demo_100.bin NOT FOUND (NO GOOD DUMP KNOWN)',
  'WARNING: the game might not run correctly.',
  at('42:43.986', '[PUP:PUP::PUPManager::Start@180] PUP Manager start'),
  at('42:44.619', '[DOF] Failed: AH100'),
];
const ACCESS_VIOLATION = 0xc0000005;

test('plantage après une ROM incomplète : le zip est accusé, pas le PuP-Pack', () => {
  const d = diagnoseVpxFailure(TAIL, ACCESS_VIOLATION, 'Démo.vbs', undefined, { logWritten: true, pupActive: true })!;
  assert.match(d.title, /ROM incomplète : demo_100\.bin manque dans demo_100\.zip/);
  assert.ok(d.lines.some((l) => /zip complet de cette révision/.test(l)));
  assert.match(d.journal, /ROM incomplète, demo_100\.bin manque dans demo_100\.zip/);
  assert.doesNotMatch(d.journal, /PuP-Pack/);
  assert.equal(d.withoutPup, undefined, 'rien à ranger : le PuP-Pack n\'y est pour rien');
});

test('plantage sans ROM incomplète : le diagnostic habituel reste', () => {
  const sansWarning = TAIL.filter((l) => !/WARNING/.test(l));
  const d = diagnoseVpxFailure(sansWarning, ACCESS_VIOLATION, 'Démo.vbs', undefined, { logWritten: true })!;
  assert.doesNotMatch(d.title, /ROM incomplète/);
  const ferme = diagnoseVpxFailure([...TAIL, at('43:10.000', '[Player::~Player@1] Closing player...')], ACCESS_VIOLATION, 'Démo.vbs', undefined, { logWritten: true })!;
  assert.doesNotMatch(ferme.title, /ROM incomplète/);
});

test('3D stéréo : le mode lu est celui de la table, sinon celui de la borne', () => {
  assert.equal(effectiveStereoMode('', '[Player]\r\nStereo3D = 1\r\nStereo3DEnabled =\r\n'), 1);
  assert.equal(effectiveStereoMode('', '[Player]\r\nStereo3D = 0\r\n'), 0);
  assert.equal(effectiveStereoMode('', ''), 0);
  assert.equal(effectiveStereoMode('[Player]\r\nStereo3D = 0\r\n', '[Player]\r\nStereo3D = 1\r\n'), 0, 'la table prime');
  assert.equal(effectiveStereoMode('[Player]\r\nStereo3D = 11\r\n', ''), 11);
  assert.equal(effectiveStereoMode('', '[Player]\r\nStereo3D = abc\r\n'), 0);
});

test('3D stéréo : réglages de la partie à plat, rien quand elle est éteinte, ini du joueur intact', () => {
  assert.deepEqual(flatStereoGameSettings('', '[Player]\r\nStereo3D = 0\r\n'), []);
  const settings = flatStereoGameSettings('', '[Player]\r\nStereo3D = 1\r\nStereo3DEnabled =\r\n');
  assert.deepEqual(settings.map((s) => `${s.section}.${s.key}=${s.value}`), ['Player.Stereo3D=0', 'Player.Stereo3DEnabled=0']);
  // La copie du .ini de la table reçoit les deux clés ; l'ini de la borne n'est pas lu en écriture.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stereo-'));
  try {
    const global = path.join(dir, 'VPinballX.ini');
    const original = '[Player]\r\nStereo3D = 1\r\nStereo3DEnabled =\r\n';
    fs.writeFileSync(global, original);
    const doc = IniDocument.parse('');
    applyVpxSettings(doc, settings);
    assert.equal(doc.get('Player', 'Stereo3D'), '0');
    assert.equal(doc.get('Player', 'Stereo3DEnabled'), '0');
    assert.equal(fs.readFileSync(global, 'utf8'), original);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// La partie à plat reste une partie normale : marquée flat (préréglage de qualité noté comme d'habitude), et ce que
// VPX a changé d'autre pendant la partie (FXAA…) revient dans le .ini de la table, sans la stéréo mise à 0.
test('3D stéréo : partie à plat marquée flat, réglages changés en jeu reportés, stéréo du joueur gardée', () => {
  const { prepareFlatStereoGame, restoreAnaglyphGame } = require(path.join(REPO_ROOT, 'app', 'dist', 'anaglyph.js')) as {
    // Types écrits ici : importer ceux d'app/src ferait compiler l'application avec le cœur (TS5055).
    prepareFlatStereoGame: (dataDir: string, table: string, baseIni: string) => { file: string; flat?: true } | undefined;
    restoreAnaglyphGame: (game: { file: string }) => number;
  };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stereo-plat-'));
  try {
    const table = path.join(dir, 'Démo.vpx');
    const tableIni = path.join(dir, 'Démo.ini');
    fs.writeFileSync(table, '');
    fs.writeFileSync(tableIni, '[Player]\r\nStereo3D = 1\r\n');
    const game = prepareFlatStereoGame(path.join(dir, 'data'), table, path.join(dir, 'VPinballX.ini'))!;
    assert.equal(game.flat, true);
    assert.equal(IniDocument.parse(fs.readFileSync(game.file, 'utf8')).get('Player', 'Stereo3D'), '0');
    const copy = IniDocument.parse(fs.readFileSync(game.file, 'utf8'));
    copy.set('Player', 'FXAA', '3');
    fs.writeFileSync(game.file, copy.toString());
    assert.equal(restoreAnaglyphGame(game), 1);
    const after = IniDocument.parse(fs.readFileSync(tableIni, 'utf8'));
    assert.equal(after.get('Player', 'FXAA'), '3');
    assert.equal(after.get('Player', 'Stereo3D'), '1', 'le fichier du joueur garde sa valeur');
    assert.equal(after.get('Player', 'Stereo3DEnabled'), undefined);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
