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

test('MX 104: progress extends the idle deadline, with a separate hard limit', async (ctx) => {
  let now = 0;
  ctx.mock.method(performance, 'now', () => now);
  const parts: number[] = [];
  const channel = mx.createDudesCabMxChannel({
    async write(report: Buffer) { parts.push(report[2]!); now += 300; },
    close() {},
  });
  try {
    await channel.send(104, Buffer.alloc(6 * 59));
    assert.deepEqual(parts, [0, 1, 2, 3, 4, 5, 6]);
    parts.length = 0;
    await assert.rejects(channel.send(104, Buffer.alloc(10 * 59)));
    assert.deepEqual(parts, [0, 1, 2, 3, 4, 5, 6, 7]);
    await assert.rejects(channel.send(104));
  } finally { channel.close(); }
});

test('MX: late callbacks cannot send another fragment, even before timers run', async (ctx) => {
  let now = 0;
  ctx.mock.method(performance, 'now', () => now);
  for (const [command, delay, count] of [[104, 2409, 1], [104, 801, 1], [103, 450, 2]] as const) {
    let calls = 0;
    const channel = mx.createDudesCabMxChannel({
      async write() { calls++; now += delay; },
      close() {},
    });
    try {
      await assert.rejects(channel.send(command, Buffer.alloc(200)));
      assert.equal(calls, count);
    } finally { channel.close(); }
  }
});

test('MX: a failed write cancels queued traffic and closes the handle once', async () => {
  const calls: number[] = [];
  const channel = mx.createDudesCabMxChannel({
    async write(report: Buffer) { calls.push(report[1]!); throw new Error('short write'); },
    close() { calls.push(-1); },
  });
  const result = await Promise.allSettled([channel.send(104, Buffer.alloc(118)), channel.send(103)]);
  assert.deepEqual(result.map(r => r.status), ['rejected', 'rejected']);
  channel.close();
  channel.close();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(calls, [104, -1]);
});

test('MX 104: exact multiples, final byte, maximum report count and overflow', () => {
  for (const n of [0, 1, 58, 59, 60, 117, 118, 119, 59 * 45, 59 * 46 - 1, 59 * 255 - 1]) {
    const data = Buffer.from(Array.from({ length: n }, (_, i) => i % 251));
    const reports: Buffer[] = [...mx.dudesCabMxReports(104, data)];
    assert.equal(reports.length, Math.floor(n / 59) + 1);
    reports.forEach((report, index) => {
      const expected = data.subarray(index * 59, (index + 1) * 59);
      assert.deepEqual([...report.subarray(0, 5)], [5, 104, index, reports.length, expected.length]);
      assert.deepEqual(report.subarray(5), expected);
      assert.ok(report.length <= 64);
    });
  }
  assert.throws(() => [...mx.dudesCabMxReports(104, Buffer.alloc(59 * 255))], /overflow/);
});
