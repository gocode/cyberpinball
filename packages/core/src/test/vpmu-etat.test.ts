// Page VPMU (Menu système > Ma borne > Émulateurs) : l'état vient du disque, jamais d'une promesse. Cas réel : borne de
// Davidaames (24/12/2026), « Rien à installer ici : le plugin est celui du VPX d'essai » alors qu'aucun VPX ne livre VPMU.
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { VPMU_PLUGIN_FILE, VPMU_SCRIPTS, vpmuHostState } from '../vpmu';
import { REPO_ROOT } from './i18n-scan';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'vpmu-etat-'));
const put = (dir: string, rel: string) => {
  fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
  fs.writeFileSync(path.join(dir, rel), 'x');
};

test('jamais « prêt » sans le plugin ni les scripts sur le disque', () => {
  const dir = tmp();
  try {
    assert.deepEqual(vpmuHostState({ vpxDir: undefined }), { kind: 'no-vpx' });
    assert.deepEqual(vpmuHostState({ vpxDir: dir, version: '10.8.1' }), { kind: 'too-old', version: '10.8.1' });
    const empty = vpmuHostState({ vpxDir: dir, version: '10.9.0-7468' });
    assert.equal(empty.kind, 'missing');
    assert.deepEqual(empty.kind === 'missing' && { plugin: empty.plugin, scripts: empty.scripts }, { plugin: true, scripts: [...VPMU_SCRIPTS] });
    put(dir, VPMU_PLUGIN_FILE);
    const half = vpmuHostState({ vpxDir: dir, version: '10.9.0-7468' });
    assert.deepEqual(half.kind === 'missing' && { plugin: half.plugin, scripts: half.scripts }, { plugin: false, scripts: [...VPMU_SCRIPTS] });
    put(dir, path.join('scripts', 'spike2.vbs'));
    assert.equal(vpmuHostState({ vpxDir: dir, version: '10.9.0-7468' }).kind, 'missing', 'un script manque encore');
    put(dir, path.join('scripts', 'cgc.vbs'));
    assert.deepEqual(vpmuHostState({ vpxDir: dir, version: '10.9.0-7468' }), { kind: 'ready', version: '10.9.0-7468' });
    fs.rmSync(path.join(dir, VPMU_PLUGIN_FILE));
    assert.equal(vpmuHostState({ vpxDir: dir, version: '10.9.0-7468' }).kind, 'missing', 'le plugin retiré : plus prêt');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('la page et la pastille suivent l’état réel : texte du manque, plus de « Rien à installer ici »', () => {
  const menu = require(path.join(REPO_ROOT, 'app', 'dist', 'vpmu-menu.js')) as {
    createVpmuMenu: (host: unknown) => { item: { detail: string; attention?: boolean; screen?: () => { sections?: { rows?: { label: string; text: string }[] }[] } } };
  };
  const dir = tmp();
  try {
    const host = { library: { openCustom() {}, openSystem() {} }, openTrial() {}, trial: () => ({ dir, version: '10.9.0-7468' }) };
    const { item } = menu.createVpmuMenu(host);
    const rows = () => item.screen!().sections!.flatMap((s) => s.rows ?? []);
    const line = () => rows().find((r) => r.label === 'Sur la borne')!.text;
    assert.match(line(), /Il manque/);
    assert.match(line(), /plugin/);
    assert.match(line(), /spike2\.vbs/);
    assert.doesNotMatch(line(), /Rien à installer/);
    assert.equal(item.attention, true, 'VPX d’essai installé, VPMU incomplet : pastille');
    put(dir, VPMU_PLUGIN_FILE);
    for (const f of VPMU_SCRIPTS) put(dir, path.join('scripts', f));
    assert.match(line(), /Prêt/);
    assert.equal(item.attention, false);
    assert.match(item.detail, /prêt/);
    const none = menu.createVpmuMenu({ ...host, trial: () => undefined }).item;
    assert.match(none.screen!().sections!.flatMap((s) => s.rows ?? []).find((r) => r.label === 'Sur la borne')!.text, /pas installé/);
    assert.equal(none.attention, false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
