// « Chercher sur YouTube » dans le Juke-box (cœur : packages/core/src/jukebox-search.ts). On tape les
// mots (clavier à l'écran, vrai clavier ou téléphone), yt-dlp cherche avec les cookies du compte quand
// il est connecté (youtube-account.ts), sans sinon. Les morceaux et les playlists trouvés se montrent
// ici ; Start ouvre l'écran d'import habituel, d'où l'on revient aux résultats. La pré-écoute est celle
// des listes de morceaux. Rien ne passe par « Récupérer », qui n'a pas la connexion du compte.

import { formatTrackTime, parseMusicTitle, t, tn, type SearchKind, type SearchList, type SearchTrack } from '@cyberpinball/core';
import type { JukeboxPreview } from './jukebox-menu';
import type { Action, Built, Row, Section } from './library';
import type { YoutubeAccount } from './youtube-account';

/** Ce que la recherche emprunte à la gestion du Juke-box (jukebox-menu.ts). */
export interface JukeboxSearchContext {
  account: YoutubeAccount;
  preview?: JukeboxPreview;
  ask(heading: string, label: string, value: string, done: (value: string | undefined) => void, lead?: string): void;
  display(build: () => Built, at?: number): void;
  showing(build: () => Built): boolean;
  redraw(): void;
  cursor(): number;
  /** Un téléphone pilote le menu. */
  phone?(): boolean;
  app(trail?: string): { trail?: string };
  /** Miniature d'une vidéo, gardée sur la borne dès qu'elle arrive ; undefined en attendant. */
  thumb(video: string): string | undefined;
  /** La vidéo est déjà un morceau de la borne. */
  onCabinet(video: string): boolean;
  canListen(): boolean;
  /** Les gestes et les touches de la pré-écoute ; `focused` : le morceau sous le curseur. */
  listening(build: () => Built, focused: () => string | undefined): Pick<Built, 'listCommands' | 'keysUp' | 'keys'>;
  listeningLine(video: string): string | undefined;
  /** L'écran d'import habituel sur ce lien ; `back` revient aux résultats. */
  openImport(link: string, back: () => void): void;
}

type Part<T> = { phase: 'busy' } | { phase: 'ready'; found: T[] } | { phase: 'failed'; reason: string };

interface Search {
  query: string;
  tab: SearchKind;
  tracks: Part<SearchTrack>;
  lists: Part<SearchList>;
  abort: AbortController;
  back(): void;
}

export function createJukeboxSearch(ctx: JukeboxSearchContext) {
  let current: Search | undefined;

  /** Les mots cherchés ; `back` : l'écran d'où l'on vient (champ vide ou « Retour »). */
  function ask(back: () => void, value = ''): void {
    ctx.ask(
      t('Chercher sur YouTube'),
      t('Morceaux et playlists à chercher'),
      value,
      (query) => {
        if (query?.trim()) start(query.trim(), back);
        else if (current && value) show(0);
        else back();
      },
      ctx.phone?.() ? t('Un artiste, un titre, un genre : tape-le sur le téléphone, puis Envoyer.') : t('Un artiste, un titre, un genre, une ambiance.'),
    );
  }

  function start(query: string, back: () => void): void {
    current?.abort.abort();
    const search: Search = { query, tab: 'tracks', tracks: { phase: 'busy' }, lists: { phase: 'busy' }, abort: new AbortController(), back };
    current = search;
    show(0);
    // L'un après l'autre : les morceaux d'abord, et un seul yt-dlp à installer s'il manque.
    void run(search, 'tracks').then(() => run(search, 'lists'));
  }

  async function run(search: Search, kind: SearchKind): Promise<void> {
    const signal = search.abort.signal;
    if (signal.aborted) return;
    const put = (part: Part<SearchTrack> | Part<SearchList>) => {
      if (kind === 'tracks') search.tracks = part as Part<SearchTrack>;
      else search.lists = part as Part<SearchList>;
    };
    put({ phase: 'busy' });
    ctx.redraw();
    const r = await ctx.account.search(search.query, kind, signal).catch((error: Error) => ({ ok: false as const, reason: error.message }));
    if (current !== search || signal.aborted) return;
    put(r.ok ? { phase: 'ready', found: r.found as never[] } : { phase: 'failed', reason: r.reason });
    // Les résultats attendus arrivent : le curseur va au premier.
    if (search.tab === kind && ctx.showing(screen)) show(0);
    else ctx.redraw();
  }

  function leave(): void {
    const search = current;
    if (!search) return;
    search.abort.abort();
    current = undefined;
    search.back();
  }

  const show = (at: number) => ctx.display(screen, at);

  function select(tab: SearchKind): void {
    const search = current!;
    if (search.tab === tab) return;
    search.tab = tab;
    // La liste change sous la pré-écoute : elle s'arrête.
    if (ctx.preview?.state()) ctx.preview.stop();
    show(0);
  }

  /** Ouvre l'import ; au retour, le curseur retrouve le résultat. */
  function open(url: string): void {
    const at = ctx.cursor();
    ctx.openImport(url, () => show(at));
  }

  function trackRow(e: SearchTrack, action: number): Row {
    const guess = parseMusicTitle(e.title, e.channel);
    const detail = [e.channel ?? guess.artist, ctx.onCabinet(e.id) ? t('déjà sur la borne') : undefined].filter(Boolean).join(' · ') || t('Artiste inconnu');
    const thumb = ctx.thumb(e.id) ?? 'music';
    if (e.unavailable) return { text: e.title, detail: e.detail ?? t('Vidéo indisponible'), aside: formatTrackTime(e.duration), tone: 'quiet', thumb, action, pick: true };
    const st = ctx.preview?.state();
    const playing = st?.youtube === e.id && !st.error;
    const offer = !playing && ctx.canListen() && ctx.cursor() === action;
    const listening = ctx.listeningLine(e.id);
    return {
      text: e.title,
      detail,
      aside: formatTrackTime(e.duration),
      thumb,
      ...(offer ? { badges: [t('▶ Écouter')] } : {}),
      ...(playing ? { progress: st.duration ? { value: (st.position ?? 0) / st.duration, tone: 'ok' as const } : { busy: true } } : {}),
      ...(listening ? { sub: listening } : {}),
      action,
      pick: true,
    };
  }

  function listRow(l: SearchList, action: number): Row {
    return {
      text: l.title,
      detail: [l.channel, l.count !== undefined ? tn(l.count, '{n} morceau', '{n} morceaux') : undefined].filter(Boolean).join(' · ') || t('Playlist YouTube'),
      thumb: (l.thumbId ? ctx.thumb(l.thumbId) : undefined) ?? 'list',
      action,
      pick: true,
    };
  }

  function screen(): Built {
    const search = current;
    const heading = t('Chercher sur YouTube');
    const base = { heading, icon: 'search' as const };
    if (!search) return { ...base, sections: [], actions: [], back: () => undefined };
    const actions: Action[] = [];
    const add = (a: Action) => actions.push(a) - 1;
    const part = search[search.tab];
    const tracks = search.tab === 'tracks';

    // Les résultats d'abord : le curseur les parcourt, les onglets et les gestes suivent.
    let rows: Row[] = [];
    if (search.tracks.phase === 'ready' && tracks) {
      rows = search.tracks.found.map((e) => trackRow(e, add({ label: e.title, key: `result:${e.id}`, opens: false /* un résultat de recherche : une donnée */, run: () => (e.unavailable ? undefined : open(e.url)) })));
    } else if (search.lists.phase === 'ready' && !tracks) {
      rows = search.lists.found.map((l) => listRow(l, add({ label: l.title, key: `list:${l.list}`, opens: false /* une playlist trouvée : une donnée */, run: () => open(l.url) })));
    }
    const account = ctx.account.state();
    const sections: Section[] = [
      { kind: 'jb-link', rows: [{ text: search.query, detail: account.connected ? t('Recherche faite avec ton compte YouTube') : t('Recherche sans compte YouTube'), icon: 'search' }] },
    ];
    if (part.phase === 'busy') sections.push({ kind: 'jb-wait', rows: [{ text: tracks ? t('Recherche des morceaux…') : t('Recherche des playlists…'), detail: t('YouTube répond en quelques secondes. Rien n’est téléchargé.'), icon: 'refresh', progress: { busy: true } }] });
    else if (part.phase === 'failed') sections.push({ kind: 'jb-flash', rows: [{ text: t('Recherche impossible'), detail: part.reason, tone: 'warning', icon: 'alert' }] });
    else if (!rows.length) sections.push({ kind: 'jb-flash', rows: [{ text: tracks ? t('Aucun morceau trouvé') : t('Aucune playlist trouvée'), detail: t('Essaie avec d’autres mots.'), icon: 'info' }] });
    else sections.push({ kind: 'jb-entries', rows });

    const tab = (kind: SearchKind, label: string): Row => {
      const p = search[kind];
      const text = p.phase === 'ready' ? `${label} · ${p.found.length}` : p.phase === 'busy' ? `${label} · …` : label;
      const on = search.tab === kind;
      return { text, check: on ? 'on' : 'off', current: on, icon: kind === 'tracks' ? 'music' : 'list', action: add({ label: text, key: `tab:${kind}`, run: () => select(kind) }), pick: true };
    };
    sections.push({ title: t('Montrer'), kind: 'jb-segments jb-take', side: true, options: true, rows: [tab('tracks', t('Morceaux')), tab('lists', t('Playlists'))] });

    if (part.phase === 'failed') add({ label: t('Réessayer'), icon: 'refresh', key: 'retry', run: () => void run(search, search.tab) });
    add({ label: t('Nouvelle recherche'), icon: 'search', key: 'new', run: () => ask(search.back, search.query) });
    add({ label: t('Retour'), icon: 'back', key: 'back', run: leave });

    return {
      ...base,
      subheading: t('Morceaux et playlists'),
      variant: 'jukebox jukebox-import jukebox-search',
      app: ctx.app(heading),
      sections,
      actions,
      back: leave,
      listStart: tracks ? t('ajouter') : t('importer'),
      ...(tracks && rows.length
        ? ctx.listening(screen, () => {
            const key = actions[ctx.cursor()]?.key;
            if (!key?.startsWith('result:') || search.tracks.phase !== 'ready') return undefined;
            const id = key.slice('result:'.length);
            return search.tracks.found.some((e) => e.id === id && !e.unavailable) ? id : undefined;
          })
        : {}),
    };
  }

  return { ask };
}
