// Les erreurs système de Node (« ENOSPC: no space left on device, write '…' ») ne se montrent jamais telles quelles :
// le 14/12/2026, « Reprendre l'import » affichait « Raison : ENOSPC: no space left on device, write » en anglais, sans
// dire quoi faire. Invariants : aucune raison affichée ne commence par un code `E[A-Z]+:` (en français comme en
// anglais, pour tout code, connu ou non) ; le journal garde le code brut, seul l'affichage le traduit ; un code
// inconnu garde son texte d'origine en détail.

import assert from 'node:assert/strict';
import * as path from 'node:path';
import { test } from 'node:test';
import { fileErrorText, systemErrorReason } from '../fileerror';
import { setLanguage } from '../i18n';
import { REPO_ROOT } from './i18n-scan';

const CODE_AT_START = /^\s*E[A-Z0-9]+:/;
const KNOWN = ['ENOSPC', 'EACCES', 'EPERM', 'EBUSY', 'ENOENT', 'EIO', 'EXDEV'];
const UNKNOWN = ['EMFILE', 'ENOTEMPTY', 'ETIMEDOUT'];

function nodeError(code: string, text: string, file?: string): Error {
  return Object.assign(new Error(`${code}: ${text}${file ? `, write '${file}'` : ''}`), { code, ...(file ? { path: file } : {}) });
}

test('aucune raison affichée ne commence par un code d’erreur de Node, en français comme en anglais', () => {
  for (const language of ['fr', 'en'] as const) {
    setLanguage(language);
    try {
      for (const code of [...KNOWN, ...UNKNOWN]) {
        for (const input of [nodeError(code, 'some node text', 'D:\\Tables\\Batman.vpx'), `${code}: some node text, write 'D:\\x'`, nodeError(code, 'some node text')]) {
          const reason = systemErrorReason(input);
          assert.doesNotMatch(reason, CODE_AT_START, `${language} ${code} : ${reason}`);
          assert.doesNotMatch(fileErrorText(input), CODE_AT_START, `${language} ${code} : fileErrorText`);
        }
      }
    } finally {
      setLanguage('fr');
    }
  }
});

test('chaque code connu a sa phrase, sans le texte anglais de Node', () => {
  setLanguage('fr');
  const seen = new Set<string>();
  for (const code of KNOWN) {
    const reason = systemErrorReason(nodeError(code, 'no space left on device', 'D:\\Tables\\a.vpx'));
    assert.doesNotMatch(reason, /no space left|no such file|operation not permitted/i, `${code} : ${reason}`);
    seen.add(reason);
  }
  assert.ok(seen.size >= 6, 'les codes connus ne se confondent pas tous');
  assert.match(systemErrorReason(nodeError('ENOSPC', 'no space left on device', 'D:\\Tables\\a.vpx')), /disque D: est plein/);
  assert.match(systemErrorReason(nodeError('ENOSPC', 'no space left on device, write')), /disque est plein/);
});

test('un code inconnu garde son texte d’origine en détail, un texte sans code reste tel quel', () => {
  setLanguage('fr');
  const reason = systemErrorReason(nodeError('EMFILE', 'too many open files'));
  assert.match(reason, /EMFILE/);
  assert.match(reason, /too many open files/);
  assert.equal(systemErrorReason(new Error('Une raison sans code')), 'Une raison sans code');
});

test('la traduction anglaise existe pour chaque phrase', () => {
  setLanguage('en');
  try {
    for (const code of KNOWN) {
      const reason = systemErrorReason(nodeError(code, 'x', 'D:\\a.vpx'));
      assert.doesNotMatch(reason, /[éèàêç]| est | ou /, `${code} non traduit : ${reason}`);
    }
    assert.doesNotMatch(systemErrorReason(nodeError('EMFILE', 'too many open files')), /Erreur du système/);
  } finally {
    setLanguage('fr');
  }
});

test('« Reprendre l’import » traduit la raison gardée brute dans le journal (le journal, lui, garde le code : import-reprenable.test)', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { pendingImportRows } = require(path.join(REPO_ROOT, 'app', 'dist', 'import-reprise.js')) as { pendingImportRows: (p: unknown) => Array<{ text: string }> };
  const pending = { tables: 3, tablesDone: 1, bytes: 0, error: "ENOSPC: no space left on device, write 'D:\\Tables\\Batman.vpx'" };
  setLanguage('fr');
  const shown = pendingImportRows(pending).map((r) => r.text).join('\n');
  assert.match(shown, /Raison : Le disque D: est plein/);
  assert.doesNotMatch(shown, /ENOSPC|no space left/);
  setLanguage('en');
  try {
    const en = pendingImportRows(pending).map((r) => r.text).join('\n');
    assert.match(en, /Reason: The D: drive is full/);
    assert.doesNotMatch(en, /ENOSPC/);
  } finally {
    setLanguage('fr');
  }
});
