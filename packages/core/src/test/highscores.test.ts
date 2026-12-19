// Records des tables (highscores.ts) : VPReg.stg tel que VPX 10.8.1 l'écrit dans le dossier
// user\ de la table, un stockage par table, une valeur UTF-16LE par flux.
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { dmdScore, newRecords, readTableRecords, recordsOf, useVpRegIni, vpRegFile, vpRegStamp, vpxReadsVpRegIni } from '../highscores';
import { cfb } from './fixtures';
import { interfaceSources, REPO_ROOT } from './i18n-scan';

function tableWith(reg: Buffer | undefined, file = 'GOTG_2.1.1.vpx', title = 'Guardians of the Galaxy') {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-records-'));
  if (reg) {
    fs.mkdirSync(path.join(folder, 'user'));
    fs.writeFileSync(vpRegFile({ folder }), reg);
  }
  return { folder, file: path.join(folder, file), title };
}

// Relevé de la borne (Guardians of the Galaxy, VPW) : 5 places, une catégorie à part, les crédits.
const GOTG = {
  Credits: '14',
  HighScore1: '75000000',
  HighScore2: '55000000',
  HighScore3: '40000000',
  HighScore1Name: 'MPT',
  HighScore2Name: 'DAP',
  HighScore3Name: 'hmr',
  HighScoreCB: '25000000',
  HighScoreCBName: 'GCC',
  TotalGamesPlayed: '7',
};

test('records : le tableau HighScoreN / HighScoreNName et les crédits, dans l’ordre des places', () => {
  const table = tableWith(cfb(GOTG, {}, { info: 'gotg_2020' }));
  const records = readTableRecords(table);
  assert.equal(records?.storage, 'gotg_2020');
  assert.equal(records?.credits, 14);
  assert.deepEqual(records?.scores, [
    { rank: 1, score: 75000000, initials: 'MPT' },
    { rank: 2, score: 55000000, initials: 'DAP' },
    { rank: 3, score: 40000000, initials: 'HMR' },
  ]);
});

test('records : rien d’inventé (pas de fichier, valeurs illisibles, place manquante)', () => {
  assert.equal(readTableRecords(tableWith(undefined)), undefined);
  assert.equal(readTableRecords(tableWith(Buffer.from('pas un fichier composé'))), undefined);
  // Une place manquante arrête le tableau : HighScore3 sans HighScore2 n'est pas lu.
  assert.deepEqual(recordsOf(new Map([['HighScore1', '1000'], ['HighScore3', '500'], ['HighScore1Name', '']])).scores, [{ rank: 1, score: 1000 }]);
  assert.deepEqual(recordsOf(new Map([['HighScore1', 'ABC'], ['Credits', '-1']])), { scores: [] });
  // Une table qui n'enregistre que des réglages n'a pas de records.
  assert.equal(readTableRecords(tableWith(cfb({ Lut: '12' }, {}, { info: 'The_Goonies' }))), undefined);
});

test('records : plusieurs tables dans le même VPReg.stg, celle dont le nom est dans le fichier', () => {
  const twoTables = cfb({ HighScore1: '100', HighScore1Name: 'AAA' }, { HighScore1: Buffer.from('200', 'utf16le'), HighScore1Name: Buffer.from('BBB', 'utf16le') }, { info: 'gotg', game: 'goonies' });
  const gotg = readTableRecords(tableWith(twoTables));
  assert.equal(gotg?.storage, 'gotg');
  assert.equal(gotg?.scores[0]?.score, 100);
  // Aucun nom reconnu : on ne devine pas.
  assert.equal(readTableRecords(tableWith(twoTables, 'Medieval Madness.vpx', 'Medieval Madness')), undefined);
});

// VPX 10.9 (ScriptGlobalTable.cpp) : SaveValue écrit user\VPReg.ini, [table] puis clé=valeur, noms sans
// égard à la casse ; VPReg.stg n'est plus lu qu'en repli, clé par clé, jamais réécrit.
test('records VPX 10.9 : VPReg.ini d’abord, VPReg.stg en repli, seulement pour le VPX qui le lit', () => {
  const table = tableWith(cfb(GOTG, {}, { info: 'gotg_2020' }));
  const ini = path.join(table.folder, 'user', 'VPReg.ini');
  fs.writeFileSync(ini, `${String.fromCharCode(0xfeff)}[GOTG_2020]\r\nhighscore1=99000000\r\nHighScore1Name=JAX\r\n`);
  try {
    // VPX 10.8.1 ignore VPReg.ini : la partie du 10.9 n'y change rien.
    useVpRegIni(false);
    assert.equal(readTableRecords(table)?.scores[0]?.score, 75000000);
    const stamp108 = vpRegStamp(table);
    useVpRegIni(true);
    const records = readTableRecords(table);
    assert.equal(records?.storage, 'gotg_2020');
    assert.equal(records?.file, ini);
    assert.deepEqual(records?.scores.slice(0, 2), [
      { rank: 1, score: 99000000, initials: 'JAX' },
      { rank: 2, score: 55000000, initials: 'DAP' },
    ]);
    // L'empreinte suit aussi VPReg.ini : une partie en 10.9 fait relire les records.
    const stamp109 = vpRegStamp(table);
    assert.notEqual(stamp109, stamp108);
    fs.appendFileSync(ini, 'HighScore2=60000000\r\n');
    assert.notEqual(vpRegStamp(table), stamp109);
    // Une table neuve en 10.9 n'a que VPReg.ini.
    const fresh = tableWith(undefined);
    fs.mkdirSync(path.join(fresh.folder, 'user'));
    fs.writeFileSync(path.join(fresh.folder, 'user', 'VPReg.ini'), '[fw]\nHighScore1=1200\nCredits=3\n');
    assert.deepEqual(readTableRecords(fresh), { file: path.join(fresh.folder, 'user', 'VPReg.ini'), storage: 'fw', scores: [{ rank: 1, score: 1200 }], credits: 3 });
    assert.notEqual(vpRegStamp(fresh), 'absent');
    // La règle reçoit la table : l'autre VPX choisi pour elle décide.
    useVpRegIni((entry) => entry.folder === fresh.folder);
    assert.equal(readTableRecords(table)?.scores[0]?.score, 75000000);
    assert.equal(readTableRecords(fresh)?.scores[0]?.score, 1200);
  } finally {
    useVpRegIni(false);
  }
  assert.equal(vpxReadsVpRegIni('10.8.1-5436'), false);
  assert.equal(vpxReadsVpRegIni('10.9.0-7267'), true);
  assert.equal(vpxReadsVpRegIni('10.10.0'), true);
  assert.equal(vpxReadsVpRegIni(undefined), false);
});

test('records VPX 10.9 : toute lecture des records passe par la règle du VPX, jamais par VPReg.stg seul', () => {
  // Le défaut du 18/12/2026 : des lectures qui ne regardaient que VPReg.stg. Les records d'une table et
  // leur empreinte se lisent par readTableRecords et vpRegStamp ; vpRegFile reste pour les copies du fichier.
  // reprise-sauvegardes.ts fusionne le fichier lui-même, il ne lit pas de records.
  const allowed = new Set(['highscores.ts', 'reprise-sauvegardes.ts']);
  for (const dir of ['app/src', 'packages/core/src']) {
    for (const name of fs.readdirSync(path.join(REPO_ROOT, dir))) {
      if (!name.endsWith('.ts') || allowed.has(name)) continue;
      const text = fs.readFileSync(path.join(REPO_ROOT, dir, name), 'utf8');
      assert.ok(!/vpRegFile\(/.test(text), `${dir}/${name} lit VPReg.stg sans la règle du VPX (vpRegStamp, readTableRecords, readTableValues)`);
    }
  }
  const frontend = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'frontend.ts'), 'utf8');
  assert.match(frontend, /useVpRegIni\(\(entry\) => vpxReadsVpRegIni\(/);
});

test('nouveaux records : les scores entrés au tableau entre avant et après la partie', () => {
  const before = { file: 'x', storage: 'gotg', scores: [{ rank: 1, score: 300 }, { rank: 2, score: 200, initials: 'AAA' }, { rank: 3, score: 200, initials: 'AAA' }] };
  assert.deepEqual(newRecords(before, before), []);
  const after = { ...before, scores: [{ rank: 1, score: 300 }, { rank: 2, score: 250, initials: 'JUL' }, { rank: 3, score: 200, initials: 'AAA' }] };
  assert.deepEqual(newRecords(before, after), [{ rank: 2, score: 250, initials: 'JUL' }]);
  // Le même score que l'ancien, une fois de plus : c'est une nouvelle entrée.
  const twice = { ...before, scores: [{ rank: 1, score: 300 }, { rank: 2, score: 300 }, { rank: 3, score: 200, initials: 'AAA' }] };
  assert.deepEqual(newRecords(before, twice), [{ rank: 2, score: 300 }]);
  assert.deepEqual(newRecords(undefined, after), []);
});

test('score à la manière des DMD : chiffres groupés par trois', () => {
  assert.equal(dmdScore(75000000), '75,000,000');
  assert.equal(dmdScore(999), '999');
  assert.equal(dmdScore(1000), '1,000');
});

test('dmdScore reste au DMD : un score écrit dans l’interface passe par formatNumber (« 3,215,480,250 » dans Mes amis, 15/11/2026)', () => {
  // Les seuls fichiers qui dessinent un DMD ; tout autre usage écrirait un score à l'anglaise dans un texte.
  const allowed = new Set(['packages/core/src/highscores.ts', 'packages/core/src/livedmd.ts']);
  const found = interfaceSources()
    .filter((file) => !allowed.has(file))
    .flatMap((file) =>
      fs
        .readFileSync(path.join(REPO_ROOT, file), 'utf8')
        .split('\n')
        .map((line, i) => ({ file, line: i + 1, text: line }))
        .filter((l) => /\bdmdScore\s*\(/.test(l.text) && !/^\s*(\/\/|\*)/.test(l.text)),
    )
    .map((l) => `${l.file}:${l.line}`);
  assert.deepEqual(found, [], 'dmdScore hors du DMD : utiliser formatNumber (i18n.ts)');
});
