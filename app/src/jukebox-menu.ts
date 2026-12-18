// Juke-box, étape 4 : Menu système > Juke-box, la gestion des playlists et leur import.
// - La liste des playlists, chacune en carte (morceaux, durée, place, qualité, sources ou dernière
//   synchro) ; les actions de la playlist choisie : ajouter des fichiers, renommer, réordonner,
//   qualité, resynchroniser avec YouTube, tout télécharger, libérer la place, supprimer ; la place
//   prise et l'espace libre. Créer et importer en tête.
// - L'import d'une playlist (ou d'une vidéo) YouTube : le lien vient du téléphone (le clavier à
//   l'écran se remplit depuis la télécommande), du clavier (Ctrl+V ; le champ commence par l'adresse
//   d'une playlist, on ne tape que l'identifiant), des playlists du compte YouTube, ou de « Récupérer »
//   (bouton « Ajouter au Juke-box », aussi après « Chercher sur YouTube »). Nombre de morceaux,
//   durée, taille estimée ; un seul choix par groupe :
//   tout prendre ou choisir, nouvelle ou existante, en ligne ou télécharger, la qualité. Les vidéos
//   sautées le sont avec leur raison.
// - L'ajout de fichiers locaux : un fichier ou un dossier, sous-dossiers compris, le nombre trouvé
//   annoncé avant l'ajout, les formats acceptés, les refusés avec leur raison. Au bureau par
//   l'explorateur de Windows, en borne par le sélecteur de Cyber Pinball.
// - La correction des informations d'un morceau (titre, artiste, album) : elle l'emporte sur YouTube.
// - Le compte YouTube (youtube-account.ts) : la connexion dans Microsoft Edge (sur l'écran des
//   navigateurs, au téléphone ou aux boutons de la borne), son état, la déconnexion, et ses playlists
//   lues par yt-dlp avec la connexion gardée (privées, « J'aime » et « À regarder plus tard » comprises).
// Toute fonction indisponible (hors ligne, yt-dlp absent, disque plein) reste visible, grisée avec
// sa raison. Le cœur : packages/core/src/jukebox-manage.ts ; le service : jukebox-library.ts.
// Maquettes de la gestion et de l'import validées le 09/11/2026.

import * as path from 'node:path';
import {
  acceptedFormatsText,
  availabilityText,
  createPlaylist,
  freePlaylistName,
  hasSong,
  JUKEBOX_DEFAULT_QUALITY,
  defaultImportChoices,
  deletePlaylist,
  downloadAllPlan,
  downloadBlocker,
  estimateText,
  findPlaylist,
  formatSize,
  formatTotalTime,
  formatTrackTime,
  seekPressStep,
  JUKEBOX_SEEK_EVERY_MS,
  type SeekPress,
  importActionLabel,
  importBlocker,
  JUKEBOX_LINK_PREFIXES,
  linkChoices,
  singleDestinationText,
  isVideoAnalysis,
  JUKEBOX_AUDIO_EXTENSIONS,
  JUKEBOX_QUALITIES,
  JUKEBOX_VIDEO_EXTENSIONS,
  localScanSummary,
  mediaUrl,
  movePlaylist,
  parseMusicTitle,
  playlistEstimate,
  playlistFacts,
  playlistKind,
  playlistNameProblem,
  playlistSecondLine,
  qualityBadge,
  moveTrack,
  removeTrack,
  renamePlaylist,
  retainedText,
  setCorrection,
  skippedText,
  songKey,
  summarizeImport,
  takeChoice,
  visualOrder,
  zoneStep,
  toggleChoice,
  t,
  tLater,
  tn,
  accountUnreadText,
  youtubeBlocker,
  type ImportChoices,
  type LinkChoice,
  type JukeboxAbility,
  type JukeboxQuality,
  type LocalScan,
  type NavigationKeys,
  type PlaylistAnalysis,
  type PlaylistEntry,
  type TrackInfo,
  type AccountPlaylist,
} from '@cyberpinball/core';
import type { Input } from 'electron';
import type { PickRequest } from './file-picker';
import type { JukeboxLibrary, TrackView } from './jukebox-library';
import { createJukeboxSearch } from './jukebox-search';
import type { EdgeSession } from './edge-login';
import type { RemoteBar } from './phone-remote';
import type { Action, Built, PromptOptions, Row, Section, Tone } from './library';
import type { YoutubeAccount } from './youtube-account';
import { allowPreview } from './media-protocol';

export interface JukeboxMenuHost {
  jukebox: JukeboxLibrary;
  /** Ouvre un écran décrit (openCustom), le curseur sur `at`. */
  show(build: () => Built, at?: number): void;
  /** Cet écran est affiché (une analyse finie ne rouvre pas l'import si l'on est parti ailleurs). */
  showing(build: () => Built): boolean;
  openSystem(): void;
  /** Le lecteur du Juke-box, sur cette playlist (la gestion ouverte du lecteur y revient). */
  openPlayer(playlist?: string): void;
  /** Réglages du Juke-box (sorties du son, visualiseur) ; `back` revient à la gestion. Absent : pas proposé. */
  openSettings?(back: () => void): void;
  /** Retour à la roue des tables. */
  leave(): void;
  /** Saisie d'un texte : clavier à l'écran, vrai clavier (Ctrl+V), ou téléphone ; `options` : préfixe fixe du champ. */
  prompt(heading: string, label: string, value: string, done: (value: string | undefined) => void, lead?: string, options?: PromptOptions): void;
  /** Sélecteur de fichiers de Cyber Pinball (borne). */
  pick(request: Omit<PickRequest, 'done' | 'cancel'>): Promise<string[] | undefined>;
  /** Explorateur de Windows (bureau) ; absent : le sélecteur de Cyber Pinball partout. */
  pickNative?(mode: 'files' | 'folder', title: string): Promise<string[] | undefined>;
  /** Le menu est au bureau (playfield en largeur) : explorateur de Windows, la musique continue. */
  landscape(): boolean;
  cursor(): number;
  redraw(): void;
  keys(): NavigationKeys;
  /** Ce dont dépendent les fonctions : installé, réseau, yt-dlp, espace libre. */
  ability(): JukeboxAbility;
  /** Opération longue (relevé d'un dossier) : l'écran d'attente du menu. */
  task(message: string, work: () => Promise<void> | void): Promise<void>;
  /** Un téléphone pilote le menu : l'écran d'import le dit. */
  phone?(): boolean;
  /** Compte YouTube (connexion dans Edge, cookies passés à yt-dlp) ; absent : pas proposé. */
  account?: YoutubeAccount;
  /**
   * Ouvre Edge pour la connexion sur l'écran choisi pour les navigateurs, téléphone et boutons de la
   * borne branchés dessus (library.ts) ; `screen` : le nom de cet écran.
   */
  signIn?(): { ok: true; session: EdgeSession; screen?: string; notice?: string } | { ok: false; reason: string };
  /** Bloc du téléphone (QR code d'association, codes à comparer, téléphone connecté) ; absent sans télécommande. */
  remoteBar?(): RemoteBar | undefined;
  /** Pré-écoute d'un morceau en ligne sur le fronton (jukebox-player.ts) ; absente : pas proposée. */
  preview?: JukeboxPreview;
  /** Touches qui lancent ou arrêtent la pré-écoute en borne (MagnaSave droit) ; au bureau, Espace. */
  listenKeys?(): string[];
}

/** Pré-écoute d'un morceau en ligne (jukebox-player.ts : preview, previewSeek, previewState). */
export interface JukeboxPreview {
  play(youtube: string): void;
  stop(): void;
  seek(delta: number): void;
  state(): { youtube: string; position?: number; duration?: number; error?: string } | undefined;
}

type Flash = { text: string; tone: Tone };

/** Où l'on en est d'un import. */
interface ImportState {
  link: string;
  /** Playlist visée d'abord (import lancé depuis ses morceaux). */
  prefer?: string;
  /** D'où vient le lien : téléphone ou clavier (saisie), fenêtre « Récupérer », playlists du compte. */
  from: 'prompt' | 'recuperer' | 'compte' | 'recherche';
  /** Où ramènent « Annuler » et Retour (les résultats d'une recherche) ; absent : la gestion. */
  back?: () => void;
  phase: 'analyzing' | 'ready' | 'failed' | 'done';
  abort?: AbortController;
  /** Seconde lecture en cours (champs musicaux, indisponibilités) : l'import est déjà possible. */
  checking?: boolean;
  analysis?: PlaylistAnalysis;
  reason?: string;
  choices?: ImportChoices;
  /** Import lancé : la playlist et les morceaux ajoutés. */
  result?: { playlist: string; keys: string[]; duplicates: number; skipped: number };
}

const SOURCE_ICON = { online: 'globe', download: 'download', file: 'folder' } as const;

export function createJukeboxMenu(host: JukeboxMenuHost) {
  const jb = host.jukebox;
  /** Dernier écran de la gestion ouvert, et saisie en cours : le lecteur habille le fronton et le DMD tant que l'un d'eux est affiché. */
  let shown: (() => Built) | undefined;
  let asking = false;
  /** Sélecteur de fichiers ouvert depuis la gestion (galerie en borne) : on y est toujours. */
  let picking = false;
  const display = (build: () => Built, at?: number) => {
    // La pré-écoute ne survit pas à l'écran qui l'a lancée.
    if (build !== shown) stopListening();
    shown = build;
    host.show(build, at);
  };

  // ---------- Pré-écoute ----------

  /** Flipper tenu pendant une pré-écoute : avance ou recul dans le morceau (comme dans le lecteur). */
  let listenPress: SeekPress;
  let lastListenSeek = 0;

  function stopListening(): void {
    listenPress = undefined;
    if (host.preview?.state()) host.preview.stop();
  }

  /**
   * Touches de la pré-écoute dans une liste de morceaux : MagnaSave droit (Espace au bureau) écoute ou
   * arrête le morceau sous le curseur ; pendant l'écoute, un flipper court change de ligne (et arrête
   * l'écoute), tenu il avance ou recule de 5, 10 puis 30 s. Le reste de la navigation est ordinaire.
   */
  function listenKeys(input: Input, build: () => Built, focused: () => string | undefined): boolean {
    const pv = host.preview;
    if (!pv) return false;
    const k = host.keys();
    const listen = host.landscape() ? ['Space'] : (host.listenKeys?.() ?? []);
    if (listen.includes(input.code)) {
      if (input.type !== 'keyDown' || input.isAutoRepeat) return true;
      const id = focused();
      if (!id) return false;
      if (pv.state()?.youtube === id) pv.stop();
      else pv.play(id);
      return true;
    }
    const dir = k.previous.includes(input.code) ? -1 : k.next.includes(input.code) ? 1 : 0;
    if (!dir) return false;
    const playing = Boolean(pv.state());
    if (!playing && !listenPress) return false;
    const now = Date.now();
    const r = seekPressStep(listenPress, input.type === 'keyUp' ? 'up' : input.isAutoRepeat ? 'tick' : 'down', now, dir as -1 | 1, playing);
    listenPress = r.press;
    if (r.action && 'seek' in r.action) {
      if (now - lastListenSeek >= JUKEBOX_SEEK_EVERY_MS) {
        lastListenSeek = now;
        pv.seek(r.action.seek);
      }
    } else if (r.action && 'move' in r.action) {
      pv.stop();
      // La ligne voisine dans l'ordre de l'écran, comme un flipper hors écoute (visualOrder).
      const built = build();
      const n = built.actions.length;
      const dir = r.action.move < 0 ? -1 : 1;
      let at = host.cursor();
      for (let i = 0; i < Math.abs(r.action.move); i++) at = zoneStep(undefined, n, at, dir, visualOrder(built, n, host.landscape()));
      display(build, at);
    }
    return true;
  }

  /** La pré-écoute d'un écran à liste de morceaux : ses gestes annoncés et ses touches ; `focused` : le morceau sous le curseur. */
  function listening(build: () => Built, focused: () => string | undefined): Pick<Built, 'listCommands' | 'keysUp' | 'keys'> {
    const pv = host.preview;
    if (!pv) return {};
    return {
      listCommands: [
        ...(canListen() ? [{ key: t('MagnaSave droit'), desk: t('Espace'), text: pv.state() ? t('arrêter l’écoute') : t('écouter'), first: true }] : []),
        ...(pv.state() ? [{ key: t('Flipper tenu'), desk: t('↑↓ tenues'), text: t('avancer, reculer') }] : []),
      ],
      // Le relâchement d'un flipper tenu arrête l'avance ou le recul (seekPressStep).
      keysUp: true,
      keys: (input: Input) => listenKeys(input, build, focused),
    };
  }

  /** La pré-écoute a une touche : MagnaSave droit en borne, Espace au bureau. */
  function canListen(): boolean {
    return Boolean(host.preview && (host.landscape() || host.listenKeys?.().length));
  }

  /** La ligne d'un morceau en pré-écoute : où il en est, ou pourquoi YouTube refuse. */
  function listeningLine(id: string): string | undefined {
    const st = host.preview?.state();
    if (!st || st.youtube !== id) return undefined;
    if (st.error) return t('Pré-écoute impossible : {reason}', { reason: st.error });
    return st.duration ? t('▶ En écoute · {at} / {total}', { at: formatTrackTime(st.position ?? 0), total: formatTrackTime(st.duration) }) : t('▶ En écoute…');
  }
  const ask = (heading: string, label: string, value: string, done: (value: string | undefined) => void, lead?: string, options?: PromptOptions) => {
    asking = true;
    host.prompt(heading, label, value, (v) => {
      asking = false;
      done(v);
    }, lead, options);
  };
  /** Playlist choisie : les actions s'y appliquent ; elle suit le curseur dans la liste. */
  let chosen: string | undefined;
  let flash: Flash | undefined;
  /** Resynchronisations en cours, par playlist. */
  const syncing = new Set<string>();
  let current: ImportState | undefined;

  const store = () => jb.store();
  const playlistOf = (id: string | undefined) => (id ? findPlaylist(store(), id) : undefined);
  const chosenPlaylist = () => playlistOf(chosen) ?? store().playlists[0];

  /** Adresse d'une image locale pour le rendu (protocole des médias) ; une image en ligne n'en a pas. */
  function imageUrl(file: string | undefined): string | undefined {
    if (!file || /^https?:/i.test(file)) return undefined;
    allowPreview(file);
    return mediaUrl(file);
  }

  /** Vignette d'une playlist : la miniature du premier morceau qui en a une sur la borne. */
  function playlistImage(id: string): string | undefined {
    const p = playlistOf(id);
    if (!p) return undefined;
    for (const tr of p.tracks) {
      const thumb = tr.youtube ? jb.songs().get(tr.youtube)?.thumbnail : undefined;
      if (thumb) return imageUrl(thumb);
    }
    return undefined;
  }

  /**
   * Gestes de retour, une seule fonction par destination : l'action « Retour » d'un écran et son
   * Retour sont alors le même geste, et le bouton en tête nomme la bonne destination (library.ts, backLabel).
   */
  const returns = new Map<string, () => void>();
  const to = (key: string, go: () => void) => returns.get(key) ?? (returns.set(key, go), go);
  const toManage = (id: string) => to(`manage:${id}`, () => open(id));
  const toTracks = (id: string, key?: string) => to(`tracks:${id}:${key ?? ''}`, () => openTracks(id, key));
  const toImport = () => to('import', () => showImport());
  const toStart = (prefer?: string) => to(`start:${prefer ?? ''}`, () => openImportStart(prefer));

  /**
   * D'où la gestion a été ouverte : du lecteur (« Gestion du Juke-box », Valider sur le médaillon sans
   * playlist), où Retour ramène, ou du menu système (son raccourci « Juke-box »), où il ramène.
   */
  let from: 'player' | 'system' = 'player';
  /** Retour de la gestion : le lecteur sur la playlist choisie, la roue s'il n'y a aucune playlist, ou le menu système. */
  const back = () => {
    flash = undefined;
    if (from === 'system') return host.openSystem();
    if (store().playlists.length) host.openPlayer(chosen);
    else host.leave();
  };
  /** Chaque écran a l'interface propre du Juke-box ; `trail` : d'où l'on vient. */
  const app = (trail?: string) => (trail ? { trail } : {});
  /** Une action indisponible : grisée, sa raison en détail, rien au Valider. */
  const quiet = (reason: string) => ({ tone: 'quiet' as const, detail: reason });

  // ---------- « Menu système > Juke-box » ----------

  /** L'entrée du menu système : son détail résume la bibliothèque. */
  function detail(): string {
    const s = store();
    if (!s.playlists.length) return t('Aucune playlist : importes-en une de YouTube, ou ajoute tes fichiers');
    const usage = jb.usage();
    return [tn(s.playlists.length, '{n} playlist', '{n} playlists'), tn(usage.entries, '{n} morceau', '{n} morceaux'), ...(usage.duration ? [formatTotalTime(usage.duration)] : []), ...(usage.bytes ? [t('{size} sur la borne', { size: formatSize(usage.bytes) })] : [])].join(' · ');
  }

  /** La gestion des playlists ; `focus` : la playlist à choisir. En borne, la musique s'arrête. */
  function open(focus?: string, origin?: 'player' | 'system'): void {
    if (origin) from = origin;
    if (focus) chosen = focus;
    jb.manageOpened(!host.landscape());
    // L'état du compte YouTube, relu sur le disque (identifiant déposé entre-temps).
    host.account?.refresh();
    show(manageScreen);
  }

  /**
   * Ouvre la gestion, le curseur sur la playlist choisie (ou sur « Importer » s'il n'y en a pas) :
   * ses premières actions sont « Importer », « Nouvelle playlist » et « Compte YouTube », puis les
   * playlists.
   */
  function show(build: () => Built): void {
    const playlists = store().playlists;
    const index = Math.max(0, playlists.findIndex((p) => p.id === chosen));
    display(build, playlists.length ? 2 + (host.account ? 1 : 0) + (host.openSettings ? 1 : 0) + index : 0);
  }

  function manageScreen(): Built {
    const s = store();
    const ability = host.ability();
    const usage = jb.usage();
    const actions: Action[] = [];
    const add = (a: Action) => actions.push(a) - 1;
    const sections: Section[] = [];

    // Ce qui vient de se passer (import, ajout, synchro), en tête.
    if (flash) sections.push({ kind: 'jb-flash', rows: [{ text: flash.text, tone: flash.tone, icon: flash.tone === 'ok' ? 'check' : 'alert' }] });

    // En tête : importer de YouTube, créer une playlist vide.
    const youtube = youtubeBlocker(ability);
    const global: Row[] = [];
    const importAt = add({ label: t('Importer de YouTube'), key: 'import', icon: 'link', run: () => (youtube ? undefined : openImportStart()) });
    global.push({ text: t('Importer de YouTube'), icon: 'link', action: importAt, pick: true, ...(youtube ? quiet(youtube) : {}) });
    const createAt = add({ label: t('Nouvelle playlist'), key: 'create', icon: 'plus', run: () => askName() });
    global.push({ text: t('Nouvelle playlist'), icon: 'plus', action: createAt, pick: true });
    if (host.account) {
      // opens: false : sa construction est locale à chaque ouverture (retour, relecture du compte), pas une construction stable.
      const accountAt = add({ label: t('Compte YouTube'), key: 'account', icon: 'account', opens: false, run: () => openAccount(() => open()) });
      global.push({ text: t('Compte YouTube'), detail: accountText(), icon: 'account', action: accountAt, pick: true });
    }
    if (host.openSettings) {
      // opens: false pour l'instant : l'écran vient de l'hôte (openSettings), qui n'expose pas sa construction (jukebox-settings.ts : `screen`).
      const settingsAt = add({ label: t('Réglages du Juke-box'), key: 'settings', icon: 'sliders', opens: false, run: () => host.openSettings!(() => open()) });
      global.push({ text: t('Réglages du Juke-box'), detail: t('Sorties du son, visualiseur du DMD'), icon: 'sliders', action: settingsAt, pick: true });
    }
    sections.push({ kind: 'jb-global', options: true, rows: global });

    // Les playlists, en cartes ; Valider ouvre ses morceaux.
    const cursor = host.cursor();
    const rows: Row[] = [];
    for (const p of s.playlists) {
      const at = add({ label: p.name, key: `playlist:${p.id}`, opens: false /* une ligne par playlist : des données */, run: () => openTracks(p.id) });
      if (at === cursor) chosen = p.id;
      const u = usage.playlists.get(p.id);
      const image = playlistImage(p.id);
      const sync = syncing.has(p.id) ? t('Synchronisation avec YouTube…') : undefined;
      rows.push({ text: p.name, detail: playlistFacts(p, u), sub: sync ?? playlistSecondLine(p), aside: qualityBadge(p.quality), thumb: image ?? 'music', action: at, pick: true });
    }
    const pick = chosenPlaylist();
    if (pick) chosen = pick.id;
    for (const row of rows) {
      if (actions[row.action!]!.key !== `playlist:${chosen}`) continue;
      row.current = true;
      row.badges = [t('Choisie')];
    }
    sections.push({ title: t('Playlists'), kind: 'jb-playlists', rows: rows.length ? rows : [{ text: t('Aucune playlist'), detail: t('Importe une playlist de YouTube, ou crées-en une pour y ajouter tes fichiers.'), tone: 'quiet', icon: 'jukebox' }] });

    // Les actions de la playlist choisie : les actions de l'écran, sous son nom.
    let actionsTitle: string | undefined;
    if (pick) {
      const u = usage.playlists.get(pick.id);
      const act = (label: string, icon: Action['icon'], key: string, run: () => void, reason?: string, note?: string) => {
        // opens: false : des actions sur la playlist choisie (une donnée), pas des réglages.
        add({ label, icon, key, opens: false, run: () => (reason ? undefined : run()), ...(reason ? quiet(reason) : note ? { detail: note } : {}) });
      };
      act(t('Ajouter des fichiers'), 'folder', 'files', () => openFiles(pick.id));
      act(t('Renommer'), 'edit', 'rename', () => askRename(pick.id));
      act(t('Réordonner'), 'sort', 'reorder', () => openReorder(pick.id), s.playlists.length < 2 ? t('Une seule playlist') : undefined);
      act(t('Qualité sur la borne'), 'quality', 'quality', () => openQuality(pick.id), undefined, qualityBadge(pick.quality));
      const resyncReason = !pick.youtube ? t('Pas importée de YouTube') : syncing.has(pick.id) ? t('Synchronisation en cours') : youtube;
      act(t('Resynchroniser avec YouTube'), 'refresh', 'resync', () => void resync(pick.id), resyncReason);
      const plan = downloadAllPlan(pick, jb.songs());
      const onlineCount = pick.tracks.filter((tr) => tr.source === 'online').length;
      act(t('Tout télécharger'), 'download', 'download-all', () => openDownloadAll(pick.id), !onlineCount ? t('Aucun morceau en ligne') : downloadBlocker(ability, plan.bytes));
      const downloaded = pick.tracks.some((tr) => tr.source === 'download');
      act(t('Libérer la place'), 'globe', 'free', () => openFree(pick.id), !downloaded ? t('Rien de téléchargé') : !u?.bytes ? t('Rien n’est encore sur la borne') : undefined);
      act(t('Morceaux et informations'), 'list', 'tracks', () => openTracks(pick.id), !pick.tracks.length ? t('Playlist vide') : undefined);
      act(t('Supprimer la playlist…'), 'trash', 'delete', () => openDelete(pick.id));
      actionsTitle = `${pick.name} · ${playlistKind(pick)}`;
    }

    // La place prise et l'espace libre.
    const free = jb.usage().free;
    sections.push({
      kind: 'jb-disk',
      rows: [
        {
          text: [t('{size} utilisés', { size: formatSize(usage.bytes) }), ...(free !== undefined ? [t('{size} libres', { size: formatSize(free) })] : [])].join(' · '),
          detail: [t('En ligne : 0 octet'), t('un morceau partagé par plusieurs playlists compte une fois'), ...(usage.orphans.length ? [tn(usage.orphans.length, '{n} morceau sans playlist ({size})', '{n} morceaux sans playlist ({size})', { size: formatSize(usage.orphanBytes) })] : [])].join(' · '),
          icon: 'drive',
        },
      ],
    });
    // Retour : le lecteur (ouverte de lui), ou le menu système (son raccourci).
    add({ label: from === 'player' && s.playlists.length ? t('Retour au lecteur') : t('Retour'), icon: 'back', key: 'back', run: back });
    return {
      heading: t('Tes playlists'),
      subheading: s.playlists.length ? detail() : t('Gestion des playlists'),
      app: app(),
      variant: 'jukebox jukebox-manage',
      sections,
      actions,
      ...(actionsTitle ? { actionsTitle } : {}),
      back,
      listStart: t('ouvrir ses morceaux'),
    };
  }

  // ---------- Créer, renommer, réordonner, supprimer ----------

  function askName(value = '', problem?: string): void {
    ask(t('Nouvelle playlist'), t('Nom de la playlist'), value, (name) => {
      if (name === undefined) return open();
      const change = jb.apply(createPlaylist(store(), name, new Date()));
      if (!change.ok) return askName(name, change.reason);
      flash = { text: t('Playlist « {name} » créée : importes-y de YouTube ou ajoute tes fichiers.', { name: change.playlist.name }), tone: 'ok' };
      open(change.playlist.id);
    }, problem ?? t('Une playlist vide, à remplir de tes fichiers ou de morceaux YouTube.'));
  }

  function askRename(id: string, value?: string, problem?: string): void {
    const p = playlistOf(id);
    if (!p) return open();
    ask(t('Renommer « {name} »', { name: p.name }), t('Nom de la playlist'), value ?? p.name, (name) => {
      if (name === undefined) return open(id);
      const change = jb.apply(renamePlaylist(store(), id, name, new Date()));
      if (!change.ok) return askRename(id, name, change.reason);
      open(id);
    }, problem);
  }

  /** Réordonner : flippers déplacent la playlist, Valider enregistre, Retour annule (l'ordre d'avant revient). */
  function openReorder(id: string): void {
    const before = store().playlists.map((p) => p.id);
    const restore = () => {
      const s = store();
      const order = new Map(before.map((x, i) => [x, i]));
      jb.commit({ ...s, playlists: [...s.playlists].sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0)) });
    };
    const cancel = () => {
      restore();
      open(id);
    };
    const save = () => open(id);
    const move = (delta: number) => void jb.commit(movePlaylist(store(), id, delta));
    const build = (): Built => {
      const s = store();
      const rows: Row[] = s.playlists.map((p, i) => ({ text: p.name, detail: playlistFacts(p, undefined), aside: `${i + 1}`, thumb: playlistImage(p.id) ?? 'music', ...(p.id === id ? { current: true, badges: [t('Se déplace')] } : {}) }));
      const at = s.playlists.findIndex((p) => p.id === id);
      return {
        heading: t('Réordonner'),
        icon: 'sort',
        subheading: playlistOf(id)?.name,
        lead: t('Flippers : monter ou descendre la playlist · Valider : enregistrer · Retour : annuler. L’ordre est celui des MagnaSave dans le Juke-box.'),
        variant: 'jukebox jukebox-order', app: app(),
        sections: [{ kind: 'jb-playlists', rows }],
        actions: [
          { label: t('Monter'), icon: 'move-up', key: 'up', run: () => move(-1), ...(at <= 0 ? { tone: 'quiet' as const, detail: t('Déjà en tête') } : {}) },
          { label: t('Descendre'), icon: 'move-down', key: 'down', run: () => move(1), ...(at >= s.playlists.length - 1 ? { tone: 'quiet' as const, detail: t('Déjà en dernier') } : {}) },
          { label: t('Enregistrer l’ordre'), icon: 'check', key: 'save', run: save },
          { label: t('Annuler'), icon: 'close', key: 'cancel', run: cancel },
        ],
        back: cancel,
        hint: t('Flippers : déplacer · Valider : enregistrer · Retour : annuler'),
        keys: (input: Input) => {
          if (input.type !== 'keyDown') return false;
          const k = host.keys();
          if (k.previous.includes(input.code)) return (move(-1), true);
          if (k.next.includes(input.code)) return (move(1), true);
          if (k.confirm.includes(input.code)) return (save(), true);
          return false;
        },
      };
    };
    display(build, 2);
  }

  /** Suppression : écran à part, « Conserver » choisi d'abord, aucun délai qui valide seul. */
  function openDelete(id: string): void {
    const build = (): Built => {
      const p = playlistOf(id);
      if (!p) return manageScreen();
      const preview = deletePlaylist(store(), id);
      const orphans = preview.ok ? preview.orphans.filter((x) => jb.songs().has(x)) : [];
      const bytes = orphans.reduce((n, x) => n + (jb.songs().get(x)?.bytes ?? 0), 0);
      const remove = (wipe: boolean) => {
        const change = jb.apply(deletePlaylist(store(), id));
        if (!change.ok) return open(id);
        const freed = wipe ? jb.removeSongs(orphans) : 0;
        flash = { text: freed ? t('« {name} » supprimée · {size} libérés', { name: p.name, size: formatSize(freed) }) : t('« {name} » supprimée', { name: p.name }), tone: 'ok' };
        chosen = undefined;
        open();
      };
      const actions: Action[] = [
        { label: t('Conserver la playlist'), icon: 'back', key: 'keep', run: toManage(id) },
        { label: t('Supprimer la playlist'), icon: 'trash', key: 'delete', tone: 'error', run: () => remove(false) },
      ];
      if (bytes) actions.push({ label: t('Supprimer et libérer {size}', { size: formatSize(bytes) }), icon: 'broom', key: 'delete-wipe', tone: 'error', detail: tn(orphans.length, '{n} morceau téléchargé ne sert qu’à elle', '{n} morceaux téléchargés ne servent qu’à elle'), run: () => remove(true) });
      return {
        heading: t('Supprimer « {name} » ?', { name: p.name }),
        icon: 'trash',
        lead: t('La playlist est retirée du Juke-box. Tes fichiers locaux et la playlist sur YouTube ne sont pas touchés.'),
        variant: 'jukebox jukebox-confirm', app: app(),
        sections: [{ rows: [{ text: p.name, detail: playlistFacts(p, jb.usage().playlists.get(p.id)), sub: playlistSecondLine(p), thumb: playlistImage(p.id) ?? 'music' }] }],
        actions,
        back: toManage(id),
      };
    };
    display(build, 0);
  }

  // ---------- Qualité, tout télécharger, libérer la place, resynchroniser ----------

  function openQuality(id: string): void {
    const build = (): Built => {
      const p = playlistOf(id);
      if (!p) return manageScreen();
      const actions: Action[] = [];
      const rows: Row[] = JUKEBOX_QUALITIES.map((q) => {
        const at = actions.push({ label: qualityBadge(q), key: `quality:${q}`, run: () => chooseQuality(id, q) }) - 1;
        const size = playlistEstimate(p, q, new Map());
        return { text: qualityBadge(q), detail: q === 'audio' ? t('Pochette ou visualiseur sur le fronton') : t('Le clip sur le fronton'), aside: size ? estimateText(size) : undefined, check: q === p.quality ? 'on' : 'off', current: q === p.quality, action: at, pick: true };
      });
      actions.push({ label: t('Retour aux playlists'), icon: 'back', key: 'back', run: toManage(id) });
      return {
        heading: t('Qualité sur la borne'),
        icon: 'quality',
        subheading: p.name,
        lead: t('Pour les morceaux téléchargés sur la borne. En ligne, YouTube choisit la qualité. Un morceau partagé par plusieurs playlists est gardé dans la meilleure qualité demandée.'),
        variant: 'jukebox jukebox-quality', app: app(),
        sections: [{ kind: 'jb-fields jb-quality', options: true, rows }],
        actions,
        back: toManage(id),
      };
    };
    display(build, Math.max(0, JUKEBOX_QUALITIES.indexOf(playlistOf(id)?.quality ?? '1080p')));
  }

  function chooseQuality(id: string, q: JukeboxQuality): void {
    const change = jb.setQuality(id, q);
    if (!change.ok) return open(id);
    if (!change.savings) return open(id);
    const savings = change.savings;
    // Passage au son seul : les vidéos déjà sur la borne qu'aucune autre playlist ne veut, à libérer ou garder.
    display(
      () => ({
        heading: t('Libérer les vidéos ?'),
        icon: 'quality',
        subheading: playlistOf(id)?.name,
        lead: tn(savings.songs.length, 'La playlist passe au son seul. {n} vidéo déjà sur la borne ne sert plus qu’à elle : {size} à libérer. Le son reste.', 'La playlist passe au son seul. {n} vidéos déjà sur la borne ne servent plus qu’à elle : {size} à libérer. Le son reste.', { size: formatSize(savings.bytes) }),
        variant: 'jukebox jukebox-confirm', app: app(),
        sections: [],
        actions: [
          { label: t('Libérer {size}', { size: formatSize(savings.bytes) }), icon: 'broom', key: 'free', run: () => {
            const freed = jb.removeVideos(savings.songs);
            flash = { text: t('Son seul · {size} libérés', { size: formatSize(freed) }), tone: 'ok' };
            open(id);
          } },
          { label: t('Garder les vidéos'), icon: 'back', key: 'keep', run: toManage(id) },
        ],
        back: toManage(id),
      }),
      0,
    );
  }

  function openDownloadAll(id: string): void {
    const build = (): Built => {
      const p = playlistOf(id);
      if (!p) return manageScreen();
      const plan = downloadAllPlan(p, jb.songs());
      const ability = host.ability();
      const blocker = downloadBlocker(ability, plan.bytes);
      const files = p.tracks.filter((tr) => tr.source === 'file').length;
      return {
        heading: t('Tout télécharger ?'),
        icon: 'download',
        subheading: p.name,
        lead: [
          tn(plan.songs, '{n} morceau en ligne passe sur la borne, en {quality} : ≈ {size}.', '{n} morceaux en ligne passent sur la borne, en {quality} : ≈ {size}.', { quality: qualityBadge(p.quality), size: formatSize(plan.bytes) }),
          t('Ils se liront sans réseau et sans publicité YouTube.'),
          ...(files ? [tn(files, 'Le fichier local garde sa source.', 'Les {n} fichiers locaux gardent leur source.')] : []),
          ...(ability.free !== undefined ? [t('{size} libres sur le disque.', { size: formatSize(ability.free) })] : []),
        ].join(' '),
        variant: 'jukebox jukebox-confirm', app: app(),
        sections: [],
        actions: [
          { label: t('Tout télécharger'), icon: 'download', key: 'go', ...(blocker ? { tone: 'quiet' as const, detail: blocker } : {}), run: () => {
            if (blocker) return;
            const change = jb.downloadAll(id);
            if (change.ok) flash = { text: tn(change.enqueue.length, '{n} morceau en téléchargement : suis-les dans Téléchargements.', '{n} morceaux en téléchargement : suis-les dans Téléchargements.'), tone: 'ok' };
            open(id);
          } },
          { label: t('Annuler'), icon: 'close', key: 'cancel', run: toManage(id) },
        ],
        back: toManage(id),
      };
    };
    display(build, 0);
  }

  function openFree(id: string): void {
    const build = (): Built => {
      const p = playlistOf(id);
      if (!p) return manageScreen();
      const u = jb.usage().playlists.get(id);
      const freeable = u?.freeable ?? 0;
      const shared = (u?.bytes ?? 0) - freeable;
      return {
        heading: t('Libérer la place ?'),
        icon: 'globe',
        subheading: p.name,
        lead: [
          t('Les morceaux téléchargés de la playlist repassent en ligne : ils demanderont le réseau, et YouTube pourra y passer des publicités.'),
          freeable ? t('{size} rendus au disque.', { size: formatSize(freeable) }) : t('Aucune place rendue : ses morceaux servent aussi à d’autres playlists.'),
          ...(shared > 0 ? [t('{size} restent sur le disque pour d’autres playlists.', { size: formatSize(shared) })] : []),
          t('Les fichiers locaux gardent leur source.'),
        ].join(' '),
        variant: 'jukebox jukebox-confirm', app: app(),
        sections: [],
        actions: [
          { label: freeable ? t('Libérer {size}', { size: formatSize(freeable) }) : t('Repasser en ligne'), icon: 'globe', key: 'go', run: () => {
            const change = jb.freePlace(id);
            if (change.ok) flash = { text: t('« {name} » repasse en ligne · {size} libérés', { name: p.name, size: formatSize(change.freed) }), tone: 'ok' };
            open(id);
          } },
          { label: t('Annuler'), icon: 'close', key: 'cancel', run: toManage(id) },
        ],
        back: toManage(id),
      };
    };
    display(build, 1);
  }

  async function resync(id: string): Promise<void> {
    const p = playlistOf(id);
    if (!p || syncing.has(id)) return;
    syncing.add(id);
    host.redraw();
    try {
      const r = await jb.resync(id);
      if (!r.ok) flash = { text: t('« {name} » : synchronisation impossible · {reason}', { name: p.name, reason: r.reason }), tone: 'warning' };
      else {
        const parts = [r.added.length ? tn(r.added.length, '{n} nouveauté ajoutée', '{n} nouveautés ajoutées') : undefined, r.removed.length ? tn(r.removed.length, '{n} morceau retiré de YouTube', '{n} morceaux retirés de YouTube') : undefined, r.back.length ? tn(r.back.length, '{n} morceau revenu', '{n} morceaux revenus') : undefined].filter(Boolean);
        flash = { text: t('« {name} » à jour · {news}', { name: p.name, news: parts.length ? parts.join(' · ') : t('rien de nouveau') }), tone: 'ok' };
      }
    } finally {
      syncing.delete(id);
      host.redraw();
    }
  }

  // ---------- Morceaux et correction des informations ----------

  const FROM: Record<string, () => string> = {
    manual: () => t('Corrigé à la main'),
    tags: () => t('D’après YouTube ou les étiquettes du fichier'),
    title: () => t('D’après le titre de la vidéo ou le nom du fichier'),
    channel: () => t('D’après la chaîne de la vidéo'),
  };

  function trackRow(v: TrackView, action: number): Row {
    const info = v.info;
    return {
      text: info.title,
      detail: [info.artist, info.album].filter(Boolean).join(' · ') || t('Artiste inconnu'),
      sub: v.status.playable ? v.status.label : (v.status.reason ?? v.status.label),
      aside: formatTrackTime(v.track.duration),
      icon: SOURCE_ICON[v.track.source],
      // Toujours une vignette (l'icône à défaut d'image) : les lignes restent alignées.
      thumb: imageUrl(v.image) ?? 'music',
      ...(v.status.playable ? {} : { tone: 'quiet' as const }),
      ...(v.status.percent !== undefined ? { progress: { value: v.status.percent / 100 } } : {}),
      action,
      pick: true,
    };
  }

  function openTracks(id: string, focus?: string, note?: Flash): void {
    chosen = id;
    const build = (): Built => {
      const p = playlistOf(id);
      if (!p) return manageScreen();
      const views = jb.views(id);
      const actions: Action[] = [];
      const rows = views.map((v) => trackRow(v, actions.push({ label: v.info.title, key: `track:${v.track.key}`, opens: false /* une ligne par morceau : des données */, run: () => openTrack(id, v.track.key) }) - 1));
      const youtube = youtubeBlocker(host.ability());
      actions.push({ label: t('Ajouter de YouTube'), icon: 'link', key: 'import', ...(youtube ? quiet(youtube) : { detail: t('Un lien de vidéo ou de playlist') }), run: () => (youtube ? undefined : host.account ? openImportStart(id) : askLink('', undefined, id)) });
      actions.push({ label: t('Ajouter des fichiers'), icon: 'folder', key: 'files', detail: t('Un fichier ou un dossier'), opens: false /* choix de fichiers pour une playlist */, run: () => openFiles(id) });
      actions.push({ label: t('Retour aux playlists'), icon: 'back', key: 'back', run: toManage(id) });
      return {
        heading: p.name,
        icon: 'jukebox',
        subheading: [playlistFacts(p, jb.usage().playlists.get(id)), playlistSecondLine(p)].join(' · '),
        variant: 'jukebox jukebox-tracks', app: app(),
        sections: [
          // Ce qui vient d'arriver (un morceau déplacé vers une autre playlist), en tête.
          ...(note ? [{ kind: 'jb-flash', rows: [{ text: note.text, tone: note.tone, icon: note.tone === 'ok' ? ('check' as const) : ('alert' as const) }] }] : []),
          { title: t('Morceaux'), kind: 'jb-tracks', rows: rows.length ? rows : [{ text: t('Playlist vide'), detail: t('Importe de YouTube ou ajoute tes fichiers.'), tone: 'quiet' }] },
        ],
        actions,
        back: toManage(id),
        listStart: t('corriger les informations'),
      };
    };
    const at = focus ? jb.views(id).findIndex((v) => v.track.key === focus) : 0;
    display(build, Math.max(0, at));
  }

  function openTrack(id: string, key: string, at = 0, note?: Flash): void {
    const build = (): Built => {
      const p = playlistOf(id);
      const v = jb.views(id).find((x) => x.track.key === key);
      if (!p || !v) return manageScreen();
      const info: TrackInfo = v.info;
      const correction = store().corrections[songKey(v.track)];
      const actions: Action[] = [];
      const field = (name: 'title' | 'artist' | 'album', label: string): Row => {
        const value = info[name];
        const from = name === 'title' ? info.from.title : info.from[name];
        const index = actions.push({ label, key: `field:${name}`, icon: 'edit', run: () => askField(id, key, name, label) }) - 1;
        return { text: label, detail: value ?? t('Inconnu'), sub: from ? FROM[from]!() : t('Rien à reprendre de YouTube'), icon: 'edit', action: index, pick: true, ...(from === 'manual' ? { badges: [t('Corrigé')] } : {}) };
      };
      const rows = [field('title', t('Titre')), field('artist', t('Artiste')), field('album', t('Album'))];
      actions.push({ label: t('Reprendre les informations de YouTube'), icon: 'restore', key: 'restore', ...(correction ? { detail: t('La correction est retirée dans toutes les playlists') } : { tone: 'quiet' as const, detail: t('Aucune correction') }), run: () => {
        if (!correction) return;
        jb.commit(setCorrection(store(), songKey(v.track), { title: '', artist: '', album: '' }));
      } });
      const at = p.tracks.findIndex((tr) => tr.key === key);
      const move = (delta: number) => void jb.commit(moveTrack(store(), id, key, delta, new Date()));
      actions.push({ label: t('Monter'), icon: 'move-up', key: 'up', ...(at <= 0 ? quiet(t('Déjà en tête')) : { detail: t('Place {n} sur {total}', { n: at + 1, total: p.tracks.length }) }), run: () => (at <= 0 ? undefined : move(-1)) });
      actions.push({ label: t('Descendre'), icon: 'move-down', key: 'down', ...(at >= p.tracks.length - 1 ? quiet(t('Déjà en dernier')) : {}), run: () => (at >= p.tracks.length - 1 ? undefined : move(1)) });
      // Vers une autre playlist : à sa fin ; le fichier n'est jamais copié (bibliothèque unique).
      const others = store().playlists.length > 1 ? undefined : t('Aucune autre playlist : « Nouvelle playlist… » dans la liste');
      actions.push({ label: t('Déplacer vers…'), icon: 'move-right', key: 'transfer:move', opens: false /* sur un morceau : une donnée */, detail: others ?? t('Le morceau quitte « {name} »', { name: p.name }), run: () => openTransfer(id, key, 'move') });
      actions.push({ label: t('Copier vers…'), icon: 'layers', key: 'transfer:copy', opens: false /* sur un morceau : une donnée */, detail: others ?? t('Le morceau reste aussi ici'), run: () => openTransfer(id, key, 'copy') });
      actions.push({ label: t('Retirer de la playlist'), icon: 'trash', key: 'remove', detail: t('Le fichier ou la vidéo ne sont pas touchés'), run: () => {
        jb.commit(removeTrack(store(), id, key, new Date()));
        openTracks(id);
      } });
      actions.push({ label: t('Retour aux morceaux'), icon: 'back', key: 'back', run: toTracks(id, key) });
      const source = v.track.source === 'file' ? v.track.path! : `https://www.youtube.com/watch?v=${v.track.youtube}`;
      return {
        heading: info.title,
        icon: 'edit',
        subheading: [info.artist, p.name].filter(Boolean).join(' · '),
        lead: t('Ta correction l’emporte sur ce que dit YouTube ou le fichier, dans toutes les playlists où le morceau se trouve. Laisse un champ vide pour reprendre l’information d’origine.'),
        variant: 'jukebox jukebox-track', app: app(),
        sections: [
          ...(note ? [{ kind: 'jb-flash', rows: [{ text: note.text, tone: note.tone, icon: note.tone === 'ok' ? ('check' as const) : ('alert' as const) }] }] : []),
          { kind: 'jb-fields', options: true, rows: [...rows, { text: t('Source'), detail: v.track.source === 'file' ? source : v.track.title, sub: [v.status.playable ? v.status.label : (v.status.reason ?? v.status.label), ...(v.track.source === 'file' ? [] : [source])].join(' · '), icon: SOURCE_ICON[v.track.source], ...(v.status.playable ? {} : { tone: 'quiet' as const }) }] },
        ],
        actions,
        back: toTracks(id, key),
      };
    };
    display(build, at);
  }

  /**
   * « Déplacer vers… », « Copier vers… » : les autres playlists, Valider choisit ; « Nouvelle playlist… »
   * en crée une (de la qualité de l'origine). Une playlist qui a déjà le morceau est grisée, avec sa
   * raison : rien n'est doublé. Le morceau en cours de lecture continue sans coupure (le lecteur suit).
   */
  function openTransfer(id: string, key: string, mode: 'move' | 'copy'): void {
    const done = (to: string) => {
      const title = jb.views(id).find((x) => x.track.key === key)?.info.title ?? '';
      const change = jb.transferTrack(id, key, to, mode);
      const target = playlistOf(to)?.name ?? '';
      if (!change.ok) return void openTrack(id, key, 0, { text: change.reason, tone: 'warning' });
      if (mode === 'move') openTracks(id, change.transfer.next, { text: t('« {title} » déplacé vers « {name} »', { title, name: target }), tone: 'ok' });
      else openTrack(id, key, 0, { text: t('« {title} » copié dans « {name} »', { title, name: target }), tone: 'ok' });
    };
    const build = (): Built => {
      const p = playlistOf(id);
      const v = jb.views(id).find((x) => x.track.key === key);
      if (!p || !v) return manageScreen();
      const usage = jb.usage();
      const actions: Action[] = [];
      const rows: Row[] = store()
        .playlists.filter((x) => x.id !== id)
        .map((x) => {
          const already = hasSong(x, v.track);
          const at = actions.push({ label: x.name, key: `to:${x.id}`, ...(already ? quiet(t('Déjà dans cette playlist')) : {}), run: () => (already ? undefined : done(x.id)) }) - 1;
          return { text: x.name, detail: already ? t('Déjà dans cette playlist : rien n’est doublé') : playlistFacts(x, usage.playlists.get(x.id)), aside: qualityBadge(x.quality), thumb: playlistImage(x.id) ?? 'music', action: at, pick: true, ...(already ? { tone: 'quiet' as const } : {}) };
        });
      actions.push({ label: t('Nouvelle playlist…'), icon: 'plus', key: 'new', detail: t('Le morceau y entre le premier'), run: () => askTransferName(id, key, mode, freePlaylistName(store(), v.info.artist ?? t('Nouvelle playlist')), done) });
      actions.push({ label: t('Retour au morceau'), icon: 'back', key: 'back', opens: false /* revient au morceau */, run: () => openTrack(id, key) });
      return {
        heading: mode === 'move' ? t('Déplacer vers…') : t('Copier vers…'),
        icon: mode === 'move' ? 'move-right' : 'layers',
        subheading: [v.info.title, p.name].join(' · '),
        lead: mode === 'move' ? t('Le morceau quitte « {name} » et s’ajoute à la fin de la playlist choisie.', { name: p.name }) : t('Le morceau reste dans « {name} » et s’ajoute aussi à la fin de la playlist choisie. Le fichier n’est pas copié.', { name: p.name }),
        variant: 'jukebox jukebox-target', app: app(),
        sections: rows.length ? [{ kind: 'jb-playlists', rows }] : [{ kind: 'jb-flash', rows: [{ text: t('Aucune autre playlist'), detail: t('« Nouvelle playlist… » en crée une pour ce morceau.'), tone: 'quiet', icon: 'info' }] }],
        actions,
        back: () => openTrack(id, key),
        ...(rows.length ? { listStart: mode === 'move' ? t('déplacer ici') : t('copier ici') } : {}),
      };
    };
    // Le curseur sur la première playlist qui peut le recevoir.
    const track = jb.views(id).find((v) => v.track.key === key)?.track;
    const first = track ? store().playlists.filter((x) => x.id !== id).findIndex((x) => !hasSong(x, track)) : 0;
    display(build, Math.max(0, first));
  }

  /** Nom de la playlist créée pour un morceau déplacé ou copié ; elle prend la qualité de l'origine. */
  function askTransferName(id: string, key: string, mode: 'move' | 'copy', value: string, done: (to: string) => void, problem?: string): void {
    ask(t('Nouvelle playlist'), t('Nom de la playlist'), value, (name) => {
      if (name === undefined) return openTransfer(id, key, mode);
      const created = createPlaylist(store(), name, new Date(), { quality: playlistOf(id)?.quality ?? JUKEBOX_DEFAULT_QUALITY });
      if (!created.ok) return askTransferName(id, key, mode, name, done, created.reason);
      jb.commit(created.store);
      done(created.playlist.id);
    }, problem);
  }

  function askField(id: string, key: string, name: 'title' | 'artist' | 'album', label: string): void {
    const v = jb.views(id).find((x) => x.track.key === key);
    if (!v) return openTracks(id);
    ask(t('Corriger : {field}', { field: label }), label, v.info[name] ?? '', (value) => {
      if (value !== undefined) jb.commit(setCorrection(store(), songKey(v.track), { [name]: value }));
      openTrack(id, key, ['title', 'artist', 'album'].indexOf(name));
    }, t('Laisse vide pour reprendre l’information de YouTube ou du fichier.'));
  }

  // ---------- Fichiers locaux ----------

  const MEDIA_FILTER = () => ({ label: t('Musique et vidéos'), extensions: [...JUKEBOX_VIDEO_EXTENSIONS, ...JUKEBOX_AUDIO_EXTENSIONS] });

  /** Ajouter un fichier ou un dossier (sous-dossiers compris) à une playlist ; le nombre trouvé est annoncé avant l'ajout. */
  function openFiles(id: string): void {
    const scanPaths = async (paths: string[], mode: 'files' | 'folder') => {
      let scan: LocalScan | undefined;
      await host.task(t('Recherche des fichiers…'), () => {
        scan = jb.scanFiles(paths);
      });
      if (scan) openScan(id, scan, mode, paths);
    };
    const choose = async (mode: 'files' | 'folder') => {
      const title = mode === 'folder' ? t('Juke-box : choisir un dossier') : t('Juke-box : choisir des fichiers');
      picking = true;
      let paths: string[] | undefined;
      try {
        paths = host.landscape() && host.pickNative ? await host.pickNative(mode, title) : await host.pick({ title, icon: mode === 'folder' ? 'folder' : 'music', purpose: tLater('Fichiers du Juke-box'), mode, filter: MEDIA_FILTER(), start: 'desktop' });
      } finally {
        picking = false;
      }
      if (!paths?.length) return openFiles(id);
      await scanPaths(paths, mode);
    };
    const build = (): Built => {
      const p = playlistOf(id);
      if (!p) return manageScreen();
      const desk = host.landscape() && Boolean(host.pickNative);
      return {
        heading: t('Ajouter des fichiers'),
        icon: 'folder',
        subheading: p.name,
        lead: desk ? t('L’explorateur de Windows s’ouvre : choisis des fichiers, ou un dossier entier. Les fichiers sont lus à leur emplacement, rien n’est copié.') : t('Le sélecteur de fichiers s’ouvre : choisis des fichiers, ou un dossier entier. Les fichiers sont lus à leur emplacement, rien n’est copié.'),
        variant: 'jukebox jukebox-files', app: app(),
        // Fichiers ou dossiers glissés sur la fenêtre (bureau) : relevés comme ceux qu'on choisit.
        drop: (paths) => void scanPaths(paths, paths.length === 1 ? 'folder' : 'files'),
        sections: [
          {
            title: t('Formats acceptés'),
            rows: [
              { text: t('Vidéos'), detail: JUKEBOX_VIDEO_EXTENSIONS.map((x) => (x === 'webm' ? 'WebM' : x.toUpperCase())).join(', '), sub: t('Le clip sur le fronton, avec son son'), icon: 'video' },
              { text: t('Sons'), detail: JUKEBOX_AUDIO_EXTENSIONS.map((x) => x.toUpperCase()).join(', '), sub: t('La pochette du fichier ou du dossier, sinon un visualiseur'), icon: 'music' },
              { text: t('Dossiers'), detail: t('Sous-dossiers compris ; les autres fichiers sont ignorés'), icon: 'folder' },
            ],
          },
        ],
        actions: [
          { label: desk ? t('Choisir des fichiers dans l’explorateur…') : t('Choisir des fichiers…'), icon: 'music', key: 'pick-files', run: () => void choose('files') },
          { label: desk ? t('Choisir un dossier dans l’explorateur…') : t('Choisir un dossier…'), icon: 'folder', key: 'pick-folder', run: () => void choose('folder') },
          { label: t('Retour aux playlists'), icon: 'back', key: 'back', run: toManage(id) },
        ],
        back: toManage(id),
      };
    };
    display(build, 0);
  }

  /** Ce que le relevé a trouvé : acceptés, refusés avec leur raison, puis l'ajout explicite. */
  function openScan(id: string, scan: LocalScan, mode: 'files' | 'folder', chosen: readonly string[]): void {
    const SHOWN = 120;
    // Le dossier d'un fichier, dit depuis ce qu'on a choisi (« Onde Violette\Bonus ») ; à défaut, son nom.
    const base = chosen.length === 1 ? chosen[0]! : path.dirname(chosen[0] ?? '');
    const where = (file: string) => {
      const rel = path.relative(base, path.dirname(file));
      return rel && !rel.startsWith('..') && !path.isAbsolute(rel) ? rel : path.basename(path.dirname(file));
    };
    const build = (): Built => {
      const p = playlistOf(id);
      if (!p) return manageScreen();
      const have = new Set(p.tracks.filter((tr) => tr.source === 'file').map((tr) => songKey(tr)));
      const fresh = scan.files.filter((f) => !have.has(songKey({ source: 'file', path: f.path })));
      const already = scan.files.length - fresh.length;
      const sections: Section[] = [];
      const accepted: Row[] = scan.files.slice(0, SHOWN).map((f) => ({
        text: path.basename(f.path),
        detail: [f.media === 'video' ? t('Vidéo') : t('Son'), formatSize(f.bytes), where(f.path)].join(' · '),
        icon: f.media === 'video' ? 'video' : 'music',
        check: 'on' as const,
        ...(have.has(songKey({ source: 'file', path: f.path })) ? { tone: 'quiet' as const, sub: t('Déjà dans la playlist') } : {}),
      }));
      sections.push({ title: tn(scan.files.length, '{n} fichier accepté', '{n} fichiers acceptés'), kind: 'jb-found', rows: accepted.length ? accepted : [{ text: t('Aucun fichier de musique ou de vidéo'), detail: acceptedFormatsText(), tone: 'quiet' }], more: Math.max(0, scan.files.length - SHOWN) });
      if (scan.refused.length || scan.missing.length) {
        sections.push({
          title: tn(scan.refused.length + scan.missing.length, '{n} refusé', '{n} refusés'),
          kind: 'jb-refused',
          rows: [
            ...scan.refused.slice(0, SHOWN).map((r) => ({ text: path.basename(r.path), detail: where(r.path), sub: r.text, check: 'skip' as const, tone: 'quiet' as const })),
            ...scan.missing.map((m) => ({ text: path.basename(m) || m, detail: m, sub: t('Introuvable'), check: 'skip' as const, tone: 'quiet' as const })),
          ],
          more: Math.max(0, scan.refused.length - SHOWN),
        });
      }
      sections.push({ title: t('Formats acceptés'), rows: [{ text: acceptedFormatsText(), icon: 'info' }] });
      const label = tn(fresh.length, 'Ajouter {n} fichier à « {name} »', 'Ajouter {n} fichiers à « {name} »', { name: p.name });
      return {
        heading: t('Ajouter des fichiers'),
        icon: 'folder',
        subheading: p.name,
        lead: [localScanSummary(scan), ...(already ? [tn(already, '{n} déjà dans la playlist', '{n} déjà dans la playlist')] : []), ...(scan.ignored ? [tn(scan.ignored, '{n} autre fichier ignoré (images, textes…)', '{n} autres fichiers ignorés (images, textes…)')] : [])].join(' · '),
        variant: 'jukebox jukebox-scan', app: app(),
        sections,
        actions: [
          { label, icon: 'plus', key: 'add', ...(fresh.length ? {} : { tone: 'quiet' as const, detail: scan.files.length ? t('Tous ces fichiers sont déjà dans la playlist') : t('Aucun fichier à ajouter') }), run: () => {
            if (!fresh.length) return;
            const change = jb.addFiles(id, { files: fresh });
            if (change.ok) flash = { text: tn(change.added.length, '{n} fichier ajouté à « {name} »', '{n} fichiers ajoutés à « {name} »', { name: p.name }), tone: 'ok' };
            open(id);
          } },
          { label: mode === 'folder' ? t('Choisir un autre dossier') : t('Choisir d’autres fichiers'), icon: 'folder', key: 'again', opens: false /* relance le choix de fichiers */, run: () => openFiles(id) },
          { label: t('Annuler'), icon: 'close', key: 'cancel', run: toManage(id) },
        ],
        back: () => openFiles(id),
      };
    };
    display(build, 0);
  }

  // ---------- Import de YouTube ----------

  /**
   * Départ de l'import : taper ou coller un lien, les playlists du compte YouTube, chercher sur
   * YouTube, le compte. `prefer` : la playlist qui reçoit l'import (lancé depuis ses morceaux).
   */
  function openImportStart(prefer?: string): void {
    const back = prefer ? toTracks(prefer) : () => open();
    const build = (): Built => {
      const account = host.account;
      const connected = Boolean(account?.state().connected);
      const actions: Action[] = [];
      const add = (a: Action) => actions.push(a) - 1;
      const rows: Row[] = [];
      const linkAt = add({ label: t('Taper ou coller un lien'), key: 'link', icon: 'link', run: () => askLink('', undefined, prefer) });
      rows.push({ text: t('Taper ou coller un lien'), detail: t('Au clavier, un lien entier ou l’identifiant ; au téléphone, colle le lien'), icon: 'link', action: linkAt, pick: true });
      if (account) {
        // En cours de lecture ou non relu : on ne dit jamais « pas connecté » sans le savoir.
        const unsure = account.state().checking ? t('Vérification de la connexion…') : account.state().unread ? accountUnreadText() : undefined;
        const mineReason = connected ? undefined : (unsure ?? t('Compte YouTube pas connecté : « Compte YouTube », puis « Se connecter à YouTube »'));
        const mineAt = add({ label: t('Mes playlists YouTube'), key: 'mine', icon: 'list', opens: false /* lit les playlists du compte par le réseau */, run: () => (mineReason ? undefined : openMine(prefer)), ...(mineReason ? quiet(mineReason) : {}) });
        rows.push({ text: t('Mes playlists YouTube'), detail: mineReason ?? t('Privées, « J’aime » et « À regarder plus tard » comprises'), icon: 'list', action: mineAt, pick: true, ...(mineReason ? { tone: 'quiet' as const } : {}) });
        const searchAt = add({ label: t('Chercher sur YouTube'), key: 'search', icon: 'search', run: () => askSearch(prefer) });
        rows.push({ text: t('Chercher sur YouTube'), detail: connected ? t('Morceaux et playlists, avec ton compte') : t('Morceaux et playlists, avec ou sans compte'), icon: 'search', action: searchAt, pick: true });
        const accountAt = add({ label: t('Compte YouTube'), key: 'account', icon: 'account', opens: false /* construction locale (retour, relecture du compte) */, run: () => openAccount(toStart(prefer)) });
        rows.push({ text: t('Compte YouTube'), detail: accountText(), icon: 'account', action: accountAt, pick: true });
      }
      add({ label: prefer ? t('Retour aux morceaux') : t('Retour aux playlists'), icon: 'back', key: 'back', run: back });
      const sections: Section[] = [];
      if (flash) sections.push({ kind: 'jb-flash', rows: [{ text: flash.text, tone: flash.tone, icon: flash.tone === 'ok' ? 'check' : 'info' }] });
      sections.push({ kind: 'jb-global', options: true, rows });
      return {
        heading: t('Importer de YouTube'),
        icon: 'jukebox',
        subheading: t('YouTube → ton Juke-box'),
        variant: 'jukebox jukebox-start',
        app: app(),
        sections,
        actions,
        back,
      };
    };
    host.account?.refresh();
    display(build, 0);
  }

  /**
   * Le lien, par le clavier à l'écran : rempli depuis le téléphone, ou au clavier (Ctrl+V). Le champ
   * commence par l'adresse d'une vidéo (bascule « Vidéo / Playlist ») : on tape un identifiant ; une
   * adresse entière, tapée ou collée, remplace ce début.
   */
  function askLink(value = '', problem?: string, prefer?: string): void {
    const phone = host.phone?.();
    flash = undefined;
    ask(
      t('Importer de YouTube'),
      t('Lien d’un morceau, d’une vidéo ou d’une playlist'),
      value,
      (link) => {
        if (!link?.trim()) return host.account ? openImportStart(prefer) : open();
        startImport(link, 'prompt', prefer);
      },
      problem ?? (phone ? t('Colle le lien sur le téléphone, puis Envoyer. Dans YouTube : Partager, puis Copier le lien.') : t('Colle un lien entier avec Ctrl+V, ou tape l’identifiant d’une vidéo ou d’une playlist (PL…, OLAK5uy_…). Dans YouTube : Partager, puis Copier le lien.')),
      {
        prefixes: [
          { label: t('Vidéo'), text: JUKEBOX_LINK_PREFIXES.video },
          { label: t('Playlist'), text: JUKEBOX_LINK_PREFIXES.playlist },
        ],
      },
    );
  }

  /** « Chercher sur YouTube » (jukebox-search.ts) ; un résultat choisi ouvre l'import, qui y ramène. */
  const search = host.account
    ? createJukeboxSearch({
        account: host.account,
        ...(host.preview ? { preview: host.preview } : {}),
        ...(host.phone ? { phone: () => host.phone!() } : {}),
        ask,
        display,
        showing: (build) => host.showing(build),
        redraw: () => host.redraw(),
        cursor: () => host.cursor(),
        app,
        thumb: (video) => imageUrl(jb.onlineThumb(video)),
        onCabinet: (video) => jb.songs().has(video),
        canListen,
        listening,
        listeningLine,
        openImport: (link, back) => startImport(link, 'recherche', searchPrefer, back),
      })
    : undefined;
  /** La playlist visée quand la recherche part de ses morceaux. */
  let searchPrefer: string | undefined;
  function askSearch(prefer?: string, back: () => void = toStart(prefer)): void {
    flash = undefined;
    searchPrefer = prefer;
    search?.ask(back);
  }

  // ---------- Compte YouTube ----------

  /** L'état du compte en une ligne : connecté, ou pas (et pourquoi). */
  function accountText(): string {
    const account = host.account;
    const state = account?.state();
    if (state?.signingIn) return t('Connexion en cours dans Microsoft Edge');
    if (state?.checking) return t('Vérification de la connexion…');
    if (state?.unread) return accountUnreadText();
    if (state?.connected) return t('Connecté : tes playlists privées, « J’aime » et « À regarder plus tard » sont accessibles');
    const missing = account?.edgeMissing();
    if (missing) return missing;
    return t('Pas connecté : tes playlists privées, « J’aime » et « À regarder plus tard » restent inaccessibles');
  }

  /** Le compte YouTube : son état, la connexion dans Edge, ses playlists, la déconnexion. */
  function openAccount(backTo: () => void): void {
    const account = host.account;
    if (!account) return backTo();
    const toAccount = () => openAccount(backTo);
    const build = (): Built => {
      const state = account.state();
      const actions: Action[] = [];
      const add = (a: Action) => actions.push(a) - 1;
      const sections: Section[] = [];
      if (flash) sections.push({ kind: 'jb-flash', rows: [{ text: flash.text, tone: flash.tone, icon: flash.tone === 'ok' ? 'check' : flash.tone === 'warning' ? 'alert' : 'info' }] });
      // « Pas connecté » ne s'affiche jamais sans raison quand une connexion vient d'échouer.
      else if (!state.connected && !state.unread && state.problem) sections.push({ kind: 'jb-flash', rows: [{ text: t('Pas de connexion à YouTube'), detail: state.problem, tone: 'warning', icon: 'alert' }] });
      const title = state.connected ? t('Compte YouTube connecté') : state.checking ? t('Vérification de la connexion…') : state.unread ? t('Connexion pas vérifiée') : t('Pas connecté');
      sections.push({ kind: 'jb-summary', rows: [{ text: title, detail: accountText(), icon: 'account', tone: state.connected ? 'ok' : state.unread ? 'warning' : 'quiet' }] });
      const missing = account.edgeMissing();
      const signIn = (label: string, detail: string, tone?: Tone) =>
        add({ label, icon: 'account', key: 'signin', run: () => (missing ? undefined : openSignIn(toAccount)), ...(missing ? quiet(missing) : { detail, ...(tone ? { tone } : {}) }) });
      if (state.connected) {
        add({ label: t('Mes playlists YouTube'), icon: 'list', key: 'mine', opens: false /* lit les playlists du compte par le réseau */, run: () => openMine(undefined, toAccount) });
        add({ label: t('Chercher sur YouTube'), icon: 'search', key: 'search', run: () => askSearch(undefined, toAccount) });
        signIn(t('Se reconnecter'), t('Rouvre Microsoft Edge, si YouTube ne reconnaît plus la connexion ou pour changer de compte'));
        add({ label: t('Se déconnecter'), icon: 'unlock', key: 'signout', detail: t('Efface la connexion gardée par Cyber Pinball (le profil d’Edge du Juke-box)'), run: () => void signOut() });
      } else {
        signIn(t('Se connecter à YouTube'), t('Microsoft Edge s’ouvre sur l’écran des navigateurs : connecte-toi, puis ferme-le'), 'ok');
        add({ label: t('Chercher sur YouTube'), icon: 'search', key: 'search', run: () => askSearch(undefined, toAccount) });
      }
      add({ label: t('Retour'), icon: 'back', key: 'back', run: backTo });
      return {
        heading: t('Compte YouTube'),
        icon: 'account',
        subheading: t('Tes playlists, privées comprises'),
        lead: t('La connexion se fait dans Microsoft Edge, comme sur n’importe quel PC : Cyber Pinball ne voit jamais ton mot de passe et ne garde que la connexion.'),
        variant: 'jukebox jukebox-account',
        app: app(t('Compte YouTube')),
        sections,
        actions,
        back: backTo,
      };
    };
    flash = undefined;
    void account.refresh();
    display(build, 0);
  }

  async function signOut(): Promise<void> {
    await host.account?.signOut();
    flash = { text: t('Déconnecté : la connexion gardée par Cyber Pinball est effacée.'), tone: 'ok' };
    host.redraw();
  }

  /**
   * Connexion dans Edge : Edge s'ouvre sur l'écran des navigateurs ; cet écran dit quoi faire et
   * attend qu'il se ferme (« J'ai fini », Retour, ou la croix d'Edge), puis revient au compte.
   */
  function openSignIn(backTo: () => void): void {
    const opened = host.signIn?.();
    if (!opened) return backTo();
    if (!opened.ok) {
      flash = { text: opened.reason, tone: 'warning' };
      return backTo();
    }
    const { session } = opened;
    let closing = false;
    const finish = () => {
      closing = true;
      session.finish();
      host.redraw();
    };
    const build = (): Built => {
      const actions: Action[] = [];
      const sections: Section[] = [];
      const where = opened.screen ? t('Edge est ouvert sur l’écran « {screen} ».', { screen: opened.screen }) : t('Edge est ouvert sur l’écran des navigateurs.');
      if (closing) sections.push({ kind: 'jb-wait', rows: [{ text: t('Fermeture d’Edge et lecture de la connexion…'), icon: 'refresh', progress: { busy: true } }] });
      else {
        // Le téléphone d'abord : son QR code en grand, ou ses gestes quand il est connecté (bloc remote, en tête).
        const phone = host.remoteBar?.();
        sections.push({
          kind: 'jb-summary',
          rows: [
            { text: where, detail: t('Connecte-toi à YouTube avec ton compte Google, puis ferme Edge.'), icon: 'account', tone: 'ok' },
            ...(phone ? [] : [{ text: t('Au téléphone'), detail: t('Le pavé tactile est la souris d’Edge, le clavier y tape.'), icon: 'phone' as const }]),
            { text: t('Avec les boutons de la borne'), detail: t('Flippers : champ précédent ou suivant · Valider : Entrée · Retour : fermer Edge'), icon: 'gamepad' },
          ],
        });
        if (opened.notice) sections.push({ kind: 'jb-flash', rows: [{ text: opened.notice, tone: 'warning', icon: 'alert' }] });
        actions.push({ label: t('J’ai fini'), icon: 'check', key: 'done', tone: 'ok', detail: t('Ferme Edge et garde la connexion'), run: finish });
        actions.push({ label: t('Ramener Edge devant'), icon: 'refresh', key: 'front', run: () => session.front() });
      }
      return {
        heading: t('Se connecter à YouTube'),
        icon: 'account',
        subheading: t('Dans Microsoft Edge'),
        variant: 'jukebox jukebox-signin',
        app: app(t('Compte YouTube')),
        sections,
        actions,
        back: finish,
        ...(!closing && host.remoteBar?.() ? { remote: host.remoteBar()!, remoteWording: { offer: t('Scanne pour piloter Edge avec ton téléphone'), paired: [t('Pavé tactile : la souris d’Edge · Clavier : il tape dans Edge')] } } : {}),
      };
    };
    display(build, 0);
    void session.done.then((s) => {
      flash = s.connected ? { text: t('Compte YouTube connecté.'), tone: 'ok' } : { text: host.account?.state().unread ? accountUnreadText() : t('Edge refermé sans connexion à YouTube : rien n’a été gardé.'), tone: 'warning' };
      if (host.showing(build)) backTo();
      else host.redraw();
    });
  }

  /** Les playlists du compte : J'aime, À regarder plus tard, puis les siennes ; Valider ouvre l'import. */
  function openMine(prefer?: string, backTo?: () => void): void {
    const account = host.account;
    if (!account) return;
    const state: { phase: 'loading' | 'ready' | 'failed'; lists?: AccountPlaylist[]; reason?: string; abort: AbortController } = { phase: 'loading', abort: new AbortController() };
    const leave = () => {
      state.abort.abort();
      (backTo ?? (() => openImportStart(prefer)))();
    };
    const build = (): Built => {
      const actions: Action[] = [];
      const sections: Section[] = [];
      if (state.phase === 'loading') sections.push({ kind: 'jb-wait', rows: [{ text: t('Lecture de tes playlists…'), detail: t('Avec la connexion gardée, en lecture seule. Rien n’est téléchargé.'), icon: 'refresh', progress: { busy: true } }] });
      else if (state.phase === 'failed') {
        sections.push({ kind: 'jb-flash', rows: [{ text: t('Lecture impossible'), detail: state.reason, tone: 'warning', icon: 'alert' }] });
        actions.push({ label: t('Réessayer'), icon: 'refresh', key: 'retry', opens: false /* relance la lecture réseau */, run: () => openMine(prefer, backTo) });
      } else {
        const rows = state.lists!.map((p): Row => {
          const at = actions.push({ label: p.title, key: `list:${p.list}`, run: () => startImport(`https://www.youtube.com/playlist?list=${p.list}`, 'compte', prefer) }) - 1;
          const detail = [p.personal ? t('Playlist personnelle') : undefined, p.count !== undefined ? tn(p.count, '{n} vidéo', '{n} vidéos') : undefined].filter(Boolean).join(' · ');
          return { text: p.title, ...(detail ? { detail } : {}), thumb: 'music', action: at, pick: true };
        });
        sections.push({ title: tn(state.lists!.length, '{n} playlist', '{n} playlists'), kind: 'jb-playlists', rows });
      }
      actions.push({ label: t('Retour'), icon: 'back', key: 'back', run: leave });
      return {
        heading: t('Mes playlists YouTube'),
        icon: 'list',
        subheading: t('Compte YouTube'),
        variant: 'jukebox jukebox-mine',
        app: app(t('Compte YouTube')),
        sections,
        actions,
        back: leave,
        ...(state.phase === 'ready' ? { listStart: t('importer') } : {}),
      };
    };
    display(build, 0);
    void account.playlists(state.abort.signal).then((r) => {
      if (state.abort.signal.aborted) return;
      if (r.ok) {
        state.phase = 'ready';
        state.lists = r.lists;
      } else {
        state.phase = 'failed';
        state.reason = r.reason;
      }
      if (host.showing(build)) display(build, 0);
    });
  }

  /** L'écran d'import, le curseur sur « Importer » quand l'analyse est faite (sinon sur sa première action). */
  function showImport(): void {
    const at = importScreen().actions.findIndex((a) => a.key === 'import');
    display(importScreen, Math.max(0, at));
  }

  /** Un lien qui porte une vidéo et une playlist : laquelle des deux importer (le morceau d'abord). */
  function chooseLink(choices: LinkChoice[], from: ImportState['from'], prefer?: string, back?: () => void): void {
    const leave = back ?? (() => open(prefer ?? chosen));
    const build = (): Built => {
      const actions: Action[] = [];
      const rows: Row[] = choices.map((c) => {
        const icon = c.key === 'one' ? ('music' as const) : ('list' as const);
        const at = actions.push({ label: c.label, key: `link:${c.key}`, icon, run: () => startImport(c.link, from, prefer, back) }) - 1;
        return { text: c.label, detail: c.detail, icon, action: at, pick: true };
      });
      actions.push({ label: t('Annuler'), icon: 'close', key: 'cancel', run: leave });
      return {
        heading: t('Importer de YouTube'),
        icon: 'jukebox',
        subheading: t('Ce lien montre un morceau dans une playlist'),
        variant: 'jukebox jukebox-start', app: app(),
        sections: [{ kind: 'jb-global', options: true, rows }],
        actions,
        back: leave,
      };
    };
    flash = undefined;
    current = undefined;
    jb.manageOpened(!host.landscape());
    display(build, 0);
  }

  /** Analyse un lien et ouvre l'écran d'import (aussi depuis « Récupérer »). */
  function startImport(link: string, from: ImportState['from'], prefer?: string, back?: () => void): void {
    current?.abort?.abort();
    const choices = linkChoices(link);
    if (choices) return chooseLink(choices, from, prefer, back);
    const state: ImportState = { link: link.trim(), from, phase: 'analyzing', abort: new AbortController(), ...(prefer ? { prefer } : {}), ...(back ? { back } : {}) };
    current = state;
    jb.manageOpened(!host.landscape());
    showImport();
    void analyze(state);
  }

  async function analyze(state: ImportState): Promise<void> {
    const signal = state.abort!.signal;
    const r = await jb.analyzeLink(state.link, signal);
    if (current !== state || signal.aborted) return;
    if (!r.ok) {
      state.phase = 'failed';
      state.reason = r.reason;
      host.redraw();
      return;
    }
    state.analysis = r.analysis;
    state.choices = defaultImportChoices(r.analysis, store(), state.prefer);
    state.phase = 'ready';
    // Seconde lecture (champs musicaux, vidéos bloquées) : l'import est déjà possible pendant ce temps.
    state.checking = !isVideoAnalysis(r.analysis);
    if (host.showing(importScreen)) showImport();
    else host.redraw();
    if (!state.checking) return;
    try {
      const detailed = await jb.details(r.analysis, undefined, signal);
      if (current !== state || signal.aborted || state.phase !== 'ready') return;
      state.analysis = detailed;
    } finally {
      state.checking = false;
      if (current === state) host.redraw();
    }
  }

  function entryRow(e: PlaylistEntry, checked: boolean, inTarget: boolean, action: number): Row {
    const guess = parseMusicTitle(e.title, e.channel);
    const title = e.track ?? guess.title;
    const artist = e.artist ?? guess.artist;
    if (e.unavailable) return { text: title, detail: t('{reason} · sautée', { reason: e.detail ?? e.title }), aside: t('Sauté'), check: 'skip', tone: 'quiet', thumb: 'music', action, pick: true };
    const listening = listeningLine(e.id);
    const st = host.preview?.state();
    const playing = st?.youtube === e.id && !st.error;
    // Pré-écoute en vue : « ▶ Écouter » sur la ligne choisie ; pendant l'écoute, la ligne joue, avec sa barre.
    const offer = !playing && canListen() && host.cursor() === action;
    return {
      text: title,
      ...(offer ? { badges: [t('▶ Écouter')] } : {}),
      ...(playing ? { progress: st.duration ? { value: (st.position ?? 0) / st.duration, tone: 'ok' as const } : { busy: true } } : {}),
      detail: [artist, e.album].filter(Boolean).join(' · ') || t('Artiste inconnu'),
      aside: formatTrackTime(e.duration),
      check: checked ? 'on' : 'off',
      // Miniature du morceau, gardée sur la borne dès qu'elle arrive (jukebox-library.ts, onlineThumb).
      thumb: imageUrl(jb.onlineThumb(e.id)) ?? 'music',
      ...(listening ? { sub: listening } : inTarget ? { sub: t('Déjà dans la playlist : ignoré'), tone: 'quiet' as const } : {}),
      action,
      pick: true,
    };
  }

  function importScreen(): Built {
    const state = current;
    const backTo = () => {
      state?.abort?.abort();
      current = undefined;
      // Venu d'une recherche, et rien d'importé : on revient aux résultats.
      if (state?.back && state.phase !== 'done') return state.back();
      open(state?.result?.playlist ?? chosen);
    };
    const linkRow: Row = { text: state?.link ?? '', detail: state?.from === 'recherche' ? t('Trouvé par la recherche') : state?.from === 'recuperer' ? t('Lien reçu de « Récupérer »') : state?.from === 'compte' ? t('Playlist de ton compte YouTube') : host.phone?.() ? t('Lien reçu du téléphone, ou tapé au clavier') : t('Lien tapé ou collé au clavier'), icon: 'link' };
    // Ouvert sur un résultat de recherche, il n'est pas le menu « Importer de YouTube » traversé pour chercher.
    const base = { heading: t('Importer de YouTube'), icon: 'jukebox' as const, subheading: t('YouTube → ton Juke-box'), back: backTo, ...(state?.back ? { place: 'resultat' } : {}) };
    if (!state) return { ...base, sections: [], actions: [{ label: t('Retour aux playlists'), icon: 'back', key: 'back', run: backTo }] };

    if (state.phase === 'analyzing') {
      const single = jb.linkKind(state.link) === 'video';
      return {
        ...base,
        variant: 'jukebox jukebox-import jukebox-wait', app: app(),
        sections: [
          { kind: 'jb-link', rows: [linkRow] },
          {
            kind: 'jb-wait',
            rows: [
              {
                text: single ? t('Lecture du morceau…') : t('Lecture de la playlist…'),
                detail: single ? t('Titre, durée et disponibilité. Rien n’est téléchargé à cette étape.') : t('Nombre de morceaux, durée, disponibilité et morceaux déjà sur la borne. Rien n’est téléchargé à cette étape.'),
                icon: 'refresh',
                progress: { busy: true },
              },
            ],
          },
        ],
        actions: [
          { label: t('Annuler l’analyse'), icon: 'close', key: 'cancel-analysis', run: backTo },
        ],
      };
    }

    if (state.phase === 'failed') {
      return {
        ...base,
        variant: 'jukebox jukebox-import', app: app(),
        sections: [
          { kind: 'jb-link', rows: [linkRow] },
          { kind: 'jb-flash', rows: [{ text: t('Lecture impossible'), detail: state.reason, tone: 'warning', icon: 'alert' }] },
        ],
        actions: [
          { label: t('Réessayer'), icon: 'refresh', key: 'retry', run: () => startImport(state.link, state.from, state.prefer, state.back) },
          { label: t('Coller un autre lien'), icon: 'link', key: 'other', run: () => askLink(state.link, undefined, state.prefer) },
          ...(host.account ? [{ label: t('Chercher sur YouTube'), icon: 'search' as const, key: 'search', run: () => askSearch(state.prefer) }] : []),
          { label: t('Retour aux playlists'), icon: 'back', key: 'back', run: backTo },
        ],
      };
    }

    if (state.phase === 'done' && state.result) return importDoneScreen(state, backTo);

    const analysis = state.analysis!;
    const choices = state.choices!;
    const video = isVideoAnalysis(analysis);
    const target = 'playlist' in choices.target ? playlistOf(choices.target.playlist) : undefined;
    const summary = summarizeImport(analysis, { ...(choices.chosen ? { chosen: choices.chosen } : {}), library: jb.songs(), ...(target ? { target } : {}) });
    const ability = host.ability();
    const blocker = importBlocker(summary, choices, ability);
    const inTarget = new Set(target?.tracks.map((tr) => tr.youtube).filter(Boolean));
    const actions: Action[] = [];
    const add = (a: Action) => actions.push(a) - 1;
    const set = (change: Partial<ImportChoices>) => {
      state.choices = { ...state.choices!, ...change };
      host.redraw();
    };

    // Les morceaux : Valider coche ou décoche (on passe alors à « Choisir les morceaux »).
    const entries = analysis.entries.map((e) => {
      const checked = !e.unavailable && (!choices.chosen || choices.chosen.has(e.id));
      const at = add({ label: e.title, key: `entry:${e.id}`, run: () => (e.unavailable ? undefined : set({ chosen: toggleChoice(choices.chosen, analysis, e.id) })) });
      return entryRow(e, checked, inTarget.has(e.id), at);
    });

    // Les choix, un seul par groupe.
    const segment = (label: string, on: boolean, key: string, run: () => void, extra: Partial<Row> = {}, reason?: string): Row => {
      const at = add({ label, key, run: () => (reason ? undefined : run()) });
      return { text: label, check: on ? 'on' : 'off', current: on, action: at, pick: true, ...extra, ...(reason ? { tone: 'quiet' as const, detail: reason } : {}) };
    };
    const sections: Section[] = [
      { kind: 'jb-link', rows: [linkRow] },
      {
        kind: 'jb-summary',
        rows: [
          {
            text: video ? t('Une vidéo') : analysis.title,
            detail: [availabilityText(summary), summary.duration ? t('{time} de musique', { time: formatTotalTime(summary.duration) }) : undefined, state.checking ? t('vérification des morceaux…') : undefined].filter(Boolean).join(' · '),
            aside: retainedText(summary),
            icon: 'jukebox',
            ...(analysis.capped ? { sub: t('Mix YouTube : les {n} premiers morceaux seulement', { n: analysis.entries.length }) } : {}),
            ...(video ? { sub: singleDestinationText(choices.target, store()) } : {}),
          },
        ],
      },
      { kind: 'jb-entries', rows: entries },
    ];
    const ytBlock = youtubeBlocker(ability);
    sections.push({
      title: t('Lecture'),
      kind: 'jb-segments jb-mode',
      side: true,
      options: true,
      rows: [
        segment(t('En ligne'), choices.mode === 'online', 'mode:online', () => set({ mode: 'online' }), { icon: 'globe', sub: t('Rien sur le disque · réseau, publicités') }),
        segment(t('Télécharger sur la borne'), choices.mode === 'download', 'mode:download', () => set({ mode: 'download' }), { icon: 'download', sub: t('Sans réseau ni publicité') }, ytBlock),
      ],
    });
    const qualityReason = choices.mode === 'online' ? t('En ligne : rien n’est téléchargé') : target ? t('Celle de « {name} » : {quality}', { name: target.name, quality: qualityBadge(target.quality) }) : undefined;
    const quality = target ? target.quality : choices.quality;
    sections.push({
      title: t('Qualité sur la borne'),
      kind: 'jb-segments jb-quality',
      side: true,
      options: true,
      // Grisée, sa raison dite une seule fois, dans les remarques sous les choix.
      rows: JUKEBOX_QUALITIES.map((q) => segment(qualityBadge(q), q === quality, `quality:${q}`, () => (qualityReason ? undefined : set({ quality: q })), { sub: estimateText(summary.bytes[q]), ...(qualityReason ? { tone: 'quiet' as const } : {}) })),
    });
    // Un morceau seul n'a ni destination ni morceaux à choisir (« Déplacer vers… » le range ensuite).
    if (!video) {
      const playlists = store().playlists;
      const newName = 'name' in choices.target ? choices.target.name : analysis.title;
      sections.push({
        title: t('Destination'),
        kind: 'jb-segments jb-target',
        side: true,
        options: true,
        rows: [
          segment(t('Nouvelle : {name}', { name: newName }), 'name' in choices.target, 'target:new', () => {
            if ('name' in choices.target) return askImportName(state, newName);
            set({ target: { name: newName } });
          }, { icon: 'plus' }),
          segment(target ? t('Existante : {name}', { name: target.name }) : t('Existante…'), Boolean(target), 'target:existing', () => chooseTarget(state), { icon: 'list' }, playlists.length ? undefined : t('Aucune playlist pour l’instant')),
        ],
      });
      sections.push({
        title: t('Morceaux'),
        kind: 'jb-segments jb-take',
        side: true,
        options: true,
        rows: [
          segment(t('Tout prendre'), !choices.chosen, 'take:all', () => set({ chosen: takeChoice('all', analysis) })),
          // Choisir part de zéro : on coche ensuite ceux qu'on veut (une grande playlist ne se décoche pas une à une).
          segment(t('Choisir les morceaux'), Boolean(choices.chosen), 'take:some', () => set({ chosen: takeChoice('some', analysis) })),
          ...(choices.chosen
            ? [
                { text: t('Tout cocher'), icon: 'check' as const, action: add({ label: t('Tout cocher'), key: 'take:check-all', run: () => set({ chosen: takeChoice('check-all', analysis) }) }), pick: true },
                { text: t('Tout décocher'), icon: 'close' as const, action: add({ label: t('Tout décocher'), key: 'take:uncheck-all', run: () => set({ chosen: takeChoice('uncheck-all', analysis) }) }), pick: true },
              ]
            : []),
        ],
      });
    }
    const notes: Row[] = [];
    if (qualityReason) notes.push({ text: t('Qualité sur la borne'), detail: qualityReason, icon: 'quality', tone: 'quiet' });
    const reuse = [summary.reused ? tn(summary.reused, '{n} morceau déjà sur la borne réutilisé', '{n} morceaux déjà sur la borne réutilisés') : undefined, summary.already ? tn(summary.already, '{n} déjà dans la playlist', '{n} déjà dans la playlist') : undefined, ability.free !== undefined ? t('{size} libres', { size: formatSize(ability.free) }) : undefined].filter(Boolean);
    if (reuse.length) notes.push({ text: reuse.join(' · '), icon: 'drive' });
    const skipped = skippedText(summary);
    if (skipped) notes.push({ text: t('À vérifier'), detail: skipped, tone: 'warning', icon: 'alert' });
    if (blocker) notes.push({ text: t('Import impossible'), detail: blocker, tone: 'warning', icon: 'alert' });
    if (notes.length) sections.push({ kind: 'jb-notes', side: true, rows: notes });

    add({ label: importActionLabel(summary, video), icon: 'download', key: 'import', ...(blocker ? { tone: 'quiet' as const, detail: blocker } : {}), run: () => (blocker ? undefined : runImport(state)) });
    add({ label: t('Annuler'), icon: 'close', key: 'cancel', run: backTo });
    return {
      ...base,
      variant: 'jukebox jukebox-import', app: app(),
      sections,
      actions,
      listStart: t('cocher ou décocher'),
      ...listening(importScreen, () => {
        const key = actions[host.cursor()]?.key;
        const id = key?.startsWith('entry:') ? key.slice('entry:'.length) : undefined;
        return id && analysis.entries.some((e) => e.id === id && !e.unavailable) ? id : undefined;
      }),
    };
  }

  function askImportName(state: ImportState, value: string, problem?: string): void {
    ask(t('Nouvelle playlist'), t('Nom de la playlist'), value, (name) => {
      if (name !== undefined) {
        const reason = playlistNameProblem(store(), name);
        if (reason) return askImportName(state, name, reason);
        state.choices = { ...state.choices!, target: { name: name.trim() } };
      }
      showImport();
    }, problem);
  }

  /** La playlist existante qui reçoit l'import : une liste, Valider choisit. */
  function chooseTarget(state: ImportState): void {
    const build = (): Built => {
      const usage = jb.usage();
      const actions: Action[] = [];
      const rows: Row[] = store().playlists.map((p) => {
        const at = actions.push({ label: p.name, key: `playlist:${p.id}`, run: () => {
          state.choices = { ...state.choices!, target: { playlist: p.id } };
          showImport();
        } }) - 1;
        const on = 'playlist' in state.choices!.target && state.choices!.target.playlist === p.id;
        return { text: p.name, detail: playlistFacts(p, usage.playlists.get(p.id)), sub: playlistSecondLine(p), aside: qualityBadge(p.quality), thumb: playlistImage(p.id) ?? 'music', check: on ? 'on' : 'off', current: on, action: at, pick: true };
      });
      actions.push({ label: t('Retour à l’import'), icon: 'back', key: 'back', run: toImport() });
      return { heading: t('Ajouter à une playlist'), icon: 'list', variant: 'jukebox jukebox-target', app: app(), sections: [{ kind: 'jb-playlists', rows }], actions, back: toImport() };
    };
    const at = 'playlist' in state.choices!.target ? store().playlists.findIndex((p) => p.id === (state.choices!.target as { playlist: string }).playlist) : 0;
    display(build, Math.max(0, at));
  }

  function runImport(state: ImportState): void {
    const c = state.choices!;
    const change = jb.importPlaylist({ analysis: state.analysis!, target: c.target, ...(c.chosen ? { chosen: c.chosen } : {}), mode: c.mode, quality: c.quality });
    if (!change.ok) {
      state.phase = 'failed';
      state.reason = change.reason;
      host.redraw();
      return;
    }
    // La seconde lecture n'a plus d'objet : l'import est fait.
    state.abort?.abort();
    state.phase = 'done';
    state.result = { playlist: change.playlist.id, keys: change.added.map((tr) => tr.key), duplicates: change.duplicates, skipped: change.skipped };
    chosen = change.playlist.id;
    showImport();
  }

  /** Import lancé : chaque morceau ajouté avec son état (prêt, en téléchargement, en attente), et les sautés. */
  function importDoneScreen(state: ImportState, backTo: () => void): Built {
    const r = state.result!;
    const p = playlistOf(r.playlist);
    const keys = new Set(r.keys);
    const views = jb.views(r.playlist).filter((v) => keys.has(v.track.key));
    const ready = views.filter((v) => v.status.playable).length;
    const actions: Action[] = [];
    const rows = views.map((v) => trackRow(v, actions.push({ label: v.info.title, key: `track:${v.track.key}`, opens: false /* une ligne par morceau : des données */, run: () => openTrack(r.playlist, v.track.key) }) - 1));
    const skipped = (state.analysis?.entries ?? []).filter((e) => e.unavailable);
    const sections: Section[] = [
      {
        kind: 'jb-summary',
        rows: [
          {
            text: p?.name ?? '',
            detail: [tn(views.length, '{n} morceau ajouté', '{n} morceaux ajoutés'), tn(ready, '{n} prêt', '{n} prêts'), ...(r.duplicates ? [tn(r.duplicates, '{n} déjà présent', '{n} déjà présents')] : [])].join(' · '),
            aside: `${ready} / ${views.length}`,
            icon: 'jukebox',
            progress: { value: views.length ? ready / views.length : 1 },
          },
        ],
      },
      { title: t('Morceaux'), kind: 'jb-tracks', rows: rows.length ? rows : [{ text: t('Aucun morceau ajouté'), detail: t('Ils étaient déjà dans la playlist.'), tone: 'quiet' }] },
    ];
    if (skipped.length) sections.push({ title: tn(skipped.length, '{n} vidéo sautée', '{n} vidéos sautées'), kind: 'jb-refused', rows: skipped.map((e) => ({ text: e.title, detail: e.detail ?? t('Vidéo indisponible'), check: 'skip' as const, tone: 'quiet' as const })) });
    actions.push({ label: t('Voir la playlist'), icon: 'list', key: 'open', run: () => {
      current = undefined;
      openTracks(r.playlist);
    } });
    actions.push({ label: t('Importer autre chose'), icon: 'link', key: 'again', run: () => {
      current = undefined;
      if (host.account) openImportStart();
      else askLink();
    } });
    const results = state.back;
    if (results) actions.push({ label: t('Retour aux résultats'), icon: 'search', key: 'results', run: () => {
      current = undefined;
      results();
    } });
    actions.push({ label: t('Retour au Juke-box'), icon: 'back', key: 'back', run: backTo });
    return {
      heading: t('Import lancé'),
      icon: 'jukebox',
      subheading: p?.name,
      lead: ready === views.length ? t('Tout est prêt.') : t('Les morceaux prêts se jouent déjà ; les autres arrivent par la file des téléchargements, même si tu quittes cet écran.'),
      variant: 'jukebox jukebox-import jukebox-done', app: app(),
      sections,
      actions,
      back: backTo,
    };
  }

  return {
    /** Menu système > Juke-box : un raccourci vers la gestion, dont Retour ramène au menu système. */
    item: {
      /** La gestion : fonction stable, la même que celle qu'ouvre `open`. */
      screen: manageScreen,
      get detail() {
        return detail();
      },
      run: () => {
        flash = undefined;
        open(undefined, 'system');
      },
    },
    /** Un écran de la gestion (ou sa saisie) est affiché : le fronton montre l'affiche du Juke-box, le DMD ses points. */
    active: () => asking || picking || Boolean(shown && host.showing(shown)),
    /** La gestion, ouverte du lecteur (« Gestion du Juke-box ») : Retour y ramène. */
    open: (focus?: string) => open(focus, 'player'),
    /** Import d'un lien venu d'ailleurs (« Récupérer ») : l'écran d'import s'ouvre sur son analyse. */
    importLink: (link: string) => startImport(link, 'recuperer'),
    /** L'écran du compte YouTube, depuis un autre écran (« Comptes des sites ») ; `back` y ramène. */
    openAccount: (back: () => void) => openAccount(back),
    /** Lien d'import accepté (playlist ou vidéo YouTube) : le bouton « Ajouter au Juke-box » s'affiche. */
    accepts: (link: string) => jb.linkKind(link) !== undefined,
  };
}

export type JukeboxMenu = ReturnType<typeof createJukeboxMenu>;
