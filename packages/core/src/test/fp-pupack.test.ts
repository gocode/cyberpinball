import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { asideName, packDriverOf, fpPackState, fpPackText, packVersionOf, planPublication, publishFpPack, pupVideosOfServer, readPinupSlot } from '../fp-pupack';
import type { FpPackFacts } from '../fp-script';

// PuP-Pack d'une table Future Pinball. La table (script PinEvent V2) charge PUPVideos\<dossier> de PinUP Player
// et ne joue le pack que si son version.txt dit exactement la version exigée. Constaté sur la borne (18/12/2026) :
// Masters of the Universe 1.41 exige « FP_PE_MOTU_CE - v1.4 », la borne avait « FP_PE_MOTU_CE - v1.0 » : le pack
// était coupé sans un mot. Ces tests fixent ce que Cyber Pinball range, diagnostique et publie.

const MOTU: FpPackFacts = { usesPup: true, folder: 'FP_PE_MOTU_CE', required: 'FP_PE_MOTU_CE - v1.4' };

function scratch(): { dir: string; table: string; pinup: string; done: () => void } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fp-pupack-'));
  const table = path.join(dir, 'table');
  const pinup = path.join(dir, 'PinUPSystem', 'PUPVideos');
  fs.mkdirSync(table, { recursive: true });
  fs.mkdirSync(pinup, { recursive: true });
  return { dir, table, pinup, done: () => fs.rmSync(dir, { recursive: true, force: true }) };
}

function pack(parent: string, name: string, version?: string): string {
  const dir = path.join(parent, name);
  fs.mkdirSync(path.join(dir, 'Backglass'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'playlists.pup'), 'x');
  if (version) fs.writeFileSync(path.join(dir, 'version.txt'), `PupPack_version = "${version}"\r\n`);
  return dir;
}

test('Version d’un pack : lue dans version.txt, absente sinon', () => {
  const s = scratch();
  try {
    assert.equal(packVersionOf(pack(s.dir, 'a', 'FP_PE_MOTU_CE - v1.4')), 'FP_PE_MOTU_CE - v1.4');
    assert.equal(packVersionOf(pack(s.dir, 'b')), undefined);
    assert.equal(packVersionOf(path.join(s.dir, 'absent')), undefined);
  } finally {
    s.done();
  }
});

test('État du pack : absent, mal nommé, mauvaise version, désactivé, en place, sans PuP', () => {
  const s = scratch();
  try {
    assert.equal(fpPackState(s.table, MOTU).kind, 'absent');
    assert.equal(fpPackState(s.table, { usesPup: false }).kind, 'none');
    assert.equal(fpPackState(s.table, { usesPup: true }).kind, 'unnamed');
    assert.equal(fpPackState(s.table, undefined).kind, 'unknown');

    pack(path.join(s.table, 'pupvideos'), 'AUTRE_NOM', 'x');
    assert.deepEqual(fpPackState(s.table, MOTU), { kind: 'misnamed', name: 'FP_PE_MOTU_CE', found: ['AUTRE_NOM'], required: 'FP_PE_MOTU_CE - v1.4' });

    pack(path.join(s.table, 'pupvideos'), 'fp_pe_motu_ce', 'FP_PE_MOTU_CE - v1.0'); // casse libre, comme Windows
    const wrong = fpPackState(s.table, MOTU);
    assert.equal(wrong.kind, 'wrong-version');
    assert.match(fpPackText(wrong).text, /v1\.0.*v1\.4/);
    assert.equal(fpPackText(wrong).tone, 'warning');

    fs.rmSync(path.join(s.table, 'pupvideos', 'fp_pe_motu_ce'), { recursive: true });
    pack(path.join(s.table, 'pupvideos'), 'FP_PE_MOTU_CE', 'FP_PE_MOTU_CE - v1.4');
    const ready = fpPackState(s.table, MOTU);
    assert.equal(ready.kind, 'ready');
    assert.equal(fpPackText(ready).tone, 'ok');
    // Sans version exigée (script de tutoriel) : le pack est en place, quelle que soit sa version.
    assert.equal(fpPackState(s.table, { usesPup: true, folder: 'FP_PE_MOTU_CE' }).kind, 'ready');

    // Désactivé : rangé dans « pupvideos (off) », la table se joue sans lui.
    fs.renameSync(path.join(s.table, 'pupvideos'), path.join(s.table, 'pupvideos (off)'));
    assert.equal(fpPackState(s.table, MOTU).kind, 'disabled');
    assert.equal(fpPackText(fpPackState(s.table, MOTU)).tone, 'quiet');
  } finally {
    s.done();
  }
});

test('Le texte du diagnostic ne présente jamais PinUP comme requis', () => {
  const states = [
    { kind: 'absent', name: 'X', required: 'X - v1' },
    { kind: 'ready', name: 'X' },
    { kind: 'disabled', name: 'X' },
    { kind: 'none' },
    { kind: 'unknown' },
  ] as const;
  for (const state of states) assert.doesNotMatch(fpPackText(state).text, /pin\s*-?\s*up|popper/i);
});

test('Publication : jonction vers le pack de la table, sans rien copier ni effacer', () => {
  const s = scratch();
  try {
    pack(path.join(s.table, 'pupvideos'), 'FP_PE_MOTU_CE', 'FP_PE_MOTU_CE - v1.4');
    const first = publishFpPack(s.table, MOTU, s.pinup);
    assert.equal(first.failed, false);
    assert.equal(readPinupSlot(s.pinup, 'FP_PE_MOTU_CE').kind, 'junction');
    // PinUP voit le pack, version comprise, à travers la jonction.
    assert.equal(packVersionOf(path.join(s.pinup, 'FP_PE_MOTU_CE')), 'FP_PE_MOTU_CE - v1.4');
    // Deuxième lancement : rien à refaire.
    const again = publishFpPack(s.table, MOTU, s.pinup);
    assert.deepEqual(planPublication({ state: again.state, own: path.join(s.table, 'pupvideos', 'FP_PE_MOTU_CE'), root: s.pinup }).ops, []);
    assert.match(again.lines.join('\n'), /déjà publié/);
    // Le pack de la table : désactivé, la jonction qui le montrait est enlevée, le pack lui-même reste.
    fs.renameSync(path.join(s.table, 'pupvideos'), path.join(s.table, 'pupvideos (off)'));
    const off = publishFpPack(s.table, MOTU, s.pinup);
    assert.equal(off.failed, false);
    assert.equal(readPinupSlot(s.pinup, 'FP_PE_MOTU_CE').kind, 'absent');
    assert.equal(fs.existsSync(path.join(s.table, 'pupvideos (off)', 'FP_PE_MOTU_CE', 'version.txt')), true);
  } finally {
    s.done();
  }
});

test('Publication : le dossier de PinUP d’une autre version est mis de côté, jamais effacé', () => {
  const s = scratch();
  try {
    pack(s.pinup, 'FP_PE_MOTU_CE', 'FP_PE_MOTU_CE - v1.0'); // ce que la borne avait
    pack(path.join(s.table, 'pupvideos'), 'FP_PE_MOTU_CE', 'FP_PE_MOTU_CE - v1.4');
    const done = publishFpPack(s.table, MOTU, s.pinup);
    assert.equal(done.failed, false);
    assert.equal(readPinupSlot(s.pinup, 'FP_PE_MOTU_CE').kind, 'junction');
    assert.equal(packVersionOf(path.join(s.pinup, 'FP_PE_MOTU_CE')), 'FP_PE_MOTU_CE - v1.4');
    const aside = path.join(s.pinup, 'FP_PE_MOTU_CE.avant-cyberpinball');
    assert.equal(packVersionOf(aside), 'FP_PE_MOTU_CE - v1.0');
    assert.match(done.lines.join('\n'), /mis de côté/);
  } finally {
    s.done();
  }
});

test('Publication : un dossier de PinUP déjà à la bonne version reste en place', () => {
  const s = scratch();
  try {
    pack(s.pinup, 'FP_PE_MOTU_CE', 'FP_PE_MOTU_CE - v1.4');
    pack(path.join(s.table, 'pupvideos'), 'FP_PE_MOTU_CE', 'FP_PE_MOTU_CE - v1.4');
    const done = publishFpPack(s.table, MOTU, s.pinup);
    assert.equal(readPinupSlot(s.pinup, 'FP_PE_MOTU_CE').kind, 'folder');
    assert.equal(fs.existsSync(path.join(s.pinup, 'FP_PE_MOTU_CE.avant-cyberpinball')), false);
    assert.equal(done.failed, false);
  } finally {
    s.done();
  }
});

test('Publication : un pack d’une autre version que celle exigée n’écrase jamais celui de PinUP', () => {
  const s = scratch();
  try {
    pack(s.pinup, 'FP_PE_MOTU_CE', 'FP_PE_MOTU_CE - v1.4');
    pack(path.join(s.table, 'pupvideos'), 'FP_PE_MOTU_CE', 'FP_PE_MOTU_CE - v1.0');
    const done = publishFpPack(s.table, MOTU, s.pinup);
    assert.equal(done.state.kind, 'wrong-version');
    assert.equal(readPinupSlot(s.pinup, 'FP_PE_MOTU_CE').kind, 'folder');
    assert.equal(packVersionOf(path.join(s.pinup, 'FP_PE_MOTU_CE')), 'FP_PE_MOTU_CE - v1.4');
  } finally {
    s.done();
  }
});

test('Publication : la jonction d’une autre table est reprise pour celle qui se lance', () => {
  const s = scratch();
  try {
    const other = path.join(s.dir, 'autre');
    pack(path.join(other, 'pupvideos'), 'FP_PE_MOTU_CE', 'FP_PE_MOTU_CE - v1.0');
    fs.symlinkSync(path.join(other, 'pupvideos', 'FP_PE_MOTU_CE'), path.join(s.pinup, 'FP_PE_MOTU_CE'), 'junction');
    pack(path.join(s.table, 'pupvideos'), 'FP_PE_MOTU_CE', 'FP_PE_MOTU_CE - v1.4');
    const done = publishFpPack(s.table, MOTU, s.pinup);
    assert.equal(done.failed, false);
    assert.equal(packVersionOf(path.join(s.pinup, 'FP_PE_MOTU_CE')), 'FP_PE_MOTU_CE - v1.4');
    // L'autre table garde son pack : ôter une jonction n'efface rien.
    assert.equal(packVersionOf(path.join(other, 'pupvideos', 'FP_PE_MOTU_CE')), 'FP_PE_MOTU_CE - v1.0');
  } finally {
    s.done();
  }
});

test('Publication : sans PinUP Player rien n’est fait, ni erreur ni refus de jouer', () => {
  const s = scratch();
  try {
    pack(path.join(s.table, 'pupvideos'), 'FP_PE_MOTU_CE', 'FP_PE_MOTU_CE - v1.4');
    const done = publishFpPack(s.table, MOTU, undefined);
    assert.equal(done.failed, false);
    assert.match(done.lines.join('\n'), /facultatif/);
    // Table sans PuP-Pack : aucune ligne, aucun geste.
    const none = publishFpPack(s.table, { usesPup: false }, s.pinup);
    assert.deepEqual(none.lines, []);
    assert.deepEqual(fs.readdirSync(s.pinup), []);
  } finally {
    s.done();
  }
});

test('Nom libre pour un dossier mis de côté', () => {
  const taken = new Set([path.join('r', 'N.avant-cyberpinball')]);
  assert.equal(asideName('r', 'N', (p) => taken.has(p)), path.join('r', 'N.avant-cyberpinball-2'));
  assert.equal(asideName('r', 'M', () => false), path.join('r', 'M.avant-cyberpinball'));
});

test('Dossier PUPVideos de PinUP Player : celui de l’exécutable que Windows lance pour son objet COM', () => {
  const there = (p: string) => p === 'C:\\vPinball\\PinUPSystem\\PinUpPlayer.exe';
  assert.equal(pupVideosOfServer('C:\\vPinball\\PinUPSystem\\PinUpPlayer.exe', there), path.join('C:\\vPinball\\PinUPSystem', 'PUPVideos'));
  assert.equal(pupVideosOfServer('"C:\\vPinball\\PinUPSystem\\PinUpPlayer.exe" /embedding', there), path.join('C:\\vPinball\\PinUPSystem', 'PUPVideos'));
  assert.equal(pupVideosOfServer('C:\\vPinball\\PinUPSystem\\PinUpPlayer.exe /embedding', there), path.join('C:\\vPinball\\PinUPSystem', 'PUPVideos'));
  // Pas installé : exécutable absent, autre programme, rien d'enregistré.
  assert.equal(pupVideosOfServer('C:\\ailleurs\\PinUpPlayer.exe', there), undefined);
  assert.equal(pupVideosOfServer('C:\\vPinball\\PinUPSystem\\Autre.exe', () => true), undefined);
  assert.equal(pupVideosOfServer(undefined, () => true), undefined);
});

test('pilote exigé par le pack : usePuPDriver.ini lu sans casse, l\u2019état de la table dit quand PinUP Player ne l\u2019a pas', () => {
  const s = scratch();
  try {
    const dir = pack(path.join(s.table, 'pupvideos'), 'FP_PE_MOTU_CE', 'FP_PE_MOTU_CE - v1.4');
    assert.equal(packDriverOf(dir), undefined, 'pas de fichier');
    fs.writeFileSync(path.join(dir, 'USEPUPDRIVER.INI'), '[Other]\r\nDriver=Autre.exe\r\n[pinup]\r\n driver = PinUPDisplayX2.exe \r\n');
    assert.equal(packDriverOf(dir), 'PinUPDisplayX2.exe');
    const pinup = { pupVideos: s.pinup };
    fs.writeFileSync(path.join(path.dirname(s.pinup), 'PinUpPlayer.exe'), '');
    // PinUP Player 1.5 : le pilote 2.0 manque.
    const missing = fpPackState(s.table, MOTU, pinup);
    assert.deepEqual(missing, { kind: 'driver-missing', name: 'FP_PE_MOTU_CE', driver: 'PinUPDisplayX2.exe' });
    const text = fpPackText(missing);
    assert.equal(text.tone, 'warning');
    assert.match(text.text, /PinUP Player 2\.0/);
    // Sans description de PinUP Player, ou avec le pilote : en place.
    assert.equal(fpPackState(s.table, MOTU).kind, 'ready');
    fs.writeFileSync(path.join(path.dirname(s.pinup), 'PinUPDisplayX2.exe'), '');
    assert.equal(fpPackState(s.table, MOTU, pinup).kind, 'ready');
    // La publication ne dépend pas du pilote : le pack reste rangé comme avant.
    assert.equal(publishFpPack(s.table, MOTU, s.pinup).state.kind, 'ready');
  } finally {
    s.done();
  }
});
