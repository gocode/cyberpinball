// Télécommande et pare-feu (issue 20 du 10/12/2026) : Windows avait posé ses règles « Autoriser
// l'accès » sur le seul profil Public ; Cyber jugeait l'état « partiel », la télécommande restait
// « indisponible », même après une règle ajoutée à la main, tant qu'on ne relançait pas Cyber.
//
// Ici : l'écran dit l'état réel et le profil, propose « Autoriser » ; l'état est relu à chaque essai
// d'écoute tant qu'il n'est pas « allowed » ; la règle posée, la télécommande écoute sans relance.
// Aucun essai ne touche le vrai pare-feu : l'état est celui qu'on lui donne.

import assert from 'node:assert/strict';
import * as path from 'node:path';
import { test } from 'node:test';
import { createKeptPhones } from '../remote-kept';
import { firewallStateText } from '../firewall-profile';
import { REPO_ROOT } from './i18n-scan';
import { fakeMenuTarget } from './doublures';

interface Remote {
  setMenu(menu: Record<string, unknown>): void;
  show(surface: string, on: boolean): void;
  bar(): { phase: string; line: string } | undefined;
  address(): { host: string; port: number } | undefined;
  firewallToAllow(): boolean;
  retryListen(): void;
  close(): void;
}
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { createPhoneRemote } = require(path.join(REPO_ROOT, 'app', 'dist', 'phone-remote.js')) as { createPhoneRemote(opts: Record<string, unknown>): Remote };

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));
const MENU = fakeMenuTarget({ phase: () => 'menu', screen: () => ({ title: 'Menu' }), uploadDir: () => ({ refused: '' }) });
async function until(what: string, ok: () => boolean, ms = 8000): Promise<void> {
  for (const end = Date.now() + ms; !ok(); await delay(50)) if (Date.now() > end) throw new Error(`délai dépassé : ${what}`);
}

test('télécommande : autorisé sur le seul réseau public, ton réseau est privé → la raison, « Autoriser », puis l’écoute sans relance', { timeout: 30_000 }, async () => {
  let state: string = 'partial';
  let reads = 0;
  const why = () => firewallStateText({ state: state as never, active: 2, allowed: 4, blocked: 0 });
  const remote = createPhoneRemote({
    mode: () => 'lan',
    port: 0,
    interfaces: () => ({ Ethernet: [{ address: '192.168.68.54', netmask: '255.255.255.0', family: 'IPv4', mac: '00:00:00:00:00:00', internal: false, cidr: '192.168.68.54/24' }] }),
    firewall: async () => {
      reads++;
      return state;
    },
    firewallWhy: why,
    kept: createKeptPhones(undefined),
    log: () => undefined,
  });
  remote.setMenu(MENU);
  remote.show('menu', true);
  try {
    await until('le refus affiché', () => remote.bar()?.phase === 'off' && /réseau public/.test(remote.bar()?.line ?? ''));
    assert.match(remote.bar()!.line, /ton réseau est privé/, 'l’état réel et le profil, pas une phrase vague');
    assert.ok(remote.firewallToAllow(), 'l’écran de la télécommande propose « Autoriser »');
    assert.equal(remote.address(), undefined);
    // Une règle ajoutée à la main dans Windows : relue à l'essai suivant, sans redémarrage.
    state = 'allowed';
    const before = reads;
    remote.retryListen();
    await until('l’écoute ouverte', () => remote.address() !== undefined);
    assert.ok(reads > before, 'l’état est relu à chaque essai');
    assert.ok(!remote.firewallToAllow(), 'plus rien à autoriser');
    assert.ok(!/Indisponible/.test(remote.bar()?.line ?? ''), 'plus de message de refus');
  } finally {
    remote.close();
  }
});
