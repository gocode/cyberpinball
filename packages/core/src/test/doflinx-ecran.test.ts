// L'écran « DOFLinx » (app/src/doflinx-ui.ts) : proposé seulement à une borne qui a de quoi s'en servir, jamais
// rien dans le dossier d'un jeu sans l'appui du joueur, et le DOFLinx qu'il a installé lui-même jamais géré.
// Menu chargé depuis app/dist, hôte simulé, jeux et DOFLinx dans un dossier d'essai.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import type { DofSetup } from '../dof';
import { checkDofLinx, dofLinxTriggerFile, type DofLinxGame } from '../doflinx';
import { setLanguage } from '../i18n';
import { REPO_ROOT } from './i18n-scan';

setLanguage('fr');

interface Row {
  text: string;
  detail?: string;
  tone?: string;
}
interface Built {
  sections: { title?: string; rows: Row[] }[];
  actions: { label: string; key?: string; run(): void }[];
  back(): void;
}
interface Ui {
  offered(): boolean;
  rows(game: DofLinxGame, dir: string | undefined): Row[];
  action(back: () => void): { run(): void } | undefined;
  open(back: () => void): void;
}

const { createDofLinxUi } = require(path.join(REPO_ROOT, 'app', 'dist', 'doflinx-ui.js')) as { createDofLinxUi(host: object): Ui };

const write = (file: string, text: string) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
};

/** Une borne d'essai. `installed` : par Cyber Pinball, par le joueur, ou pas du tout. */
function bench(opts: { installed?: 'nous' | 'joueur'; controllers?: string[]; cabinet?: boolean; install?: () => Promise<string>; wrongDll?: string } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-doflinx-ecran-'));
  const ours = path.join(root, 'tools', 'DOFLinx');
  const dir = opts.installed === 'joueur' ? path.join(root, 'DOFLinx') : ours;
  const games = (['pinballfx', 'pinballfxmidnight'] as const).map((game) => ({ game, name: game === 'pinballfx' ? 'Pinball FX' : 'Pinball FX Midnight', dir: path.join(root, 'jeux', game) }));
  for (const g of games) fs.mkdirSync(path.dirname(dofLinxTriggerFile(g.game, g.dir)!), { recursive: true });
  let present = Boolean(opts.installed);
  if (present) {
    write(path.join(dir, 'DOFLinx.exe'), '');
    write(path.join(dir, 'DOFLinxTrigger.dll'), 'dll 10.13');
    write(path.join(dir, 'config', 'DOFLinx.INI'), 'PROCESSES=PinballFX-Win64-Shipping\r\nPROCESSES_LINX=PinballM-Win64-Shipping\r\n');
  }
  let shown: (() => Built) | undefined;
  let kept = new Map<string, unknown>();
  let uninstalled = 0;
  const ui = createDofLinxUi({
    openCustom: (build: () => Built) => {
      if (build !== shown) kept = new Map();
      shown = build;
    },
    kept: (key: string, read: () => unknown) => {
      if (!kept.has(key)) kept.set(key, read());
      return kept.get(key);
    },
    tool: {
      dir: () => ours,
      installed: () => (present && opts.installed !== 'joueur' ? { version: '10.13', asset: 'a', sha256: 'b', installed: '' } : undefined),
      install: opts.install ?? (async () => 'installed'),
      uninstall: () => {
        uninstalled++;
        present = false;
      },
      refresh: () => undefined,
    },
    games: () => games,
    setup: () => (opts.cabinet ? ({ ini: [], cabinet: {} } as unknown as DofSetup) : undefined),
    controllers: () => opts.controllers ?? [],
    state: (game: DofLinxGame, gameDir: string | undefined) => {
      if (!present) return undefined;
      const check = checkDofLinx(dir, game, gameDir);
      const wrong = opts.wrongDll ? { problems: ['wrong-bits' as const, ...check.problems], wrongDll: { path: opts.wrongDll, kind: 'x86' as const, bits: 64 as const } } : {};
      return { ...check, ...wrong, running: false };
    },
  });
  const screen = () => shown!();
  const press = (key: string) => {
    const action = screen().actions.find((a) => a.key === key);
    assert.ok(action, `action ${key} absente : ${screen().actions.map((a) => a.key).join(', ')}`);
    action.run();
  };
  return {
    ui,
    games,
    dll: (i: number) => dofLinxTriggerFile(games[i]!.game, games[i]!.dir)!,
    screen,
    press,
    keys: () => screen().actions.map((a) => a.key),
    texts: () => screen().sections.flatMap((s) => s.rows).map((r) => `${r.text} | ${r.detail ?? ''}`),
    uninstalled: () => uninstalled,
    clean: () => fs.rmSync(root, { recursive: true, force: true }),
  };
}

test('proposé à une borne qui a un contrôleur, une configuration DOF ou DOFLinx ; aux autres, rien', () => {
  const without = bench();
  const all = [without, bench({ controllers: ['Pinscape'] }), bench({ cabinet: true }), bench({ installed: 'joueur' })];
  try {
    assert.equal(without.ui.offered(), false);
    assert.deepEqual(without.ui.rows('pinballfx', undefined), []);
    assert.equal(without.ui.action(() => undefined), undefined);
    for (const b of all.slice(1)) {
      assert.equal(b.ui.offered(), true);
      assert.equal(b.ui.rows('pinballfx', b.games[0]!.dir).length, 1);
    }
  } finally {
    for (const b of all) b.clean();
  }
});

test('ouvrir l’écran ne copie rien ; « Activer » copie pour ce jeu seulement, « Désactiver » retire', () => {
  const b = bench({ installed: 'nous', controllers: ['Pinscape'] });
  try {
    b.ui.open(() => undefined);
    assert.deepEqual(b.keys(), ['doflinx:on:pinballfx', 'doflinx:on:pinballfxmidnight', 'doflinx:update', 'doflinx:uninstall', 'back']);
    assert.ok(!fs.existsSync(b.dll(0)) && !fs.existsSync(b.dll(1)), 'rien sans l’appui du joueur');
    b.press('doflinx:on:pinballfx');
    assert.equal(fs.readFileSync(b.dll(0), 'utf8'), 'dll 10.13');
    assert.ok(!fs.existsSync(b.dll(1)), 'l’autre jeu n’est pas touché');
    assert.ok(b.keys().includes('doflinx:off:pinballfx'), 'l’écran suit aussitôt');
    assert.ok(b.texts().some((x) => x.includes('Réglages > Cabinet')), 'le réglage à faire dans le jeu est dit');
    b.press('doflinx:off:pinballfx');
    assert.ok(!fs.existsSync(b.dll(0)));
    assert.ok(b.keys().includes('doflinx:on:pinballfx'));
  } finally {
    b.clean();
  }
});

test('jeu activé mais DOFLinx coupé dans ses réglages : dit, et « Activer » le rallume', () => {
  const b = bench({ installed: 'nous', controllers: ['Pinscape'] });
  try {
    const setting = path.join(b.games[0]!.dir, 'PinballFX', 'Mods', 'Cabinet', 'DOFLinxSettings.ini');
    write(setting, '[DOFLinx]\r\nIsEnabled=False\r\n\r\n');
    write(b.dll(0), 'dll 10.13');
    b.ui.open(() => undefined);
    assert.match(b.ui.rows('pinballfx', b.games[0]!.dir)[0]!.detail!, /coupé dans les réglages du jeu/);
    assert.ok(b.keys().includes('doflinx:on:pinballfx') && b.keys().includes('doflinx:off:pinballfx'));
    assert.match(fs.readFileSync(setting, 'utf8'), /IsEnabled=False/, 'rien sans l’appui du joueur');
    b.press('doflinx:on:pinballfx');
    assert.match(fs.readFileSync(setting, 'utf8'), /IsEnabled=True/);
    assert.ok(!b.keys().includes('doflinx:on:pinballfx'));
    assert.ok(b.texts().some((x) => x.includes('Activé, dans le jeu aussi')) && !b.texts().some((x) => x.includes('Reste à faire')));
    b.press('doflinx:off:pinballfx');
    assert.match(fs.readFileSync(setting, 'utf8'), /IsEnabled=False/, 'désactivé : le jeu est comme avant');
  } finally {
    b.clean();
  }
});

test('le DOFLinx du joueur : ni mise à jour, ni désinstallation proposées', () => {
  const b = bench({ installed: 'joueur', controllers: ['Pinscape'] });
  try {
    b.ui.open(() => undefined);
    assert.deepEqual(b.keys(), ['doflinx:on:pinballfx', 'doflinx:on:pinballfxmidnight', 'back']);
    assert.ok(b.texts().some((x) => x.includes('installé par toi')));
  } finally {
    b.clean();
  }
});

test('« Désinstaller » demande confirmation, « Annuler » d’abord', () => {
  const b = bench({ installed: 'nous', controllers: ['Pinscape'] });
  try {
    b.ui.open(() => undefined);
    b.press('doflinx:uninstall');
    assert.deepEqual(b.keys(), ['doflinx:keep', 'doflinx:uninstall-go']);
    b.press('doflinx:keep');
    assert.equal(b.uninstalled(), 0);
    b.press('doflinx:uninstall');
    b.press('doflinx:uninstall-go');
    assert.equal(b.uninstalled(), 1);
    assert.deepEqual(b.keys(), ['doflinx:install', 'back']);
  } finally {
    b.clean();
  }
});

test('installation en échec : la raison est dite, et on peut recommencer', async () => {
  const b = bench({ controllers: ['Pinscape'], install: async () => { throw new Error('réseau coupé'); } });
  try {
    b.ui.open(() => undefined);
    b.press('doflinx:install');
    await new Promise((resolve) => setImmediate(resolve));
    assert.ok(b.texts().some((x) => x.includes('réseau coupé')), b.texts().join('\n'));
    assert.ok(b.keys().includes('doflinx:install'));
  } finally {
    b.clean();
  }
});

test('DOF 32 bits que DOFLinx ne peut pas éviter : dit sur sa ligne, sur la borne et pour le jeu', () => {
  const b = bench({ installed: 'nous', controllers: ['Pinscape'], wrongDll: 'C:\\DirectOutput\\DirectOutput.dll' });
  try {
    b.ui.open(() => undefined);
    const rows = b.screen().sections.flatMap((s) => s.rows);
    assert.equal(rows[0]!.tone, 'warning');
    assert.match(rows[0]!.detail!, /il afficherait une erreur/);
    assert.ok(!b.texts().some((x) => x.includes('rien d’autre à installer')), b.texts().join('\n'));
    assert.match(b.ui.rows('pinballfx', b.games[0]!.dir)[0]!.detail!, /32 bits/);
  } finally {
    b.clean();
  }
});
