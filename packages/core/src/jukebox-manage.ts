// Juke-box, étape 4 : la gestion des playlists et l'import (Menu système > Juke-box). Ce module ne
// dessine rien : il dit ce que les écrans montrent (app/src/jukebox-menu.ts).
// - Le lien collé (téléphone, Ctrl+V, fenêtre « Récupérer ») : une playlist YouTube, ou une vidéo
//   seule, qu'on ajoute comme une playlist d'un morceau (par défaut dans « Mes morceaux »). Un lien
//   qui porte les deux demande lequel ; il n'importe jamais la playlist sans ce choix.
// - Ce qui empêche une fonction (pas installé, hors ligne, yt-dlp absent sans réseau pour
//   l'installer, disque plein) : la fonction reste visible, grisée avec cette raison.
// - Les textes des cartes de playlist (morceaux, durée, place, sources, dernière synchro) et de
//   l'import (retenus, taille selon la qualité, sautés).
// Maquettes de la gestion et de l'import validées le 09/11/2026.

import { formatSize } from './fileops';
import { formatDateTime, formatList, t, tn } from './i18n';
import {
  createPlaylist,
  findPlaylist,
  formatTotalTime,
  isYoutubeId,
  type JukeboxPlaylist,
  type JukeboxQuality,
  type JukeboxStore,
  type LibrarySong,
  type PlaylistUsage,
  type TrackSource,
} from './jukebox';
import {
  applyPlaylistImport,
  cleanLinkText,
  estimateSongBytes,
  isPlaylistId,
  parsePlaylistLink,
  type EntryDetail,
  type ImportRequest,
  type ImportSummary,
  type ImportTarget,
  type PlaylistAnalysis,
  type PlaylistLink,
} from './jukebox-youtube';

// ---------------------------------------------------------------------------
// Le lien

/**
 * Ce qu'un lien collé désigne : une playlist, une vidéo (`list` : le lien la montre dans une playlist,
 * on demandera laquelle des deux importer), ou pourquoi il est refusé.
 */
export type JukeboxLink = { kind: 'playlist'; link: PlaylistLink } | { kind: 'video'; id: string; url: string; list?: PlaylistLink } | { refused: string };

/**
 * Un lien qui désigne une vidéo (youtube.com/watch?v=…, youtu.be/…, /shorts/…, /embed/…, /live/…,
 * music.youtube.com) est une vidéo, même ouverte dans une playlist : la playlist n'est que proposée
 * (`list`), et un Mix (liste « RD… ») ne l'est pas. Sans vidéo : la playlist (parsePlaylistLink). Un
 * identifiant tapé seul vaut aussi : celui d'une playlist (PL…, OLAK5uy_…, RD…), ou les 11
 * caractères d'une vidéo ; l'un tapé derrière le préfixe de l'autre est reconnu.
 */
export function parseJukeboxLink(text: string): JukeboxLink {
  const playlist = parsePlaylistLink(text);
  const raw = cleanLinkText(text);
  // Quand aucune vidéo n'est désignée : la playlist du lien, ou le refus.
  const whole = (): JukeboxLink => ('refused' in playlist ? playlist : { kind: 'playlist', link: playlist });
  if (isPlaylistId(raw)) return whole();
  if (isYoutubeId(raw)) return videoLink(raw);
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    return whole();
  }
  const host = url.hostname.toLowerCase().replace(/^(www|m|music)\./, '');
  const parts = url.pathname.split('/').filter(Boolean);
  const v = url.searchParams.get('v');
  let id: string | null | undefined;
  if (host === 'youtu.be') id = parts[0];
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    // « embed/videoseries » : le lecteur intégré d'une playlist, pas une vidéo (11 lettres pourtant).
    id = v ?? (['shorts', 'embed', 'live', 'v'].includes(parts[0] ?? '') && parts[1] !== 'videoseries' ? parts[1] : undefined);
  } else return whole();
  if (isYoutubeId(id)) return videoLink(id, 'refused' in playlist || playlist.mix ? undefined : playlist);
  if (!('refused' in playlist)) return whole();
  // Un identifiant tapé derrière le mauvais préfixe : une vidéo après « playlist?list= », une playlist après « watch?v= ».
  const list = url.searchParams.get('list');
  if (!id && isYoutubeId(list)) return videoLink(list);
  if (v && isPlaylistId(v)) {
    const typed = parsePlaylistLink(v);
    if (!('refused' in typed)) return { kind: 'playlist', link: typed };
  }
  return whole();
}

function videoLink(id: string, list?: PlaylistLink): JukeboxLink {
  return { kind: 'video', id, url: `https://www.youtube.com/watch?v=${id}`, ...(list ? { list } : {}) };
}

/** Une ligne du choix proposé pour un lien qui porte une vidéo et une playlist ; `link` : ce qu'on importe alors. */
export interface LinkChoice {
  key: 'one' | 'all';
  label: string;
  detail: string;
  link: string;
}

/** « Ce morceau seul » (d'abord) ou « Toute la playlist » ; undefined : le lien ne désigne qu'une chose. */
export function linkChoices(text: string): LinkChoice[] | undefined {
  const parsed = parseJukeboxLink(text);
  if ('refused' in parsed || parsed.kind !== 'video' || !parsed.list) return undefined;
  return [
    { key: 'one', label: t('Ce morceau seul'), detail: t('La vidéo du lien, et rien d’autre'), link: parsed.url },
    { key: 'all', label: t('Toute la playlist'), detail: t('La playlist du lien : tu choisis ensuite les morceaux'), link: parsed.list.url },
  ];
}

/**
 * Clavier à l'écran : le champ du lien commence par l'adresse d'une playlist (ou d'une vidéo, par la
 * bascule « Playlist / Vidéo ») ; on ne tape que l'identifiant.
 */
export const JUKEBOX_LINK_PREFIXES = {
  playlist: 'https://www.youtube.com/playlist?list=',
  video: 'https://www.youtube.com/watch?v=',
} as const;

/**
 * Une adresse entière, tapée ou collée : elle a un protocole (https://…) ou commence par un nom de
 * domaine (www.…, youtu.be/…). Un identifiant n'a jamais de point.
 */
export function isFullAddress(text: string): boolean {
  const v = text.trim();
  return /^[a-z][a-z0-9+.-]*:\/\//i.test(v) || /^[\w-]+(\.[\w-]+)+(\/|\?|$)/.test(v);
}

/**
 * Le texte d'un champ à préfixe fixe (clavier à l'écran) : le préfixe suivi de ce qui est tapé ;
 * une adresse entière, tapée ou collée, est prise seule (pas de préfixe en double) ; rien de tapé :
 * rien.
 */
export function prefixedText(prefix: string | undefined, typed: string): string {
  const v = typed.trim();
  if (!v || !prefix || isFullAddress(v)) return v;
  return prefix + v;
}

/** Une vidéo seule, comme une playlist d'un morceau (seconde lecture de yt-dlp : `detail`). */
export function videoAnalysis(id: string, detail: EntryDetail | undefined): PlaylistAnalysis {
  const url = `https://www.youtube.com/watch?v=${id}`;
  const base = { link: { list: '', url, mix: false }, capped: false };
  if (detail && 'unavailable' in detail) return { ...base, title: detail.detail, entries: [{ id, title: detail.detail, unavailable: detail.unavailable, detail: detail.detail, thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg` }] };
  const title = detail?.title ?? id;
  return {
    ...base,
    title,
    ...(detail?.channel ? { channel: detail.channel } : {}),
    entries: [
      {
        id,
        title,
        ...(detail?.duration !== undefined ? { duration: detail.duration } : {}),
        ...(detail?.channel ? { channel: detail.channel } : {}),
        thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
        ...(detail?.tags?.artist ? { artist: detail.tags.artist } : {}),
        ...(detail?.tags?.album ? { album: detail.tags.album } : {}),
        ...(detail?.tags?.track ? { track: detail.tags.track } : {}),
      },
    ],
  };
}

/** L'analyse vient d'une vidéo seule (pas de liste à resynchroniser). */
export const isVideoAnalysis = (analysis: Pick<PlaylistAnalysis, 'link'>): boolean => !analysis.link.list;

/** Noms donnés à la playlist des morceaux seuls avant son repère : elle est reprise, pas doublée. */
const FORMER_SINGLES_NAMES = ['mes morceaux', 'my songs', 'my tracks']; // i18n-ignore : noms déjà écrits dans des bibliothèques

/** La playlist des morceaux ajoutés un par un : son repère d'abord (elle peut être renommée). */
export function singlesPlaylist(store: Pick<JukeboxStore, 'playlists'>): JukeboxPlaylist | undefined {
  return store.playlists.find((p) => p.singles) ?? store.playlists.find((p) => !p.youtube && FORMER_SINGLES_NAMES.includes(p.name.toLowerCase()));
}

const markSingles = (store: JukeboxStore, id: string): JukeboxStore => ({ ...store, playlists: store.playlists.map((p) => (p.id === id ? { ...p, singles: true } : p)) });

/**
 * Importe ce que l'écran d'import a retenu. Une vidéo seule versée dans une nouvelle playlist ne la
 * rattache à aucune liste YouTube : rien à resynchroniser. La playlist des morceaux seuls
 * (`singles`) est créée au premier ajout, puis réutilisée.
 */
export function importAnalysis(store: JukeboxStore, req: ImportRequest): ReturnType<typeof applyPlaylistImport> {
  if (!isVideoAnalysis(req.analysis)) return applyPlaylistImport(store, req);
  const { singles } = req.target;
  const existing = 'playlist' in req.target ? req.target.playlist : singles ? singlesPlaylist(store)?.id : undefined;
  if (existing) return applyPlaylistImport(singles ? markSingles(store, existing) : store, { ...req, target: { playlist: existing } });
  const created = createPlaylist(store, (req.target as { name: string }).name, req.now, { quality: req.quality ?? '1080p', ...(singles ? { singles } : {}) });
  if (!created.ok) return created;
  return applyPlaylistImport(created.store, { ...req, target: { playlist: created.playlist.id } });
}

// ---------------------------------------------------------------------------
// Ce qui est possible

/** Ce dont dépendent les fonctions de la gestion. */
export interface JukeboxAbility {
  /** Cyber Pinball est installé (une racine, donc une bibliothèque). */
  installed: boolean;
  /** Le réseau répond. */
  online: boolean;
  /** yt-dlp est déjà là (sinon la première demande l'installe, réseau requis). */
  ytdlp: boolean;
  /** Espace libre du disque de la bibliothèque ; undefined : inconnu. */
  free?: number;
  /** YouTube fermé à ce profil (Enfant) : la raison affichée ; undefined : ouvert. */
  closed?: string;
}

/** Marge laissée sur le disque après un téléchargement : en dessous, il est refusé. */
export const JUKEBOX_DISK_MARGIN = 2 * 1024 ** 3;

/** Pourquoi YouTube n'est pas joignable (analyser, importer, resynchroniser) ; undefined : il l'est. */
export function youtubeBlocker(a: JukeboxAbility): string | undefined {
  if (a.closed) return a.closed;
  if (!a.installed) return t('Cyber Pinball n’est pas installé');
  if (!a.online) return a.ytdlp ? t('Hors ligne : YouTube injoignable') : t('Hors ligne : yt-dlp n’est pas installé et ne peut pas être téléchargé');
  return undefined;
}

/** Pourquoi on ne peut pas télécharger `bytes` sur la borne ; undefined : on peut. */
export function downloadBlocker(a: JukeboxAbility, bytes: number): string | undefined {
  const youtube = youtubeBlocker(a);
  if (youtube) return youtube;
  if (a.free !== undefined && bytes + JUKEBOX_DISK_MARGIN > a.free) {
    return t('Disque plein : ≈ {need} à télécharger, {free} libres', { need: formatSize(bytes), free: formatSize(a.free) });
  }
  return undefined;
}

// ---------------------------------------------------------------------------
// Les playlists

/** Nombre de morceaux de chaque source. */
export function sourceCounts(p: Pick<JukeboxPlaylist, 'tracks'>): Record<TrackSource, number> {
  const out: Record<TrackSource, number> = { online: 0, download: 0, file: 0 };
  for (const tr of p.tracks) out[tr.source]++;
  return out;
}

/** « Mixte · 6 en ligne / 15 téléchargés / 3 fichiers », « En ligne », « Sur la borne », « Fichiers locaux » ; vide : « Vide ». */
export function sourcesText(p: Pick<JukeboxPlaylist, 'tracks'>): string {
  const c = sourceCounts(p);
  const parts: string[] = [];
  if (c.online) parts.push(tn(c.online, '{n} en ligne', '{n} en ligne'));
  if (c.download) parts.push(tn(c.download, '{n} téléchargé', '{n} téléchargés'));
  if (c.file) parts.push(tn(c.file, '{n} fichier', '{n} fichiers'));
  if (!parts.length) return t('Vide');
  if (parts.length > 1) return t('Mixte · {parts}', { parts: parts.join(' / ') });
  return c.online ? t('En ligne') : c.download ? t('Sur la borne') : t('Fichiers locaux');
}

/** Nature de la playlist, en tête de ses actions : « playlist mixte », « en ligne »… */
export function playlistKind(p: Pick<JukeboxPlaylist, 'tracks'>): string {
  const c = sourceCounts(p);
  const kinds = (['online', 'download', 'file'] as const).filter((k) => c[k]).length;
  if (!kinds) return t('playlist vide');
  if (kinds > 1) return t('playlist mixte');
  return c.online ? t('playlist en ligne') : c.download ? t('playlist sur la borne') : t('fichiers locaux');
}

/** Durée des morceaux d'une playlist. */
export const playlistDuration = (p: Pick<JukeboxPlaylist, 'tracks'>): number => p.tracks.reduce((n, tr) => n + (tr.duration ?? 0), 0);

/** « 24 morceaux · 1 h 36 · 5,1 Go » : la première ligne d'une carte de playlist. */
export function playlistFacts(p: Pick<JukeboxPlaylist, 'tracks'>, usage: PlaylistUsage | undefined): string {
  const duration = playlistDuration(p);
  return [tn(p.tracks.length, '{n} morceau', '{n} morceaux'), ...(duration ? [formatTotalTime(duration)] : []), ...(usage?.bytes ? [formatSize(usage.bytes)] : [])].join(' · ');
}

/** « Dernière synchro · 8 nov. 2026, 21:04 · 2 nouveautés » ; undefined : pas une playlist YouTube. */
export function syncText(p: Pick<JukeboxPlaylist, 'youtube'>): string | undefined {
  if (!p.youtube) return undefined;
  if (!p.youtube.synced) return t('Jamais resynchronisée');
  const found = p.youtube.found;
  const news = found ? [found.added ? tn(found.added, '{n} nouveauté', '{n} nouveautés') : undefined, found.removed ? tn(found.removed, '{n} retiré de YouTube', '{n} retirés de YouTube') : undefined].filter(Boolean) : [];
  return [t('Dernière synchro · {date}', { date: formatDateTime(p.youtube.synced, { dateStyle: 'short', timeStyle: 'short' }) }), ...news].join(' · ');
}

/** Seconde ligne d'une carte : les sources si elles se mélangent, sinon la dernière synchro, sinon la source. */
export function playlistSecondLine(p: Pick<JukeboxPlaylist, 'tracks' | 'youtube'>): string {
  const c = sourceCounts(p);
  const kinds = (['online', 'download', 'file'] as const).filter((k) => c[k]).length;
  if (kinds > 1) return sourcesText(p);
  return syncText(p) ?? sourcesText(p);
}

/** Libellé court d'une qualité, dans le cartouche d'une carte et l'écran de la qualité. */
export function qualityBadge(q: JukeboxQuality): string {
  return q === 'audio' ? t('Son seul') : q;
}

/** Taille estimée d'une playlist entièrement sur la borne dans cette qualité (morceaux YouTube seulement). */
export function playlistEstimate(p: Pick<JukeboxPlaylist, 'tracks'>, quality: JukeboxQuality, library: ReadonlyMap<string, LibrarySong>): number {
  const height = quality === 'audio' ? 0 : quality === '720p' ? 720 : 1080;
  const seen = new Set<string>();
  let bytes = 0;
  for (const tr of p.tracks) {
    if (tr.source === 'file' || !tr.youtube || seen.has(tr.youtube) || tr.unavailable || tr.removed) continue;
    seen.add(tr.youtube);
    const song = library.get(tr.youtube);
    bytes += estimateSongBytes(tr.duration, height, { audio: Boolean(song?.audio), video: Boolean(song?.video) });
  }
  return bytes;
}

/** Ce que « Tout télécharger » demanderait : les morceaux en ligne d'une playlist, et la place. */
export function downloadAllPlan(p: JukeboxPlaylist, library: ReadonlyMap<string, LibrarySong>): { songs: number; bytes: number } {
  const online = p.tracks.filter((tr) => tr.source === 'online' && tr.youtube && !tr.unavailable && !tr.removed);
  const pending = p.tracks.filter((tr) => tr.source === 'download' && tr.youtube && !tr.unavailable && !tr.removed);
  const plan = { tracks: [...online, ...pending] };
  return { songs: online.length, bytes: playlistEstimate(plan, p.quality, library) };
}

// ---------------------------------------------------------------------------
// L'import

/** Ce que l'écran d'import a choisi, un seul choix par groupe. */
export interface ImportChoices {
  /** Tout prendre (undefined) ou les morceaux cochés. */
  chosen?: ReadonlySet<string>;
  /** Nouvelle playlist (son nom) ou existante (son identifiant). */
  target: ImportTarget;
  mode: 'online' | 'download';
  quality: JukeboxQuality;
}

/**
 * Choix proposés d'abord : tout prendre, une nouvelle playlist au nom de la liste YouTube, téléchargée
 * en 1080p. `preferred` : la playlist ouverte d'où l'import est lancé. Sans elle, une vidéo seule va
 * à la playlist des morceaux seuls, sans question.
 */
export function defaultImportChoices(analysis: PlaylistAnalysis, store: Pick<JukeboxStore, 'playlists'>, preferred?: string): ImportChoices {
  const video = isVideoAnalysis(analysis);
  const opened = preferred ? findPlaylist(store, preferred) : undefined;
  const existing = opened ?? (video ? singlesPlaylist(store) : undefined);
  const target: ImportTarget = existing ? { playlist: existing.id } : { name: freePlaylistName(store, video ? t('Mes morceaux') : analysis.title) };
  return {
    target: video && !opened ? { ...target, singles: true } : target,
    mode: 'download',
    quality: existing?.quality ?? '1080p',
  };
}

/** Où ira un morceau seul, dit sur l'écran d'import (il n'y a pas de destination à choisir). */
export function singleDestinationText(target: ImportTarget, store: Pick<JukeboxStore, 'playlists'>): string {
  const name = 'name' in target ? target.name : (findPlaylist(store, target.playlist)?.name ?? '');
  return t('Ira dans « {name} »', { name });
}

/**
 * Les morceaux retenus après un geste du groupe « Morceaux » de l'import : « Tout prendre » (undefined :
 * toute la playlist), « Choisir les morceaux » (rien de coché : on coche ensuite ceux qu'on veut, une
 * grande playlist ne se décoche pas une à une), « Tout cocher », « Tout décocher ».
 */
export function takeChoice(take: 'all' | 'some' | 'check-all' | 'uncheck-all', analysis: Pick<PlaylistAnalysis, 'entries'>): ReadonlySet<string> | undefined {
  if (take === 'all') return undefined;
  if (take === 'check-all') return new Set(analysis.entries.filter((e) => !e.unavailable).map((e) => e.id));
  return new Set();
}

/** Coche ou décoche un morceau ; depuis « Tout prendre », on part de toute la playlist. Un morceau sauté ne se coche pas. */
export function toggleChoice(chosen: ReadonlySet<string> | undefined, analysis: Pick<PlaylistAnalysis, 'entries'>, id: string): ReadonlySet<string> | undefined {
  const entry = analysis.entries.find((e) => e.id === id);
  if (!entry || entry.unavailable) return chosen;
  const next = new Set(chosen ?? analysis.entries.filter((e) => !e.unavailable).map((e) => e.id));
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return next;
}

/** Nom libre pour une nouvelle playlist : celui-ci, sinon « nom (2) », « nom (3) »… */
export function freePlaylistName(store: Pick<JukeboxStore, 'playlists'>, wanted: string): string {
  const base = (wanted.trim() || t('Nouvelle playlist')).slice(0, 56);
  const taken = new Set(store.playlists.map((p) => p.name.toLowerCase()));
  if (!taken.has(base.toLowerCase())) return base;
  for (let n = 2; ; n++) {
    const name = `${base} (${n})`;
    if (!taken.has(name.toLowerCase())) return name;
  }
}

/** « 21 / 24 retenus » */
export function retainedText(s: Pick<ImportSummary, 'chosen' | 'count'>): string {
  return tn(s.count, '{chosen} / {n} retenu', '{chosen} / {n} retenus', { chosen: s.chosen });
}

/** « 21 disponibles · 3 sautés » */
export function availabilityText(s: Pick<ImportSummary, 'available' | 'skipped'>): string {
  return [tn(s.available, '{n} disponible', '{n} disponibles'), ...(s.skipped.length ? [tn(s.skipped.length, '{n} sauté', '{n} sautés')] : [])].join(' · ');
}

/** « À vérifier · 3 vidéos sautées : privée, supprimée, bloquée dans votre pays. » ; undefined : aucune. */
export function skippedText(s: Pick<ImportSummary, 'skipped'>): string | undefined {
  if (!s.skipped.length) return undefined;
  const reasons = [...new Set(s.skipped.map((x) => x.reason.toLocaleLowerCase()))];
  return tn(s.skipped.length, '{n} vidéo sautée : {reasons}.', '{n} vidéos sautées : {reasons}.', { reasons: formatList(reasons) });
}

/** Libellé de l'action d'import : « Importer 21 morceaux », « Ajouter ce morceau ». */
export function importActionLabel(s: Pick<ImportSummary, 'chosen'>, video: boolean): string {
  if (video) return t('Ajouter ce morceau');
  return tn(s.chosen, 'Importer {n} morceau', 'Importer {n} morceaux');
}

/** Ce que l'import changerait, avant de le lancer (ou pourquoi il ne peut pas l'être). */
export function importBlocker(s: Pick<ImportSummary, 'chosen' | 'already' | 'bytes'>, choices: Pick<ImportChoices, 'mode' | 'quality'>, ability: JukeboxAbility): string | undefined {
  if (!s.chosen) return s.already ? t('Tous les morceaux retenus sont déjà dans cette playlist') : t('Aucun morceau retenu');
  if (choices.mode === 'download') return downloadBlocker(ability, s.bytes[choices.quality]);
  return youtubeBlocker(ability);
}

/** Taille estimée, « ≈ 1,6 Go ». */
export function estimateText(bytes: number): string {
  return t('≈ {size}', { size: formatSize(bytes) });
}
