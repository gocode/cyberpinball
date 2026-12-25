// La fenêtre du jeu Stern (UnSpike, classe « unspike-display ») : sa place est lue une fois à
// l'ouverture dans <UnSpike>\nvram\<machine>\unspike\screen.ini. Sans ce fichier, elle s'ouvre sur
// l'écran principal de Windows, c'est-à-dire couchée sur le playfield d'une borne. Calcul pur :
// app/src/unspike-screen.ts lit les écrans et écrit les fichiers. UnSpike garde de lui-même le format
// de l'image dans sa fenêtre (bandes noires) : la fenêtre se taille en 16:9 au centre de la zone, sans bandes
// noires autour de l'image (retour d'essai, 21/12/2026 : la Grille du fronton se voyait derrière du noir).

import { currentFlipperEdge } from './layout';
import { vpxAncillaryRole } from './vpxgamewindow';
import type { Cabinet, FlipperEdge, ObservedDisplay, Rect, ScreenZone } from './model';
import { FULL_ZONE, isFullZone, roleZone, zoneRect } from './zones';

/** Classe de la fenêtre de jeu d'UnSpike (src/display.cpp). */
export const SPIKE_WINDOW_CLASS = 'unspike-display';

/**
 * Table VPMU : l'écran du jeu Stern est dessiné par VPX dans sa fenêtre Score View (ctrl://VPMU/display),
 * celle de la partie seulement (son processus) : c'est elle que la lecture du score copie. Même titre en 10.8
 * et en 10.9 (lu dans VPinballX_BGFX64.exe 10.9.0-7328).
 */
export function vpmuScoreWindow(pid: number): (w: { pid?: number; title?: string; className?: string }) => boolean {
  return (w) => w.pid === pid && vpxAncillaryRole({ title: w.title ?? '', className: w.className }) === 'dmd';
}

/** En deçà, UnSpike ignore la place enregistrée (restore_placement). */
const MIN_WIDTH = 160;
const MIN_HEIGHT = 90;
/** L'écran LCD des machines SPIKE 2 : 16:9 (1366 × 768). */
const SPIKE_ASPECT = 16 / 9;

/** Le plus grand rectangle aux proportions données, centré dans area. */
function contain(area: Rect, aspect: number): Rect {
  if (area.width / area.height > aspect) {
    const width = Math.round(area.height * aspect);
    return { x: area.x + Math.round((area.width - width) / 2), y: area.y, width, height: area.height };
  }
  const height = Math.round(area.width / aspect);
  return { x: area.x, y: area.y + Math.round((area.height - height) / 2), width: area.width, height };
}

export interface SpikeScreenTarget {
  display: ObservedDisplay;
  zone: ScreenZone;
  /** « playfield » : une seule image pour tout, la fenêtre se fait petite, loin des flippers. */
  kind: 'dmd' | 'backglass' | 'playfield';
  /** La zone est sur l'écran du playfield : la fenêtre doit tenir dedans. */
  onPlayfield: boolean;
  flippers: FlipperEdge;
}

/** L'écran du jeu Stern : le DMD (sa zone s'il partage un écran), sinon le fronton, sinon le playfield. */
export function spikeScreenTarget(cabinet: Cabinet, matched: ReadonlyMap<string, ObservedDisplay>): SpikeScreenTarget | undefined {
  const playfield = cabinet.roles.playfield;
  const playfieldDisplay = playfield ? matched.get(playfield) : undefined;
  const flippers = (playfieldDisplay && currentFlipperEdge(cabinet, playfieldDisplay)) || cabinet.playfield?.flipperEdge || 'bottom';
  for (const role of ['dmd', 'backglass'] as const) {
    const fingerprint = cabinet.roles[role];
    const display = fingerprint ? matched.get(fingerprint) : undefined;
    if (!display) continue;
    const zone = roleZone(cabinet, role);
    const onPlayfield = fingerprint === playfield;
    // Tout l'écran du playfield : la fenêtre cacherait la table.
    if (onPlayfield && isFullZone(zone)) continue;
    return { display, zone, kind: role, onPlayfield, flippers };
  }
  if (!playfieldDisplay) return undefined;
  return { display: playfieldDisplay, zone: playfield ? roleZone(cabinet, 'playfield') : FULL_ZONE, kind: 'playfield', onPlayfield: true, flippers };
}

/** Petite fenêtre au fond du plateau (le bord opposé aux flippers), pour l'écran unique. */
function farCorner(area: Rect, flippers: FlipperEdge): Rect {
  const width = Math.max(MIN_WIDTH, Math.round(Math.max(area.width, area.height) / 4));
  const height = Math.max(MIN_HEIGHT, Math.round((width * 9) / 16));
  const right = area.x + area.width - width;
  const bottom = area.y + area.height - height;
  const x = flippers === 'bottom' || flippers === 'left' ? right : area.x;
  const y = flippers === 'bottom' || flippers === 'right' ? area.y : bottom;
  return { x, y, width, height };
}

/** Zone visée sur le bureau, dans les coordonnées où le moniteur est donné. */
function targetArea(target: SpikeScreenTarget, monitor: Rect): Rect {
  const zone = zoneRect(target.zone, monitor);
  return { x: monitor.x + zone.x, y: monitor.y + zone.y, width: zone.width, height: zone.height };
}

/** Écran vu par UnSpike, qui n'est pas conscient de l'échelle de Windows : moniteur et zone de travail. */
export interface SpikeMonitor {
  monitor: Rect;
  work: Rect;
}

/**
 * La place à écrire : des coordonnées « workspace » (celles de GetWindowPlacement), décalées d'une
 * barre des tâches posée en haut ou à gauche de l'écran.
 */
export function spikeWindowRect(target: SpikeScreenTarget, seen: SpikeMonitor): Rect {
  const area = targetArea(target, seen.monitor);
  const rect = target.kind === 'playfield' ? farCorner(area, target.flippers) : contain(area, SPIKE_ASPECT);
  return {
    x: rect.x - (seen.work.x - seen.monitor.x),
    y: rect.y - (seen.work.y - seen.monitor.y),
    width: Math.max(MIN_WIDTH, rect.width),
    height: Math.max(MIN_HEIGHT, rect.height),
  };
}

export interface SpikeSavedPlace {
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  maximized?: number;
  guide?: number;
}

const KEYS = ['x', 'y', 'w', 'h', 'maximized', 'guide'] as const;

const sectionOf = (line: string) => /^\s*\[([^\]]*)\]/.exec(line)?.[1]?.trim().toLowerCase();

export function parseSpikeScreen(text: string): SpikeSavedPlace {
  const place: SpikeSavedPlace = {};
  let inside = false;
  for (const line of text.split(/\r?\n/)) {
    const section = sectionOf(line);
    if (section !== undefined) inside = section === 'screen';
    else if (inside) {
      const m = /^\s*(\w+)\s*=\s*(-?\d+)/.exec(line);
      const key = KEYS.find((k) => k === m?.[1]?.toLowerCase());
      if (m && key) place[key] = Number(m[2]);
    }
  }
  return place;
}

/** Les clés de [screen] posées, tout le reste du fichier gardé. */
export function withSpikeScreen(text: string, values: SpikeSavedPlace): string {
  const lines = text.split(/\r?\n/);
  while (lines.length && !lines[lines.length - 1]!.trim()) lines.pop();
  let start = lines.findIndex((l) => sectionOf(l) === 'screen');
  if (start < 0) start = lines.push('[screen]') - 1;
  let end = lines.findIndex((l, i) => i > start && sectionOf(l) !== undefined);
  if (end < 0) end = lines.length;
  const body = lines.slice(start + 1, end);
  for (const key of KEYS) {
    const value = values[key];
    if (value === undefined) continue;
    const at = body.findIndex((l) => new RegExp(`^\\s*${key}\\s*=`, 'i').test(l));
    if (at < 0) body.push(`${key}=${value}`);
    else body[at] = `${key}=${value}`;
  }
  return [...lines.slice(0, start + 1), ...body, ...lines.slice(end), ''].join('\r\n');
}

/** Ce que Cyber Pinball a écrit (ou laissé) la dernière fois dans un screen.ini. */
export interface SpikeScreenRecord {
  layout: string;
  written?: Rect;
}

export function spikeLayout(target: SpikeScreenTarget, seen: SpikeMonitor): string {
  const { x, y, width, height } = seen.monitor;
  const z = target.zone;
  return [target.kind, target.display.devicePath || target.display.gdiName, x, y, width, height, z.x, z.y, z.width, z.height].join('|');
}

/** La place enregistrée se voit-elle bien sur l'écran visé (dans la zone, quand l'écran porte aussi le playfield) ? */
function onTarget(place: SpikeSavedPlace, target: SpikeScreenTarget, seen: SpikeMonitor): boolean {
  const { x, y, w = 0, h = 0 } = place;
  const maximized = Boolean(place.maximized);
  if (x === undefined || y === undefined) return false;
  if (!maximized && (w < MIN_WIDTH || h < MIN_HEIGHT)) return false;
  // Agrandie, elle couvrirait tout l'écran partagé avec le plateau.
  if (maximized && target.onPlayfield) return false;
  const area = target.onPlayfield && target.kind !== 'playfield' ? targetArea(target, seen.monitor) : seen.monitor;
  const cx = x + (seen.work.x - seen.monitor.x) + w / 2;
  const cy = y + (seen.work.y - seen.monitor.y) + h / 2;
  return cx >= area.x && cx < area.x + area.width && cy >= area.y && cy < area.y + area.height;
}

/**
 * Le screen.ini à écrire (`text` absent : rien à changer) et ce qu'il faut en retenir. La place que
 * le joueur a choisie en déplaçant la fenêtre est gardée : sur le bon écran, différente de la nôtre,
 * et les écrans n'ont pas changé. Seul le guide anglais reste masqué dans tous les cas.
 */
export function planSpikeScreen(current: string | undefined, record: SpikeScreenRecord | undefined, target: SpikeScreenTarget, seen: SpikeMonitor): { text?: string; record: SpikeScreenRecord } {
  const layout = spikeLayout(target, seen);
  const wanted = spikeWindowRect(target, seen);
  const saved = current === undefined ? {} : parseSpikeScreen(current);
  const ours = record?.written;
  const isOurs = ours !== undefined && saved.x === ours.x && saved.y === ours.y && saved.w === ours.width && saved.h === ours.height && !saved.maximized;
  const keep = current !== undefined && !isOurs && (!record || record.layout === layout) && onTarget(saved, target, seen);
  const next: SpikeSavedPlace = keep ? { guide: 0 } : { x: wanted.x, y: wanted.y, w: wanted.width, h: wanted.height, maximized: 0, guide: 0 };
  const same = current !== undefined && KEYS.every((k) => next[k] === undefined || saved[k] === next[k]);
  const written = keep ? ours : wanted;
  return { ...(same ? {} : { text: withSpikeScreen(current ?? '', next) }), record: { layout, ...(written && { written }) } };
}

/**
 * Les machines (sections de compat\roms.ini, une par carte) du jeu d'une table, avec celles de ce jeu
 * qui ont déjà un dossier dans nvram\. Sans jeu connu, toutes les cartes.
 */
export function spikeMachines(romsIni: string, game: string | undefined, existing: readonly string[]): string[] {
  const ids = new Set<string>();
  let id: string | undefined;
  for (const line of romsIni.split(/\r?\n/)) {
    const section = /^\s*\[([^\]]+)\]/.exec(line)?.[1]?.trim();
    if (section !== undefined) id = /^[\w.-]+$/.test(section) && !section.startsWith('_') ? section : undefined;
    const g = /^\s*game\s*=\s*([^\s;]+)/.exec(line)?.[1];
    if (id && g && (!game || g.toLowerCase() === game.toLowerCase())) ids.add(id);
  }
  for (const dir of existing) if (/^[\w.-]+$/.test(dir) && dir !== '..' && dir !== '.' && (!game || dir.toLowerCase().startsWith(`${game.toLowerCase()}-`))) ids.add(dir);
  return [...ids];
}

/**
 * La fenêtre du jeu Stern (la plus grande des visibles) quand aucune fenêtre ne la recouvre (pas même une
 * du front-end) : l'écran à cet endroit est alors son image, qu'on peut copier sans lui parler. `windows` :
 * de la plus haute à la plus basse. Une fenêtre recouvrant moins de 1 % de la sienne (ombre, infobulle) ne compte pas.
 * `isGame` : la fenêtre d'UnSpike par défaut ; pour VPMU, la fenêtre Score View de VPX (vpmuScoreWindow).
 */
export function uncoveredSpikeWindow<W extends { className: string; minimized: boolean; visible?: boolean; rect: Rect }>(windows: readonly W[], isGame: (w: W) => boolean = (w) => w.className === SPIKE_WINDOW_CLASS): W | undefined {
  let best = -1;
  windows.forEach((w, i) => {
    if (!isGame(w) || w.minimized || w.visible === false) return;
    if (best < 0 || w.rect.width * w.rect.height > windows[best]!.rect.width * windows[best]!.rect.height) best = i;
  });
  if (best < 0) return undefined;
  const spike = windows[best]!;
  const area = spike.rect.width * spike.rect.height;
  const covered = windows.slice(0, best).some((w) => {
    if (w.minimized || w.visible === false) return false;
    const width = Math.min(w.rect.x + w.rect.width, spike.rect.x + spike.rect.width) - Math.max(w.rect.x, spike.rect.x);
    const height = Math.min(w.rect.y + w.rect.height, spike.rect.y + spike.rect.height) - Math.max(w.rect.y, spike.rect.y);
    return width > 0 && height > 0 && width * height > area / 100;
  });
  return covered ? undefined : spike;
}

/**
 * Les fenêtres passées devant celle du jeu Stern, à remettre derrière : celles d'un autre programme
 * (PuP-Pack, ScoreView de VPX) qui en couvrent une part visible. Le menu et les notifications de Cyber
 * Pinball (`own`) restent devant. `windows` : de la plus haute à la plus basse.
 */
export function windowsOverSpike<W extends { pid: number; className: string; minimized: boolean; rect: Rect }>(windows: readonly W[], own: number): { spike: W; over: W[] } | undefined {
  const at = windows.findIndex((w) => w.className === SPIKE_WINDOW_CLASS && !w.minimized);
  if (at < 0) return undefined;
  const spike = windows[at]!;
  const area = spike.rect.width * spike.rect.height;
  const over = windows.slice(0, at).filter((w) => {
    if (w.pid === own || w.pid === spike.pid || w.minimized) return false;
    const width = Math.min(w.rect.x + w.rect.width, spike.rect.x + spike.rect.width) - Math.max(w.rect.x, spike.rect.x);
    const height = Math.min(w.rect.y + w.rect.height, spike.rect.y + spike.rect.height) - Math.max(w.rect.y, spike.rect.y);
    return width > 0 && height > 0 && width * height > area / 10;
  });
  return { spike, over };
}
