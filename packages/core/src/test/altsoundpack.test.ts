// Packs AltSound qui plantent VPX (altsoundpack.ts). Chaque cas a été passé au banc sur la DLL
// officielle (altsound64.dll de VPX 10.8.1-5436, AltSoundInit comme le plugin) : « plante » ou
// « se charge » ci-dessous est ce que la DLL a fait, pas ce qu'on suppose.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { altsoundCrash, altsoundFormat, altsoundOffPath, altsoundPackOf } from '../altsoundpack';

const HEADER = 'ID,CHANNEL,DUCK,GAIN,LOOP,STOP,NAME,FNAME,GROUP,SHAKER,SERIAL,PRELOAD,STOPCMD\r\n';

function put(file: string, text = 'son'): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
}

/** Pack TAF_L7 neuf, rempli par `fill`, dans un dossier de table temporaire. */
function pack(fill: (p: string) => void): string {
  const table = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-altsound-'));
  const p = path.join(table, 'altsound', 'TAF_L7');
  fs.mkdirSync(p, { recursive: true });
  fill(p);
  return p;
}

const crashOf = (fill: (p: string) => void) => {
  const p = pack(fill);
  try {
    return altsoundCrash(p)?.kind;
  } finally {
    fs.rmSync(path.dirname(path.dirname(p)), { recursive: true, force: true });
  }
};

test('format legacy : fichier dans une catégorie et dossier sans numéro plantent ; le reste se charge', () => {
  // Plante (banc : 0xC0000005, lecture de 0x148 ; exception E06D7363).
  assert.equal(crashOf((p) => put(path.join(p, 'music', 'a.wav'))), 'legacyFile');
  assert.equal(crashOf((p) => put(path.join(p, 'music', 'theme', 'a.wav'))), 'legacyId');
  // Se charge.
  assert.equal(crashOf((p) => (put(path.join(p, 'music', '000001-theme', 'a.wav')), put(path.join(p, 'sfx', '000010-x', 'b.wav')))), undefined);
  assert.equal(crashOf((p) => (put(path.join(p, 'music', '000001-a', 'a.wav')), put(path.join(p, 'music', '000002-b', 'b.wav')))), undefined);
  assert.equal(crashOf((p) => fs.mkdirSync(path.join(p, 'music'))), undefined);
  assert.equal(crashOf((p) => put(path.join(p, 'music', '000001-a', 'sub', 'a.wav'))), undefined);
  // Dossier sans numéro mais vide : stoul n'est jamais appelé.
  assert.equal(crashOf((p) => fs.mkdirSync(path.join(p, 'music', 'theme'), { recursive: true })), undefined);
  // gain.txt et ducking.txt ne sont pas des sons ; seule la première entrée retenue compte (ordre du disque).
  assert.equal(crashOf((p) => (put(path.join(p, 'music', 'gain.txt'), '50'), put(path.join(p, 'music', '000001-a', 'a.wav')), put(path.join(p, 'music', 'zz.wav')))), undefined);
  // « single » est lu, même s'il ne suffit pas à choisir le format legacy.
  assert.equal(crashOf((p) => (put(path.join(p, 'music', '000001-a', 'a.wav')), put(path.join(p, 'single', 'b.wav')))), 'legacyFile');
  assert.equal(crashOf((p) => put(path.join(p, 'single', 'b.wav'))), undefined);
});

test('format g-sound : un TYPE inconnu plante ; une ligne illisible arrête la lecture sans planter', () => {
  const g = (rows: string) => (p: string) => (put(path.join(p, 'a.wav')), put(path.join(p, 'g-sound.csv'), `ID,TYPE,GAIN,DUCKING_PROFILE,FNAME\r\n${rows}`));
  // Le cas reproduit au banc (0xC0000005, lecture de 0xF dans ucrtbase) : colonnes d'un autre format.
  assert.equal(crashOf((p) => (put(path.join(p, 'a.wav')), put(path.join(p, 'g-sound.csv'), 'ID,NAME,FNAME,GROUP,SHAKER,SERIAL,PRELOAD,STOPCMD,GAIN,DUCKING_PROFILE,LOOP,STOP\r\n0x0001,theme,a.wav,music,,,0,,100,,1,0\r\n'))), 'gsoundType');
  assert.equal(crashOf(g('0x0001,music,100,,a.wav\r\n0x0002,"Voice",80,1,a.wav\r\n')), 'gsoundType');
  // Types connus, casse et guillemets compris.
  assert.equal(crashOf(g('0x0001,MUSIC,100,,a.wav\r\n"0x0002","callout","80","1","a.wav"\r\n0x3,solo,1,0,a.wav\r\n0x4,sfx,1,0,a.wav\r\n0x5,overlay,1,0,a.wav\r\n')), undefined);
  // Une ligne illisible avant le mauvais type : la lecture s'arrête là (ID, GAIN, DUCKING ou FNAME).
  assert.equal(crashOf(g('zz,music,100,,a.wav\r\n0x2,voice,1,0,a.wav\r\n')), undefined);
  assert.equal(crashOf(g('0x1,music,fort,,a.wav\r\n0x2,voice,1,0,a.wav\r\n')), undefined);
  assert.equal(crashOf(g('0x1,music,100,x,a.wav\r\n0x2,voice,1,0,a.wav\r\n')), undefined);
  assert.equal(crashOf(g('0x1,music,100,,\r\n0x2,voice,1,0,a.wav\r\n')), undefined);
  assert.equal(crashOf(g('0x1\r\n0x2,voice,1,0,a.wav\r\n')), undefined);
  // Lignes vides sautées, en-tête ignoré quel qu'il soit.
  assert.equal(crashOf(g('\r\n\r\n0x2,voice,1,0,a.wav\r\n')), 'gsoundType');
  assert.equal(crashOf((p) => put(path.join(p, 'g-sound.csv'), 'n importe quoi\r\n')), undefined);
  // trim de libaltsound n'ôte que les espaces : une tabulation rend le type inconnu.
  assert.equal(crashOf(g('0x1,\tmusic,100,,a.wav\r\n')), 'gsoundType');
  assert.equal(crashOf(g('0x1,  music  ,100,,a.wav\r\n')), undefined);
});

test('format retenu : altsound.ini l’emporte, sinon g-sound.csv, altsound.csv, puis les dossiers legacy', () => {
  const formatOf = (fill: (p: string) => void) => {
    const p = pack(fill);
    try {
      return altsoundFormat(p);
    } finally {
      fs.rmSync(path.dirname(path.dirname(p)), { recursive: true, force: true });
    }
  };
  assert.equal(formatOf((p) => put(path.join(p, 'altsound.csv'), HEADER)), 'altsound');
  assert.equal(formatOf((p) => (put(path.join(p, 'altsound.csv'), HEADER), put(path.join(p, 'G-Sound.csv'), HEADER))), 'g-sound');
  assert.equal(formatOf((p) => fs.mkdirSync(path.join(p, 'Voice'))), 'legacy');
  assert.equal(formatOf((p) => fs.mkdirSync(path.join(p, 'single'))), undefined);
  assert.equal(formatOf(() => undefined), undefined);
  // altsound.ini écrit par libaltsound au premier lancement : il décide, même contre les fichiers présents.
  assert.equal(formatOf((p) => (put(path.join(p, 'altsound.ini'), '; commentaire\r\n[system]\r\nformat = g-sound\r\n[format]\r\nformat = Legacy \r\n'), put(path.join(p, 'g-sound.csv'), HEADER))), 'legacy');
  assert.equal(formatOf((p) => put(path.join(p, 'altsound.ini'), '')), undefined);
  // Un pack legacy décrit par altsound.ini « g-sound » sans g-sound.csv ne plante pas : la lecture échoue.
  assert.equal(crashOf((p) => (put(path.join(p, 'altsound.ini'), '[format]\r\nformat = g-sound\r\n'), put(path.join(p, 'music', 'a.wav')))), undefined);
  assert.equal(crashOf((p) => (put(path.join(p, 'altsound.ini'), '[format]\r\nformat = legacy\r\n'), put(path.join(p, 'music', 'a.wav')))), 'legacyFile');
});

test('pack chargé : altsound de la table, sinon pinmame\\altsound ; nom de mise de côté libre', () => {
  const table = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-altsound-'));
  try {
    assert.equal(altsoundPackOf(table, 'taf_l7'), undefined);
    fs.mkdirSync(path.join(table, 'pinmame', 'altsound', 'TAF_L7'), { recursive: true });
    assert.equal(altsoundPackOf(table, 'taf_l7'), path.join(table, 'pinmame', 'altsound', 'TAF_L7'));
    fs.mkdirSync(path.join(table, 'altsound', 'taf_L7'), { recursive: true });
    assert.equal(altsoundPackOf(table, 'taf_l7'), path.join(table, 'altsound', 'taf_L7'));
    const p = path.join(table, 'altsound', 'taf_L7');
    assert.equal(altsoundOffPath(p), `${p} (off)`);
    fs.mkdirSync(`${p} (off)`);
    assert.equal(altsoundOffPath(p), `${p} (off 2)`);
    // Le pack mis de côté n'est plus celui de la ROM.
    fs.renameSync(p, altsoundOffPath(p));
    assert.equal(altsoundPackOf(table, 'taf_l7'), path.join(table, 'pinmame', 'altsound', 'TAF_L7'));
  } finally {
    fs.rmSync(table, { recursive: true, force: true });
  }
});
