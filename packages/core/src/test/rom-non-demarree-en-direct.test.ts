// Une ROM que PinMAME ne démarre pas laisse VPX ouvert sur une table muette : le joueur le sait dès que vpinball.log
// le dit, pas à la sortie ni au prochain Diagnostic (Twilight Zone d'un joueur, 05/12/2026 : tz_94ch absente, VPX resté
// sur « failed », Diagnostic « Aucun problème détecté »). Invariants : constat dit pendant la partie, avec les fichiers
// manquants ; rien pour une partie saine (même avec des « NOT FOUND » d'une ROM qui a démarré), un repli sur une autre
// ROM, une partie précédente ou une extraction ; texte français et anglais ; le retour de partie garde son écran.
// Chargé depuis app/dist (compilé) ; journal copié d'un rapport réel, chemins et noms inventés.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { setLanguage } from '../i18n';
import { NOTICE_RULES, noticeText } from '../notices';
import { romStartFailure, romStartText } from '../romstart';

const APP = path.resolve(__dirname, '../../../../app');

interface RomLive {
  watchRomStart(opts: { file: string; from: number; onFailure: (failure: { rom: string; missing: string[] }, afterMs: number) => void; pollMs?: number; watchMs?: number }): { stop: () => void };
}
const romLive = (): RomLive => require(path.join(APP, 'dist', 'rom-live.js')) as RomLive;

const at = (time: string, rest: string) => `2026-12-05 ${time} ${rest}`;
const TABLE = 'C:\\Tables\\Twilight Zone (Bally 1993)\\Twilight Zone_VPX_2.1.vpx';
const LOAD = at('11:09:10.719', `INFO  [Main] [PinTable::LoadGameFromFilename@1419] LoadGameFromFilename ${TABLE}`);
const SCRIPT = at('11:09:13.769', 'INFO  [Main] [Player::Player@727] Starting script');
// Le journal du rapport : la ROM demandée par le script, ses quatre fichiers, puis l'échec.
const TZ_FAILED = [
  at('11:09:13.820', "INFO  [Main] [PinMAME:PinMAME::Controller::SetGameName::<lambda_1>::operator ()@130] Game found: name=tz_94ch, description=Twilight Zone (9.4CH Coin Play), manufacturer=Bally, year=1998"),
  at('11:09:13.821', 'INFO  [6952] [PinMAME:PinMAME::OnLogMessage@232] osd_display_loading_rom_message(): loading tz_94ch.rom ...'),
  at('11:09:13.822', 'ERROR [6952] [PinMAME:PinMAME::OnLogMessage@236] display_rom_load_results():'),
  'tz_94ch.rom  NOT FOUND',
  'tzu18_l2.rom NOT FOUND',
  'tzu15_l2.rom NOT FOUND',
  'tzu14_l2.rom NOT FOUND',
  'SOUND WAS DISABLED DUE TO PROBLEMS WITH SOUND ROMS',
  'ERROR: required files are missing, the game cannot be run.',
  at('11:09:13.896', "ERROR [Main] [PinMAME:PinMAME::Controller::Run@248] Failed to start emulation of rom 'tz_94ch'"),
  at('11:09:14.255', 'INFO  [Main] [Player::Player@832] Startup done'),
];
// Un autre jeu du même rapport : des fichiers « NOT FOUND », mais la ROM a démarré.
const AFM_STARTED = [
  at('10:46:33.399', 'INFO  [Main] [PinMAME:PinMAME::Controller::SetGameName::<lambda_1>::operator ()@130] Game found: name=afm_113b, description=Attack From Mars'),
  at('10:46:33.411', 'ERROR [11936] [PinMAME:PinMAME::OnLogMessage@236] display_rom_load_results():'),
  'afm_s2.l1    NOT FOUND',
  'afm_s3.l1    NOT FOUND',
  at('10:46:33.517', 'INFO  [Main] [Player::Player@832] Startup done'),
];

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Un journal de VPX d'essai : `before` est la partie précédente, la suite s'écrit pendant la partie. */
function withLog(before: string[], run: (log: { file: string; from: number; write: (lines: string[]) => void }) => Promise<void>): Promise<void> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rom-live-'));
  const file = path.join(dir, 'vpinball.log');
  fs.writeFileSync(file, before.length ? `${before.join('\r\n')}\r\n` : '');
  const from = fs.statSync(file).size;
  const write = (lines: string[]) => fs.appendFileSync(file, `${lines.join('\r\n')}\r\n`);
  return run({ file, from, write }).finally(() => fs.rmSync(dir, { recursive: true, force: true }));
}

const POLL = 15;

test('ROM non démarrée en direct : dite pendant la partie, avec les fichiers que PinMAME n’a pas trouvés', async () => {
  await withLog([AFM_STARTED[0]!], async ({ file, from, write }) => {
    const told: Array<{ rom: string; missing: string[] }> = [];
    const watch = romLive().watchRomStart({ file, from, pollMs: POLL, onFailure: (failure) => told.push(failure) });
    write([LOAD, SCRIPT, ...TZ_FAILED]);
    await wait(POLL * 8);
    watch.stop();
    assert.equal(told.length, 1, 'une seule fois');
    assert.deepEqual(told[0], { rom: 'tz_94ch', missing: ['tz_94ch.rom', 'tzu18_l2.rom', 'tzu15_l2.rom', 'tzu14_l2.rom'] });
  });
});

test('ROM non démarrée en direct : rien pour une partie saine, un repli sur une autre ROM, une partie précédente', async () => {
  // Fichiers « NOT FOUND » d'une ROM qui a démarré : pas de constat.
  await withLog([], async ({ file, from, write }) => {
    const told: unknown[] = [];
    const watch = romLive().watchRomStart({ file, from, pollMs: POLL, onFailure: (failure) => told.push(failure) });
    write([LOAD, SCRIPT, ...AFM_STARTED, at('10:46:34.000', 'INFO  [Main] [PinMAME:PinMAME::Controller::Run@248] New PinMAME game started')]);
    await wait(POLL * 8);
    watch.stop();
    assert.deepEqual(told, []);
  });
  // Le script se rabat aussitôt sur une autre ROM : l'échec est suivi d'un « New PinMAME game started ».
  await withLog([], async ({ file, from, write }) => {
    const told: unknown[] = [];
    const watch = romLive().watchRomStart({ file, from, pollMs: POLL, onFailure: (failure) => told.push(failure) });
    write([LOAD, SCRIPT, ...TZ_FAILED]);
    write([at('11:09:13.950', 'INFO  [Main] [PinMAME:PinMAME::Controller::Run@248] New PinMAME game started')]);
    await wait(POLL * 8);
    watch.stop();
    assert.deepEqual(told, []);
  });
  // L'échec date de la partie d'avant : le journal de cette partie commence après lui.
  await withLog([LOAD, SCRIPT, ...TZ_FAILED], async ({ file, from, write }) => {
    const told: unknown[] = [];
    const watch = romLive().watchRomStart({ file, from, pollMs: POLL, onFailure: (failure) => told.push(failure) });
    write([LOAD, SCRIPT, at('11:20:00.000', 'INFO  [Main] [Player::Player@832] Startup done')]);
    await wait(POLL * 8);
    watch.stop();
    assert.deepEqual(told, []);
  });
});

test('ROM non démarrée en direct : une partie qui se finit vite, ou l’arrêt demandé, ne laisse rien tourner', async () => {
  await withLog([], async ({ file, from, write }) => {
    const told: unknown[] = [];
    const watch = romLive().watchRomStart({ file, from, pollMs: POLL, onFailure: (failure) => told.push(failure) });
    watch.stop();
    write([LOAD, SCRIPT, ...TZ_FAILED]);
    await wait(POLL * 6);
    assert.deepEqual(told, [], 'arrêté avant d’avoir lu');
  });
  // Passé la fenêtre d'observation (PinMAME démarre au lancement du script), plus de relecture.
  await withLog([], async ({ file, from, write }) => {
    const told: unknown[] = [];
    romLive().watchRomStart({ file, from, pollMs: POLL, watchMs: POLL * 2, onFailure: (failure) => told.push(failure) });
    await wait(POLL * 6);
    write([LOAD, SCRIPT, ...TZ_FAILED]);
    await wait(POLL * 6);
    assert.deepEqual(told, []);
  });
});

test('ROM non démarrée en direct : un journal recommencé entre-temps est lu depuis son début', async () => {
  await withLog(Array.from({ length: 100 },(_, i) => at('09:00:00.000', `INFO  [Main] ancienne ligne ${i}`)), async ({ file, from }) => {
    const told: Array<{ rom: string }> = [];
    const watch = romLive().watchRomStart({ file, from, pollMs: POLL, onFailure: (failure) => told.push(failure) });
    fs.writeFileSync(file, `${[LOAD, SCRIPT, ...TZ_FAILED].join('\r\n')}\r\n`);
    await wait(POLL * 8);
    watch.stop();
    assert.equal(told[0]?.rom, 'tz_94ch');
  });
});

test('ROM non démarrée : le même constat sert à la notification et à l’écran de la table', () => {
  const failure = romStartFailure([LOAD, SCRIPT, ...TZ_FAILED])!;
  assert.deepEqual(failure.missing, ['tz_94ch.rom', 'tzu18_l2.rom', 'tzu15_l2.rom', 'tzu14_l2.rom']);
  const rule = NOTICE_RULES['rom-not-started'];
  assert.equal(rule.away, true, 'par-dessus VPX');
  assert.equal(rule.journal, false);
  assert.equal(rule.tone, 'error');
  const event = { kind: 'rom-not-started' as const, key: 'rom|twilight-zone|tz_94ch', at: 0, subject: failure.rom, extra: failure.missing.join(', ') };
  try {
    setLanguage('fr');
    const fr = noticeText('rom-not-started', [event]);
    assert.equal(fr.title, 'La ROM « tz_94ch » n’a pas démarré');
    assert.match(fr.detail!, /Manque dans son zip : tz_94ch\.rom/);
    assert.equal(fr.title, romStartText(failure).title, 'le titre de l’écran de la table');
    const none = noticeText('rom-not-started', [{ ...event, extra: '' }]);
    assert.match(none.detail!, /Ferme la table/, 'aucun fichier nommé : rien d’inventé, la suite dit quoi faire');
    setLanguage('en');
    const en = noticeText('rom-not-started', [event]);
    assert.equal(en.title, 'ROM “tz_94ch” didn’t start');
    assert.match(en.detail!, /Missing from its zip: tz_94ch\.rom/);
    assert.match(noticeText('rom-not-started', [{ ...event, extra: '' }]).detail!, /Close the table/);
  } finally {
    setLanguage('fr');
  }
});

test('ROM non démarrée : le retour de partie et le suivi en direct sont branchés sur le journal de la partie', () => {
  const src = fs.readFileSync(path.join(APP, 'src', 'frontend.ts'), 'utf8');
  // En direct : le journal depuis le lancement, la notification, l'arrêt avec la partie.
  assert.match(src, /watchRomStart\(\{ file: vpxLog, from: cadenceLogFrom,/);
  assert.match(src, /kind: 'rom-not-started' as const/);
  assert.match(src, /if \(!routesVpxAudio\) giveBackVpxAudio\(\);\s+romLive\?\.stop\(\);/);
  // À la sortie, vite ou non (partie réussie ou échec) : l'écran de la table donne le fichier et le correctif.
  assert.match(src, /romNotStarted = \{ \.\.\.romStartText\(romFailure\), table: table\.file \}/);
  assert.match(src, /const unseen = romNotStarted \?\?/);
  assert.match(src, /if \(romNotStarted\) message = \{ \.\.\.message, lines: \[romNotStarted\.title, \.\.\.romNotStarted\.lines, \.\.\.message\.lines\] \}/);
});
