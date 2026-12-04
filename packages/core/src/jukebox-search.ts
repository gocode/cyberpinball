// « Chercher sur YouTube » dans le Juke-box : la recherche est faite par yt-dlp, avec les cookies du
// compte quand il est connecté (youtube-account.ts), sans page web ni compte à rouvrir. Ce module ne
// fait rien sur le réseau : il compose les arguments et comprend le JSON de `--flat-playlist -J`.
// L'écran est dans app/src/jukebox-search.ts.

import { t } from './i18n';
import { isYoutubeId, type UnavailableReason, unavailableText } from './jukebox';
import { entryUnavailable } from './jukebox-youtube';
import { youtubePlaylistSearchUrl } from './youtube-account';
import { ytdlpErrorText } from './ytdlp';

/** Ce qu'on cherche : des morceaux (vidéos) ou des playlists, un appel de yt-dlp chacun. */
export type SearchKind = 'tracks' | 'lists';

/** Plafond des résultats d'une recherche. */
export const SEARCH_LIMIT: Record<SearchKind, number> = { tracks: 20, lists: 15 };

/** Le texte tapé, sur une ligne. */
export function cleanSearchQuery(query: string): string {
  return query.replace(/\s+/g, ' ').trim().slice(0, 200);
}

/**
 * Arguments de yt-dlp pour une recherche, sans rien télécharger : morceaux par `ytsearchN:`,
 * playlists par la page de résultats de YouTube filtrée sur « Playlists ». `cookies` : fichier des
 * cookies du compte (résultats du compte), effacé par l'appelant après l'appel.
 */
export function searchArgs(query: string, kind: SearchKind, node?: string, cookies?: string): string[] {
  const q = cleanSearchQuery(query);
  const limit = SEARCH_LIMIT[kind];
  return [
    '--ignore-config',
    '--no-update',
    '--no-colors',
    '--flat-playlist',
    '-J',
    '--playlist-end',
    String(limit),
    ...(node ? ['--no-js-runtimes', '--js-runtimes', `node:${node}`] : []),
    ...(cookies ? ['--cookies', cookies] : []),
    '--',
    kind === 'tracks' ? `ytsearch${limit}:${q}` : youtubePlaylistSearchUrl(q),
  ];
}

export interface SearchTrack {
  id: string;
  /** Adresse canonique de la vidéo. */
  url: string;
  title: string;
  duration?: number;
  channel?: string;
  /** Indisponible (direct, réservée aux abonnés…) : montrée avec sa raison, jamais importée. */
  unavailable?: UnavailableReason;
  detail?: string;
}

export interface SearchList {
  list: string;
  url: string;
  title: string;
  channel?: string;
  count?: number;
  /** Vidéo dont la miniature illustre la playlist. */
  thumbId?: string;
}

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : undefined);
const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined);

function entriesOf(json: unknown): Record<string, unknown>[] | undefined {
  if (!json || typeof json !== 'object') return undefined;
  const list = (json as Record<string, unknown>).entries;
  if (!Array.isArray(list)) return undefined;
  return (list as unknown[]).filter((e): e is Record<string, unknown> => !!e && typeof e === 'object');
}

function urlOf(e: Record<string, unknown>): URL | undefined {
  const raw = text(e.url) ?? text(e.webpage_url);
  if (!raw) return undefined;
  try {
    return new URL(raw);
  } catch {
    return undefined;
  }
}

/** Les morceaux d'une recherche : les vidéos seulement (ni chaînes ni playlists), sans doublon. */
export function parseSearchTracks(json: unknown): SearchTrack[] | undefined {
  const entries = entriesOf(json);
  if (!entries) return undefined;
  const seen = new Set<string>();
  const out: SearchTrack[] = [];
  for (const e of entries) {
    const id = text(e.id);
    // Une chaîne ou une playlist glissée dans les résultats : un autre extracteur de yt-dlp.
    if (!isYoutubeId(id) || seen.has(id) || e.ie_key === 'YoutubeTab') continue;
    const url = urlOf(e);
    if (url && /^\/(channel|c|user|playlist|@)/.test(url.pathname)) continue;
    seen.add(id);
    const unavailable = entryUnavailable(e);
    const duration = num(e.duration);
    const channel = text(e.channel) ?? text(e.uploader);
    out.push({
      id,
      url: `https://www.youtube.com/watch?v=${id}`,
      title: text(e.title) ?? id,
      ...(duration !== undefined ? { duration } : {}),
      ...(channel ? { channel } : {}),
      ...(unavailable ? { unavailable, detail: unavailableText(unavailable) } : {}),
    });
    if (out.length >= SEARCH_LIMIT.tracks) break;
  }
  return out;
}

/** La vidéo d'une adresse de miniature (i.ytimg.com/vi/<id>/…). */
function thumbVideo(e: Record<string, unknown>): string | undefined {
  const list = Array.isArray(e.thumbnails) ? (e.thumbnails as { url?: unknown }[]) : [];
  for (const raw of [e.thumbnail, ...list.map((x) => x?.url)]) {
    const m = /\/vi(?:_webp)?\/([A-Za-z0-9_-]{11})\//.exec(typeof raw === 'string' ? raw : '');
    if (m) return m[1];
  }
  return undefined;
}

/** Les playlists d'une recherche : toute entrée dont l'adresse porte `list=`, sans doublon. */
export function parseSearchLists(json: unknown): SearchList[] | undefined {
  const entries = entriesOf(json);
  if (!entries) return undefined;
  const seen = new Set<string>();
  const out: SearchList[] = [];
  for (const e of entries) {
    const list = urlOf(e)?.searchParams.get('list');
    if (!list || !/^[A-Za-z0-9_-]{2,64}$/.test(list) || seen.has(list)) continue;
    seen.add(list);
    const channel = text(e.channel) ?? text(e.uploader);
    const count = num(e.playlist_count) ?? num(e.video_count);
    const thumbId = thumbVideo(e);
    out.push({
      list,
      url: `https://www.youtube.com/playlist?list=${list}`,
      title: text(e.title) ?? list,
      ...(channel ? { channel } : {}),
      ...(count !== undefined ? { count } : {}),
      ...(thumbId ? { thumbId } : {}),
    });
    if (out.length >= SEARCH_LIMIT.lists) break;
  }
  return out;
}

export type SearchResults<K extends SearchKind> = K extends 'tracks' ? SearchTrack[] : SearchList[];

/** Ce que yt-dlp a répondu : les résultats, ou la raison de l'échec en clair. */
export function readSearch<K extends SearchKind>(kind: K, stdout: string, lines: readonly string[]): { ok: true; found: SearchResults<K> } | { ok: false; reason: string } {
  let json: unknown;
  try {
    json = JSON.parse(stdout);
  } catch {
    json = undefined;
  }
  const found = kind === 'tracks' ? parseSearchTracks(json) : parseSearchLists(json);
  const error = lines.find((l) => /^ERROR:/.test(l));
  if (found && (found.length || !error)) return { ok: true, found: found as SearchResults<K> };
  return { ok: false, reason: error ? ytdlpErrorText(error.replace(/^ERROR:\s*/, '')) : t('Réponse de yt-dlp illisible') };
}
