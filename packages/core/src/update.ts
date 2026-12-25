// Updating Cyber Pinball from the application: never automatically, always at the user's
// request (system menu > "Aide et infos" (Help and info) > "Mise à jour de Cyber Pinball" (Cyber Pinball update)).
//
// Each version is published as a GitHub release (scripts/publier.mjs) with three files:
// the two installers and the cyberpinball-maj.json feed. The feed describes the version,
// its new features and the light installer (address, size, SHA-256); it is signed
// (Ed25519) by the publishing key, whose public half is in update-key.ts.
// A badly signed feed is never read: a compromised GitHub account is not enough to get a
// program installed on the cabinets. The downloaded installer is checked (size, SHA-256 from
// the signed feed) before it is launched.
//
// Installation goes through the usual installer, in /MAJ mode (scripts/installeur/
// cyberpinball.nsi): it waits for Cyber Pinball to be closed, replaces app\ while keeping
// the old folder until the end (put back on failure), keeps the shortcuts chosen at
// installation, then relaunches Cyber Pinball. The data\mise-a-jour.json file tells the
// next startup whether the new version is really there.
//
// Light update: each release also attaches the package of the application alone
// (CyberPinball-application.zip, the content of app\resources\app: a few MB). A cabinet whose
// base (Electron and the executable around it, see scripts/fabriquer.mjs) is the package's one
// takes it instead of the installer: downloaded and checked like it, unpacked next to it,
// then put in place by app/src/maj-legere.ts once Cyber Pinball is closed (the old
// resources\app kept until the end), and Cyber Pinball relaunched. A quick publication
// (scripts/publier.mjs --rapide) does not rebuild the installers: its feed points to those of the
// last full publication (installer.version), which a cabinet with another base installs
// first before receiving the light update.
//
// Pre-releases (0.2.0-essai.1): a cabinet that accepts them (setting kept in
// <data>\preversions.json) looks for the feed of the most recent release, pre-releases
// included, through the GitHub API; the others only read the one of the latest release.
// Private test channel: see "Update source" below.

import { spawnSync } from 'node:child_process';
import { createHash, createPublicKey, createPrivateKey, sign, verify } from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { renameUntil, renameWithRetry, writeFileAtomic } from './atomicwrite';
import { copyTree } from './copytree';
import { formatNumber, language, t, type Language } from './i18n';
import { UPDATE_PUBLIC_KEY } from './update-key';
import { feedAdvances, isTrialFeed } from './update-essai';
import { APP_FRESH_SUFFIX, APP_BROKEN_SUFFIX, APP_PREVIOUS_SUFFIX, isAppFolder, repairAppDir } from './update-safe';
import { fetchTextPatiently, type Patience, type PatientResponse } from './patientfetch';
import { fetchResumable, ResumableError } from './resumable';
import { describeNetworkError } from './netcause';

/** GitHub repository of the releases; the same as "repository" in the root package.json (checked by the tests). */
export const UPDATE_REPOSITORY = 'gocode/cyberpinball';
/** Name of the feed attached to each release. */
export const UPDATE_FEED_NAME = 'cyberpinball-maj.json';
/** Installer attached to each release and downloaded by the update (without VPX: it is already installed). */
export const UPDATE_INSTALLER_NAME = 'CyberPinball-Setup.exe';
/** Light package attached to each release: the application alone (app\resources\app). */
export const UPDATE_APP_NAME = 'CyberPinball-application.zip';
/** Tracking of a launched update, in the data folder. */
export const UPDATE_PENDING_FILE = 'mise-a-jour.json';
/** Update source (pre-releases, test channel), in the data folder. */
export const UPDATE_PRERELEASES_FILE = 'preversions.json';

/** File attached to a release: address, size and hash, checked on download. */
export interface UpdateAsset {
  name: string;
  url: string;
  size: number;
  sha256: string;
}

/** What the feed describes: the latest published version. */
export interface UpdateManifest {
  version: string;
  /** Publication date (ISO 8601). */
  date: string;
  /** New features, one line per item (in French: the cabinet shows them if its language has none of its own). */
  notes: string[];
  /** New features in another language (CHANGELOG.en.md), shown by a cabinet set to that language. */
  notesByLanguage?: Partial<Record<Language, string[]>>;
  installer: UpdateAsset & {
    /**
     * Version it installs, when it is not the feed's one: quick publication, which reuses the
     * installer of the last full publication. Absent: the feed's version.
     */
    version?: string;
  };
  /**
   * Light package: replaces app\resources\app of a cabinet with the same base, without installer.
   * Absent from feeds older than the light update.
   */
  app?: UpdateAsset & { socle: string };
  /**
   * Test build put on the one cabinet of the publisher (scripts/publier.mjs --local, local feed only), signed
   * like any feed: installed as soon as its version DIFFERS from the running one, even a lower one (update-essai.ts).
   * Never in a feed published on GitHub.
   */
  essai?: true;
  /**
   * New features of the previous versions (CHANGELOG), most recent first: a cabinet that has
   * skipped versions sees everything that changed since its own. Absent from older feeds.
   */
  history?: UpdateHistoryEntry[];
}

export interface UpdateHistoryEntry {
  version: string;
  notes: string[];
  notesByLanguage?: Partial<Record<Language, string[]>>;
}

/** New features of a version, as to be shown. */
export interface ReleaseNotes {
  version: string;
  notes: string[];
}

/** Feed as published: the exact manifest, as text, and its signature. */
export interface UpdateEnvelope {
  format: 1;
  manifest: string;
  /** Ed25519 signature of the `manifest` text (UTF-8), in base64. */
  signature: string;
}

export type UpdateCheck =
  | { status: 'up-to-date'; current: string; latest: UpdateManifest }
  | { status: 'available'; current: string; latest: UpdateManifest };

/**
 * Address of the feed: the one of the repository's latest release (GitHub redirects to the
 * file, without the rate limit of its API). CYBERPINBALL_MAJ_URL replaces it for tests.
 */
export function updateFeedUrl(env: NodeJS.ProcessEnv = process.env): string {
  return env.CYBERPINBALL_MAJ_URL || `https://github.com/${UPDATE_REPOSITORY}/releases/latest/download/${UPDATE_FEED_NAME}`;
}

/** Address of a file of a specific release (the feed's one, not "latest": a more recent release does not take its place). */
export function releaseAssetUrl(version: string, name: string, repository = UPDATE_REPOSITORY): string {
  return `https://github.com/${repository}/releases/download/v${version}/${encodeURIComponent(name)}`;
}

/**
 * Trusted public key. CYBERPINBALL_MAJ_CLE (PEM file) replaces it for
 * tests, and only in a sandbox (CYBERPINBALL_HOME): a real cabinet only
 * trusts the key shipped with the application.
 */
export function updatePublicKey(env: NodeJS.ProcessEnv = process.env): string {
  if (env.CYBERPINBALL_MAJ_CLE && env.CYBERPINBALL_HOME) return fs.readFileSync(env.CYBERPINBALL_MAJ_CLE, 'utf8');
  return UPDATE_PUBLIC_KEY;
}

// ---------- Versions ----------

/** a.b.c, with an optional pre-release (0.2.0-beta.1). */
const VERSION = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/;

export function isVersion(value: string): boolean {
  return VERSION.test(value);
}

/** Versions of Cyber Pinball (strict, not those of the tables: acquisition.ts): negative if a < b, 0 if equal, positive if a > b (semver rules: 0.2.0-beta < 0.2.0). */
export function compareAppVersions(a: string, b: string): number {
  const pa = VERSION.exec(a);
  const pb = VERSION.exec(b);
  if (!pa || !pb) throw new Error(t('Version illisible : {version}', { version: !pa ? a : b }));
  for (let i = 1; i <= 3; i++) {
    const d = Number(pa[i]) - Number(pb[i]);
    if (d) return d;
  }
  if (pa[4] === pb[4]) return 0;
  if (pa[4] === undefined) return 1;
  if (pb[4] === undefined) return -1;
  const xa = pa[4].split('.');
  const xb = pb[4].split('.');
  for (let i = 0; i < Math.max(xa.length, xb.length); i++) {
    const ia = xa[i];
    const ib = xb[i];
    if (ia === undefined) return -1;
    if (ib === undefined) return 1;
    const na = /^\d+$/.test(ia) ? Number(ia) : undefined;
    const nb = /^\d+$/.test(ib) ? Number(ib) : undefined;
    if (na !== undefined && nb !== undefined) {
      if (na !== nb) return na - nb;
    } else if (na !== undefined) return -1;
    else if (nb !== undefined) return 1;
    else if (ia !== ib) return ia < ib ? -1 : 1;
  }
  return 0;
}

// ---------- Signed feed ----------

/** Signs a manifest (scripts/publier.mjs). */
export function signManifest(manifest: UpdateManifest, privateKeyPem: string): UpdateEnvelope {
  checkManifest(manifest);
  const text = JSON.stringify(manifest, null, 2);
  const signature = sign(null, Buffer.from(text, 'utf8'), createPrivateKey(privateKeyPem)).toString('base64');
  return { format: 1, manifest: text, signature };
}

/** Reads a feed: the signature first, then the shape of the manifest. Refuses everything else. */
export function openEnvelope(raw: string, publicKeyPem: string): UpdateManifest {
  let envelope: Partial<UpdateEnvelope>;
  try {
    envelope = JSON.parse(raw.replace(/^﻿/, ''));
  } catch {
    throw new Error(t('Flux de mise à jour illisible (JSON invalide).'));
  }
  if (envelope.format !== 1 || typeof envelope.manifest !== 'string' || typeof envelope.signature !== 'string') {
    throw new Error(t('Flux de mise à jour d’un format inconnu : cette version de Cyber Pinball est peut-être trop ancienne pour le lire.'));
  }
  const ok = verify(null, Buffer.from(envelope.manifest, 'utf8'), createPublicKey(publicKeyPem), Buffer.from(envelope.signature, 'base64'));
  if (!ok) throw new Error(t('Signature du flux de mise à jour invalide : il ne vient pas de l’éditeur de Cyber Pinball. Rien n’a été téléchargé.'));
  const manifest = JSON.parse(envelope.manifest) as UpdateManifest;
  checkManifest(manifest);
  return manifest;
}

function checkManifest(m: UpdateManifest): void {
  const fail = (what: string): never => {
    throw new Error(t('Flux de mise à jour incomplet : {what}.', { what }));
  };
  if (typeof m?.version !== 'string' || !isVersion(m.version)) fail(t('version absente ou illisible'));
  if (typeof m.date !== 'string' || Number.isNaN(Date.parse(m.date))) fail(t('date absente'));
  if (!Array.isArray(m.notes) || m.notes.some((n) => typeof n !== 'string')) fail(t('nouveautés absentes'));
  const translated = Object.values(m.notesByLanguage ?? {});
  if (translated.some((notes) => !Array.isArray(notes) || notes.some((n) => typeof n !== 'string'))) fail(t('nouveautés absentes'));
  if (m.essai !== undefined && m.essai !== true) fail(t('marque d’essai illisible'));
  if (m.history !== undefined) {
    const lists = (e: UpdateHistoryEntry) => [e.notes, ...Object.values(e.notesByLanguage ?? {})];
    const bad = !Array.isArray(m.history) || m.history.some((e) => typeof e?.version !== 'string' || !isVersion(e.version) || lists(e).some((l) => !Array.isArray(l) || l.some((n) => typeof n !== 'string')));
    if (bad) fail(t('historique des nouveautés illisible'));
  }
  const i = m.installer;
  if (!i || typeof i.name !== 'string' || !/^[\w.-]+\.exe$/i.test(i.name)) fail(t('nom de l’installeur absent'));
  if (typeof i.url !== 'string' || !/^https?:\/\//.test(i.url)) fail(t('adresse de l’installeur absente'));
  if (!Number.isInteger(i.size) || i.size <= 0) fail(t('taille de l’installeur absente'));
  if (typeof i.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(i.sha256)) fail(t('empreinte de l’installeur absente'));
  if (i.version !== undefined && (typeof i.version !== 'string' || !isVersion(i.version))) fail(t('version de l’installeur illisible'));
  const a = m.app;
  if (
    a !== undefined &&
    (typeof a?.name !== 'string' ||
      !/^[\w.-]+\.zip$/i.test(a.name) ||
      typeof a.url !== 'string' ||
      !/^https?:\/\//.test(a.url) ||
      !Number.isInteger(a.size) ||
      a.size <= 0 ||
      typeof a.sha256 !== 'string' ||
      !/^[0-9a-f]{64}$/.test(a.sha256) ||
      typeof a.socle !== 'string' ||
      !a.socle)
  ) {
    fail(t('paquet de l’application illisible'));
  }
}

/** New features in the interface language, otherwise in French (feeds from before the translations). */
export function updateNotes(manifest: UpdateManifest | UpdateHistoryEntry, lang: Language = language()): string[] {
  const translated = manifest.notesByLanguage?.[lang];
  return translated?.length ? translated : manifest.notes;
}

/**
 * New features of each version more recent than the running one, most recent first:
 * the latest published, then those of the feed's history that it skipped.
 */
export function missedReleases(manifest: UpdateManifest, current: string, lang: Language = language()): ReleaseNotes[] {
  const seen = new Set([manifest.version]);
  const older = (manifest.history ?? [])
    .filter((e) => !seen.has(e.version) && (seen.add(e.version), true))
    .filter((e) => compareAppVersions(e.version, current) > 0 && compareAppVersions(e.version, manifest.version) < 0)
    .sort((a, b) => compareAppVersions(b.version, a.version));
  return [{ version: manifest.version, notes: updateNotes(manifest, lang) }, ...older.map((e) => ({ version: e.version, notes: updateNotes(e, lang) }))];
}

// ---------- Update source and private test channel ----------
//
// Three sources, from the safest to the freshest, each including the previous one:
// - "finales": the latest release of the public repository (default setting);
// - "preversions": the most recent release of the public repository, pre-releases included;
// - "essais": in addition, the releases of a private GitHub repository, read with a read-only
//   token. For whoever maintains Cyber Pinball and wants to try their versions on their own
//   cabinets before publishing them. The repository and the token are in a file outside the
//   cabinet's data (canal-essai.json in %USERPROFILE%\.cyberpinball: neither backed up, nor
//   shared, nor in a report). Without this file, the "essais" source is not offered.
// Whatever the source, the feed is checked by the same signature: a stolen token does not make
// it possible to install anything other than what the publisher signed.

/** Update source of a cabinet. */
export type UpdateSource = 'finales' | 'preversions' | 'essais';
export const UPDATE_SOURCES: readonly UpdateSource[] = ['finales', 'preversions', 'essais'];

/** Private test channel: GitHub repository and the token that reads it. */
export interface PrivateChannel {
  repository: string;
  token: string;
  /** Address of the GitHub API (tests: a local server). */
  api?: string;
}

/** File of the private test channel: CYBERPINBALL_CANAL_ESSAI replaces it (tests). */
export function privateChannelFile(env: NodeJS.ProcessEnv = process.env): string {
  return env.CYBERPINBALL_CANAL_ESSAI || path.join(os.homedir(), '.cyberpinball', 'canal-essai.json');
}

/**
 * The private test channel of this computer, or undefined: file missing or incomplete. The file:
 * { "depot": "proprietaire/nom", "jeton": "github_pat_…" } (or "repository" and "token").
 */
export function loadPrivateChannel(file = privateChannelFile()): PrivateChannel | undefined {
  try {
    const raw = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^﻿/, '')) as Record<string, unknown>;
    const repository = String(raw.depot ?? raw.repository ?? '').trim();
    const token = String(raw.jeton ?? raw.token ?? '').trim();
    const api = typeof raw.api === 'string' && raw.api ? raw.api.replace(/\/$/, '') : undefined;
    if (!/^[\w.-]+\/[\w.-]+$/.test(repository) || !token) return undefined;
    return { repository, token, ...(api && { api }) };
  } catch {
    return undefined;
  }
}

/** Source set on the cabinet: "finales" as long as nothing is set. */
export function loadUpdateSource(dataDir: string): UpdateSource {
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(dataDir, UPDATE_PRERELEASES_FILE), 'utf8').replace(/^﻿/, '')) as { preversions?: unknown; source?: unknown };
    if (UPDATE_SOURCES.includes(raw.source as UpdateSource)) return raw.source as UpdateSource;
    return raw.preversions === true ? 'preversions' : 'finales';
  } catch {
    return 'finales';
  }
}

/** Update settings file as written (source, automatic update), or {} when missing or unreadable. */
function readUpdateSettings(dataDir: string): Record<string, unknown> {
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(dataDir, UPDATE_PRERELEASES_FILE), 'utf8').replace(/^﻿/, '')) as unknown;
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function writeUpdateSettings(dataDir: string, settings: Record<string, unknown>): void {
  fs.mkdirSync(dataDir, { recursive: true });
  writeFileAtomic(path.join(dataDir, UPDATE_PRERELEASES_FILE), `${JSON.stringify(settings, null, 2)}\n`);
}

/** Saves the source; "preversions" stays written for the versions that do not know "source". Other settings are kept. */
export function saveUpdateSource(dataDir: string, source: UpdateSource): void {
  writeUpdateSettings(dataDir, { ...readUpdateSettings(dataDir), preversions: source !== 'finales', source });
}

/**
 * Automatic update at launch: the first successful check after start downloads and installs a
 * newer version by itself. On as long as nothing is set (new installations, 24/11/2026).
 */
export function loadAutoUpdate(dataDir: string): boolean {
  return readUpdateSettings(dataDir).automatique !== false;
}

/** Saves the automatic update setting; the source is kept. */
export function saveAutoUpdate(dataDir: string, on: boolean): void {
  writeUpdateSettings(dataDir, { ...readUpdateSettings(dataDir), automatique: on });
}

/** Does the cabinet accept pre-releases? No as long as nothing is set. */
export function loadPrereleaseSetting(dataDir: string): boolean {
  return loadUpdateSource(dataDir) !== 'finales';
}

export function savePrereleaseSetting(dataDir: string, on: boolean): void {
  saveUpdateSource(dataDir, on ? 'preversions' : 'finales');
}

/**
 * Source actually followed: "essais" without a test channel on this computer (file removed)
 * falls back to the public pre-releases.
 */
export function effectiveUpdateSource(source: UpdateSource, channel: PrivateChannel | undefined): UpdateSource {
  return source === 'essais' && !channel ? 'preversions' : source;
}

const GITHUB_API = 'https://api.github.com';

/**
 * Releases listed for the public repository: the most recent one is among the first (GitHub lists
 * them newest first). Each listed release weighs some 30 KB with its attached files: 30 of them
 * made about 1 MB, too much for a slow connection (20/11/2026).
 */
export const PUBLIC_RELEASES_LISTED = 10;
/**
 * Releases listed for the private test channel: more of them, as the API address of an installer
 * of an older release (quick publication) is looked for in the list.
 */
export const PRIVATE_RELEASES_LISTED = 30;

/** List of the repository's releases, pre-releases included (GitHub API, without token: 60 requests per hour). */
export function releasesApiUrl(repository = UPDATE_REPOSITORY, api = GITHUB_API, perPage = PUBLIC_RELEASES_LISTED): string {
  return `${api}/repos/${repository}/releases?per_page=${perPage}`;
}

/**
 * All the version tags of the repository (git/matching-refs, one API request). The list of the
 * releases is not in version order: GitHub sorts it by day, then by tag name as text. On
 * 27/11/2026, v0.2.4-essai.100 came 27th, after essai.74 ("1" before "7"): no cabinet saw it in
 * the first ten. The tags are all there, whatever their order; some 0.4 KB each (28 KB compressed
 * for 586 tags, against 437 KB for ten releases with their notes).
 */
export function tagsApiUrl(repository = UPDATE_REPOSITORY, api = GITHUB_API): string {
  return `${api}/repos/${repository}/git/matching-refs/tags/v`;
}

/** Highest tags tried, at most: a tag without a published release (draft, feed not sent yet) is passed over. */
export const TAGS_TRIED = 5;

/**
 * Patience of the searches (patientfetch.ts): the delay bounds the absence of progress, not the
 * length of the transfer, and a passing network error is tried again. Tests: shorter.
 */
export type UpdatePatience = Partial<Patience>;

/** Reads an address of the update site; no answer at all becomes the usual message. */
async function readUpdateSite(url: string, get: typeof fetch, signal: AbortSignal | undefined, patience: UpdatePatience | undefined, init: Omit<RequestInit, 'signal'>): Promise<PatientResponse> {
  try {
    return await fetchTextPatiently(url, { ...patience, fetch: get, init, ...(signal ? { signal } : {}) });
  } catch (error) {
    if (signal?.aborted) throw error;
    // La cause lisible (adresse injoignable, nom introuvable, certificat refusé…), pas seulement « fetch failed ».
    throw new Error(t('Pas de réponse du site des mises à jour : la borne est-elle connectée à Internet ? ({message})', { message: describeNetworkError(error) }));
  }
}

/**
 * Reads and checks a published feed (signature, then content). Used by the cabinets and by the
 * publication (scripts/publier.mjs), which reads the feed of the last full publication.
 */
export async function readFeed(url: string, opts: { publicKey?: string; fetch?: typeof fetch; signal?: AbortSignal; patience?: UpdatePatience } = {}): Promise<UpdateManifest> {
  const response = await readUpdateSite(url, opts.fetch ?? fetch, opts.signal, opts.patience, { redirect: 'follow', headers: { 'cache-control': 'no-cache' } });
  if (response.status === 404) throw new Error(t('Aucune version publiée pour l’instant sur le site des mises à jour.'));
  if (!response.ok) throw new Error(t('Le site des mises à jour répond HTTP {status}.', { status: response.status }));
  return openEnvelope(response.text, opts.publicKey ?? updatePublicKey());
}

/**
 * fetch that reads the test channel's repository: the token is attached only to the addresses of
 * this repository's API, and an attached file is requested as binary. GitHub then redirects to an
 * external storage, followed here without the token (it must not leave the API; the storage would
 * refuse it). Any other address goes through as is.
 */
export function channelFetch(channel: PrivateChannel | undefined, base: typeof fetch = fetch): typeof fetch {
  if (!channel) return base;
  const prefix = `${channel.api ?? GITHUB_API}/repos/${channel.repository}/`;
  return (async (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (!url.startsWith(prefix)) return base(input, init);
    const headers = new Headers(init?.headers);
    headers.set('authorization', `Bearer ${channel.token}`);
    headers.set('x-github-api-version', '2022-11-28');
    if (url.startsWith(`${prefix}releases/assets/`)) headers.set('accept', 'application/octet-stream');
    else if (!headers.has('accept')) headers.set('accept', 'application/vnd.github+json');
    let response = await base(url, { ...init, headers, redirect: 'manual' });
    for (let hops = 0; hops < 5 && response.status >= 300 && response.status < 400 && response.headers.get('location'); hops++) {
      const next = new URL(response.headers.get('location')!, url).href;
      const plain = new Headers(init?.headers);
      plain.delete('authorization');
      response = await base(next, { ...init, headers: plain, redirect: 'follow' });
    }
    return response;
  }) as typeof fetch;
}

/** Most recent release of a GitHub API list, and the API address of each attached file of the list. */
export interface NewestRelease {
  version: string;
  /** Address of the feed: for download (public repository), or of the API (private repository). */
  feed: string;
  /** Download address of an attached file → its address in the API (for a private repository). */
  apiUrls: Map<string, string>;
}

type ListedRelease = { tag_name?: string; draft?: boolean; assets?: { name?: string; browser_download_url?: string; url?: string }[] };

/** Reads a JSON answer of the GitHub API. */
async function readApi(url: string, get: typeof fetch, signal: AbortSignal | undefined, patience: UpdatePatience | undefined): Promise<unknown> {
  const response = await readUpdateSite(url, get, signal, patience, {
    headers: { accept: 'application/vnd.github+json', 'cache-control': 'no-cache' },
  });
  if (!response.ok) throw new Error(t('Le site des mises à jour répond HTTP {status}.', { status: response.status }));
  return JSON.parse(response.text);
}

/** Highest-version release of a list that has a feed (drafts are not listed without a token); adds the API address of each attached file to `apiUrls`. */
function newestOf(listed: ListedRelease[], viaApi: boolean, apiUrls: Map<string, string>): NewestRelease | undefined {
  let best: NewestRelease | undefined;
  for (const r of listed) {
    if (r.draft) continue;
    for (const a of r.assets ?? []) if (a.browser_download_url && a.url) apiUrls.set(a.browser_download_url, a.url);
    const version = r.tag_name?.replace(/^v/, '');
    const asset = r.assets?.find((a) => a.name === UPDATE_FEED_NAME);
    const feed = viaApi ? asset?.url : asset?.browser_download_url;
    if (!version || !isVersion(version) || !feed) continue;
    if (!best || compareAppVersions(version, best.version) > 0) best = { version, feed, apiUrls };
  }
  return best;
}

/**
 * Highest version among the first releases of the list, as GitHub orders it: all that the cabinets
 * installed before the tags were read (28/11/2026) look at. The publication checks it too
 * (scripts/publier.mjs): a release out of these first ones stays invisible to them.
 */
export async function newestListedRelease(listUrl: string, opts: { fetch?: typeof fetch; signal?: AbortSignal; patience?: UpdatePatience; viaApi?: boolean } = {}): Promise<NewestRelease | undefined> {
  const listed = await readApi(listUrl, opts.fetch ?? fetch, opts.signal, opts.patience);
  return newestOf(Array.isArray(listed) ? (listed as ListedRelease[]) : [], Boolean(opts.viaApi), new Map());
}

/** Versions of the repository's tags (git/matching-refs), highest first. */
async function taggedVersions(url: string, get: typeof fetch, signal: AbortSignal | undefined, patience: UpdatePatience | undefined): Promise<string[]> {
  const refs = await readApi(url, get, signal, patience);
  const versions = (Array.isArray(refs) ? (refs as { ref?: unknown }[]) : [])
    .map((r) => (typeof r?.ref === 'string' ? r.ref.replace(/^refs\/tags\/v/, '') : ''))
    .filter((v) => isVersion(v));
  return versions.sort((a, b) => compareAppVersions(b, a));
}

/**
 * Where a repository's releases are read. The tags give the highest version whatever the order of
 * the list; the list stays the fallback (tags unreadable) and, for the private channel, gives the
 * API addresses of the attached files of older releases.
 */
interface ReleaseSource {
  listUrl: string;
  /** Undefined: the list alone (tests of the list, an address given by hand). */
  tagsUrl?: string;
  /** Public repository: download address of a release's feed, tried by HEAD (no API request). */
  feedOf?: (version: string) => string;
  /** Private repository: API address of a release, by its tag. */
  releaseOf?: (version: string) => string;
}

function publicSource(releasesUrl: string | undefined): ReleaseSource {
  if (releasesUrl) return { listUrl: releasesUrl };
  return { listUrl: releasesApiUrl(), tagsUrl: tagsApiUrl(), feedOf: (version) => releaseAssetUrl(version, UPDATE_FEED_NAME) };
}

function privateSource(channel: PrivateChannel): ReleaseSource {
  const api = channel.api ?? GITHUB_API;
  return {
    listUrl: releasesApiUrl(channel.repository, channel.api, PRIVATE_RELEASES_LISTED),
    tagsUrl: tagsApiUrl(channel.repository, api),
    releaseOf: (version) => `${api}/repos/${channel.repository}/releases/tags/v${encodeURIComponent(version)}`,
  };
}

/**
 * Highest published version of a repository, whatever the order of GitHub's list: its highest tag
 * whose release is published with a feed (a draft's tag is passed over). Public repository: the
 * tags, then the feed tried by HEAD; the list only if the tags cannot be read. Private repository:
 * the list (API addresses of the files), then the higher tags, each read through the API.
 */
async function newestRelease(source: ReleaseSource, get: typeof fetch, signal: AbortSignal | undefined, viaApi: boolean, patience: UpdatePatience | undefined): Promise<NewestRelease | undefined> {
  const tags = async (): Promise<string[]> => {
    if (!source.tagsUrl) return [];
    try {
      return await taggedVersions(source.tagsUrl, get, signal, patience);
    } catch (error) {
      if (signal?.aborted) throw error;
      return [];
    }
  };
  if (source.feedOf) {
    for (const version of (await tags()).slice(0, TAGS_TRIED)) {
      const feed = source.feedOf(version);
      const head = await readUpdateSite(feed, get, signal, patience, { method: 'HEAD', redirect: 'follow', headers: { 'cache-control': 'no-cache' } }).catch((error) => {
        if (signal?.aborted) throw error;
        return undefined;
      });
      if (head?.ok) return { version, feed, apiUrls: new Map() };
      // Site that does not answer properly: the list decides.
      if (head?.status !== 404) break;
    }
    return newestListedRelease(source.listUrl, { fetch: get, ...(signal ? { signal } : {}), ...(patience ? { patience } : {}), viaApi });
  }
  const apiUrls = new Map<string, string>();
  const listed = await readApi(source.listUrl, get, signal, patience);
  const best = newestOf(Array.isArray(listed) ? (listed as ListedRelease[]) : [], viaApi, apiUrls);
  if (!source.releaseOf) return best;
  const higher = (await tags()).filter((v) => !best || compareAppVersions(v, best.version) > 0);
  for (const version of higher.slice(0, TAGS_TRIED)) {
    const release = await readApi(source.releaseOf(version), get, signal, patience).catch((error) => {
      if (signal?.aborted) throw error;
      return undefined;
    });
    const found = release && typeof release === 'object' ? newestOf([release as ListedRelease], viaApi, apiUrls) : undefined;
    if (found?.version === version) return found;
  }
  return best;
}

/**
 * Address of the most recent feed, pre-releases included: the one of the highest-version release
 * that has one. The feed is still checked by its signature: the tags and the list only say where
 * to look for it.
 */
export async function prereleaseFeedUrl(opts: { releasesUrl?: string; fetch?: typeof fetch; signal?: AbortSignal; patience?: UpdatePatience } = {}): Promise<string> {
  const best = await newestRelease(publicSource(opts.releasesUrl), opts.fetch ?? fetch, opts.signal, false, opts.patience);
  if (!best) throw new Error(t('Aucune version publiée pour l’instant sur le site des mises à jour.'));
  return best.feed;
}

/** Looks for the latest published version and compares it with the running one. */
export async function checkForUpdate(opts: {
  current: string;
  feedUrl?: string;
  /** Pre-releases included: the feed of the most recent release (CYBERPINBALL_MAJ_URL replaces them too). */
  prereleases?: boolean;
  /**
   * Private test channel: its releases are added to the public pre-releases, the most recent one
   * wins. An unreadable channel (token refused...) is an error: never a silent fallback.
   */
  channel?: PrivateChannel;
  releasesUrl?: string;
  publicKey?: string;
  fetch?: typeof fetch;
  signal?: AbortSignal;
  patience?: UpdatePatience;
}): Promise<UpdateCheck> {
  let url = opts.feedUrl ?? updateFeedUrl();
  const plain = opts.fetch ?? fetch;
  let get = plain;
  let privateRelease: NewestRelease | undefined;
  const listed = !opts.feedUrl && !process.env.CYBERPINBALL_MAJ_URL;
  if ((opts.prereleases || opts.channel) && listed) {
    // Unreadable list (API limit reached...): the feed of the releases, always readable.
    const pub = await newestRelease(publicSource(opts.releasesUrl), plain, opts.signal, false, opts.patience).catch((error) => {
      if (opts.signal?.aborted) throw error;
      return undefined;
    });
    if (pub) url = pub.feed;
    if (opts.channel) {
      const channel = opts.channel;
      get = channelFetch(channel, plain);
      try {
        privateRelease = await newestRelease(privateSource(channel), get, opts.signal, true, opts.patience);
      } catch (error) {
        if (opts.signal?.aborted) throw error;
        throw new Error(t('Canal d’essai {repository} illisible : {message} Vérifie le jeton de canal-essai.json, ou reviens aux versions publiques.', { repository: channel.repository, message: (error as Error).message }));
      }
      if (privateRelease && (!pub || compareAppVersions(privateRelease.version, pub.version) > 0)) url = privateRelease.feed;
      else privateRelease = undefined;
    }
  }
  const latest = await readFeed(url, { fetch: get, publicKey: opts.publicKey ?? updatePublicKey(), ...(opts.signal ? { signal: opts.signal } : {}), ...(opts.patience ? { patience: opts.patience } : {}) });
  // Private repository: its files can only be downloaded through the API, with the token (channelFetch).
  // Only the address changes: size and hash stay those of the signed feed.
  if (privateRelease) {
    const viaApi = <A extends UpdateAsset>(asset: A): A => ({ ...asset, url: privateRelease.apiUrls.get(asset.url) ?? asset.url });
    latest.installer = viaApi(latest.installer);
    if (latest.app) latest.app = viaApi(latest.app);
  }
  // A test feed comes only from the test address (CYBERPINBALL_MAJ_URL) or an explicit feed: never from the releases.
  if (isTrialFeed(latest) && !opts.feedUrl && !process.env.CYBERPINBALL_MAJ_URL) throw new Error(t('Flux d’essai reçu hors de l’adresse d’essai : ignoré.'));
  return { status: feedAdvances(latest, compareAppVersions(latest.version, opts.current)) ? 'available' : 'up-to-date', current: opts.current, latest };
}

// ---------- Light update or installer ----------

/**
 * Base of an installed application: cyberpinball.socle field of app\resources\app\package.json
 * (scripts/fabriquer.mjs). Undefined for a version from before the light update, or run
 * from the sources.
 */
export function installedSocle(appDir: string): string | undefined {
  try {
    const socle = JSON.parse(fs.readFileSync(path.join(appDir, 'package.json'), 'utf8')).cyberpinball?.socle;
    return typeof socle === 'string' && socle ? socle : undefined;
  } catch {
    return undefined;
  }
}

export type UpdatePlan =
  /** Light package: same base, only the application changes. */
  | { kind: 'light'; asset: UpdateAsset }
  /** Installer: different base (or feed without a light package). thenLight: it installs a version older than the feed, the light update follows. */
  | { kind: 'installer'; asset: UpdateAsset; installs: string; thenLight: boolean }
  /** Neither: the published installer brings nothing more recent than the installed version. */
  | { kind: 'none'; installs: string };

/** How to go from the installed version (and its base) to the feed's one. */
export function updatePlan(manifest: UpdateManifest, current: string, socle: string | undefined): UpdatePlan {
  if (manifest.app && socle && manifest.app.socle === socle) return { kind: 'light', asset: manifest.app };
  const installs = manifest.installer.version ?? manifest.version;
  if (!feedAdvances(manifest, compareAppVersions(installs, current))) return { kind: 'none', installs };
  return { kind: 'installer', asset: manifest.installer, installs, thenLight: installs !== manifest.version };
}

// ---------- Download ----------

/** Folder of the downloaded installers, in downloads\ of the root folder. */
export function updateDownloadsDir(downloadsDir: string): string {
  return path.join(downloadsDir, 'cyberpinball');
}

/** Local name of the installer: the version it installs is in it, so that two downloads are never confused. */
export function updateInstallerFile(dir: string, manifest: UpdateManifest): string {
  return path.join(dir, `CyberPinball-Setup-${manifest.installer.version ?? manifest.version}.exe`);
}

/** Local name of the light package. */
export function updateAppFile(dir: string, manifest: UpdateManifest): string {
  return path.join(dir, `CyberPinball-application-${manifest.version}.zip`);
}

export async function sha256File(file: string): Promise<string> {
  const hash = createHash('sha256');
  await pipeline(fs.createReadStream(file), hash);
  return hash.digest('hex');
}

/**
 * Downloads the installer described by the manifest, or reuses the one already downloaded
 * if it is intact. A file with the wrong size or hash is deleted, never launched.
 * The old installers of the folder are deleted: only the latest one is used.
 */
export async function downloadUpdate(manifest: UpdateManifest, dir: string, opts: DownloadOptions = {}): Promise<string> {
  return downloadAsset(manifest.installer, updateInstallerFile(dir, manifest), opts);
}

/** Downloads the light package, like the installer: checked, reused if already there, the old ones deleted. */
export async function downloadAppPackage(manifest: UpdateManifest, dir: string, opts: DownloadOptions = {}): Promise<string> {
  if (!manifest.app) throw new Error(t('Flux de mise à jour incomplet : {what}.', { what: t('paquet de l’application illisible') }));
  return downloadAsset(manifest.app, updateAppFile(dir, manifest), opts);
}

export interface DownloadOptions {
  onProgress?: (received: number, total: number) => void;
  signal?: AbortSignal;
  fetch?: typeof fetch;
}

/** Files downloaded by the updates, and their leftovers: only one of each kind is kept. */
const DOWNLOADED = [/^CyberPinball-Setup-.+\.exe(\.part)?$/i, /^CyberPinball-application-.+\.zip(\.part)?$/i];

async function downloadAsset(asset: UpdateAsset, file: string, opts: DownloadOptions): Promise<string> {
  const dir = path.dirname(file);
  fs.mkdirSync(dir, { recursive: true });
  const kind = DOWNLOADED.find((re) => re.test(path.basename(file)));
  for (const old of fs.readdirSync(dir)) {
    if (kind?.test(old) && path.join(dir, old) !== file) fs.rmSync(path.join(dir, old), { force: true });
  }
  if (fs.existsSync(file) && fs.statSync(file).size === asset.size && (await sha256File(file)) === asset.sha256) {
    opts.onProgress?.(asset.size, asset.size);
    return file;
  }

  // Received as ".part", resumed where it stopped after an interruption (resumable.ts).
  const part = `${file}.part`;
  const total = asset.size;
  let got: Awaited<ReturnType<typeof fetchResumable>>;
  try {
    got = await fetchResumable({
      url: asset.url,
      part,
      ...(opts.fetch ? { fetch: opts.fetch } : {}),
      ...(opts.signal ? { signal: opts.signal } : {}),
      size: total,
      hashes: ['sha256'],
      onData: (received) => opts.onProgress?.(received, total),
    });
  } catch (error) {
    const e = error instanceof ResumableError ? error : undefined;
    if (opts.signal?.aborted || e?.reason === 'aborted') {
      fs.rmSync(part, { force: true });
      throw new Error(t('Téléchargement annulé.'));
    }
    if (e?.reason === 'http') {
      fs.rmSync(part, { force: true });
      throw new Error(t('Téléchargement impossible (HTTP {status}) : {url}', { status: e.status ?? 0, url: asset.url }));
    }
    // Interruption: the partial file stays, the next attempt will resume there.
    if (e && !e.kept) fs.rmSync(part, { force: true });
    throw new Error(t('Téléchargement interrompu : {message}', { message: (error as Error).message }));
  }
  const size = got.received;
  const actual = size === total ? got.sha256 : undefined;
  if (actual !== asset.sha256) {
    fs.rmSync(part, { force: true });
    throw new Error(
      size !== total
        ? t('Téléchargement incomplet ({size} octets reçus sur {total}) : fichier supprimé.', { size, total })
        : t('Empreinte SHA-256 du fichier téléchargé incorrecte (attendu {expected}, obtenu {actual}) : fichier supprimé.', { expected: asset.sha256, actual: String(actual) }),
    );
  }
  renameWithRetry(part, file);
  return file;
}

// ---------- Putting the light package in place ----------

/** Folder where the light package is unpacked, next to its download. */
export function stagedAppDir(dir: string, manifest: UpdateManifest): string {
  return path.join(dir, `application-${manifest.version}`);
}

/** Windows tar.exe (bsdtar): it reads and writes zips. Git's one (GNU tar) does not read them. */
export function windowsTar(): string {
  return path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe');
}

/** Time allowed to unpack the light package (about twenty MB, a few seconds usually). */
export const UNPACK_TIMEOUT_MS = 2 * 60_000;

/**
 * Unpacks the light package into `target` (emptied first), then checks that it really contains the
 * feed's version, with the announced base: a package that does not match is erased, never put in place.
 */
export function unpackAppPackage(zip: string, target: string, manifest: UpdateManifest): void {
  fs.rmSync(target, { recursive: true, force: true });
  fs.mkdirSync(target, { recursive: true });
  // Never endless (17/11/2026): a hung tar froze the application without saying anything.
  const run = spawnSync(windowsTar(), ['-x', '-f', zip, '-C', target], { encoding: 'utf8', windowsHide: true, timeout: UNPACK_TIMEOUT_MS });
  let problem: string | undefined;
  if (run.status !== 0) problem = (run.error?.message ?? run.stderr) || `tar ${run.status}`;
  else {
    let pkg: { version?: string; cyberpinball?: { socle?: string } } = {};
    try {
      pkg = JSON.parse(fs.readFileSync(path.join(target, 'package.json'), 'utf8'));
    } catch {
      // No package.json: reported below.
    }
    if (pkg.version !== manifest.version || pkg.cyberpinball?.socle !== manifest.app?.socle) {
      problem = t('il contient la version {version}, pas {expected}', { version: String(pkg.version), expected: manifest.version });
    } else if (!fs.existsSync(path.join(target, 'dist', 'main.js')) || !fs.existsSync(path.join(target, 'renderer', 'frontend.html'))) {
      // The right number, but not the code (0.1.13-essai.1, published incomplete): say it as is.
      problem = t('le code de l’application manque dans le paquet');
    }
  }
  if (problem) {
    fs.rmSync(target, { recursive: true, force: true });
    throw new Error(t('Paquet de l’application inutilisable ({problem}) : rien n’a été remplacé.', { problem: problem.trim() }));
  }
}

/** What app/src/maj-legere.ts does once Cyber Pinball is closed (written as JSON next to the package). */
export interface LightUpdateJob {
  /** Cyber Pinball process to wait for. */
  pid: number;
  /** app\resources\app, to be replaced. */
  appDir: string;
  /** Unpacked package (stagedAppDir). */
  staged: string;
  version: string;
  /** Relaunch: CyberPinball.exe, its previous arguments, its working folder. */
  exe: string;
  args: string[];
  cwd: string;
  /** Write the version in "Programs and Features" (not in a sandbox). */
  registry: boolean;
  /** Log of the operation. */
  log: string;
}

/** Waits for a process to end (up to timeoutMs). True if it ended. */
export async function waitForExit(pid: number, timeoutMs: number): Promise<boolean> {
  const end = Date.now() + timeoutMs;
  for (;;) {
    try {
      process.kill(pid, 0);
    } catch {
      return true;
    }
    if (Date.now() > end) return false;
    await new Promise((r) => setTimeout(r, 200));
  }
}

export interface SwapOptions {
  /** Time during which a held folder is retried (10 s by default); the other waits are multiples of it. */
  retryMs?: number;
  /** Keep <appDir>.precedente: the caller removes it (removePreviousAppSoon) once the new version has shown it runs. */
  keepPrevious?: boolean;
  /** For tests: the folder rename, the wait between two attempts, the waits of repairAppDir. */
  rename?: (from: string, to: string) => void;
  everyMs?: number;
  repairDelaysMs?: readonly number[];
}

/** The application folder could not be put back: the old version stays in <appDir>.precedente, repairAppDir puts it back. */
export class AppFolderMissingError extends Error {
  readonly appMissing = true;
}

/**
 * Replaces `appDir` with `staged`, by renames only: `appDir` is never rewritten in place, so it is
 * never partial, and absent only between two renames made one right after the other.
 *   1. leftovers of an interrupted swap put right (repairAppDir);
 *   2. the unpacked package becomes <appDir>.nouvelle, next to the application (a copy if it is on
 *      another drive): `appDir` is untouched until then;
 *   3. `appDir` becomes <appDir>.precedente (attempts during `retryMs`, as long as a file stays
 *      held), then <appDir>.nouvelle takes its place;
 *   4. the old one is deleted, unless `keepPrevious`.
 * On error `appDir` is back as it was (the old one is renamed back, with long attempts); if even
 * that fails, AppFolderMissingError, and the next repairAppDir puts the old version back.
 * Returns false if the old one is still there (a file held by a Chromium process that is finishing
 * closing, or `keepPrevious`): the update is done anyway, removePreviousApp removes it at a startup.
 */
export async function swapAppDir(appDir: string, staged: string, opts: SwapOptions = {}): Promise<boolean> {
  if (!fs.existsSync(path.join(staged, 'package.json'))) throw new Error(t('Paquet de l’application introuvable : {dir}', { dir: staged }));
  const previous = `${appDir}${APP_PREVIOUS_SUFFIX}`;
  const fresh = `${appDir}${APP_FRESH_SUFFIX}`;
  const retryMs = opts.retryMs ?? 10_000;
  const move = (from: string, to: string, untilMs: number) => renameUntil(from, to, { untilMs, everyMs: opts.everyMs ?? 250, ...(opts.rename && { rename: opts.rename }) });
  const used = (message: string) => new Error(t('{dir} reste utilisé : rien n’a été remplacé ({message}).', { dir: appDir, message }));

  repairAppDir(appDir, { ...(opts.rename && { rename: opts.rename }), ...(opts.repairDelaysMs && { delaysMs: opts.repairDelaysMs }) });
  await removePreviousAppSoon(appDir, { retryMs: 5_000 });
  if (fs.existsSync(previous)) throw used(t('l’ancienne version est encore tenue'));
  fs.rmSync(fresh, { recursive: true, force: true });

  let copied = false;
  try {
    await move(staged, fresh, retryMs * 2);
  } catch {
    // Another drive (EXDEV), or the unpacked folder held (antivirus): copy it, the package stays as it is.
    try {
      copyTree(staged, fresh);
      copied = true;
    } catch (error) {
      fs.rmSync(fresh, { recursive: true, force: true });
      throw error;
    }
  }
  /** The new version goes back where it came from: nothing has changed. */
  const giveBack = () => {
    try {
      if (copied) fs.rmSync(fresh, { recursive: true, force: true });
      else renameWithRetry(fresh, staged, { delaysMs: [], ...(opts.rename && { rename: opts.rename }) });
    } catch {
      // Left aside: erased by the next repairAppDir.
    }
  };

  try {
    await move(appDir, previous, retryMs);
  } catch (error) {
    giveBack();
    throw used((error as Error).message);
  }
  try {
    await move(fresh, appDir, retryMs * 1.5);
  } catch (error) {
    try {
      await move(previous, appDir, retryMs * 6);
    } catch (restoreError) {
      throw new AppFolderMissingError(t('{dir} n’a pu être remplacé ni remis en place ({message}) : l’ancienne version est dans {previous}.', { dir: appDir, message: (restoreError as Error).message, previous }));
    }
    giveBack();
    throw error;
  }
  if (copied) fs.rmSync(staged, { recursive: true, force: true });
  if (opts.keepPrevious) return !fs.existsSync(previous);
  return removePreviousAppSoon(appDir, { retryMs: 5_000 });
}

/**
 * The new version does not run: puts the old one (<appDir>.precedente) back in the place of
 * `appDir`, the new one going aside (<appDir>.cassee) and being erased. False if there is no whole
 * old version to put back. Throws if a folder stays held: nothing is lost, repairAppDir finishes.
 */
export async function rollbackAppDir(appDir: string, opts: { retryMs?: number; rename?: (from: string, to: string) => void; everyMs?: number } = {}): Promise<boolean> {
  const previous = `${appDir}${APP_PREVIOUS_SUFFIX}`;
  const broken = `${appDir}${APP_BROKEN_SUFFIX}`;
  if (!isAppFolder(previous)) return false;
  const retryMs = opts.retryMs ?? 30_000;
  const move = (from: string, to: string) => renameUntil(from, to, { untilMs: retryMs, everyMs: opts.everyMs ?? 250, ...(opts.rename && { rename: opts.rename }) });
  fs.rmSync(broken, { recursive: true, force: true });
  if (fs.existsSync(appDir)) await move(appDir, broken);
  try {
    await move(previous, appDir);
  } catch (error) {
    // Nothing is left in place: the new one (even broken) is better than no application.
    if (!fs.existsSync(appDir)) await move(broken, appDir).catch(() => undefined);
    throw error;
  }
  try {
    fs.rmSync(broken, { recursive: true, force: true });
  } catch {
    // Erased by the next repairAppDir.
  }
  return true;
}

/**
 * Removes <appDir>.precedente, a leftover of a light update, in one attempt: never blocks.
 * (fs.rmSync's maxRetries waits retryDelay × attempt number, synchronously: 20 × 250 ms made
 * 52 s, the front-end frozen at every startup while the folder stayed held, 25/11/2026.)
 * True if nothing is left of it; never an error.
 */
export function removePreviousApp(appDir: string): boolean {
  const previous = `${appDir}.precedente`;
  try {
    fs.rmSync(previous, { recursive: true, force: true });
  } catch {
    // Removed at the next startup, or at the next update.
  }
  return !fs.existsSync(previous);
}

/**
 * Removes <appDir>.precedente without blocking the process: new attempts every `delayMs`
 * for `retryMs` while a file stays held. True if nothing is left of it; never an error.
 */
export async function removePreviousAppSoon(appDir: string, opts: { retryMs?: number; delayMs?: number } = {}): Promise<boolean> {
  const previous = `${appDir}.precedente`;
  const end = Date.now() + (opts.retryMs ?? 5_000);
  for (;;) {
    try {
      await fs.promises.rm(previous, { recursive: true, force: true });
    } catch {
      // Still held: new attempt below.
    }
    if (!fs.existsSync(previous)) return true;
    if (Date.now() >= end) return false;
    await new Promise((r) => setTimeout(r, opts.delayMs ?? 250));
  }
}

/** An update was launched and its outcome not yet read at startup (takeUpdateOutcome). */
export function updatePending(dataDir: string): boolean {
  return fs.existsSync(path.join(dataDir, UPDATE_PENDING_FILE));
}

// ---------- Installation ----------

/**
 * Arguments of the installer for an update: /MAJ (waits for Cyber Pinball to close, keeps the
 * shortcuts, relaunches the application), /D= the root folder last.
 * Off-screen (tests), it is also silent: no window opens.
 */
export function updateInstallerArguments(root: string, opts: { silent?: boolean } = {}): string[] {
  return ['/MAJ', ...(opts.silent ? ['/S'] : []), `/D=${root}`];
}

/** Command line of the relaunch (CYBERPINBALL_MAJ_ARGS): the application's arguments, in quotes if needed. */
export function relaunchArguments(args: string[]): string {
  return args.map((a) => (/[\s"]/.test(a) ? `"${a.replace(/"/g, '\\"')}"` : a)).join(' ');
}

export interface PendingUpdate {
  from: string;
  /** Version expected at restart (the one set by the installer or the light package). */
  to: string;
  /** Date the installer was launched or the package put in place (ISO 8601). */
  started: string;
  /** Installer launched, or light package put in place. */
  installer: string;
  /** Light update only: the helper's log (maj-legere.txt), one ISO date at the start of each line. */
  log?: string;
}

export function recordPendingUpdate(dataDir: string, pending: PendingUpdate): void {
  fs.mkdirSync(dataDir, { recursive: true });
  writeFileAtomic(path.join(dataDir, UPDATE_PENDING_FILE), `${JSON.stringify(pending, null, 2)}\n`);
}

export type UpdateOutcome =
  | { kind: 'installed'; from: string; to: string }
  /** The installer did not succeed: the old version is still there. */
  | { kind: 'failed'; from: string; to: string; current: string; started?: string; log?: string };

/**
 * A light update that never reached its helper: `log` is the helper's log, `started` the date the
 * update was launched. The helper writes a line (dated at least `started`) as soon as it runs, so no
 * such line means the application was closed before launching it (24/11/2026: killed by the stop of
 * the Start watcher, which it was a child of). Without a `log` (full installer), unknown: false.
 */
export function lightUpdateInterrupted(outcome: { started?: string; log?: string }): boolean {
  if (!outcome.log || !outcome.started) return false;
  const since = Date.parse(outcome.started);
  if (!Number.isFinite(since)) return false;
  let text = '';
  try {
    text = fs.readFileSync(outcome.log, 'utf8');
  } catch {
    return true;
  }
  return !text.split(/\r?\n/).some((line) => {
    const at = Date.parse(line.slice(0, 24));
    return Number.isFinite(at) && at >= since;
  });
}

/**
 * At startup: had an update been launched? Reads and erases the tracking, and says whether
 * the expected version is running. A version more recent than the previous one also counts as
 * installed: a version from before the light update recorded the feed's version, whereas
 * the installer of a quick publication sets the one of the last full publication.
 * Unreadable tracking is erased silently.
 */
export function takeUpdateOutcome(dataDir: string, current: string): UpdateOutcome | undefined {
  const file = path.join(dataDir, UPDATE_PENDING_FILE);
  if (!fs.existsSync(file)) return undefined;
  let pending: PendingUpdate | undefined;
  try {
    pending = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^﻿/, ''));
  } catch {
    pending = undefined;
  }
  fs.rmSync(file, { force: true });
  if (!pending || typeof pending.to !== 'string' || typeof pending.from !== 'string') return undefined;
  if (current === pending.to) return { kind: 'installed', from: pending.from, to: pending.to };
  const newer = isVersion(current) && isVersion(pending.from) && compareAppVersions(current, pending.from) > 0;
  return newer
    ? { kind: 'installed', from: pending.from, to: current }
    : { kind: 'failed', from: pending.from, to: pending.to, current, started: pending.started, log: pending.log };
}

/** 111 Mio, 2,4 Mio (111 MiB, 2.4 MiB). */
export function formatMebibytes(bytes: number): string {
  const value = bytes / 1024 ** 2;
  return t('{size} Mio', { size: formatNumber(value, { maximumFractionDigits: value < 10 ? 1 : 0 }) });
}
