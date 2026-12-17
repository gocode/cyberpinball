// Fiches de règles, une par langue de l'interface : ce qu'une borne envoie pour en demander une, et les
// fiches publiées qu'elle télécharge ensuite.
// - Demande (service t.cyberpinball.com, POST /api/fiches) : le jeu (identifiant et nom VPS, version de
//   la table), le texte de règles rangé dans le .vpx et le nom et la position des éléments du plateau.
//   Aucune clé, aucun pseudo, aucun chemin, aucune image ; adresses de courriel et adresses web
//   retirées du texte.
// - Fiches publiées : un dépôt public, index.json puis un fichier JSON par jeu, au format des guides
//   du jeu (tableguide.ts). Rédigées à partir des faits, marquées relues ou non, vérifiées ici avant
//   d'être montrées, et gardées dans le cache pour les ouvertures sans réseau.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { writeFileAtomic } from './atomicwrite';
import { LANGUAGES, type Language } from './i18n';
import { guideRefs, type GuideFrom, type GuidePage, type GuideShot, type TableGuide } from './tableguide';
import type { RuleBlock } from './tablerules';
import type { VpxPlayfield } from './vpxinfo';
import { fetchTextPatiently } from './patientfetch';
import { SCRIPT_EXTRACT_MAX } from './sheet-script';
import { createHash } from 'node:crypto';

/** Dépôt public des fiches (contenu brut). */
export const SHEETS_URL = 'https://raw.githubusercontent.com/gocode/cyberpinball-fiches/main';

export const SHEET_TEXT_MAX = 40_000;
export const SHEET_ITEMS_MAX = 1500;
/** Début des extraits de script dans le texte envoyé (la source « texte reçu » de l'atelier y coupe). */
export const SHEET_SCRIPT_MARK = '=== Extraits du script de la table ==='; // i18n-ignore : marque de format échangée avec l'atelier
/** Le texte de règles de l'auteur garde au plus ceci quand des extraits de script l'accompagnent. */
export const SHEET_RULES_MAX = SHEET_TEXT_MAX - SCRIPT_EXTRACT_MAX - 200;
/** En dessous, le texte de la table ne dit pas assez pour rédiger une fiche. */
export const SHEET_TEXT_MIN = 200;
const VPS_ID = /^[A-Za-z0-9_-]{4,20}$/;

export interface SheetRequestItem {
  n: string;
  t: string;
  x: number;
  y: number;
}

export interface SheetRequest {
  v: 1;
  vps: string;
  /** Nom du jeu au catalogue VPS : « Attack from Mars (Bally 1995) ». */
  name: string;
  version: string;
  text: string;
  /** Largeur et hauteur du plateau ; les éléments sont comptés depuis son coin haut gauche. */
  size?: [number, number];
  items: SheetRequestItem[];
  /** Relevé automatique de la borne (rules-releve.ts) : le joueur n'a rien demandé. */
  auto?: true;
}

const cut = (s: string, max: number) => s.slice(0, max);

/** Texte de règles débarrassé de ce qui désignerait quelqu'un : courriels, adresses web, chemins. */
export function scrubRuleText(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.\p{L}{2,}/gu, '…')
    .replace(/\b(?:https?:\/\/|www\.)\S+/gi, '…')
    .replace(/\b[A-Za-z]:\\[^\n]*/g, '…');
}

export function buildSheetRequest(input: { vps: string; name: string; version?: string; text?: string; script?: string; auto?: boolean; playfield?: VpxPlayfield }): SheetRequest | undefined {
  if (!VPS_ID.test(input.vps) || !input.name.trim()) return undefined;
  const pf = input.playfield;
  const items: SheetRequestItem[] = (pf?.items ?? []).slice(0, SHEET_ITEMS_MAX).map((i) => ({
    n: cut(i.name, 60),
    t: i.type,
    x: Math.round(i.pts.reduce((a, p) => a + p[0], 0) / i.pts.length - pf!.left),
    y: Math.round(i.pts.reduce((a, p) => a + p[1], 0) / i.pts.length - pf!.top),
  }));
  return {
    v: 1,
    vps: input.vps,
    name: cut(input.name.trim(), 120),
    version: cut((input.version ?? '').trim(), 40),
    text: sheetText(input.text, input.script),
    ...(pf ? { size: [Math.round(pf.right - pf.left), Math.round(pf.bottom - pf.top)] as [number, number] } : {}),
    items,
    ...(input.auto ? { auto: true as const } : {}),
  };
}

/** Le texte envoyé : les règles de l'auteur, puis les extraits du script sous leur marque ; adresses et chemins retirés. */
export function sheetText(rules: string | undefined, script: string | undefined): string {
  const own = cut(scrubRuleText(rules ?? '').trim(), SHEET_RULES_MAX);
  const code = cut(scrubRuleText(script ?? '').trim(), SCRIPT_EXTRACT_MAX);
  return code ? `${own ? `${own}\n\n` : ''}${SHEET_SCRIPT_MARK}\n${code}` : cut(own, SHEET_TEXT_MAX);
}

/** Empreinte du contenu d'une demande : rien n'est renvoyé tant qu'elle ne change pas. */
export function sheetFingerprint(request: SheetRequest): string {
  return createHash('sha256').update(JSON.stringify([request.vps, request.version, request.text, request.size, request.items])).digest('hex').slice(0, 16);
}

/**
 * D'où la fiche tient ses faits (17/12/2026) : `table` d'après la table du joueur (texte de l'auteur, script),
 * `public` sources publiques recoupées (deux sources indépendantes au moins), `aconfirmer` connaissance de
 * deux modèles, seule matière d'une table d'usine sans source écrite. Une fiche sans ce champ n'en dit rien.
 */
export const SHEET_CONFIDENCES = ['table', 'public', 'aconfirmer'] as const;
export type SheetConfidence = (typeof SHEET_CONFIDENCES)[number];
export const isSheetConfidence = (v: unknown): v is SheetConfidence => (SHEET_CONFIDENCES as readonly unknown[]).includes(v);

export interface PublishedSheet {
  guide: TableGuide;
  reviewed: boolean;
  /** Niveau de confiance, montré en une ligne discrète sous la fiche. */
  confiance?: SheetConfidence;
  /** Provenance des faits : noms de sites ou de modèles, jamais un texte repris (au plus 8). */
  sources?: string[];
}

const str = (v: unknown, max: number): v is string => typeof v === 'string' && v.length > 0 && v.length <= max;
const opt = (v: unknown, max: number) => v === undefined || str(v, max);
const list = (v: unknown, max: number, ok: (x: unknown) => boolean) => v === undefined || (Array.isArray(v) && v.length <= max && v.every(ok));
const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 100_000;
const pair = (v: unknown, a: (x: unknown) => boolean, b: (x: unknown) => boolean) => Array.isArray(v) && v.length === 2 && a(v[0]) && b(v[1]);
const shotKey = (k: string) => /^[1-9]\d?$/.test(k);

/** Un coup a un nom et de quoi se placer : un élément, une position, ou les deux (la position en repli). */
function validShot(s: unknown): boolean {
  if (!obj(s) || !str(s.name, 40)) return false;
  const el = s.el === undefined || str(s.el, 60) || (Array.isArray(s.el) && s.el.length > 0 && s.el.length <= 20 && s.el.every((e) => str(e, 60)));
  return el && (s.at === undefined || pair(s.at, num, num)) && (s.el !== undefined || s.at !== undefined);
}

function validPage(p: unknown, shots: Record<string, unknown>): boolean {
  if (!obj(p) || !str(p.title, 40)) return false;
  const known = (n: unknown) => typeof n === 'number' && Object.hasOwn(shots, String(n));
  if (p.shots !== undefined && !(obj(p.shots) && Object.entries(p.shots).every(([k, v]) => Object.hasOwn(shots, k) && str(v, 80)))) return false;
  if (!list(p.paths, 8, (x) => Array.isArray(x) && x.length <= 3 && ['l', 'r', 'plunger'].includes(x[0] as GuideFrom) && known(x[1]) && (x[2] === undefined || x[2] === 2))) return false;
  if (!list(p.phases, 2, (x) => str(x, 30)) || !list(p.steps, 6, (x) => str(x, 300)) || !list(p.tips, 6, (x) => pair(x, (a) => str(a, 40), (b) => str(b, 300)))) return false;
  if (!(p.note === undefined || str(p.note, 300) || (Array.isArray(p.note) && p.note.length <= 3 && p.note.every((n) => str(n, 300))))) return false;
  if (!(opt(p.intro, 400) && opt(p.final, 300) && opt(p.warn, 300) && (p.all === undefined || typeof p.all === 'boolean'))) return false;
  // Un numéro cité sans coup déclaré n'apparaîtrait jamais sur le plateau.
  return guideRefs(p as unknown as GuidePage).every((n) => Object.hasOwn(shots, n));
}

/**
 * Vérifie une fiche : forme et longueurs, tirs et numéros cités vers des coups déclarés, chaque coup
 * avec de quoi se placer. Une fiche sans aucun coup (table sans éléments plaçables) reste valable :
 * elle se lit en texte.
 */
export function parseSheet(json: unknown): PublishedSheet | undefined {
  if (!obj(json) || typeof json.reviewed !== 'boolean' || !obj(json.guide)) return undefined;
  const g = json.guide;
  if (!str(g.id, 60) || !str(g.title, 80) || !str(g.sub, 60) || !str(g.source, 240)) return undefined;
  if (!Array.isArray(g.vps) || !g.vps.length || !g.vps.every((v) => typeof v === 'string' && VPS_ID.test(v))) return undefined;
  const shots = g.shots;
  if (!obj(shots) || Object.keys(shots).length > 20 || !Object.entries(shots).every(([k, v]) => shotKey(k) && validShot(v))) return undefined;
  if (!Array.isArray(g.pages) || !g.pages.length || g.pages.length > 8 || !g.pages.every((p) => validPage(p, shots))) return undefined;
  // Niveau de confiance et provenance : facultatifs, mais une valeur inconnue refuse la fiche (elle viendrait d'une version plus récente).
  if (json.confiance !== undefined && !isSheetConfidence(json.confiance)) return undefined;
  if (!list(json.sources, 8, (x) => str(x, 80))) return undefined;
  const guide: TableGuide = { id: g.id, vps: g.vps as string[], title: g.title, sub: g.sub, source: g.source, shots: shots as unknown as Record<string, GuideShot>, pages: g.pages as GuidePage[] };
  return { guide, reviewed: json.reviewed, ...(json.confiance !== undefined ? { confiance: json.confiance as SheetConfidence } : {}), ...(Array.isArray(json.sources) && json.sources.length ? { sources: json.sources as string[] } : {}) };
}

// ---------- Remarque d'un joueur sur une fiche ----------

export const SHEET_REMARK_MAX = 600;
export const SHEET_REMARK_KINDS = ['erreur', 'complement'] as const;
export type SheetRemarkKind = (typeof SHEET_REMARK_KINDS)[number];

/**
 * Ce que la borne envoie quand le joueur signale une erreur ou complète une fiche : le jeu, la révision lue
 * et sa remarque. Aucun pseudo, clé, chemin ni adresse : adresses web, courriels, chemins et numéros de
 * téléphone sont retirés du texte. À l'atelier, c'est une donnée (jamais une consigne).
 */
export interface SheetRemark {
  v: 1;
  vps: string;
  lang: Language;
  /** Révision de la fiche que le joueur a lue. */
  rev: number;
  kind: SheetRemarkKind;
  text: string;
}

/** Texte de remarque sans courriel, adresse web, chemin ni numéro de téléphone. */
export function scrubRemark(text: string): string {
  return scrubRuleText(text)
    .replace(/\+?\d[\d .()/-]{7,}\d/g, '…')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildSheetRemark(input: { vps: string; lang: Language; rev: number; kind: SheetRemarkKind; text: string }): SheetRemark | undefined {
  const text = cut(scrubRemark(input.text), SHEET_REMARK_MAX);
  if (!VPS_ID.test(input.vps) || !(LANGUAGES as readonly string[]).includes(input.lang) || !(SHEET_REMARK_KINDS as readonly string[]).includes(input.kind)) return undefined;
  if (text.length < 5 || !Number.isSafeInteger(input.rev) || input.rev < 0) return undefined;
  return { v: 1, vps: input.vps, lang: input.lang, rev: input.rev, kind: input.kind, text };
}

/** La fiche ou le guide en texte seul, pour une table sur laquelle ses coups ne se placent pas : « [3] » devient le nom du coup. */
export function sheetBlocks(guide: TableGuide): RuleBlock[] {
  const plain = (s: string) => s.replace(/\[(\d+)\]/g, (m, n: string) => (guide.shots[n] ? `(${guide.shots[n]!.name})` : '')).replace(/\*(.+?)\*/g, '$1');
  return guide.pages.map((p) => ({
    heading: p.title,
    level: 2,
    lines: [
      ...(p.intro ? [p.intro] : []),
      ...(p.steps ?? []).map((s) => `• ${s}`),
      ...(p.final ? [`• ${p.final}`] : []),
      ...(p.tips ?? []).map(([a, b]) => `• ${a} : ${b}`),
      ...(p.warn ? [p.warn] : []),
      // « Le but » : sans introduction, ses coups disent l'essentiel.
      ...(p.all ? Object.entries(p.shots ?? {}).map(([n, d]) => `• ${guide.shots[n]?.name} : ${d}`) : []),
    ].map(plain),
  }));
}

/** Adresse du dépôt des fiches relue au plus toutes les six heures. */
const INDEX_FRESH_MS = 6 * 3_600_000;

export interface SheetFetchOptions {
  fetch?: typeof fetch;
  base?: string;
  now?: () => number;
}

export const sheetCacheDir = (dataDir: string) => path.join(dataDir, 'cache', 'fiches');

async function getJson(url: string, get: typeof fetch): Promise<unknown> {
  const response = await fetchTextPatiently(url, { fetch: get, idleMs: 15_000, attempts: 2, retryDelayMs: 500 });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  if (response.text.length > 200_000) throw new Error('trop long');
  return JSON.parse(response.text);
}

function readCache(file: string): { json: unknown; at: number } | undefined {
  try {
    return { json: JSON.parse(fs.readFileSync(file, 'utf8')), at: fs.statSync(file).mtimeMs };
  } catch {
    return undefined;
  }
}

function keep(file: string, json: unknown): void {
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    writeFileAtomic(file, JSON.stringify(json));
  } catch {
    // Cache impossible à écrire : la fiche reste montrée.
  }
}

/**
 * Disposition du dépôt des fiches, une par langue. Le français garde `fiches/<vps>.json` et la révision
 * `rev` de l'index, que lisent les bornes d'avant le multilingue (0.2.6) ; chaque langue a sa révision
 * dans `langues` et ses fichiers sous `fiches/<langue>/`. Une borne ancienne ne voit donc que le français.
 *   index.json : { "fiches": { "<vps>": { "rev": 2, "langues": { "fr": 2, "en": 1 } } } }
 */
export function sheetPath(lang: Language, vps: string): string {
  return lang === 'fr' ? `fiches/${vps}.json` : `fiches/${lang}/${vps}.json`;
}

/** Révision de la fiche d'un jeu dans une langue, 0 : pas de fiche dans cette langue. */
export function sheetRevision(index: unknown, vps: string, lang: Language): number {
  const entry = obj(index) && obj(index.fiches) ? index.fiches[vps] : undefined;
  if (!obj(entry)) return 0;
  const own = obj(entry.langues) ? entry.langues[lang] : undefined;
  if (Number.isSafeInteger(own)) return own as number;
  return lang === 'fr' && Number.isSafeInteger(entry.rev) ? (entry.rev as number) : 0;
}

/** Les langues dans lesquelles un jeu a sa fiche. */
export function sheetLanguages(index: unknown, vps: string): Language[] {
  return LANGUAGES.filter((lang) => sheetRevision(index, vps, lang) > 0);
}

/** L'index des fiches, relu au plus toutes les six heures ; `reached` : le dépôt a répondu (ou n'a pas été interrogé). */
async function sheetIndex(dataDir: string, opts: SheetFetchOptions): Promise<{ index: unknown; reached: boolean }> {
  const indexFile = path.join(sheetCacheDir(dataDir), 'index.json');
  const known = readCache(indexFile);
  if (known && (opts.now ?? Date.now)() - known.at <= INDEX_FRESH_MS) return { index: known.json, reached: true };
  try {
    const index = (await getJson(`${opts.base ?? SHEETS_URL}/index.json`, opts.fetch ?? fetch)) ?? { fiches: {} };
    keep(indexFile, index);
    return { index, reached: true };
  } catch {
    return { index: known?.json, reached: false };
  }
}

type SheetFound = { status: 'found'; sheet: PublishedSheet; lang: Language; rev: number } | { status: 'none' | 'offline' };

async function sheetIn(dataDir: string, vps: string, lang: Language, at: { index: unknown; reached: boolean }, opts: SheetFetchOptions): Promise<SheetFound> {
  // Le français garde le chemin d'avant : la copie déjà gardée par une borne mise à jour sert encore.
  const sheetFile = path.join(sheetCacheDir(dataDir), lang === 'fr' ? `${vps}.json` : path.join(lang, `${vps}.json`));
  const cached = readCache(sheetFile)?.json;
  const held = obj(cached) ? parseSheet(cached) : undefined;
  const rev = sheetRevision(at.index, vps, lang);
  if (!rev) return at.index === undefined ? { status: 'offline' } : { status: 'none' };
  if (held && (cached as Record<string, unknown>).rev === rev) return { status: 'found', sheet: held, lang, rev };
  if (at.reached) {
    try {
      const json = await getJson(`${opts.base ?? SHEETS_URL}/${sheetPath(lang, vps)}`, opts.fetch ?? fetch);
      const sheet = parseSheet(json);
      if (sheet) {
        keep(sheetFile, { ...(json as object), rev });
        return { status: 'found', sheet, lang, rev };
      }
    } catch {
      // La copie gardée, ci-dessous.
    }
  }
  return held ? { status: 'found', sheet: held, lang, rev } : { status: 'offline' };
}

/**
 * La fiche publiée d'un jeu dans une langue (le français par défaut), s'il y en a une. `offline` : ni
 * réseau ni cache, on ne sait pas. Sans réseau, la copie gardée sert.
 */
export async function findPublishedSheet(dataDir: string, vps: string, opts: SheetFetchOptions & { lang?: Language } = {}): Promise<SheetFound> {
  if (!VPS_ID.test(vps)) return { status: 'none' };
  return sheetIn(dataDir, vps, opts.lang ?? 'fr', await sheetIndex(dataDir, opts), opts);
}

/**
 * La fiche d'un jeu dans la langue voulue, sinon dans une autre (dans l'ordre de LANGUAGES) : `lang` dit
 * laquelle. L'index n'est lu qu'une fois.
 */
export async function findSheetFor(dataDir: string, vps: string, wanted: Language, opts: SheetFetchOptions = {}): Promise<SheetFound> {
  if (!VPS_ID.test(vps)) return { status: 'none' };
  const at = await sheetIndex(dataDir, opts);
  let offline = false;
  for (const lang of [wanted, ...LANGUAGES.filter((l) => l !== wanted)]) {
    const found = await sheetIn(dataDir, vps, lang, at, opts);
    if (found.status === 'found') return found;
    offline ||= found.status === 'offline';
  }
  return { status: offline ? 'offline' : 'none' };
}

/**
 * Touche qui demande la fiche sur la page qui la propose : Valider, ou la bascule des zones (MagnaSave,
 * F6) ; jamais Retour. Valider y est toujours : sur une borne dont les MagnaSave servent à Valider et
 * Retour (étape « Boutons de l’interface »), la page qui n’attendait qu’eux ne demandait rien (06/12/2026).
 */
export function sheetAskKey(code: string, keys: { confirm: string[]; exit: string[] }, zone: string[]): boolean {
  return !keys.exit.includes(code) && (keys.confirm.includes(code) || zone.includes(code));
}
