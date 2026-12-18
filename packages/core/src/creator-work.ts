// Catalogue des créateurs : une création, ses parties et le contrôle de leurs fichiers. Le format commun
// à la borne du créateur (qui décrit), au service (qui garde : catalogue.mjs n'en vérifie que la forme et
// la taille), à la console de l'équipe (qui contrôle et signe) et à la borne invitée (qui installe).
//
// Le Catalogue n'héberge aucun fichier : une partie est un fichier que son créateur publie lui-même, connu
// par son adresse, sa taille et son empreinte. Ni ROM ni exécutable, jamais.

import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { isImageFile, isTableKind, readWorkKind, type WorkKind } from './creator-kinds';
import { readGallery, type WorkImage } from './creator-gallery';
import { readAnimations, readVideos, type WorkVideo } from './creator-motion';
import { readWorkProps, type WorkProps } from './creator-props';
import { isRomZip, romContent } from './romzip';
import { readVpxScript } from './vpxinfo';

// Les catégories (WORK_KINDS) sont dans creator-kinds.ts, les propriétés et filtres dans creator-props.ts.
import { PREVIEWED_KINDS } from './creator-kinds';

export const WORK_PARTS_MAX = 12;
export const WORK_PREVIEWS_MAX = 4;
export const WORK_TITLE_MAX = 120;
export const WORK_TEXT_MAX = 2000;
export const WORK_VERSION_MAX = 20;
export const WORK_URL_MAX = 500;
export const WORK_LINKS_MAX = 4;
export const WORK_TABLES_MAX = 8;
/** La fiche entière, en octets : le service n'en accepte pas de plus grosse. */
export const WORK_JSON_MAX = 16_000;
export const WORK_FILE_MAX = 20 * 1024 ** 3;

/**
 * Un pack réunit beaucoup de fichiers du même genre (300 roues, un fichier par table). Sa fiche ne garde qu'un résumé
 * (WorkPack) ; le détail, un fichier par ligne, est gardé à part par le service (creator-pack.ts) et se charge à la demande.
 * Mille fichiers au plus : au-delà, on publie plusieurs packs.
 */
export const PACK_FILES_MAX = 1000;
/** Jeux de la base VPS nommés dans le résumé d'un pack (de quoi proposer le pack sans réseau). */
export const PACK_GAMES_MAX = 1500;
/** La fiche d'un pack : plus large que WORK_JSON_MAX, à cause de la liste de ses jeux. */
export const PACK_SHEET_MAX = 26_000;
export const PACK_BASE_MAX = 300;

/** `telechargement` : le Catalogue peut le télécharger ; `reference` : le joueur passe par la page du créateur. */
export type WorkPermission = 'telechargement' | 'reference';

export interface WorkPart {
  sorte: WorkKind;
  /** Nom du fichier publié. */
  nom: string;
  taille: number;
  sha256: string;
  url: string;
  permission: WorkPermission;
  apercus: string[];
}

/** Une table compatible avec une création sans table (un fronton seul, un PuP-Pack seul…). */
export interface WorkTarget {
  titre: string;
  /** Jeu de la Virtual Pinball Spreadsheet (identifiant de la base VPS). */
  vps?: string;
  /** Version précise de la table chez VPS, quand la création ne va qu'avec elle (un PuP-Pack, un fronton, un POV). */
  vpsVersion?: string;
  /** Auteur et version de cette table, pour la nommer à qui ne l'a pas. */
  auteur?: string;
  version?: string;
}

/** Le résumé d'un pack dans la fiche : ce qu'il contient, d'où il se télécharge, et l'empreinte de son détail. */
export interface WorkPack {
  /** La catégorie de tous ses fichiers. */
  sorte: WorkKind;
  /** Nombre de fichiers, et leur taille totale en octets. */
  nombre: number;
  octets: number;
  /** Adresse du dossier en ligne (https, finit par « / ») : le lien d'un fichier est cette adresse et son nom encodé. */
  base?: string;
  /** SHA-256 du texte du détail tel que le service le garde : la borne le vérifie avant de s'en servir. */
  empreinte: string;
  /** Les jeux de la base VPS qu'un fichier du pack complète (identifiants distincts). */
  jeux: string[];
}

export interface WorkSheet {
  titre: string;
  texte: string;
  version: string;
  /** Les tables que complète une création sans table : au moins une. Une création qui apporte sa table peut nommer son jeu VPS. */
  tables?: WorkTarget[];
  /** Ce que le créateur a coché (simulateur, usage, écrans, format, nature) : les filtres de l'avant-première. */
  proprietes?: WorkProps;
  /** Pages publiques à propos de la création : vidéo, sujet de forum, page du créateur. */
  liens?: string[];
  /** Les images de présentation hébergées par Cyber Pinball (la première est l'image principale). */
  galerie?: WorkImage[];
  /** Les images animées (GIF, WebP), hébergées comme celles de la galerie ; une borne qui ne les connaît pas les ignore. Exigent une image fixe dans la galerie. */
  animes?: WorkImage[];
  /** Les vidéos d'aperçu (mp4, webm), chez leur créateur : lien direct, taille et empreinte. Exigent une image fixe dans la galerie (l'affiche). */
  videos?: WorkVideo[];
  /** Un pack : beaucoup de fichiers du même genre ; `parties` peut alors être vide. */
  pack?: WorkPack;
  parties: WorkPart[];
}

export type WorkProblem = 'titre' | 'texte' | 'version' | 'table' | 'parties' | 'fichier' | 'adresse' | 'apercu' | 'lien' | 'taille' | 'galerie' | 'pack' | 'animation' | 'video';

const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/;
const HEX64 = /^[0-9a-f]{64}$/;
const VPS_ID = /^[A-Za-z0-9_-]{1,40}$/;
export const WORK_TARGET_AUTHOR_MAX = 80;
export const WORK_TARGET_VERSION_MAX = 40;

const line = (value: unknown, max: number): string | undefined => {
  if (typeof value !== 'string') return undefined;
  const s = value.normalize('NFC').replace(/\s+/g, ' ').trim();
  return s && s.length <= max && !CONTROL.test(s) ? s : undefined;
};

const text = (value: unknown, max: number): string | undefined => {
  if (typeof value !== 'string') return undefined;
  const s = value.normalize('NFC').replace(/\r\n?/g, '\n').trim();
  return s.length <= max && !CONTROL.test(s) ? s : undefined;
};

/** Une adresse https, sans identifiant de connexion ; rendue telle qu'elle sera ouverte. */
export function catalogUrl(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length > WORK_URL_MAX) return undefined;
  try {
    const u = new URL(value.trim());
    return u.protocol === 'https:' && !u.username && !u.password && u.hostname.includes('.') ? u.href : undefined;
  } catch {
    return undefined;
  }
}

/** Sites dont le téléchargement ne s'automatise pas : leur page s'ouvre dans le navigateur. */
const PAGE_HOSTS = ['vpuniverse.com', 'vpforums.org', 'mega.nz', 'mega.io', 'drive.google.com', 'docs.google.com', 'dropbox.com', 'patreon.com'];

/**
 * Un fichier « par la page » : son créateur veut que le joueur passe par sa page (visites, dons, compte chez lui).
 * Son `url` est alors l'adresse de cette page, pas du fichier ; taille et empreinte restent celles du fichier, relevées
 * sur le PC du créateur, et la borne du joueur vérifie ce qui arrive dans Téléchargements. Une borne d'avant ce mode le
 * lisait déjà (permission « reference ») : elle ouvre la page, sans rien télécharger.
 */
export const isPagePart = (part: Pick<WorkPart, 'permission'>): boolean => part.permission === 'reference';

/** Les fichiers d'une création qui ne s'installent pas en un geste : ceux qui passent par la page de leur créateur. */
export const pagePartsOf = <T extends Pick<WorkPart, 'permission'>>(parts: readonly T[]): T[] => parts.filter(isPagePart);

export function needsBrowser(part: Pick<WorkPart, 'url' | 'permission'>): boolean {
  if (isPagePart(part)) return true;
  let host: string;
  try {
    host = new URL(part.url).hostname.toLowerCase();
  } catch {
    return true;
  }
  return PAGE_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
}

/** `gallery` : la création a au moins une image de galerie ; elle montre alors ses fichiers, aucun n'a besoin de son propre aperçu. */
function partOf(raw: unknown, lenient: boolean, gallery: boolean): { part: WorkPart } | { problem: WorkProblem } {
  const p = raw as Partial<WorkPart> | null;
  const sorte = readWorkKind(p?.sorte, lenient);
  if (!p || !sorte) return { problem: 'parties' };
  const nom = line(p.nom, 180);
  if (!nom || /^\.|[\\/:*?"<>|]/.test(nom) || forbiddenName(nom) || typeof p.sha256 !== 'string' || !HEX64.test(p.sha256)) return { problem: 'fichier' };
  if (!Number.isSafeInteger(p.taille) || p.taille! < 1 || p.taille! > WORK_FILE_MAX) return { problem: 'fichier' };
  const url = catalogUrl(p.url);
  if (!url || (p.permission !== 'telechargement' && p.permission !== 'reference')) return { problem: 'adresse' };
  if (!Array.isArray(p.apercus) || p.apercus.length > WORK_PREVIEWS_MAX) return { problem: 'apercu' };
  const apercus = p.apercus.map(catalogUrl);
  if (apercus.some((a) => !a) || (!apercus.length && PREVIEWED_KINDS.has(sorte) && !gallery)) return { problem: 'apercu' };
  return { part: { sorte, nom, taille: p.taille!, sha256: p.sha256, url, permission: p.permission, apercus: apercus as string[] } };
}

/** Les catégories d'une création, celle de son pack comprise. */
export function workKinds(sheet: { parties: readonly { sorte: WorkKind }[]; pack?: { sorte: WorkKind } }): WorkKind[] {
  return [...new Set([...sheet.parties.map((p) => p.sorte), ...(sheet.pack ? [sheet.pack.sorte] : [])])];
}

/** Le nombre de fichiers d'une création : ses parties, et ceux de son pack. */
export const workFileCount = (sheet: { parties: readonly unknown[]; pack?: { nombre: number } }): number => sheet.parties.length + (sheet.pack?.nombre ?? 0);

/** Le résumé d'un pack, chaque champ vérifié ; undefined s'il ne convient pas. */
export function readWorkPack(raw: unknown, lenient = false): WorkPack | undefined {
  const p = raw as Partial<WorkPack> | null;
  if (!p || typeof p !== 'object') return undefined;
  const sorte = readWorkKind(p.sorte, lenient);
  // Un pack de tables ne s'installe pas comme des compléments : une table se publie avec sa fiche.
  if (!sorte || isTableKind(sorte)) return undefined;
  if (!Number.isSafeInteger(p.nombre) || p.nombre! < 1 || p.nombre! > PACK_FILES_MAX) return undefined;
  if (!Number.isSafeInteger(p.octets) || p.octets! < p.nombre! || p.octets! > p.nombre! * WORK_FILE_MAX) return undefined;
  if (typeof p.empreinte !== 'string' || !HEX64.test(p.empreinte)) return undefined;
  if (!Array.isArray(p.jeux) || p.jeux.length > PACK_GAMES_MAX || p.jeux.some((id) => typeof id !== 'string' || !VPS_ID.test(id))) return undefined;
  let base: string | undefined;
  if (p.base !== undefined) {
    base = packBase(p.base);
    if (!base) return undefined;
  }
  return { sorte, nombre: p.nombre!, octets: p.octets!, ...(base ? { base } : {}), empreinte: p.empreinte, jeux: [...new Set(p.jeux as string[])] };
}

/** L'adresse du dossier d'un pack : https, sans identifiant, sans requête ni ancre, rendue avec un « / » final ; undefined sinon. */
export function packBase(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length > PACK_BASE_MAX) return undefined;
  const url = catalogUrl(value);
  if (!url) return undefined;
  const u = new URL(url);
  if (u.search || u.hash) return undefined;
  return `${u.origin}${u.pathname.endsWith('/') ? u.pathname : `${u.pathname}/`}`;
}

/**
 * La fiche d'une création, chaque champ vérifié et remis au net, ou le premier champ qui ne convient pas.
 * `lenient` (l'index reçu par une borne) : une catégorie qu'elle ne connaît pas est lue comme « Autre » au lieu
 * de faire perdre la fiche, pour qu'une catégorie ajoutée plus tard ne casse pas les bornes déjà installées.
 */
export function readWorkSheet(raw: unknown, lenient = false): { sheet: WorkSheet } | { problem: WorkProblem } {
  const d = raw as Partial<WorkSheet> | null;
  const titre = line(d?.titre, WORK_TITLE_MAX);
  if (!d || !titre) return { problem: 'titre' };
  const texte = text(d.texte, WORK_TEXT_MAX);
  if (texte === undefined) return { problem: 'texte' };
  const version = line(d.version, WORK_VERSION_MAX);
  if (!version) return { problem: 'version' };
  const pack = d.pack === undefined ? undefined : readWorkPack(d.pack, lenient);
  if (d.pack !== undefined && !pack) return { problem: 'pack' };
  if (!Array.isArray(d.parties) || (!d.parties.length && !pack) || d.parties.length > WORK_PARTS_MAX) return { problem: 'parties' };
  const parties: WorkPart[] = [];
  // La galerie se lit d'abord : une création qui en a une n'exige pas d'aperçu à chaque fichier (son refus ne passe qu'après les fichiers).
  const galerie = readGallery(d.galerie, lenient);
  for (const raw of d.parties) {
    const read = partOf(raw, lenient, Boolean(galerie?.length));
    if ('problem' in read) return read;
    // Deux parties du même nom s'écraseraient à l'arrivée.
    if (parties.some((p) => p.nom.toLowerCase() === read.part.nom.toLowerCase())) return { problem: 'fichier' };
    parties.push(read.part);
  }
  const sheet: WorkSheet = { titre, texte, version, parties };
  const hasTable = parties.some((p) => p.sorte === 'table-vpx' || p.sorte === 'table-fpt');
  const targets = Array.isArray(d.tables) ? d.tables : [];
  // Un pack nomme ses jeux (WorkPack.jeux) : il n'a pas besoin de tables compatibles.
  if ((!hasTable && !targets.length && !pack) || targets.length > WORK_TABLES_MAX) return { problem: 'table' };
  if (targets.length) {
    sheet.tables = [];
    for (const target of targets) {
      const name = line(target?.titre, WORK_TITLE_MAX);
      if (!name) return { problem: 'table' };
      const vps = typeof target.vps === 'string' && VPS_ID.test(target.vps) ? target.vps : undefined;
      const vpsVersion = vps && typeof target.vpsVersion === 'string' && VPS_ID.test(target.vpsVersion) ? target.vpsVersion : undefined;
      const auteur = line(target.auteur, WORK_TARGET_AUTHOR_MAX);
      const version = line(target.version, WORK_TARGET_VERSION_MAX);
      sheet.tables.push({ titre: name, ...(vps ? { vps } : {}), ...(vpsVersion ? { vpsVersion } : {}), ...(vpsVersion && auteur ? { auteur } : {}), ...(vpsVersion && version ? { version } : {}) });
    }
  }
  const proprietes = readWorkProps(d.proprietes);
  if (proprietes) sheet.proprietes = proprietes;
  if (d.liens !== undefined) {
    if (!Array.isArray(d.liens) || d.liens.length > WORK_LINKS_MAX) return { problem: 'lien' };
    const liens = d.liens.map(catalogUrl);
    if (liens.some((l) => !l)) return { problem: 'lien' };
    if (liens.length) sheet.liens = [...new Set(liens as string[])];
  }
  if (galerie === null) return { problem: 'galerie' };
  if (galerie) sheet.galerie = galerie;
  // Images animées et vidéos : un complément de la galerie, qui garde une image fixe (l'affiche, et ce que voient les bornes qui les ignorent).
  const hasStill = Boolean(galerie?.length);
  if (!hasStill && !lenient && (d.animes !== undefined || d.videos !== undefined)) return { problem: 'galerie' };
  const animes = readAnimations(d.animes, lenient);
  if (animes === null) return { problem: 'animation' };
  const videos = readVideos(d.videos, (galerie ?? []).map((i) => i.id), catalogUrl, lenient);
  if (videos === null) return { problem: 'video' };
  if (animes && hasStill) sheet.animes = animes;
  if (videos && hasStill) sheet.videos = videos;
  if (pack) sheet.pack = pack;
  return Buffer.byteLength(JSON.stringify(sheet), 'utf8') > (pack ? PACK_SHEET_MAX : WORK_JSON_MAX) ? { problem: 'taille' } : { sheet };
}

// ---------- Les fichiers ----------

// ---------- Les adresses des fichiers ----------

/** Les fichiers de la liste qui n'ont pas encore d'adresse de téléchargement valide. */
export function partsWithoutAddress<T extends { nom: string; url: string }>(parts: readonly T[]): T[] {
  return parts.filter((p) => !catalogUrl(p.url));
}

/** Les aperçus d'une partie : un fichier image est son propre aperçu (son lien de téléchargement direct), les autres montrent les images que le créateur a données. */
export function partPreviews(part: { nom: string; url: string; apercus: readonly string[] }): string[] {
  if (!isImageFile(part.nom)) return [...part.apercus];
  const own = catalogUrl(part.url);
  return own ? [own] : [];
}

/** Les fichiers qui se voient mais n'ont pas d'aperçu : un fichier image n'en manque jamais (son lien suffit), et une création qui a une image de galerie (`gallery`) n'en demande à aucun. */
export function partsWithoutPreview<T extends { sorte: WorkKind; nom: string; apercus: readonly string[] }>(parts: readonly T[], gallery = false): T[] {
  if (gallery) return [];
  return parts.filter((p) => PREVIEWED_KINDS.has(p.sorte) && !isImageFile(p.nom) && !p.apercus.length);
}

/** Extensions de pages : un lien qui s'y termine est une page, jamais un fichier de la création. */
const PAGE_EXT = new Set(['.html', '.htm', '.php', '.asp', '.aspx', '.jsp', '.shtml']);

/**
 * La partie dont un lien est sans doute l'adresse : le lien finit par son nom de fichier, ou par son extension quand
 * aucune autre partie ne la porte. Les parties encore sans adresse passent avant les autres. undefined : c'est une page.
 */
export function partOfFileLink(link: string, parts: readonly { nom: string; url: string }[]): number | undefined {
  let last: string;
  try {
    last = decodeURIComponent(new URL(link).pathname.split('/').filter(Boolean).at(-1) ?? '');
  } catch {
    return undefined;
  }
  const ext = path.extname(last).toLowerCase();
  if (!ext || PAGE_EXT.has(ext)) return undefined;
  const order = [...parts.keys()].sort((a, b) => Number(Boolean(catalogUrl(parts[a]!.url))) - Number(Boolean(catalogUrl(parts[b]!.url))));
  const byName = order.find((i) => parts[i]!.nom.toLowerCase() === last.toLowerCase());
  if (byName !== undefined) return byName;
  const sameExt = order.filter((i) => path.extname(parts[i]!.nom).toLowerCase() === ext);
  return sameExt.length === 1 ? sameExt[0] : undefined;
}

/** Sites de vidéos et de réseaux : leur lien est toujours une page. */
const PAGE_SITES = ['youtube.com', 'youtu.be', 'facebook.com', 'fb.watch', 'tiktok.com', 'instagram.com', 'x.com', 'twitter.com'];

/**
 * Le lien collé mène-t-il à une page plutôt qu'au fichier ? Détectable quand il finit par une extension de page, vient d'un
 * site de vidéos, ou est la page d'un dépôt GitHub, d'une release (sans /download/), d'une fiche VPUniverse ou d'un partage
 * Google Drive en aperçu. En cas de doute : false (le lien est gardé).
 */
export function linkIsPage(link: string): boolean {
  let u: URL;
  try {
    u = new URL(link);
  } catch {
    return false;
  }
  const host = u.hostname.toLowerCase().replace(/^(www|m)\./, '');
  const segs = u.pathname.split('/').filter(Boolean);
  if (PAGE_EXT.has(path.extname(segs.at(-1) ?? '').toLowerCase())) return true;
  if (PAGE_SITES.some((s) => host === s || host.endsWith('.' + s))) return true;
  if (host === 'github.com') return segs.length <= 2 || ['blob', 'tree', 'releases', 'issues', 'pull', 'wiki'].includes(segs[2] ?? '') && !(segs[2] === 'releases' && segs[3] === 'download');
  if (host === 'vpuniverse.com' || host === 'vpforums.org') return /\/(files\/file|topic|forums?)\//.test(u.pathname) && u.searchParams.get('do') !== 'download';
  if (host === 'drive.google.com') return u.pathname.startsWith('/file/') || u.pathname.startsWith('/drive/');
  if (host === 'dropbox.com') return u.searchParams.get('dl') !== '1' && u.searchParams.get('raw') !== '1';
  return false;
}

/** Programmes et scripts Windows : refusés seuls comme au fond d'une archive (le .vbs d'une table est dans son .vpx). */
export const FORBIDDEN_EXT: ReadonlySet<string> = new Set(['.exe', '.dll', '.bat', '.cmd', '.ps1', '.vbs', '.vbe', '.js', '.jse', '.wsf', '.hta', '.msi', '.msp', '.scr', '.com', '.pif', '.cpl', '.jar', '.reg', '.lnk', '.sys', '.ocx']);

export function forbiddenName(name: string): boolean {
  return FORBIDDEN_EXT.has(path.extname(name).toLowerCase());
}

export type WorkFileRefusal = 'executable' | 'rom' | 'illisible';

export interface ScriptFlag {
  what: 'commande' | 'fichiers' | 'internet' | 'objet' | 'execute';
  /** La ligne du script, pour la montrer à qui contrôle. */
  line: number;
  text: string;
}

/** Objets que les tables créent d'ordinaire ; tout autre CreateObject est signalé. */
const USUAL_OBJECTS = /^(vpinmame\.controller|b2s\.server|pinupplayer\.pindisplay|flexdmd\.flexdmd|ultradmd\.dmdobject|scripting\.dictionary|wmplayer\.ocx(\.\d)?|vpmss\.\w+|vp(rock|uss)?\.?\w*controller|sapi\.spvoice|puppet\w*\.\w+|dof\.\w+|puplauncher\.\w+)$/i;

const SCRIPT_RULES: [ScriptFlag['what'], RegExp][] = [
  ['commande', /WScript\.Shell|Shell\.Application/i],
  ['internet', /MSXML2\.(Server)?XMLHTTP|Microsoft\.XMLHTTP|WinHttp/i],
  ['fichiers', /\.(DeleteFile|DeleteFolder|MoveFile|MoveFolder|CreateTextFile|CopyFile)\b|ADODB\.Stream/i],
  ['execute', /\bExecute(Global)?\b.*(&|Chr\s*\()/i],
];

/** Les lignes d'un script de table à regarder avant de publier. Aucune n'est une preuve : l'équipe décide. */
export function scriptFlags(script: string): ScriptFlag[] {
  const flags: ScriptFlag[] = [];
  script.split(/\r\n?|\n/).forEach((source, i) => {
    // Le commentaire s'arrête au premier apostrophe hors d'une chaîne.
    const code = source.replace(/("[^"]*")|'.*$/g, (_m, str: string | undefined) => str ?? '');
    const add = (what: ScriptFlag['what']) => flags.length < 40 && flags.push({ what, line: i + 1, text: source.trim().slice(0, 200) });
    for (const [what, rule] of SCRIPT_RULES) if (rule.test(code)) add(what);
    for (const m of code.matchAll(/CreateObject\s*\(\s*"([^"]+)"/gi)) if (!USUAL_OBJECTS.test(m[1]!) && !SCRIPT_RULES.some(([, r]) => r.test(m[1]!)) && !/^scripting\.filesystemobject$/i.test(m[1]!)) add('objet');
  });
  return flags;
}

export interface FileInspection {
  sha256: string;
  taille: number;
  refus?: { why: WorkFileRefusal; file: string };
  script: ScriptFlag[];
}

/** Déballe une archive (zip, 7z, rar) avec les archives qu'elle contient ; false si ce n'en est pas une. */
export type Unpack = (file: string, dest: string) => Promise<boolean>;

/** Le début « MZ » d'un programme Windows, quel que soit son nom. */
const isProgram = (head: Buffer): boolean => head.length > 1 && head[0] === 0x4d && head[1] === 0x5a;

function filesUnder(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true, recursive: true }).flatMap((e) => (e.isFile() ? [path.join(e.parentPath, e.name)] : []));
}

/** Empreinte, taille et début d'un fichier, lus par morceaux sans figer l'écran (une table pèse des Go). */
async function digestOf(file: string): Promise<{ sha256: string; bytes: number; head: Buffer }> {
  const hash = createHash('sha256');
  let bytes = 0;
  for await (const chunk of fs.createReadStream(file, { highWaterMark: 1 << 20 })) {
    hash.update(chunk as Buffer);
    bytes += (chunk as Buffer).length;
  }
  return { sha256: hash.digest('hex'), bytes, head: headOf(file) };
}

function headOf(file: string): Buffer {
  const fd = fs.openSync(file, 'r');
  try {
    const head = Buffer.alloc(2);
    return head.subarray(0, fs.readSync(fd, head, 0, 2, 0));
  } finally {
    fs.closeSync(fd);
  }
}

/**
 * Lit un fichier publié : empreinte, taille, ce qui l'interdit (programme, ROM), et les lignes à regarder
 * dans le script de ses tables. Une archive est déballée dans `tmp`, retiré ensuite.
 */
export async function inspectWorkFile(file: string, unpack: Unpack, tmp: string): Promise<FileInspection> {
  const { sha256, bytes, head } = await digestOf(file);
  const result: FileInspection = { sha256, taille: bytes, script: [] };
  const name = path.basename(file);
  const refuse = (why: WorkFileRefusal, of: string) => ({ ...result, refus: { why, file: of } });
  if (forbiddenName(name) || isProgram(head)) return refuse('executable', name);
  const zip = /\.zip$/i.test(name);
  if (zip && isRomZip(file)) return refuse('rom', name);
  const check = (files: [string, string][]): FileInspection => {
    for (const [full, shown] of files) {
      if (forbiddenName(full) || isProgram(headOf(full))) return refuse('executable', shown);
      if (/\.zip$/i.test(full) && isRomZip(full)) return refuse('rom', shown);
      if (/\.vpx$/i.test(full)) result.script.push(...scriptFlags(readVpxScript(full) ?? ''));
    }
    return result;
  };
  if (!/\.(zip|7z|rar)$/i.test(name)) return check([[file, name]]);
  fs.mkdirSync(tmp, { recursive: true });
  const dir = fs.mkdtempSync(path.join(tmp, 'controle-'));
  try {
    if (!(await unpack(file, dir))) return refuse('illisible', name);
    const files = filesUnder(dir);
    if (!files.length) return refuse('illisible', name);
    const relative = files.map((f) => path.relative(dir, f).replace(/\\/g, '/'));
    if (romContent(relative)) return refuse('rom', name);
    return check(files.map((f, i) => [f, `${name} › ${relative[i]}`]));
  } catch {
    return refuse('illisible', name);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
