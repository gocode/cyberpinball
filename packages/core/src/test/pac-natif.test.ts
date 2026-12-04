// Les colorisations .pac (plugin CyberPinballPac) : le banc natif (banc-pac.exe) et la copie du plugin dans VPX
// avec pin2color64.dll. Le banc est construit à la main (node scripts/vision3d.mjs) : sauté sinon. Son essai avec la
// vraie DLL demande aussi un .pac, jamais suivi par git : CYBERPINBALL_PAC_ESSAI (le fichier) et
// CYBERPINBALL_PAC_ROM (le nom de la ROM qu'il colorise).

import assert from 'node:assert/strict';
import { spawnSync, type SpawnSyncReturns } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { findGlobalDmdFolders, vpxFolderDefaults } from '../dmd';
import { nativeBench } from './banc-natif';
import { REPO_ROOT } from './i18n-scan';

test('plugin .pac : banc de la recherche du fichier (dossiers de la table puis global, priorités), s’il est construit', (t) => {
  const banc = nativeBench('banc-pac.exe');
  if ('skip' in banc) return t.skip(banc.skip);
  const run = spawnSync(banc.exe, [], { encoding: 'utf8', windowsHide: true });
  assert.equal(run.status, 0, run.stdout);
  assert.match(run.stdout, /tout va bien/);
  assert.doesNotMatch(run.stdout, /ECHEC/);
});

test('plugin .pac : colorisation avec le vrai pin2color64.dll, si un .pac d’essai est donné', (t) => {
  const banc = nativeBench('banc-pac.exe');
  if ('skip' in banc) return t.skip(banc.skip);
  const pac = process.env.CYBERPINBALL_PAC_ESSAI;
  const rom = process.env.CYBERPINBALL_PAC_ROM;
  if (!pac || !rom) return t.skip('aucun .pac d’essai (CYBERPINBALL_PAC_ESSAI, CYBERPINBALL_PAC_ROM)');
  const release = path.dirname(banc.exe);
  for (const dir of [release, path.join(release, 'vpx-10.9.0')]) {
    if (!fs.existsSync(path.join(dir, 'pin2color64.dll'))) return t.skip('pin2color64.dll absent à côté du plugin (scripts/pin2color.mjs)');
    // Chaque jeu de DLL a son banc, construit avec la même API de plugins.
    const run: SpawnSyncReturns<string> = spawnSync(path.join(dir, 'banc-pac.exe'), [path.join(dir, 'plugin-cyberpinballpac64.dll'), pac, rom], { encoding: 'utf8', windowsHide: true, timeout: 60_000 });
    assert.equal(run.status, 0, run.stdout);
    assert.match(run.stdout, /tout va bien/);
  }
});

test('plugin .pac : copié dans VPX avec pin2color64.dll, jamais sans lui', () => {
  type Spec = { folder: string; dll: string; cfg: string; extras?: readonly string[] };
  const { installVpxPlugin, PAC_PLUGIN } = require(path.join(REPO_ROOT, 'app', 'dist', 'vpx-plugins.js')) as {
    installVpxPlugin(spec: Spec, vpxDir: string, appDir: string, vpxVersion?: string): string;
    PAC_PLUGIN: Spec;
  };
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-pac-'));
  try {
    const app = path.join(root, 'app');
    const natif = path.join(app, 'natif', PAC_PLUGIN.folder);
    fs.mkdirSync(natif, { recursive: true });
    fs.writeFileSync(path.join(natif, 'plugin.cfg'), 'cfg');
    fs.writeFileSync(path.join(natif, PAC_PLUGIN.dll), 'dll');
    const vpx = path.join(root, 'vpx', '10.8.1-5436');
    assert.equal(installVpxPlugin(PAC_PLUGIN, vpx, app), 'missing');
    assert.ok(!fs.existsSync(path.join(vpx, 'plugins')));
    fs.writeFileSync(path.join(natif, 'pin2color64.dll'), 'pin2color');
    assert.equal(installVpxPlugin(PAC_PLUGIN, vpx, app), 'installed');
    const target = path.join(vpx, 'plugins', PAC_PLUGIN.folder);
    assert.deepEqual(fs.readdirSync(target).sort(), ['pin2color64.dll', 'plugin-cyberpinballpac64.dll', 'plugin.cfg']);
    assert.equal(installVpxPlugin(PAC_PLUGIN, vpx, app), 'up-to-date');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('un .pac dans le pinmame\\altcolor commun : VPX reçoit son dossier', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-pac-'));
  try {
    const altcolor = path.join(root, 'pinmame', 'altcolor');
    fs.mkdirSync(path.join(altcolor, 'mb_106b'), { recursive: true });
    fs.writeFileSync(path.join(altcolor, 'mb_106b', 'pin2dmd.pac'), '');
    const folders = findGlobalDmdFolders(root);
    assert.equal(folders.pac, altcolor);
    assert.ok(vpxFolderDefaults(folders).some((d) => d.section === 'Plugin.CyberPinballPac' && d.key === 'PacPath' && d.value === altcolor));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
