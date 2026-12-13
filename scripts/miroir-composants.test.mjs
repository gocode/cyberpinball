// Copies de secours et contrôle des adresses (scripts/miroir-composants.mjs), sans réseau.
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import { test } from 'node:test';
import { assetMatches, checkDownloads, fixedDownloads, mirroredComponents, mirrorNotes } from './miroir-composants.mjs';

const answering = (statuses) => async (url) => {
  if (statuses[url] === undefined) throw new TypeError('fetch failed');
  return { status: statuses[url] };
};

test('une adresse morte se signale ; seul un composant indispensable sans aucune adresse bloque', async () => {
  const list = [
    { name: 'VPX', urls: ['a', 'b'], vital: true },
    { name: 'Essai', urls: ['c'], vital: false },
  ];
  assert.deepEqual(await checkDownloads(list, answering({ a: 404, b: 200, c: 404 })), { gone: ['VPX : HTTP 404, a', 'Essai : HTTP 404, c'], blocking: [] });
  assert.deepEqual((await checkDownloads(list, answering({ a: 404, b: 410, c: 200 }))).blocking, ['VPX']);
});

test('une panne passagère (réseau, 429, 5xx) n’est pas une adresse morte', async () => {
  const list = [{ name: 'VPX', urls: ['a', 'b', 'c'], vital: true }];
  assert.deepEqual(await checkDownloads(list, answering({ a: 503, b: 429 })), { gone: [], blocking: [] });
});

test('le contrôle couvre le manifeste et les adresses écrites dans le code', () => {
  const list = fixedDownloads();
  assert.ok(list.some((d) => d.vital && d.urls.length === 2), 'VPX, indispensable, a deux adresses');
  for (const part of ['mame.ts', 'unspike-install.ts', 'jeux-catalogue.ts']) assert.ok(list.some((d) => d.name.startsWith(part)), part);
});

test('copie déposée : reconnue à son empreinte, sinon à sa taille', () => {
  const c = { sha256: 'abc', size: 10 };
  assert.equal(assetMatches({ state: 'uploaded', digest: 'sha256:abc', size: 10 }, c), true);
  assert.equal(assetMatches({ state: 'uploaded', digest: 'sha256:zzz', size: 10 }, c), false);
  assert.equal(assetMatches({ state: 'uploaded', size: 10 }, c), true);
  assert.equal(assetMatches({ state: 'starter', size: 10 }, c), false);
  assert.equal(assetMatches(undefined, c), false);
});

test('texte de la release : origine, empreinte et source de chaque archive', () => {
  const components = mirroredComponents();
  const notes = mirrorNotes(components);
  for (const c of components) for (const v of [c.url, c.sha256, c.source]) assert.ok(notes.includes(v), v);
});

test('la publication dépose les copies et contrôle les adresses', () => {
  const source = fs.readFileSync(new URL('./publier.mjs', import.meta.url), 'utf8');
  assert.ok(source.includes('ensureComponentMirrors(') && source.includes('checkDownloads('));
});
