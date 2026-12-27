import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  LED_ARRANGEMENTS, t, type CabinetLeds, type LedColorOrder, type LedFrame, type LedStripSpec,
} from '@cyberpinball/core';

// UMX over HID, as implemented by libdof's DudesCab and UMXDudesCabDevice.
// The RGB interface is separate from the controller's PWM and input interfaces.
const USB_VENDOR = 0x2e8a;
const USB_PRODUCT = 0x106f;
const REPORT_ID = 5;
const REPORT_BYTES = 64;
const HEADER_BYTES = 5;
const MAX_PAYLOAD_BYTES = (REPORT_BYTES - HEADER_BYTES) * 255 - 1;
const VERSION = 3;
const HANDSHAKE = 100;
const GET_INFO = 101;
const GET_CONFIG = 102;
const ALL_OFF = 103;
const FRAME = 104;
// Sans un rapport de plus accepté dans ce délai, la carte est tenue pour muette : une partie ne doit jamais attendre ses LED.
export const DUDESCAB_MX_TIMEOUT_MS = 800;
// Une image tient en 255 rapports au plus : tant qu'elle avance elle se termine, dans cette limite.
const FRAME_TIMEOUTS = 3;
/** Le plus long pour rendre la carte : l'image en cours, puis l'extinction. */
export const DUDESCAB_MX_RELEASE_MS = (FRAME_TIMEOUTS + 1) * DUDESCAB_MX_TIMEOUT_MS;
const COLOR_ORDERS: readonly LedColorOrder[] = ['RGB', 'RBG', 'GRB', 'GBR', 'BRG', 'BGR'];

interface Segment { line: number; pixels: number }
interface MxStrip extends LedStripSpec { segments: Segment[] }
export interface DudesCabMxLeds extends CabinetLeds {
  controller: 'DudesCab';
  strips: MxStrip[];
}
export interface DudesCabMxLink {
  send(frame: LedFrame, master: number): Promise<void>;
  off(): Promise<void>;
  close(): void;
}
export interface DudesCabMxDevice {
  leds: DudesCabMxLeds;
  open(): DudesCabMxLink;
}

/** Une DudesCab est-elle branchée ? Sans elle, la bibliothèque de VPX n'est même pas chargée. */
export function dudesCabPlugged(devices: readonly { vid: number; pid: number }[] | undefined): boolean {
  return Boolean(devices?.some((d) => d.vid === USB_VENDOR && d.pid === USB_PRODUCT));
}

export function isDudesCabMx(leds: CabinetLeds | undefined): leds is DudesCabMxLeds {
  return leds?.controller === 'DudesCab' && leds.strips.length > 0 &&
    leds.strips.every((strip) => Array.isArray((strip as Partial<MxStrip>).segments));
}

export function parseDudesCabMx(version: Buffer, info: Buffer, config: Buffer): DudesCabMxLeds | undefined {
  const maxLines = info.readUInt8(3);
  const maxPixels = info.readUInt16LE(4);
  if (!config.readUInt8(0)) return undefined;
  if (maxLines < 1 || maxLines > 8 || maxPixels < 1 || maxPixels > 6000) throw new Error('Invalid UMX capacity');
  let offset = (version[5] ?? 0) >= 7 ? 9 : 8;
  const byte = () => config.readUInt8(offset++);
  const word = () => {
    const value = config.readUInt16LE(offset);
    offset += 2;
    return value;
  };
  const count = byte();
  if (count > 64) throw new Error('Invalid UMX strip count');
  if (!count) return undefined;
  let total = 0;
  const strips = Array.from({ length: count }, (): MxStrip => {
    const nameLength = byte();
    const name = config.toString('utf8', offset, offset + nameLength);
    offset += nameLength;
    const width = word();
    const height = word();
    const dofOutput = byte();
    byte(); // VPX fade curve; Cyber renders its own frames.
    const arrangement = LED_ARRANGEMENTS[byte()];
    const colorOrder = COLOR_ORDERS[byte() - 1];
    const brightness = byte();
    const segments = Array.from({ length: byte() }, () => {
      const line = byte();
      const pixels = word();
      if (line >= maxLines || !pixels) throw new Error('Invalid UMX segment');
      return { line, pixels };
    });
    total += width * height;
    if (!name || !width || !height || !arrangement || !colorOrder || brightness > 100 ||
        segments.reduce((sum, segment) => sum + segment.pixels, 0) !== width * height || total > maxPixels)
      throw new Error('Invalid UMX strip geometry');
    return { name, width, height, output: segments[0]!.line + 1, dofOutput, arrangement, colorOrder, brightness, segments };
  });
  return { controller: 'DudesCab', strips, port: '' };
}

function encodeRuns(bytes: Buffer): Buffer {
  const runs: number[] = [];
  for (let at = 0; at < bytes.length;) {
    let end = at + 3;
    while (end < bytes.length && bytes[at] === bytes[end] && bytes[at + 1] === bytes[end + 1] && bytes[at + 2] === bytes[end + 2]) end += 3;
    const pixels = (end - at) / 3;
    runs.push(pixels & 255, pixels >>> 8, bytes[at]!, bytes[at + 1]!, bytes[at + 2]!);
    at = end;
  }
  return Buffer.from(runs);
}

export function encodeDudesCabMxFrame(leds: DudesCabMxLeds, frame: LedFrame, master: number, previous: Map<number, Buffer>): Buffer[] {
  const lines = new Map<number, Buffer[]>();
  leds.strips.forEach((strip, i) => {
    const rgb = frame[i]!;
    const corrected = Buffer.alloc(rgb.length);
    const gain = strip.brightness / 100 * master;
    const order = Array.from(strip.colorOrder, (channel) => 'RGB'.indexOf(channel));
    for (let pixel = 0; pixel < rgb.length; pixel += 3) {
      for (let channel = 0; channel < 3; channel++)
        corrected[pixel + channel] = Math.round(rgb[pixel + order[channel]!]! * gain);
    }
    let offset = 0;
    for (const segment of strip.segments) {
      const end = offset + 3 * segment.pixels;
      const parts = lines.get(segment.line) ?? [];
      parts.push(corrected.subarray(offset, end));
      lines.set(segment.line, parts);
      offset = end;
    }
  });
  const frames: Buffer[] = [];
  let payload: Buffer[] = [];
  let size = 1;
  let changed = 0;
  for (const [line, parts] of lines) {
    const bytes = Buffer.concat(parts);
    if (previous.get(line)?.equals(bytes)) continue;
    const pixels = bytes.length / 3;
    const compressed = encodeRuns(bytes);
    const compact = compressed.length < bytes.length * 0.75;
    const header = compact
      ? Buffer.from([line, 1, compressed.length & 255, compressed.length >>> 8, pixels & 255, pixels >>> 8])
      : Buffer.from([line, 0, pixels & 255, pixels >>> 8]);
    const data = compact ? compressed : bytes;
    const lineSize = header.length + data.length;
    if (lineSize + 1 > MAX_PAYLOAD_BYTES) throw new Error('UMX data line exceeds report capacity');
    if (size + lineSize > MAX_PAYLOAD_BYTES) {
      frames.push(Buffer.concat([Buffer.from([changed]), ...payload]));
      payload = [];
      size = 1;
      changed = 0;
    }
    payload.push(header, data);
    size += lineSize;
    previous.set(line, bytes);
    changed++;
  }
  if (changed) frames.push(Buffer.concat([Buffer.from([changed]), ...payload]));
  return frames;
}

export function* dudesCabMxReports(command: number, payload: Buffer): Iterable<Buffer> {
  const size = REPORT_BYTES - HEADER_BYTES;
  const count = Math.floor(payload.length / size) + 1;
  if (count > 255) throw new Error('UMX report count overflow');
  for (let index = 0; index < count; index++) {
    const offset = index * size;
    const length = Math.min(size, payload.length - offset);
    const report = Buffer.from([REPORT_ID, command, index, count, length]);
    yield Buffer.concat([report, payload.subarray(offset, offset + length)]);
  }
}

export interface DudesCabMxPipe {
  write(report: Buffer): Promise<void>;
  close(): void;
}

/** Carte tenue pour muette ; `detail` va au journal (où l'envoi s'est arrêté), jamais à l'écran. */
export class DudesCabMxMuteError extends Error {
  constructor(readonly detail: string) {
    super(t('La DudesCab ne répond pas : débranche puis rebranche son câble USB.'));
    this.name = 'DudesCabMxMuteError';
  }
}

/**
 * Messages envoyés un par un, chacun dans un délai borné qui court à partir de son tour : `timeoutMs`
 * par rapport, et au total `timeoutMs` (trois fois plus pour une image, faite de nombreux rapports).
 * L'horloge est relue après chaque écriture : après une pause de la boucle d'Electron, la réponse
 * de l'écriture peut passer avant la minuterie déjà échue. Le premier échec condamne le canal : la carte
 * a pu recevoir un message incomplet, rien n'est rejoué ni envoyé à la suite. La poignée native n'est
 * fermée qu'après l'écriture en cours (la fermer pendant hid_write ferait planter le front-end).
 */
export function createDudesCabMxChannel(pipe: DudesCabMxPipe, timeoutMs = DUDESCAB_MX_TIMEOUT_MS) {
  let queue: Promise<void> = Promise.resolve();
  let closed = false;
  let failure: Error | undefined;
  const pending = new Set<(error: Error) => void>();
  function fail(error: Error): void {
    failure ??= error;
    for (const reject of pending) reject(failure);
    pending.clear();
  }

  async function transmit(command: number, payload: Buffer): Promise<void> {
    const started = performance.now();
    const limit = started + (command === FRAME ? FRAME_TIMEOUTS : 1) * timeoutMs;
    for (const report of dudesCabMxReports(command, payload)) {
      if (failure) throw failure;
      if (closed) throw new DudesCabMxMuteError(`commande ${command} : canal fermé`); // i18n-ignore : journal
      const writing = performance.now();
      const deadline = Math.min(writing + timeoutMs, limit);
      const mute = () => new DudesCabMxMuteError( // i18n-ignore : journal
        `DudesCab MX muette : commande ${command}, rapport ${report[2]! + 1}/${report[3]}, ${Math.round(performance.now() - writing)} ms pour ce rapport, ${Math.round(performance.now() - started)} ms en tout`); // i18n-ignore : journal
      const timer = setTimeout(() => fail(mute()), deadline - writing);
      try {
        await pipe.write(report);
      } finally {
        clearTimeout(timer);
      }
      if (failure) throw failure;
      if (performance.now() >= deadline) throw mute();
    }
  }

  function send(command: number, payload: Buffer = Buffer.alloc(0)): Promise<void> {
    if (failure) return Promise.reject(failure);
    return new Promise<void>((resolve, reject) => {
      pending.add(reject);
      queue = queue.then(() => transmit(command, payload)).then(() => {
        pending.delete(reject);
        resolve();
      }, fail);
    });
  }
  function close(): void {
    if (closed) return;
    closed = true;
    void queue.then(() => pipe.close());
  }
  return { send, close };
}

/** Images et extinction sur un canal. L'extinction passe juste après la commande en cours : le reste de l'image est abandonné. */
export function createDudesCabMxLink(leds: DudesCabMxLeds, channel: ReturnType<typeof createDudesCabMxChannel>): DudesCabMxLink {
  const previous = new Map<number, Buffer>();
  let offs = 0;
  return {
    async send(frame, master) {
      const asked = offs;
      for (const payload of encodeDudesCabMxFrame(leds, frame, master, previous)) {
        if (asked !== offs) return;
        await channel.send(FRAME, payload);
      }
    },
    async off() {
      offs++;
      await channel.send(ALL_OFF);
      previous.clear();
    },
    close: channel.close,
  };
}

function hidApi(dll: string) {
  const koffi = require('koffi') as typeof import('koffi');
  const lib = koffi.load(dll);
  const entry = koffi.struct({
    path: 'str', vendor: 'uint16_t', product: 'uint16_t', serial: 'str16', release: 'uint16_t',
    manufacturer: 'str16', productName: 'str16', usagePage: 'uint16_t', usage: 'uint16_t', iface: 'int', next: 'void *',
  });
  const enumerate = lib.func('void *hid_enumerate(uint16_t, uint16_t)');
  const free = lib.func('void hid_free_enumeration(void *)');
  const open = lib.func('void *hid_open_path(const char *)');
  const write = lib.func('int hid_write(void *, const uint8_t *, size_t)');
  const read = lib.func('int hid_read_timeout(void *, _Out_ uint8_t *, size_t, int)');
  const close = lib.func('void hid_close(void *)');

  function devicePath(): string | undefined {
    const head = enumerate(USB_VENDOR, USB_PRODUCT);
    if (!head) return undefined;
    const paths = new Set<string>();
    try {
      let ptr = head;
      while (ptr) {
        const device = koffi.decode(ptr, entry) as { path: string; productName: string | null; next: typeof ptr };
        if (device.productName === 'DudesCab Outputs MX') paths.add(device.path);
        ptr = device.next;
      }
    } finally { free(head); }
    // A cabinet with several boards needs an explicit association, not a random first device.
    return paths.size === 1 ? paths.values().next().value : undefined;
  }

  function connect(target: string) {
    const handle = open(target);
    if (!handle) throw new Error(t('Impossible d’ouvrir la DudesCab : un autre logiciel la tient peut-être.'));
    const channel = createDudesCabMxChannel({
      write: (report) => new Promise<void>((resolve, reject) => {
        write.async(handle, report, report.length, (error: Error | null, written: number) => {
          if (error || written < report.length) reject(error ?? new Error(t('La DudesCab n’a pas reçu toute l’image.')));
          else resolve();
        });
      }),
      close: () => close(handle),
    });
    const send = channel.send;
    async function query(command: number): Promise<Buffer> {
      await send(command);
      const chunks: Buffer[] = [];
      const deadline = Date.now() + 700;
      while (Date.now() < deadline) {
        const reply = Buffer.alloc(REPORT_BYTES);
        const length = await new Promise<number>((resolve, reject) => {
          read.async(handle, reply, reply.length, 100, (error: Error | null, received: number) => error ? reject(error) : resolve(received));
        });
        if (length < HEADER_BYTES || reply[0] !== REPORT_ID || reply[1] !== command) continue;
        const part = reply[2]!, total = reply[3]!, size = reply[4]!;
        if (part !== chunks.length || total <= part || size > length - HEADER_BYTES) throw new Error('Invalid UMX response');
        chunks.push(reply.subarray(HEADER_BYTES, HEADER_BYTES + size));
        if (chunks.length === total) return Buffer.concat(chunks);
      }
      throw new Error('UMX configuration timed out');
    }
    return { send, query, close: channel.close };
  }
  return { devicePath, connect };
}

// Chargée une fois par chemin : chaque chargement déclarerait de nouveaux types à koffi.
const apis = new Map<string, ReturnType<typeof hidApi>>();

export async function discoverDudesCabMx(vpxExe: string): Promise<DudesCabMxDevice | undefined> {
  if (process.platform !== 'win32') return undefined;
  const dll = path.join(path.dirname(vpxExe), 'plugins', 'dof', 'hidapi64.dll');
  if (!fs.existsSync(dll)) return undefined;
  const hid = apis.get(dll) ?? hidApi(dll);
  apis.set(dll, hid);
  const target = hid.devicePath();
  if (!target) return undefined;
  const handle = hid.connect(target);
  let leds: DudesCabMxLeds | undefined;
  try {
    if (!(await handle.query(HANDSHAKE)).toString().includes('UMXController')) return undefined;
    leds = parseDudesCabMx(await handle.query(VERSION), await handle.query(GET_INFO), await handle.query(GET_CONFIG));
  } finally { handle.close(); }
  if (!leds) return undefined;
  const layout = leds;
  return {
    leds,
    open: () => createDudesCabMxLink(layout, hid.connect(target)),
  };
}
