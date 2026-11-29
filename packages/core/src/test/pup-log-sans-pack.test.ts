// Faux constat « Journal de VPX : pack sans screens.pup » (rapports du 28/11/2026, Defender et
// d'autres tables à ROM sans PuP-Pack) : le plugin PUP de VPX 10.8.1 fixe toujours son chemin à
// pupvideos\<rom>, puis écrit « No screens.pup file found » même quand ce dossier n'existe pas.
// Invariant : le constat ne vise qu'un pack réellement présent ; une table sans pack n'en reçoit pas.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { diagnose, scriptFacts } from '../doctor';
import { scanTables } from '../tables';
import { vpxWithScript } from './fixtures';

const TABLE = 'Defender (Williams 1982)';
const ROM = 'dfndr_l4';
const SCRIPT = `Const cGameName="${ROM}"\r\nLoadVPM "01560000", "S7.VBS", 3.26\r\nController.GameName = cGameName\r\n`;

function vpxLog(folder: string): string {
  return [
    `2026-11-28 21:00:00.000 INFO  [Main] [PinTable::LoadGameFromFilename@1419] LoadGameFromFilename ${path.join(folder, `${TABLE}.vpx`)}`,
    '2026-11-28 21:00:02.500 INFO  [Main] [MsgPI::MsgPlugin::Load@520] Plugin PUP loaded (library: plugin-pup64.dll) [id=13]',
    '2026-11-28 21:00:02.600 INFO  [Main] [Player::Player@727] Starting script',
    `2026-11-28 21:00:03.000 INFO  [Main] [PUP::PUPManager::SetGameDir@155] PUP path: ${path.join(folder, 'pupvideos', ROM)}`,
    '2026-11-28 21:00:03.100 INFO  [Main] [PUP::PUPManager::LoadConfig@213] No screens.pup file found',
  ].join('\r\n');
}

/** Le joueur apprend-il que les écrans du pack sont restés éteints (journal, ou constat du pack lui-même) ? */
function screensFinding(packFolder: 'none' | 'empty' | 'media'): boolean {
  const tablesDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-puplog-'));
  try {
    const folder = path.join(tablesDir, TABLE);
    fs.mkdirSync(folder, { recursive: true });
    fs.writeFileSync(path.join(folder, `${TABLE}.vpx`), vpxWithScript(SCRIPT));
    const pack = path.join(folder, 'pupvideos', ROM);
    if (packFolder !== 'none') fs.mkdirSync(path.join(pack, 'Backglass'), { recursive: true });
    if (packFolder === 'media') fs.writeFileSync(path.join(pack, 'Backglass', 'attract.mp4'), 'mp4');
    const findings = diagnose(scanTables(tablesDir)[0]!, { tablesDir, script: scriptFacts(SCRIPT), vpxLog: vpxLog(folder) });
    return findings.some((f) => (f.code === 'pupLog' && f.severity === 'warning') || f.code === 'pupNoScreens');
  } finally {
    fs.rmSync(tablesDir, { recursive: true, force: true });
  }
}

test('table à ROM sans PuP-Pack : le « No screens.pup » du plugin ne donne aucun constat', () => {
  assert.equal(screensFinding('none'), false);
});

// Rapport yP7LAcLkbd (28/11/2026) : 23 tables avaient un pupvideos\<rom> vide, pris pour un pack aux écrans éteints.
test('dossier du pack vide : pas un pack, aucun constat d’écrans éteints', () => {
  assert.equal(screensFinding('empty'), false);
});

test('pack présent sans screens.pup : le constat reste', () => {
  assert.equal(screensFinding('media'), true);
});
