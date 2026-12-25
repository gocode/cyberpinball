// Aucun test ne fabrique de vidéo pendant qu'il tourne (video-essai.ts dit pourquoi).

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';
import { REPO_ROOT } from './i18n-scan';
import { VIDEO_ESSAI } from './video-essai';

test('bancs Chromium : la vidéo d’essai est un fichier versionné, aucun test ne l’enregistre en direct', () => {
  const dir = path.join(REPO_ROOT, 'packages/core/src/test');
  const live = fs.readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((f) => f.endsWith('.ts') && path.basename(f) !== 'video-essai-garde.test.ts')
    .filter((f) => /new\s+MediaRecorder\s*\(/.test(fs.readFileSync(path.join(dir, f), 'utf8')));
  assert.deepEqual(live, [], 'utiliser VIDEO_ESSAI (video-essai.ts) : un enregistrement en direct dépend de la charge du poste');
  assert.ok(fs.statSync(VIDEO_ESSAI).size > 64 * 1024, 'vidéo d’essai absente ou vide');
});
