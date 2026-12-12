// Acquisition de nouvelles tables et de ce qu'elles demandent : catalogue de la base VPS, version conseillée, liste de ce qu'il faut
// pour une borne (table, fronton, ROM, PuP-Pack…), liste d'attente de ce que
// l'utilisateur récupère, rattachement d'un fichier téléchargé à ce qu'il attendait,
// provenance notée dans le .info et mises à jour disponibles.
//
// Cyber Pinball ne télécharge rien à la place de l'utilisateur : presque tous les liens
// de VPS mènent à des pages de forum qui demandent un compte, dont les conditions
// interdisent les robots et le ré-hébergement, et aucun fabricant n'autorise la
// diffusion des ROM pour l'émulation (§ 3 et § 6 de la recherche). L'application montre
// ce qu'il faut, ouvre la bonne page, voit arriver le fichier et le range.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { isPresentation, type Presentation } from './acquire-presentation';
import { writeFileAtomic } from './atomicwrite';
import type { Cabinet } from './model';
import { formatDate, formatList, recognizeText, registerTextRef, t, tn } from './i18n';
import { FUTURE_PINBALL_VPS_FORMAT } from './futurepinball';
import { dmdMediaType } from './medias';
import { requiredForPlay } from './playable';
import { romContent } from './romzip';
import { isPovIniName } from './tablefiles';
import type { TableInfoFile } from './tables';
import { editionMatch, matchVps, searchVps, vpsKey, vpsWords, type VpsDb, type VpsGame, type VpsLink, type VpsTableFile } from './vps';

// ---------------------------------------------------------------------------
// Hôtes des liens

export type LinkHostId = 'vpuniverse' | 'vpforums' | 'pinballnirvana' | 'pinsound' | 'mega' | 'gdrive' | 'dropbox' | 'stern' | 'ipdb' | 'youtube' | 'other';

export interface LinkHost {
  id: LinkHostId;
  /** Nom montré : « vpuniverse.com ». */
  label: string;
  /** Il faut un compte pour télécharger (constaté le 22/10/2026, § 3 de la recherche ; Stern revu le 12/11/2026). */
  account: boolean;
}

/**
 * Un drapeau `account` est un constat, pas une supposition : le revoir quand le site change.
 * sternpinball.com : les pages « game_code » que VPS cite (wp.sternpinball.com/?post_type=game_code&s=…)
 * donnent des liens directs vers le code de jeu (f002.backblazeb2.com/file/gamecode/…), téléchargeables
 * sans connexion (vérifié le 12/11/2026 : AVenglish.zip, 24,8 Mo). Le « Login » de la page n'est que
 * celui du site.
 */
const HOSTS: { id: LinkHostId; pattern: RegExp; label: string; account: boolean }[] = [
  { id: 'vpuniverse', pattern: /(^|\.)vpuniverse\.com$/i, label: 'vpuniverse.com', account: true },
  { id: 'vpforums', pattern: /(^|\.)vpforums\.org$/i, label: 'vpforums.org', account: true },
  { id: 'pinballnirvana', pattern: /(^|\.)pinballnirvana\.com$/i, label: 'pinballnirvana.com', account: true },
  { id: 'pinsound', pattern: /(^|\.)pinsound-community\.org$/i, label: 'pinsound-community.org', account: true },
  { id: 'mega', pattern: /(^|\.)mega\.(nz|io)$/i, label: 'mega.nz', account: false },
  { id: 'gdrive', pattern: /^drive\.google\.com$/i, label: 'Google Drive', account: false },
  { id: 'dropbox', pattern: /(^|\.)dropbox\.com$/i, label: 'Dropbox', account: false },
  { id: 'stern', pattern: /(^|\.)sternpinball\.com$/i, label: 'sternpinball.com', account: false },
  { id: 'ipdb', pattern: /(^|\.)ipdb\.org$/i, label: 'ipdb.org', account: false },
  { id: 'youtube', pattern: /(^|\.)(youtube\.com|youtu\.be)$/i, label: 'YouTube', account: false },
];

/** Hôte d'un lien de VPS, et s'il faut un compte pour y télécharger. */
export function linkHost(url: string): LinkHost {
  let host = '';
  try {
    host = new URL(url).hostname;
  } catch {
    return { id: 'other', label: url, account: false };
  }
  const known = HOSTS.find((h) => h.pattern.test(host));
  return known ? { id: known.id, label: known.label, account: known.account } : { id: 'other', label: host.replace(/^www\./, ''), account: false };
}

/**
 * Clé de la fiche d'un fichier, stable quelle que soit la forme de l'adresse :
 * « vpu:21723 » (vpuniverse.com/files/file/21723-…), « vpf:7318 » (showfile=7318),
 * « pn:4321 » (pinballnirvana.com/forums/resources/<slug>.4321). Sert à rattacher un
 * téléchargement à ce qu'on attendait : la chaîne de redirections passe par la fiche.
 */
export function pageKey(url: string): string | undefined {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return undefined;
  }
  const host = linkHost(url).id;
  if (host === 'vpuniverse' || host === 'pinsound') {
    const m = /\/files\/file\/(\d+)/.exec(u.pathname) ?? /[?&/]file\/(\d+)/.exec(u.search + u.pathname);
    return m ? `${host === 'vpuniverse' ? 'vpu' : 'pinsound'}:${m[1]}` : undefined;
  }
  if (host === 'vpforums') {
    const id = u.searchParams.get('showfile') ?? u.searchParams.get('id');
    return id && /^\d+$/.test(id) ? `vpf:${id}` : undefined;
  }
  if (host === 'pinballnirvana') {
    const m = /\/resources\/(?:[^/]*\.)?(\d+)/.exec(u.pathname);
    return m ? `pn:${m[1]}` : undefined;
  }
  return undefined;
}

/** Liens d'un fichier qui ne sont pas signalés morts, dans l'ordre de VPS. */
export function liveLinks(file: { urls?: VpsLink[] }): VpsLink[] {
  return (file.urls ?? []).filter((l) => typeof l.url === 'string' && /^https?:\/\//i.test(l.url) && !l.broken);
}

// ---------------------------------------------------------------------------
// Catalogue

/** Versions VPX déjà triées, par jeu (tant que sa liste de fichiers est la même) : le catalogue les relit à chaque filtre. */
const versionsOf = new WeakMap<VpsGame, { from: VpsTableFile[] | undefined; list: VpsTableFile[] }>();

/** Versions VPX d'un jeu, la plus récemment mise à jour d'abord (une copie : l'appelant peut la retrier). */
export function vpxVersions(game: VpsGame): VpsTableFile[] {
  const known = versionsOf.get(game);
  if (known && known.from === game.tableFiles) return [...known.list];
  const list = (game.tableFiles ?? []).filter((f) => f && (f.tableFormat ?? 'VPX').toUpperCase() === 'VPX').sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
  versionsOf.set(game, { from: game.tableFiles, list });
  return [...list];
}

/**
 * Version de Future Pinball (format « FP » de VPS, un .fpt) : au catalogue à côté des versions VPX
 * depuis le 20/11/2026 (527 versions, 404 jeux, sur les mêmes sites que les tables VPX).
 */
export function isFuturePinballVersion(file: { tableFormat?: string }): boolean {
  return (file.tableFormat ?? '').toUpperCase() === FUTURE_PINBALL_VPS_FORMAT;
}

/**
 * Logiciel d'une version, en étiquette courte (catalogue, 20/11/2026) : le format de la base VPS tel
 * quel, VPX par défaut. VPX (Visual Pinball X), FP (Future Pinball), FX et FX3 (Pinball FX, Pinball FX3),
 * FX2, VP9 (ancien Visual Pinball), PC (jeu PC d'origine).
 */
export function versionSoftware(file: { tableFormat?: string }): string {
  return (file.tableFormat ?? 'VPX').trim().toUpperCase() || 'VPX';
}

const SOFTWARE_ORDER = ['VPX', 'FP', 'FX', 'FX3', 'FX2', 'VP9', 'PC'];

/**
 * Logiciels pour lesquels un jeu a une version, en étiquettes courtes, dans un ordre fixe (VPX, FP, FX,
 * FX3, puis les autres) : sur chaque carte du catalogue, on voit d'un coup d'œil ce qui existe.
 */
export function gameSoftware(game: VpsGame): string[] {
  const found = new Set((game.tableFiles ?? []).filter(Boolean).map(versionSoftware));
  const rank = (s: string) => (SOFTWARE_ORDER.includes(s) ? SOFTWARE_ORDER.indexOf(s) : SOFTWARE_ORDER.length);
  return [...found].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
}

/** Aperçu d'un fichier de la base VPS (image hébergée par la base elle-même, sans compte). */
const vpsImage = (f: { imgUrl?: string } | undefined): string | undefined =>
  f?.imgUrl && /^https:\/\/virtualpinballspreadsheet\.github\.io\/vps-db\/img\//.test(f.imgUrl) ? f.imgUrl : undefined;

/**
 * Images d'un jeu que donne la base VPS, pour les médias du front-end quand VPinMediaDB n'a rien pour
 * lui (20/11/2026 : Ghostbusters Limited Edition, 5 frontons connus de VPS, aucun média sur
 * VPinMediaDB, et l'écran ne proposait que l'habillage dessiné). Fronton : l'aperçu du plus récent
 * .directb2s qui en a un. Plateau : celui de la version choisie, sinon de la plus récente qui en a un.
 */
export function vpsGameImages(game: VpsGame, version?: VpsTableFile): { backglass?: string; playfield?: string } {
  const recent = <T extends { updatedAt?: number }>(list: T[] | undefined): T[] => [...(list ?? [])].filter(Boolean).sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
  const backglass = recent(game.b2sFiles).map(vpsImage).find(Boolean);
  const playfield = vpsImage(version) ?? recent(game.tableFiles).map(vpsImage).find(Boolean);
  return { ...(backglass ? { backglass } : {}), ...(playfield ? { playfield } : {}) };
}

/** Versions Future Pinball d'un jeu, la plus récemment mise à jour d'abord. */
export function futurePinballVersions(game: VpsGame): VpsTableFile[] {
  return (game.tableFiles ?? []).filter((f) => f && isFuturePinballVersion(f)).sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
}

/** Versions que propose le catalogue : celles pour VPX, puis celles pour Future Pinball. */
export function tableVersions(game: VpsGame): VpsTableFile[] {
  return [...vpxVersions(game), ...futurePinballVersions(game)];
}

const hasFeature = (file: { features?: string[] }, feature: string) => (file.features ?? []).some((f) => f.toLowerCase() === feature.toLowerCase());

/**
 * Cette version se joue sans ROM : jeu électromécanique ou mécanique, version marquée « no ROM », ou
 * table de Future Pinball (son script fait tout le jeu).
 */
export function versionWithoutRom(game: VpsGame, file: VpsTableFile): boolean {
  return /^(EM|PM)$/i.test(game.type ?? '') || hasFeature(file, 'no ROM') || isFuturePinballVersion(file);
}

/** Au moins une version se joue sans ROM (960 jeux VPX sur 2 366 le 22/10/2026 ; toute version Future Pinball). */
export function playableWithoutRom(game: VpsGame): boolean {
  return tableVersions(game).some((f) => versionWithoutRom(game, f));
}

/** « futurepinball » : les jeux qui ont une version pour Future Pinball, et seulement ces versions (20/11/2026). */
export type CatalogKind = 'all' | 'ss' | 'em' | 'original' | 'norom' | 'futurepinball';
export type CatalogState = 'all' | 'missing' | 'installed';
/** « popular » : les jeux les plus suivis d'abord (popularity) ; « name » : par titre ; « recent » : nouveautés d'abord. */
export type CatalogSort = 'popular' | 'name' | 'recent';
export const CATALOG_SORTS: readonly CatalogSort[] = ['popular', 'recent', 'name'];
/**
 * Fichiers que le jeu doit proposer (avec un lien vivant) : fronton, ROM, PuP-Pack…, une
 * version VR, ou des médias sur VPinMediaDB (index passé à catalog()).
 */
export type CatalogSupport = 'any' | 'b2s' | 'rom' | 'pup' | 'altsound' | 'altcolor' | 'music' | 'topper' | 'pov' | 'vr' | 'media';
/** Site où se télécharge la table (ou les fichiers du filtre « Fichiers ») ; « free » : sans compte. */
export type CatalogSite = 'all' | 'vpuniverse' | 'vpforums' | 'pinballnirvana' | 'free';

export const CATALOG_KINDS: readonly CatalogKind[] = ['all', 'norom', 'ss', 'em', 'original', 'futurepinball'];
export const CATALOG_STATES: readonly CatalogState[] = ['missing', 'all', 'installed'];
export const CATALOG_SUPPORTS: readonly CatalogSupport[] = ['any', 'b2s', 'rom', 'pup', 'altsound', 'altcolor', 'music', 'topper', 'pov', 'vr', 'media'];
export const CATALOG_SITES: readonly CatalogSite[] = ['all', 'vpuniverse', 'vpforums', 'pinballnirvana', 'free'];

export interface CatalogFilter {
  /** Titre, initiales, nom de ROM. */
  text?: string;
  kind?: CatalogKind;
  state?: CatalogState;
  vr?: boolean;
  pup?: boolean;
  support?: CatalogSupport;
  site?: CatalogSite;
  sort?: CatalogSort;
}

/** Filtres et tri du catalogue que l'utilisateur garde d'une visite à l'autre (la recherche, non). */
export type CatalogChoice = Required<Pick<CatalogFilter, 'kind' | 'support' | 'site' | 'state' | 'sort'>>;

/** Choix d'origine : tous les jeux pas encore installés, les plus populaires d'abord. */
export const CATALOG_DEFAULT: Readonly<CatalogChoice> = { kind: 'all', support: 'any', site: 'all', state: 'missing', sort: 'popular' };

const catalogChoiceFile = (dataDir: string) => path.join(dataDir, 'catalogue-filtres.json');

/**
 * Derniers filtres et tri choisis (data\catalogue-filtres.json) ; une valeur inconnue (fichier
 * abîmé, tri retiré d'une version à l'autre) reprend celle d'origine, le reste est gardé.
 */
export function loadCatalogChoice(dataDir: string): CatalogChoice {
  let raw: Partial<Record<keyof CatalogChoice, unknown>> = {};
  try {
    raw = JSON.parse(fs.readFileSync(catalogChoiceFile(dataDir), 'utf8').replace(/^﻿/, '')) as typeof raw;
  } catch {
    // Jamais choisi : les valeurs d'origine.
  }
  const pick = <K extends keyof CatalogChoice>(key: K, values: readonly CatalogChoice[K][]): CatalogChoice[K] =>
    values.includes(raw?.[key] as CatalogChoice[K]) ? (raw[key] as CatalogChoice[K]) : CATALOG_DEFAULT[key];
  return { kind: pick('kind', CATALOG_KINDS), support: pick('support', CATALOG_SUPPORTS), site: pick('site', CATALOG_SITES), state: pick('state', CATALOG_STATES), sort: pick('sort', CATALOG_SORTS) };
}

export function saveCatalogChoice(dataDir: string, choice: CatalogChoice): void {
  const file = catalogChoiceFile(dataDir);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const { kind, support, site, state, sort } = choice;
  writeFileAtomic(file, JSON.stringify({ kind, support, site, state, sort }, null, 2) + '\n');
}

/** Ce que catalog() ne trouve pas dans la base VPS : jeux qui ont des médias sur VPinMediaDB (identifiants VPS). */
export interface CatalogExtras {
  media?: ReadonlySet<string>;
}

export const CATALOG_KIND_LABELS: Record<CatalogKind, string> = {
  get all() {
    return t('tous les jeux');
  },
  get ss() {
    return t('électroniques');
  },
  get em() {
    return t('électromécaniques');
  },
  get original() {
    return t('créations originales');
  },
  get norom() {
    return t('sans ROM à trouver');
  },
  get futurepinball() {
    return t('pour Future Pinball');
  },
};

export const CATALOG_STATE_LABELS: Record<CatalogState, string> = {
  get all() {
    return t('installés ou non');
  },
  get missing() {
    return t('pas encore installés');
  },
  get installed() {
    return t('déjà installés');
  },
};

export const CATALOG_SUPPORT_LABELS: Record<CatalogSupport, string> = {
  get any() {
    return t('peu importe');
  },
  get b2s() {
    return t('avec un fronton (.directb2s)');
  },
  get rom() {
    return t('avec sa ROM');
  },
  get pup() {
    return t('avec un PuP-Pack');
  },
  get altsound() {
    return t('avec des sons remasterisés');
  },
  get altcolor() {
    return t('avec des couleurs de DMD');
  },
  get music() {
    return t('avec une musique');
  },
  get topper() {
    return t('avec un topper');
  },
  get pov() {
    return t('avec un point de vue (POV)');
  },
  get vr() {
    return t('jouable en VR');
  },
  get media() {
    return t('avec des médias sur VPinMediaDB');
  },
};

export const CATALOG_SITE_LABELS: Record<CatalogSite, string> = {
  get all() {
    return t('tous les sites');
  },
  vpuniverse: 'vpuniverse.com',
  vpforums: 'vpforums.org',
  pinballnirvana: 'pinballnirvana.com',
  get free() {
    return t('sans compte (Google Drive, MEGA, Dropbox, GitHub…)');
  },
};

/** Hôtes qui ne servent pas de fichier à télécharger : une vidéo, une fiche d'IPDB. */
const NOT_A_DOWNLOAD = new Set<LinkHostId>(['youtube', 'ipdb']);

/** Le lien mène-t-il au site choisi ? « free » : un site qui ne demande pas de compte. */
export function linkOnSite(url: string, site: CatalogSite): boolean {
  if (site === 'all') return true;
  const host = linkHost(url);
  if (site === 'free') return !host.account && !NOT_A_DOWNLOAD.has(host.id);
  return host.id === site;
}

/**
 * Fichiers d'un jeu que vise le filtre « Fichiers » : ceux du genre choisi, ou les
 * versions VPX (tous genres, VR). Un PuP-Pack fourni avec la table compte. undefined
 * pour les médias de VPinMediaDB, qui ne sont pas dans la base VPS.
 */
export function supportFiles(game: VpsGame, support: CatalogSupport): VpsTableFile[] | undefined {
  switch (support) {
    case 'any':
      return tableVersions(game);
    case 'b2s':
      return game.b2sFiles ?? [];
    case 'rom':
      return (game.romFiles ?? []).map((r) => ({ ...r, id: r.id ?? `rom:${r.version}` }) as VpsTableFile);
    case 'pup':
      return [...(game.pupPackFiles ?? []), ...vpxVersions(game).filter((f) => hasFeature(f, 'incl. PuP'))];
    case 'altsound':
      return game.altSoundFiles ?? [];
    case 'altcolor':
      return game.altColorFiles ?? [];
    case 'music':
      return game.soundFiles ?? [];
    case 'topper':
      return game.topperFiles ?? [];
    case 'pov':
      return game.povFiles ?? [];
    case 'vr':
      return vpxVersions(game).filter((f) => hasFeature(f, 'VR'));
    case 'media':
      return undefined;
  }
}

/**
 * Jeux du catalogue : ceux qui ont au moins une version VPX, filtrés et triés. Avec un
 * texte, l'ordre est celui de la recherche (le plus ressemblant d'abord). Le filtre
 * « Fichiers » demande au moins un fichier de ce genre avec un lien vivant ; le site,
 * un tel lien sur ce site (les versions VPX quand le filtre « Fichiers » n'en vise pas).
 * Sans index de VPinMediaDB (`extras.media`), le filtre de ses médias ne garde rien.
 */
export function catalog(db: VpsDb, filter: CatalogFilter, installed: Set<string>, extras: CatalogExtras = {}): VpsGame[] {
  const support = filter.support ?? 'any';
  const site = filter.site ?? 'all';
  const keep = (g: VpsGame) => {
    // « pour Future Pinball » : ses versions seulement, pour les filtres « Site » et « Fichiers » aussi.
    const versions = filter.kind === 'futurepinball' ? futurePinballVersions(g) : tableVersions(g);
    if (!versions.length) return false;
    switch (filter.kind ?? 'all') {
      case 'ss':
        if (!/^SS$/i.test(g.type ?? '')) return false;
        break;
      case 'em':
        if (!/^(EM|PM)$/i.test(g.type ?? '')) return false;
        break;
      case 'original':
        if (!/^original$/i.test(g.manufacturer ?? '')) return false;
        break;
      case 'norom':
        if (!playableWithoutRom(g)) return false;
        break;
    }
    if (filter.state === 'installed' && !installed.has(g.id)) return false;
    if (filter.state === 'missing' && installed.has(g.id)) return false;
    if (filter.vr && !versions.some((f) => hasFeature(f, 'VR'))) return false;
    if (filter.pup && !(g.pupPackFiles?.length || versions.some((f) => hasFeature(f, 'incl. PuP')))) return false;
    if (support === 'media' && !extras.media?.has(g.id)) return false;
    const files = support === 'any' ? versions : (supportFiles(g, support) ?? versions);
    const live = files.filter((f) => liveLinks(f).length);
    if (support !== 'any' && support !== 'media' && !live.length) return false;
    if (site !== 'all' && !live.some((f) => liveLinks(f).some((l) => linkOnSite(l.url, site)))) return false;
    return true;
  };
  const text = filter.text?.trim();
  if (text) return searchVps(db, text, 60).map((c) => c.game).filter(keep);
  const games = db.games.filter(keep);
  const sort = filter.sort ?? 'name';
  if (sort === 'recent') {
    const last = new Map(games.map((g) => [g, lastUpdate(g)]));
    return games.sort((a, b) => last.get(b)! - last.get(a)!);
  }
  if (sort === 'popular') return games.sort((a, b) => popularity(b) - popularity(a) || byTitle(a, b));
  return games.sort(byTitle);
}

/**
 * Ordre des titres, sans casse ni ponctuation. Un seul comparateur pour tout le module :
 * localeCompare avec des options en recrée un à chaque comparaison, et trier les 2 600 jeux
 * de la base prenait une demi-seconde (relevé du 12/11/2026), à chaque touche des filtres.
 */
const TITLES = new Intl.Collator('en', { sensitivity: 'base', ignorePunctuation: true });
const byTitle = (a: VpsGame, b: VpsGame) => TITLES.compare(a.name, b.name) || (a.year ?? 0) - (b.year ?? 0);

/** Fichiers d'un jeu que compte sa popularité : tout ce que la communauté a fait pour lui. */
const POPULARITY_FILES = ['tableFiles', 'b2sFiles', 'romFiles', 'pupPackFiles', 'altSoundFiles', 'altColorFiles', 'soundFiles', 'topperFiles', 'povFiles', 'ruleFiles', 'tutorialFiles'] as const;
const popularityOf = new WeakMap<VpsGame, number>();

/**
 * Popularité d'un jeu, faute de chiffres de téléchargement pour toute la base (VPS n'en a
 * pas ; les forums ne les donnent que fiche par fiche) : le nombre d'auteurs différents qui
 * ont fait quelque chose pour lui (versions, frontons, PuP-Packs, sons, couleurs…), puis le
 * nombre de ces fichiers. Les jeux que tout le monde joue en tête (The Addams Family, Attack
 * from Mars, Medieval Madness) ; une série de variantes d'un même auteur (NFL, une table par
 * équipe) ne passe pas devant. Calculée une fois par jeu.
 */
export function popularity(game: VpsGame): number {
  const known = popularityOf.get(game);
  if (known !== undefined) return known;
  const authors = new Set<string>();
  let files = 0;
  for (const key of POPULARITY_FILES) {
    for (const f of (game[key] ?? []) as { authors?: string[] }[]) {
      files++;
      for (const a of f.authors ?? []) if (a.trim()) authors.add(a.trim().toLowerCase());
    }
  }
  // Les auteurs d'abord ; le nombre de fichiers (plafonné) départage.
  const score = authors.size * 100 + Math.min(files, 99);
  popularityOf.set(game, score);
  return score;
}

/** Dernière nouveauté d'un jeu : la plus récente de ses versions (VPX ou Future Pinball). */
export function lastUpdate(game: VpsGame): number {
  return Math.max(0, ...tableVersions(game).map((f) => f.updatedAt ?? 0));
}

/** Jeux VPS des tables installées : identifiant du .info, ou provenance notée. */
export function installedGames(infos: TableInfoFile[]): Set<string> {
  const ids = new Set<string>();
  for (const info of infos) {
    const id = typeof info.Info?.VPSId === 'string' ? info.Info.VPSId.trim() : '';
    if (id) ids.add(id);
    const source = tableSourceOf(info);
    if (source) ids.add(source.vpsGameId);
  }
  return ids;
}

// ---------------------------------------------------------------------------
// Version conseillée

export interface VersionAdvice {
  file: VpsTableFile;
  /** Pourquoi celle-ci, en clair. */
  reasons: string[];
}

/** Collectif VPW (VPin Workshop) : tables refaites à fond, physique nFozzy, sons Fleep. */
const isVpw = (f: VpsTableFile) => (f.authors ?? []).some((a) => vpsKey(a) === 'vpw');

/**
 * Version conseillée d'un jeu : parmi celles qui ont encore un lien, pas un MOD (une
 * reprise personnelle d'une autre version) si l'on peut, VPW de préférence, la plus
 * récemment mise à jour. Une version Future Pinball seulement si le jeu n'a aucune version VPX à
 * récupérer. undefined si aucune version n'a de lien vivant.
 */
export function recommendVersion(game: VpsGame, opts: { futurePinball?: boolean } = {}): VersionAdvice | undefined {
  // Catalogue filtré « pour Future Pinball » : la version conseillée est la sienne, jamais celle de VPX.
  const vpx = opts.futurePinball ? [] : vpxVersions(game).filter((f) => liveLinks(f).length);
  const versions = vpx.length ? vpx : futurePinballVersions(game).filter((f) => liveLinks(f).length);
  if (!versions.length) return undefined;
  const score = (f: VpsTableFile) => (hasFeature(f, 'MOD') ? -2 : 0) + (isVpw(f) ? 1 : 0);
  const best = [...versions].sort((a, b) => score(b) - score(a) || (b.updatedAt ?? 0) - (a.updatedAt ?? 0))[0]!;
  const reasons: string[] = [];
  if (!vpx.length && !opts.futurePinball) reasons.push(t('table de Future Pinball : ce jeu n’a pas de version VPX à récupérer'));
  if (isVpw(best)) reasons.push(t('table de VPW (VPin Workshop), refaite à fond'));
  if (!hasFeature(best, 'MOD')) reasons.push(t('version d’origine, pas un MOD'));
  if (best === versions[0]) reasons.push(t('la plus récemment mise à jour'));
  else if (best.updatedAt) reasons.push(t('mise à jour le {date}', { date: formatDay(best.updatedAt) }));
  if (versions.length > 1) reasons.push(tn(versions.length - 1, '{n} autre version au choix', '{n} autres versions au choix'));
  return { file: best, reasons };
}

export function formatDay(ms: number): string {
  return formatDate(ms, { day: '2-digit', month: '2-digit', year: 'numeric' });
}

/**
 * « VPW, Sixtoe 1.25 », précédé de l'édition que VPS lui donne : « Galaxy Edition · Funkatron101,
 * JPSalas, Mesterial… 1.2 ». Sans elle, deux versions d'un même jeu ne se distinguaient que par
 * leurs auteurs (JP's Space Cadet, 17/11/2026 : la Galaxy Edition restait introuvable).
 */
export function versionLabel(file: { authors?: string[]; version?: string; edition?: string }): string {
  const authors = (file.authors ?? []).slice(0, 3).join(', ') + ((file.authors?.length ?? 0) > 3 ? '…' : '');
  const who = [authors, file.version].filter(Boolean).join(' ');
  const edition = file.edition?.trim();
  return [edition, who].filter(Boolean).join(' · ') || t('version sans auteur');
}

/**
 * Version d'un jeu que désigne un texte cherché par son édition (« Space Cadet Galaxy Edition »,
 * « galaxy ») : celle dont l'édition répond le mieux (editionMatch), la plus récente à égalité.
 * undefined si le texte ne nomme aucune édition.
 */
export function versionForText(game: VpsGame, text: string, versions: VpsTableFile[] = tableVersions(game)): VpsTableFile | undefined {
  let best: { file: VpsTableFile; score: number } | undefined;
  for (const file of versions) {
    const score = file.edition?.trim() ? editionMatch(game.name, file.edition, text) : 0;
    if (score > (best?.score ?? 0)) best = { file, score };
  }
  return best?.file;
}

/** Une ligne de la liste du catalogue : un jeu, ou une édition d'une de ses versions. */
export interface CatalogLine {
  game: VpsGame;
  /** Version qui porte l'édition (la plus récente de celles qui la portent). */
  version?: VpsTableFile;
}

/**
 * Éditions des versions d'un jeu (« Galaxy Edition », « Family Edition »), une version par
 * édition (la plus récente), celles que nomme `text` d'abord.
 */
export function gameEditions(game: VpsGame, versions: VpsTableFile[], text?: string): { edition: string; version: VpsTableFile; score: number }[] {
  const byEdition = new Map<string, VpsTableFile>();
  for (const v of versions) {
    const edition = v.edition?.trim();
    if (!edition) continue;
    const known = byEdition.get(edition.toLowerCase());
    if (!known || (v.updatedAt ?? 0) > (known.updatedAt ?? 0)) byEdition.set(edition.toLowerCase(), v);
  }
  return [...byEdition.values()]
    .map((version, i) => ({ edition: version.edition!.trim(), version, score: text ? editionMatch(game.name, version.edition!, text) : 0, i }))
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .map(({ edition, version, score }) => ({ edition, version, score }));
}

/**
 * Lignes de la liste du catalogue pendant une recherche : chaque jeu, suivi de ses éditions,
 * une ligne chacune. Celles que nomme la recherche toujours ; toutes les autres quand la
 * recherche désigne le jeu lui-même : tous ses mots sont dans le titre, ou c'est le premier
 * résultat (« taf »). Un jeu trouvé autrement (mots approchés) cite ses éditions sur sa carte.
 * Avant le 20/11/2026, une édition (la Galaxy Edition de JP's Space Cadet,
 * une version du jeu chez VPS) restait cachée dans la galerie de son jeu : « Space Cadet » ne
 * la montrait pas, et le joueur a installé une autre version sans le savoir. Sans recherche,
 * les jeux seuls.
 */
export function catalogLines(games: VpsGame[], text: string | undefined, versions: (game: VpsGame) => VpsTableFile[] = tableVersions): CatalogLine[] {
  const query = text?.trim();
  if (!query) return games.map((game) => ({ game }));
  const typed = vpsWords(query);
  const out: CatalogLine[] = [];
  games.forEach((game, rank) => {
    out.push({ game });
    const editions = gameEditions(game, versions(game), query);
    const title = new Set(vpsWords(game.name));
    const designated = rank === 0 || typed.every((w) => title.has(w));
    const others = designated ? editions.filter((x) => !x.score) : [];
    for (const e of [...editions.filter((x) => x.score > 0), ...others]) out.push({ game, version: e.version });
  });
  return out;
}

// ---------------------------------------------------------------------------
// Ce qu'il faut pour une version

export type NeedKind = 'table' | 'b2s' | 'rom' | 'pup' | 'altsound' | 'altcolor' | 'music' | 'topper' | 'pov' | 'media';

/**
 * Parties d'un jeu, dans l'ordre où on les montre : tout ce qu'un fichier reçu peut
 * apporter. « media » : les médias du menu (pack d'images et de vidéos), que VPS ne liste pas.
 */
export const PART_KINDS: readonly NeedKind[] = ['table', 'b2s', 'rom', 'pup', 'altcolor', 'altsound', 'music', 'pov', 'topper', 'media'];

// Nom d'une partie dans un texte enregistré ({ ref: 'need', id: 'b2s' }), dit à l'affichage.
registerTextRef('need', (id) => (NEED_LABELS as Record<string, string | undefined>)[id]);

export const NEED_LABELS: Record<NeedKind, string> = {
  get table() {
    return t('Table');
  },
  get b2s() {
    return t('Fronton (.directb2s)');
  },
  rom: 'ROM',
  pup: 'PuP-Pack',
  get altsound() {
    return t('Sons remasterisés (altsound)');
  },
  get altcolor() {
    return t('Colorisation du DMD');
  },
  get music() {
    return t('Musique');
  },
  topper: 'Topper',
  get pov() {
    return t('Point de vue (POV)');
  },
  get media() {
    return t('Médias du front-end');
  },
};

export type NeedState = 'have' | 'included' | 'todo' | 'optional' | 'useless' | 'unavailable';

export interface Need {
  kind: NeedKind;
  /** Indispensable pour jouer. */
  required: boolean;
  state: NeedState;
  /** Ce qu'il faut savoir, en clair : « dans la bibliothèque », « fournie avec la table »… */
  detail: string;
  /** Fichiers de VPS qui conviennent, le plus adapté d'abord. */
  files: VpsTableFile[];
  /** ROM : noms possibles (t2_l8). */
  roms?: string[];
}

/** Écrans de la borne qui changent ce qu'il faut : fronton, afficheur, topper. */
export interface CabinetScreens {
  backglass: boolean;
  /** Afficheur : absent, étroit (4:1) ou large (16:9). */
  dmd: 'none' | 'small' | 'full';
  topper: boolean;
}

export function cabinetScreens(cabinet: Cabinet | undefined): CabinetScreens {
  if (!cabinet) return { backglass: true, dmd: 'full', topper: false };
  const dmd = cabinet.roles.dmd ? (dmdMediaType(cabinet) === 'DMD' ? 'small' : 'full') : 'none';
  return { backglass: Boolean(cabinet.roles.backglass), dmd, topper: Boolean(cabinet.roles.topper) };
}

export interface NeedContext {
  screens: CabinetScreens;
  /** ROM présentes (bibliothèque et tables), noms en minuscules. */
  roms: Set<string>;
  /** La table de cette version est déjà installée. */
  installed?: boolean;
  /**
   * Ce qu'apporte vraiment le fichier de la table reçu pour cette version (receivedParts) ;
   * undefined tant qu'il n'est pas arrivé, ou s'il est illisible. Une partie que VPS annonce
   * avec la table (« incl. PuP ») et qui n'y est pas redevient à récupérer.
   */
  tableParts?: readonly NeedKind[];
}

/**
 * VPS annonce-t-il cette partie avec la table (« incl. PuP »), et le fichier reçu le confirme-t-il ?
 * 'unchecked' : annoncée, table pas encore reçue ; 'missing' : annoncée, absente de l'archive reçue.
 * Le 21/11/2026, la Galaxy Edition de JP's Space Cadet, « incl. PuP » chez VPS, est arrivée sans son
 * pack (1,2 Go, à part sur mega.nz) : il était dit « fourni avec la table », jamais récupéré, et la
 * table, dont tout l'afficheur est le pack, paraissait figée. 326 versions de VPS sont « incl. PuP ».
 */
export function claimedPart(version: VpsTableFile, feature: string, kind: NeedKind, tableParts: readonly NeedKind[] | undefined): 'no' | 'unchecked' | 'yes' | 'missing' {
  if (!hasFeature(version, feature)) return 'no';
  if (!tableParts) return 'unchecked';
  return tableParts.includes(kind) ? 'yes' : 'missing';
}

/** « fourni avec la table », ou, la table pas encore reçue, ce que VPS en dit et quand on le vérifie. */
function includedDetail(claim: 'yes' | 'unchecked'): string {
  return claim === 'yes' ? t('fourni avec la table') : t('annoncé avec la table : vérifié à sa réception');
}

/**
 * Les parties qu'apporte vraiment un fichier reçu : sa partie principale, et les autres d'une
 * archive complète (contentParts, noté seulement quand il y en a plusieurs). undefined : contenu inconnu.
 */
export function receivedParts(received: { content?: ContentKind; parts?: NeedKind[] } | undefined): NeedKind[] | undefined {
  if (!received?.content || received.content === 'unknown') return undefined;
  return received.parts?.length ? [...received.parts] : [received.content as NeedKind];
}

const withLinks = <T extends { urls?: VpsLink[] }>(files: T[] | undefined): T[] => (files ?? []).filter((f) => liveLinks(f).length);
const recent = (a: { updatedAt?: number }, b: { updatedAt?: number }) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0);

/**
 * Ce qu'il faut pour jouer cette version sur cette borne, sans rien télécharger :
 * la table, le fronton (sauf s'il est fourni avec la table, ou sans écran de fronton),
 * la ROM (sauf jeu sans ROM ou ROM fournie), puis les compléments facultatifs.
 */
export function requirements(game: VpsGame, version: VpsTableFile, ctx: NeedContext): Need[] {
  const needs: Need[] = [];
  needs.push({
    kind: 'table',
    required: requiredForPlay('table'),
    state: ctx.installed ? 'have' : liveLinks(version).length ? 'todo' : 'unavailable',
    detail: ctx.installed
      ? t('déjà installée sur cette borne')
      : liveLinks(version).length
        ? t('{version}, à récupérer', { version: versionLabel(version) })
        : t('aucun lien vivant pour cette version : choisis-en une autre'),
    files: [version],
  });
  // Table de Future Pinball : son .fpt (et les bibliothèques de son archive) suffit ; ni fronton
  // .directb2s, ni ROM, ni compléments de VPX.
  if (isFuturePinballVersion(version)) return needs;

  // Fronton : celui qui convient aux écrans de la borne d'abord.
  const b2s = withLinks(game.b2sFiles).map((f) => f as VpsTableFile);
  const fits = (f: VpsTableFile) => (ctx.screens.dmd === 'full' ? hasFeature(f, 'FullDMD') || hasFeature(f, '3Screens') : ctx.screens.dmd === 'small' ? hasFeature(f, '3Screens') : hasFeature(f, '2Screens'));
  b2s.sort((a, b) => Number(fits(b)) - Number(fits(a)) || recent(a, b));
  // Annoncé avec la table : dit « fourni » ; démenti par l'archive reçue, il se récupère à part, comme les autres.
  const claimB2s = claimedPart(version, 'incl. B2S', 'b2s', ctx.tableParts);
  if (claimB2s === 'yes' || claimB2s === 'unchecked') needs.push({ kind: 'b2s', required: requiredForPlay('b2s'), state: 'included', detail: includedDetail(claimB2s), files: [] });
  else if (!ctx.screens.backglass) needs.push({ kind: 'b2s', required: requiredForPlay('b2s'), state: 'useless', detail: t('cette borne n’a pas d’écran de fronton'), files: b2s });
  else if (b2s.length) {
    const detail = fits(b2s[0]!)
      ? tn(b2s.length, 'conseillé : {n} fronton, le premier va avec les écrans de la borne', 'conseillé : {n} frontons, le premier va avec les écrans de la borne')
      : tn(b2s.length, 'conseillé : {n} fronton, aucun annoncé pour les écrans de la borne', 'conseillé : {n} frontons, aucun annoncé pour les écrans de la borne');
    needs.push({ kind: 'b2s', required: requiredForPlay('b2s'), state: 'todo', detail, files: b2s });
  } else needs.push({ kind: 'b2s', required: requiredForPlay('b2s'), state: 'unavailable', detail: t('aucun fronton connu de VPS : le front-end en dessinera un'), files: [] });

  // ROM.
  if (!versionWithoutRom(game, version)) {
    const roms = [...new Set((game.romFiles ?? []).map((r) => (r.version ?? '').trim()).filter(Boolean))];
    const present = roms.filter((r) => ctx.roms.has(r.toLowerCase()));
    const claimRom = claimedPart(version, 'incl. ROM', 'rom', ctx.tableParts);
    if (claimRom === 'yes' || claimRom === 'unchecked') needs.push({ kind: 'rom', required: requiredForPlay('rom'), state: 'included', detail: claimRom === 'yes' ? t('fournie avec la table') : t('annoncée avec la table : vérifiée à sa réception'), files: [], roms });
    else if (present.length) needs.push({ kind: 'rom', required: requiredForPlay('rom'), state: 'have', detail: t('{roms} : déjà sur la borne', { roms: present.join(', ') }), files: [], roms });
    else {
      const files = withLinks(game.romFiles).map((r) => ({ ...r, id: r.id ?? `rom:${r.version}` }) as VpsTableFile).sort(recent);
      needs.push({
        kind: 'rom',
        // Aucune ROM connue de VPS (527 versions de créations originales, dont JP's Space Cadet, qui
        // n'en demande aucune) : on ne sait pas s'il en faut une, le script le dira une fois la table
        // installée (« Ce qu'il manque pour jouer »). Indispensable, elle bloquait l'installation
        // rapide de la Galaxy Edition (PinCab, 20/11/2026).
        required: roms.length > 0 && requiredForPlay('rom'),
        state: files.length ? 'todo' : 'unavailable',
        detail: roms.length ? t('{roms} : à récupérer, si tu y as droit', { roms: formatList(roms, 'or') }) : t('nom inconnu de VPS : le script de la table le dira une fois installée'),
        files,
        roms,
      });
    }
  }

  // Compléments facultatifs.
  const optional = (kind: NeedKind, files: VpsTableFile[] | undefined, detail: string, included?: string) => {
    const claim = included ? claimedPart(version, included, kind, ctx.tableParts) : 'no';
    if (claim === 'yes' || claim === 'unchecked') return needs.push({ kind, required: requiredForPlay(kind), state: 'included', detail: includedDetail(claim), files: [] });
    const usable = withLinks(files).sort(recent);
    // Annoncé avec la table mais absent de son archive : la version est faite pour être jouée avec
    // (tout l'afficheur de la Galaxy Edition est son PuP-Pack). Indispensable, il entre dans
    // l'installation rapide ; sans lien connu, il ne bloque rien et le dit.
    if (claim === 'missing') {
      return needs.push({
        kind,
        required: usable.length > 0,
        state: usable.length ? 'todo' : 'unavailable',
        detail: usable.length ? t('annoncé avec la table par VPS, mais absent de son archive : à récupérer à part') : t('annoncé avec la table par VPS, mais absent de son archive, et aucun lien connu'),
        files: usable,
      });
    }
    if (usable.length) needs.push({ kind, required: requiredForPlay(kind), state: 'optional', detail, files: usable });
  };
  optional('pup', game.pupPackFiles, t('facultatif : vidéos sur le fronton et l’afficheur pendant la partie'), 'incl. PuP');
  optional('altsound', game.altSoundFiles, t('facultatif : sons du jeu remasterisés'));
  if (ctx.screens.dmd !== 'none') optional('altcolor', game.altColorFiles, t('facultatif : DMD en couleurs'));
  optional('music', game.soundFiles, t('facultatif : musique pour la table'));
  if (ctx.screens.topper) optional('topper', game.topperFiles, t('facultatif : animation du topper'));
  optional('pov', game.povFiles, t('facultatif : réglage du point de vue de la caméra'));
  return needs;
}

/**
 * Installation rapide d'une version : ce qui est récupéré d'office pour jouer (l'indispensable
 * à récupérer et le fronton conseillé, le premier fichier de chacun), et l'indispensable
 * introuvable, qui l'empêche (une autre version, ou la fiche, ligne par ligne).
 */
export function quickNeeds(needs: Need[]): { get: Need[]; blocked: Need[] } {
  return {
    get: needs.filter((n) => n.state === 'todo' && n.files.length > 0 && (n.required || n.kind === 'b2s')),
    blocked: needs.filter((n) => n.required && n.state === 'unavailable'),
  };
}

// ---------------------------------------------------------------------------
// Liste d'attente

export type WaitState = 'waiting' | 'received' | 'installed';

export interface WaitItem {
  /** Identifiant stable : « <jeu>:<fichier> ». */
  id: string;
  gameId: string;
  /** « Terminator 2 - Judgment Day (Williams 1991) » */
  gameLabel: string;
  kind: NeedKind;
  /** Fichier VPS attendu (table, fronton, ROM…). */
  fileId: string;
  /** « VPW, G5k 1.25 » */
  label: string;
  version?: string;
  authors?: string[];
  /** Mise à jour du fichier chez VPS au moment de l'ajout (pour les mises à jour). */
  updatedAt?: number;
  /** Page ouverte pour le récupérer, et sa clé (pageKey). */
  page: string;
  pageKey?: string;
  /** ROM attendue (nom du zip). */
  rom?: string;
  addedAt: string;
  state: WaitState;
  received?: ReceivedFile;
  /** Table installée pour laquelle on le récupère (parcours « Ce qu'il manque pour jouer », journey.ts). */
  table?: string;
}

export interface ReceivedFile {
  file: string;
  at: string;
  via: 'window' | 'watch' | 'manual';
  url?: string;
  /** Ce que contient le fichier, reconnu à la réception (classifyContent). */
  content?: ContentKind;
  /** Ce qu'il contient, compté (contentSummaryText le dit : « 14 images, 9 vidéos, aucun .vpx »). */
  summary?: ContentCounts;
  /** Toutes les parties qu'il apporte (contentParts) : une archive complète fournit la table, le fronton, la ROM… */
  parts?: NeedKind[];
  /** Rattaché à la demande expresse de l'utilisateur alors qu'il ne convient pas : jamais réorienté d'office. */
  forced?: boolean;
}

/** Fichier reçu sans élément : rien n'y correspondait, il ne convenait pas, ou il a été retiré d'un élément. */
export interface StrayFile {
  file: string;
  at: string;
  via: 'window' | 'watch' | 'manual';
  url?: string;
  content?: ContentKind;
  /** Ce qu'il contient, compté (contentSummaryText le dit : « 14 images, 9 vidéos, aucun .vpx »). */
  summary?: ContentCounts;
  /** Élément auquel il semblait revenir, refusé faute de convenir (confirmation demandée). */
  expected?: string;
  /** Élément attendu auquel il conviendrait. */
  suggested?: string;
  parts?: NeedKind[];
  /** Gardé de côté à la demande de l'utilisateur : jamais rattaché d'office à une partie (repairWaitList). */
  kept?: boolean;
}

export interface WaitList {
  items: WaitItem[];
  /** Fichiers reçus sans élément, gardés pour être rattachés plus tard. */
  strays?: StrayFile[];
  /** Avertissement du catalogue lu et accepté (date ISO). */
  noticeAcceptedAt?: string;
  /** Surveiller le dossier Téléchargements tant que quelque chose est attendu (choix de l'utilisateur). */
  watchDownloads?: boolean;
  /** Le navigateur intégré montre les publicités (choix de l'utilisateur) ; absent : il les bloque (adblock.ts). */
  adsShown?: boolean;
  /** « Affichage compatible » : le navigateur intégré se pose sur son écran sans plein écran ni premier plan absolu (choix de l'utilisateur, acquire-presentation.ts). */
  compatDisplay?: boolean;
  /** Présentation de rechange qui a rendu l'image après un écran noir : reprise aux ouvertures suivantes. */
  presentation?: Presentation;
}

/** Avertissement montré au premier usage du catalogue. */
export function acquisitionNotice(): string {
  return t(
    'Les tables appartiennent à leurs auteurs, les ROM aux fabricants des jeux. Cyber Pinball ne télécharge rien à ta place : il ouvre les pages, tu te connectes et télécharges toi-même, puis il range ce que tu as récupéré. Aucun fabricant n’autorise la diffusion de ses ROM pour l’émulation : ne récupère une ROM que si tu y as droit.',
  );
}

/** <données>\acquisition.json */
export function waitListFile(dataDir: string): string {
  return path.join(dataDir, 'acquisition.json');
}

export function loadWaitList(dataDir: string): WaitList {
  try {
    const raw = JSON.parse(fs.readFileSync(waitListFile(dataDir), 'utf8').replace(/^﻿/, '')) as { items?: unknown };
    const items = Array.isArray(raw.items) ? raw.items.filter((i): i is WaitItem => Boolean(i) && typeof (i as WaitItem).id === 'string' && typeof (i as WaitItem).gameId === 'string') : [];
    for (const i of items) {
      // Anciens fichiers : résumé déjà traduit, relu en comptes.
      if (i.received) setCounts(i.received);
      // « version sans auteur » : jamais enregistré (vide), dit dans la langue du moment.
      if (unnamed(i)) i.label = versionLabel(i);
    }
    const r = raw as WaitList;
    const list: WaitList = { items };
    const strays = Array.isArray(r.strays) ? r.strays.filter((s): s is StrayFile => Boolean(s) && typeof s.file === 'string' && typeof s.at === 'string') : [];
    strays.forEach(setCounts);
    if (strays.length) list.strays = strays;
    if (typeof r.noticeAcceptedAt === 'string') list.noticeAcceptedAt = r.noticeAcceptedAt;
    if (r.watchDownloads === true) list.watchDownloads = true;
    if (r.adsShown === true) list.adsShown = true;
    if (r.compatDisplay === true) list.compatDisplay = true;
    if (isPresentation(r.presentation) && r.presentation !== 'standard') list.presentation = r.presentation;
    return list;
  } catch {
    return { items: [] };
  }
}

/** Fichier sans auteur ni version : son libellé (« version sans auteur ») se traduit à la lecture, il s'enregistre vide. */
const unnamed = (i: WaitItem) => i.kind !== 'rom' && !i.authors?.length && !i.version;

function setCounts(f: { summary?: ContentCounts }): void {
  const counts = readContentCounts(f.summary);
  if (counts) f.summary = counts;
  else delete f.summary;
}

export function saveWaitList(dataDir: string, list: WaitList): void {
  const file = waitListFile(dataDir);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const neutral: WaitList = { ...list, items: list.items.map((i) => (unnamed(i) ? { ...i, label: '' } : i)) };
  writeFileAtomic(file, JSON.stringify(neutral, null, 2) + '\n');
}

/**
 * Ajoute (ou remet en attente) le fichier d'un besoin ; renvoie l'élément. `table` : la
 * table installée à qui il manque (parcours « Ce qu'il manque pour jouer »).
 */
export function addToWaitList(list: WaitList, game: VpsGame, need: Pick<Need, 'kind'> & Partial<Need>, file: VpsTableFile, page: string, now = new Date(), table?: string): WaitItem {
  const id = `${game.id}:${file.id}`;
  const existing = list.items.find((i) => i.id === id);
  if (existing) {
    if (existing.state === 'installed') existing.state = 'waiting';
    existing.page = page;
    existing.pageKey = pageKey(page);
    if (table) existing.table = table;
    return existing;
  }
  const item: WaitItem = {
    id,
    gameId: game.id,
    gameLabel: game.manufacturer && game.year ? `${game.name} (${game.manufacturer} ${game.year})` : game.name,
    kind: need.kind,
    fileId: file.id,
    label: need.kind === 'rom' ? (file.version ?? 'ROM') : versionLabel(file),
    version: file.version,
    authors: file.authors,
    updatedAt: file.updatedAt,
    page,
    pageKey: pageKey(page),
    rom: need.kind === 'rom' ? file.version : undefined,
    addedAt: now.toISOString(),
    state: 'waiting',
  };
  if (table) item.table = table;
  list.items.push(item);
  return item;
}

/** Fichiers en cours d'écriture par un navigateur : jamais un téléchargement fini. */
export function isPartialDownload(name: string): boolean {
  return /\.(crdownload|part|partial|tmp|download|opdownload)$/i.test(name) || /^~\$|^\.~/.test(name);
}

/** Extensions de ce qu'on récupère pour une table : ses fichiers, ses archives, ses vidéos et images (topper, médias du menu). */
const RECEIVABLE = /\.(vpx|fpt|directb2s|zip|7z|rar|mp3|ogg|wav|flac|pov|pac|vni|pal|crz|cromc|mp4|f4v|avi|mkv|webm|mov|png|jpe?g|gif|apng|webp)$/i;

/** Ce fichier peut-il être une partie d'un jeu (table, fronton, archive, son, vidéo…) ? */
export function isReceivable(name: string): boolean {
  return RECEIVABLE.test(name) && !isPartialDownload(name);
}

export interface DownloadFacts {
  /** Adresses de la chaîne de redirections, de la page au fichier (fenêtre « Récupérer »). */
  urls?: string[];
  /** Nom du fichier reçu. */
  filename: string;
  /** Ce qu'il contient (classifyContent, archive listée) ; sans lui, son extension seule. */
  content?: ContentKind;
}

// ---------------------------------------------------------------------------
// Ce que contient un fichier reçu

/** Sorte d'un fichier reçu : celle d'un besoin, un pack de médias du frontend, ou on ne sait pas. */
export type ContentKind = NeedKind | 'media' | 'unknown';

/** « un pack de médias » : ce qu'est le fichier, en clair. */
export const CONTENT_LABELS: Record<ContentKind, string> = {
  get table() {
    return t('une table');
  },
  get b2s() {
    return t('un fronton (.directb2s)');
  },
  get rom() {
    return t('une ROM');
  },
  get pup() {
    return t('un PuP-Pack');
  },
  get altsound() {
    return t('des sons remasterisés (altsound)');
  },
  get altcolor() {
    return t('des couleurs de DMD (Serum, VNI)');
  },
  get music() {
    return t('de la musique');
  },
  get topper() {
    return t('une animation de topper');
  },
  get pov() {
    return t('un point de vue (POV)');
  },
  get media() {
    return t('un pack de médias');
  },
  get unknown() {
    return t('un contenu non reconnu');
  },
};

/** Ce qu'un élément attend, en clair : « un .vpx, ou une archive qui en contient un ». */
export const EXPECTED_LABELS: Record<NeedKind, string> = {
  get table() {
    return t('un .vpx, ou une archive qui en contient un');
  },
  get b2s() {
    return t('un .directb2s, ou une archive qui en contient un');
  },
  get rom() {
    return t('une ROM : un .zip de fichiers de puces, sans dossier');
  },
  get pup() {
    return t('un PuP-Pack : une archive avec des fichiers .pup');
  },
  get altsound() {
    return t('une archive avec altsound.csv ou g-sound.csv');
  },
  get altcolor() {
    return t('un fichier Serum (.cRZ) ou PIN2DMD (.pal et .vni, ou .pac)');
  },
  get music() {
    return t('des fichiers audio (.mp3, .ogg, .wav)');
  },
  get topper() {
    return t('une vidéo ou une image de topper');
  },
  get pov() {
    return t('un fichier de point de vue (.pov, ou .ini de POV)');
  },
  get media() {
    return t('des images ou des vidéos pour le front-end');
  },
};

const AUDIO = /\.(mp3|ogg|wav|flac)$/i;
const COLORS = /\.(pac|vni|pal|crz|crom|cromc)$/i;
const IMAGES = /\.(png|jpe?g|gif|apng|bmp|webp)$/i;
const VIDEOS = /\.(mp4|f4v|avi|mkv|webm|mov|wmv|flv)$/i;
const ARCHIVES = /\.(zip|7z|rar)$/i;

/**
 * Ce que contient un fichier reçu, d'après son nom et, pour une archive, la liste de ce
 * qu'elle contient (entries ; undefined : pas une archive, ou illisible). Une table
 * l'emporte sur ce qu'elle fournit avec elle (fronton, ROM) ; un PuP-Pack sur ses vidéos.
 */
export function classifyContent(name: string, entries?: string[]): ContentKind {
  const lower = name.toLowerCase();
  if (!ARCHIVES.test(lower) || !entries) {
    if (lower.endsWith('.vpx') || lower.endsWith('.fpt')) return 'table';
    if (lower.endsWith('.directb2s')) return 'b2s';
    if (lower.endsWith('.pov') || isPovIniName(lower)) return 'pov';
    if (AUDIO.test(lower)) return 'music';
    if (COLORS.test(lower)) return 'altcolor';
    if (IMAGES.test(lower) || VIDEOS.test(lower)) return /topper/i.test(name) ? 'topper' : 'media';
    return 'unknown';
  }
  const files = entries.map((e) => e.replace(/\\/g, '/')).filter((e) => !e.endsWith('/'));
  const base = (e: string) => e.slice(e.lastIndexOf('/') + 1).toLowerCase();
  const has = (test: (e: string) => boolean) => files.some((e) => test(e.toLowerCase()));
  // Une table de Future Pinball (.fpt) aussi : ses bibliothèques (.fpl) et sa musique la suivent.
  if (has((e) => e.endsWith('.vpx') || e.endsWith('.fpt'))) return 'table';
  if (has((e) => e.endsWith('.directb2s'))) return 'b2s';
  if (has((e) => e.endsWith('.pup') || e.includes('pupvideos/'))) return 'pup';
  if (files.some((e) => ['altsound.csv', 'g-sound.csv'].includes(base(e)))) return 'altsound';
  if (has((e) => COLORS.test(e))) return 'altcolor';
  // Une ROM : des puces, toutes dans un même dossier, quel que soit le format (romzip.ts).
  if (romContent(entries)) return 'rom';
  // Un POV : .pov (VPX 10.7), ou .ini de POV (VPX 10.8, « <table> POV.ini », ou archive qui n'a que des .ini).
  if (has((e) => e.endsWith('.pov') || isPovIniName(base(e))) || (files.length > 0 && files.every((e) => /\.(ini|txt)$/i.test(e)) && files.some((e) => /\.ini$/i.test(e)))) return 'pov';
  const media = files.filter((e) => IMAGES.test(e) || VIDEOS.test(e)).length;
  if (!media && has((e) => AUDIO.test(e))) return 'music';
  if (media) return /topper/i.test(name) && !/media.?pack/i.test(name) ? 'topper' : 'media';
  return 'unknown';
}

/**
 * Ce que contient une archive, compté : enregistré tel quel (acquisition.json), dit dans la
 * langue du moment par contentSummaryText (« 14 images, 9 vidéos, aucun .vpx »).
 */
export interface ContentCounts {
  files: number;
  vpx: number;
  b2s: number;
  pup: number;
  images: number;
  videos: number;
  sounds: number;
  /** Tables de Future Pinball (.fpt) ; absent : aucune (résumés d'avant le 20/11/2026). */
  fpt?: number;
}

/** Ce que contient une archive, pour qu'on juge soi-même ; undefined si ce n'en est pas une, ou illisible. */
export function contentSummary(name: string, entries?: string[]): ContentCounts | undefined {
  if (!ARCHIVES.test(name) || !entries) return undefined;
  const files = entries.map((e) => e.replace(/\\/g, '/')).filter((e) => !e.endsWith('/'));
  const count = (re: RegExp) => files.filter((e) => re.test(e)).length;
  const [vpx, b2s, pup, images, videos, sounds, fpt] = [/\.vpx$/i, /\.directb2s$/i, /\.pup$/i, IMAGES, VIDEOS, AUDIO, /\.fpt$/i].map(count) as [number, number, number, number, number, number, number];
  return { files: files.length, vpx, b2s, pup, images, videos, sounds, ...(fpt ? { fpt } : {}) };
}

/** « 14 images, 9 vidéos, aucun .vpx » */
export function contentSummaryText(c: ContentCounts | undefined): string | undefined {
  if (!c) return undefined;
  const shown = [
    c.vpx ? tn(c.vpx, '{n} .vpx', '{n} .vpx') : '',
    c.fpt ? tn(c.fpt, '{n} table Future Pinball (.fpt)', '{n} tables Future Pinball (.fpt)') : '',
    c.b2s ? tn(c.b2s, '{n} .directb2s', '{n} .directb2s') : '',
    c.pup ? tn(c.pup, '{n} fichier .pup', '{n} fichiers .pup') : '',
    c.images ? tn(c.images, '{n} image', '{n} images') : '',
    c.videos ? tn(c.videos, '{n} vidéo', '{n} vidéos') : '',
    c.sounds ? tn(c.sounds, '{n} son', '{n} sons') : '',
  ].filter(Boolean);
  if (!shown.length) shown.push(tn(c.files, '{n} fichier', '{n} fichiers'));
  if (!c.vpx && !c.fpt) shown.push(t('aucun .vpx'));
  return shown.join(', ');
}

/** Clés de contentSummaryText, et ce que compte chacune : pour relire un ancien résumé déjà traduit. */
const SUMMARY_KEYS: Record<string, keyof ContentCounts> = {
  '{n} .vpx': 'vpx', // i18n-ignore : clé du catalogue (tn de contentSummaryText)
  '{n} .directb2s': 'b2s', // i18n-ignore : clé du catalogue (tn de contentSummaryText)
  '{n} fichier .pup': 'pup', // i18n-ignore : clé du catalogue (tn de contentSummaryText)
  '{n} fichiers .pup': 'pup', // i18n-ignore : clé du catalogue (tn de contentSummaryText)
  '{n} image': 'images', // i18n-ignore : clé du catalogue (tn de contentSummaryText)
  '{n} images': 'images', // i18n-ignore : clé du catalogue (tn de contentSummaryText)
  '{n} vidéo': 'videos', // i18n-ignore : clé du catalogue (tn de contentSummaryText)
  '{n} vidéos': 'videos', // i18n-ignore : clé du catalogue (tn de contentSummaryText)
  '{n} son': 'sounds', // i18n-ignore : clé du catalogue (tn de contentSummaryText)
  '{n} sons': 'sounds', // i18n-ignore : clé du catalogue (tn de contentSummaryText)
  '{n} fichier': 'files', // i18n-ignore : clé du catalogue (tn de contentSummaryText)
  '{n} fichiers': 'files', // i18n-ignore : clé du catalogue (tn de contentSummaryText)
};

/**
 * Résumé lu dans acquisition.json : les comptes, ou, dans un ancien fichier, la phrase déjà
 * traduite (« 1 image, 3 vidéos, aucun .vpx », « 18 .pup files ») relue en comptes. Le
 * total des fichiers, absent de la phrase, vaut la somme reconnue. undefined si rien n'est reconnu.
 */
export function readContentCounts(value: unknown): ContentCounts | undefined {
  const zero: ContentCounts = { files: 0, vpx: 0, b2s: 0, pup: 0, images: 0, videos: 0, sounds: 0 };
  if (value && typeof value === 'object') {
    const c = { ...zero };
    for (const k of Object.keys(zero) as (keyof ContentCounts)[]) {
      const v = (value as Record<string, unknown>)[k];
      if (typeof v === 'number' && Number.isInteger(v) && v >= 0) c[k] = v;
    }
    const fpt = (value as Record<string, unknown>).fpt;
    if (typeof fpt === 'number' && Number.isInteger(fpt) && fpt > 0) c.fpt = fpt;
    return c;
  }
  if (typeof value !== 'string') return undefined;
  const c = { ...zero };
  let known = 0;
  let filesSaid = false;
  for (const piece of value.split(/,\s*/)) {
    const said = recognizeText(piece.trim(), Object.keys(SUMMARY_KEYS));
    const n = said?.params?.n;
    if (!said || typeof n !== 'number') continue;
    const field = SUMMARY_KEYS[said.key]!;
    c[field] = n;
    if (field === 'files') filesSaid = true;
    known++;
  }
  if (!known) return undefined;
  if (!filesSaid) c.files = c.vpx + c.b2s + c.pup + c.images + c.videos + c.sounds;
  return c;
}

/**
 * Toutes les parties d'un jeu qu'apporte un fichier reçu, la principale (classifyContent)
 * d'abord : une archive complète fournit la table, son fronton, sa ROM (dans un dossier
 * roms), son PuP-Pack… Vide quand on ne sait pas ce qu'il contient.
 */
export function contentParts(name: string, entries?: string[]): NeedKind[] {
  const main = classifyContent(name, entries);
  const parts: NeedKind[] = main === 'unknown' ? [] : [main];
  if (!ARCHIVES.test(name) || !entries) return parts;
  const files = entries.map((e) => e.replace(/\\/g, '/').toLowerCase()).filter((e) => !e.endsWith('/'));
  const has = (test: (e: string) => boolean) => files.some(test);
  const base = (e: string) => e.slice(e.lastIndexOf('/') + 1);
  const found: [NeedKind, boolean][] = [
    ['table', has((e) => e.endsWith('.vpx') || e.endsWith('.fpt'))],
    ['b2s', has((e) => e.endsWith('.directb2s'))],
    ['rom', has((e) => e.endsWith('.zip') && /(^|\/)roms\//.test(e))],
    ['pup', has((e) => e.endsWith('.pup') || e.includes('pupvideos/'))],
    ['altcolor', has((e) => COLORS.test(e))],
    ['altsound', files.some((e) => ['altsound.csv', 'g-sound.csv'].includes(base(e)))],
    ['music', has((e) => /(^|\/)music\//.test(e) && AUDIO.test(e))],
    ['pov', has((e) => e.endsWith('.pov') || isPovIniName(base(e)))],
  ];
  for (const [kind, present] of found) if (present && !parts.includes(kind)) parts.push(kind);
  return parts;
}

/**
 * Ce fichier convient-il à ce qu'attend l'élément ? 'unknown' quand on ne sait pas ce
 * qu'il contient (archive illisible) : on le prend alors sans pouvoir le vérifier.
 */
export function contentFits(kind: NeedKind, content: ContentKind | undefined): 'yes' | 'no' | 'unknown' {
  if (!content || content === 'unknown') return 'unknown';
  if (content === kind) return 'yes';
  // Un topper se distribue comme une vidéo, tout comme les médias du frontend.
  if (kind === 'topper' && content === 'media') return 'yes';
  return 'no';
}

/** Comme contentFits, mais une archive qui apporte cette partie avec d'autres convient aussi (table et PuP-Pack ensemble). */
export function partFits(kind: NeedKind, seen: { content?: ContentKind; parts?: NeedKind[] } | undefined): 'yes' | 'no' | 'unknown' {
  const fit = contentFits(kind, seen?.content);
  return fit === 'no' && seen?.parts?.includes(kind) ? 'yes' : fit;
}

/**
 * Élément de la liste d'attente auquel revient un fichier reçu : d'abord par la fiche
 * traversée (chaîne de redirections de la fenêtre « Récupérer »), sinon par son nom
 * (zip au nom de la ROM, .directb2s, nom du jeu rapproché de la base VPS), parmi les
 * éléments encore attendus. undefined si rien ne correspond sans doute possible.
 */
export function matchDownload(list: WaitList, d: DownloadFacts, vps?: VpsDb): WaitItem | undefined {
  const waiting = list.items.filter((i) => i.state === 'waiting');
  if (!waiting.length || isPartialDownload(d.filename) || !RECEIVABLE.test(d.filename)) return undefined;
  const keys = new Set((d.urls ?? []).map(pageKey).filter((k): k is string => Boolean(k)));
  const content = d.content ?? classifyContent(d.filename);
  // Une fiche de forum propose parfois plusieurs fichiers (la table et son pack de médias) :
  // la fiche traversée ne suffit pas quand le contenu dit autre chose.
  const byPage = waiting.filter((i) => i.pageKey && keys.has(i.pageKey));
  if (byPage.length === 1 && contentFits(byPage[0]!.kind, content) !== 'no') return byPage[0];
  const base = d.filename.replace(/\.[^.]+$/, '');
  const ext = path.extname(d.filename).toLowerCase();
  // Zip au nom de la ROM attendue (s'il contient bien une ROM, quand on l'a lu).
  const rom = waiting.find((i) => i.kind === 'rom' && i.rom && i.rom.toLowerCase() === base.toLowerCase());
  if (rom && contentFits('rom', content) !== 'no') return rom;
  // Contenu reconnu : seuls les éléments qu'il peut remplir ; sinon d'après l'extension.
  const kinds: NeedKind[] =
    content !== 'unknown'
      ? PART_KINDS.filter((k) => contentFits(k, content) === 'yes')
      : ext === '.vpx' ? ['table'] : ext === '.directb2s' ? ['b2s'] : ext === '.pov' || isPovIniName(d.filename) ? ['pov'] : /\.(mp3|ogg|wav)$/.test(ext) ? ['music'] : /\.(pac|vni|pal|crz|cromc)$/.test(ext) ? ['altcolor'] : PART_KINDS.filter((k) => k !== 'rom' && k !== 'media');
  const candidates = (byPage.length ? byPage : waiting).filter((i) => kinds.includes(i.kind));
  if (candidates.length === 1 && (byPage.length || candidates[0]!.kind !== 'table' || ext === '.vpx' || ext === '.directb2s' || content === 'table')) {
    // Un seul attendu de cette sorte : encore faut-il que le nom ne désigne pas un autre jeu.
    if (!vps) return candidates[0];
  }
  if (!vps) return undefined;
  const games = new Set(matchVps(vps, { names: [d.filename] }, { deep: true, max: 5 }).candidates.filter((c) => c.score >= 0.6).map((c) => c.game.id));
  const ofGame = candidates.filter((i) => games.has(i.gameId));
  if (ofGame.length === 1) return ofGame[0];
  // Plusieurs attendus du même jeu (table et PuP-Pack en zip) : le nom tranche s'il le dit.
  const named = ofGame.filter((i) => (i.kind === 'pup' ? /pup/i.test(d.filename) : i.kind === 'altsound' ? /alt.?sound/i.test(d.filename) : i.kind === 'altcolor' ? /serum|pac|colou?r|vni/i.test(d.filename) : i.kind === 'table' ? !/pup|alt.?sound|serum|b2s|backglass|topper|wheel|media/i.test(d.filename) : false));
  return named.length === 1 ? named[0] : undefined;
}

/** Marque un élément reçu, avec le fichier, d'où il vient et ce qu'il contient. */
export function markReceived(item: WaitItem, file: string, via: 'window' | 'watch' | 'manual', now = new Date(), url?: string, content?: { content?: ContentKind; summary?: ContentCounts; parts?: NeedKind[]; forced?: boolean }): void {
  item.state = 'received';
  item.received = { file, at: now.toISOString(), via, url };
  if (content?.content) item.received.content = content.content;
  if (content?.summary) item.received.summary = content.summary;
  if (content?.parts?.length) item.received.parts = content.parts;
  if (content?.forced) item.received.forced = true;
}

export interface Placement {
  /** Élément auquel revient le fichier : celui qu'il remplit, ou celui qu'on attendait et qu'il ne remplit pas. */
  item?: WaitItem;
  /**
   * fits : il convient ; unknown : contenu illisible, pris sans vérification ; mismatch : il
   * ne convient pas à l'élément (confirmation à demander) ; none : rien ne lui correspond.
   */
  verdict: 'fits' | 'unknown' | 'mismatch' | 'none';
  /** Élément attendu du même jeu auquel il conviendrait, à proposer. */
  better?: WaitItem;
  /**
   * Partie à ajouter au jeu, d'après le contenu : aucun élément de cette sorte n'était attendu
   * (un PuP-Pack proposé sur la même page que la table). Verdict « fits ».
   */
  create?: NewPart;
  /** Élément qu'on attendait et que le fichier ne remplit pas : le fichier va dans sa propre partie. */
  instead?: WaitItem;
}

/** Partie d'un jeu à ajouter à la liste d'attente, d'après le contenu d'un fichier reçu. */
export interface NewPart {
  gameId: string;
  gameLabel: string;
  kind: NeedKind;
  /** « VPW 1.25 », ou le nom du fichier reçu faute de fichier VPS reconnu. */
  label: string;
  /** Page d'où il vient (sans paramètres de téléchargement). */
  page: string;
  /** Fichier VPS de cette partie dont un lien mène à la même page. */
  file?: VpsTableFile;
  /** Table installée à qui il revient. */
  table?: string;
}

const keysOf = (urls: (string | undefined)[] | undefined) => new Set((urls ?? []).map((u) => (u ? pageKey(u) : undefined)).filter((k): k is string => Boolean(k)));

/** Jeu dont un élément a été récupéré sur l'une de ces pages ; undefined s'il n'y en a pas, ou plusieurs. */
function gameOfPages(list: WaitList, keys: Set<string>): string | undefined {
  const games = new Set(list.items.filter((i) => i.pageKey && keys.has(i.pageKey)).map((i) => i.gameId));
  return games.size === 1 ? [...games][0] : undefined;
}

/**
 * Fichiers VPS d'une partie d'un jeu, de cette sorte seulement : une version de la table
 * qui fournit son PuP-Pack (« incl. PuP ») reste une table, jamais le PuP-Pack.
 */
export function partFiles(game: VpsGame, kind: NeedKind): VpsTableFile[] {
  switch (kind) {
    case 'table':
      return tableVersions(game);
    case 'rom':
      return supportFiles(game, 'rom') ?? [];
    case 'b2s':
      return game.b2sFiles ?? [];
    case 'pup':
      return game.pupPackFiles ?? [];
    case 'altsound':
      return game.altSoundFiles ?? [];
    case 'altcolor':
      return game.altColorFiles ?? [];
    case 'music':
      return game.soundFiles ?? [];
    case 'topper':
      return game.topperFiles ?? [];
    case 'pov':
      return game.povFiles ?? [];
    case 'media':
      return [];
  }
}

/** Élément attendu de cette partie du jeu, celui de la même page d'abord. */
function waitingPart(list: WaitList, gameId: string, kind: NeedKind, keys: Set<string>): WaitItem | undefined {
  const waiting = list.items.filter((i) => i.gameId === gameId && i.state === 'waiting' && i.kind === kind);
  return waiting.find((i) => i.pageKey && keys.has(i.pageKey)) ?? waiting[0];
}

/** Ce qu'il faut pour ajouter au jeu la partie que ce fichier apporte. */
function newPart(list: WaitList, gameId: string, kind: NeedKind, filename: string, urls: (string | undefined)[] | undefined, vps: VpsDb | undefined, from?: WaitItem): NewPart {
  const keys = keysOf(urls);
  const ref = from ?? list.items.find((i) => i.gameId === gameId);
  const game = vps?.games.find((g) => g.id === gameId);
  const file = game ? partFiles(game, kind).find((f) => liveLinks(f).some((l) => keys.has(pageKey(l.url) ?? ''))) : undefined;
  const link = file ? liveLinks(file).find((l) => keys.has(pageKey(l.url) ?? '')) : undefined;
  const sameRef = ref?.pageKey && keys.has(ref.pageKey) ? ref.page : undefined;
  const first = (urls ?? []).find((u): u is string => Boolean(u && pageKey(u)));
  const page = link?.url ?? sameRef ?? (first ? first.replace(/[?#].*$/, '') : (ref?.page ?? ''));
  const gameLabel = ref?.gameLabel ?? (game ? (game.manufacturer && game.year ? `${game.name} (${game.manufacturer} ${game.year})` : game.name) : gameId);
  const label = file ? (kind === 'rom' ? (file.version ?? 'ROM') : versionLabel(file)) : path.basename(filename).replace(/\.[^.]+$/, '');
  const part: NewPart = { gameId, gameLabel, kind, label, page };
  if (file) part.file = file;
  if (ref?.table) part.table = ref.table;
  return part;
}

/** Ajoute à la liste la partie d'un jeu (reprise si elle y est déjà) ; elle est attendue jusqu'à ce qu'on lui donne son fichier. */
export function addPart(list: WaitList, part: NewPart, now = new Date()): WaitItem {
  const fileId = part.file?.id ?? `recu-${part.kind}`;
  // Un élément d'une autre sorte sous le même identifiant n'est jamais repris : une partie n'en remplit pas une autre.
  const taken = list.items.some((i) => i.id === `${part.gameId}:${fileId}` && i.kind !== part.kind);
  const id = taken ? `${part.gameId}:${fileId}:${part.kind}` : `${part.gameId}:${fileId}`;
  const existing = list.items.find((i) => i.id === id);
  if (existing) {
    if (existing.state === 'installed') existing.state = 'waiting';
    if (part.table) existing.table = part.table;
    if (!part.file) existing.label = part.label;
    return existing;
  }
  const item: WaitItem = { id, gameId: part.gameId, gameLabel: part.gameLabel, kind: part.kind, fileId, label: part.label, page: part.page, pageKey: pageKey(part.page), addedAt: now.toISOString(), state: 'waiting' };
  if (part.file) {
    item.version = part.file.version;
    item.authors = part.file.authors;
    item.updatedAt = part.file.updatedAt;
    if (part.kind === 'rom') item.rom = part.file.version;
  }
  if (part.table) item.table = part.table;
  list.items.push(item);
  return item;
}

/**
 * Où ranger un fichier reçu : l'élément qu'il remplit (matchDownload), sinon celui pour
 * lequel la fenêtre « Récupérer » était ouverte (opened, même déjà reçu : on récupère de
 * nouveau), en vérifiant que le contenu convient. Un fichier qui ne convient pas à ce qu'on
 * attendait va dans la partie du jeu qui correspond à son contenu, attendue ou ajoutée
 * (create), quand le jeu est sûr : fenêtre ouverte pour ce jeu, ou page d'un de ses éléments.
 * Sinon (jeu deviné d'après le nom, contenu illisible) : verdict « mismatch », on demande.
 */
export function placeDownload(list: WaitList, d: DownloadFacts, vps?: VpsDb, opened?: string): Placement {
  const content = d.content ?? classifyContent(d.filename);
  const matched = matchDownload(list, { ...d, content }, vps);
  const open = opened ? list.items.find((i) => i.id === opened && i.state !== 'installed') : undefined;
  const receivable = !isPartialDownload(d.filename) && RECEIVABLE.test(d.filename);
  const item = matched ?? (open && receivable ? open : undefined);
  const fit = item ? contentFits(item.kind, content) : 'no';
  if (item && fit !== 'no') return { item, verdict: fit === 'yes' ? 'fits' : 'unknown' };
  const keys = keysOf(d.urls);
  const gameId = item?.gameId ?? (receivable ? gameOfPages(list, keys) : undefined);
  if (gameId && content !== 'unknown') {
    // Le jeu est sûr : la fenêtre était ouverte pour lui, ou le fichier vient de la page d'un de ses éléments.
    const sure = !item || item === open || [...list.items].some((i) => i.gameId === gameId && i.pageKey && keys.has(i.pageKey));
    if (sure) {
      const kind = content as NeedKind;
      const target = waitingPart(list, gameId, kind, keys);
      const placed: Placement = target ? { item: target, verdict: 'fits' } : { verdict: 'fits', create: newPart(list, gameId, kind, d.filename, d.urls, vps, item) };
      if (item) placed.instead = item;
      return placed;
    }
  }
  const better = betterItem(list, content, gameId);
  if (!item) return better ? { verdict: 'none', better } : { verdict: 'none' };
  return better ? { item, verdict: 'mismatch', better } : { item, verdict: 'mismatch' };
}

/** Seul élément attendu du jeu que ce contenu remplirait. */
function betterItem(list: WaitList, content: ContentKind, gameId: string | undefined): WaitItem | undefined {
  if (!gameId || content === 'unknown') return undefined;
  const fits = list.items.filter((i) => i.gameId === gameId && i.state === 'waiting' && contentFits(i.kind, content) === 'yes');
  return fits.length === 1 ? fits[0] : undefined;
}

export interface Routed {
  item: WaitItem;
  /** La partie a été ajoutée au jeu pour ce fichier. */
  created: boolean;
  /** Élément qu'on attendait, que le fichier ne remplissait pas (il reste attendu). */
  instead?: WaitItem;
  /** Éléments attendus du même jeu que le fichier apporte aussi : plus attendus à part. */
  covered: WaitItem[];
  /** Ancien fichier de l'élément, gardé de côté. */
  replaced?: string;
}

/**
 * Range un fichier reçu selon le placement : dans l'élément, ou dans la partie ajoutée au
 * jeu. Les autres parties qu'il apporte (archive complète : fronton, ROM, PuP-Pack) ne
 * sont plus attendues à part. undefined si le placement ne range rien (on demande).
 */
export function routeReceived(list: WaitList, place: Placement, file: Omit<ReceivedFile, 'at'> & { at?: string }, now = new Date()): Routed | undefined {
  if (place.verdict === 'mismatch' || place.verdict === 'none') return undefined;
  const count = list.items.length;
  const item = place.create ? addPart(list, place.create, now) : place.item;
  if (!item) return undefined;
  const replaced = attachFile(list, item, file, now);
  const routed: Routed = { item, created: list.items.length > count, covered: coverParts(list, item) };
  if (place.instead && place.instead !== item) routed.instead = place.instead;
  if (replaced) routed.replaced = replaced;
  return routed;
}

/** Retire les éléments attendus du jeu que le fichier reçu de cet élément apporte aussi ; les renvoie. */
function coverParts(list: WaitList, item: WaitItem): WaitItem[] {
  const parts = item.received?.parts ?? [];
  const covered = list.items.filter((i) => i !== item && i.gameId === item.gameId && i.state === 'waiting' && i.kind !== item.kind && parts.includes(i.kind));
  for (const c of covered) removeItem(list, c, false);
  return covered;
}

/** Élément reçu du jeu dont le fichier apporte cette partie (archive complète), s'il y en a un. */
export function coveredBy(list: WaitList, gameId: string, kind: NeedKind): WaitItem | undefined {
  return list.items.find((i) => i.gameId === gameId && i.state === 'received' && i.kind !== kind && Boolean(i.received?.parts?.includes(kind)));
}

/** Garde un fichier reçu de côté, sans élément (rien n'y correspondait, ou on l'a retiré d'un élément). */
export function setAside(list: WaitList, received: Omit<StrayFile, 'at'> & { at?: string }, now = new Date()): StrayFile {
  const strays = (list.strays ??= []);
  const existing = strays.find((s) => samePathText(s.file, received.file));
  const stray: StrayFile = { ...received, at: received.at ?? now.toISOString() };
  for (const key of Object.keys(stray) as (keyof StrayFile)[]) if (stray[key] === undefined) delete stray[key];
  if (existing) Object.assign(existing, stray);
  else strays.push(stray);
  return existing ?? stray;
}

/** Retire un fichier de ceux gardés de côté (rattaché, mis à la corbeille, oublié). */
export function forgetStray(list: WaitList, file: string): void {
  list.strays = (list.strays ?? []).filter((s) => !samePathText(s.file, file));
  if (!list.strays.length) delete list.strays;
}

const samePathText = (a: string, b: string) => path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();

/**
 * Rattache un fichier à un élément (réaffectation, remplacement, fichier gardé de côté) :
 * l'élément devient reçu ; le fichier qu'il avait, s'il en avait un autre, est gardé de côté.
 * Renvoie ce fichier remplacé.
 */
export function attachFile(list: WaitList, item: WaitItem, file: Omit<ReceivedFile, 'at'> & { at?: string }, now = new Date()): string | undefined {
  const previous = item.received && !samePathText(item.received.file, file.file) ? item.received : undefined;
  forgetStray(list, file.file);
  // Le même fichier ne remplit pas deux éléments : celui qui l'avait redevient attendu.
  for (const other of list.items) if (other !== item && other.state === 'received' && other.received && samePathText(other.received.file, file.file)) clearItem(list, other, false);
  if (previous) setAside(list, { file: previous.file, via: previous.via, url: previous.url, content: previous.content, summary: previous.summary, parts: previous.parts, at: previous.at });
  markReceived(item, file.file, file.via, file.at ? new Date(file.at) : now, file.url, file);
  // L'élément a son fichier : les fichiers gardés de côté ne lui sont plus une question.
  for (const s of list.strays ?? []) {
    if (s.expected === item.id) delete s.expected;
    if (s.suggested === item.id) delete s.suggested;
  }
  return previous?.file;
}

/** Déplace le fichier reçu d'un élément vers un autre ; le premier redevient attendu. */
export function reassignFile(list: WaitList, from: WaitItem, to: WaitItem, now = new Date()): void {
  const received = from.received;
  if (!received || from === to) return;
  clearItem(list, from, false);
  attachFile(list, to, received, now);
}

/**
 * Vide un élément reçu : il redevient attendu. keep : le fichier est gardé de côté (à
 * rattacher plus tard) ; sinon il est renvoyé, pour la corbeille. Renvoie le fichier.
 */
export function clearItem(list: WaitList, item: WaitItem, keep: boolean): string | undefined {
  const received = item.received;
  item.state = 'waiting';
  delete item.received;
  if (!received) return undefined;
  if (keep) setAside(list, { file: received.file, via: received.via, url: received.url, content: received.content, summary: received.summary, parts: received.parts, at: received.at });
  return received.file;
}

/** Ne plus attendre un élément ; son fichier reçu est gardé de côté (keep) ou renvoyé, pour la corbeille. */
export function removeItem(list: WaitList, item: WaitItem, keep: boolean): string | undefined {
  const file = item.state === 'received' ? clearItem(list, item, keep) : undefined;
  list.items = list.items.filter((i) => i !== item);
  for (const s of list.strays ?? []) {
    if (s.expected === item.id) delete s.expected;
    if (s.suggested === item.id) delete s.suggested;
  }
  return file;
}

/**
 * Retire un jeu entier de la liste d'attente (les tables installées n'en dépendent pas) ;
 * renvoie les fichiers reçus de ses éléments, que l'appelant garde ou met à la corbeille.
 */
export function removeGame(list: WaitList, gameId: string): string[] {
  const files: string[] = [];
  for (const item of list.items.filter((i) => i.gameId === gameId)) {
    const file = removeItem(list, item, false);
    if (file) files.push(file);
  }
  return files;
}

export interface WaitProblem {
  item: WaitItem;
  /** mismatch : le fichier reçu ne convient pas ; missing : il a disparu (déplacé ou effacé). */
  problem: 'mismatch' | 'missing';
  content?: ContentKind;
  /** Élément attendu du même jeu auquel le fichier conviendrait. */
  better?: WaitItem;
}

/**
 * Éléments reçus à corriger : fichier disparu, ou qui ne convient pas à l'élément (un pack
 * de médias rangé comme table, par exemple par une version qui ne vérifiait rien).
 * contentOf : ce que contient un fichier (noté à la réception, ou lu par l'appelant).
 */
export function waitListProblems(list: WaitList, contentOf: (item: WaitItem) => ContentKind | undefined, exists: (file: string) => boolean = fs.existsSync): WaitProblem[] {
  const problems: WaitProblem[] = [];
  for (const item of list.items) {
    if (item.state !== 'received' || !item.received) continue;
    if (!exists(item.received.file)) {
      problems.push({ item, problem: 'missing' });
      continue;
    }
    const content = contentOf(item) ?? item.received.content;
    // Rattaché à la demande expresse de l'utilisateur : son choix, pas un problème.
    if (item.received.forced || partFits(item.kind, { content, parts: item.received.parts }) !== 'no') continue;
    const better = betterItem(list, content!, item.gameId);
    problems.push(better ? { item, problem: 'mismatch', content, better } : { item, problem: 'mismatch', content });
  }
  return problems;
}

/** Ce que repairWaitList a remis en place. */
export type WaitRepair =
  /** Un fichier rangé dans une partie qui n'est pas la sienne est passé dans la sienne. */
  | { repair: 'moved'; file: string; from: WaitItem; to: WaitItem; created: boolean }
  /** Le fichier vient de la page d'un autre élément de la même partie : il lui revient (deux versions d'une table). */
  | { repair: 'swapped'; file: string; from: WaitItem; to: WaitItem }
  /** Un fichier gardé de côté, d'un jeu connu, a trouvé sa partie ; installed : déjà installée dans la table. */
  | { repair: 'claimed'; file: string; to: WaitItem; created: boolean; installed: boolean };

export interface RepairContext {
  /** Le fichier existe-t-il encore ? */
  exists?: (file: string) => boolean;
  /**
   * Table installée de ce jeu, et si elle a déjà cette partie (un PuP-Pack dans pupvideos…) :
   * une partie déjà installée n'est plus à installer.
   */
  tableOf?: (gameId: string) => { file: string; has: (kind: NeedKind) => boolean } | undefined;
  /** Base VPS : le fichier VPS de la partie, d'après la page. */
  vps?: VpsDb;
}

/**
 * Remet chaque fichier de la liste d'attente dans la partie qui lui revient, sans rien
 * demander quand le jeu est sûr : un fichier rangé dans une partie qui n'est pas la sienne
 * (un PuP-Pack dans « Table ») passe dans la sienne, et l'élément redevient attendu ; un
 * fichier venu de la page d'un autre élément de la même partie lui revient ; un fichier
 * gardé de côté dont le jeu est sûr (il vient de la page d'un de ses éléments) devient une
 * partie de ce jeu, installée si la table l'a déjà. Ce qui a été choisi à la
 * main (rattaché quand même, gardé de côté exprès) n'est pas touché. Renvoie ce qui a changé.
 */
export function repairWaitList(list: WaitList, ctx: RepairContext = {}, now = new Date()): WaitRepair[] {
  const exists = ctx.exists ?? fs.existsSync;
  const repairs: WaitRepair[] = [];
  // 1. Fichier dans une partie qui n'est pas la sienne.
  for (const item of [...list.items]) {
    const r = item.received;
    if (item.state !== 'received' || !r || r.forced || !r.content || r.content === 'unknown' || !exists(r.file)) continue;
    if (partFits(item.kind, r) !== 'no') continue;
    const kind = r.content as NeedKind;
    const keys = keysOf([r.url]);
    const count = list.items.length;
    const to = waitingPart(list, item.gameId, kind, keys) ?? addPart(list, newPart(list, item.gameId, kind, r.file, [r.url], ctx.vps, item), now);
    clearItem(list, item, false);
    attachFile(list, to, r, now);
    repairs.push({ repair: 'moved', file: r.file, from: item, to, created: list.items.length > count });
  }
  // 2. Fichier venu de la page d'un autre élément de la même partie, qui l'attend encore.
  for (const item of list.items) {
    const r = item.received;
    const key = r?.url ? pageKey(r.url) : undefined;
    if (!r || r.forced || !key || key === item.pageKey || (item.state !== 'received' && item.state !== 'installed')) continue;
    const owner = list.items.find((o) => o !== item && o.gameId === item.gameId && o.kind === item.kind && o.state === 'waiting' && o.pageKey === key);
    if (!owner) continue;
    owner.state = item.state;
    owner.received = r;
    if (item.table) owner.table = item.table;
    item.state = 'waiting';
    delete item.received;
    repairs.push({ repair: 'swapped', file: r.file, from: item, to: owner });
  }
  // 3. Fichier gardé de côté dont le jeu est connu.
  for (const stray of [...(list.strays ?? [])]) {
    if (stray.kept || !stray.content || stray.content === 'unknown' || !exists(stray.file)) continue;
    // Le jeu d'après la page d'où vient le fichier, seulement : un jeu deviné reste une question (expected, suggested).
    const keys = keysOf([stray.url]);
    const gameId = gameOfPages(list, keys);
    if (!gameId) continue;
    const kind = stray.content as NeedKind;
    const table = ctx.tableOf?.(gameId);
    const count = list.items.length;
    const waiting = waitingPart(list, gameId, kind, keys);
    const part = waiting ? undefined : newPart(list, gameId, kind, stray.file, [stray.url], ctx.vps);
    if (part && table) part.table = table.file;
    const to = waiting ?? addPart(list, part!, now);
    const received = { file: stray.file, via: stray.via, url: stray.url, content: stray.content, summary: stray.summary, parts: stray.parts, at: stray.at };
    attachFile(list, to, received, now);
    // La table de ce jeu a déjà cette partie (installée à la main) : il n'y a plus rien à installer.
    const installed = Boolean(!waiting && table?.has(kind));
    if (installed) to.state = 'installed';
    repairs.push({ repair: 'claimed', file: stray.file, to, created: list.items.length > count, installed });
  }
  return repairs;
}

// ---------------------------------------------------------------------------
// Provenance dans le .info, mises à jour

/** CyberPinball.source du .info : d'où vient la table installée. */
export interface TableSource {
  origin: 'VPS';
  vpsGameId: string;
  vpsFileId: string;
  version?: string;
  authors?: string[];
  /** Mise à jour du fichier chez VPS quand il a été récupéré. */
  updatedAt?: number;
  page?: string;
  installedAt: string;
}

export function tableSourceOf(info: TableInfoFile): TableSource | undefined {
  const own = info.CyberPinball as { source?: TableSource } | undefined;
  const s = own?.source;
  return s && typeof s === 'object' && typeof s.vpsGameId === 'string' && typeof s.vpsFileId === 'string' ? s : undefined;
}

export function setTableSource(info: TableInfoFile, source: TableSource): TableInfoFile {
  const own = (info.CyberPinball && typeof info.CyberPinball === 'object' ? info.CyberPinball : {}) as Record<string, unknown>;
  return { ...info, Info: { ...info.Info, VPSId: source.vpsGameId }, CyberPinball: { ...own, source } };
}

/** Compare deux numéros de version (« 1.2.10 » après « 1.2.9 ») ; NaN s'ils ne sont pas comparables. */
export function compareVersions(a: string, b: string): number {
  const parts = (v: string) => v.toLowerCase().replace(/^v/, '').split(/[._-]/).map((p) => /^\d+/.exec(p)?.[0]);
  const pa = parts(a);
  const pb = parts(b);
  if (pa.some((p) => p === undefined) || pb.some((p) => p === undefined)) return Number.NaN;
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = Number(pa[i] ?? 0);
    const y = Number(pb[i] ?? 0);
    if (Number.isNaN(x) || Number.isNaN(y)) return Number.NaN;
    if (x !== y) return x - y;
  }
  return 0;
}

export interface TableUpdate {
  game: VpsGame;
  /** Version installée, et celle que VPS donne aujourd'hui pour le même fichier. */
  installed: { version?: string; updatedAt?: number };
  latest: VpsTableFile;
  /** Pourquoi : « version 1.25 → 1.3 », « mise à jour le … ». */
  reason: string;
}

/**
 * Mise à jour disponible pour une table : le fichier VPS dont elle vient (provenance
 * notée à l'installation, ou recréation reconnue d'après l'auteur et la version écrits
 * dans la table) a une version plus récente, ou a été mis à jour depuis.
 */
export function tableUpdate(vps: VpsDb, from: { source?: TableSource; vpsGameId?: string; tableFileId?: string; version?: string; declared?: { version?: string; updatedAt?: number } }): TableUpdate | undefined {
  const gameId = from.source?.vpsGameId ?? from.vpsGameId;
  const fileId = from.source?.vpsFileId ?? from.tableFileId;
  const game = gameId ? vps.games.find((g) => g.id === gameId) : undefined;
  const latest = game && fileId ? (game.tableFiles ?? []).find((f) => f.id === fileId) : undefined;
  if (!game || !latest) return undefined;
  // Ce que le joueur ou son menu déclare (table-declared.ts) passe avant la provenance et avant la version du .vpx.
  const version = from.declared?.version ?? from.source?.version ?? from.version;
  const installedAt = from.declared ? from.declared.updatedAt : from.source?.updatedAt;
  const cmp = version && latest.version ? compareVersions(latest.version, version) : Number.NaN;
  if (cmp > 0) return { game, installed: { version, updatedAt: installedAt }, latest, reason: t('version {from} → {to}', { from: version ?? '', to: latest.version ?? '' }) };
  if (Number.isNaN(cmp) && installedAt && latest.updatedAt && latest.updatedAt > installedAt) {
    return { game, installed: { version, updatedAt: installedAt }, latest, reason: t('mise à jour chez VPS le {date}', { date: formatDay(latest.updatedAt) }) };
  }
  return undefined;
}
