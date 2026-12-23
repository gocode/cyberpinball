// Média de la roue uniquement. Aucun port, minuteur ou pilote supplémentaire.
import * as fs from 'node:fs';
import * as path from 'node:path';
import { createHash } from 'node:crypto';
import { t, writeFileAtomic, type MatrixPixels } from '@cyberpinball/core';
import { editor } from './led-mx-editor';

interface Grid { width: number; height: number }
interface Clip extends Grid { ends: number[]; frames: Uint8Array[]; duration: number }
interface Item { name: string; frames: number; duration: number; source: string }
interface Config { enabled: boolean; speed: number; loop: boolean; seconds: number; fade: number; links: Record<string,string> }
const valid = (id: string) => /^[a-f0-9]{64}$/.test(id);
const hash = (b: Buffer) => createHash('sha256').update(b).digest('hex');
const folder = (file: string) => path.basename(path.dirname(file)).toLowerCase();
const key = (file: string) => folder(file) + '/' + path.basename(file).toLowerCase();
const limit = 12 * 1024 * 1024;
function read<T>(file: string, fallback: T): T {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
}

// Little-endian : largeur et hauteur sur 16 bits, nombre sur 32, puis durée en ms et RGB par image.
export function decodeMx(b: Buffer): Clip {
  const width = b.readUInt16LE(), height = b.readUInt16LE(2), n = b.readUInt32LE(4);
  const bytes = 3 * width * height;
  if (width < 2 || height < 2 || bytes > 98304 || n < 1 || n > 4096 ||
      b.length > limit || b.length !== 8 + n * (bytes + 4)) throw Error('MX');
  const ends: number[] = [], frames: Uint8Array[] = [];
  let duration = 0;
  for (let p = 8; p < b.length; p += bytes + 4) {
    const ms = b.readUInt32LE(p);
    if (!ms || ms > 655350) throw Error('MX ms');
    ends.push(duration += ms);
    frames.push(b.subarray(p + 4, p + 4 + bytes));
  }
  return { width, height, frames, ends, duration };
}

// Le catalogue est un fichier du joueur : seules les entrées bien formées (identifiant SHA-256, nom texte) restent.
export function cleanCatalogue(raw: unknown): Record<string, Item> {
  const items: Record<string, Item> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return items;
  for (const [id, v] of Object.entries(raw as Record<string, Partial<Item> | null>)) {
    if (!valid(id) || !v || typeof v.name !== 'string') continue;
    items[id] = { name: v.name.slice(0, 120), frames: Number(v.frames) > 0 ? Number(v.frames) : 1, duration: Number(v.duration) || 0, source: typeof v.source === 'string' ? v.source : '' };
  }
  return items;
}

export class MxPlayer {
  readonly dir: string;
  config: Config;
  items: Record<string, Item>;
  grid?: Grid;
  file?: string;
  private active?: Clip;
  private since?: number;
  private request = 0;
  private cache = new Map<string,Clip>();
  private abort?: AbortController;
  private busy = false;

  constructor(dataDir: string, readonly files: () => string[]) {
    this.dir = path.join(dataDir, 'led-mx');
    this.items = cleanCatalogue(read<unknown>(this.at('catalogue.json'), {}));
    const c = read<Partial<Config>>(this.at('settings.json'), {}) ?? {};
    this.config = { enabled: c.enabled !== false, loop: c.loop !== false,
      speed: [0.5, 0.75, 1, 1.25, 1.5, 2].includes(c.speed!) ? c.speed! : 1,
      seconds: [0,5,10,20,30,60,120].includes(c.seconds!) ? c.seconds! : 0,
      fade: [0,150,300,500].includes(c.fade!) ? c.fade! : 0,
      links: c.links && typeof c.links === 'object' ? c.links : {} };
  }
  private at(name: string) { return path.join(this.dir,name); }
  id(file: string) {
    const links = this.config.links;
    const id = links[key(file)] ?? links[folder(file)];
    return id && valid(id) && this.items[id] ? id : '';
  }
  async load(id: string, signal?: AbortSignal) {
    if (!valid(id)) throw Error('MX id');
    const file = this.at(id + '.mx');
    if ((await fs.promises.stat(file)).size > limit) throw Error('MX size');
    const bytes = await fs.promises.readFile(file,{signal});
    if (hash(bytes) !== id) throw Error('MX hash');
    return bytes;
  }
  select(file?: string, grid?: Grid) {
    if (grid) this.grid = {width:grid.width,height:grid.height};
    if (file === this.file) return;
    this.abort?.abort();
    const ticket = ++this.request;
    this.file = file;
    this.since = this.active = undefined;
    if (!file || !this.config.enabled) return;
    const id = this.id(file);
    if (!id) return;
    this.active = this.cache.get(id);
    if (this.active) return;
    this.abort = new AbortController();
    void this.load(id,this.abort.signal).then(bytes => {
      if (ticket !== this.request) return;
      this.active = decodeMx(bytes);
      if (bytes.length <= 1024 * 1024) this.cache.set(id,this.active);
      if (this.cache.size > 8) this.cache.delete(this.cache.keys().next().value!);
    }).catch(() => { /* illisible ou sélection remplacée : rendu natif */ });
  }
  // undefined : logo natif. null : délai écoulé, laisser l'ambiance.
  frame(grid: Grid, now: number): MatrixPixels | null | undefined {
    const a = this.active;
    if (!a || a.width !== grid.width || a.height !== grid.height) return;
    const elapsed = Math.max(0, now - (this.since ??= now));
    const {seconds, speed, loop, fade} = this.config;
    const time = elapsed * speed;
    if ((seconds && elapsed >= seconds*1000) || (!loop && time >= a.duration)) return null;
    const pos = time % a.duration;
    let lo = 0, hi = a.ends.length-1;
    while (lo < hi) {
      const mid = (lo+hi) >>> 1;
      if (pos < a.ends[mid]!) hi = mid;
      else lo = mid + 1;
    }
    const src = a.frames[lo]!;
    const data = elapsed < fade ? Uint8Array.from(src, v => Math.round(v*elapsed/fade)) : src;
    return {width:a.width,height:a.height,data};
  }

  async edit(file?: string) {
    if (this.busy) return;
    this.busy = true;
    try {
      const files = this.files();
      const names = Object.entries(this.items).filter(([id]) => valid(id)).map(([id,it]) => ({id,name:it.name,n:it.frames}));
      const cfg = this.config;
      const reply = await editor({grid:this.grid, names, title:file ? path.basename(file) : '',
        selected:file ? this.id(file) : '', missing:files.filter(x=>!this.id(x)).length,
        total:files.length, speed:cfg.speed, seconds:cfg.seconds, loop:cfg.loop, enabled:cfg.enabled, fade:cfg.fade},
        id => this.load(id));
      if (!reply) return;
      let id = reply.selected;
      if (file && reply.rgb && reply.original) {
        const bytes = Buffer.from(reply.rgb,'base64'), orig = Buffer.from(reply.original,'base64');
        const a = decodeMx(bytes);
        if (orig.length > 16777216 || a.width !== this.grid?.width || a.height !== this.grid.height) throw Error('MX');
        const gif = orig.subarray(0,4).toString('latin1') === 'GIF8';
        if (!gif && !orig.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) throw Error('MX format');
        const ext = gif ? 'gif' : 'png';
        const source = hash(orig)+'.'+ext;
        id = hash(bytes);
        writeFileAtomic(this.at(source),orig);
        writeFileAtomic(this.at(id+'.mx'),bytes);
        const items = {...this.items,[id]:{name:reply.name.slice(0,120),frames:a.frames.length,duration:a.duration,source}};
        writeFileAtomic(this.at('catalogue.json'),JSON.stringify(items));
        this.items = items;
      }
      if (id && (!valid(id) || !this.items[id])) throw Error('MX');
      const {enabled,loop,speed,seconds,fade} = reply;
      const next = {enabled,loop,speed,seconds,fade,links:{...cfg.links}};
      if (file) next.links[key(file)] = id;
      writeFileAtomic(this.at('settings.json'),JSON.stringify(next,null,2));
      this.config = next;
      const current = this.file;
      this.select();
      this.select(current);
    } finally { this.busy = false; }
  }
}

let player: MxPlayer | undefined;
export function installMx(dataDir: string, files: () => string[]) {
  return player = new MxPlayer(dataDir,files);
}
export function mxAction(file?: string) {
  const p = player;
  return {label:file ? t('Animation MX') : t('Animations MX personnalisées'), icon:'sparkle' as const,
    detail: file && p ? p.items[p.id(file)]?.name ?? t('Rendu natif') : t('Bibliothèque, vitesse et aperçu'),
    run: () => { void p?.edit(file).catch(() => {
      const {dialog} = require('electron') as typeof import('electron');
      dialog.showErrorBox(t('Animation MX'),t('Lecture ou enregistrement impossible.'));
    }); }};
}
