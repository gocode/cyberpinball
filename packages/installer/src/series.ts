// La « porte qui s'adapte » : un composant publié sur GitHub décrit une série de versions, pas seulement une adresse.
//
// Les auteurs de VPX retirent ou remplacent leurs préversions (12/12/2026 : 10.8.1-5436 et 10.9.0-7267 en HTTP 404,
// la release de la 7267 vidée de ses fichiers, remplacée par la 7328 sous un autre nom de fichier). Une adresse
// figée dans le manifeste meurt donc tôt ou tard. Quand l'adresse connue et la copie de secours (mirrors.ts) ne
// donnent rien, le téléchargement (download.ts) interroge l'API de GitHub : la release la plus récente de la série
// qui a le bon fichier, et l'empreinte SHA-256 que GitHub publie pour ce fichier (champ `digest`).
//
// Garde-fous :
// - jamais d'installation sans empreinte : un fichier sans `digest` « sha256:… » est ignoré ;
// - le fichier doit venir de github.com/<dépôt>/releases/download/ ;
// - la série borne la recherche (motif de tag et version minimale) : une 10.9 ne devient jamais une 10.10 ;
// - API limitée (60 requêtes par heure sans jeton, HTTP 403/429) : réponse gardée dans downloads/ et reprise
//   quand GitHub refuse, sinon message qui dit à quelle heure réessayer ;
// - rien n'est cherché tant que l'adresse connue fonctionne : la porte ne change jamais une version qui marche.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { formatTime, readJsonFile, t, writeFileAtomic } from '@cyberpinball/core';
import type { Component, ComponentSeries } from './manifest';

/** Nom du fichier de réponses gardées, dans downloads/ (un point devant : jamais pris pour une archive). */
export const SERIES_CACHE_FILE = '.series-cache.json';
/** Une réponse gardée plus récente que cela ne redemande rien à GitHub. */
export const SERIES_CACHE_FRESH_MS = 60 * 60 * 1000;
/** Candidats essayés au plus, du plus récent au plus ancien. */
export const SERIES_MAX_CANDIDATES = 3;

/** Ce que l'API de GitHub rend d'une release, réduit à ce que la porte lit. */
export interface SeriesRelease {
  tag_name: string;
  html_url?: string;
  draft?: boolean;
  published_at?: string | null;
  assets?: { name: string; size: number; state?: string; digest?: string | null; browser_download_url: string }[];
}

export type SeriesFailure = 'rate-limit' | 'http' | 'network' | 'none';

/** Pourquoi la porte n'a rien trouvé : le texte est dit au joueur, `reason` sert aux tests. */
export class SeriesError extends Error {
  constructor(
    message: string,
    readonly reason: SeriesFailure,
    readonly resetAt?: number,
  ) {
    super(message);
    this.name = 'SeriesError';
  }
}

/** Compare deux versions « 10.9.0-7328 » nombre à nombre (séparateurs « . » et « - »). */
export function compareSeriesVersions(a: string, b: string): number {
  const pa = a.split(/[.-]/).map(Number);
  const pb = b.split(/[.-]/).map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return d < 0 ? -1 : 1;
  }
  return 0;
}

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Les candidats d'une série dans une liste de releases, du plus récent au plus ancien : chacun est le composant du
 * manifeste dont la version, l'adresse, l'empreinte et la taille viennent de la release. `files` (tailles des
 * fichiers de l'archive d'origine) n'a pas de sens pour une autre construction : il est retiré.
 */
export function seriesCandidates(component: Component, releases: SeriesRelease[]): Component[] {
  const series = component.series;
  if (!series) return [];
  const tagRe = new RegExp(series.tagPattern);
  const download = `https://github.com/${series.repo}/releases/download/`;
  const found: Component[] = [];
  for (const release of releases) {
    if (release.draft) continue;
    const version = tagRe.exec(release.tag_name)?.groups?.version;
    if (!version || compareSeriesVersions(version, series.minVersion) < 0) continue;
    const assetRe = new RegExp(series.assetPattern.replaceAll('{version}', escapeRegExp(version)));
    const asset = release.assets?.find((a) => assetRe.test(a.name) && (a.state ?? 'uploaded') === 'uploaded' && a.browser_download_url.startsWith(download));
    const sha256 = /^sha256:([0-9a-f]{64})$/i.exec(asset?.digest ?? '')?.[1]?.toLowerCase();
    if (!asset || !sha256 || !(asset.size > 0)) continue;
    const commit = /-([0-9a-f]{7,40})$/i.exec(release.tag_name)?.[1];
    const { files: _files, ...rest } = component;
    found.push({
      ...rest,
      version,
      url: asset.browser_download_url,
      sha256,
      size: asset.size,
      ...(release.html_url && { homepage: release.html_url }),
      ...(commit && { sourceCommit: commit, source: `https://github.com/${series.repo}/tree/${commit}` }),
      resolvedFrom: component.version,
    });
  }
  return found.sort((a, b) => compareSeriesVersions(b.version, a.version));
}

interface SeriesCache {
  [repo: string]: { fetchedAt: number; releases: SeriesRelease[] } | undefined;
}

function readCache(file: string | undefined): SeriesCache {
  if (!file || !fs.existsSync(file)) return {};
  try {
    const raw = readJsonFile(file) as unknown;
    return raw && typeof raw === 'object' ? (raw as SeriesCache) : {};
  } catch {
    return {};
  }
}

export interface ResolveOptions {
  fetchImpl?: typeof fetch;
  /** Fichier où garder la réponse de GitHub (SERIES_CACHE_FILE dans downloads/). */
  cacheFile?: string;
  now?: () => number;
  /** Jeton GitHub : seulement pour les contrôles de développement (5 000 requêtes par heure au lieu de 60). */
  token?: string;
}

function rateLimited(response: Response): boolean {
  return (response.status === 403 || response.status === 429) && (response.headers.get('x-ratelimit-remaining') === '0' || response.headers.has('retry-after') || response.status === 429);
}

/** L'heure où GitHub rouvre l'API, à la façon du système, pour le message. */
function hourOf(epochSeconds: number): string {
  return formatTime(epochSeconds * 1000);
}

/** Les releases du dépôt de la série : réponse gardée récente, sinon GitHub, sinon la dernière réponse gardée. */
export async function fetchSeriesReleases(series: ComponentSeries, opts: ResolveOptions = {}): Promise<SeriesRelease[]> {
  const now = opts.now ?? Date.now;
  const cache = readCache(opts.cacheFile);
  const kept = cache[series.repo];
  if (kept && now() - kept.fetchedAt >= 0 && now() - kept.fetchedAt < SERIES_CACHE_FRESH_MS) return kept.releases;

  const fail = (error: SeriesError): SeriesRelease[] => {
    if (kept) return kept.releases;
    throw error;
  };
  let response: Response;
  try {
    response = await (opts.fetchImpl ?? fetch)(`https://api.github.com/repos/${series.repo}/releases?per_page=30`, {
      headers: { accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', 'user-agent': 'CyberPinball', ...(opts.token && { authorization: `Bearer ${opts.token}` }) },
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    return fail(new SeriesError(t('GitHub est injoignable : vérifie ta connexion à Internet.'), 'network'));
  }
  if (rateLimited(response)) {
    const reset = Number(response.headers.get('x-ratelimit-reset'));
    return fail(
      new SeriesError(
        reset > 0 ? t('GitHub limite les recherches de version pour le moment : réessaie après {hour}.', { hour: hourOf(reset) }) : t('GitHub limite les recherches de version pour le moment : réessaie dans une heure.'),
        'rate-limit',
        reset > 0 ? reset : undefined,
      ),
    );
  }
  if (!response.ok) return fail(new SeriesError(t('GitHub ne donne pas la liste des versions (HTTP {status}).', { status: response.status }), 'http'));
  let releases: SeriesRelease[];
  try {
    const json = (await response.json()) as unknown;
    if (!Array.isArray(json)) throw new Error('liste attendue');
    releases = json.map((r: SeriesRelease) => ({
      tag_name: String(r.tag_name),
      html_url: r.html_url,
      draft: r.draft,
      published_at: r.published_at,
      assets: (r.assets ?? []).map((a) => ({ name: a.name, size: a.size, state: a.state, digest: a.digest, browser_download_url: a.browser_download_url })),
    }));
  } catch {
    return fail(new SeriesError(t('GitHub ne donne pas la liste des versions (réponse illisible).'), 'http'));
  }
  if (opts.cacheFile) {
    try {
      writeFileAtomic(opts.cacheFile, JSON.stringify({ ...cache, [series.repo]: { fetchedAt: now(), releases } }) + '\n');
    } catch {
      // Le cache n'est qu'un confort : un disque en lecture seule ne doit pas empêcher d'installer.
    }
  }
  return releases;
}

/**
 * La porte : les candidats de la série du composant (jusqu'à SERIES_MAX_CANDIDATES, du plus récent au plus
 * ancien). Lève SeriesError sans candidat : GitHub refuse, ou la série n'a plus de fichier avec empreinte.
 */
export async function resolveSeries(component: Component, opts: ResolveOptions = {}): Promise<Component[]> {
  if (!component.series) throw new SeriesError(t('{name} n’a pas de série de versions de secours.', { name: component.name }), 'none');
  const releases = await fetchSeriesReleases(component.series, opts);
  const candidates = seriesCandidates(component, releases).slice(0, SERIES_MAX_CANDIDATES);
  if (!candidates.length) throw new SeriesError(t('Aucune version de {name} avec empreinte vérifiable n’est en ligne pour le moment.', { name: component.name }), 'none');
  return candidates;
}

/** Dossier de downloads/ → fichier des réponses gardées. */
export const seriesCacheFile = (downloadsDir: string): string => path.join(downloadsDir, SERIES_CACHE_FILE);
