// Reprise des sauvegardes restées dans l'installation d'origine (reprise-sauvegardes.ts). Avant 0.2.5, une table
// reprise de PinUP Popper pouvait se jouer avec le VPX 10.8.0 de Popper, qui écrivait records et options chez lui ;
// elle se joue maintenant avec le VPX de Cyber Pinball. Invariants : la plus récente des deux sauvegardes l'emporte
// (nvram par date du fichier, VPReg.stg stockage par stockage, jamais ceux des autres tables) ; l'ancienne est gardée
// à côté ; une table qui a gardé un autre VPX n'est pas touchée ; la passe n'a lieu qu'une fois par borne, et une
// seconde passe ne change rien.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { writeCompoundFile } from '../cfbwrite';
import { readVpReg } from '../highscores';
import { recoverOtherSaves, SAVES_BACKUP_SUFFIX, SAVES_RECOVERY_FILE, type SavesTable } from '../reprise-sauvegardes';
import { tablePinmameDir } from '../romvolume';
import { readVpRegStorages } from '../vpreg';

const DAY = 86_400_000;
const NOW = Date.now();
const T1 = NOW - 5 * DAY; // l'ajout dans Cyber Pinball
const T2 = NOW - 3_600_000; // une partie jouée depuis avec le VPX de Popper

function write(file: string, data: string | Buffer, mtime?: number): string {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, data);
  if (mtime) fs.utimesSync(file, new Date(mtime), new Date(mtime));
  return file;
}

const value = (text: string) => Buffer.from(text, 'utf16le');
const script = (rom: string) =>
  [`Const cGameName = "${rom}"`, 'LoadVPM "01560000", "DE.VBS", 3.26', `Sub Table1_Init : Controller.GameName = cGameName : SaveValue cGameName, "Balls", 3 : SaveValue "${rom}_Options", "Colors", 2 : End Sub`, ''].join('\r\n');

function setup() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-reprise-sauvegardes-'));
  const popper = path.join(dir, 'PinUPSystem');
  const nvram = path.join(popper, 'VPinMAME', 'nvram');
  const commonVpReg = write(
    path.join(popper, 'VisualPinball', 'User', 'VPReg.stg'),
    writeCompoundFile({
      storages: [
        { name: 'gnr_300', modified: T2, streams: [{ name: 'Balls', data: value('5') }, { name: 'HighScore1', data: value('120000000') }] },
        { name: 'gnr_300_Options', modified: T2, streams: [{ name: 'Colors', data: value('4') }] },
        { name: 'tmnt_104', modified: T1 - DAY, streams: [{ name: 'Balls', data: value('5') }] },
        { name: 'TheGoonies', modified: T2, streams: [{ name: 'HighScore1', data: value('9000') }] },
      ],
    }),
  );
  const dataDir = path.join(dir, 'data');
  const tables: SavesTable[] = [];
  const table = (name: string, rom: string, info: SavesTable['info'] = {}) => {
    const folder = path.join(dir, 'CyberPinball', 'tables', name);
    const file = write(path.join(folder, `${name}.vpx`), 'vpx');
    write(path.join(folder, `${name}.vbs`), script(rom));
    write(path.join(folder, 'pinmame', 'roms', `${rom}.zip`), 'rom');
    tables.push({ id: `${name}/${name}.vpx`, file, folder, info });
    return folder;
  };
  // Déjà repassée sur notre VPX par la réparation (plus de choix dans son .info) : sa partie chez Popper est plus récente.
  const gnr = table('Guns N Roses', 'gnr_300');
  write(path.join(nvram, 'gnr_300.nv'), 'records chez Popper', T2);
  write(path.join(gnr, 'pinmame', 'nvram', 'gnr_300.nv'), 'records à l’ajout', T1);
  write(
    path.join(gnr, 'user', 'VPReg.stg'),
    writeCompoundFile({ storages: [{ name: 'gnr_300', streams: [{ name: 'Balls', data: value('3') }] }, { name: 'GNR_Musique', streams: [{ name: 'Volume', data: value('7') }] }] }),
    T1,
  );
  // Jouée depuis avec notre VPX : la nôtre est la plus récente.
  const tmnt = table('Teenage Mutant Ninja Turtles', 'tmnt_104');
  write(path.join(nvram, 'tmnt_104.nv'), 'vieux records chez Popper', T1 - DAY);
  write(path.join(tmnt, 'pinmame', 'nvram', 'tmnt_104.nv'), 'records de Cyber Pinball', T2);
  write(path.join(tmnt, 'user', 'VPReg.stg'), writeCompoundFile({ storages: [{ name: 'tmnt_104', streams: [{ name: 'Balls', data: value('3') }] }] }), T2);
  // Garde un VPX d'une autre série : elle n'est pas à nous de reprendre.
  const t2 = table('Terminator 2', 't2_l8', { CyberPinball: { vpx: 'vpx-10.7.4-0' } });
  write(path.join(nvram, 't2_l8.nv'), 'records 10.7', T2);
  write(path.join(t2, 'pinmame', 'nvram', 't2_l8.nv'), 'records à l’ajout', T1);
  // Mémoire liée à l'ajout (lien physique) : c'est le même fichier, rien à recopier.
  const afm = table('Attack from Mars', 'afm_113');
  write(path.join(nvram, 'afm_113.nv'), 'mémoire partagée', T2);
  fs.mkdirSync(path.join(afm, 'pinmame', 'nvram'), { recursive: true });
  fs.linkSync(path.join(nvram, 'afm_113.nv'), path.join(afm, 'pinmame', 'nvram', 'afm_113.nv'));

  const lines: string[] = [];
  const run = () =>
    recoverOtherSaves(tables, {
      dataDir,
      findOrigin: () => ({ from: 'PinUPSystem', nvramDirs: [nvram], vpRegFiles: [commonVpReg] }),
      pinmameDir: (folder) => tablePinmameDir(folder, undefined),
      log: (line) => lines.push(line),
    });
  return { dir, dataDir, gnr, tmnt, t2, afm, lines, run };
}

test('reprise des sauvegardes : la plus récente l’emporte, l’ancienne gardée, une fois par borne', () => {
  const s = setup();
  try {
    const record = s.run();
    assert.ok(record);
    assert.equal(record.files, 2, s.lines.join('\n'));
    assert.equal(record.tables, 3, 'Terminator 2 garde son VPX 10.7 : pas cherchée');

    // nvram : la partie chez Popper, plus récente, recopiée avec sa date ; l'ancienne gardée à côté.
    const gnrNv = path.join(s.gnr, 'pinmame', 'nvram', 'gnr_300.nv');
    assert.equal(fs.readFileSync(gnrNv, 'utf8'), 'records chez Popper');
    assert.ok(Math.abs(fs.statSync(gnrNv).mtimeMs - T2) < 5, 'la date de la partie qui l’a écrite');
    assert.equal(fs.readFileSync(gnrNv + SAVES_BACKUP_SUFFIX, 'utf8'), 'records à l’ajout');
    // Plus ancienne chez Popper : laissée.
    assert.equal(fs.readFileSync(path.join(s.tmnt, 'pinmame', 'nvram', 'tmnt_104.nv'), 'utf8'), 'records de Cyber Pinball');
    assert.ok(!fs.existsSync(path.join(s.tmnt, 'pinmame', 'nvram', 'tmnt_104.nv' + SAVES_BACKUP_SUFFIX)));
    // Autre VPX choisi : pas touchée.
    assert.equal(fs.readFileSync(path.join(s.t2, 'pinmame', 'nvram', 't2_l8.nv'), 'utf8'), 'records à l’ajout');
    // Lien physique : le même fichier, pas de copie.
    assert.ok(!fs.existsSync(path.join(s.afm, 'pinmame', 'nvram', 'afm_113.nv' + SAVES_BACKUP_SUFFIX)));

    // VPReg.stg : les stockages du script plus récents chez Popper pris, nos autres stockages gardés, rien des autres tables.
    const gnrReg = path.join(s.gnr, 'user', 'VPReg.stg');
    const reg = readVpReg(gnrReg)!;
    assert.deepEqual([...reg.keys()].sort(), ['GNR_Musique', 'gnr_300', 'gnr_300_Options']);
    assert.equal(reg.get('gnr_300')!.get('HighScore1'), '120000000');
    assert.equal(reg.get('gnr_300_Options')!.get('Colors'), '4');
    assert.equal(reg.get('GNR_Musique')!.get('Volume'), '7');
    assert.equal(readVpRegStorages(gnrReg, ['gnr_300'])![0]!.modified, T2, 'la date du stockage suit la copie');
    assert.ok(fs.existsSync(gnrReg + SAVES_BACKUP_SUFFIX));
    assert.equal(readVpReg(path.join(s.tmnt, 'user', 'VPReg.stg'))!.get('tmnt_104')!.get('Balls'), '3', 'plus ancien chez Popper : gardé');

    // Une ligne par fichier recopié, puis le total.
    assert.equal(s.lines.length, 3, s.lines.join('\n'));
    assert.match(s.lines[0]!, /Guns N Roses.*gnr_300\.nv recopiée de PinUPSystem/);
    assert.match(s.lines[1]!, /Guns N Roses.*VPReg\.stg, « gnr_300 », « gnr_300_Options » repris de PinUPSystem/);
    assert.match(s.lines[2]!, /2 fichiers recopiés .*3 tables reprises vues/);
    assert.ok(fs.existsSync(path.join(s.dataDir, SAVES_RECOVERY_FILE)));

    // Seconde passe : déjà faite sur cette borne, rien au journal, rien de changé.
    s.lines.length = 0;
    assert.equal(s.run(), undefined);
    assert.deepEqual(s.lines, []);

    // Même sans le fichier d'état, rien n'est plus récent ailleurs : aucune copie de plus.
    fs.rmSync(path.join(s.dataDir, SAVES_RECOVERY_FILE));
    const before = fs.readFileSync(gnrReg);
    const again = s.run();
    assert.equal(again?.files, 0, s.lines.join('\n'));
    assert.deepEqual(fs.readFileSync(gnrReg), before);
    assert.equal(fs.readFileSync(gnrNv + SAVES_BACKUP_SUFFIX, 'utf8'), 'records à l’ajout', 'la copie de l’ancienne n’est pas écrasée');
  } finally {
    fs.rmSync(s.dir, { recursive: true, force: true });
  }
});

test('reprise des sauvegardes : une table sans sauvegarde à elle reçoit celle de l’origine', () => {
  const s = setup();
  try {
    fs.rmSync(path.join(s.gnr, 'pinmame', 'nvram'), { recursive: true });
    fs.rmSync(path.join(s.gnr, 'user'), { recursive: true });
    const record = s.run();
    assert.equal(record?.files, 2, s.lines.join('\n'));
    assert.equal(fs.readFileSync(path.join(s.gnr, 'pinmame', 'nvram', 'gnr_300.nv'), 'utf8'), 'records chez Popper');
    assert.deepEqual([...readVpReg(path.join(s.gnr, 'user', 'VPReg.stg'))!.keys()].sort(), ['gnr_300', 'gnr_300_Options']);
    assert.ok(!fs.existsSync(path.join(s.gnr, 'user', 'VPReg.stg' + SAVES_BACKUP_SUFFIX)), 'rien d’ancien à garder');
  } finally {
    fs.rmSync(s.dir, { recursive: true, force: true });
  }
});
