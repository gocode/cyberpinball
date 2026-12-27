import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as path from 'node:path';

const app = path.resolve(__dirname, '../../../../app/dist');
const mx = require(path.join(app, 'led-dudescab-mx.js'));
const { createLedService } = require(path.join(app, 'led-live.js'));

function layout() {
  const descriptor = [
    4, ...Buffer.from('Back'), 2, 0, 1, 0, 5, 0, 0, 3, 50, 2, 0, 1, 0, 2, 1, 0,
  ];
  return mx.parseDudesCabMx(Buffer.from([2, 0, 6, 1, 8, 7]), Buffer.from([1, 0, 0, 8, 0x70, 0x17]),
    Buffer.from([1, 2, 30, 0, 0, 0, 0, 100, 75, 1, ...descriptor]));
}

test('reads MX geometry and splits a strip across physical data lines', () => {
  const leds = layout();
  assert.equal(mx.isDudesCabMx(leds), true);
  assert.deepEqual(leds.strips[0].segments, [{ line: 0, pixels: 1 }, { line: 2, pixels: 1 }]);
  assert.equal(leds.strips[0].colorOrder, 'GRB');
  const previous = new Map<number, Buffer>();
  const pixels = [Uint8Array.of(200, 80, 10, 30, 50, 100)];
  const packets = mx.encodeDudesCabMxFrame(leds, pixels, 1, previous);
  assert.deepEqual([...packets[0]], [2, 0, 0, 1, 0, 40, 100, 5, 2, 0, 1, 0, 25, 15, 50]);
  assert.deepEqual(mx.encodeDudesCabMxFrame(leds, pixels, 1, previous), []);
});

test('fragments a payload within Windows HID report size', () => {
  const data = Buffer.alloc(118, 7);
  const fragments: Buffer[] = [...mx.dudesCabMxReports(104, data)];
  assert.deepEqual(fragments.map((report) => report.length), [64, 64, 5]);
  assert.deepEqual([...fragments[1]!.subarray(0, 5)], [5, 104, 1, 3, 59]);
  assert.deepEqual(Buffer.concat(fragments.map((report) => report.subarray(5))), data);
});

test('releases the MX interface before play and resumes it after returning to the menu', async () => {
  const events: string[] = [];
  const service = createLedService({
    manual: true, resumeDelayMs: 0,
    openDudesCabMx() {
      events.push('open');
      return {
        async send() { events.push('send'); },
        async off() { events.push('off'); },
        close() { events.push('close'); },
      };
    },
  });
  service.configure(layout());
  await service.start();
  await service.gameStarted();
  assert.equal(service.status().state, 'paused-by-game');
  assert.deepEqual(events, ['open', 'send', 'off', 'close']);
  const resumed = new Promise<void>((resolve) => {
    service.onStatus((status: { state: string }) => { if (status.state === 'running') resolve(); });
  });
  service.gameEnded();
  await resumed;
  await service.stop();
  assert.deepEqual(events, ['open', 'send', 'off', 'close', 'open', 'send', 'off', 'close']);
});

test('une DudesCab muette ne retient pas le jeu, et sa poignée n’est fermée qu’après l’écriture en cours', async () => {
  const events: string[] = [];
  let release = () => {};
  const channel = mx.createDudesCabMxChannel({
    write: () => new Promise<void>((resolve) => { events.push('write'); release = resolve; }),
    close: () => { events.push('close'); },
  }, 20);
  const frame = channel.send(104, Buffer.alloc(200));
  const off = channel.send(103);
  await assert.rejects(frame);
  await assert.rejects(off);
  channel.close();
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(events, ['write'], 'jamais de fermeture pendant une écriture');
  release();
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(events, ['write', 'close'], 'plus aucun rapport après le délai, puis la poignée est rendue');
});

test('les messages partent un par un, sans mêler leurs rapports', async () => {
  const commands: number[] = [];
  const channel = mx.createDudesCabMxChannel({
    write: async (report: Buffer) => { commands.push(report[1]!); },
    close: () => {},
  });
  await Promise.all([channel.send(104, Buffer.alloc(100)), channel.send(103)]);
  assert.deepEqual(commands, [104, 104, 103]);
});

test('sans DudesCab branchée, rien n’est cherché ni chargé', () => {
  assert.equal(mx.dudesCabPlugged(undefined), false);
  assert.equal(mx.dudesCabPlugged([{ vid: 0x1209, pid: 0xeaea }]), false);
  assert.equal(mx.dudesCabPlugged([{ vid: 0x2e8a, pid: 0x106f }]), true);
});

// Horloge à la main : chaque écriture « dure » ce qu'on dit, sans attendre.
function clocked(ctx: { mock: { method(o: object, n: string, f: () => number): unknown } }, delays: (report: Buffer) => number) {
  let now = 0;
  ctx.mock.method(performance, 'now', () => now);
  const reports: Buffer[] = [];
  const events: string[] = [];
  const pipe = {
    async write(report: Buffer) { reports.push(report); events.push(String(report[1])); now += delays(report); },
    close() { events.push('close'); },
  };
  return { reports, events, pipe, elapsed: () => now };
}

test('une image qui avance se termine au-delà de 800 ms, dans une limite de 2 400 ms', async (ctx) => {
  const { reports, pipe } = clocked(ctx, () => 300);
  const channel = mx.createDudesCabMxChannel(pipe);
  await channel.send(104, Buffer.alloc(6 * 59));
  assert.equal(reports.length, 7, '2 100 ms, 300 ms par rapport');
  reports.length = 0;
  await assert.rejects(channel.send(104, Buffer.alloc(10 * 59)), (e: { detail: string }) => /commande 104, rapport 8\/11, 300 ms pour ce rapport, 2400 ms en tout/.test(e.detail));
  assert.equal(reports.length, 8, 'plus rien après la limite');
  await assert.rejects(channel.send(103));
  assert.equal(reports.length, 8, 'rien à la suite d’une image incomplète');
});

test('une écriture rendue après son délai arrête l’envoi, même si la minuterie n’a pas encore tourné', async (ctx) => {
  for (const [command, delay, count] of [[104, 801, 1], [104, 2409, 1], [103, 450, 2]] as const) {
    const { reports, pipe } = clocked(ctx, () => delay);
    const channel = mx.createDudesCabMxChannel(pipe);
    await assert.rejects(channel.send(command, Buffer.alloc(200)));
    assert.equal(reports.length, count);
    ctx.mock.restoreAll();
  }
});

test('l’extinction a son propre délai : l’attente de l’image en cours ne le consomme pas', async (ctx) => {
  const { events, pipe, elapsed } = clocked(ctx, (report) => (report[1] === 104 ? 500 : 700));
  const channel = mx.createDudesCabMxChannel(pipe);
  await Promise.all([channel.send(104, Buffer.alloc(3 * 59)), channel.send(103)]);
  assert.deepEqual(events, ['104', '104', '104', '104', '103']);
  assert.ok(elapsed() <= mx.DUDESCAB_MX_RELEASE_MS);
});

test('vraies minuteries : une image lente mais régulière passe, puis l’extinction', async () => {
  const commands: number[] = [];
  const channel = mx.createDudesCabMxChannel({
    write: (report: Buffer) => new Promise<void>((resolve) => { commands.push(report[1]!); setTimeout(resolve, 100); }),
    close: () => {},
  }, 400);
  await Promise.all([channel.send(104, Buffer.alloc(5 * 59)), channel.send(103)]);
  assert.deepEqual(commands, [104, 104, 104, 104, 104, 104, 103]);
});

test('une écriture en échec annule la file, et la poignée n’est fermée qu’une fois', async () => {
  const events: string[] = [];
  const channel = mx.createDudesCabMxChannel({
    async write(report: Buffer) { events.push(String(report[1])); throw new Error('short write'); },
    close() { events.push('close'); },
  });
  const results = await Promise.allSettled([channel.send(104, Buffer.alloc(118)), channel.send(103)]);
  assert.deepEqual(results.map((r) => r.status), ['rejected', 'rejected']);
  channel.close();
  channel.close();
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(events, ['104', 'close']);
});

test('une partie qui commence en pleine image : la commande en cours finit, le reste est abandonné, puis extinction et fermeture', async () => {
  // Deux lignes de 3 000 LED toutes différentes : une image en deux commandes 104.
  const strip = { name: 'Back', width: 3000, height: 1, output: 1, dofOutput: 5, arrangement: 'LeftRightTopDown', colorOrder: 'RGB', brightness: 100 };
  const leds = { controller: 'DudesCab', port: '', strips: [0, 1].map((line) => ({ ...strip, name: `S${line}`, output: line + 1, segments: [{ line, pixels: 3000 }] })) };
  const commands: string[] = [];
  let started = () => {};
  const underWay = new Promise<void>((resolve) => { started = resolve; });
  const service = createLedService({
    manual: true,
    openDudesCabMx: () => mx.createDudesCabMxLink(leds, mx.createDudesCabMxChannel({
      async write(report: Buffer) {
        if (report[2] === 0) commands.push(String(report[1]));
        if (report[2] === 5) { started(); await new Promise((resolve) => setTimeout(resolve, 30)); }
      },
      close: () => { commands.push('close'); },
    })),
  });
  service.configure(leds);
  const noise = Uint8Array.from({ length: 9000 }, (_, i) => (i * 7 + (i >> 8)) & 255);
  service.setFrame('#0', noise);
  service.setFrame('#1', noise);
  assert.equal(mx.encodeDudesCabMxFrame(leds, [noise, noise], 1, new Map()).length, 2);
  const running = service.start();
  await underWay;
  await service.gameStarted();
  await running;
  assert.deepEqual(commands, ['104', '103', 'close']);
  assert.equal(service.status().state, 'paused-by-game');
});

test('DOFLinx attend au moins le temps le plus long pour rendre la carte', () => {
  const { RELEASE_LEDS_MS } = require(path.join(app, 'doflinx-run.js'));
  assert.ok(RELEASE_LEDS_MS > mx.DUDESCAB_MX_RELEASE_MS);
});

test('découpage en rapports : multiples exacts, dernier octet, taille maximale et dépassement', () => {
  for (const size of [0, 1, 58, 59, 60, 118, 59 * 46 - 1, 59 * 255 - 1]) {
    const data = Buffer.from(Array.from({ length: size }, (_, i) => i % 251));
    const reports: Buffer[] = [...mx.dudesCabMxReports(104, data)];
    assert.equal(reports.length, Math.floor(size / 59) + 1);
    assert.ok(reports.every((r, i) => r.length <= 64 && r[2] === i && r[3] === reports.length && r[4] === r.length - 5));
    assert.deepEqual(Buffer.concat(reports.map((r) => r.subarray(5))), data);
  }
  assert.throws(() => [...mx.dudesCabMxReports(104, Buffer.alloc(59 * 255))], /overflow/);
});
