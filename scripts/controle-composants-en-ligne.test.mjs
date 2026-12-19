// Contrôle en ligne des composants GitHub (scripts/controle-composants-en-ligne.mjs), sans réseau : les réponses de GitHub
// sont simulées. Cas du 19/12/2026 : la release de la 10.9.0-7267 sans aucun fichier, la 7328 publiée à la place.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { controlComponents, judgeAsset, parseReleaseUrl } from './controle-composants-en-ligne.mjs';

const REPO = 'vpinball/vpinball';
const DL = `https://github.com/${REPO}/releases/download/`;
const sha = 'a'.repeat(64);
const other = 'b'.repeat(64);
const series = {
  repo: REPO,
  tagPattern: '^v(?<version>10\\.9\\.0-\\d+)-[0-9a-f]{7,}$',
  assetPattern: '^VPinballX(?:_BGFX)?-{version}-[0-9a-f]{7,}-windows-x64-Release\\.zip$',
  minVersion: '10.9.0-7267',
};
const trial = {
  id: 'vpx',
  name: 'Visual Pinball X (essai)',
  version: '10.9.0-7267',
  trial: true,
  distribution: 'on-demand',
  url: `${DL}v10.9.0-7267-6a54969e2/VPinballX_BGFX-10.9.0-7267-6a54969e2-windows-x64-Release.zip`,
  sha256: sha,
  size: 100,
  series,
};
const asset = (name, over = {}) => ({ name, size: 100, state: 'uploaded', digest: `sha256:${sha}`, browser_download_url: `${DL}x/${name}`, ...over });
const newest = {
  tag_name: 'v10.9.0-7328-01908a0fb',
  assets: [asset('VPinballX-10.9.0-7328-01908a0fb-windows-x64-Release.zip', { digest: `sha256:${other}`, browser_download_url: `${DL}v10.9.0-7328-01908a0fb/VPinballX-10.9.0-7328-01908a0fb-windows-x64-Release.zip` })],
};

const run = (components, releases, mirror) =>
  controlComponents({
    components,
    getRelease: async (_repo, tag) => releases.find((r) => r.tag_name === tag),
    getReleases: async () => releases,
    mirror,
  });

test('adresse d’une release GitHub : dépôt, tag, fichier ; un autre hébergeur n’est pas contrôlé ici', () => {
  assert.deepEqual(parseReleaseUrl(trial.url), { repo: REPO, tag: 'v10.9.0-7267-6a54969e2', file: 'VPinballX_BGFX-10.9.0-7267-6a54969e2-windows-x64-Release.zip' });
  assert.equal(parseReleaseUrl('https://ravarcade.pl/files/FP-BAM-setup.exe'), undefined);
});

test('jugement : conforme, empreinte différente, fichier retiré, release vidée ou disparue', () => {
  const name = 'VPinballX_BGFX-10.9.0-7267-6a54969e2-windows-x64-Release.zip';
  assert.equal(judgeAsset(trial, { assets: [asset(name)] }).status, 'ok');
  assert.equal(judgeAsset(trial, { assets: [asset(name, { digest: `sha256:${other}` })] }).status, 'empreinte');
  assert.equal(judgeAsset(trial, { assets: [asset('autre.zip')] }).status, 'retiree');
  assert.match(judgeAsset(trial, { assets: [] }).detail, /sans aucun fichier/);
  assert.equal(judgeAsset(trial, undefined).status, 'retiree');
  assert.equal(judgeAsset(trial, { assets: [asset(name, { digest: null })] }).status, 'ok', 'sans empreinte publiée : la taille');
  assert.equal(judgeAsset(trial, { assets: [asset(name, { digest: null, size: 5 })] }).status, 'empreinte');
});

test('release vidée : un avertissement quand la version voisine de la série existe, une erreur sinon', async () => {
  const emptied = { tag_name: 'v10.9.0-7267-6a54969e2', assets: [] };
  // La 7328 est en ligne avec empreinte : la porte a un recours.
  const withDoor = await run([trial], [emptied, newest]);
  assert.deepEqual(withDoor.errors, []);
  assert.equal(withDoor.warnings.length, 1);
  assert.match(withDoor.warnings[0], /adresse morte/);
  assert.match(withDoor.warnings[0], /version voisine 10\.9\.0-7328/);
  // Aucune version de la série en ligne : c'est le cas qui casse l'installation.
  const none = await run([trial], [emptied]);
  assert.equal(none.errors.length, 1);
  assert.match(none.errors[0], /aucun recours/);
});

test('copie de secours : elle compte comme recours si son empreinte est la bonne', async () => {
  const classic = { ...trial, trial: undefined, series: undefined, url: `${DL}v1/VPinballX_BGFX-1-windows-x64-Release.zip` };
  const gone = { tag_name: 'v1', assets: [] };
  // La copie est cherchée par le nom de l'archive (mirrors.archiveName) : seul le nom compte ici.
  const mirror = (digest) => ({ assets: [{ name: 'VPinballX_BGFX-1-windows-x64-Release.zip', state: 'uploaded', size: 100, digest }] });
  const good = await run([classic], [gone], mirror(`sha256:${sha}`));
  assert.deepEqual(good.errors, []);
  assert.match(good.warnings[0], /copie de secours/);
  const bad = await run([classic], [gone], mirror(`sha256:${other}`));
  assert.equal(bad.errors.length, 1);
});

test('tout conforme : ni erreur ni avertissement', async () => {
  const live = { ...trial, url: newest.assets[0].browser_download_url, sha256: other };
  const result = await run([live], [newest]);
  assert.deepEqual([result.errors, result.warnings, result.ok.length], [[], [], 1]);
});

test('GitHub refuse (API limitée) : avertissement, jamais une fausse erreur', async () => {
  const result = await controlComponents({
    components: [trial],
    getRelease: async () => {
      throw new Error('API de GitHub limitée');
    },
    getReleases: async () => [],
  });
  assert.deepEqual(result.errors, []);
  assert.match(result.warnings[0], /contrôle impossible/);
});
