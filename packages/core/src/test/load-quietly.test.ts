// Navigations du navigateur intégré qui plantaient l'application (rapports du 28/11/2026) :
// « Object has been destroyed » (vue fermée avant le chargement), ERR_NAME_NOT_RESOLVED et
// ERR_FAILED (pas de réseau) laissés en promesses rejetées sans traitement.
// Invariant : aucune navigation de app/src ne laisse son échec sans traitement ; loadQuietly
// ne lève jamais et ne touche pas une vue détruite.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';

const APP = path.join(__dirname, '..', '..', '..', '..', 'app');

test('chaque loadURL de app/src traite son échec (loadQuietly, .catch ou await)', () => {
  const dir = path.join(APP, 'src');
  const bad: string[] = [];
  for (const name of fs.readdirSync(dir).filter((f) => f.endsWith('.ts') && f !== 'load-quietly.ts')) {
    fs.readFileSync(path.join(dir, name), 'utf8')
      .split(/\r?\n/)
      .forEach((line, i) => {
        if (!/\.loadURL\(/.test(line)) return;
        if (/\.loadURL\([^;]*\)\s*\.catch\(|\bawait\s+[\w.]*\.loadURL\(/.test(line)) return;
        bad.push(`${name}:${i + 1} ${line.trim()}`);
      });
  }
  assert.deepEqual(bad, [], 'Navigation sans traitement de l’échec : passer par loadQuietly (load-quietly.ts)');
});

test('loadQuietly : vue détruite laissée tranquille, échecs avalés', async () => {
  type Loadable = { isDestroyed(): boolean; loadURL(url: string): Promise<void> };
  const { loadQuietly } = require(path.join(APP, 'dist', 'load-quietly.js')) as { loadQuietly: (target: Loadable, url: string) => void };
  const warn = console.warn;
  const notes: string[] = [];
  console.warn = (m: string) => notes.push(m);
  try {
    let calls = 0;
    loadQuietly({ isDestroyed: () => true, loadURL: () => (calls++, Promise.resolve()) }, 'https://example.com/');
    assert.equal(calls, 0);

    // Levée immédiate (objet détruit entre le test et l'appel).
    loadQuietly({ isDestroyed: () => false, loadURL: () => { throw new TypeError('Object has been destroyed'); } }, 'https://example.com/');

    const rejected = (message: string) => ({ isDestroyed: () => false, loadURL: () => Promise.reject(new Error(message)) });
    loadQuietly(rejected("ERR_NAME_NOT_RESOLVED (-105) loading 'https://example.com/page?secret=1'"), 'https://example.com/page?secret=1');
    loadQuietly(rejected("ERR_ABORTED (-3) loading 'https://example.com/'"), 'https://example.com/');
    await new Promise((resolve) => setImmediate(resolve));

    assert.equal(notes.length, 2, notes.join('\n'));
    assert.ok(notes.every((n) => !n.includes('secret')), 'seul l’hôte va au journal');
    assert.ok(notes.some((n) => n.includes('ERR_NAME_NOT_RESOLVED') && n.includes('example.com')));
  } finally {
    console.warn = warn;
  }
});
