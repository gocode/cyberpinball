// Ordre des couches d'un screens.pup : un fond plein écran listé après les écrans des vidéos les cache.
//
// Le plugin PUP de VPX (PUPManager::Render, commit af26b2d93) dessine les écrans d'un même niveau
// dans l'ordre de screens.pup : pour chacun, le fond (passe 0), puis la vidéo ou, à défaut, l'image par
// défaut (passe 1), puis les overlays et les textes (passes 2 et 3, au-dessus de tout le niveau).
// PinUP Player gardait les underlays derrière. Un écran ForceBack plein écran dont l'image par défaut
// est opaque (The Addams Family : écran 15 « Underlays » après l'écran 13 « Backglass Videos »,
// Stargate : écran 19 « Backglass » après l'écran 12) passe donc devant les clips s'il est listé
// après eux. Les écrans ForcePopBack sont dessinés après ceux du niveau ordinaire et se renvoient
// eux-mêmes au fond à chaque lecture (SendScreenToBack) : leur ordre dans le fichier ne décide pas,
// rien n'y est réparé.
//
// Seul un fond sûr est remonté : nom « underlay » ou « backglass », image par défaut lisible et
// opaque. Un overlay à fenêtres transparentes reste devant, et dans le doute (image absente,
// illisible, en partie transparente, vidéo) le cas n'est que signalé.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { readWholeFile } from './boundedread';
import { decodePng } from './png';
import { parseScreens, type PupScreen } from './puppack';

/** Ce que l'image par défaut d'un écran laisse voir au travers. */
export type LayerImage = 'opaque' | 'transparent' | 'unknown';

export interface LayerMove {
  /** Numéro du fond plein écran. */
  screen: number;
  description: string;
  /** Écran qu'il recouvre : le premier du même parent listé avant lui. */
  over: number;
  overDescription: string;
}

export interface LayerOrder {
  /** screens.pup avec les fonds sûrs remontés ; le texte d'origine s'il n'y en a pas. */
  text: string;
  moves: LayerMove[];
  /** Fonds plein écran tardifs dont on ne peut pas dire s'ils sont opaques : signalés seulement. */
  doubts: LayerMove[];
}

const UNDERLAY_NAME = /underlay|backglass/i;
/** Part des pixels non opaques en deçà de laquelle l'image est un fond, au-delà de laquelle c'est un overlay. */
const OPAQUE_UNDER = 0.005;
const OVERLAY_OVER = 0.05;
/** Un PNG plus gros n'est pas lu (FileTooBigError, attrapée plus bas) : image inconnue, cas signalé seulement. */
const MAX_PNG = 24 * 1024 * 1024;

function isFull(screen: PupScreen): boolean {
  const r = screen.rect;
  return Boolean(r) && r!.x <= 0.5 && r!.y <= 0.5 && r!.w >= 99.5 && r!.h >= 99.5;
}

/** Même niveau de rendu que le plugin : ForceBack et Show ensemble, ForcePopBack à part. */
function sameTier(a: PupScreen, b: PupScreen): boolean {
  const popBack = (s: PupScreen) => /^forcepopback$/i.test(s.mode);
  const plain = (s: PupScreen) => /^(forceback|show)$/i.test(s.mode);
  return (popBack(a) && popBack(b)) || (plain(a) && plain(b));
}

/**
 * Image par défaut de l'écran (dossier de la playlist et fichier, sous la racine du pack) : opaque
 * (JPEG, BMP, PNG sans transparence), transparente (PNG percé de fenêtres) ou inconnue.
 */
export function layerImage(root: string, screen: PupScreen): LayerImage {
  if (!screen.playlist || !screen.playFile) return 'unknown';
  const file = path.resolve(root, screen.playlist, screen.playFile);
  if (!file.toLowerCase().startsWith(path.resolve(root).toLowerCase() + path.sep)) return 'unknown';
  const ext = path.extname(file).toLowerCase();
  try {
    if (ext === '.jpg' || ext === '.jpeg' || ext === '.bmp') return fs.statSync(file).isFile() ? 'opaque' : 'unknown';
    if (ext !== '.png') return 'unknown';
    const image = decodePng(readWholeFile(file, MAX_PNG));
    if (!image) return 'unknown';
    let clear = 0;
    for (let i = 3; i < image.data.length; i += 4) if (image.data[i]! < 250) clear++;
    const share = clear / (image.width * image.height);
    return share <= OPAQUE_UNDER ? 'opaque' : share >= OVERLAY_OVER ? 'transparent' : 'unknown';
  } catch {
    return 'unknown';
  }
}

interface Line {
  raw: string;
  screen?: PupScreen;
}

/** Fonds plein écran à remonter dans `text`, et ceux qui ne sont que signalés. */
export function pupLayerOrder(text: string, imageOf: (screen: PupScreen) => LayerImage): LayerOrder {
  const lines: Line[] = text.split(/(?<=\n)/).map((raw, i) => ({ raw, screen: i === 0 ? undefined : parseScreens(`h\n${raw}`)[0] }));
  // Une ligne remplacée par une suivante du même numéro ne compte plus (PUPManager::AddScreen).
  const lastOf = new Map<number, Line>();
  for (const line of lines) if (line.screen) lastOf.set(line.screen.num, line);
  const live = (line: Line) => line.screen !== undefined && lastOf.get(line.screen.num) === line;
  const moves: LayerMove[] = [];
  const doubts: LayerMove[] = [];
  for (const line of [...lines]) {
    const s = line.screen;
    if (!s || !live(line) || s.parent === undefined || !isFull(s) || !/^(forceback|forcepopback)$/i.test(s.mode) || !UNDERLAY_NAME.test(s.description)) continue;
    const at = lines.indexOf(line);
    const over = lines.slice(1, at).find((l) => l.screen && live(l) && l.screen.parent === s.parent && !isFull(l.screen) && sameTier(l.screen, s));
    if (!over?.screen) continue;
    const image = imageOf(s);
    if (image === 'transparent') continue;
    const move: LayerMove = { screen: s.num, description: s.description, over: over.screen.num, overDescription: over.screen.description };
    // Rien n'est réparé quand le plugin renvoie lui-même l'écran au fond, ni sans image par défaut ni sans la certitude qu'elle est opaque.
    if (image === 'opaque' && /^forceback$/i.test(s.mode)) {
      lines.splice(at, 1);
      lines.splice(lines.indexOf(over), 0, /\n$/.test(line.raw) ? line : { ...line, raw: `${line.raw}${/\r\n/.test(text) ? '\r\n' : '\n'}` });
      moves.push(move);
    } else if (s.playlist && s.playFile) doubts.push(move);
  }
  return { text: moves.length ? lines.map((l) => l.raw).join('') : text, moves, doubts };
}
