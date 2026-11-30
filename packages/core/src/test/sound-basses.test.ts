// Étape « Son » de l'assistant (30/11/2026, retour d'un joueur du forum) : un bip aigu fait à peine vibrer
// un exciter, un petit transducteur ; l'arrière et les côtés sonnent donc en coups graves qu'on compte
// (trois à gauche, trois plus aigus à droite), et l'option SSF dit en clair ce qu'elle fait, en français
// comme en anglais.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';
import * as vm from 'node:vm';
import { REPO_ROOT } from './i18n-scan';
import { setLanguage } from '../i18n';
import { audioFriendlyName } from '../audio';
import { proposeAudioSetups } from '../audio-setups';
import type { ObservedAudioJack, ObservedAudioOutput } from '../model';
import { devPcDisplays } from './fixtures';

const soundJs = fs.readFileSync(path.join(REPO_ROOT, 'app', 'renderer', 'sound.js'), 'utf8');
const wizardSource = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'wizard.ts'), 'utf8');

interface Hit {
  type: string;
  base: number;
  start: number;
  channel: number | undefined;
}

/** Joue une commande de sound.js dans une fenêtre simulée : les oscillateurs lancés par la première salve. */
async function play(command: Record<string, unknown>): Promise<Hit[]> {
  const hits: (Hit & { node: unknown })[] = [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const node = (extra: object = {}): any => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const n: any = { connections: [] as unknown[], ...extra };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    n.connect = (to: any, _out?: number, input?: number) => {
      n.connections.push(to);
      if (input !== undefined && to.isMerger) n.channel = input;
      return to;
    };
    return n;
  };
  const param = (init: number) => ({
    value: init,
    setValueAtTime(v: number) {
      this.value = v;
    },
    linearRampToValueAtTime() {},
    exponentialRampToValueAtTime() {},
  });
  let handler: ((c: unknown) => Promise<void>) | undefined;
  class FakeContext {
    currentTime = 0;
    destination = node({ maxChannelCount: 8 });
    async setSinkId() {}
    async resume() {}
    async close() {}
    createGain() {
      return node({ gain: param(1) });
    }
    createChannelMerger() {
      return node({ isMerger: true });
    }
    createOscillator() {
      const osc = node({ frequency: param(0), type: 'sine', stop() {} });
      osc.start = (at: number) => hits.push({ type: osc.type, base: osc.frequency.value, start: at, channel: undefined, node: osc });
      return osc;
    }
  }
  const sandbox = {
    window: { cyber: { onSound: (h: typeof handler) => { handler = h; }, soundStatus: () => {} } },
    navigator: { mediaDevices: { enumerateDevices: async () => [{ kind: 'audiooutput', deviceId: 'carte', label: 'Haut-parleurs' }] } },
    AudioContext: FakeContext,
    setInterval: () => 1,
    clearInterval: () => {},
  };
  vm.runInNewContext(soundJs, sandbox);
  handler!(command);
  // Le gestionnaire ne rend pas sa promesse : on laisse passer les étapes asynchrones (sorties, sink, resume).
  await new Promise((done) => setTimeout(done, 50));
  // Le canal d'un oscillateur : celui du mélangeur où aboutit sa chaîne de gains.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const channelOf = (n: any, seen = new Set<unknown>()): number | undefined => {
    if (seen.has(n)) return undefined;
    seen.add(n);
    if (n.channel !== undefined) return n.channel;
    for (const to of n.connections) {
      const found = channelOf(to, seen);
      if (found !== undefined) return found;
    }
    return undefined;
  };
  return hits.map((h) => ({ type: h.type, base: h.base, start: h.start, channel: channelOf(h.node) }));
}

const channelCommand = (bass: boolean) => ({ kind: 'channel', key: 'k', friendlyName: 'Haut-parleurs', channels: 8, left: 4, right: 5, bass });

test('test des basses : trois coups graves distincts à gauche, puis trois plus aigus à droite', async () => {
  const hits = await play(channelCommand(true));
  const thumps = hits.filter((h) => h.type === 'sine');
  const left = thumps.filter((h) => h.channel === 4);
  const right = thumps.filter((h) => h.channel === 5);
  assert.equal(left.length, 3, 'trois coups à gauche');
  assert.equal(right.length, 3, 'trois coups à droite');
  for (const side of [left, right]) {
    const starts = side.map((h) => h.start).sort((a, b) => a - b);
    for (let i = 1; i < starts.length; i++) assert.ok(starts[i]! - starts[i - 1]! >= 0.15, 'coups assez espacés pour être comptés');
  }
  assert.ok(Math.max(...left.map((h) => h.start)) < Math.min(...right.map((h) => h.start)), 'gauche d’abord, puis droite');
  assert.ok(Math.max(...[...left, ...right].map((h) => h.base)) <= 200, 'coups graves');
  assert.equal(hits.filter((h) => h.type === 'triangle').length, 6, 'un harmonique par coup : un petit transducteur ne rend pas le seul fondamental');
  assert.ok(Math.min(...right.map((h) => h.base)) > Math.max(...left.map((h) => h.base)) * 0.9, 'plus aigus à droite');
});

test('sans basses : un bip à gauche, un plus aigu à droite, comme avant', async () => {
  const hits = await play(channelCommand(false));
  assert.equal(hits.length, 2);
  assert.ok(hits.every((h) => h.type === 'triangle'));
});

test('l’assistant demande les coups graves pour l’arrière et les côtés, jamais pour le fronton, et les dit au joueur', () => {
  assert.match(wizardSource, /const bassPair = \(pair: SpeakerPair\): boolean => pair !== 'front';/);
  assert.match(wizardSource, /bass: bassPair\(pair\.pair\)/);
  const { quickCheckTexts } = require(path.join(REPO_ROOT, 'app', 'dist', 'sound-setups.js')) as { quickCheckTexts(place: string): { step: string } };
  for (const [lang, expected] of [['fr', /Trois coups graves/], ['en', /Three low thumps/]] as const) {
    setLanguage(lang);
    for (const place of ['lockbar', 'top']) assert.match(quickCheckTexts(place).step, expected, `${lang} ${place}`);
  }
  setLanguage('fr');
});

test('l’option SSF dit ce qu’elle fait : des exciters font vibrer la caisse, et la carte sans exciters le dit', () => {
  const jack = (channelMapping: number, connected: boolean, geoLocation = 1): ObservedAudioJack => ({ channelMapping, color: 0, geoLocation, connected });
  const realtek: ObservedAudioOutput = {
    endpointId: '{0.0.0.00000000}.{realtek}',
    friendlyName: audioFriendlyName('Haut-parleurs', 'Realtek High Definition Audio'),
    deviceDesc: 'Haut-parleurs',
    interfaceName: 'Realtek High Definition Audio',
    bus: 'HDAUDIO',
    formFactor: 1,
    channels: 2,
    channelMask: 0x3,
    // Prises verte, noire et grise branchées : quatre exciters possibles.
    jacks: [jack(0x3, true), jack(0x30, true), jack(0xc, false), jack(0x600, true), jack(0x3, true, 2)],
  };
  const outputs = [realtek];
  for (const lang of ['fr', 'en'] as const) {
    setLanguage(lang);
    const setups = proposeAudioSetups({ outputs, displays: devPcDisplays() });
    const ssf = setups.find((s) => s.playfieldMode === 'ssf');
    assert.ok(ssf, `${lang} : une proposition SSF`);
    assert.match(ssf.title, /exciters/i, `${lang} : le titre parle d’exciters`);
    assert.match(ssf.title, /SSF/);
    assert.match(ssf.detail ?? '', lang === 'fr' ? /vibrer la caisse/ : /vibrate/, `${lang} : le détail dit l’effet`);
    const stereo = setups.find((s) => s.id === 'card');
    if (stereo) assert.match(stereo.detail ?? '', lang === 'fr' ? /Sans exciters/ : /Without exciters/, `${lang} : la stéréo dit qu’elle est sans exciters`);
  }
  setLanguage('fr');
});
