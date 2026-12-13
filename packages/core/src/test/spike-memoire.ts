import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { crc32 } from 'node:zlib';

// Mémoires fabriquées (aucun fichier de Stern) : même charpente, contenu inventé.
export const HASH = {
  language: '2a3ffd9ebb6961e4e446366efa8d0013586561fb',
  freePlay: '5b499d69c4d81de344430e3223d34748e21ce44a',
  volume: '73fa9f7f0223dfa965f070fa2d0d49ed0efaec62',
  saved: '1c21cea354be304451798d228903107c13a5d69f',
};

export interface Fake {
  hash: string;
  stern: number;
  min: number;
  max: number;
  value?: number;
}

export const DEFAULTS: Fake[] = [
  { hash: '00'.repeat(20), stern: 3, min: 1, max: 9 },
  { hash: HASH.language, stern: 0, min: 0, max: 4 },
  { hash: HASH.freePlay, stern: 0, min: 0, max: 1 },
  { hash: HASH.volume, stern: 14, min: 0, max: 64 },
  { hash: HASH.saved, stern: 0, min: 0, max: 1 },
];

const complement = (v: number) => 255 - (((v & 255) + ((v >>> 8) & 255) + ((v >>> 16) & 255) + (v >>> 24)) & 255);

function definitions(list: Fake[]): Buffer {
  const out = Buffer.alloc(0x88 + list.length * 44 + 4);
  out.write('MAP0', 0, 'latin1');
  out.writeUInt32LE(0x88, 0x80);
  out.writeUInt32LE(out.length, 0x84);
  list.forEach((d, i) => {
    const p = 0x88 + i * 44;
    Buffer.from(d.hash, 'hex').copy(out, p);
    [d.stern, d.min, d.max, i + 1, d.stern, complement(d.stern)].forEach((v, k) => out.writeUInt32LE(v, p + 20 + 4 * k));
  });
  return out;
}

function store(list: Fake[]): Buffer {
  const count = list.length + 1;
  const out = Buffer.alloc(0x60 + 20 + count * 8 + 8);
  out.write('NFI2', 0, 'latin1');
  out.write('NMEM', 0x60, 'latin1');
  out.writeUInt32LE(8, 0x60 + 12);
  out.writeUInt32LE(count, 0x60 + 16);
  list.forEach((d, i) => {
    const p = 0x60 + 20 + (i + 1) * 8;
    out.writeUInt32LE(d.value ?? d.stern, p);
    out.writeUInt32LE(complement(d.value ?? d.stern), p + 4);
  });
  out.writeUInt32LE(crc32(out.subarray(0x40)) >>> 0, 0x38);
  return out;
}

export function memory(list: Fake[] = DEFAULTS, copies = 2, upper = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-stern-'))): string {
  const game = path.join(upper, 'data', 'nv', 'jeu_invente');
  fs.mkdirSync(path.join(game, 'NVM'), { recursive: true });
  fs.mkdirSync(path.join(game, 'LKRAM'), { recursive: true });
  fs.writeFileSync(path.join(game, 'NVM', '00000000'), definitions(list));
  for (let i = 0; i < copies; i++) {
    const data = store(list);
    const file = path.join(game, 'LKRAM', `0000000${i}`);
    const sum = Buffer.alloc(4);
    sum.writeUInt32LE(crc32(data) >>> 0);
    fs.writeFileSync(file, data);
    fs.writeFileSync(`${file}.crc32`, sum);
  }
  return upper;
}

export const lkram = (upper: string, name: string) => path.join(upper, 'data', 'nv', 'jeu_invente', 'LKRAM', name);

