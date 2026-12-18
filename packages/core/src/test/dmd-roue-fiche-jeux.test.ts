// « DMD sur la roue » de la fiche (Gérer la table…) : le DMD de la roue est celui de Cyber Pinball (titre,
// records, points sur le média FullDMD), dessiné pour toute table, VPX ou non. La ligne ne se grise donc
// jamais (signalé le 18/12/2026 : « Tables VPX seulement : Future Pinball ne donne pas son DMD » sur une table
// de Future Pinball dont la roue montrait pourtant ce DMD). Invariant : sur la fiche d'une table de Future
// Pinball, de Pinball FX ou de VPX, la ligne s'ouvre et dit la place du DMD ; elle ne porte aucune raison.
// Les autres lignes qui ne s'appliquent pas à un jeu restent grisées avec la leur (ici : « Diagnostiquer et réparer »).

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { describeTableFile, type TableEntry } from '../tables';
import { fakeLibraryHost } from './doublures';
import { REPO_ROOT } from './i18n-scan';
import { runElectron } from './electron-run';
import { removeTempDir } from './temp-dir';

interface Row {
  label: string;
  detail?: string;
  tone?: string;
}
interface Library {
  openSheet(table: TableEntry): void;
  handleKey(input: { code: string; type: 'keyDown'; isAutoRepeat: boolean }, fromPhone?: boolean): boolean;
  view(): { heading: string; cursor: number; actions: Row[] } | undefined;
}
function libraryFactory() {
  return require(path.join(REPO_ROOT, 'app/dist/library.js')) as { createLibrary(host: unknown): Library };
}

const DETAIL = 'Place automatique, affiché · le DMD en partie se règle à part';

function manageRows(game: 'fpt' | 'pinballfx' | 'vpx'): { dmd: Row | undefined; doctor: Row | undefined; opened: string[] } {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-dmd-roue-'));
  try {
    const file = path.join(root, 'Demo.' + game);
    fs.writeFileSync(file, game === 'pinballfx' ? '{"PinballFX":{"Table":108}}' : '{}');
    const table = describeTableFile(root, file);
    const opened: string[] = [];
    const keys = { previous: ['ArrowLeft'], next: ['ArrowRight'], confirm: ['Enter'], exit: ['Escape'] };
    const library = libraryFactory().createLibrary(
      fakeLibraryHost({
        root,
        dataDir: root,
        tables: () => [table],
        keys: () => keys,
        menuDmd: { detail: () => DETAIL, open: (entry: TableEntry) => opened.push(entry.id) },
      }),
    );
    library.openSheet(table);
    const view = () => library.view()!;
    for (let at = 0; at < view().actions.length && view().actions[view().cursor]?.label !== 'Gérer la table…'; at++) library.handleKey({ code: 'ArrowRight', type: 'keyDown', isAutoRepeat: false });
    assert.equal(view().actions[view().cursor]?.label, 'Gérer la table…', 'la fiche mène à « Gérer la table… »');
    library.handleKey({ code: 'Enter', type: 'keyDown', isAutoRepeat: false });
    assert.equal(view().heading, 'Gérer la table');
    const rows = view().actions;
    return { dmd: rows.find((r) => r.label === 'DMD sur la roue'), doctor: rows.find((r) => r.label === 'Diagnostiquer et réparer'), opened };
  } finally {
    removeTempDir(root);
  }
}

export function parcours(): void {
  for (const [game, name] of [['fpt', 'Future Pinball'], ['pinballfx', 'Pinball FX'], ['vpx', 'VPX']] as const) {
    const { dmd, doctor } = manageRows(game);
    assert.ok(dmd, `${name} : la ligne « DMD sur la roue » est sur la fiche`);
    assert.equal(dmd.detail, DETAIL, `${name} : la ligne dit la place du DMD, pas une raison`);
    assert.notEqual(dmd.tone, 'quiet', `${name} : la ligne n’est pas grisée`);
    if (game !== 'vpx') {
      // Témoin : ce qui ne s'applique vraiment pas à ces jeux reste grisé, avec sa raison.
      assert.equal(doctor?.tone, 'quiet', `${name} : « Diagnostiquer et réparer » reste grisé`);
      assert.match(doctor?.detail ?? '', /VPX|gère la table/);
    }
    console.log(`${name} : DMD sur la roue ouvert`);
  }
}

function electronPath(): string | undefined {
  try {
    return require(require.resolve('electron', { paths: [REPO_ROOT] })) as string;
  } catch {
    return undefined;
  }
}

if (process.versions.electron) {
  parcours();
} else {
  const electron = electronPath();
  test('fiche : « DMD sur la roue » ouvert pour Future Pinball, Pinball FX et VPX', { skip: process.platform !== 'win32' || !electron, timeout: 60_000 }, () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-dmd-roue-electron-'));
    try {
      const program = path.join(dir, 'bench.cjs');
      fs.writeFileSync(
        program,
        [
          'const { app } = require("electron");',
          'app.setPath("userData", ' + JSON.stringify(path.join(dir, 'chromium')) + ');',
          'try { require(' + JSON.stringify(__filename) + '); app.exit(0); }',
          'catch (error) { console.error(error); app.exit(1); }',
        ].join('\n'),
      );
      const env: NodeJS.ProcessEnv = { ...process.env, CYBERPINBALL_HORS_ECRAN: '1', CYBERPINBALL_RESEAU: 'off', CYBERPINBALL_HOME: dir, CYBERPINBALL_ROOT: dir };
      delete env.ELECTRON_RUN_AS_NODE;
      delete env.CYBERPINBALL_A_L_ECRAN;
      const result = runElectron(electron!, [program, '--user-data-dir=' + path.join(dir, 'chromium')], { dir, env, cwd: REPO_ROOT, timeout: 45_000 });
      const output = result.stdout + result.stderr;
      assert.equal(result.status, 0, output);
      assert.match(output, /Future Pinball : DMD sur la roue ouvert/);
      assert.match(output, /Pinball FX : DMD sur la roue ouvert/);
      assert.match(output, /VPX : DMD sur la roue ouvert/);
    } finally {
      removeTempDir(dir);
    }
  });
}
