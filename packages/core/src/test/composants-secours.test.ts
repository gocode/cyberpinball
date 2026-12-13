// Adresses de secours des composants (packages/installer/src/mirrors.ts, download.ts), compilées.
// Invariants :
// - chaque VPX du manifeste a une copie gardée par Cyber Pinball : une version retirée par ses
//   auteurs (HTTP 404, VPX 10.8.1-5436 le 12/12/2026) s'installe quand même ;
// - Future Pinball et les installateurs de Microsoft n'ont jamais de copie (licences) ;
// - l'empreinte du manifeste tranche, quelle que soit l'adresse ;
// - sans aucune adresse valable, rien n'est rendu et chaque raison est dite.
// Aucun réseau : les réponses sont simulées.

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { REPO_ROOT } from './i18n-scan';

interface Component {
  id: string;
  name: string;
  version: string;
  url: string;
  sha256: string;
  size: number;
  distribution?: string;
}
/* eslint-disable @typescript-eslint/no-require-imports */
const installer = require(path.join(REPO_ROOT, 'packages', 'installer', 'dist', 'index.js')) as {
  loadManifest(): Component[];
  mirrorUrl(c: Component): string | undefined;
  downloadUrls(c: Component): string[];
  downloadComponent(c: Component, dir: string, onProgress?: undefined, fetchImpl?: typeof fetch): Promise<string>;
};

const GOOD = Buffer.from('archive officielle de VPX');
const component: Component = {
  id: 'vpx',
  name: 'Visual Pinball X',
  version: '1.0',
  url: 'https://example.com/v1/VPinballX-essai.zip',
  sha256: createHash('sha256').update(GOOD).digest('hex'),
  size: GOOD.length,
};

/** Un faux réseau : l'adresse officielle, puis la copie ; note les adresses demandées. */
function network(official: () => Response, mirror: () => Response): { fetchImpl: typeof fetch; asked: string[] } {
  const asked: string[] = [];
  const fetchImpl = (async (input: string | URL | Request) => {
    const url = String(input);
    asked.push(url);
    return url === component.url ? official() : mirror();
  }) as typeof fetch;
  return { fetchImpl, asked };
}

const file = (data: Buffer) => () => new Response(new Uint8Array(data), { status: 200, headers: { 'content-length': String(data.length) } });
const missing = () => new Response('Not Found', { status: 404 });

async function inTemp(run: (dir: string) => Promise<void>): Promise<void> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-secours-'));
  try {
    await run(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test('manifeste : chaque VPX a sa copie de secours, aux noms tous différents ; les autres composants n’en ont pas', () => {
  const all = installer.loadManifest();
  // La compilation d'essai (« …/artifacts/<n>/zip ») n'a pas de nom d'archive ni de copie : elle s'installe à la main.
  const unnamed = all.filter((c) => c.id === 'vpx' && c.url.endsWith('/zip'));
  for (const c of unnamed) {
    assert.equal(c.distribution, 'manual', c.version);
    assert.deepEqual(installer.downloadUrls(c), [c.url]);
  }
  const vpx = all.filter((c) => c.id.startsWith('vpx') && !unnamed.includes(c));
  assert.ok(vpx.some((c) => c.id === 'vpx' && c.distribution === 'automatic'), 'le VPX installé d’office a sa copie');
  assert.ok(vpx.length >= 2);
  const mirrors = vpx.map((c) => installer.mirrorUrl(c));
  for (const m of mirrors) assert.match(m ?? '', /^https:\/\/github\.com\/gocode\/cyberpinball\/releases\/download\/composants\/[^/]+\.zip$/);
  assert.equal(new Set(mirrors).size, mirrors.length);
  for (const c of vpx) assert.deepEqual(installer.downloadUrls(c), [c.url, installer.mirrorUrl(c)], 'l’adresse officielle d’abord');
  for (const c of all.filter((o) => !o.id.startsWith('vpx'))) assert.equal(installer.mirrorUrl(c), undefined, c.id);
});

test('adresse officielle vivante : la copie n’est pas demandée', () =>
  inTemp(async (dir) => {
    const net = network(file(GOOD), missing);
    const out = await installer.downloadComponent(component, dir, undefined, net.fetchImpl);
    assert.deepEqual(fs.readFileSync(out), GOOD);
    assert.deepEqual(net.asked, [component.url]);
  }));

test('version retirée (404), serveur injoignable ou fichier différent : la copie prend le relais', async () => {
  const offline = () => {
    throw new TypeError('fetch failed');
  };
  const other = Buffer.from(GOOD);
  other[0] = 0;
  for (const official of [missing, offline, file(other)])
    await inTemp(async (dir) => {
      const net = network(official, file(GOOD));
      const out = await installer.downloadComponent(component, dir, undefined, net.fetchImpl);
      assert.equal(path.basename(out), 'VPinballX-essai.zip');
      assert.deepEqual(fs.readFileSync(out), GOOD);
      assert.deepEqual(net.asked, [component.url, installer.mirrorUrl(component)]);
      assert.deepEqual(fs.readdirSync(dir), ['VPinballX-essai.zip'], 'aucun partiel laissé');
    });
});

test('début déjà reçu : une adresse morte ne le jette pas, la copie donne la suite', () =>
  inTemp(async (dir) => {
    fs.writeFileSync(path.join(dir, 'VPinballX-essai.zip.part'), GOOD.subarray(0, 10));
    const net = network(missing, () => new Response(new Uint8Array(GOOD.subarray(10)), { status: 206, headers: { 'content-range': `bytes 10-${GOOD.length - 1}/${GOOD.length}` } }));
    assert.deepEqual(fs.readFileSync(await installer.downloadComponent(component, dir, undefined, net.fetchImpl)), GOOD);
  }));

test('aucune adresse valable : rien n’est rendu, chaque raison est dite', () =>
  inTemp(async (dir) => {
    const wrong = Buffer.from(GOOD);
    wrong[0] = 0;
    const net = network(missing, file(wrong));
    await assert.rejects(installer.downloadComponent(component, dir, undefined, net.fetchImpl), (e: Error) => /404/.test(e.message) && e.message.includes(component.url) && /SHA-256/.test(e.message));
    assert.deepEqual(fs.readdirSync(dir), []);
  }));
