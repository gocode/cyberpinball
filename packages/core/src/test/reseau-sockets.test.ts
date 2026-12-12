// garde-depot : relit les sources de tout le dépôt ; passée à chaque vérification de branche, où qu'elle soit rangée (scripts/verifier.mjs)
// Seul le réseau des bornes (app/src/social-net.ts) ouvre des sockets ; chaque exception est décrite et bornée ici.
// À part de social-net.test.ts (plus d'une demi-minute, lancé par le train) pour passer à chaque branche.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';
import { DMDSERVER_ADDR } from '../dmdserver';
import { REPO_ROOT } from './i18n-scan';

test('seul social-net.ts ouvre des sockets réseau, et Hyperswarm n’est chargé que par lui', () => {
  const dirs = [path.join(REPO_ROOT, 'app', 'src'), path.join(REPO_ROOT, 'packages', 'core', 'src'), path.join(REPO_ROOT, 'packages', 'win-displays', 'src'), path.join(REPO_ROOT, 'packages', 'installer', 'src')];
  const offenders: string[] = [];
  for (const dir of dirs) {
    for (const name of fs.readdirSync(dir)) {
      if (!name.endsWith('.ts') || name === 'social-net.ts') continue;
      const text = fs.readFileSync(path.join(dir, name), 'utf8');
      // vpx-inspector.ts : une connexion de client à 127.0.0.1 seulement (un port libre pour l'inspector de VPX), jamais d'écoute.
      if (name === 'vpx-inspector.ts' && dir.endsWith(path.join('app', 'src'))) {
        const uses = [...text.matchAll(/\bnet\.(\w+)\(([^)]{0,40})/g)].map((m) => `${m[1]}(${m[2]}`);
        if (uses.length === 1 && uses[0] === "connect({ host: '127.0.0.1', port }" && !/\.listen\(|createServer|node:dgram/.test(text)) continue;
      }
      // vision3d.ts : envoi UDP au plugin VPX sur 127.0.0.1 seulement (format opentrack), jamais d'écoute ni de port ouvert.
      if (name === 'vision3d.ts' && dir.endsWith(path.join('app', 'src'))) {
        const sends = [...text.matchAll(/\.send\(([^;]*)\);/g)].map((m) => m[1]!);
        if (/dgram\.createSocket\('udp4'\)/.test(text) && sends.length === 1 && sends[0]!.endsWith("'127.0.0.1'") && !/\.bind\(|\.listen\(|createServer|node:net/.test(text)) continue;
      }
      // dmd-server.ts : le menu, client de dmdserver (image du menu sur le DMD réel) sur 127.0.0.1 seulement
      // (DMDSERVER_ADDR), jamais d'écoute ; le serveur lui-même n'écoute que sur 127.0.0.1 (dmdserver.ini, Addr).
      if (name === 'dmd-server.ts' && dir.endsWith(path.join('app', 'src'))) {
        const uses = [...text.matchAll(/\bnet\.(\w+)\(([^)]{0,60})/g)].map((m) => `${m[1]}(${m[2]}`);
        const local = uses.length > 0 && uses.every((u) => u.startsWith('connect({ host: this.options.host ?? DMDSERVER_ADDR,'));
        if (local && DMDSERVER_ADDR === '127.0.0.1' && !/\.listen\(|createServer|node:dgram/.test(text)) continue;
      }
      // mdns-responder.ts : le nom de la borne (« cyberpinball.local ») sur UDP 5353, partagé avec Windows ;
      // il ne répond qu'à son nom, par son adresse, et n'ouvre ni serveur ni connexion.
      if (name === 'mdns-responder.ts' && dir.endsWith(path.join('app', 'src'))) {
        const binds = [...text.matchAll(/\.bind\(([^,)]*)/g)].map((m) => m[1]);
        if (binds.length === 1 && binds[0] === 'MDNS_PORT' && !/\.listen\(|createServer|node:net|\.connect\(/.test(text)) continue;
      }
      // led-live.ts : envoi Art-Net (UDP 6454) au contrôleur de LED décrit dans Cabinet.xml (WLED, ESP…), sur
      // le réseau local ; une seule socket, liée au port 0 (éphémère, pour envoyer), qui n'écoute rien
      // (aucun « message ») et n'ouvre ni serveur ni connexion TCP. Exception validée le 25/11/2026.
      if (name === 'led-live.ts' && dir.endsWith(path.join('app', 'src'))) {
        const sockets = [...text.matchAll(/dgram\.createSocket\(([^)]*)\)/g)].map((m) => m[1]);
        const binds = [...text.matchAll(/\.bind\(([^,)]*)/g)].map((m) => m[1]);
        const sends = [...text.matchAll(/socket\.send\(([^)]*)\)/g)].map((m) => m[1]);
        if (sockets.length === 1 && sockets[0] === "'udp4'" && binds.length === 1 && binds[0] === '0' && sends.length === 1 && sends[0] === 'data, port, address, (error' && !/\.listen\(|createServer|node:net|\.on\(['"]message|\.connect\(/.test(text)) continue;
      }
      if (/node:(dgram|net)['"]|require\(['"](hyperswarm|hyperdht|protomux|@hyperswarm\/secret-stream)/.test(text) || /from ['"](hyperswarm|hyperdht|protomux|@hyperswarm\/secret-stream)['"]/.test(text)) offenders.push(path.relative(REPO_ROOT, path.join(dir, name)));
    }
  }
  assert.deepEqual(offenders, []);
});
