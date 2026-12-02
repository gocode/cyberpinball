// Une ROM que PinMAME ne démarre pas laisse VPX ouvert et muet : le diagnostic et le retour de partie le disent.
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { romStartFailure, romStartFinding, romStartJournal } from '../romstart';
import { buildZip } from '../romzip';

const TABLE = 'C:/Tables/Démo Électrique/Démo.vpx';
const ENTRY = { file: TABLE, folder: 'C:/Tables/Démo Électrique' };
const at = (text: string) => `2026-01-01 10:00:00.000 INFO  [1] ${text}`;
const LOAD = at(`[VPApp::LoadTable@1] LoadGameFromFilename ${TABLE}`);
const START = at('[Player::Player@1] Starting script');
const MISSING = ['demo_a.u26    NOT FOUND (tried in demo_100 demo)', 'demo_b.u27    NOT FOUND (tried in demo_100 demo)', 'ERROR: required files are missing, the game cannot be run.'];
const FAILURE = at("ERROR [Controller::Run@248] Failed to start emulation of rom 'demo_100'");
const BROKEN = [LOAD, START, ...MISSING, FAILURE, ...MISSING, FAILURE].join('\r\n');

test('ROM non démarrée : la ROM et les fichiers que PinMAME n’a pas trouvés', () => {
  assert.deepEqual(romStartFailure(BROKEN.split(/\r?\n/)), { rom: 'demo_100', missing: ['demo_a.u26', 'demo_b.u27'] });
  assert.deepEqual(romStartFailure([FAILURE]), { rom: 'demo_100', missing: [] });
  assert.equal(romStartFailure([LOAD, START]), undefined);
});

test('ROM non démarrée : des fichiers absents d’une partie qui a démarré, ou un second démarrage refusé, ne disent rien', () => {
  assert.equal(romStartFailure([...MISSING, at('New PinMAME game started')]), undefined);
  assert.equal(romStartFailure([FAILURE, at('New PinMAME game started')]), undefined, 'rabattu sur une autre ROM');
  assert.equal(romStartFailure([FAILURE, at('Game already running')]), undefined);
  assert.equal(romStartFailure(['demo_c.u1    NO GOOD DUMP NOT FOUND', FAILURE])!.missing.length, 0);
});

test('ROM non démarrée : constat de la table, avec le fichier et quoi faire', () => {
  const finding = romStartFinding(ENTRY, BROKEN)!;
  assert.equal(finding.code, 'romStartFailed');
  assert.equal(finding.severity, 'warning');
  assert.equal(finding.rom, 'demo_100');
  assert.match(finding.title, /demo_100/);
  assert.match(finding.detail, /demo_a\.u26/);
  assert.match(finding.detail, /demo_100\.zip/);
  assert.equal(romStartFinding({ ...ENTRY, file: 'C:/Tables/Autre/Démo.vpx' }, BROKEN), undefined);
  // Le chemin de la table, écrit dans le journal avec ses accents doublement encodés.
  assert.ok(romStartFinding(ENTRY, BROKEN.replace(/é/g, 'Ã©').replace(/É/g, 'Ã‰')));
});

test('ROM non démarrée : une partie saine efface le constat, une extraction ne l’efface pas', () => {
  assert.equal(romStartFinding(ENTRY, [BROKEN, LOAD, START].join('\n')), undefined);
  assert.ok(romStartFinding(ENTRY, [BROKEN, LOAD, at('PinTable Data loaded')].join('\n')));
});

test('ROM non démarrée : un zip complété depuis la partie n’est plus signalé', () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'romstart-'));
  try {
    const roms = path.join(folder, 'pinmame', 'roms');
    fs.mkdirSync(roms, { recursive: true });
    const chip = path.join(folder, 'chip.bin');
    fs.writeFileSync(chip, 'puce inventée');
    const zip = (...names: string[]) => fs.writeFileSync(path.join(roms, 'demo_100.zip'), buildZip(names.map((name) => ({ from: chip, name }))));
    const entry = { file: TABLE, folder };
    zip('demo_a.u26');
    assert.ok(romStartFinding(entry, BROKEN), 'il manque encore un fichier');
    zip('demo_a.u26', 'DEMO_B.U27');
    assert.equal(romStartFinding(entry, BROKEN), undefined);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
});

test('ROM non démarrée : une ligne au journal de la borne', () => {
  assert.match(romStartJournal('demo', BROKEN.split(/\r?\n/))!, /demo_100.*demo_a\.u26, demo_b\.u27/);
  assert.equal(romStartJournal('demo', [LOAD, START]), undefined);
});
