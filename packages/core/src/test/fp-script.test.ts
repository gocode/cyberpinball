import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { writeCompoundFile } from '../cfbwrite';
import { fpPackFacts, readFpPackFacts, readFpScript, scriptOfTableData } from '../fp-script';
import { lzo1xDecompress } from '../lzo1x';

// Script d'une table Future Pinball : un .fpt est un fichier composé, son flux "Table Data" une suite
// d'enregistrements [longueur][contenu]; le script est celui dont le contenu commence par "zLZO" (taille,
// puis flux LZO1X). Les tables PinEvent V2 y disent le dossier du PuP-Pack et la version exigée : de là
// viennent le nom sous lequel le pack doit être rangé et le diagnostic « mauvaise version ».

const END = [17, 0, 0];

/** Petit encodeur LZO1X pour les tests : suites littérales (4 octets et plus) et copies de type M3. */
function encode(data: Buffer): Buffer {
  const out: number[] = [];
  const literals = (bytes: Buffer): void => {
    const n = bytes.length;
    assert.ok(n >= 4, 'suite littérale de 4 octets au moins');
    if (n - 3 <= 15) out.push(n - 3);
    else {
      let rest = n - 3 - 15;
      out.push(0);
      while (rest > 255) (out.push(0), (rest -= 255));
      out.push(rest);
    }
    out.push(...bytes);
  };
  let from = 0;
  let pos = 0;
  while (pos < data.length) {
    // Plus longue copie, jusqu'à 33 octets, parmi les 600 octets précédents.
    let best = { length: 0, distance: 0 };
    for (let d = 1; d <= Math.min(pos, 600); d++) {
      let n = 0;
      while (pos + n < data.length && n < 33 && data[pos + n] === data[pos - d + n]) n++;
      if (n > best.length) best = { length: n, distance: d };
    }
    // Jamais de reste de 1 à 3 octets après la copie : il faudrait le compléter, et le bloc dépasserait sa taille.
    while (best.length >= 3 && data.length - (pos + best.length) > 0 && data.length - (pos + best.length) < 4) best.length--;
    if (best.length >= 3 && pos - from >= 4) {
      literals(data.subarray(from, pos));
      out.push(32 | (best.length - 2 < 32 ? best.length - 2 : 0), ...(best.length - 2 < 32 ? [] : [best.length - 2 - 31]));
      out.push(((best.distance - 1) & 63) << 2, (best.distance - 1) >> 6);
      pos += best.length;
      from = pos;
    } else pos++;
  }
  if (data.length - from) {
    const rest = data.subarray(from);
    literals(rest.length >= 4 ? rest : Buffer.concat([rest, Buffer.alloc(4 - rest.length)]));
  }
  return Buffer.from([...out, ...END]);
}

test('LZO1X : suite littérale, copie courte (M2) et fin de bloc', () => {
  // "abc", puis 8 octets copiés à 3 octets en arrière, puis la fin.
  const out = lzo1xDecompress(Buffer.from([20, 97, 98, 99, 232, 0, ...END]), 11);
  assert.equal(out.toString(), 'abcabcabcab');
});

test('LZO1X : copie de deux octets après une copie suivie d’un littéral', () => {
  // "abcd", copie M2 de 3 octets à 4 en arrière suivie du littéral "z", puis copie M1 de 2 octets à 2 en arrière.
  const out = lzo1xDecompress(Buffer.from([21, 97, 98, 99, 100, 77, 0, 122, 4, 0, ...END]), 10);
  assert.equal(out.toString(), 'abcdabczcz');
});

test('LZO1X : copie de trois octets loin derrière une suite littérale', () => {
  const lit = Buffer.alloc(2100);
  for (let i = 0; i < lit.length; i++) lit[i] = (i * 7 + (i >> 3)) & 255;
  // Suite littérale de 2100 octets (longueur étendue), puis M1 « loin » : distance 1 + 0x800 + 1.
  const n = lit.length - 3 - 15;
  const stream = Buffer.from([0, ...Array(Math.floor(n / 255)).fill(0), n % 255, ...lit, 4, 0, ...END]);
  const out = lzo1xDecompress(stream, lit.length + 3);
  assert.deepEqual(out.subarray(0, lit.length), lit);
  assert.deepEqual(out.subarray(lit.length), lit.subarray(lit.length - 2050, lit.length - 2047));
});

test('LZO1X : un aller-retour sur des données répétitives', () => {
  let seed = 7;
  const random = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (let round = 0; round < 25; round++) {
    const words = ['Sub ', 'Dim ', 'End If', 'PuPPack_folder', 'Set PuPlayer', ' = ', '\r\n', 'x1', 'Nothing'];
    let text = '';
    const size = 50 + Math.floor(random() * 4000);
    while (text.length < size) text += random() < 0.15 ? String.fromCharCode(65 + Math.floor(random() * 26)) : words[Math.floor(random() * words.length)];
    const data = Buffer.from(text, 'latin1');
    const packed = encode(data);
    const back = lzo1xDecompress(packed, data.length + 4);
    assert.equal(back.toString('latin1').startsWith(text), true, `tour ${round}`);
  }
});

test('LZO1X : un flux abîmé lève une erreur sans rien écrire hors du tampon', () => {
  assert.throws(() => lzo1xDecompress(Buffer.from([20, 97, 98]), 10), /LZO/);
  assert.throws(() => lzo1xDecompress(Buffer.from([20, 97, 98, 99, 232, 0, ...END]), 5), /LZO/);
  assert.throws(() => lzo1xDecompress(Buffer.from([20, 97, 98, 99, 255, 255, ...END]), 400), /LZO/);
  for (let i = 0; i < 200; i++) {
    const noise = Buffer.alloc(300);
    for (let j = 0; j < noise.length; j++) noise[j] = (i * 31 + j * 17 + (j >> 2) * i) & 255;
    try {
      lzo1xDecompress(noise, 1000);
    } catch (error) {
      assert.match((error as Error).message, /LZO/);
    }
  }
});

const SCRIPT = [
  "' PinEvent V2",
  'Dim PuPlayer, PUP_Status',
  'DOF_romname = "FP_PE_MOTU_CE"',
  'PuPPack_folder = "FP_PE_MOTU_CE"',
  'PupPack_required = "FP_PE_MOTU_CE - v1.4"',
  'Sub PuPStart(PuPPack_folder)',
  '  Set PuPlayer = CreateObject("PinUpPlayer.PinDisplay")',
  '  PuPlayer.B2SInit "", PuPPack_folder',
  'End Sub',
  '',
].join('\r\n');

/** "Table Data" : des enregistrements à tag masqué, puis le script compressé. */
function tableData(script: string): Buffer {
  const xor = (tag: string, extra: number[] = []) => {
    const body = Buffer.from([...Buffer.from(tag, 'latin1').map((b) => b ^ 0xff), ...extra]);
    const head = Buffer.alloc(4);
    head.writeUInt32LE(body.length);
    return Buffer.concat([head, body]);
  };
  const raw = Buffer.from(script, 'latin1');
  const packed = encode(raw);
  const block = Buffer.alloc(8 + packed.length);
  block.write('zLZO', 0, 'latin1');
  block.writeUInt32LE(raw.length, 4);
  packed.copy(block, 8);
  const head = Buffer.alloc(4);
  head.writeUInt32LE(block.length);
  return Buffer.concat([xor('SWID', [1, 0, 0, 0]), xor('SLEN', [2, 0, 0, 0]), head, block, xor('DNDB')]);
}

test('Script d’une table : lu dans le flux Table Data', () => {
  assert.equal(scriptOfTableData(tableData(SCRIPT)), SCRIPT);
  // Un flux coupé n'est pas lu à moitié.
  assert.equal(scriptOfTableData(tableData(SCRIPT).subarray(0, 40)), undefined);
  assert.equal(scriptOfTableData(Buffer.alloc(5)), undefined);
});

test('Script d’une table : lu dans un .fpt, et le PuP-Pack demandé en sort', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fp-script-'));
  try {
    const file = path.join(dir, 'Masters of the Universe (PinEvent V2, FizX - 1.41).fpt');
    fs.writeFileSync(file, writeCompoundFile({ storages: [{ name: 'Future Pinball', streams: [{ name: 'Table Data', data: tableData(SCRIPT) }] }] }));
    assert.equal(readFpScript(file), SCRIPT);
    assert.deepEqual(readFpPackFacts(file), { usesPup: true, folder: 'FP_PE_MOTU_CE', required: 'FP_PE_MOTU_CE - v1.4' });
    // Pas un fichier composé, ou pas de script : rien, jamais d'exception.
    const other = path.join(dir, 'autre.fpt');
    fs.writeFileSync(other, 'pas une table');
    assert.equal(readFpScript(other), undefined);
    assert.equal(readFpPackFacts(other), undefined);
    assert.equal(readFpScript(path.join(dir, 'absente.fpt')), undefined);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('PuP-Pack d’un script : PinEvent V2, forme simple, table sans PuP-Pack', () => {
  assert.deepEqual(fpPackFacts(SCRIPT), { usesPup: true, folder: 'FP_PE_MOTU_CE', required: 'FP_PE_MOTU_CE - v1.4' });
  // Forme des tutoriels : un nom donné à B2SInit, sans version exigée.
  assert.deepEqual(fpPackFacts('Set PuPlayer = CreateObject("PinUpPlayer.PinDisplay")\r\ncPuPPack = "FP_MaTable"\r\nPuPlayer.B2SInit "", cPuPPack'), { usesPup: true, folder: 'FP_MaTable' });
  assert.deepEqual(fpPackFacts('Set PuPlayer = CreateObject("PinUpPlayer.PinDisplay")\r\nPuPlayer.B2SInit "", "FP_Direct"'), { usesPup: true, folder: 'FP_Direct' });
  // Casse libre (VBScript), commentaires et blancs.
  assert.equal(fpPackFacts('  puppack_FOLDER   =   "FP_X"').folder, 'FP_X');
  // Une table sans PuP-Pack : rien à ranger.
  assert.deepEqual(fpPackFacts('Sub Table1_Init\r\nEnd Sub'), { usesPup: false });
});
