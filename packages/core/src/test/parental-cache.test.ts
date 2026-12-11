// Contrôle parental et dossiers de cache (app\src\parental-media.ts). Les images tirées des .vpx et des
// .directb2s, les vignettes et les musiques des ROM de toutes les tables partagent quelques dossiers :
// le verrou n'y laisse lire qu'un fichier rattaché à une table autorisée.
//
// Incident (05/12/2026) : le schéma des objectifs du guide du jeu s'affichait sans l'image du plateau.
// Les Règles et « Médias du jeu » sortaient les images dans le cache sans les rattacher à leur table,
// et le verrou parental les refusait (403 « accès refusé » au journal).

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import type { TableEntry } from '..';
import { REPO_ROOT } from './i18n-scan';

const { createParentalMedia } = require(path.join(REPO_ROOT, 'app', 'dist', 'parental-media.js')) as {
  createParentalMedia(ctx: {
    enabled(): boolean;
    damaged(): boolean;
    tables(): readonly TableEntry[];
    allowed(table: TableEntry, remote: boolean): boolean;
    sharedDirs(): (string | undefined)[];
  }): { remember(table: TableEntry, file: string): void; mayRead(file: string, remote?: boolean): boolean };
};

const cache = path.join(os.tmpdir(), 'cyber-pinball-cache');
const table = (name: string) => ({ id: `${name}/${name}.vpx`, folder: path.join(os.tmpdir(), name) }) as TableEntry;
const libre = table('libre');
const verrouillee = table('verrouillee');

function media(enabled = true) {
  return createParentalMedia({ enabled: () => enabled, damaged: () => false, tables: () => [libre, verrouillee], allowed: (t) => t === libre, sharedDirs: () => [cache, undefined] });
}

test('cache : une image n’est lue que rattachée à une table autorisée', () => {
  const m = media();
  const plateau = path.join(cache, 'vpx-1-playfield0.png');
  assert.equal(m.mayRead(plateau), false);
  m.remember(libre, plateau);
  assert.equal(m.mayRead(plateau), true);
  const autre = path.join(cache, 'vpx-2-playfield0.png');
  m.remember(verrouillee, autre);
  assert.equal(m.mayRead(autre), false);
  assert.equal(media(false).mayRead(autre), true);
});

test('cache : tout module qui sort une image d’une table la rattache à elle', () => {
  const src = path.join(REPO_ROOT, 'app', 'src');
  // frontend.ts déclare les dossiers communs ; fulldmd.ts regarde seulement si le .directb2s a un DMD.
  const sansAffichage = new Set(['frontend.ts', 'fulldmd.ts', 'dmd-masque-fond.ts']); // dmd-masque-fond.ts lit seulement les afficheurs du .directb2s
  const oublis = fs
    .readdirSync(src)
    .filter((name) => name.endsWith('.ts') && !sansAffichage.has(name))
    .filter((name) => {
      const code = fs.readFileSync(path.join(src, name), 'utf8');
      return /\bb2sCacheDir\(/.test(code) && !/\bownMedia\b/.test(code);
    });
  assert.deepEqual(oublis, [], 'fichiers du cache montrés sans ownMedia : le verrou parental les refusera');
});
