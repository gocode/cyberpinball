// Version d'essai de borne (décision du 23/12/2026) : le flux marqué « essai » s'installe dès que la version diffère,
// une application d'essai n'installe aucune mise à jour automatique, et aucune marque d'essai ne part sur GitHub.
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync } from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { pathToFileURL } from 'node:url';
import { test } from 'node:test';
import { checkForUpdate, signManifest, updatePlan, type UpdateManifest } from '../update';
import { feedAdvances, installedVersionLabel, isTrialBuild, isTrialFeed, trialBlocksAutoUpdate } from '../update-essai';
import { REPO_ROOT } from './i18n-scan';

const keys = () => {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  return { priv: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(), pub: publicKey.export({ type: 'spki', format: 'pem' }).toString() };
};
const manifest = (version: string, essai = false): UpdateManifest => ({
  version,
  date: '2026-12-23T10:00:00.000Z',
  notes: ['Essai'],
  installer: { name: 'CyberPinball-Setup.exe', url: 'https://example.org/x.exe', size: 3, sha256: createHash('sha256').update('exe').digest('hex'), version },
  ...(essai ? { essai: true as const } : {}),
});
const appDir = (essai: boolean | undefined) => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-app-essai-'));
  fs.writeFileSync(path.join(d, 'package.json'), JSON.stringify({ name: 'x', version: '0.3.1', cyberpinball: essai === undefined ? { socle: 'a' } : { socle: 'a', essai } }));
  return d;
};
const lire = (m: UpdateManifest, k: { priv: string }) => {
  const envelope = JSON.stringify(signManifest(m, k.priv));
  return (async () => new Response(envelope, { status: 200 })) as unknown as typeof fetch;
};

test('flux d\'essai : installé dès que la version diffère, même plus basse ; un flux ordinaire seulement plus haut', async () => {
  const k = keys();
  const ask = (m: UpdateManifest, current: string) => checkForUpdate({ current, feedUrl: 'http://192.168.0.2:8765/cyberpinball-maj.json', publicKey: k.pub, fetch: lire(m, k) });
  assert.equal((await ask(manifest('0.3.1-essai.40', true), '0.3.1-essai.60.1')).status, 'available', 'essai plus bas que la borne');
  assert.equal((await ask(manifest('0.3.1-essai.60.1', true), '0.3.1-essai.60.1')).status, 'up-to-date', 'même version');
  assert.equal((await ask(manifest('0.3.1-essai.40'), '0.3.1-essai.60.1')).status, 'up-to-date', 'flux ordinaire plus bas');
  assert.equal(feedAdvances(manifest('1.0.0'), 1), true);
  assert.equal(feedAdvances(manifest('1.0.0', true), -1), true);
  assert.equal(feedAdvances(manifest('1.0.0', true), 0), false);
  assert.equal(isTrialFeed(manifest('1.0.0', true)), true);
});

test('plan : un flux d\'essai plus bas s\'installe aussi par l\'installeur ; un flux ordinaire plus bas ne fait rien', () => {
  assert.equal(updatePlan(manifest('0.3.1-essai.40', true), '0.3.1-essai.60.1', 'b').kind, 'installer');
  assert.equal(updatePlan(manifest('0.3.1-essai.40'), '0.3.1-essai.60.1', 'b').kind, 'none');
});

test('un flux marqué reçu hors de l\'adresse d\'essai est refusé', async () => {
  const k = keys();
  delete process.env.CYBERPINBALL_MAJ_URL;
  await assert.rejects(checkForUpdate({ current: '0.3.1', publicKey: k.pub, fetch: lire(manifest('0.3.2', true), k) }), /hors de l.adresse d.essai/);
  await assert.rejects(checkForUpdate({ current: '0.3.1', feedUrl: 'http://x/f.json', publicKey: k.pub, fetch: (async () => new Response(JSON.stringify(signManifest({ ...manifest('0.3.2'), essai: 'oui' as unknown as true }, k.priv)))) as unknown as typeof fetch }), /marque d.essai illisible/);
});

test('application d\'essai : aucune mise à jour automatique sauf par l\'adresse d\'essai ; la version s\'affiche comme essai', () => {
  const essai = appDir(true);
  const normal = appDir(undefined);
  assert.equal(isTrialBuild(essai), true);
  assert.equal(isTrialBuild(normal), false);
  assert.equal(isTrialBuild(path.join(os.tmpdir(), 'cp-inexistant-essai')), false);
  assert.equal(trialBlocksAutoUpdate(essai, manifest('0.3.2')), true);
  assert.equal(trialBlocksAutoUpdate(essai, manifest('0.3.2', true)), false);
  assert.equal(trialBlocksAutoUpdate(essai, manifest('0.3.1-essai.71')), true, 'une préversion publiée pendant le tour ne s\'installe pas toute seule sur la version d\'essai');
  assert.equal(trialBlocksAutoUpdate(normal, manifest('0.3.2')), false);
  assert.match(installedVersionLabel('0.3.1-essai.60.1', essai), /essai de borne|cabinet test build/);
  assert.equal(installedVersionLabel('0.3.1', normal), '0.3.1');
});

test('numéro d\'essai : <version de la branche>.<n>, n unique même en parallèle', async () => {
  const { versionEssai, prochainNumeroEssai } = await import(pathToFileURL(path.join(REPO_ROOT, 'scripts', 'numero-essai.mjs')).href);
  assert.equal(versionEssai('0.3.1-essai.52', 7), '0.3.1-essai.52.7');
  assert.equal(versionEssai('0.3.1', 7), '0.3.1-borne.7');
  assert.throws(() => versionEssai('abc', 1), /illisible/);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-compteur-'));
  const nums: number[] = await Promise.all(Array.from({ length: 12 }, () => prochainNumeroEssai(dir)));
  assert.equal(new Set(nums).size, 12);
  assert.deepEqual([...nums].sort((a, b) => a - b), Array.from({ length: 12 }, (_, i) => i + 1));
});

test('garde : la marque d\'essai ne se pose que par publier.mjs --local, jamais sur un flux GitHub', () => {
  const src = fs.readFileSync(path.join(REPO_ROOT, 'scripts', 'publier.mjs'), 'utf8');
  assert.match(src, /if \(local\) manifest\.essai = true;/);
  assert.equal((src.match(/manifest\.essai = true/g) ?? []).length, 1, 'une seule pose');
  assert.match(src, /if \(!local && \(manifest\.essai \|\| appPkg\.cyberpinball\?\.essai\)\)/, 'garde avant la signature');
  assert.match(src, /CYBERPINBALL_VERSION_ESSAI/, 'la variable à la main est refusée');
  const fab = fs.readFileSync(path.join(REPO_ROOT, 'scripts', 'fabriquer.mjs'), 'utf8');
  assert.match(fab, /\.\.\.\(paquetEssai && \{ essai: true \}\)/);
});
