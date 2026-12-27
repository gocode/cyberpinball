// La DirectOutput.dll que DOFLinx chargera (doflinx-dof.ts) : un DOF 32 bits inscrit dans Windows le faisait
// tomber sur une erreur .NET. Il reçoit alors sa propre copie (DOF_PATH), ou n'est pas lancé, et le joueur en
// est prévenu. Fichiers PE d'essai réduits à leurs en-têtes ; ni registre ni vrais disques.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { dofLinxProblemText } from '../doflinx';
import { dofLinxDof, dofPathArgument, peKind, type DofSources } from '../doflinx-dof';
import { setLanguage } from '../i18n';
import { REPO_ROOT } from './i18n-scan';

setLanguage('fr');

type Kind = 'x86' | 'x64' | 'anycpu' | 'anycpu32' | 'x86-dotnet' | 'mixte';

/** Un fichier PE minimal : en-têtes, une section, et l'en-tête CLR quand le genre en a un. */
function pe(kind: Kind): Buffer {
  const file = Buffer.alloc(0x400);
  const x64 = kind === 'x64';
  file.writeUInt16LE(0x5a4d, 0);
  file.writeUInt32LE(0x80, 0x3c);
  file.writeUInt32LE(0x4550, 0x80);
  file.writeUInt16LE(x64 ? 0x8664 : 0x14c, 0x84);
  file.writeUInt16LE(1, 0x86);
  const optionalSize = x64 ? 240 : 224;
  file.writeUInt16LE(optionalSize, 0x94);
  const optional = 0x98;
  const directories = x64 ? 112 : 96;
  file.writeUInt16LE(x64 ? 0x20b : 0x10b, optional);
  file.writeUInt32LE(16, optional + directories - 4);
  const flags = { anycpu: 0x1, anycpu32: 0x20003, 'x86-dotnet': 0x3, mixte: 0x0 }[kind as 'anycpu'];
  if (flags !== undefined) file.writeUInt32LE(0x2008, optional + directories + 14 * 8);
  const section = optional + optionalSize;
  file.writeUInt32LE(0x200, section + 8);
  file.writeUInt32LE(0x2000, section + 12);
  file.writeUInt32LE(0x200, section + 16);
  file.writeUInt32LE(0x200, section + 20);
  if (flags !== undefined) file.writeUInt32LE(flags, 0x208 + 16);
  return file;
}

function put(file: string, content: Buffer | string): string {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
  return file;
}

/** Une borne d'essai : le dossier de DOFLinx (64 bits, avec sa DLL) et un disque vide. */
function bench(own: Kind | null = 'x64') {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-doflinx-dof-'));
  const dir = path.join(root, 'tools', 'DOFLinx');
  put(path.join(dir, 'DOFLinx.exe'), pe('x64'));
  if (own) put(path.join(dir, 'DirectOutput.dll'), pe(own));
  const disk = path.join(root, 'disque');
  const sources: DofSources = { codeBases: [], installPaths: [], roots: [disk] };
  return { root, dir, disk, sources, clean: () => fs.rmSync(root, { recursive: true, force: true }) };
}

test('en-tête PE et drapeaux CLR : x86, x64, AnyCPU ; illisible', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-pe-'));
  try {
    const kinds: [Kind, string][] = [['x86', 'x86'], ['x64', 'x64'], ['anycpu', 'anycpu'], ['anycpu32', 'anycpu'], ['x86-dotnet', 'x86'], ['mixte', 'x86']];
    for (const [made, read] of kinds) assert.equal(peKind(put(path.join(root, `${made}.dll`), pe(made))), read, made);
    assert.equal(peKind(put(path.join(root, 'texte.dll'), 'dll')), undefined);
    assert.equal(peKind(put(path.join(root, 'court.dll'), pe('x86').subarray(0, 0x90))), undefined);
    assert.equal(peKind(path.join(root, 'absente.dll')), undefined);
  } finally {
    fs.rmSync(root, { recursive: true });
  }
});

test('DOF 32 bits, inscrit ou posé dans \\DirectOutput : DOFLinx reçoit sa propre copie', () => {
  for (const where of ['codeBase', 'installPath', 'disque'] as const) {
    for (const managed of [true, false]) {
      const b = bench();
      try {
        const folder = where === 'disque' ? path.join(b.disk, 'DirectOutput') : path.join(b.root, 'DOF');
        const dll = put(path.join(folder, 'DirectOutput.dll'), pe('x86'));
        if (where === 'codeBase') b.sources.codeBases.push(path.join(folder, 'DirectOutputComObject.dll'));
        if (where === 'installPath') b.sources.installPaths.push(folder + path.sep);
        assert.deepEqual(dofLinxDof(b.dir, b.sources, managed), { use: 'own', skipped: { path: dll, kind: 'x86' }, bits: 64 }, `${where} ${managed}`);
      } finally {
        b.clean();
      }
    }
  }
});

test('DOF 64 bits ou AnyCPU, ou pas de DOF : rien n’est changé', () => {
  for (const kind of ['x64', 'anycpu', undefined] as const) {
    const b = bench();
    try {
      if (kind) {
        put(path.join(b.root, 'DOF', 'x64', 'DirectOutput.dll'), pe(kind));
        b.sources.codeBases.push(path.join(b.root, 'DOF', 'x64', 'DirectOutputComObject.dll'));
      }
      assert.deepEqual(dofLinxDof(b.dir, b.sources, true), { use: 'default' }, String(kind));
      assert.deepEqual(dofLinxDof(b.dir, b.sources, false), { use: 'default' }, String(kind));
    } finally {
      b.clean();
    }
  }
});

test('un 64 bits inscrit et un vieux 32 bits ailleurs : le DOFLinx du joueur garde son DOF', () => {
  const b = bench();
  try {
    put(path.join(b.root, 'DOF', 'x64', 'DirectOutput.dll'), pe('x64'));
    b.sources.codeBases.push(path.join(b.root, 'DOF', 'x64', 'DirectOutputComObject.dll'));
    put(path.join(b.disk, 'DirectOutput', 'DirectOutput.dll'), pe('x86'));
    assert.equal(dofLinxDof(b.dir, b.sources, false).use, 'default');
    assert.equal(dofLinxDof(b.dir, b.sources, true).use, 'own');
  } finally {
    b.clean();
  }
});

test('DOF 32 bits et aucune copie utilisable : DOFLinx n’est pas lancé, le joueur lit pourquoi', () => {
  for (const own of [null, 'x86'] as const) {
    const b = bench(own);
    try {
      const dll = put(path.join(b.disk, 'DirectOutput', 'DirectOutput.dll'), pe('x86'));
      const dof = dofLinxDof(b.dir, b.sources, true);
      assert.deepEqual(dof, { use: 'wrong-bits', dll: { path: dll, kind: 'x86' }, bits: 64 });
      const text = dofLinxProblemText('wrong-bits', { dir: b.dir, exe: '', problems: ['wrong-bits'], wrongDll: { path: dll, kind: 'x86', bits: 64 } });
      assert.ok(text.includes(dll) && text.includes('32 bits') && text.includes('64'), text);
    } finally {
      b.clean();
    }
  }
});

test('l’application : le relevé porte le problème, avant les autres ; l’argument désigne le dossier', () => {
  const { dofLinxState } = require(path.join(REPO_ROOT, 'app', 'dist', 'doflinx-run.js')) as {
    dofLinxState(game: string, gameDir: string | undefined, managed: string, sources: () => DofSources): { problems: string[]; wrongDll?: { path: string }; dof: { use: string } };
  };
  const b = bench(null);
  try {
    const dll = put(path.join(b.disk, 'DirectOutput', 'DirectOutput.dll'), pe('x86'));
    const blocked = dofLinxState('pinballfx', undefined, b.dir, () => b.sources);
    assert.deepEqual([blocked.problems[0], blocked.wrongDll?.path], ['wrong-bits', dll]);
    put(path.join(b.dir, 'DirectOutput.dll'), pe('x64'));
    const own = dofLinxState('pinballfx', undefined, b.dir, () => b.sources);
    assert.ok(own.dof.use === 'own' && !own.problems.includes('wrong-bits'));
    assert.equal(dofPathArgument(b.dir), `DOF_PATH=${b.dir}${path.sep}`);
    assert.equal(dofPathArgument(b.dir + path.sep), `DOF_PATH=${b.dir}${path.sep}`);
  } finally {
    b.clean();
  }
});
