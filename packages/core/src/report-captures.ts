// Captures pour un rapport, prises depuis le téléphone (app/src/report-captures.ts) : les écrans de
// la borne (playfield, fronton, DMD, topper) capturés d'un appui, ou une photo prise au téléphone.
// Sur une borne sans clavier, une impression d'écran est difficile à faire puis à retrouver : elles
// attendent ici, en mémoire, et le prochain rapport (Retours et propositions) les joint de lui-même.
//   - Au plus CAPTURES_COUNT_MAX captures, chacune sous CAPTURE_BYTES_MAX : toutes tiennent ensemble
//     dans les pièces jointes d'un rapport (report-attachments.ts : 5 fichiers, 1,2 Mo).
//   - Une nouvelle capture des écrans remplace la précédente ; une photo s'ajoute, la plus ancienne
//     tombe au-delà de la limite.
//   - Rien n'est écrit sur le disque : une capture oubliée disparaît au bout de CAPTURE_KEEP_MS, ou
//     à la fermeture de Cyber Pinball.

/** Autant que de pièces jointes dans un rapport (report-attachments.ts, ATTACHMENTS_COUNT_MAX). */
export const CAPTURES_COUNT_MAX = 5;
/** Le cinquième des pièces jointes (1,2 Mo) : cinq captures tiennent toujours ensemble. */
export const CAPTURE_BYTES_MAX = Math.floor(Math.round(1.2 * 1024 * 1024) / CAPTURES_COUNT_MAX);
/** Une capture que personne n'a jointe à un rapport est oubliée au bout de deux heures. */
export const CAPTURE_KEEP_MS = 2 * 60 * 60 * 1000;
/** Côté le plus long de la vignette montrée au téléphone. */
export const CAPTURE_THUMB_SIDE = 360;

/**
 * Les essais de réduction, du plus fidèle au plus léger : côté le plus long, puis qualité JPEG.
 * Une capture 4K du playfield tient d'ordinaire au deuxième ou au troisième.
 */
export const CAPTURE_JPEG_STEPS: readonly (readonly [side: number, quality: number])[] = [
  [1920, 80],
  [1600, 75],
  [1600, 65],
  [1280, 70],
  [1280, 60],
  [1024, 60],
  [800, 55],
];

/**
 * Le premier JPEG qui tient sous `target`, en suivant CAPTURE_JPEG_STEPS ; undefined si même le plus
 * léger est trop lourd (ou si l'image ne s'encode pas).
 */
export function fitJpeg(encode: (side: number, quality: number) => Uint8Array | undefined, target = CAPTURE_BYTES_MAX): Uint8Array | undefined {
  for (const [side, quality] of CAPTURE_JPEG_STEPS) {
    const data = encode(side, quality);
    if (!data?.length) return undefined;
    if (data.length <= target) return data;
  }
  return undefined;
}

/** Taille réduite pour que le côté le plus long fasse `side` au plus (jamais agrandie). */
export function fitSize(width: number, height: number, side: number): { width: number; height: number } {
  const scale = Math.min(1, side / Math.max(width, height, 1));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

export type CaptureKind = 'screen' | 'photo';

export interface Capture {
  /** Identifiant court, donné au téléphone pour la retirer. */
  id: string;
  kind: CaptureKind;
  /** Ce qu'elle montre : « Playfield », « Fronton + DMD », « Photo ». */
  label: string;
  /** Nom du fichier joint au rapport (sans chemin). */
  name: string;
  /** Le JPEG joint. */
  data: Uint8Array;
  /** Vignette JPEG, pour le téléphone. */
  thumb: Uint8Array;
  width: number;
  height: number;
  /** La table jouée quand elle a été prise (titre) : rappelée dans le rapport et au retour au menu. */
  table?: string;
  at: number;
}

export type NewCapture = Omit<Capture, 'id' | 'at'>;

export interface CaptureShelf {
  /** Les captures en attente, les plus anciennes d'abord (les expirées sont oubliées avant). */
  list(): readonly Capture[];
  /** Une nouvelle série d'écrans (remplace la précédente), ou des photos (s'ajoutent). */
  put(items: readonly NewCapture[]): void;
  /** Retire une capture, ou toutes. */
  drop(id?: string): void;
  /**
   * Prend pour un rapport celles qui tiennent dans `count` fichiers et `bytes` octets, dans l'ordre ;
   * elles quittent la réserve. Les autres restent.
   */
  take(count: number, bytes: number): Capture[];
  /** Combien sont parties dans le dernier rapport ouvert (dit au téléphone) ; remis à zéro par put. */
  joined(): number;
  /** Appelé à chaque changement (ajout, retrait, prise, expiration constatée). */
  onChange(listener: () => void): () => void;
  /** Prévient les écouteurs sans rien changer : le rapport commencé à la borne a changé, le téléphone le dit. */
  touch(): void;
}

export function createCaptureShelf(opts: { now?: () => number; keepMs?: number; max?: number } = {}): CaptureShelf {
  const now = opts.now ?? Date.now;
  const keep = opts.keepMs ?? CAPTURE_KEEP_MS;
  const max = opts.max ?? CAPTURES_COUNT_MAX;
  let items: Capture[] = [];
  let lastJoined = 0;
  let serial = 0;
  const listeners = new Set<() => void>();
  const emit = () => {
    for (const l of [...listeners]) l();
  };
  /** Oublie les expirées ; vrai si la liste a changé. */
  const expire = (): boolean => {
    const limit = now() - keep;
    const kept = items.filter((c) => c.at > limit);
    if (kept.length === items.length) return false;
    items = kept;
    return true;
  };
  return {
    list() {
      if (expire()) emit();
      return items;
    },
    put(add) {
      if (!add.length) return;
      expire();
      const at = now();
      // Une nouvelle série d'écrans remplace l'ancienne : on veut l'état de la borne au moment du problème.
      if (add.some((c) => c.kind === 'screen')) items = items.filter((c) => c.kind !== 'screen');
      items = [...items, ...add.map((c) => ({ ...c, id: `c${(++serial).toString(36)}`, at }))];
      // Trop nombreuses : les plus anciennes photos tombent d'abord, la série d'écrans reste entière.
      while (items.length > max) {
        const old = items.findIndex((c) => c.kind === 'photo');
        items.splice(old >= 0 ? old : 0, 1);
      }
      lastJoined = 0;
      emit();
    },
    drop(id) {
      const before = items.length;
      items = id === undefined ? [] : items.filter((c) => c.id !== id);
      if (items.length !== before) emit();
    },
    take(count, bytes) {
      const expired = expire();
      const out: Capture[] = [];
      let room = bytes;
      for (const c of items) {
        if (out.length >= count) break;
        if (c.data.length > room) continue;
        out.push(c);
        room -= c.data.length;
      }
      if (!out.length) {
        if (expired) emit();
        return out;
      }
      items = items.filter((c) => !out.includes(c));
      lastJoined = out.length;
      emit();
      return out;
    },
    joined: () => lastJoined,
    onChange(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    touch: emit,
  };
}

/** Nom du fichier d'une capture : « capture-playfield-14h32.jpg », « photo-14h32-2.jpg ». */
export function captureFileName(kind: CaptureKind, part: string, at: Date): string {
  const hh = String(at.getHours()).padStart(2, '0');
  const mm = String(at.getMinutes()).padStart(2, '0');
  const slug = part
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `${kind === 'screen' ? 'capture' : 'photo'}${slug ? `-${slug}` : ''}-${hh}h${mm}.jpg`; // i18n-ignore : nom de fichier lu par l'équipe
}
