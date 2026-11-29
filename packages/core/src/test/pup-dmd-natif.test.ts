// L'écran DMD d'un PuP-Pack sur le DMD réel (bêta, 29 novembre 2026) : les bancs natifs sans matériel.
// - le rastériseur du plugin CyberPinballDmd (banc-pup-dmd.exe : DrawImage rejoués, images 4:1 et 16:9) ;
// - l'arbitre du dmdserver (banc-arbitrage.exe : qui a l'afficheur, horloge injectée) ;
// - le vrai serveur sur la DLL de VPX avec une carte PIN2DMD simulée : la superposition garde l'afficheur, la table le retrouve.
// Les bancs sont construits à la main (node scripts/vision3d.mjs, node scripts/dmdserver.mjs) : sautés sinon.

import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as net from 'node:net';
import * as path from 'node:path';
import { test } from 'node:test';
import { dmdStreamHeader, DMDSTREAM_SUPERPOSITION, dmdServerIni } from '../dmdserver';
import type { ObservedUsbDevice } from '../model';
import { nativeBench } from './banc-natif';
import { REPO_ROOT } from './i18n-scan';

test('plugin du DMD : banc du rastériseur de l’écran du PuP-Pack (4:1, 16:9, teinte, alpha, rotation, sous-échantillonnage), s’il est construit', (t) => {
  const banc = nativeBench('banc-pup-dmd.exe');
  if ('skip' in banc) return t.skip(banc.skip);
  const run = spawnSync(banc.exe, [], { encoding: 'utf8', windowsHide: true });
  assert.equal(run.status, 0, run.stdout);
  assert.match(run.stdout, /tout va bien/);
  assert.doesNotMatch(run.stdout, /ECHEC/);
});

const dmdserverRelease = path.join(REPO_ROOT, 'build', 'dmdserver', 'Release');

test('dmdserver : banc de l’arbitre (la superposition PuP garde l’afficheur, la table le retrouve), s’il est construit', (t) => {
  const exe = path.join(dmdserverRelease, 'banc-arbitrage.exe');
  if (!fs.existsSync(exe)) return t.skip('banc pas construit (node scripts/dmdserver.mjs)');
  const run = spawnSync(exe, [], { encoding: 'utf8', windowsHide: true });
  assert.equal(run.status, 0, run.stdout);
  assert.match(run.stdout, /tout va bien/);
});

test('dmdserver : l’arbitre est branché (les clients de superposition ne sont jamais coupés, le plugin ne parle que par le serveur)', () => {
  const read = (...p: string[]) => fs.readFileSync(path.join(REPO_ROOT, ...p), 'utf8');
  const tcp = read('packages', 'dmdserver', 'src', 'serveur-tcp.h');
  assert.match(tcp, /m_arbitre\.Image\(/);
  assert.match(tcp, /!m_arbitre\.EstSuperposition\(c\.first\)/);
  assert.match(tcp, /m_arbitre\.Rendre\(/);
  // Le plugin n'envoie plus après OnGameEnd.
  const dmd = read('packages', 'vpx-vision3d', 'src', 'dmd-suivi.cpp');
  assert.match(dmd, /cyberpinball::pupdmd::finPartie\(\)/);
  assert.match(read('packages', 'vpx-vision3d', 'src', 'pup-dmd-envoi.h'), /CLIENT_SUPERPOSITION = 2/);
});

// Le vrai serveur, comme dans dmdserver.test.ts : DLL de VPX (CYBERPINBALL_VPX_DMDUTIL ou tmp/vpx-dmdutil).
const vpxDmdutil = process.env.CYBERPINBALL_VPX_DMDUTIL || path.join(REPO_ROOT, 'tmp', 'vpx-dmdutil');
const serverExe = path.join(dmdserverRelease, 'cyberpinball-dmdserver.exe');
const PIN2DMD: ObservedUsbDevice = { instanceId: 'USB\\VID_0314&PID_E457\\5&1&0&2', vid: 0x0314, pid: 0xe457, service: 'WinUSB' };

const solid = (rgb: [number, number, number], disconnectOthers = 0): Buffer => {
  const pixels = Buffer.alloc(128 * 32 * 3);
  for (let i = 0; i < pixels.length; i += 3) pixels.set(rgb, i);
  return Buffer.concat([dmdStreamHeader(128, 32, pixels.length, disconnectOthers), pixels]);
};

test(
  'cyberpinball-dmdserver : la superposition PuP garde le PIN2DMD, puis la table le retrouve avec sa dernière image (carte simulée)',
  { skip: (!fs.existsSync(serverExe) && 'non construit') || (!fs.existsSync(path.join(vpxDmdutil, 'dmdutil64.dll')) && 'DLL de VPX absente'), timeout: 40_000 },
  async () => {
    const dir = path.join(REPO_ROOT, 'tmp', 'essai-pup-dmd');
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });
    const ini = path.join(dir, 'dmdserver.ini');
    fs.writeFileSync(ini, dmdServerIni([PIN2DMD], undefined));
    const packet = path.join(dir, 'paquet.bin');
    const port = await freePort();
    const child = spawn(serverExe, ['-d', vpxDmdutil, '-c', ini, '-p', String(port), '-w', '-l', '--pin2dmd-essai', packet], { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
    let log = '';
    child.stderr.on('data', (d: Buffer) => (log += d.toString('utf8')));
    const SIZE = 4 + 2048 * 6;
    const packets = (): Buffer[] => {
      if (!fs.existsSync(packet)) return [];
      const all = fs.readFileSync(packet);
      return Array.from({ length: Math.floor(all.length / SIZE) }, (_, i) => all.subarray(i * SIZE, (i + 1) * SIZE));
    };
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    const sockets: net.Socket[] = [];
    try {
      // 1. La table (le front-end) : une image orange, qui arrive.
      const table = await connectWithin(port, 15_000);
      sockets.push(table);
      let tableImage: Buffer | undefined;
      for (let i = 0; i < 50 && !tableImage; i++) {
        table.write(solid([255, 128, 0]));
        await wait(200);
        tableImage = packets()[0];
      }
      assert.ok(tableImage, `aucun paquet de la table ; journal :\n${log.slice(0, 2000)}`);

      // 2. La superposition PuP (bleue) arrive et envoie : elle prend l'afficheur sans couper la table.
      const overlay = await connectWithin(port, 5_000);
      sockets.push(overlay);
      let tableClosed = false;
      table.once('close', () => (tableClosed = true));
      for (let i = 0; i < 12; i++) {
        overlay.write(solid([0, 60, 255], DMDSTREAM_SUPERPOSITION));
        await wait(100);
      }
      let during = packets();
      const blue = during[during.length - 1]!;
      assert.ok(!blue.equals(tableImage), 'la superposition est à l’afficheur');
      // 3. Pendant ce temps la table envoie une autre image (verte) : gardée, pas affichée.
      table.write(solid([0, 255, 0]));
      for (let i = 0; i < 5; i++) {
        overlay.write(solid([0, 60, 255], DMDSTREAM_SUPERPOSITION));
        await wait(100);
      }
      during = packets();
      assert.ok(during[during.length - 1]!.equals(blue), 'la table ne passe pas devant la superposition');
      assert.equal(tableClosed, false, 'la superposition ne coupe pas la table');

      // 4. La superposition se tait : environ une seconde après, la dernière image de la table (verte) revient.
      const before = packets().length;
      await wait(2500);
      const after = packets();
      assert.ok(after.length > before, `l’afficheur n’est pas rendu à la table ; journal :\n${log.slice(-2000)}`);
      const last = after[after.length - 1]!;
      assert.ok(!last.equals(blue) && !last.equals(tableImage), 'la dernière image de la table (verte) est rejouée');
      assert.match(log, /superposition PuP/);
      assert.match(log, /l'afficheur revient a la table/);
      assert.doesNotMatch(log, /Error accepting connection/);
    } finally {
      for (const s of sockets) s.destroy();
      child.kill();
    }
  },
);

function freePort(): Promise<number> {
  return new Promise((resolve) => {
    const s = net.createServer();
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address() as net.AddressInfo;
      s.close(() => resolve(port));
    });
  });
}

async function connectWithin(port: number, ms: number): Promise<net.Socket> {
  const deadline = Date.now() + ms;
  for (;;) {
    try {
      return await new Promise<net.Socket>((resolve, reject) => {
        const s = net.connect({ host: '127.0.0.1', port }, () => resolve(s));
        s.once('error', reject);
      });
    } catch (error) {
      if (Date.now() > deadline) throw error;
      await wait200();
    }
  }
}

const wait200 = () => new Promise((r) => setTimeout(r, 200));
