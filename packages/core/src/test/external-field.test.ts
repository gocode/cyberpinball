// Mot de passe tapé au téléphone dans une fenêtre d'Edge (connexion à Google du Juke-box, Applications) :
// Cyber Pinball ne lit pas la page, il demande à Windows (UI Automation) si le champ qui a le clavier
// masque un mot de passe. Le téléphone le masque alors à son tour (essai du 04/12/2026 : il restait en clair).
// Ici : le tri du champ, le fil de lecture (réponse, délai, fil remplacé), la lecture réelle sous Windows
// (le processus lu est bien celui de la fenêtre au premier plan), et le branchement dans la télécommande.

import { test } from 'node:test';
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
  foregroundWindow(): { pid: number } | undefined;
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

test('Windows : UI Automation lit le champ du programme qui a le clavier', { skip: process.platform !== 'win32' }, () => {
  // Les indices de la table d'IUIAutomation sont justes si le processus de l'élément qui a le clavier
  // est celui de la fenêtre au premier plan (quelques essais : le premier plan peut changer entre deux lectures).
  let ok = false;
  let compared = false;
  let last = '';
  for (let i = 0; i < 5 && !ok; i++) {
    const fg = win.foregroundWindow();
    const el = win.focusedElement();
    const fg2 = win.foregroundWindow();
    last = JSON.stringify({ fg: fg?.pid, el, fg2: fg2?.pid });
    if (el) {
      assert.ok(el.controlType >= 50000 && el.controlType < 50100, `type de contrôle UIA : ${last}`);
      assert.equal(typeof el.isPassword, 'boolean');
    }
    if (!fg || !el || fg.pid !== fg2?.pid) continue;
    compared = true;
    ok = el.pid === fg.pid;
  }
  // Rien à comparer : bureau sans élément focalisé (session de service), ou sans fenêtre au premier plan
  // (session verrouillée, bureau vide) ; Windows rend alors un élément d'un autre processus que personne ne voit.
  if (!compared) return;
  assert.ok(ok, `le processus de l'élément focalisé est celui du premier plan : ${last}`);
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
