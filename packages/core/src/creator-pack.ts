// Catalogue des créateurs : le pack. Une création qui réunit beaucoup de fichiers du même genre, un par table
// (300 roues, 300 frontons…). La fiche signée n'en garde qu'un résumé (WorkPack : combien, d'où, quels jeux, et
// l'empreinte du détail) ; le détail, un fichier par ligne, est gardé à part par le service et se charge à la demande.
//
// Ici : lire un dossier ou une archive sur le PC du créateur (nom, taille, empreinte ; rien ne part), trouver
// pour chaque fichier les tables de la base VPS qui lui correspondent d'après son nom, déduire le lien de chaque
// fichier de l'adresse du dossier (ou le lire dans une liste « nom ; lien »), contrôler quelques liens, puis, côté
// joueur, ne retenir que les fichiers des tables installées.

import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { readZipEntryData } from './pinballfx-media-pack';
import { isRomZip, readZipEntries, type ZipEntry } from './romzip';
import { mediaGameNames } from './mediaimport';
import type { WorkKind } from './creator-kinds';
import { matchVps, vpsLabel, vpsSiblings, type VpsDb } from './vps';
import {
  catalogUrl,
  forbiddenName,
  needsBrowser,
  PACK_FILES_MAX,
  PACK_GAMES_MAX,
  WORK_FILE_MAX,
  WORK_URL_MAX,
  type Unpack,
  type WorkPack,
  type WorkPart,
} from './creator-work';

/** Le détail d'un pack, en octets, tel que le service le garde. Mille fichiers avec leur lien en tiennent environ 300 000. */
export const PACK_DETAIL_MAX = 500_000;
export const PACK_NAME_MAX = 200;
/** Jeux d'un seul fichier : une roue sert toutes les éditions d'un même jeu, pas davantage. */
export const PACK_FILE_GAMES_MAX = 12;
/** Liens contrôlés avant l'envoi. */
export const PACK_SAMPLE = 5;
/** Plus gros fichier lu dans une archive zip d'un pack (un média, pas une table). */
const ENTRY_MAX = 512 * 1024 * 1024;

const HEX64 = /^[0-9a-f]{64}$/;
const VPS_ID = /^[A-Za-z0-9_-]{1,40}$/;
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/;
const BAD_NAME = /[\\/:*?"<>|]/;
const JUNK = /^(thumbs\.db|desktop\.ini|\.ds_store)$/i;

/** Un fichier du pack : ce qu'il est, d'où il vient, et les jeux de la base VPS qu'il complète. */
export interface PackFile {
  nom: string;
  taille: number;
  sha256: string;
  /** Absent : le lien se déduit de l'adresse du dossier du pack (packLink). */
  url?: string;
  /** Identifiants VPS ; vide : le fichier se trouve dans la recherche mais n'est proposé avec aucune table. */
  jeux: string[];
}

export interface PackDetail {
  v: 1;
  fichiers: PackFile[];
}

// ---------- Les liens ----------

const enc = (s: string): string => encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

/** Le lien d'un fichier : l'adresse du dossier et son nom encodé (espaces, accents, parenthèses, apostrophes) ; undefined s'il ne convient pas. */
export function packLink(base: string, nom: string): string | undefined {
  if (!nom || nom.length > PACK_NAME_MAX) return undefined;
  const link = `${base.endsWith('/') ? base : `${base}/`}${enc(nom)}`;
  return link.length <= WORK_URL_MAX ? catalogUrl(link) : undefined;
}

/** Le lien d'un fichier du pack : le sien, ou celui qu'on déduit de l'adresse du dossier. */
export const linkOfPackFile = (file: PackFile, base?: string): string | undefined => file.url ?? (base ? packLink(base, file.nom) : undefined);

/** Une partie installable pour un fichier du pack, afin de se servir du téléchargement des créations simples. */
export function partOfPackFile(file: PackFile, pack: Pick<WorkPack, 'sorte' | 'base'>): WorkPart | undefined {
  const url = linkOfPackFile(file, pack.base);
  if (!url) return undefined;
  const part: WorkPart = { sorte: pack.sorte, nom: file.nom, taille: file.taille, sha256: file.sha256, url, permission: 'telechargement', apercus: [] };
  if (needsBrowser(part)) part.permission = 'reference';
  return part;
}

export interface PackList {
  /** Nom du fichier → lien (https). */
  liens: Map<string, string>;
  /** Lignes que la borne n'a pas pu lire. */
  refusees: { ligne: number; texte: string }[];
}

/**
 * Une liste « nom ; lien » (CSV ou texte : `;`, virgule ou tabulation, guillemets facultatifs, première ligne d'en-tête
 * facultative). Le lien est ce qui finit la ligne : un nom qui contient une virgule ou un point-virgule ne gêne pas.
 */
export function parsePackList(text: string): PackList {
  const liens = new Map<string, string>();
  const refusees: PackList['refusees'] = [];
  const lines = (text.charCodeAt(0) === 0xfeff ? text.slice(1) : text).split(/\r\n?|\n/);
  for (const [i, raw] of lines.entries()) {
    const source = raw.trim();
    if (!source || source.startsWith('#')) continue;
    const m = /^(.*)[\t;,]\s*"?(https?:\/\/[^\s"]+)"?\s*$/.exec(source);
    if (!m) {
      // La ligne d'en-tête (« nom ; lien ») n'est pas une erreur.
      if (i === 0 && !/https?:\/\//i.test(source)) continue;
      refusees.push({ ligne: i + 1, texte: source.slice(0, 120) });
      continue;
    }
    let nom = m[1]!.trim();
    if (nom.startsWith('"') && nom.endsWith('"') && nom.length > 1) nom = nom.slice(1, -1).replace(/""/g, '"');
    nom = (nom.split(/[\\/]/).pop() ?? '').trim();
    const url = catalogUrl(m[2]);
    if (!nom || nom.length > PACK_NAME_MAX || BAD_NAME.test(nom) || CONTROL.test(nom) || !url) refusees.push({ ligne: i + 1, texte: source.slice(0, 120) });
    else liens.set(nom, url);
  }
  return { liens, refusees };
}

/** Le lien d'un fichier dans une liste : le même nom, sinon sans tenir compte de la casse ni de la forme des accents. */
export function listedLink(liens: ReadonlyMap<string, string>, nom: string): string | undefined {
  const exact = liens.get(nom);
  if (exact) return exact;
  const key = nameKey(nom);
  for (const [name, url] of liens) if (nameKey(name) === key) return url;
  return undefined;
}

const nameKey = (nom: string): string => nom.normalize('NFC').toLowerCase();

// ---------- Le détail ----------

/** Le texte du détail, tel qu'il est gardé et signé : trié par nom, clés dans un ordre fixe. */
export function packDetailText(fichiers: readonly PackFile[]): string {
  const sorted = [...fichiers].sort((a, b) => (a.nom < b.nom ? -1 : a.nom > b.nom ? 1 : 0));
  return JSON.stringify({ v: 1, fichiers: sorted.map((f) => ({ nom: f.nom, taille: f.taille, sha256: f.sha256, ...(f.url ? { url: f.url } : {}), jeux: f.jeux })) });
}

export const packDigest = (text: string): string => createHash('sha256').update(text, 'utf8').digest('hex');

/** Le résumé que porte la fiche pour ces fichiers. */
export function packSummary(fichiers: readonly PackFile[], sorte: WorkKind, base?: string): { pack: WorkPack; texte: string } {
  const texte = packDetailText(fichiers);
  const jeux = [...new Set(fichiers.flatMap((f) => f.jeux))].sort();
  return { texte, pack: { sorte, nombre: fichiers.length, octets: fichiers.reduce((s, f) => s + f.taille, 0), ...(base ? { base } : {}), empreinte: packDigest(texte), jeux } };
}

/** Pourquoi un détail est refusé ; undefined s'il convient. */
export type PackDetailProblem = 'empreinte' | 'forme' | 'nombre' | 'fichier' | 'lien' | 'taille';

/** Le détail reçu du service, vérifié contre la fiche signée (empreinte, nombre, taille totale), ligne par ligne. */
export function readPackDetail(text: unknown, pack: Pick<WorkPack, 'empreinte' | 'nombre' | 'octets' | 'base'>): { detail: PackDetail } | { problem: PackDetailProblem } {
  if (typeof text !== 'string' || Buffer.byteLength(text, 'utf8') > PACK_DETAIL_MAX) return { problem: 'taille' };
  if (packDigest(text) !== pack.empreinte) return { problem: 'empreinte' };
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { problem: 'forme' };
  }
  const d = raw as { v?: unknown; fichiers?: unknown };
  if (!d || d.v !== 1 || !Array.isArray(d.fichiers)) return { problem: 'forme' };
  if (d.fichiers.length !== pack.nombre || d.fichiers.length > PACK_FILES_MAX) return { problem: 'nombre' };
  const seen = new Set<string>();
  const fichiers: PackFile[] = [];
  let total = 0;
  for (const f of d.fichiers as Partial<PackFile>[]) {
    if (!f || typeof f !== 'object') return { problem: 'forme' };
    const nom = f.nom;
    if (typeof nom !== 'string' || !nom || nom.length > PACK_NAME_MAX || BAD_NAME.test(nom) || CONTROL.test(nom) || forbiddenName(nom) || JUNK.test(nom)) return { problem: 'fichier' };
    if (seen.has(nameKey(nom))) return { problem: 'fichier' };
    seen.add(nameKey(nom));
    if (!Number.isSafeInteger(f.taille) || f.taille! < 0 || f.taille! > WORK_FILE_MAX || typeof f.sha256 !== 'string' || !HEX64.test(f.sha256)) return { problem: 'fichier' };
    if (!Array.isArray(f.jeux) || f.jeux.length > PACK_FILE_GAMES_MAX || f.jeux.some((id) => typeof id !== 'string' || !VPS_ID.test(id))) return { problem: 'forme' };
    let url: string | undefined;
    if (f.url !== undefined) {
      url = catalogUrl(f.url);
      if (!url) return { problem: 'lien' };
    } else if (!pack.base || !packLink(pack.base, nom)) return { problem: 'lien' };
    total += f.taille!;
    fichiers.push({ nom, taille: f.taille!, sha256: f.sha256, ...(url ? { url } : {}), jeux: [...new Set(f.jeux)] });
  }
  if (total !== pack.octets) return { problem: 'taille' };
  return { detail: { v: 1, fichiers } };
}

/** Les fichiers du pack qui vont avec l'un de ces jeux. */
export function packFilesFor(detail: PackDetail, vps: readonly string[]): PackFile[] {
  const wanted = new Set(vps);
  return wanted.size ? detail.fichiers.filter((f) => f.jeux.some((id) => wanted.has(id))) : [];
}

// ---------- Lire un dossier ou une archive ----------

export interface PackSourceFile {
  nom: string;
  taille: number;
  sha256: string;
}

export type PackRefusal = 'executable' | 'rom' | 'nom' | 'vide' | 'illisible' | 'trop-gros';

export interface PackSourceRead {
  fichiers: PackSourceFile[];
  refuses: { nom: string; why: PackRefusal }[];
  /** Noms portés par plusieurs fichiers (dossiers différents) : seul le premier est gardé. */
  doublons: string[];
  /** Plus de PACK_FILES_MAX fichiers : les premiers sont gardés, le créateur en fait plusieurs packs. */
  trop: number;
}

export interface PackReadOptions {
  /** Pour une archive qui n'est pas un zip (7z, rar). */
  unpack?: Unpack;
  tmp?: string;
  /** Appelée après chaque fichier : `fait` sur `total`. */
  progress?: (fait: number, total: number) => void;
  cancelled?: () => boolean;
}

const sha = (data: Buffer): string => createHash('sha256').update(data).digest('hex');

async function digestFile(file: string): Promise<{ sha256: string; taille: number; head: Buffer }> {
  const hash = createHash('sha256');
  let taille = 0;
  let head = Buffer.alloc(0);
  for await (const chunk of fs.createReadStream(file, { highWaterMark: 1 << 20 })) {
    const buf = chunk as Buffer;
    if (!taille) head = Buffer.from(buf.subarray(0, 2));
    hash.update(buf);
    taille += buf.length;
  }
  return { sha256: hash.digest('hex'), taille, head };
}

const isProgram = (head: Buffer): boolean => head.length > 1 && head[0] === 0x4d && head[1] === 0x5a;

/** Un nom qui ne peut pas être celui d'un fichier de pack (publié sur un site, lien déduit). */
function nameProblem(nom: string): PackRefusal | undefined {
  if (!nom || nom.length > PACK_NAME_MAX || BAD_NAME.test(nom) || CONTROL.test(nom) || nom.startsWith('.')) return 'nom';
  if (forbiddenName(nom)) return 'executable';
  return undefined;
}

const later = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

/**
 * Lit le pack : un dossier (sous-dossiers compris), ou une archive zip (7z, rar avec `unpack`). Pour chaque fichier,
 * nom, taille et SHA-256 ; rien n'est envoyé. Un programme, une ROM ou un nom inutilisable est mis de côté.
 */
export async function readPackSource(source: string, options: PackReadOptions = {}): Promise<PackSourceRead> {
  const stat = fs.statSync(source);
  const result: PackSourceRead = { fichiers: [], refuses: [], doublons: [], trop: 0 };
  const names = new Set<string>();
  const accept = (nom: string): boolean => {
    if (JUNK.test(nom)) return false;
    const problem = nameProblem(nom);
    if (problem) {
      result.refuses.push({ nom, why: problem });
      return false;
    }
    if (names.has(nameKey(nom))) {
      result.doublons.push(nom);
      return false;
    }
    if (result.fichiers.length >= PACK_FILES_MAX) {
      result.trop++;
      return false;
    }
    names.add(nameKey(nom));
    return true;
  };

  if (stat.isDirectory()) {
    const all = fs.readdirSync(source, { withFileTypes: true, recursive: true }).filter((e) => e.isFile()).map((e) => path.join(e.parentPath, e.name)).sort();
    for (const [i, file] of all.entries()) {
      if (options.cancelled?.()) break;
      const nom = path.basename(file);
      if (accept(nom)) await readOne(file, nom, result);
      options.progress?.(i + 1, all.length);
      await later();
    }
    return result;
  }

  const entries = /\.zip$/i.test(source) ? readZipEntries(source) : undefined;
  if (entries) {
    const files = entries.filter((e) => !e.name.endsWith('/'));
    for (const [i, entry] of files.entries()) {
      if (options.cancelled?.()) break;
      const nom = path.posix.basename(entry.name);
      if (accept(nom)) readEntry(source, entry, nom, result);
      options.progress?.(i + 1, files.length);
      await later();
    }
    return result;
  }

  // 7z, rar : déballés dans un dossier de travail, lus, puis retirés.
  if (!options.unpack || !options.tmp) throw new Error('archive'); // i18n-ignore : erreur interne, l'appelant ne la montre pas
  fs.mkdirSync(options.tmp, { recursive: true });
  const dir = fs.mkdtempSync(path.join(options.tmp, 'pack-'));
  try {
    if (!(await options.unpack(source, dir))) throw new Error('archive'); // i18n-ignore : erreur interne
    return await readPackSource(dir, options);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

async function readOne(file: string, nom: string, into: PackSourceRead): Promise<void> {
  try {
    const { sha256, taille, head } = await digestFile(file);
    if (!taille) into.refuses.push({ nom, why: 'vide' });
    else if (taille > WORK_FILE_MAX) into.refuses.push({ nom, why: 'trop-gros' });
    else if (isProgram(head)) into.refuses.push({ nom, why: 'executable' });
    else if (/\.zip$/i.test(nom) && isRomZip(file)) into.refuses.push({ nom, why: 'rom' });
    else into.fichiers.push({ nom, taille, sha256 });
  } catch {
    into.refuses.push({ nom, why: 'illisible' });
  }
}

function readEntry(archive: string, entry: ZipEntry, nom: string, into: PackSourceRead): void {
  try {
    if (!entry.size) return void into.refuses.push({ nom, why: 'vide' });
    if (entry.size > ENTRY_MAX) return void into.refuses.push({ nom, why: 'trop-gros' });
    const data = readZipEntryData(archive, entry, ENTRY_MAX);
    if (isProgram(data.subarray(0, 2))) return void into.refuses.push({ nom, why: 'executable' });
    into.fichiers.push({ nom, taille: data.length, sha256: sha(data) });
  } catch {
    into.refuses.push({ nom, why: 'illisible' });
  }
}

// ---------- Les correspondances ----------

/** « sur » : un seul jeu, sans doute possible, rien à demander ; « douteux » : des jeux possibles, le créateur choisit ; « aucun » : rien d'après le nom. */
export type PackMatchState = 'sur' | 'douteux' | 'aucun';

export interface PackProposal {
  id: string;
  /** « Nom (Fabricant Année) ». */
  titre: string;
  score: number;
}

export interface PackMatch {
  nom: string;
  etat: PackMatchState;
  /** Les jeux retenus d'office (état « sur ») : le jeu reconnu et ses éditions voisines. */
  jeux: string[];
  /** Ce qui reste à choisir (états « douteux » et « aucun »), le plus probable d'abord. */
  propositions: PackProposal[];
}

const TAGS = 'wheel|wheels|roue|roues|logo|backglass|bg|playfield|plateau|full[ _-]?dmd|real[ _-]?color[ _-]?dmd|real[ _-]?dmd|dmd|topper|loading|chargement|apron|audio|launch|game[ _-]?info|game[ _-]?help|flyer|cabinet|marquee|image|img|pic|picture|cover|screenshot'; // i18n-ignore
const TAG_PAREN = new RegExp(`\\s*[(\\[]\\s*(?:${TAGS})\\s*[)\\]]`, 'gi');
const TAG_END = new RegExp(`(?:[\\s._-]+)(?:${TAGS})$`, 'i');
const TAG_START = new RegExp(`^(?:${TAGS})(?:[\\s._-]+)`, 'i');
/** Un nom de ROM (« mm_109c ») : lettres, chiffres et soulignés, sans espace. */
const ROM_LIKE = /^[a-z0-9]{2,12}(?:_[a-z0-9]{1,8})+$/i;

/** Ce qui nomme le jeu dans un nom de fichier : sans extension, sans « (Wheel) » ni « _wheel », sans numéro de page. */
export function packStem(nom: string): string {
  let stem = nom.normalize('NFC').replace(/\.[A-Za-z0-9]{2,5}$/, '');
  stem = stem.replace(TAG_PAREN, '').trim();
  for (let i = 0; i < 2; i++) stem = stem.replace(TAG_END, '').replace(TAG_START, '').trim();
  // Un numéro de page à zéro initial ("_02") n'est jamais le chiffre d'un titre.
  return stem.replace(/[\s._-]+0\d$/, '').replace(/\s+/g, ' ').trim();
}

const SIBLINGS_MAX = 6;

/** Le jeu reconnu avec ses éditions voisines (la même machine, une autre édition) : une roue va avec toutes. */
function gamesOf(db: VpsDb, first: { id: string }, game: Parameters<typeof vpsSiblings>[1]): string[] {
  return [first.id, ...vpsSiblings(db, game).map((g) => g.id)].slice(0, SIBLINGS_MAX);
}

/** Les tables de la base VPS qui peuvent correspondre à un fichier, d'après son seul nom. */
export function matchPackFile(db: VpsDb, nom: string): PackMatch {
  const stem = packStem(nom);
  if (!stem) return { nom, etat: 'aucun', jeux: [], propositions: [] };
  const names = [...new Set(mediaGameNames(stem))];
  const roms = ROM_LIKE.test(stem) ? [stem] : undefined;
  const first = matchVps(db, { names, roms });
  const top = first.candidates[0];
  if (first.confident && top) return { nom, etat: 'sur', jeux: gamesOf(db, top.game, top.game), propositions: [] };
  const candidates = first.candidates.length ? first.candidates : matchVps(db, { names, roms }, { deep: true, max: 5 }).candidates;
  const propositions = candidates.slice(0, 5).map((c): PackProposal => ({ id: c.game.id, titre: vpsLabel(c.game), score: c.score }));
  return { nom, etat: propositions.length ? 'douteux' : 'aucun', jeux: [], propositions };
}

/** Les correspondances de tous les fichiers, sans figer l'écran. */
export async function matchPackFiles(db: VpsDb, noms: readonly string[], progress?: (fait: number, total: number) => void): Promise<PackMatch[]> {
  const out: PackMatch[] = [];
  for (const [i, nom] of noms.entries()) {
    out.push(matchPackFile(db, nom));
    if ((i + 1) % 10 === 0 || i + 1 === noms.length) {
      progress?.(i + 1, noms.length);
      await later();
    }
  }
  return out;
}

/** Ce que le créateur décide d'un fichier douteux : des jeux (ceux proposés ou d'autres), ou l'écarter. */
export type PackDecision = { jeux: string[] } | 'ecarter';

export interface PackBuilt {
  fichiers: PackFile[];
  /** Fichiers laissés de côté : écartés, ou douteux sans décision. */
  ecartes: string[];
  /** Fichiers sans lien : ni adresse de dossier, ni ligne dans la liste. Le pack ne part pas tant qu'il en reste. */
  sansLien: string[];
}

/**
 * Les fichiers du pack d'après les correspondances et les décisions du créateur. Un fichier sûr est gardé tel quel ;
 * un douteux ou sans correspondance n'est gardé que si le créateur a choisi ses jeux. Le lien vient de la liste `liens`
 * quand le fichier y figure, sinon de l'adresse du dossier `base`.
 */
export function buildPackFiles(
  sources: readonly PackSourceFile[],
  matches: readonly PackMatch[],
  decisions: ReadonlyMap<string, PackDecision>,
  links: { base?: string; liens?: ReadonlyMap<string, string> },
): PackBuilt {
  const byName = new Map(matches.map((m) => [m.nom, m]));
  const built: PackBuilt = { fichiers: [], ecartes: [], sansLien: [] };
  for (const source of sources) {
    const match = byName.get(source.nom);
    const decision = decisions.get(source.nom);
    let jeux: string[] | undefined;
    if (decision && decision !== 'ecarter') jeux = decision.jeux;
    else if (!decision && match?.etat === 'sur') jeux = match.jeux;
    if (!jeux) {
      built.ecartes.push(source.nom);
      continue;
    }
    const listed = links.liens ? listedLink(links.liens, source.nom) : undefined;
    // Le lien de la liste l'emporte ; sans liste, il se déduit du dossier (et ne s'écrit pas : il se recalcule).
    if (!listed && !(links.base && packLink(links.base, source.nom))) {
      built.sansLien.push(source.nom);
      continue;
    }
    built.fichiers.push({ nom: source.nom, taille: source.taille, sha256: source.sha256, ...(listed ? { url: listed } : {}), jeux: [...new Set(jeux)].slice(0, PACK_FILE_GAMES_MAX) });
  }
  return built;
}

/** Les jeux d'un pack dépassent-ils ce que la fiche accepte ? Le pack ne part pas : on le coupe en deux packs. */
export const packTooWide = (fichiers: readonly PackFile[]): boolean => new Set(fichiers.flatMap((f) => f.jeux)).size > PACK_GAMES_MAX;

// ---------- Contrôler quelques liens ----------

export interface LinkProbe {
  /** Code HTTP ; 0 : le serveur n'a pas répondu. */
  status: number;
  /** Taille annoncée (Content-Length, ou total de Content-Range), si le serveur la donne. */
  taille?: number;
}

/** Quelques fichiers du pack, répartis du premier au dernier. */
export function sampleOf<T>(items: readonly T[], n = PACK_SAMPLE): T[] {
  if (items.length <= n) return [...items];
  const picked = new Set<number>();
  for (let i = 0; i < n; i++) picked.add(Math.round((i * (items.length - 1)) / (n - 1)));
  return [...picked].map((i) => items[i]!);
}

export interface LinkCheck {
  controles: number;
  ecarts: { nom: string; why: 'absent' | 'taille' | 'erreur'; status?: number; taille?: number }[];
  /** Les fichiers dont la page s'ouvre dans le navigateur (Drive…) : non contrôlables. */
  navigateur: number;
}

/**
 * Contrôle quelques liens (HEAD ou plage d'un octet, côté borne) : le fichier existe et sa taille est celle du pack.
 * `probe` fait la requête ; une taille non annoncée par le serveur n'est pas un écart.
 */
export async function checkPackLinks(fichiers: readonly PackFile[], base: string | undefined, probe: (url: string) => Promise<LinkProbe>, n = PACK_SAMPLE): Promise<LinkCheck> {
  const check: LinkCheck = { controles: 0, ecarts: [], navigateur: 0 };
  const direct = fichiers.filter((f) => {
    const url = linkOfPackFile(f, base);
    if (url && needsBrowser({ url, permission: 'telechargement' })) {
      check.navigateur++;
      return false;
    }
    return Boolean(url);
  });
  for (const file of sampleOf(direct, n)) {
    const url = linkOfPackFile(file, base)!;
    check.controles++;
    let res: LinkProbe;
    try {
      res = await probe(url);
    } catch {
      res = { status: 0 };
    }
    if (res.status === 0 || res.status >= 500) check.ecarts.push({ nom: file.nom, why: 'erreur', status: res.status });
    else if (res.status >= 400 || res.status < 200) check.ecarts.push({ nom: file.nom, why: 'absent', status: res.status });
    else if (res.taille !== undefined && res.taille !== file.taille) check.ecarts.push({ nom: file.nom, why: 'taille', taille: res.taille });
  }
  return check;
}

// ---------- Montrer le contenu d'un pack (console de gestion) ----------

/** Une ligne du tableau : un fichier du pack, son lien calculé et ce qui doit se voir. */
export interface PackRow {
  nom: string;
  taille: number;
  /** Identifiants VPS reconnus ; vide : le fichier n'est proposé avec aucune table. */
  jeux: string[];
  /** Le lien tel qu'il sera ouvert (le sien, ou l'adresse du dossier et le nom encodé). */
  lien: string;
  https: boolean;
  sansJeu: boolean;
}

export interface PackContent {
  /** Défini : le détail est refusé en clair. Sans ligne si c'est l'empreinte qui diffère (contenu non fiable). */
  problem?: PackDetailProblem;
  lignes: PackRow[];
  nombre: number;
  octets: number;
  base?: string;
  sorte: WorkKind;
  sansJeu: number;
  horsHttps: number;
}

/**
 * Le détail d'un pack en tableau, vérifié contre la fiche (readPackDetail). Quand seul un défaut de forme, de nom ou de lien
 * le fait refuser alors que l'empreinte est bonne, les lignes restent montrées pour que le défaut se voie ; les liens
 * qui ne sont pas en https y sont signalés. Quand l'empreinte diffère, rien du contenu n'est montré.
 */
export function packContent(text: unknown, pack: WorkPack): PackContent {
  const table: PackContent = { lignes: [], nombre: pack.nombre, octets: pack.octets, ...(pack.base ? { base: pack.base } : {}), sorte: pack.sorte, sansJeu: 0, horsHttps: 0 };
  const lu = readPackDetail(text, pack);
  if ('problem' in lu) {
    table.problem = lu.problem;
    if (lu.problem === 'empreinte' || lu.problem === 'taille' || typeof text !== 'string') return table;
  }
  let fichiers: Partial<PackFile>[];
  if ('detail' in lu) fichiers = lu.detail.fichiers;
  else {
    try {
      const raw = JSON.parse(text as string) as { fichiers?: unknown };
      if (!Array.isArray(raw.fichiers)) return table;
      fichiers = raw.fichiers.slice(0, PACK_FILES_MAX) as Partial<PackFile>[];
    } catch {
      return table;
    }
  }
  for (const f of fichiers) {
    if (!f || typeof f !== 'object' || typeof f.nom !== 'string') continue;
    const jeux = Array.isArray(f.jeux) ? f.jeux.filter((id): id is string => typeof id === 'string') : [];
    const lien = typeof f.url === 'string' ? f.url : `${(pack.base ?? '').replace(/\/?$/, '/')}${enc(f.nom)}`;
    const https = /^https:\/\//i.test(lien) && catalogUrl(lien) !== undefined;
    table.lignes.push({ nom: f.nom, taille: Number.isSafeInteger(f.taille) ? f.taille! : 0, jeux, lien, https, sansJeu: jeux.length === 0 });
  }
  table.sansJeu = table.lignes.filter((l) => l.sansJeu).length;
  table.horsHttps = table.lignes.filter((l) => !l.https).length;
  return table;
}

export interface LinkLine {
  nom: string;
  lien: string;
  annonce: number;
  /** Absent : le serveur n'annonce pas de taille. */
  recu?: number;
  status?: number;
  etat: 'ok' | 'taille' | 'absent' | 'erreur' | 'navigateur' | 'non-https';
}

/**
 * Contrôle de quelques liens pris au hasard, ligne par ligne. Ni HEAD ni plage ne sont faits ici : `probe` s'en charge,
 * sans jamais télécharger un fichier entier. Les liens qui ne vont pas en https ou qui passent par le navigateur ne sont pas sondés.
 */
export async function probePackRows(lignes: readonly PackRow[], probe: (url: string) => Promise<LinkProbe>, n = PACK_SAMPLE, random: () => number = Math.random): Promise<LinkLine[]> {
  const out: LinkLine[] = [];
  const pool = lignes.filter((l) => l.https && !needsBrowser({ url: l.lien, permission: 'telechargement' }));
  const copy = [...pool];
  const picked: PackRow[] = [];
  while (picked.length < n && copy.length) picked.push(copy.splice(Math.min(copy.length - 1, Math.floor(random() * copy.length)), 1)[0]!);
  for (const l of lignes.filter((x) => !x.https).slice(0, n)) out.push({ nom: l.nom, lien: l.lien, annonce: l.taille, etat: 'non-https' });
  for (const l of picked) {
    let res: LinkProbe;
    try {
      res = await probe(l.lien);
    } catch {
      res = { status: 0 };
    }
    const line: LinkLine = { nom: l.nom, lien: l.lien, annonce: l.taille, status: res.status, ...(res.taille !== undefined ? { recu: res.taille } : {}), etat: 'ok' };
    if (res.status === 0 || res.status >= 500) line.etat = 'erreur';
    else if (res.status >= 400 || res.status < 200) line.etat = 'absent';
    else if (res.taille !== undefined && res.taille !== l.taille) line.etat = 'taille';
    out.push(line);
  }
  return out;
}
