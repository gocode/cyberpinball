// Catalogue des créateurs : les catégories d'une création, regroupées en quatre groupes. Une partie
// (un fichier) porte une catégorie ; la borne la propose d'après l'extension et le contenu, le créateur
// la confirme. Les anciennes fiches (« media », « table », « topper ») restent valides, lues sous leur
// nouvelle catégorie ; une catégorie inconnue d'un client ancien ne casse rien : voir readWorkKind.

import * as path from 'node:path';
import { t } from './i18n';
import { mediaKind, mediaTypeInfo, readMediaDimensions, type MediaType } from './medias';

export const WORK_GROUPS = ['tables', 'frontons', 'medias', 'complements'] as const;
export type WorkGroup = (typeof WORK_GROUPS)[number];

/** Un type de média du front-end (MEDIA_TYPES), dans l'ordre de la liste. */
const MEDIA_KINDS = [
  ['media-wheel', 'Wheel'],
  ['media-playfield', 'Playfield'],
  ['media-backglass', 'Backglass'],
  ['media-dmd', 'DMD'],
  ['media-fulldmd', 'FullDMD'],
  ['media-topper', 'Topper'],
  ['media-loading', 'Loading'],
  ['media-audio', 'Audio'],
  ['media-audiolaunch', 'AudioLaunch'],
  ['media-gameinfo', 'GameInfo'],
  ['media-gamehelp', 'GameHelp'],
  ['media-realdmd', 'RealDMD'],
  ['media-realcolordmd', 'RealColorDMD'],
  ['media-other', 'Other'],
] as const satisfies readonly (readonly [string, MediaType])[];

export const WORK_KINDS = [
  'table-vpx',
  'table-fpt',
  'b2s',
  'fronton-image',
  ...MEDIA_KINDS.map(([kind]) => kind),
  'pup',
  'altsound',
  'altcolor',
  'pov',
  'dof',
  'music',
] as const;
export type WorkKind = (typeof WORK_KINDS)[number];
type MediaWorkKind = (typeof MEDIA_KINDS)[number][0];

export const WORK_KIND_GROUP: Record<WorkKind, WorkGroup> = {
  'table-vpx': 'tables',
  'table-fpt': 'tables',
  b2s: 'frontons',
  'fronton-image': 'frontons',
  ...(Object.fromEntries(MEDIA_KINDS.map(([kind]) => [kind, 'medias'])) as Record<MediaWorkKind, WorkGroup>),
  pup: 'complements',
  altsound: 'complements',
  altcolor: 'complements',
  pov: 'complements',
  dof: 'complements',
  music: 'complements',
};

/** Les anciennes fiches : « table », « topper » et « media » (des types de médias trop vagues). */
const LEGACY_KINDS: Record<string, WorkKind> = { table: 'table-vpx', topper: 'media-topper', media: 'media-other' };

/** La catégorie d'une partie : la nouvelle, ou l'ancienne remise au net ; `lenient` : une inconnue devient « Autre ». */
export function readWorkKind(raw: unknown, lenient = false): WorkKind | undefined {
  if (typeof raw === 'string') {
    if ((WORK_KINDS as readonly string[]).includes(raw)) return raw as WorkKind;
    if (Object.hasOwn(LEGACY_KINDS, raw)) return LEGACY_KINDS[raw];
  }
  return lenient ? 'media-other' : undefined;
}

export const kindsOfGroup = (group: WorkGroup): WorkKind[] => WORK_KINDS.filter((k) => WORK_KIND_GROUP[k] === group);

/** Le type de média du front-end que range une catégorie ; undefined si ce n'en est pas un. */
export function mediaTypeOfKind(kind: WorkKind): MediaType | undefined {
  if (kind === 'fronton-image') return 'Backglass';
  return MEDIA_KINDS.find(([k]) => k === kind)?.[1];
}

export const isTableKind = (kind: WorkKind): boolean => WORK_KIND_GROUP[kind] === 'tables';

/** Parties qui se voient : au moins un aperçu chacune. */
/** Les fichiers image : leur lien de téléchargement direct les montre, ils sont leur propre aperçu. */
const IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.avif']);
export const isImageFile = (nom: string): boolean => IMAGE_EXTENSIONS.has(path.extname(nom).toLowerCase());

export const PREVIEWED_KINDS: ReadonlySet<WorkKind> = new Set<WorkKind>(WORK_KINDS.filter((k) => k !== 'media-audio' && k !== 'media-audiolaunch' && k !== 'altsound' && k !== 'pov' && k !== 'dof' && k !== 'music'));

export function workGroupLabel(group: WorkGroup): string {
  return group === 'tables' ? t('Tables') : group === 'frontons' ? t('Frontons') : group === 'medias' ? t('Médias du front-end') : t('Compléments');
}

/** Le libellé d'une catégorie ; ceux des médias sont ceux du gestionnaire de médias. */
export function workKindLabel(kind: WorkKind): string {
  const media = MEDIA_KINDS.find(([k]) => k === kind)?.[1];
  if (media) return mediaTypeInfo(media).label;
  switch (kind) {
    case 'table-vpx':
      return t('Table VPX');
    case 'table-fpt':
      return t('Table Future Pinball');
    case 'b2s':
      return t('Fronton (directB2S)');
    case 'fronton-image':
      return t('Image de fronton');
    case 'pup':
      return t('PuP-Pack');
    case 'altsound':
      return t('Son alternatif (AltSound)');
    case 'altcolor':
      return t('Couleurs du DMD (Serum, PAC)');
    case 'pov':
      return t('Point de vue (POV)');
    case 'dof':
      return t('Configuration DOF');
    default:
      return t('Musiques');
  }
}

// ---------- La catégorie proposée ----------

const ALT_COLOR = ['.crz', '.cromc', '.crom', '.pal', '.vni', '.pac', '.cdmd'];
const DOF_NAME = /directoutput|\bdof\b|tablemapping|ledcontrol|cabinet\.xml/i;

/** Le type proposé d'après le seul nom du fichier. */
export function guessWorkKind(name: string): WorkKind {
  const ext = path.extname(name).toLowerCase();
  if (ext === '.vpx') return 'table-vpx';
  if (ext === '.fpt') return 'table-fpt';
  if (ext === '.directb2s') return 'b2s';
  if (ext === '.pov') return 'pov';
  if (ALT_COLOR.includes(ext)) return 'altcolor';
  if (['.ini', '.xml', '.csv'].includes(ext) && DOF_NAME.test(name)) return 'dof';
  if (/pup[-_ ]?pack/i.test(name)) return 'pup';
  if (/alt[-_ ]?sound/i.test(name)) return 'altsound';
  if (/serum|pin2dmd|\bpac\b/i.test(name)) return 'altcolor';
  const kind = mediaKind(name);
  if (kind === 'audio') return /launch|lancement/i.test(name) ? 'media-audiolaunch' : /wheel|roue|menu/i.test(name) ? 'media-audio' : 'music';
  if (/topper/i.test(name)) return 'media-topper';
  if (kind) return mediaKindByName(name, kind === 'video');
  return 'media-other';
}

function mediaKindByName(name: string, video: boolean): WorkKind {
  if (/full[-_ ]?dmd/i.test(name)) return 'media-fulldmd';
  if (/real[-_ ]?color/i.test(name)) return 'media-realcolordmd';
  if (/real[-_ ]?dmd/i.test(name)) return 'media-realdmd';
  if (/\bdmd\b|afficheur/i.test(name)) return 'media-dmd';
  if (/wheel|logo/i.test(name)) return 'media-wheel';
  if (/backglass|fronton|\bbg\b/i.test(name)) return video ? 'media-backglass' : 'fronton-image';
  if (/playfield|plateau/i.test(name)) return 'media-playfield';
  if (/loading|chargement/i.test(name)) return 'media-loading';
  if (/game[-_ ]?info|flyer|prospectus/i.test(name)) return 'media-gameinfo';
  if (/game[-_ ]?help|rules|regles|règles/i.test(name)) return 'media-gamehelp';
  return 'media-other';
}

/** Le type proposé d'après le nom et le contenu : un écran très large est un DMD. */
export function suggestWorkKind(file: string): WorkKind {
  const guessed = guessWorkKind(path.basename(file));
  if (guessed !== 'media-other' && guessed !== 'fronton-image') return guessed;
  const dims = readMediaDimensions(file);
  if (dims && dims.width / dims.height >= 3) return 'media-dmd';
  return guessed;
}
