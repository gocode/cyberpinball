// Mot de passe tapé au téléphone dans une fenêtre d'Edge (connexion à Google du Juke-box, Applications) :
// Cyber Pinball ne lit pas la page, il demande à Windows (UI Automation) si le champ qui a le clavier
// masque un mot de passe. Le téléphone le masque alors à son tour (essai du 04/12/2026 : il restait en clair).
// Ici : le tri du champ, le fil de lecture (réponse, délai, fil remplacé), la lecture réelle sous Windows
// (sur des champs que l'essai crée lui-même, jamais montrés), et le branchement dans la télécommande.

import { test } from 'node:test';
import { spawn } from 'node:child_process';
import * as assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { REPO_ROOT } from './i18n-scan';

const APP_DIST = path.join(REPO_ROOT, 'app', 'dist');
const APP_SRC = path.join(REPO_ROOT, 'app', 'src');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const win = require(path.join(REPO_ROOT, 'packages', 'win-displays', 'dist', 'index.js')) as {
  focusedFieldOf(pid: number, element?: { pid: number; controlType: number; isPassword: boolean }): 'password' | 'text' | undefined;
  focusedElement(): { pid: number; controlType: number; isPassword: boolean } | undefined;
  elementOfWindow(hwnd: bigint): { pid: number; controlType: number; isPassword: boolean } | undefined;
};
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { createExternalFieldReader } = require(path.join(APP_DIST, 'external-field.js')) as {
  createExternalFieldReader(script: string, timeoutMs: number): { read(pid: number): Promise<'password' | 'text' | undefined>; stop(): void };
};

const src = (name: string) => fs.readFileSync(path.join(APP_SRC, name), 'utf8');

test('champ du programme : mot de passe, texte, ou rien (autre processus, autre contrôle)', () => {
  assert.equal(win.focusedFieldOf(42, { pid: 42, controlType: 50004, isPassword: true }), 'password');
  assert.equal(win.focusedFieldOf(42, { pid: 42, controlType: 50004, isPassword: false }), 'text');
  assert.equal(win.focusedFieldOf(42, { pid: 42, controlType: 50000, isPassword: false }), undefined, 'un bouton n\'est pas un champ');
  assert.equal(win.focusedFieldOf(42, { pid: 7, controlType: 50004, isPassword: true }), undefined, 'le clavier est dans un autre programme');
});

function fakeWorker(body: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-champ-'));
  const file = path.join(dir, 'worker.js');
  fs.writeFileSync(file, `const { parentPort } = require('node:worker_threads');\n${body}\n`);
  return file;
}

test('lecture : la réponse du fil, une seule lecture à la fois', { skip: process.platform !== 'win32' }, async () => {
  const reader = createExternalFieldReader(fakeWorker(`parentPort.on('message', (m) => setTimeout(() => parentPort.postMessage({ id: m.id, kind: 'password' }), 20));`), 2000);
  try {
    const a = reader.read(1234);
    const b = reader.read(1234);
    assert.equal(a, b, 'une lecture en cours est partagée');
    assert.equal(await a, 'password');
    assert.equal(await reader.read(0), undefined, 'pid invalide');
  } finally {
    reader.stop();
  }
});

test('lecture : un programme figé ne bloque pas, le fil est remplacé', { skip: process.platform !== 'win32' }, async () => {
  const flag = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'cp-champ-')), 'fige');
  // Le premier fil ne répond jamais ; le suivant (fichier marqueur posé) répond « text ».
  const script = fakeWorker(
    `const fs = require('node:fs'); const flag = ${JSON.stringify(flag)};\n` +
      `const repond = fs.existsSync(flag); fs.writeFileSync(flag, '1');\n` +
      `parentPort.on('message', (m) => { if (repond) parentPort.postMessage({ id: m.id, kind: 'text' }); });`,
  );
  // Délai réel (1,5 s) : un fil neuf doit avoir le temps de démarrer quand la machine est chargée.
  const reader = createExternalFieldReader(script, 1500);
  try {
    const t0 = Date.now();
    assert.equal(await reader.read(1234), undefined);
    assert.ok(Date.now() - t0 < 5000, 'abandon au délai');
    assert.equal(await reader.read(1234), 'text', 'un nouveau fil reprend la lecture');
  } finally {
    reader.stop();
  }
});

// Deux champs de saisie (un ordinaire, un mot de passe) dans des fenêtres jamais montrées d'un autre
// processus, comme Edge. L'essai ne lit que ses propres fenêtres : ce que le bureau a au premier plan ou
// au clavier appartient à la personne devant le poste, et le processus de l'élément focalisé n'est pas
// toujours celui de la fenêtre au premier plan (fenêtre hébergée, console, application du Store).
const FIELDS = `
const koffi = require(process.argv[2]);
const user32 = koffi.load('user32.dll');
const create = user32.func('void * __stdcall CreateWindowExW(uint32_t ex, str16 cls, str16 name, uint32_t style, int x, int y, int w, int h, void *parent, void *menu, void *instance, void *param)');
koffi.struct('MSG', { hwnd: 'void *', message: 'uint32_t', wParam: 'uintptr_t', lParam: 'intptr_t', time: 'uint32_t', x: 'int32_t', y: 'int32_t' });
const peek = user32.func('int __stdcall PeekMessageW(_Out_ MSG *msg, void *hwnd, uint32_t min, uint32_t max, uint32_t remove)');
const dispatch = user32.func('intptr_t __stdcall DispatchMessageW(MSG *msg)');
// WS_POPUP sans WS_VISIBLE ; 0x20 : ES_PASSWORD.
const field = (style) => String(koffi.address(create(0, 'EDIT', '', (0x80000000 | style) >>> 0, 0, 0, 80, 20, null, null, null, null)));
const fields = { text: field(0), password: field(0x20) };
setInterval(() => { const msg = {}; while (peek(msg, null, 0, 0, 1)) dispatch(msg); }, 5);
process.stdin.on('end', () => process.exit(0)).resume();
process.stdout.write(JSON.stringify(fields) + '\\n');
`;

test('Windows : UI Automation lit le processus, le genre et le masquage d\'un champ', { skip: process.platform !== 'win32' }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-champ-'));
  const script = path.join(dir, 'champs.js');
  fs.writeFileSync(script, FIELDS);
  const koffi = require.resolve('koffi', { paths: [path.join(REPO_ROOT, 'packages', 'win-displays')] });
  const child = spawn(process.execPath, [script, koffi], { windowsHide: true, env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } });
  try {
    let errors = '';
    child.stderr.on('data', (d) => (errors += d));
    const line = await new Promise<string>((resolve, reject) => {
      let out = '';
      child.stdout.on('data', (d) => {
        out += d;
        if (out.includes('\n')) resolve(out);
      });
      child.on('exit', (code) => reject(new Error(`fenêtres d'essai non créées (${code}) : ${errors}`)));
    });
    const fields = JSON.parse(line) as { text: string; password: string };
    // Des indices faux de la table d'IUIAutomation rendraient un autre processus, un autre genre ou un autre masquage.
    assert.deepEqual(win.elementOfWindow(BigInt(fields.text)), { pid: child.pid, controlType: 50004, isPassword: false });
    assert.deepEqual(win.elementOfWindow(BigInt(fields.password)), { pid: child.pid, controlType: 50004, isPassword: true });
  } finally {
    child.kill();
    fs.rmSync(dir, { recursive: true, force: true });
  }
  // Ce qui a le clavier dépend du poste : seule la forme de la réponse est attendue, quand il y en a une.
  const el = win.focusedElement();
  if (el) assert.ok(el.controlType >= 50000 && el.controlType < 50100 && typeof el.isPassword === 'boolean', JSON.stringify(el));
});

test('aucun essai ne juge sur la fenêtre au premier plan du bureau', () => {
  const dir = path.join(REPO_ROOT, 'packages', 'core', 'src', 'test');
  const lisent = fs.readdirSync(dir).filter((f) => f.endsWith('.ts') && /\.foregroundWindow\(/.test(fs.readFileSync(path.join(dir, f), 'utf8')));
  assert.deepEqual(lisent, [], 'le premier plan est à la personne devant le poste : lire une fenêtre créée par l\'essai, ou simuler foregroundWindow');
});

test('télécommande : le champ d\'Edge est relevé à chaque battement, par le processus du navigateur', () => {
  const remote = src('phone-remote.ts');
  assert.match(remote, /else if \(external\) void probeExternalField\(\);/);
  assert.match(remote, /const kind = await externalField\.read\(pid\);/);
  assert.match(remote, /externalField\.stop\(\);/);
  for (const file of ['library.ts', 'applications-menu.ts']) {
    assert.match(src(file), /pid: \(\) => session\.pid\(\),/, `${file} donne le processus d'Edge à la télécommande`);
  }
  for (const file of ['edge-login.ts', 'applications-browser.ts']) {
    assert.match(src(file), /pid: \(\) => \(child\.exitCode === null \? child\.pid : undefined\)/, `${file} : processus d'Edge tant qu'il vit`);
  }
  const paquet = fs.readFileSync(path.join(REPO_ROOT, 'scripts', 'paquet-application.mjs'), 'utf8');
  assert.match(paquet, /'external-field-worker\.js'/, 'le fil de lecture est livré à part');
});
