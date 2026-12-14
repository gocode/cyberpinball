// Décodage vidéo des écrans (14/12/2026). Sur certaines machines (mesuré sur une borne dont le pilote
// NVIDIA datait de 2020), le décodeur matériel de Chromium ralentit à une dizaine d'images par
// seconde quand VPX ouvre ses fenêtres : la vidéo et la musique du chargement s'arrêtent de 3 à 7 s
// alors que le fichier est déjà en mémoire. Le décodage logiciel n'a pas ce défaut (mesure avant/après
// sur la borne). Chromium ne change pas de décodeur en route : la borne qui a constaté le blocage le
// note, et démarre ensuite sans décodeur matériel. Les autres machines ne sont pas touchées.

/** Un lecteur dont le temps n'avançait plus (renderer/cadence-ecran.js). */
export interface StalledPlayer {
  name?: unknown;
  /** Durée de l'arrêt, en ms. */
  ms?: unknown;
  /** Seconde du chargement où l'arrêt a commencé, en ms. */
  at?: unknown;
  /** Avance en tampon, en secondes. */
  buffered?: unknown;
}

/** Un arrêt aussi long, avec autant de données déjà reçues, ne vient pas du disque ni du réseau. */
export const DECODER_STALL_MS = 2000;
export const DECODER_STALL_MIN_BUFFER_S = 3;
/** Avant cette seconde, c'est le démarrage du lecteur (ouverture du fichier), pas le décodeur. */
export const DECODER_STALL_MIN_AT_MS = 1500;

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

/** Parmi les lecteurs figés d'un chargement, le premier dont l'arrêt est celui du décodeur ; undefined sinon. */
export function starvedDecoder(players: unknown): { name: string; ms: number; at: number } | undefined {
  if (!Array.isArray(players)) return undefined;
  for (const raw of players.slice(0, 16)) {
    const p = (raw ?? {}) as StalledPlayer;
    if (num(p.ms) >= DECODER_STALL_MS && num(p.buffered) >= DECODER_STALL_MIN_BUFFER_S && num(p.at) >= DECODER_STALL_MIN_AT_MS) {
      return { name: typeof p.name === 'string' ? p.name.slice(0, 48) : '?', ms: Math.round(num(p.ms)), at: Math.round(num(p.at)) };
    }
  }
  return undefined;
}

/** Ce que la machine retient (video-logiciel.json, dans les données). */
export interface SoftwareDecodeNote {
  /** Version de Chromium qui a constaté le blocage : une autre version réessaie le décodeur matériel. */
  chrome: string;
  /** Lecteur et durée constatés, pour le journal. */
  seen: string;
  at: string;
}

/**
 * Faut-il démarrer sans décodeur matériel ? Oui si la machine a noté un blocage avec cette version de
 * Chromium ; `forceHardware` (variable CYBERPINBALL_DECODAGE_MATERIEL) l'emporte sur la note.
 */
export function softwareDecodeWanted(note: unknown, chrome: string, forceHardware = false): boolean {
  if (forceHardware) return false;
  const n = (note ?? {}) as Partial<SoftwareDecodeNote>;
  return typeof n.chrome === 'string' && n.chrome.length > 0 && n.chrome === chrome;
}
