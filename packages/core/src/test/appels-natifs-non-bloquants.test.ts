// 20/12/2026, borne : le processus principal restait figé 254 s pendant le chargement d'une table UnSpike en VPX 10.9,
// libéré à la mort de VPX. Un appel Windows synchrone vers la fenêtre d'un autre processus (ShowWindow, SetForegroundWindow,
// AttachThreadInput…) attend que son fil lise ses messages. Invariant : dans windows.ts, ShowWindow n'est appelé qu'en
// asynchrone, et la prise du premier plan sonde d'abord la réponse des fenêtres concernées.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';
import { REPO_ROOT } from './i18n-scan';

const source = fs.readFileSync(path.join(REPO_ROOT, 'packages', 'win-displays', 'src', 'windows.ts'), 'utf8');

test('aucun ShowWindow synchrone vers une fenêtre d\'un autre processus', () => {
  const calls = source.split(/\r?\n/).filter((l) => /\.ShowWindow\(/.test(l));
  assert.deepEqual(calls, [], 'utiliser ShowWindowAsync : ' + calls.join(' | '));
});

test('bringToFront sonde la réponse de la cible et du premier plan avant tout appel bloquant', () => {
  const body = source.slice(source.indexOf('export function bringToFront('));
  const probe = body.indexOf('respondsInTime(target.hwnd)');
  const first = Math.min(...['SetForegroundWindow(', 'AttachThreadInput(', 'BringWindowToTop('].map((n) => body.indexOf('w.' + n)));
  assert.ok(probe > 0 && probe < first, 'la sonde précède SetForegroundWindow / AttachThreadInput / BringWindowToTop');
  assert.match(body.slice(0, first), /respondsInTime\(front\)/, 'le premier plan actuel est sondé aussi');
});
