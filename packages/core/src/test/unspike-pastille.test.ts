// La pastille « mise à jour d'UnSpike » (app/src/unspike-update.js) : allumée si et seulement si une mise à
// jour est utile, éteinte une fois faite. Tant que la source est une bêta, elle n'est que pour qui a une carte
// SD plus récente que son UnSpike ; une version finale la donne à tout UnSpike plus ancien posé par Cyber
// Pinball. L'UnSpike du joueur ne l'a jamais. Le bouton de la page d'UnSpike reste visible dans tous les cas.

import { after, test } from 'node:test';
import * as assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { PINNED_CARDS, spikeCatalogue } from '..';
import { PINNED_ROMS_INI } from '../unspike-roms';

const APP = path.join(__dirname, '..', '..', '..', '..', 'app', 'dist');
/* eslint-disable @typescript-eslint/no-require-imports */
const U = require(path.join(APP, 'unspike-update.js'));
const M = require(path.join(APP, 'unspike-menu.js'));
const { UNSPIKE_SOURCE } = require(path.join(APP, 'unspike-install.js'));
/* eslint-enable @typescript-eslint/no-require-imports */

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-pastille-'));
after(() => fs.rmSync(root, { recursive: true, force: true }));
const write = (file: string, content: string | Buffer = '') => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
  return file;
};

/** Un catalogue d'avant Godzilla LE 1.17.0 : celui d'un UnSpike 1.1.0. */
const OLD_INI = ['; roms.ini - the SD card images this build knows', '[godzilla_le-1.16.0]', 'file=godzilla_le-1_16_0_spike2.Release.8G.sdcard.raw', 'size=7861174272', 'md5=e5a13f9507237eeb774a59ab64199931', 'game=godzilla_le', ''].join('\n');
const NEWER_FILE = 'godzilla_le-1_17_0_spike2.Release.8G.sdcard.raw';

test('la règle : bêta = seulement si une carte en a besoin ; version finale = tout UnSpike posé par Cyber Pinball plus ancien', () => {
  const old = { origin: 'installe' as const, version: '1.1.0' };
  const badge = (installed: { origin: 'installe' | 'repris'; version: string } | undefined, source: string, waiting: boolean) => U.updateBadge({ installed, source, cardWaiting: () => waiting });
  // Source en bêta.
  assert.equal(badge(old, '1.3.0-beta.2', false), false, 'bêta sans carte qui l’attend : aucune raison d’essayer');
  assert.equal(badge(old, '1.3.0-beta.2', true), true, 'bêta et une carte plus récente : la pastille');
  // Source finale.
  assert.equal(badge(old, '1.3.0', false), true, 'version finale : tout UnSpike plus ancien l’a, carte ou pas');
  assert.equal(badge({ origin: 'installe', version: '1.3.0' }, '1.3.0', true), false, 'à jour : rien');
  assert.equal(badge({ origin: 'installe', version: '1.3.0-beta.2' }, '1.3.0', false), true, 'une bêta installée passe à la finale');
  // Jamais celui du joueur, jamais sans UnSpike.
  assert.equal(badge({ origin: 'repris', version: '1.1.0' }, '1.3.0', true), false, 'l’UnSpike du joueur n’est pas touché par Cyber Pinball');
  assert.equal(badge(undefined, '1.3.0', true), false, 'pas d’UnSpike : « Installer », pas « mettre à jour »');
  // La lecture des dossiers ne se fait que pour une bêta.
  let looked = 0;
  U.updateBadge({ installed: old, source: '1.3.0', cardWaiting: () => (looked++, true) });
  assert.equal(looked, 0, 'une version finale ne lit aucun dossier');
});

test('versions d’UnSpike : une bêta précède sa version finale, et une bêta 10 suit la bêta 2', () => {
  const c = U.compareEngineVersions as (a: string, b: string) => number;
  assert.ok(c('1.3.0-beta.2', '1.3.0') < 0 && c('1.3.0', '1.3.0-beta.2') > 0, 'bêta avant finale');
  assert.ok(c('1.3.0-beta.1', '1.3.0-beta.2') < 0 && c('1.3.0-beta.10', '1.3.0-beta.2') > 0 && c('1.3.0-beta.2', '1.3.0-beta.2') === 0);
  assert.ok(c('1.1.0', '1.3.0-beta.2') < 0 && c('1.2.0', '1.1.0') > 0 && c('1.10.0', '1.9.0') > 0);
});

test('la carte qui attend : plus récente que l’UnSpike installé et lue par la version prévue ; jamais une carte connue ni inconnue de tous', () => {
  const dirs = { downloads: path.join(root, 'dl'), roms: path.join(root, 'roms') };
  fs.mkdirSync(dirs.downloads, { recursive: true });
  const installed = spikeCatalogue(undefined).cards.filter((c) => c.file !== NEWER_FILE); // l'ancien catalogue, sans la 1.17.0
  assert.ok(PINNED_CARDS.some((c) => c.file === NEWER_FILE), 'la version prévue connaît la 1.17.0');
  const waiting = () => U.cardWaitingForUpdate([dirs.downloads, dirs.roms], installed, PINNED_CARDS);
  assert.equal(waiting(), undefined, 'rien dans Téléchargements');
  write(path.join(dirs.downloads, 'godzilla_le-1_16_0_spike2.Release.8G.sdcard.raw'));
  assert.equal(waiting(), undefined, 'la 1.16.0 est connue de l’UnSpike installé');
  write(path.join(dirs.downloads, 'jaws_le-9_99_0_spike2.Release.8G.sdcard.raw'));
  assert.equal(waiting(), undefined, 'une version que même la version prévue ne lit pas ne justifie pas une mise à jour');
  write(path.join(dirs.downloads, NEWER_FILE));
  assert.equal(waiting()?.file, NEWER_FILE, 'la 1.17.0 : la raison d’une mise à jour');
  fs.rmSync(path.join(dirs.downloads, NEWER_FILE));
  assert.equal(waiting(), undefined, 'la carte partie, la raison aussi');
});

/** Un UnSpike posé par Cyber Pinball, dans son dossier, avec le catalogue de cette version. */
function installedEngine(name: string, version: string, ini: string, origin: 'installe' | 'repris' = 'installe') {
  const dir = path.join(root, name);
  const dll = path.join(dir, 'unspike-vpx.dll');
  for (const f of ['unspike-vpx.dll', 'unspike-launcher.exe', 'unspike.exe', 'runtime/guest/lib/hwshim.so']) write(path.join(dir, f));
  write(path.join(dir, 'compat', 'roms.ini'), ini);
  const data = path.join(root, `${name}-data`);
  write(path.join(data, 'unspike.json'), JSON.stringify({ dll, version, origin }));
  const downloads = path.join(root, `${name}-dl`);
  fs.mkdirSync(downloads, { recursive: true });
  return { dir, dll, data, downloads };
}

/** Les écrans d'UnSpike sur cet UnSpike ; `registered` change quand le joueur le met à jour ou le retire. */
function screensOn(e: ReturnType<typeof installedEngine>) {
  type Page = () => { actions: { key: string; attention?: boolean }[] };
  let screen: Page | undefined;
  const screens = M.createSpikeScreens({
    dataDir: e.data,
    root: () => root,
    appDir: root,
    library: { openCustom: (build: Page) => (screen = build), openNotice: () => {}, openSheet: () => {}, changed: () => {}, showing: () => true, reloadTables: () => {} },
    tables: () => [],
    tablesDir: () => path.join(root, 'tables'),
    downloadsDir: () => e.downloads,
    openPage: () => {},
    services: { registry: { registered: () => e.dll, register: async () => {}, unregister: async () => {} } },
    badgeEveryMs: 0,
    badgeDelayMs: 0,
  });
  const page = () => {
    screens.openEmulator(() => {});
    return screen!().actions;
  };
  return { screens, page };
}

test('de la pastille au bouton : calculée après coup, jamais en bloquant ; éteinte une fois à jour, bouton gardé tant qu’il sert', async () => {
  assert.ok(U.isPrerelease(UNSPIKE_SOURCE.version), 'ce scénario suppose la source en bêta : avec une version finale, la pastille serait allumée sans carte (voir la règle ci-dessus)');
  const e = installedEngine('ancien', '1.1.0', OLD_INI);
  const { screens, page } = screensOn(e);
  const update = () => page().find((a) => a.key === 'spike:update');

  // Avant tout calcul : la dernière réponse gardée (fausse), sans rien lire. Le calcul est demandé à part.
  assert.equal(screens.updateBadge(), false, 'la demande ne calcule rien : réponse gardée, fausse avant le premier calcul');
  // Une bêta, aucune carte plus récente : le bouton est là (c'est ainsi que l'essai se fait), sans pastille.
  assert.equal(await screens.refreshBadge(), false);
  assert.ok(update(), 'le bouton « Mettre à jour UnSpike » reste visible');
  assert.equal(update()!.attention, undefined, 'sans pastille');

  // Le joueur a la carte de Godzilla LE 1.17.0 : la pastille, de bout en bout.
  write(path.join(e.downloads, NEWER_FILE));
  assert.equal(await screens.refreshBadge(), true);
  assert.equal(screens.updateBadge(), true, 'la réponse gardée suit le calcul');
  assert.equal(update()!.attention, true, 'et le bouton');
  assert.match((update() as { detail?: string }).detail ?? '', /carte SD plus récente attend dans Téléchargements.*Tes cartes, records et réglages restent/, 'le bouton dit pourquoi la pastille s’allume, et que les cartes restent');

  // La mise à jour faite (version posée par l'installation, catalogue de la nouvelle version) : tout s'éteint.
  write(path.join(e.dir, 'compat', 'roms.ini'), PINNED_ROMS_INI);
  write(path.join(e.data, 'unspike.json'), JSON.stringify({ dll: e.dll, version: UNSPIKE_SOURCE.version, origin: 'installe' }));
  assert.equal(await screens.refreshBadge(), false);
  assert.equal(update(), undefined, 'à jour : plus de bouton');
});

test('la demande de la pastille ne lit jamais le disque : ni registre, ni dossier, ni zip', () => {
  const e = installedEngine('rapide', '1.1.0', OLD_INI);
  write(path.join(e.downloads, NEWER_FILE));
  let registry = 0;
  const screens = M.createSpikeScreens({
    dataDir: e.data,
    root: () => root,
    appDir: root,
    library: { openCustom: () => {}, openNotice: () => {}, openSheet: () => {}, changed: () => {}, showing: () => true, reloadTables: () => {} },
    tables: () => [],
    tablesDir: () => path.join(root, 'tables'),
    downloadsDir: () => e.downloads,
    openPage: () => {},
    services: { registry: { registered: () => (registry++, e.dll), register: async () => {}, unregister: async () => {} } },
    badgeEveryMs: 0,
    badgeDelayMs: 60_000,
  });
  for (let i = 0; i < 20; i += 1) screens.updateBadge();
  assert.equal(registry, 0, 'rien n’est lu pendant le dessin');
  screens.dispose();
});

test('l’UnSpike du joueur n’a jamais la pastille, carte plus récente ou non', async () => {
  const e = installedEngine('repris', '1.1.0', OLD_INI, 'repris');
  write(path.join(e.downloads, NEWER_FILE));
  const { screens, page } = screensOn(e);
  assert.equal(await screens.refreshBadge(), false);
  assert.equal(page().find((a) => a.key === 'spike:update'), undefined, 'Cyber Pinball ne met pas à jour l’installation du joueur');
});

