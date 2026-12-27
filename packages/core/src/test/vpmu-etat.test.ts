// Page VPMU (Menu système > Ma borne > Émulateurs) : l'état vient du disque, jamais d'une promesse. Cas réel : borne de
// Davidaames (24/12/2026), « Rien à installer ici : le plugin est celui du VPX d'essai » alors qu'aucun VPX ne livre VPMU.
// Et VPMU cherché comme VPX le cherche (27/12/2026, retour iE2A54q2a2 : « plugin manquant » répété alors que le joueur
// l'avait mis dans le dossier de la 10.9, celui que l'installateur de VPMU choisit) : le dossier plugins de VPX ou son
// dossier utilisateur, n'importe quel sous-dossier dont le plugin.cfg est celui de VPMU, sa bibliothèque à côté.
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { findVpmuPlugin, findVpmuScripts, readPluginCfg, VPMU_SCRIPTS, vpmuHostState, vpmuPluginMissingText, vpmuProblems, vpmuProblemText, vpxUserDir } from '../vpmu';
import { REPO_ROOT } from './i18n-scan';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'vpmu-etat-'));
const put = (dir: string, rel: string, text = 'x') => {
  fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
  fs.writeFileSync(path.join(dir, rel), text);
};
// Le plugin.cfg du paquet VPMU 1.4.4 (src/vpx-plugin/plugin.cfg), raccourci.
const CFG = '[configuration]\r\nid = "VPMU"\r\nname = "VPMU"\r\nversion = "1.4.4"\r\n\r\n[libraries]\r\nwindows.x64 = "plugin-vpmu64.dll"\r\nlinux.x64 = "plugin-vpmu.so"\r\n';
/** Un dossier de plugin VPMU complet dans `dir` (relatif à `root`). */
const plugin = (root: string, dir: string) => {
  put(root, path.join(dir, 'plugin.cfg'), CFG);
  put(root, path.join(dir, 'plugin-vpmu64.dll'));
};
const V = '10.9.0-7468';

test('plugin.cfg lu comme VPX : sections et clés sans casse, guillemets retirés', () => {
  assert.deepEqual(readPluginCfg(CFG), { id: 'VPMU', library: 'plugin-vpmu64.dll' });
  assert.deepEqual(readPluginCfg('[Configuration]\nID=VPMU\n[LIBRARIES]\nWindows.X64 = lib.dll\n'), { id: 'VPMU', library: 'lib.dll' });
  assert.deepEqual(readPluginCfg('id = "VPMU"\n[libraries]\nlinux.x64 = "a.so"'), {}, 'id hors de [configuration], pas de windows.x64');
  assert.equal(vpxUserDir('10.9.0-7468', 'C:\\AppData'), path.join('C:\\AppData', 'VPinballX', '10.9'));
  assert.equal(vpxUserDir('bêta', 'C:\\AppData'), undefined);
});

test('jamais « prêt » sans un plugin que VPX chargera ni les scripts sur le disque', () => {
  const dir = tmp();
  const user = tmp();
  try {
    const state = () => vpmuHostState({ vpxDir: dir, version: V, userDir: user });
    assert.deepEqual(vpmuHostState({ vpxDir: undefined }), { kind: 'no-vpx' });
    assert.deepEqual(vpmuHostState({ vpxDir: dir, version: '10.8.1' }), { kind: 'too-old', version: '10.8.1' });
    const empty = state();
    assert.equal(empty.kind, 'missing');
    assert.equal(empty.kind === 'missing' && empty.absent.plugin.kind, 'missing');
    assert.deepEqual(empty.kind === 'missing' && empty.absent.scripts, [...VPMU_SCRIPTS]);
    // La DLL seule (l'ancienne détection) ne suffit pas : VPX ne charge rien sans plugin.cfg.
    put(dir, path.join('plugins', 'vpmu', 'plugin-vpmu64.dll'));
    assert.equal(state().kind, 'missing');
    plugin(dir, path.join('plugins', 'vpmu'));
    const half = state();
    assert.deepEqual(half.kind === 'missing' && { plugin: half.absent.plugin.kind, scripts: half.absent.scripts }, { plugin: 'loaded', scripts: [...VPMU_SCRIPTS] });
    put(dir, path.join('scripts', 'spike2.vbs'));
    assert.equal(state().kind, 'missing', 'un script manque encore');
    put(dir, path.join('scripts', 'cgc.vbs'));
    assert.deepEqual(state(), { kind: 'ready', version: V, pluginDir: path.join(dir, 'plugins', 'vpmu') });
    fs.rmSync(path.join(dir, 'plugins', 'vpmu', 'plugin-vpmu64.dll'));
    assert.equal(state().kind, 'missing', 'la bibliothèque retirée : plus prêt');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(user, { recursive: true, force: true });
  }
});

test('VPMU installé comme le dit son paquet : dossier utilisateur de VPX, nom de dossier quelconque', () => {
  const dir = tmp();
  const user = tmp();
  try {
    plugin(user, path.join('plugins', 'vpmu'));
    for (const f of VPMU_SCRIPTS) put(user, path.join('scripts', f));
    assert.deepEqual(vpmuHostState({ vpxDir: dir, version: V, userDir: user }), { kind: 'ready', version: V, pluginDir: path.join(user, 'plugins', 'vpmu') }, 'installateur de VPMU : %APPDATA%\\VPinballX\\10.9');
    fs.rmSync(path.join(user, 'plugins'), { recursive: true });
    plugin(dir, path.join('plugins', 'VPMU-1.4.4'));
    assert.equal(findVpmuPlugin({ vpxDir: dir, userDir: user }).kind, 'loaded', 'VPX ne regarde pas le nom du dossier');
    // Le refus d'une partie voit la même chose que la page.
    const facts = { engine: 'vpmu' as const, vbs: true as const };
    assert.deepEqual(vpmuProblems(facts, { vpxExe: path.join(dir, 'VPinballX64.exe'), vpxVersion: V, vpxUserDir: user, pinmamePath: tmp() }), []);
    // Scripts à côté de la table : VPX les y cherche d'abord.
    fs.rmSync(path.join(user, 'scripts'), { recursive: true });
    const table = tmp();
    for (const f of VPMU_SCRIPTS) put(table, f);
    assert.deepEqual(findVpmuScripts({ vpxDir: dir, userDir: user, tableDir: table }).missing, []);
    assert.deepEqual(findVpmuScripts({ vpxDir: dir, userDir: user }).missing, [...VPMU_SCRIPTS]);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(user, { recursive: true, force: true });
  }
});

test('copie mal rangée : dite avec son chemin et où la mettre, jamais « prête »', () => {
  const dir = tmp();
  const user = tmp();
  try {
    const places = { vpxDir: dir, userDir: user };
    // Le paquet décompressé tel quel dans plugins : plugins\VPMU-v1.4.3-windows-x64\plugins\vpmu, un niveau de trop.
    const nested = path.join('plugins', 'VPMU-v1.4.3-windows-x64', 'plugins', 'vpmu');
    plugin(user, nested);
    put(user, path.join('plugins', 'VPMU-v1.4.3-windows-x64', 'scripts', 'spike2.vbs'));
    const found = findVpmuPlugin(places);
    assert.deepEqual(found, { kind: 'missing', folders: [path.join(dir, 'plugins'), path.join(user, 'plugins')], near: { why: 'nested', dir: path.join(user, nested), into: path.join(user, 'plugins') } });
    assert.equal(findVpmuPlugin(places, false).kind, 'missing');
    assert.equal('near' in findVpmuPlugin(places, false), false, 'sans explication : aucune recherche');
    const text = vpmuPluginMissingText(found.kind === 'missing' ? found : { folders: [] });
    assert.ok(text.includes(path.join(user, nested)) && text.includes(path.join(user, 'plugins', 'vpmu', 'plugin.cfg')), text);
    const scripts = findVpmuScripts(places);
    assert.deepEqual(scripts.seen, [{ file: 'spike2.vbs', at: path.join(user, 'plugins', 'VPMU-v1.4.3-windows-x64', 'scripts', 'spike2.vbs') }]);
    fs.rmSync(path.join(user, 'plugins'), { recursive: true });
    // plugin.cfg sans sa bibliothèque : VPX l'ignore (« invalid library reference to a missing file »).
    put(dir, path.join('plugins', 'vpmu', 'plugin.cfg'), CFG);
    assert.deepEqual(findVpmuPlugin(places), { kind: 'missing', folders: [path.join(dir, 'plugins'), path.join(user, 'plugins')], near: { why: 'library', dir: path.join(dir, 'plugins', 'vpmu'), library: 'plugin-vpmu64.dll' } });
    fs.rmSync(path.join(dir, 'plugins'), { recursive: true });
    // La DLL copiée seule.
    put(dir, path.join('plugins', 'vpmu', 'plugin-vpmu64.dll'));
    assert.deepEqual(findVpmuPlugin(places), { kind: 'missing', folders: [path.join(dir, 'plugins'), path.join(user, 'plugins')], near: { why: 'noCfg', file: path.join(dir, 'plugins', 'vpmu', 'plugin-vpmu64.dll') } });
    // Le refus d'une partie dit la même chose, avec un titre qui ne parle pas de manque.
    const facts = { engine: 'vpmu' as const };
    const [problem] = vpmuProblems(facts, { vpxExe: path.join(dir, 'VPinballX64.exe'), vpxVersion: V, vpxUserDir: user, pinmamePath: tmp() });
    assert.equal(problem?.code, 'vpmuPluginMissing');
    const refusal = vpmuProblemText(problem!);
    assert.equal(refusal.title, 'VPX ne charge pas le plugin VPMU');
    assert.ok(refusal.detail.includes(path.join(dir, 'plugins', 'vpmu', 'plugin-vpmu64.dll')), refusal.detail);
    // Rien du tout : les deux dossiers où VPX le chargerait.
    fs.rmSync(path.join(dir, 'plugins'), { recursive: true });
    const none = vpmuProblemText(vpmuProblems(facts, { vpxExe: path.join(dir, 'VPinballX64.exe'), vpxVersion: V, vpxUserDir: user, pinmamePath: tmp() })[0]!);
    assert.equal(none.title, 'Le plugin VPMU manque à VPX');
    assert.ok(none.detail.includes(path.join(dir, 'plugins', 'vpmu')) && none.detail.includes(path.join(user, 'plugins', 'vpmu')), none.detail);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(user, { recursive: true, force: true });
  }
});

test('la page et la pastille suivent l’état réel : texte du manque, plus de « Rien à installer ici »', () => {
  const menu = require(path.join(REPO_ROOT, 'app', 'dist', 'vpmu-menu.js')) as {
    createVpmuMenu: (host: unknown) => { item: { detail: string; attention?: boolean; screen?: () => { sections?: { rows?: { label: string; text: string }[] }[] } } };
  };
  const dir = tmp();
  const appData = tmp();
  const saved = process.env.APPDATA;
  // La page lit le dossier utilisateur de la version (%APPDATA%\VPinballX\10.9) : jamais celui du poste qui lance l'essai.
  process.env.APPDATA = appData;
  try {
    const host = { library: { openCustom() {}, openSystem() {} }, openTrial() {}, trial: () => ({ dir, version: V }) };
    const { item } = menu.createVpmuMenu(host);
    const rows = () => item.screen!().sections!.flatMap((s) => s.rows ?? []);
    const line = () => rows().find((r) => r.label === 'Sur la borne')!.text;
    assert.match(line(), /VPMU est introuvable/);
    assert.ok(line().includes(path.join(appData, 'VPinballX', '10.9', 'plugins', 'vpmu')), line());
    assert.match(line(), /spike2\.vbs/);
    assert.doesNotMatch(line(), /Rien à installer/);
    assert.equal(item.attention, true, 'VPX d’essai installé, VPMU incomplet : pastille');
    const user = path.join(appData, 'VPinballX', '10.9');
    plugin(user, path.join('plugins', 'vpmu'));
    for (const f of VPMU_SCRIPTS) put(user, path.join('scripts', f));
    assert.match(line(), /Prêt/);
    assert.ok(line().includes(path.join(user, 'plugins', 'vpmu')), line());
    assert.equal(item.attention, false);
    assert.match(item.detail, /prêt/);
    const none = menu.createVpmuMenu({ ...host, trial: () => undefined }).item;
    assert.match(none.screen!().sections!.flatMap((s) => s.rows ?? []).find((r) => r.label === 'Sur la borne')!.text, /pas installé/);
    assert.equal(none.attention, false);
  } finally {
    if (saved === undefined) delete process.env.APPDATA;
    else process.env.APPDATA = saved;
    fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(appData, { recursive: true, force: true });
  }
});
