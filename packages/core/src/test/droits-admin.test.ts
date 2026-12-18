// Jeux qui exigent les droits d'administrateur (packages/core/src/droits-admin.ts) : un lancement refusé par
// Windows (spawn EACCES) est dit pour ce qu'il est, jamais pris pour un problème de Steam ou de mode borne ;
// l'exécutable réglé « en administrateur » est reconnu avant la première partie ; un dossier où Windows
// refuse d'écrire n'est pas réessayé sans fin (rapport du 17/12/2026, Pinball FX3 dans Program Files).
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { adminRefusalMessage, adminWarningFor, compatRunsAsAdmin, exeRequiresAdmin, isElevationRefusal } from '..';
import { REPO_ROOT } from './i18n-scan';

const errno = (code: string): NodeJS.ErrnoException => Object.assign(new Error(`spawn x.exe ${code}`), { code });

test('refus d’élévation : EACCES et EPERM, pas les autres erreurs', () => {
  assert.equal(isElevationRefusal(errno('EACCES')), true);
  assert.equal(isElevationRefusal(errno('EPERM')), true);
  assert.equal(isElevationRefusal(errno('ENOENT')), false);
  assert.equal(isElevationRefusal(new Error('autre')), false);
  assert.equal(isElevationRefusal(undefined), false);
});

test('message : droits d’administrateur, pas Steam ni mode borne ; jamais d’élévation demandée', () => {
  const text = adminRefusalMessage('Pinball FX3');
  assert.match(text, /administrateur/);
  assert.match(text, /Compatibilité/);
  assert.match(text, /Program Files/);
  assert.doesNotMatch(text, /Steam|mode borne/);
});

test('compatibilité Windows : RUNASADMIN sous HKCU ou HKLM (AppCompatFlags\\Layers)', () => {
  const exe = 'C:\\Program Files (x86)\\Jeu\\Jeu.exe';
  const reg = (hive: string, value: string) => (key: string, file: string) => (key.startsWith(hive) && file === exe ? `${key}\n    ${file}    REG_SZ    ${value}\n` : undefined);
  assert.equal(compatRunsAsAdmin(exe, reg('HKCU', '~ RUNASADMIN')), true);
  assert.equal(compatRunsAsAdmin(exe, reg('HKLM', '~ WIN7RTM RUNASADMIN')), true);
  assert.equal(compatRunsAsAdmin(exe, reg('HKCU', '~ WIN7RTM HIGHDPIAWARE')), false);
  assert.equal(compatRunsAsAdmin(exe, () => undefined), false);
});

test('avertissement au choix du dossier : seulement si l’exécutable exige l’administrateur', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-admin-'));
  const exe = path.join(dir, 'Jeu.exe');
  fs.writeFileSync(exe, 'MZ');
  assert.equal(exeRequiresAdmin(exe, () => undefined), false);
  assert.equal(adminWarningFor(exe, 'Pinball FX3', () => undefined), '');
  const flagged = (_key: string, file: string) => (file === exe ? '~ RUNASADMIN' : undefined);
  assert.equal(exeRequiresAdmin(exe, flagged), true);
  assert.match(adminWarningFor(exe, 'Pinball FX3', flagged), /administrateur/);
  // Manifeste exigeant l'élévation, à côté de l'exécutable.
  fs.writeFileSync(`${exe}.manifest`, '<requestedExecutionLevel level="requireAdministrator" uiAccess="false"/>');
  assert.equal(exeRequiresAdmin(exe, () => undefined), true);
});

interface LauncherModule {
  launchPinballFx(opts: { command: { file: string; args: string[] }; system: unknown; timeoutMs?: number }): { done: Promise<{ ok: boolean; failure?: string; message?: string }> };
}
const launcher = require(path.join(REPO_ROOT, 'app', 'dist', 'pinballfx-launcher.js')) as LauncherModule;

function systemRefusing(mode: 'throw' | 'event') {
  return {
    launch() {
      if (mode === 'throw') throw errno('EACCES');
      return { pid: undefined, on: (event: string, cb: (e: Error) => void) => event === 'error' && queueMicrotask(() => cb(errno('EACCES'))) };
    },
    windows: () => [],
    alive: () => false,
    kill: () => undefined,
    close: () => undefined,
    front: () => undefined,
    foregroundPid: () => undefined,
    now: () => 0,
  };
}

for (const mode of ['throw', 'event'] as const) {
  test(`Pinball FX / FX3 / Midnight / Future Pinball par exécutable : spawn EACCES (${mode}) → échec « admin »`, async () => {
    const game = launcher.launchPinballFx({ command: { file: 'C:\\Jeu\\Pinball FX3.exe', args: [] }, system: systemRefusing(mode), timeoutMs: 1000 });
    const result = await game.done;
    assert.equal(result.ok, false);
    assert.equal(result.failure, 'admin');
    assert.match(result.message ?? '', /administrateur/);
    assert.doesNotMatch(result.message ?? '', /Steam|mode borne|EACCES/);
  });
}

test('VPX : spawn EACCES est un échec « admin » (même reconnaissance que les autres jeux)', () => {
  const source = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'launcher.ts'), 'utf8');
  assert.match(source, /failure = isElevationRefusal\(error\) \? 'admin' : 'spawn'/);
  const games = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'jeux-lancement.ts'), 'utf8');
  assert.match(games, /isElevationRefusal\(error\) \? 'admin'/);
});

interface BackglassModule {
  installPinballFx3Backglasses(install: { tablesDir: string }, opts: { workDir: string; fetch: typeof fetch }): Promise<{ placed: string[]; failed: { target: string }[]; denied?: boolean }>;
  forgetDeniedBackglassDirs(): void;
}

test('frontons : un refus d’écriture de Windows (EPERM) arrête le lot et n’est plus réessayé avant le prochain démarrage', async () => {
  const app = require(path.join(REPO_ROOT, 'app', 'dist', 'pinballfx3-backglass.js')) as BackglassModule;
  app.forgetDeniedBackglassDirs();
  const bytes = Buffer.from('ABCD');
  const { createHash } = require('node:crypto') as typeof import('node:crypto');
  const md5 = createHash('md5').update(bytes).digest('hex');
  const meta = { files: ['Archer', 'Atlantis', 'Aliens'].map((n) => ({ name: `FX3 Backglass art/${n}.png`, size: '4', md5 })) };
  let asked = 0;
  const fakeFetch = (async (url: string | URL) => {
    asked++;
    return String(url).endsWith('/metadata/FX3_202201') ? new Response(JSON.stringify(meta), { status: 200 }) : new Response(bytes, { status: 200 });
  }) as typeof fetch;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-fx3-eperm-'));
  for (const n of ['Archer', 'Atlantis', 'Aliens']) fs.writeFileSync(path.join(dir, `${n}.pxp`), 'x');
  const workDir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-fx3-work-')), 'parts');
  // Le module réel (pas l'enveloppe de l'import) : c'est lui que le code testé appelle.
  const realFs = require('node:fs') as { copyFileSync: typeof fs.copyFileSync };
  const original = realFs.copyFileSync;
  let copies = 0;
  realFs.copyFileSync = (...args: Parameters<typeof fs.copyFileSync>) => {
    copies++;
    if (String(args[1]).startsWith(dir)) throw errno('EPERM');
    return original(...args);
  };
  try {
    const first = await app.installPinballFx3Backglasses({ tablesDir: dir }, { workDir, fetch: fakeFetch });
    assert.equal(first.denied, true);
    assert.deepEqual(first.placed, []);
    assert.equal(first.failed.length, 1, 'arrêté au premier refus : pas une tentative par table');
    assert.equal(copies, 1);
    asked = 0;
    const second = await app.installPinballFx3Backglasses({ tablesDir: dir }, { workDir, fetch: fakeFetch });
    assert.equal(second.denied, true);
    assert.equal(asked, 0, 'rien n’est retéléchargé ni réessayé');
    assert.equal(copies, 1);
  } finally {
    realFs.copyFileSync = original;
    app.forgetDeniedBackglassDirs();
  }
});

test('dossier choisi à la main : ni fronton déposé dans le dossier du jeu, ni « jamais ouvert sur ce PC »', () => {
  const source = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'frontend.ts'), 'utf8');
  assert.match(source, /fx3 && fx3\.store !== 'folder' && table\.pinballFx3Table !== undefined && !firstRunSeen/, 'écran de première ouverture : jamais pour un dossier choisi');
  assert.match(source, /fx3 && fx3\.store !== 'folder' && table\.pinballFx3Table !== undefined && loc\.root/, 'fronton de la partie : rien d’écrit dans un dossier choisi');
  assert.match(source, /simulated === undefined && fx3 && fx3\.store !== 'folder'\) \{\s*void fetchAllPinballFx3Backglasses/, 'frontons groupés : rien d’écrit dans un dossier choisi');
});
