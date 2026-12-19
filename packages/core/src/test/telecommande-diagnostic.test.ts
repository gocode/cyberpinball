// Télécommande du téléphone : un téléphone qui n'arrive pas laisse toujours une trace (rapport
// -Owwrmu4_s, 19/12/2026 : le QR affiché sept fois sans qu'aucun téléphone arrive, et rien au
// journal). Invariant : aucun refus silencieux. Chaque requête ou liaison refusée dit sa cause, une
// fois par adresse et par cause ; une page servie sans liaison ensuite se note ; un QR affiché 90 s
// sans aucune requête d'un téléphone met l'aide en avant. Et l'adresse du QR n'est jamais celle
// d'une carte virtuelle. Tout sur 127.0.0.1, sans Electron.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as http from 'node:http';
import * as path from 'node:path';
import { test } from 'node:test';
import { isLocalNetworkAddress, lanCandidates, pickLanAddress } from '../index';
import { REPO_ROOT } from './i18n-scan';
import { fakeMenuTarget } from './doublures';

interface Diagnostic {
  heard(): void;
  refused(address: string | undefined, why: Record<string, unknown>): void;
  pageServed(address: string | undefined): void;
  linked(address: string | undefined): void;
  qrShown(): void;
  reset(): void;
  tick(): void;
  helpDue(): boolean;
}
interface Remote {
  setMenu(menu: Record<string, unknown>): void;
  show(surface: string, on: boolean): void;
  bar(): { phase: string; line: string; title: string; help?: true } | undefined;
  address(): { host: string; port: number } | undefined;
  close(): void;
}
const dist = (file: string) => path.join(REPO_ROOT, 'app', 'dist', file);
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { createRemoteDiagnostic, cleanAddress, cleanText } = require(dist('phone-remote-diagnostic.js')) as {
  createRemoteDiagnostic(o: { log: (l: string) => void; now?: () => number; pageMs?: number; helpMs?: number }): Diagnostic;
  cleanAddress(a: string | undefined): string;
  cleanText(v: unknown, max?: number): string;
};
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { createPhoneRemote } = require(dist('phone-remote.js')) as { createPhoneRemote(opts: Record<string, unknown>): Remote };

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));
const MENU = fakeMenuTarget({ phase: () => 'menu', screen: () => ({ title: 'Menu' }), uploadDir: () => ({ refused: '' }) });
const KEPT = { size: () => 1, keys: () => [], list: () => [], seen: () => undefined, add: () => 'x', forget: () => false };

async function until(what: string, ok: () => boolean, ms = 6000): Promise<void> {
  const end = Date.now() + ms;
  while (!ok()) {
    if (Date.now() > end) throw new Error(`délai dépassé : ${what}`);
    await delay(50);
  }
}

/** Une requête à la télécommande, avec les en-têtes voulus ; le code de la réponse. */
function request(port: number, headers: Record<string, string>, upgrade = false, p = '/'): Promise<number> {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path: p, headers, ...(upgrade ? {} : { agent: false }) }, (res) => {
      res.resume();
      resolve(res.statusCode ?? 0);
    });
    req.on('error', reject);
    req.end();
  });
}

test('journal : un refus par adresse et par cause, jamais répété, l’adresse IPv6 d’une IPv4 sans son préfixe', () => {
  const lines: string[] = [];
  const diag = createRemoteDiagnostic({ log: (l) => lines.push(l) });
  for (let i = 0; i < 5; i++) diag.refused('::ffff:192.168.1.50', { cause: 'host', host: 'evil.example:47820' });
  assert.equal(lines.length, 1);
  assert.match(lines[0]!, /192\.168\.1\.50 refusée, en-tête Host « evil\.example:47820 »/);
  assert.ok(!lines[0]!.includes('::ffff:'));
  // Une autre cause, ou une autre adresse : une ligne de plus chaque fois.
  diag.refused('192.168.1.50', { cause: 'port', port: 80, listening: 47820 });
  diag.refused('192.168.1.51', { cause: 'host', host: 'x:1' });
  diag.refused('8.8.8.8', { cause: 'outside' });
  diag.refused('8.8.8.8', { cause: 'outside' });
  assert.equal(lines.length, 4);
  assert.match(lines[3]!, /8\.8\.8\.8 refusée, adresse hors du réseau local.*4G, Wi-Fi invité/);
  // Texte venu du réseau : court, sans caractère de contrôle (jamais de fausse ligne de journal).
  assert.equal(cleanText('a\r\nb'), 'a??b');
  assert.equal(cleanText('x'.repeat(200)).length, 61);
  assert.equal(cleanAddress('::ffff:10.0.0.7'), '10.0.0.7');
  assert.equal(cleanAddress(undefined), 'inconnue');
});

test('journal : une page servie sans liaison dans les 20 s est notée, une liaison ouverte l’efface', () => {
  const lines: string[] = [];
  let now = 1_000_000;
  const diag = createRemoteDiagnostic({ log: (l) => lines.push(l), now: () => now });
  diag.pageServed('192.168.1.60');
  diag.pageServed('192.168.1.61');
  now += 19_000;
  diag.tick();
  assert.equal(lines.length, 0, 'pas avant 20 s');
  diag.linked('::ffff:192.168.1.61');
  now += 2_000;
  diag.tick();
  diag.tick();
  assert.equal(lines.length, 1, 'une seule fois, et pas pour celui qui s’est lié');
  assert.match(lines[0]!, /192\.168\.1\.60 a ouvert la page du téléphone mais aucune liaison ne s'est ouverte en 20 s/);
});

test('aide du QR : 90 s sans aucune requête d’un téléphone, une ligne de journal, effacée par la première requête', () => {
  const lines: string[] = [];
  let now = 5_000_000;
  const diag = createRemoteDiagnostic({ log: (l) => lines.push(l), now: () => now });
  diag.qrShown();
  now += 89_000;
  diag.tick();
  assert.ok(!diag.helpDue());
  // Une adresse d'Internet qui frappe n'est pas le téléphone du joueur : l'aide reste due.
  diag.refused('8.8.8.8', { cause: 'outside' });
  now += 1_000;
  diag.tick();
  diag.tick();
  assert.ok(diag.helpDue(), 'à 90 s');
  assert.equal(lines.filter((l) => l.includes('depuis 90 s sans aucune requête')).length, 1, 'une seule ligne');
  assert.match(lines.find((l) => l.includes('depuis 90 s'))!, /même Wi-Fi.*4G.*Wi-Fi invité.*isolation des appareils/);
  // Un téléphone se fait enfin entendre : l'aide s'efface.
  diag.pageServed('192.168.1.60');
  assert.ok(!diag.helpDue());
  // Plus de QR (écoute arrêtée) : tout repart de zéro.
  diag.reset();
  diag.qrShown();
  now += 10_000;
  diag.tick();
  assert.ok(!diag.helpDue());
  // Un téléphone qui était déjà venu avant les 90 s : jamais d'aide.
  const quiet: string[] = [];
  const other = createRemoteDiagnostic({ log: (l) => quiet.push(l), now: () => now });
  other.qrShown();
  other.heard();
  now += 200_000;
  other.tick();
  assert.ok(!other.helpDue());
  assert.equal(quiet.length, 0);
});

test('télécommande : en-tête Host inconnu, mauvais port, liaison d’une autre origine : refusés et journalisés une fois chacun', { timeout: 20_000 }, async () => {
  const lines: string[] = [];
  const remote = createPhoneRemote({ mode: () => 'loopback', kept: KEPT, log: (l: string) => lines.push(l) });
  remote.setMenu(MENU);
  remote.show('menu', true);
  try {
    await until('écoute', () => Boolean(remote.address()));
    const port = remote.address()!.port;
    for (let i = 0; i < 3; i++) assert.equal(await request(port, { Host: 'evil.example:' + port }), 403);
    assert.equal(await request(port, { Host: '127.0.0.1:1' }), 403);
    assert.equal(await request(port, { Host: `127.0.0.1:${port}`, Connection: 'Upgrade', Upgrade: 'websocket', Origin: 'http://evil.example', 'Sec-WebSocket-Version': '13', 'Sec-WebSocket-Key': 'dGhlIHNhbXBsZSBub25jZQ==' }, true, '/liaison'), 403);
    assert.equal(await request(port, { Host: `127.0.0.1:${port}`, Connection: 'Upgrade', Upgrade: 'websocket', Origin: `http://127.0.0.1:${port}`, 'Sec-WebSocket-Version': '13', 'Sec-WebSocket-Key': 'dGhlIHNhbXBsZSBub25jZQ==' }, true, '/ailleurs'), 403);
    const refused = lines.filter((l) => l.includes('refusée'));
    assert.equal(refused.filter((l) => /en-tête Host « evil\.example/.test(l)).length, 1, refused.join(' | '));
    assert.equal(refused.filter((l) => /port 1 demandé/.test(l)).length, 1, refused.join(' | '));
    assert.equal(refused.filter((l) => /origine « http:\/\/evil\.example »/.test(l)).length, 1, refused.join(' | '));
    assert.equal(refused.filter((l) => /chemin « \/ailleurs »/.test(l)).length, 1, refused.join(' | '));
    assert.equal(refused.length, 4, refused.join(' | '));
    // Une requête permise ne laisse aucune ligne de refus de plus.
    assert.equal(await request(port, { Host: `127.0.0.1:${port}` }), 200);
    assert.equal(lines.filter((l) => l.includes('refusée')).length, 4);
  } finally {
    remote.close();
  }
});

test('télécommande : une page servie sans liaison est notée au journal', { timeout: 20_000 }, async () => {
  const lines: string[] = [];
  const remote = createPhoneRemote({ mode: () => 'loopback', kept: KEPT, pageMs: 300, log: (l: string) => lines.push(l) });
  remote.setMenu(MENU);
  remote.show('menu', true);
  try {
    await until('écoute', () => Boolean(remote.address()));
    const port = remote.address()!.port;
    assert.equal(await request(port, { Host: `127.0.0.1:${port}` }), 200);
    await until('ligne de journal', () => lines.some((l) => l.includes('aucune liaison ne s\'est ouverte')), 5000);
    assert.equal(lines.filter((l) => l.includes('aucune liaison ne s\'est ouverte')).length, 1);
  } finally {
    remote.close();
  }
});

test('télécommande : QR affiché sans téléphone, l’aide prend la place de la phrase, une requête la retire', { timeout: 20_000 }, async () => {
  const lines: string[] = [];
  const remote = createPhoneRemote({ mode: () => 'loopback', kept: KEPT, helpMs: 900, log: (l: string) => lines.push(l) });
  remote.setMenu(MENU);
  remote.show('menu', true);
  try {
    await until('écoute', () => Boolean(remote.address()));
    assert.equal(remote.bar()?.help, undefined);
    assert.match(remote.bar()?.line ?? '', /Scanne avec ton téléphone/);
    await until('aide', () => remote.bar()?.help === true, 8000);
    const bar = remote.bar()!;
    assert.equal(bar.phase, 'offer');
    assert.match(bar.line, /Même Wi-Fi que la borne/);
    assert.match(bar.line, /4G/);
    assert.match(bar.line, /Wi-Fi invité/);
    assert.match(bar.line, /l’option qui isole les appareils désactivée/);
    assert.ok(lines.some((l) => l.includes('sans aucune requête d\'un téléphone')));
    // Un téléphone arrive : l'aide s'efface.
    const port = remote.address()!.port;
    assert.equal(await request(port, { Host: `127.0.0.1:${port}` }), 200);
    assert.equal(remote.bar()?.help, undefined);
    assert.match(remote.bar()?.line ?? '', /Scanne avec ton téléphone/);
  } finally {
    remote.close();
  }
});

test('invariant : dans phone-remote.ts, aucun refus (403, connexion coupée) sans sa ligne de journal', () => {
  const source = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'phone-remote.ts'), 'utf8').split(/\r?\n/);
  const refusals = source.map((line, i) => ({ line, i })).filter(({ line }) => /writeHead\(403|HTTP\/1\.1 403|socket\.destroy\(\)/.test(line) && !line.trim().startsWith('//') && !/for \(const \w+ of sockets\)/.test(line)); // la fermeture de la télécommande coupe ses propres liaisons : pas un refus
  // Les refus de la télécommande : la page (serve), la liaison (upgrade), la connexion hors du réseau local.
  assert.ok(refusals.length >= 3, `refus trouvés : ${refusals.length}`);
  for (const { line, i } of refusals) {
    const before = source.slice(Math.max(0, i - 4), i + 1).join('\n');
    assert.ok(before.includes('diag.refused('), `refus muet, ligne ${i + 1} : ${line.trim()}`);
  }
});

test('adresse du QR : jamais une carte virtuelle, par son nom ni par son adresse matérielle ; IPv4 vue en IPv6 comprise', () => {
  const v4 = (address: string, mac?: string) => ({ address, family: 'IPv4', internal: false, ...(mac ? { mac } : {}) });
  assert.ok(isLocalNetworkAddress('::ffff:192.168.1.50') && !isLocalNetworkAddress('::ffff:8.8.8.8'));
  // Carte virtuelle d'un nom banal (« Ethernet 3 »), reconnue à son adresse matérielle (VirtualBox, VMware, Hyper-V).
  for (const mac of ['0a:00:27:00:00:0c', '08:00:27:aa:bb:cc', '00:50:56:c0:00:08', '00:15:5D:01:02:03']) {
    assert.equal(pickLanAddress({ 'Ethernet 3': [v4('192.168.56.1', mac)], 'Wi-Fi': [v4('10.0.0.8', '3c:22:fb:00:00:01')] }), '10.0.0.8', mac);
    assert.equal(pickLanAddress({ 'Ethernet 3': [v4('192.168.56.1', mac)] }), undefined, `seule, ${mac} : rien`);
  }
  // Une carte virtuelle seule n'est jamais retenue (WSL, VPN), même si c'est tout ce qu'il y a.
  assert.equal(pickLanAddress({ 'vEthernet (WSL)': [v4('172.22.80.1')] }), undefined);
  assert.equal(pickLanAddress({ 'VPN - Client': [v4('10.8.0.2')] }), undefined);
  // Une vraie carte garde la préférence habituelle (192.168 avant 10).
  assert.equal(pickLanAddress({ Ethernet: [v4('10.0.0.12', '3c:22:fb:00:00:02')], 'Wi-Fi': [v4('192.168.1.42', '3c:22:fb:00:00:01')] }), '192.168.1.42');
  // Le journal dit pourquoi une carte est écartée.
  const seen = lanCandidates({ 'vEthernet (WSL)': [v4('172.22.80.1')], Ethernet: [v4('169.254.1.1')], 'Wi-Fi': [v4('192.168.1.42')] });
  assert.deepEqual(
    seen.map((c) => [c.name, c.skipped]),
    [
      ['Wi-Fi', undefined],
      ['vEthernet (WSL)', 'virtual'],
      ['Ethernet', 'link-local'],
    ].sort((a, b) => (a[0] === 'Wi-Fi' ? -1 : b[0] === 'Wi-Fi' ? 1 : 0)).map(([n, s]) => [n, s]).sort((x, y) => seen.findIndex((c) => c.name === x[0]) - seen.findIndex((c) => c.name === y[0])),
  );
});
