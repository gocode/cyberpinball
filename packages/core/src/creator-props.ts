// Catalogue des créateurs : les propriétés d'une fiche (simulateur, usage, écrans, format des médias,
// nature) que le créateur coche, et les filtres de l'avant-première qui s'appuient dessus. Ce qui se lit
// dans les fichiers (version de VPX d'une table, format et définition d'un média) est déduit au dépôt.

import { readMediaDimensions, mediaKind } from './medias';
import { readVpxFileVersion } from './vpxinfo';
import { mediaTypeOfKind, WORK_KIND_GROUP, type WorkGroup, type WorkKind } from './creator-kinds';

export const WORK_SIMULATORS = ['vpx', 'fp'] as const;
export type WorkSimulator = (typeof WORK_SIMULATORS)[number];
/** Versions de VPX qu'une création peut exiger au minimum. */
export const VPX_MINS = ['10.7', '10.8'] as const;
export const WORK_USAGES = ['borne', 'bureau', 'vr', 'fss'] as const;
export type WorkUsage = (typeof WORK_USAGES)[number];
export const WORK_NATURES = ['originale', 'recreation', 'mod'] as const;
export type WorkNature = (typeof WORK_NATURES)[number];
export const WORK_ORIENTATIONS = ['portrait', 'paysage'] as const;
export const WORK_DEFINITIONS = ['hd', '4k'] as const;
export const WORK_SUPPORTS = ['image', 'video'] as const;
/** Langues des textes et des voix d'une création (un créateur peut en cocher plusieurs). */
export const WORK_LANGUES = ['fr', 'en', 'de', 'es', 'it', 'pt', 'nl'] as const;
export type WorkLangue = (typeof WORK_LANGUES)[number];
export const WORK_ORIGIN_MAX = 80;

export interface WorkProps {
  simulateur?: WorkSimulator;
  /** Version de VPX minimale : 10.7 ou 10.8. */
  vpxMin?: (typeof VPX_MINS)[number];
  usages?: WorkUsage[];
  langues?: WorkLangue[];
  /** Nombre d'écrans que la création demande : 2 (plateau et fronton) ou 3. */
  ecrans?: 2 | 3;
  dmd?: boolean;
  orientation?: (typeof WORK_ORIENTATIONS)[number];
  definition?: (typeof WORK_DEFINITIONS)[number];
  support?: (typeof WORK_SUPPORTS)[number];
  nature?: WorkNature;
  /** Auteur d'origine d'un mod. */
  origine?: string;
}

const oneOf = <T extends string>(list: readonly T[], value: unknown): T | undefined => (typeof value === 'string' && (list as readonly string[]).includes(value) ? (value as T) : undefined);

/** Les propriétés d'une fiche, remises au net : une valeur qui ne convient pas est ignorée, jamais refusée. */
export function readWorkProps(raw: unknown): WorkProps | undefined {
  const d = raw as Record<string, unknown> | null;
  if (!d || typeof d !== 'object' || Array.isArray(d)) return undefined;
  const props: WorkProps = {};
  const simulateur = oneOf(WORK_SIMULATORS, d.simulateur);
  if (simulateur) props.simulateur = simulateur;
  const vpxMin = oneOf(VPX_MINS, d.vpxMin);
  if (vpxMin && simulateur !== 'fp') props.vpxMin = vpxMin;
  if (Array.isArray(d.usages)) {
    const usages = WORK_USAGES.filter((u) => (d.usages as unknown[]).includes(u));
    if (usages.length) props.usages = usages;
  }
  if (Array.isArray(d.langues)) {
    const langues = WORK_LANGUES.filter((l) => (d.langues as unknown[]).includes(l));
    if (langues.length) props.langues = langues;
  }
  if (d.ecrans === 2 || d.ecrans === 3) props.ecrans = d.ecrans;
  if (typeof d.dmd === 'boolean') props.dmd = d.dmd;
  const orientation = oneOf(WORK_ORIENTATIONS, d.orientation);
  if (orientation) props.orientation = orientation;
  const definition = oneOf(WORK_DEFINITIONS, d.definition);
  if (definition) props.definition = definition;
  const support = oneOf(WORK_SUPPORTS, d.support);
  if (support) props.support = support;
  const nature = oneOf(WORK_NATURES, d.nature);
  if (nature) props.nature = nature;
  if (nature === 'mod' && typeof d.origine === 'string') {
    const origine = d.origine.normalize('NFC').replace(/\s+/g, ' ').trim();
    if (origine && origine.length <= WORK_ORIGIN_MAX && !/[\u0000-\u001f\u007f-\u009f]/.test(origine)) props.origine = origine;
  }
  return Object.keys(props).length ? props : undefined;
}

/** Ce que la fiche dit de ses fichiers : une table VPX est pour VPX, une table Future Pinball pour Future Pinball. */
export function effectiveProps(kinds: readonly WorkKind[], props: WorkProps | undefined): WorkProps {
  const own = { ...props };
  if (!own.simulateur) {
    if (kinds.includes('table-vpx')) own.simulateur = 'vpx';
    else if (kinds.includes('table-fpt')) own.simulateur = 'fp';
  }
  return own;
}

// ---------- Déduit des fichiers ----------

/** Ce qu'un fichier choisi apprend sur la création, sans rien demander : la version de VPX, le format d'un média. */
export function deduceFileProps(file: string, kind: WorkKind): WorkProps {
  if (kind === 'table-fpt') return { simulateur: 'fp' };
  if (kind === 'table-vpx') {
    const version = /\.vpx$/i.test(file) ? readVpxFileVersion(file) : undefined;
    return { simulateur: 'vpx', ...(version === undefined ? {} : { vpxMin: version >= 1080 ? ('10.8' as const) : ('10.7' as const) }) };
  }
  if (!mediaTypeOfKind(kind)) return {};
  const found: WorkProps = {};
  const type = mediaKind(file);
  if (type === 'image' || type === 'video') found.support = type;
  const dims = readMediaDimensions(file);
  if (dims) {
    found.orientation = dims.height > dims.width ? 'portrait' : 'paysage';
    found.definition = Math.max(dims.width, dims.height) >= 3000 ? '4k' : 'hd';
  }
  return found;
}

/** Les propriétés déduites d'un nouveau fichier, sans écraser ce que le créateur a déjà coché. */
export function mergeDeduced(props: WorkProps | undefined, deduced: WorkProps): WorkProps {
  return { ...deduced, ...Object.fromEntries(Object.entries(props ?? {}).filter(([, v]) => v !== undefined)) };
}

// ---------- Les filtres de l'avant-première ----------

export interface WorkFilter {
  groupe?: WorkGroup;
  categorie?: WorkKind;
  simulateur?: WorkSimulator;
  vpxMin?: (typeof VPX_MINS)[number];
  usage?: WorkUsage;
  langue?: WorkLangue;
  ecrans?: 2 | 3;
  dmd?: boolean;
  orientation?: (typeof WORK_ORIENTATIONS)[number];
  definition?: (typeof WORK_DEFINITIONS)[number];
  support?: (typeof WORK_SUPPORTS)[number];
  nature?: WorkNature;
  /** Jeu de la base VPS. */
  vps?: string;
}

export const filterActive = (filter: WorkFilter): boolean => Object.values(filter).some((v) => v !== undefined);

export interface FilterableWork {
  tables?: { vps?: string }[];
  proprietes?: WorkProps;
  parties: { sorte: WorkKind }[];
  pack?: { sorte: WorkKind; jeux?: readonly string[] };
}

/** Une création passe un filtre quand elle répond à chacun de ses critères ; une propriété non cochée ne répond à rien. */
export function workMatches(work: FilterableWork, filter: WorkFilter): boolean {
  const kinds = [...work.parties.map((p) => p.sorte), ...(work.pack ? [work.pack.sorte] : [])];
  const props = effectiveProps(kinds, work.proprietes);
  if (filter.groupe && !kinds.some((k) => WORK_KIND_GROUP[k] === filter.groupe)) return false;
  if (filter.categorie && !kinds.includes(filter.categorie)) return false;
  if (filter.simulateur && props.simulateur !== filter.simulateur) return false;
  if (filter.vpxMin && props.vpxMin !== filter.vpxMin) return false;
  if (filter.usage && !props.usages?.includes(filter.usage)) return false;
  if (filter.langue && !props.langues?.includes(filter.langue)) return false;
  if (filter.ecrans && props.ecrans !== filter.ecrans) return false;
  if (filter.dmd !== undefined && props.dmd !== filter.dmd) return false;
  if (filter.orientation && props.orientation !== filter.orientation) return false;
  if (filter.definition && props.definition !== filter.definition) return false;
  if (filter.support && props.support !== filter.support) return false;
  if (filter.nature && props.nature !== filter.nature) return false;
  if (filter.vps && !work.tables?.some((x) => x.vps === filter.vps) && !work.pack?.jeux?.includes(filter.vps)) return false;
  return true;
}
