// Statistiques d'usage : l'écran du plateau (option « matériel », statistiques.ts). Seulement des valeurs de listes fermées, jamais
// un nombre exact, un nom de modèle ni un numéro de série : la fréquence part en tranche, la définition en classe, la connexion en
// trois valeurs, et le fabricant en code PNP de trois lettres (ce que dit l'EDID de la marque, pas du modèle).
// Les mêmes listes sont dans packages/service-telephone/statistiques.mjs (un test les garde identiques).

import type { TechDisplay } from './techsheet';

/** Tranches de fréquence (Hz) : le nom est une étiquette, pas une borne exacte (voir usageHzBand). */
export const USAGE_HZ_BANDS = ['<=60', '75-118', '120-143', '144-239', '>=240'] as const;
/** Classes de définition : le petit côté de l'écran, quelle que soit sa rotation. */
export const USAGE_RESOLUTIONS = ['1080', '1440', '2160', 'autre'] as const;
export const USAGE_CONNECTIONS = ['hdmi', 'dp', 'autre'] as const;
/** Code fabricant PNP de l'EDID : exactement trois lettres majuscules, sinon rien. */
export const USAGE_MAKER = /^[A-Z]{3}$/;
/** Clés du bloc « plateau » d'un lot (hw.pf). */
export const USAGE_PLAYFIELD_KEYS = ['hz', 'mw', 'me', 'res', 'con', 'mfr'] as const;

export type UsageHzBand = (typeof USAGE_HZ_BANDS)[number];
export type UsageResolution = (typeof USAGE_RESOLUTIONS)[number];
export type UsageConnection = (typeof USAGE_CONNECTIONS)[number];

/** L'écran du plateau, tel qu'il part. Un champ absent est inconnu (jamais « non »). */
export interface UsagePlayfield {
  /** Fréquence actuelle du plateau. */
  hz?: UsageHzBand;
  /** Fréquence maximale que Windows propose à la définition en cours. */
  mw?: UsageHzBand;
  /** Fréquence maximale annoncée par l'écran (EDID). */
  me?: UsageHzBand;
  /** Définition. */
  res?: UsageResolution;
  /** Connexion. */
  con?: UsageConnection;
  /** Code fabricant PNP de l'EDID (trois lettres). */
  mfr?: string;
}

/**
 * Tranche d'une fréquence, d'après sa valeur arrondie : 59,94 Hz et 60 Hz sont « <=60 », 119,88 Hz « 120-143 », 143,86 Hz « 144-239 »,
 * 239,76 Hz « >=240 ». Les rares 61 à 74 Hz rejoignent la plus proche des deux tranches. Une valeur absente ou absurde n'a pas de tranche.
 */
export function usageHzBand(hz: unknown): UsageHzBand | undefined {
  if (typeof hz !== 'number' || !Number.isFinite(hz) || hz <= 0 || hz > 2000) return undefined;
  const r = Math.round(hz);
  if (r <= 67) return '<=60';
  if (r <= 118) return '75-118';
  if (r <= 143) return '120-143';
  if (r <= 239) return '144-239';
  return '>=240';
}

/** Classe de définition : le petit côté (1080, 1440, 2160) ; toute autre définition est « autre ». */
export function usageResolution(width: unknown, height: unknown): UsageResolution | undefined {
  if (typeof width !== 'number' || typeof height !== 'number' || !Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return undefined;
  const small = Math.min(width, height);
  return small === 1080 ? '1080' : small === 1440 ? '1440' : small === 2160 ? '2160' : 'autre';
}

/** Connexion : HDMI, DisplayPort, ou autre chose (DVI, VGA, intégré, USB, sans fil…). Inconnue : rien. */
export function usageConnection(connection: TechDisplay['connection']): UsageConnection | undefined {
  if (!connection) return undefined;
  return connection === 'hdmi' ? 'hdmi' : connection === 'displayport' ? 'dp' : 'autre';
}

/** Code fabricant de l'EDID, seulement s'il a exactement la forme attendue (trois lettres) : jamais le nom ni le numéro de série. */
export function usageMaker(code: unknown): string | undefined {
  return typeof code === 'string' && USAGE_MAKER.test(code) ? code : undefined;
}

/**
 * L'écran du plateau : celui qui a le rôle « plateau » dans la configuration retenue, sinon l'écran unique d'une borne dont aucun écran
 * n'a de rôle (comme refreshImpact : sans rôle connu, un écran peut être le plateau). Plusieurs écrans sans rôle : on ne devine pas.
 */
export function usagePlayfield(displays: readonly TechDisplay[] | undefined): UsagePlayfield | undefined {
  if (!displays?.length) return undefined;
  const marked = displays.filter((d) => d.role === 'playfield');
  const screen = marked.find((d) => d.primary) ?? marked[0] ?? (displays.length === 1 && !displays[0]!.role ? displays[0] : undefined);
  if (!screen) return undefined;
  const out: UsagePlayfield = {};
  const hz = usageHzBand(screen.hz);
  const mw = usageHzBand(screen.offeredMaxHz);
  const me = usageHzBand(screen.edidMaxHz);
  const res = usageResolution(screen.width, screen.height);
  const con = usageConnection(screen.connection);
  const mfr = usageMaker(screen.mfr);
  if (hz) out.hz = hz;
  if (mw) out.mw = mw;
  if (me) out.me = me;
  if (res) out.res = res;
  if (con) out.con = con;
  if (mfr) out.mfr = mfr;
  return Object.keys(out).length ? out : undefined;
}

/** Remet un bloc « plateau » dans sa forme envoyable : ce qui n'est pas d'une liste fermée est omis. */
export function cleanUsagePlayfield(pf: UsagePlayfield | undefined): UsagePlayfield | undefined {
  if (!pf) return undefined;
  const out: UsagePlayfield = {};
  const band = (v: unknown) => ((USAGE_HZ_BANDS as readonly unknown[]).includes(v) ? (v as UsageHzBand) : undefined);
  const hz = band(pf.hz);
  const mw = band(pf.mw);
  const me = band(pf.me);
  if (hz) out.hz = hz;
  if (mw) out.mw = mw;
  if (me) out.me = me;
  if ((USAGE_RESOLUTIONS as readonly unknown[]).includes(pf.res)) out.res = pf.res;
  if ((USAGE_CONNECTIONS as readonly unknown[]).includes(pf.con)) out.con = pf.con;
  const mfr = usageMaker(pf.mfr);
  if (mfr) out.mfr = mfr;
  return Object.keys(out).length ? out : undefined;
}

/** Contrôle strict d'un bloc « plateau » reçu : aucune clé hors liste, chaque valeur d'une liste fermée. Le service fait le même (statistiques.mjs). */
export function validUsagePlayfield(pf: unknown): boolean {
  if (!pf || typeof pf !== 'object' || Array.isArray(pf)) return false;
  const o = pf as Record<string, unknown>;
  const keys = Object.keys(o);
  if (!keys.length || keys.some((k) => !(USAGE_PLAYFIELD_KEYS as readonly string[]).includes(k))) return false;
  for (const k of ['hz', 'mw', 'me'] as const) if (o[k] !== undefined && !(USAGE_HZ_BANDS as readonly unknown[]).includes(o[k])) return false;
  if (o.res !== undefined && !(USAGE_RESOLUTIONS as readonly unknown[]).includes(o.res)) return false;
  if (o.con !== undefined && !(USAGE_CONNECTIONS as readonly unknown[]).includes(o.con)) return false;
  if (o.mfr !== undefined && usageMaker(o.mfr) === undefined) return false;
  return true;
}
