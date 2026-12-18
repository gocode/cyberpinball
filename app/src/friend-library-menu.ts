// Bibliothèque d'un ami à l'écran (friend-content.ts, packages/core/src/friendlibrary.ts) : ses
// tables, celles qu'on a aussi et les autres ; pour une table, ses médias et ceux qui nous
// manquent, et ses parties (table, fronton, ROM, PuP-Pack, sons…). On récupère toute une table
// qu'on n'a pas ; d'une table qu'on a déjà, on choisit partie par partie ce qu'on prend de l'ami
// et ce qu'on garde. La ROM et le PuP-Pack sont décochés d'office et ne se cochent qu'après
// l'attestation des droits, une mention légale que le joueur coche (décisions du 29/10/2026). Puis la
// réception, avec sa progression et « Annuler » : les médias seuls entrent dans le brouillon de
// « Médias du jeu » ; une table, ou des parties, passent par le plan d'ajout (rien n'est rangé
// avant « Installer »).
//
// Retours du 01/11/2026, à la borne :
// - l'écran des parties s'ouvre dans la liste, sur la première partie : chaque ligne dit « Cochée »
//   ou « Non cochée », la ROM et le PuP-Pack disent qu'ils se cochent par Start puis l'attestation ;
//   les flippers descendent de la liste à « Récupérer… », puis « Retour » ;
// - une réception ne se lance jamais deux fois (DownloadJob.dedupe, pendingDownload) : tant qu'elle
//   tourne, attend ou n'est pas installée, la table le montre (badge, barre, « Voir la réception »)
//   dans la bibliothèque de l'ami et sur sa fiche, et Start y mène au lieu de la relancer.
//
// Sans electron à l'exécution : les tests du cœur chargent ce module avec des services d'essai.

import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  downloadClock,
  downloadFraction,
  downloadReasonText,
  downloadStateLabel,
  downloadVolume,
  fileRank,
  isActive,
  skippedFiles,
  isSafeTableRel,
  jobBytes,
  type DownloadFile,
  type DownloadJob,
  type DownloadJobKind,
  type DownloadManager,
  type DownloadReturn,
  type DownloadScreen,
  defaultPartChoice,
  fileRefusalLabel,
  formatSize,
  friendParts,
  installedParts,
  partLabel,
  partRightsNote,
  rightsAttestation,
  RIGHTS_PARTS,
  attestedTableFiles,
  librarySize,
  liveCandidate,
  MANAGED_MEDIA_TYPES,
  matchLibrary,
  mediaTypeInfo,
  missingMedias,
  ownMediaPages,
  parseTableIdentity,
  sameTable,
  say,
  t,
  tLater,
  type StoredText,
  tableIdentity,
  tn,
  type FriendLibrary,
  type GamePart,
  type InstalledPart,
  type LibraryMatch,
  type LibraryMedia,
  type LiveFriendTables,
  type MediaOriginDraft,
  type MediaType,
  type TableContents,
  type TableEntry,
  type TableFile,
  type TableIdentity,
} from '@cyberpinball/core';
import type { DownloadNextStep } from './download-center';
import type { FriendContent } from './friend-content';
import type { Action, Built, Row, Section, Tone } from './library';
import type { LiveMenu } from './live-game-menu';
import type { SocialNet } from './social-net';
import { onGesture } from './gesture-flash';

/** Ce que la gestion des tables offre aux amis pour leurs téléchargements (library.ts, downloads). */
export interface FriendDownloads {
  manager: DownloadManager;
  /** Téléchargement fini : vrai s'il a été rendu à son écran de lui-même. */
  finisher(kind: DownloadJobKind, fn: (job: DownloadJob) => boolean): void;
  /** « Revenir à… » d'un téléchargement fini : vrai s'il l'a rendu. */
  deliverer(kind: DownloadJobKind, fn: (job: DownloadJob) => boolean): void;
  /** La suite d'un téléchargement fini, proposée d'abord dans Téléchargements (« Installer dans ma bibliothèque »). */
  nextStep?(kind: DownloadJobKind, fn: (job: DownloadJob) => DownloadNextStep | undefined): void;
  /** Ouvreur d'un écran de retour (la bibliothèque d'un ami). */
  opener(screen: DownloadScreen, fn: (back: DownloadReturn) => void): void;
  deliver(job: DownloadJob): void;
  openReturn(back: DownloadReturn): void;
}

export interface FriendLibraryMenuHost {
  library: {
    openCustom(build: () => Built, at?: number): void;
    /** Cet écran décrit est affiché (une réception qui finit sous les yeux de l'utilisateur). */
    isShowing(build: () => Built): boolean;
    openSystem(): void;
    openMediasWith(table: TableEntry, files: readonly { type: MediaType; file: string; page?: number }[], origin: MediaOriginDraft, notice: string): void;
    catalogFor(identity: TableIdentity): void;
    /** Dossier d'une table reçue : le plan d'ajout, vers `table` quand on l'a déjà. */
    installReceived(dir: string, table?: TableEntry, back?: () => void): void;
  };
  /** Inventaire du dossier d'une de mes tables : les parties que j'ai déjà. */
  contents?(table: TableEntry): TableContents | undefined;
  /** Place libre du lecteur des données, en octets ; undefined : inconnue. */
  freeSpace?(): number | undefined;
  net: Pick<SocialNet, 'state' | 'online'>;
  content: FriendContent;
  /** Gestionnaire de téléchargements : chaque réception y passe, et reprend seule après une coupure. */
  downloads: FriendDownloads;
  live: Pick<LiveMenu, 'inviteOn'>;
  tables(): readonly TableEntry[];
  romsOf?(table: TableEntry): readonly string[];
  root(): string | undefined;
  redraw(): void;
}

export interface FriendLibraryMenu {
  /** `forAdd` : ouverte depuis « Ajouter une table » ; ses tables absentes de la borne d'abord. */
  open(key: string, back: () => void, forAdd?: boolean): void;
  /** Ce que la fiche de l'ami dit de sa bibliothèque. */
  detail(key: string): string;
  /**
   * Pour « Ajouter une table > Depuis un ami » : combien de ses tables sont absentes de la borne
   * (undefined tant que sa bibliothèque n'est pas là), et ce que sa ligne en dit.
   */
  addView(key: string): { absent?: number; detail: string };
  /**
   * Ses tables pour choisir celle d'une partie en direct (livechoice.ts) : le jeu, la taille du
   * .vpx, et la version stricte de celles qui peuvent être les miennes, demandée à sa borne.
   */
  liveView(key: string): LiveFriendTables;
  /** Le même jeu dans sa bibliothèque (une invitation sur une table qu'on n'a pas) ; sinon sa bibliothèque. */
  /** La table de l'ami qui correspond ; `want` : quand on a déjà le jeu, ses parties à prendre, cochées d'office. */
  openMatching(key: string, identity: TableIdentity, back: () => void, want?: readonly GamePart[]): void;
}

/** Tables montrées par section avant « … et n autres ». */
const SHOWN = 200;

export function createFriendLibraryMenu(host: FriendLibraryMenuHost): FriendLibraryMenu {
  const content = host.content;
  let flash: Row | undefined;
  // Montré à chaque dessin jusqu'au geste suivant, jamais effacé par build() (gesture-flash.ts).
  onGesture(() => (flash = undefined));
  const flashSections = (): Section[] => (flash ? [{ rows: [flash] }] : []);
  /** Réception ouverte à l'écran : le téléchargement de la file qu'elle montre. */
  let transfer: { id: string; build: () => Built } | undefined;
  const downloads = host.downloads;
  /** Clés de dédoublonnage des réceptions (DownloadJob.dedupe) : une table, ou ses médias, d'un ami. */
  const tableKey = (key: string, tableId: string) => `friend-table:${key}:${tableId}`;
  const mediaKey = (key: string, tableId: string) => `friend-media:${key}:${tableId}`;
  /**
   * La réception de cette table de l'ami qu'on ne relance pas : en cours, en attente, ou reçue et
   * pas encore installée. Une table entière rendue au plan d'ajout puis laissée (plan annulé) reste
   * « reçue » tant que son dossier est là et qu'elle n'est pas sur la borne : on la rouvre.
   */
  function tableReception(key: string, tableId: string, owned: TableEntry | undefined): DownloadJob | undefined {
    const dedupe = tableKey(key, tableId);
    const pending = downloads.manager.pending(dedupe);
    if (pending || owned) return pending;
    const jobs = downloads.manager.jobs();
    for (let i = jobs.length - 1; i >= 0; i--) {
      const j = jobs[i]!;
      if (j.dedupe === dedupe && j.state === 'done' && typeof j.data?.dir === 'string' && fs.existsSync(j.data.dir)) return j;
    }
    return undefined;
  }
  /** La réception de cette table, ou de ses médias, à montrer sur sa ligne. */
  const receptionOf = (key: string, tableId: string, owned: TableEntry | undefined) => tableReception(key, tableId, owned) ?? downloads.manager.pending(mediaKey(key, tableId));
  /** « Réception en cours », « En attente de Bruno », « Reçue · à installer »… : l'état en mots. */
  function receptionWord(job: DownloadJob): string {
    const whole = job.kind === 'friend-table';
    if (job.state === 'done') return whole ? t('Reçue · à installer') : t('Reçus · à vérifier');
    if (job.state === 'paused') return t('Réception en pause');
    if (job.state === 'waiting') return downloadStateLabel(job);
    return t('Réception en cours');
  }
  /** « 42 % · 120 Mo sur 300 Mo · fichier 3 sur 14 ». */
  function receptionDetail(job: DownloadJob): string {
    const fraction = downloadFraction(job);
    return [fraction !== undefined && job.state !== 'done' ? `${Math.floor(fraction * 100)} %` : undefined, downloadVolume(job), fileRank(job)].filter(Boolean).join(' · ');
  }
  const receptionTone = (job: DownloadJob): Tone => (job.state === 'done' ? 'ok' : job.state === 'waiting' ? 'warning' : job.state === 'paused' ? 'quiet' : 'info');
  const receptionBar = (job: DownloadJob) => {
    const value = downloadFraction(job);
    return { ...(value !== undefined ? { value } : {}), tone: receptionTone(job) };
  };
  /** Parties de la table d'un ami, demandées à l'ouverture de l'écran des parties, et ce qu'on en prend. */
  let parts: { key: string; tableId: string; files?: TableFile[]; error?: string; take: Map<GamePart, boolean>; attested: Set<GamePart> } | undefined;

  const friendName = (key: string) => host.net.state().friends.find((f) => f.key === key)?.name ?? '?';
  // Mes tables et leur identité, relues au plus toutes les 1,5 s : l'écran des tables demande les versions
  // des amis à chaque carte, et chaque demande refaisait l'identité de toutes mes tables (13/12/2026 : jusqu'à
  // 1,4 s de processus principal bloqué sur une borne de 1 400 tables).
  let mineKept: { at: number; list: { table: TableEntry; identity: TableIdentity }[] } | undefined;
  const mine = () => {
    if (!mineKept || Date.now() - mineKept.at > 1500) mineKept = { at: Date.now(), list: host.tables().map((table) => ({ table, identity: tableIdentity(table, host.romsOf?.(table) ?? []) })) };
    return mineKept.list;
  };
  /** Ses tables qui peuvent être les miennes, par ami : gardées tant que sa bibliothèque et mes tables ne changent pas. */
  const wantedKept = new Map<string, { library: unknown; mine: unknown; wanted: FriendLibrary['tables'] }>();
  // Médias de mes tables, relus au plus toutes les 5 s : l'écran se redessine à chaque nouvelle du réseau.
  const ownedTypes = new Map<string, { at: number; types: Set<MediaType> }>();
  const have = (table: TableEntry) => (type: MediaType) => {
    const root = host.root();
    if (!root) return false;
    let known = ownedTypes.get(table.file);
    if (!known || Date.now() - known.at > 5000) {
      known = { at: Date.now(), types: new Set(MANAGED_MEDIA_TYPES.filter((x) => ownMediaPages(table, root, x).length > 0)) };
      ownedTypes.set(table.file, known);
    }
    return known.types.has(type);
  };
  // Taille du .vpx de mes tables, relue au plus toutes les 5 s (comme leurs médias).
  const sizes = new Map<string, { at: number; bytes: number | undefined }>();
  const sizeOf = (file: string) => {
    let known = sizes.get(file);
    if (!known || Date.now() - known.at > 5000) {
      let bytes: number | undefined;
      try {
        bytes = fs.statSync(file).size;
      } catch {
        bytes = undefined;
      }
      known = { at: Date.now(), bytes };
      sizes.set(file, known);
    }
    return known.bytes;
  };
  const titleOf = (id: TableIdentity) => (id.manufacturer && id.year ? `${id.title} (${id.manufacturer} ${id.year})` : id.title);
  const ready = (key: string): FriendLibrary | undefined => {
    const s = content.library(key);
    return s.state === 'ready' ? s.library : undefined;
  };

  function detail(key: string): string {
    const s = content.library(key);
    switch (s.state) {
      case 'ready': {
        const n = s.library.tables.length;
        const tables = tn(n, '{n} table, ses médias à prendre', '{n} tables, leurs médias à prendre');
        // Ce qu'on reçoit de lui se voit aussi sur sa fiche.
        const running = downloads.manager.jobs().filter((j) => j.source.key === key && (j.kind === 'friend-table' || j.kind === 'friend-media') && isActive(j)).length;
        return running ? `${tables} · ${tn(running, '{n} réception en cours', '{n} réceptions en cours')}` : tables;
      }
      case 'off':
        return t('Il ne partage pas sa bibliothèque');
      case 'loading':
        return t('Demandée à sa borne…');
      case 'offline':
        return t('Visible quand sa borne est en ligne');
    }
  }

  // ---------- Ses tables ----------

  /**
   * Écran ouvert avant l'arrivée de ce qu'il montre (bibliothèque, parties d'une table) : quand
   * c'est arrivé et qu'il est encore à l'écran (son build est appelé), il se rouvre le curseur sur
   * sa première action. Sinon le curseur restait sur « Actualiser » ou « Retour », seules
   * actions de l'attente, et Start ne lançait pas ce qu'on était venu faire.
   */
  let awaiting: string | undefined;
  function reopenWhenReady(id: string, ready: boolean, reopen: () => void): void {
    if (awaiting !== id || !ready) return;
    awaiting = undefined;
    setImmediate(reopen);
  }

  function open(key: string, back: () => void, forAdd = false): void {
    awaiting = content.library(key).state === 'loading' ? `library:${key}` : undefined;
    host.library.openCustom(() => buildLibrary(key, back, forAdd));
  }

  function addView(key: string): { absent?: number; detail: string } {
    const s = content.library(key);
    if (s.state !== 'ready') return { detail: detail(key) };
    const absent = matchLibrary(s.library, mine()).filter((m) => !m.mine).length;
    const n = s.library.tables.length;
    return {
      absent,
      detail: absent
        ? t('{tables}, {absent}', { tables: tn(n, '{n} table', '{n} tables'), absent: tn(absent, 'dont {n} absente de ta borne', 'dont {n} absentes de ta borne') })
        : n
          ? t('{tables}, toutes déjà sur ta borne : leurs parties et médias à prendre', { tables: tn(n, '{n} table', '{n} tables') })
          : t('Aucune table dans sa bibliothèque'),
    };
  }

  function buildLibrary(key: string, back: () => void, forAdd = false): Built {
    const plain = friendName(key);
    const s = content.library(key);
    reopenWhenReady(`library:${key}`, s.state !== 'loading', () => open(key, back, forAdd));
    const actions: Action[] = [];
    const sections: Section[] = [...flashSections()];
    if (s.state !== 'ready') {
      const row: Row =
        s.state === 'loading'
          ? { text: t('Demandée à sa borne…'), tone: 'quiet', icon: 'clock' }
          : s.state === 'off'
            ? { text: t('{name} ne partage pas sa bibliothèque', { name: plain }), detail: t('Il peut l’activer dans Menu système > Communauté > « Réglages de la communauté » > « Partage et réseau ».'), tone: 'info', icon: 'lock' }
            : { text: t('{name} n’est pas en ligne', { name: plain }), detail: t('Sa bibliothèque se voit quand sa borne est allumée'), tone: 'quiet', icon: 'clock' };
      sections.push({ rows: [row] });
    } else {
      const matches = matchLibrary(s.library, mine());
      const row = (m: LibraryMatch): Row => {
        // Une réception de cette table déjà demandée : Start montre où elle en est, jamais une seconde.
        const job = receptionOf(key, m.entry.id, m.mine);
        const home = () => open(key, back, forAdd);
        const index = actions.push({ label: titleOf(m.entry.table), key: `table:${m.entry.id}`, icon: 'tables', run: () => (job ? showTransfer(job.id, home) : openTable(key, m.entry.id, home)) }) - 1;
        const missing = m.mine ? missingMedias(m.entry, have(m.mine)).length : 0;
        if (job)
          return {
            text: titleOf(m.entry.table),
            detail: [receptionDetail(job), t('Valider : voir la réception')].join(' · '),
            tone: receptionTone(job),
            icon: job.state === 'done' ? 'check' : 'download',
            badges: [receptionWord(job)],
            progress: receptionBar(job),
            action: index,
            pick: true,
          };
        return {
          text: titleOf(m.entry.table),
          detail: [m.entry.version, tn(m.entry.medias.length, '{n} média', '{n} médias'), missing ? tn(missing, '{n} manquant', '{n} manquants') : undefined].filter(Boolean).join(' · '),
          tone: missing ? 'ok' : undefined,
          ...(m.mine ? {} : { badges: [t('Pas sur ta borne')] }),
          action: index,
          pick: true,
        };
      };
      const both = matches.filter((m) => m.mine);
      const other = matches.filter((m) => !m.mine);
      if (!matches.length) sections.push({ rows: [{ text: t('Aucune table dans sa bibliothèque'), tone: 'info' }] });
      // Depuis « Ajouter une table » : ses tables qu'on n'a pas d'abord. Les lignes (et leurs actions)
      // naissent dans l'ordre de l'écran : le curseur arrive sur la première montrée.
      const groups: [LibraryMatch[], string][] = [
        [both, t('Sur ta borne ({n})', { n: both.length })],
        [other, t('Absentes de ta borne ({n})', { n: other.length })],
      ];
      for (const [list, title] of forAdd ? groups.reverse() : groups) {
        if (list.length) sections.push({ title, rows: list.slice(0, SHOWN).map(row), ...(list.length > SHOWN ? { more: list.length - SHOWN } : {}) });
      }
    }
    actions.push({ label: t('Actualiser'), icon: 'refresh', run: () => { content.refresh(key); open(key, back, forAdd); } });
    actions.push({ label: t('Retour'), icon: 'back', run: back });
    return {
      heading: t('Bibliothèque de {name}', { name: plain }),
      icon: 'tables',
      lead: forAdd
        ? t('Ses tables absentes de ta borne d’abord : choisis-en une pour la récupérer. Chaque fichier est vérifié à l’arrivée, puis le plan d’ajout montre tout avant d’installer.')
        : t('Récupère les médias de {name}. Retrouve ses autres tables dans le catalogue.', { name: plain }),
      sections,
      actions,
      back,
    };
  }

  // ---------- Une de ses tables ----------

  function openTable(key: string, tableId: string, back: () => void): void {
    host.library.openCustom(() => buildTable(key, tableId, back));
  }

  function buildTable(key: string, tableId: string, back: () => void): Built {
    const plain = friendName(key);
    const library = ready(key);
    const match = library ? matchLibrary({ ...library, tables: library.tables.filter((x) => x.id === tableId) }, mine())[0] : undefined;
    if (!match) return { heading: t('Bibliothèque de {name}', { name: plain }), icon: 'tables', sections: [{ rows: [{ text: t('Cette table n’est plus dans sa bibliothèque'), tone: 'info' }] }], actions: [{ label: t('Retour'), icon: 'back', run: back }], back };
    const entry = match.entry;
    const owned = match.mine;
    const has = owned ? have(owned) : undefined;
    const rows: Row[] = entry.medias.map((m) => ({
      text: m.page ? t('{label}, page {page}', { label: mediaTypeInfo(m.type).label, page: m.page }) : mediaTypeInfo(m.type).label,
      detail: `${m.format.toUpperCase()} · ${formatSize(m.bytes)}`,
      icon: m.kind === 'video' ? 'video' : m.kind === 'audio' ? 'music' : 'image',
      // Le type de média, pas le fichier : « Déjà équipé » veut dire que votre table en a un.
      ...(has ? (has(m.type) ? { badges: [t('Déjà équipé')] } : { badges: [t('Manquant')], tone: 'ok' as const }) : {}),
    }));
    const actions: Action[] = [];
    const here = () => openTable(key, tableId, back);
    const sections: Section[] = [...flashSections()];
    /**
     * Une réception déjà demandée (la table, ses parties, ses médias) : son action, d'abord (le
     * curseur dessus), mène à son écran ; sa ligne, en tête, en montre la progression. Les actions
     * qui la relanceraient ne sont plus là.
     */
    const reception = (job: DownloadJob | undefined, whole: boolean): boolean => {
      if (!job) return false;
      const index =
        actions.push(
          job.state === 'done'
            ? { label: whole ? t('Installer dans ma bibliothèque') : t('Vérifier les médias reçus'), detail: whole ? t('Reçue, pas encore installée : le plan d’ajout montre tout avant d’installer') : t('Reçus et vérifiés : le brouillon de « Médias du jeu »'), icon: 'check', tone: 'ok', run: () => downloads.deliver(job) }
            : { label: whole ? t('Voir la réception de la table') : t('Voir la réception des médias'), detail: receptionDetail(job), icon: whole ? 'table-add' : 'image-download', tone: 'info', opens: false, run: () => showTransfer(job.id, here) },
        ) - 1;
      sections.push({ rows: [{ text: whole ? t('Table : {state}', { state: receptionWord(job) }) : t('Médias : {state}', { state: receptionWord(job) }), detail: receptionDetail(job), tone: receptionTone(job), icon: job.state === 'done' ? 'check' : 'download', progress: receptionBar(job), action: index }] });
      return true;
    };
    // La table elle-même, partie par partie : toute la table si on ne l'a pas, sinon au choix.
    if (!reception(tableReception(key, tableId, owned), true))
      actions.push(
        owned
          ? { label: t('Choisir les parties de sa table'), detail: t('Fronton, PuP-Pack, sons… : les siennes ou les tiennes'), icon: 'layers', opens: false, run: () => openParts(key, tableId, here) }
          : { label: t('Récupérer toute la table'), detail: t('Table, fronton, sons et médias ; la ROM et le PuP-Pack au choix'), icon: 'table-add', tone: 'ok', opens: false, run: () => openParts(key, tableId, here) },
      );
    if (owned) {
      const missing = missingMedias(entry, has!);
      if (!reception(downloads.manager.pending(mediaKey(key, tableId)), false)) {
        if (missing.length) actions.push({ label: tn(missing.length, 'Récupérer le média manquant', 'Récupérer les {n} médias manquants'), detail: formatSize(librarySize(missing)), icon: 'image-download', tone: 'ok', run: () => startFetch(key, owned, entry.id, missing, here) });
        if (entry.medias.length && missing.length < entry.medias.length) actions.push({ label: tn(entry.medias.length, 'Récupérer son média', 'Récupérer les {n} médias'), detail: t('{size} · remplaceront les tiennes après vérification et enregistrement', { size: formatSize(librarySize(entry.medias)) }), icon: 'download', run: () => startFetch(key, owned, entry.id, entry.medias, here) });
      }
      // Toujours là : grisée hors ligne ; en partie, l'ami la reçoit en notification sur sa table.
      actions.push(
        host.net.online(key)
          ? { label: t('Inviter {name} à jouer', { name: plain }), detail: t('Partie en direct sur cette table'), icon: 'gamepad', run: () => host.live.inviteOn(owned, key, () => openTable(key, tableId, back)) }
          : { label: t('Inviter {name} à jouer', { name: plain }), detail: t('Hors ligne : invite-le quand il sera connecté'), icon: 'gamepad', tone: 'quiet', run: () => undefined },
      );
    } else {
      actions.push({ label: t('Trouver cette table dans le catalogue'), detail: t('Sur son site, comme toute table'), icon: 'search', run: () => host.library.catalogFor(entry.table) });
    }
    actions.push({ label: t('Retour'), icon: 'back', run: back });
    if (!owned && !tableReception(key, tableId, owned)) sections.push({ rows: [{ text: t('Tu n’as pas cette table'), detail: t('« Récupérer toute la table » l’installe, avec ses médias'), tone: 'info' }] });
    sections.push({ title: t('Ses médias'), rows: rows.length ? rows : [{ text: t('Aucun média pour cette table'), tone: 'quiet' }] });
    return {
      heading: entry.table.title,
      icon: 'tables',
      subheading: [entry.table.manufacturer, entry.table.year, entry.version, t('Bibliothèque de {name}', { name: plain })].filter(Boolean).join(' · '),
      sections,
      actions,
      back,
    };
  }

  // ---------- Les parties de sa table ----------

  /** Parties de ma table, d'après son inventaire. */
  function mineParts(table: TableEntry | undefined): Map<GamePart, InstalledPart> {
    const contents = table ? host.contents?.(table) : undefined;
    return contents ? installedParts(contents) : new Map();
  }

  function openParts(key: string, tableId: string, back: () => void, want: readonly GamePart[] = []): void {
    // Déjà demandée (en cours, en attente, pas encore installée) : sa réception, jamais une seconde.
    const pending = tableReception(key, tableId, matchOf(key, tableId)?.mine);
    if (pending) return showTransfer(pending.id, back);
    const job: NonNullable<typeof parts> = { key, tableId, take: new Map(), attested: new Set() };
    parts = job;
    awaiting = `parts:${key}/${tableId}`;
    const show = () => host.library.openCustom(() => buildParts(key, tableId, back));
    show();
    void content.tableFiles(key, tableId).then((files) => {
      if (parts !== job) return;
      if (typeof files === 'string') job.error = fileRefusalLabel(files);
      else {
        job.files = files;
        const owned = matchOf(key, tableId)?.mine;
        const have = mineParts(owned);
        // Une partie demandée (invitation) est cochée d'office, sauf sous droits : celle-là attend l'attestation du joueur.
        for (const p of friendParts(files)) job.take.set(p.part, (want.includes(p.part) && !RIGHTS_PARTS.includes(p.part)) || defaultPartChoice(p.part, have.has(p.part)));
      }
      host.redraw();
    });
  }

  /**
   * Seconde ligne d'une partie : toute partie non cochée dit qu'elle est là et comment la cocher,
   * une seule règle pour toutes (la ROM, le PuP-Pack, une partie que vous avez déjà…) ; une partie
   * sous droits cochée dit que l'attestation est faite (01/11/2026 : on ne voyait pas qu'on
   * pouvait prendre la ROM ni le PuP-Pack).
   */
  function partNote(rights: boolean, taken: boolean, mineHas: boolean): Pick<Row, 'note'> {
    if (taken) return rights ? { note: { sign: '✓', text: t('Droits attestés : elle part avec les autres'), tone: 'ok' } } : {};
    if (rights) return { note: { sign: '!', text: t('Disponible, à cocher toi-même : Valider, puis l’attestation de tes droits'), tone: 'warning' } };
    return { note: { sign: '+', text: mineHas ? t('Disponible : Valider pour prendre la sienne à la place de la tienne') : t('Disponible : Valider pour la cocher'), tone: 'info' } };
  }

  function matchOf(key: string, tableId: string): LibraryMatch | undefined {
    const library = ready(key);
    return library ? matchLibrary({ ...library, tables: library.tables.filter((x) => x.id === tableId) }, mine())[0] : undefined;
  }

  function buildParts(key: string, tableId: string, back: () => void): Built {
    const plain = friendName(key);
    const match = matchOf(key, tableId);
    const job = parts?.key === key && parts.tableId === tableId ? parts : undefined;
    reopenWhenReady(`parts:${key}/${tableId}`, !!job && (!!job.files || !!job.error), () => host.library.openCustom(() => buildParts(key, tableId, back)));
    const owned = match?.mine;
    const title = match?.entry.table.title ?? '?';
    const heading = owned ? t('Parties de sa table') : t('Récupérer toute la table');
    const actions: Action[] = [];
    const sections: Section[] = [...flashSections()];
    if (!job?.files) {
      sections.push({ rows: [job?.error ? { text: t('Parties indisponibles : {why}', { why: job.error }), tone: 'warning' } : { text: t('Demande à sa borne…'), icon: 'clock', tone: 'quiet' }] });
      actions.push({ label: t('Retour'), icon: 'back', run: back });
      return { heading, icon: owned ? 'layers' : 'table-add', subheading: title, sections, actions, back };
    }
    const have = mineParts(owned);
    const all = friendParts(job.files);
    // Une partie sous droits ne part qu'attestée : cochée sans attestation, elle ne compterait pas.
    const isTaken = (part: GamePart) => (job.take.get(part) ?? false) && (!RIGHTS_PARTS.includes(part) || job.attested.has(part));
    const chosen = all.filter((p) => isTaken(p.part));
    const bytes = chosen.reduce((n, p) => n + p.bytes, 0);
    const free = host.freeSpace?.();
    const room = free === undefined || free > bytes + 2 ** 30;
    // Les parties d'abord : l'écran s'ouvre dans la liste, sur la première, et les flippers en
    // descendent à « Récupérer… », puis « Retour » (01/11/2026 : le curseur commençait sur l'action,
    // hors de la liste, et rien ne disait qu'on pouvait y revenir cocher la ROM).
    const rows: Row[] = [];
    for (const p of all) {
      const taken = isTaken(p.part);
      const mineHas = have.get(p.part);
      const rights = RIGHTS_PARTS.includes(p.part);
      const his = `${tn(p.files.length, '{n} fichier', '{n} fichiers')} · ${formatSize(p.bytes)}`;
      const index =
        actions.push({
          label: partLabel(p.part),
          key: `part:${p.part}`,
          icon: taken ? 'check' : 'close',
          run: () => {
            // Une partie sous droits ne se coche qu'une fois sa mention légale acceptée.
            if (!taken && rights && !job.attested.has(p.part)) return openAttestation(key, tableId, p.part, back);
            job.take.set(p.part, !taken);
            host.redraw();
          },
        }) - 1;
      rows.push({
        text: partLabel(p.part),
        detail: [
          t('La sienne : {what}', { what: his }),
          owned ? (mineHas ? (taken ? t('remplacera la tienne ({size})', { size: formatSize(mineHas.size) }) : t('tu gardes la tienne ({size})', { size: formatSize(mineHas.size) })) : t('tu ne l’as pas')) : undefined,
          partRightsNote(p.part),
        ]
          .filter(Boolean)
          .join(' · '),
        // Cochée ou non, en toutes lettres : jamais l'icône seule.
        badges: [taken ? t('Cochée') : t('Non cochée')],
        tone: taken ? 'ok' : rights ? 'warning' : 'quiet',
        icon: taken ? 'check' : 'close',
        // La ROM et le PuP-Pack disent comment les prendre : Start, puis l'attestation des droits.
        ...partNote(rights, taken, !!(owned && mineHas)),
        action: index,
        pick: true,
      });
    }
    actions.push({
      label: chosen.length ? tn(chosen.length, 'Récupérer la partie cochée', 'Récupérer les {n} parties cochées') : t('Aucune partie cochée'),
      detail: chosen.length ? t('{size} · puis le plan d’ajout, avant toute installation', { size: formatSize(bytes) }) : t('Valider sur une partie la coche ou la décoche'),
      icon: 'download',
      tone: chosen.length && room ? 'ok' : undefined,
      run: () => {
        if (!chosen.length || !room) return host.redraw();
        startTableFetch(key, tableId, owned, match?.entry.table, chosen.flatMap((p) => p.files), job.attested, back);
      },
    });
    // Sa table demande une ROM que sa borne ne propose pas (version d'avant le 17/11/2026, ROM
    // introuvable chez lui) : dit ici, jamais découvert après l'installation.
    const wantedRom = match?.entry.table.roms?.[0];
    const romNotOffered: Row[] =
      wantedRom && !all.some((p) => p.part === 'rom') && !have.has('rom')
        ? [
            {
              text: t('ROM {rom} : pas proposée par sa borne', { rom: wantedRom }),
              detail: t('La table ne démarre pas sans elle. Une fois la table installée, « Ce qu’il manque pour jouer » t’aide à la récupérer.'),
              tone: 'warning',
              icon: 'alert',
            },
          ]
        : [];
    sections.push({ title: tn(chosen.length, 'Ses parties · {n} cochée sur {total}', 'Ses parties · {n} cochées sur {total}', { total: all.length }), rows });
    sections.push({
      rows: [
        ...romNotOffered,
        { text: t('Une table contient un script que VPX exécute'), detail: t('Ne prends que les tables d’amis en qui tu as confiance'), tone: 'warning', icon: 'alert' },
        ...(room ? [] : [{ text: t('Pas assez de place : {size} libres pour {need}', { size: formatSize(free!), need: formatSize(bytes) }), tone: 'error' as const, icon: 'drive' as const }]),
      ],
    });
    actions.push({ label: t('Retour'), icon: 'back', run: back });
    return {
      heading,
      icon: owned ? 'layers' : 'table-add',
      subheading: [title, t('de {name}', { name: plain })].join(' · '),
      lead: owned
        ? t('Cochée : la sienne remplace la tienne ; non cochée : tu gardes la tienne. La ROM et le PuP-Pack se cochent après l’attestation de tes droits. Le plan d’ajout montre tout avant d’installer.')
        : t('Toutes ses parties sont cochées d’office, sauf la ROM et le PuP-Pack : chacun se coche après l’attestation de tes droits. Le plan d’ajout montre tout avant d’installer.'),
      sections,
      actions,
      back,
      // Dans la liste, Start coche ou décoche la partie : le bandeau d'aide le dit.
      listStart: t('cocher ou décocher la partie'),
    };
  }

  /**
   * La mention légale d'une partie sous droits : le joueur coche l'engagement, puis la prend ;
   * l'attestation vaut pour cette table, le temps de l'écran des parties, et suit le téléchargement.
   */
  function openAttestation(key: string, tableId: string, part: GamePart, back: () => void): void {
    let agreed = false;
    // Retour à l'écran des parties, le curseur sur la ligne de cette partie.
    const toParts = () => {
      const files = parts?.key === key && parts.tableId === tableId ? parts.files : undefined;
      host.library.openCustom(() => buildParts(key, tableId, back), Math.max(0, files ? friendParts(files).findIndex((p) => p.part === part) : 0));
    };
    const build = (): Built => {
      const text = rightsAttestation(part, friendName(key))!;
      const actions: Action[] = [
        {
          label: t('J’atteste et je m’engage'),
          key: 'attest',
          icon: agreed ? 'check' : 'close',
          run: () => {
            agreed = !agreed;
            // Cochée : le curseur passe sur « Prendre la ROM », le geste qui suit.
            if (agreed) host.library.openCustom(build, 1);
            else host.redraw();
          },
        },
        {
          label: text.take,
          detail: agreed ? t('Elle rejoint les parties choisies') : t('Coche d’abord l’attestation'),
          icon: 'download',
          tone: agreed ? 'ok' : undefined,
          run: () => {
            const job = parts?.key === key && parts.tableId === tableId ? parts : undefined;
            if (!agreed || !job) return host.redraw();
            job.attested.add(part);
            job.take.set(part, true);
            toParts();
          },
        },
        { label: t('Retour'), icon: 'back', run: toParts },
      ];
      return {
        heading: text.heading,
        icon: 'alert',
        subheading: partLabel(part),
        lead: text.what,
        sections: [
          { rows: [{ text: text.source, tone: 'warning', icon: 'alert' }] },
          {
            title: t('Attestation'),
            rows: [{ text: text.pledge, badges: [agreed ? t('Cochée') : t('À cocher')], tone: agreed ? 'ok' : 'warning', icon: agreed ? 'check' : 'close', action: 0, pick: true }],
          },
        ],
        actions,
        back: toParts,
      };
    };
    host.library.openCustom(build);
  }

  /** Ce que deviennent les fichiers reçus d'une table : sous un dossier neuf, chacun à son chemin relatif vérifié. */
  function tableJobFiles(dir: string, files: readonly TableFile[]): DownloadFile[] {
    return files
      .filter((f) => isSafeTableRel(f.rel))
      .map((f) => {
        const dest = path.join(dir, ...f.rel.split('/'));
        // Tout fichier sauf la table elle-même est facultatif : refusé, il est sauté avec sa raison, les autres arrivent.
        return { ref: f.id, name: f.rel, bytes: f.bytes, dest, part: `${dest}.part`, meta: { part: f.part }, ...(f.part === 'table' ? {} : { optional: true }) };
      });
  }

  /**
   * Toute la table d'un ami, ou des parties : un téléchargement de la file (il reprend seul si
   * l'ami se déconnecte), suivi ici tant que l'écran est ouvert ; Exit le laisse continuer.
   */
  function startTableFetch(key: string, tableId: string, owned: TableEntry | undefined, identity: TableIdentity | undefined, chosen: readonly TableFile[], attested: ReadonlySet<GamePart>, back: () => void): void {
    const files = attestedTableFiles(chosen, attested);
    const folder = identity ? (identity.manufacturer && identity.year ? `${identity.title} (${identity.manufacturer} ${identity.year})` : identity.title) : 'Table';
    // Une table qu'on a déjà : le dossier reçu porte le nom du nôtre, le plan l'y range.
    const dir = content.tableDir(owned ? owned.folder.split(/[\\/]/).pop()! : folder);
    const job = downloads.manager.add({
      kind: 'friend-table',
      // Déjà demandée (deux Start, une autre entrée) : la même réception, montrée, jamais une seconde.
      dedupe: tableKey(key, tableId),
      title: owned ? tLater('Parties de {table}', { table: owned.title }) : tLater('Toute la table : {table}', { table: identity?.title ?? folder }),
      source: { kind: 'friend', label: friendName(key), key },
      files: tableJobFiles(dir, files),
      back: owned ? { screen: 'game-parts', table: owned.file } : { screen: 'friend-library', friend: key, table: tableId },
      // L'attestation des droits suit le téléchargement : ce que le joueur a accepté, et quand.
      data: { table: tableId, dir, ...(owned ? { owned: owned.file } : identity ? { identity } : {}), ...(attested.size ? { attested: [...attested], attestedAt: new Date().toISOString() } : {}) },
      resumable: true,
    });
    showTransfer(job.id, back);
  }

  /** Médias d'une table d'un ami : un téléchargement de la file, rendu au brouillon de « Médias du jeu ». */
  function startFetch(key: string, table: TableEntry, tableId: string, medias: readonly LibraryMedia[], back: () => void): void {
    const id = `amis-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`;
    // Gardés dans la file des téléchargements : dits dans la langue du moment (say).
    const label = (m: LibraryMedia): StoredText => (m.page ? tLater('{label}, page {page}', { label: { ref: 'mediaType', id: m.type }, page: m.page }) : { ref: 'mediaType', id: m.type });
    const job = downloads.manager.add({
      id,
      kind: 'friend-media',
      dedupe: mediaKey(key, tableId),
      title: medias.length === 1 ? tLater('{label} de {table}', { label: label(medias[0]!), table: table.title }) : tLater('{n} médias de {table}', { n: medias.length, table: table.title }),
      source: { kind: 'friend', label: friendName(key), key },
      files: medias.map((m, i) => ({ ref: m.id, name: label(m), bytes: m.bytes, part: path.join(content.receivedDir(), `${id}-${i}.part`), meta: { media: m }, optional: true })),
      back: { screen: 'table-medias', table: table.file },
      data: { table: tableId, tableFile: table.file },
      resumable: true,
    });
    showTransfer(job.id, back);
  }

  function showTransfer(id: string, back: () => void): void {
    const build = () => buildTransfer(id, back);
    transfer = { id, build };
    host.library.openCustom(build);
  }

  /** Médias reçus et vérifiés : la table s'ouvre sur « Médias du jeu », ces fichiers dans le brouillon. */
  function deliverMedia(job: DownloadJob): boolean {
    const table = host.tables().find((x) => x.file === job.data?.tableFile);
    const got = job.files.filter((f) => f.done && f.file && fs.existsSync(f.file));
    if (!table || !got.length) return false;
    const key = job.source.key ?? '';
    const plain = job.source.label;
    const origin: MediaOriginDraft = { origin: t('la borne de {name}', { name: plain }), url: `cyberpinball:ami/${key}` };
    const media = (f: DownloadFile) => f.meta?.media as LibraryMedia;
    const notice = got.length === 1 ? t('{label} reçu de {name} : vérifie-le, puis enregistre.', { label: mediaTypeInfo(media(got[0]!).type).label, name: plain }) : t('{n} médias reçus de {name} : vérifie-les, puis enregistre.', { n: got.length, name: plain });
    ownedTypes.delete(table.file);
    host.library.openMediasWith(table, got.map((f) => ({ type: media(f).type, file: f.file!, ...(media(f).page ? { page: media(f).page } : {}) })), origin, notice);
    return true;
  }

  /** Table reçue, chaque fichier vérifié : le plan d'ajout, vers la nôtre quand on l'a déjà ; « Annuler » ramène à l'écran d'origine. */
  function deliverTable(job: DownloadJob): boolean {
    const dir = typeof job.data?.dir === 'string' ? job.data.dir : undefined;
    if (!dir || !fs.existsSync(dir)) return false;
    const owned = host.tables().find((x) => x.file === job.data?.owned);
    if (owned) ownedTypes.delete(owned.file);
    else seedIdentity(dir, parseTableIdentity(job.data?.identity));
    host.library.installReceived(dir, owned, () => downloads.openReturn(job.back));
    return true;
  }

  /**
   * Toute une table reçue garde le nom qu'elle a chez l'ami : un .info à ses titre, fabricant,
   * année et jeu VPS, que le plan d'ajout prend avant le nom du jeu chez VPS. Sans lui, les deux
   * bornes nommeraient la même table autrement (« Game of Thrones LE » chez l'ami, « Game of
   * Thrones (Limited Edition) » ici) et ne se reconnaîtraient plus : « vous ne l'avez pas » dans
   * sa bibliothèque, à ses invitations.
   */
  function seedIdentity(dir: string, identity: TableIdentity | undefined): void {
    if (!identity?.title) return;
    try {
      if (fs.readdirSync(dir).some((f) => f.toLowerCase().endsWith('.info'))) return;
      const info = { Title: identity.title, ...(identity.manufacturer ? { Manufacturer: identity.manufacturer } : {}), ...(identity.year ? { Year: identity.year } : {}), ...(identity.vpsId ? { VPSId: identity.vpsId } : {}) };
      fs.writeFileSync(path.join(dir, `${path.basename(dir)}.info`), JSON.stringify({ Info: info }, null, 2) + '\n', 'utf8');
    } catch {
      // Sans .info, la table prend le nom de son jeu chez VPS ; l'invitation la reconnaît encore à son .vpx.
    }
  }

  /** Une table reçue est installée quand son dossier reçu n'est plus là (le plan d'ajout l'a rangé). */
  function installed(job: DownloadJob): boolean {
    const dir = typeof job.data?.dir === 'string' ? job.data.dir : undefined;
    return !dir || !fs.existsSync(dir);
  }

  // La suite d'un travail fini, d'abord dans Téléchargements : installer la table, vérifier les médias.
  downloads.nextStep?.('friend-table', (job) =>
    installed(job) ? undefined : { state: t('Reçue, pas encore installée'), label: t('Installer dans ma bibliothèque'), detail: t('Le plan d’ajout de cette table montre tout avant d’installer'), icon: 'table-add' },
  );
  downloads.nextStep?.('friend-media', (job) =>
    job.delivered ? undefined : { state: t('Reçus, pas encore enregistrés'), label: t('Vérifier et enregistrer les médias'), detail: t('Le brouillon de « Médias du jeu » : vérifie, puis enregistre'), icon: 'image' },
  );

  // Le téléchargement finit sous les yeux de l'utilisateur (son écran de réception ouvert) : rendu tout de suite.
  const finishedHere = (deliver: (job: DownloadJob) => boolean) => (job: DownloadJob) => {
    if (!transfer || transfer.id !== job.id || !host.library.isShowing(transfer.build)) return false;
    transfer = undefined;
    if (!deliver(job)) return false;
    downloads.manager.delivered(job.id);
    return true;
  };
  downloads.finisher('friend-media', finishedHere(deliverMedia));
  downloads.finisher('friend-table', finishedHere(deliverTable));
  downloads.deliverer('friend-media', deliverMedia);
  downloads.deliverer('friend-table', deliverTable);
  // « Revenir à : Bibliothèque de Bruno » : sa bibliothèque, sur la table d'où venait le téléchargement.
  downloads.opener('friend-library', (to) => {
    if (to.screen !== 'friend-library') return;
    const home = () => open(to.friend, () => host.library.openSystem());
    if (to.table && ready(to.friend)?.tables.some((x) => x.id === to.table)) openTable(to.friend, to.table, home);
    else home();
  });

  /**
   * Écran de la réception : ce téléchargement de la file, en direct, avec sa barre. Il dit qu'elle
   * est bien lancée, une seule fois, et qu'elle continue si on le quitte (01/11/2026 : on revenait à
   * la liste sans le savoir, et on la relançait) ; Exit ou « Continuer en arrière-plan » le quittent.
   */
  function buildTransfer(id: string, back: () => void): Built {
    const job = downloads.manager.get(id);
    const whole = job?.kind === 'friend-table';
    const plain = job?.source.label ?? '';
    const active = !!job && isActive(job);
    const leave = () => {
      if (active) flash = { text: t('La réception continue'), detail: t('Sa progression reste sur la table, et dans Téléchargements (menu système)'), tone: 'info', icon: 'download' };
      transfer = undefined;
      back();
    };
    const rows: Row[] = [];
    if (!job) rows.push({ text: t('Réception retirée de la liste'), tone: 'quiet' });
    else {
      const amount = receptionDetail(job);
      const bar = receptionBar(job);
      if (job.state === 'waiting') rows.push({ text: downloadStateLabel(job), detail: [amount, downloadReasonText(job), t('reprise automatique à son retour')].filter(Boolean).join(' · '), icon: 'refresh', tone: 'warning', progress: bar });
      else if (job.state === 'paused') rows.push({ text: t('Réception en pause'), detail: amount, icon: 'pause', tone: 'quiet', progress: bar });
      else if (job.state === 'failed') rows.push({ text: t('Réception arrêtée'), detail: downloadReasonText(job), icon: 'alert', tone: 'error' });
      else if (job.state === 'cancelled') rows.push({ text: t('Réception annulée'), tone: 'info' });
      else if (job.state === 'done') rows.push({ text: whole ? (installed(job) ? t('Table reçue et installée') : t('Reçue, pas encore installée')) : t('Médias reçus et vérifiés'), detail: [amount, whole && !installed(job) ? t('chaque fichier vérifié ; elle n’est pas encore dans ta bibliothèque') : undefined].filter(Boolean).join(' · '), icon: 'check', tone: 'ok' });
      else if (jobBytes(job).received || job.state === 'running') rows.push({ text: t('Réception en cours'), detail: amount, icon: 'download', tone: 'info', progress: bar });
      else rows.push({ text: t('Demande à sa borne…'), detail: amount, icon: 'clock', tone: 'quiet', progress: { tone: 'info' } });
      // Un fichier facultatif refusé : sauté, avec sa raison exacte ; les autres sont arrivés.
      const skipped = skippedFiles(job);
      if (skipped.length) rows.push({ text: tn(skipped.length, '{n} fichier sauté', '{n} fichiers sautés'), detail: skipped.map((s) => s.why).join(' · '), icon: 'alert', tone: 'warning' });
      // Elle est lancée, une fois pour toutes : le dire, et où la retrouver.
      if (active)
        rows.push({
          text: t('Lancée à {time} : rien d’autre à faire', { time: downloadClock(job.created) }),
          detail: t('Elle continue si tu quittes cet écran. La table le montre dans la bibliothèque de {name} : Valider dessus revient ici, sans la relancer.', { name: plain }),
          icon: 'info',
          tone: 'quiet',
        });
    }
    const actions: Action[] = [];
    if (job && active) {
      actions.push({ label: t('Continuer en arrière-plan'), detail: t('Revenir à la table ; la réception continue, sa progression reste visible'), icon: 'back', run: leave });
      if (job.state === 'paused') actions.push({ label: t('Reprendre la réception'), icon: 'play', tone: 'ok', run: () => (downloads.manager.resume(id), host.redraw()) });
      actions.push({ label: t('Annuler la réception'), detail: t('Ce qui est reçu est effacé'), icon: 'close', tone: 'error', run: () => { downloads.manager.cancel(id); flash = { text: t('Réception annulée'), tone: 'info' }; transfer = undefined; back(); } });
    } else if (job?.state === 'done') {
      // La suite d'abord : l'installer, ou vérifier ses médias ; jamais revenir d'où l'on vient.
      if (!whole || !installed(job)) actions.push({ label: whole ? t('Installer dans ma bibliothèque') : t('Vérifier et enregistrer les médias'), detail: whole ? t('Le plan d’ajout de cette table montre tout avant d’installer') : t('Le brouillon de « Médias du jeu » : vérifie, puis enregistre'), icon: whole ? 'table-add' : 'image', tone: 'ok', run: () => downloads.deliver(job) });
      // Déjà reçue : la reprendre est un choix, jamais un second Start sur la table.
      const key = job.source.key;
      const tableId = typeof job.data?.table === 'string' ? job.data.table : undefined;
      if (whole && key && tableId)
        actions.push({ label: t('Récupérer de nouveau'), detail: t('Seulement si {name} a changé sa table depuis sa réception ({date})', { name: plain, date: downloadClock(job.finished ?? job.updated) }), icon: 'refresh', run: () => { downloads.manager.remove(id); transfer = undefined; openParts(key, tableId, back); } });
      actions.push({ label: t('Retour'), icon: 'back', run: leave });
    } else actions.push({ label: t('Retour'), icon: 'back', run: leave });
    return {
      heading: whole ? t('Réception de la table') : t('Réception des médias'),
      icon: whole ? 'table-add' : 'image-download',
      subheading: job ? t('de {name} · {table}', { name: plain, table: say(job.title) }) : undefined,
      lead: whole
        ? t('Chaque fichier est vérifié à l’arrivée (taille, empreinte), puis le plan d’ajout montre tout avant d’installer. Si {name} se déconnecte, la réception reprend seule à son retour.', { name: plain })
        : t('Chaque fichier est vérifié à l’arrivée (taille, empreinte, contenu) avant d’entrer dans le brouillon des médias de ta table. Si {name} se déconnecte, la réception reprend seule à son retour.', { name: plain }),
      sections: [{ rows }],
      actions,
      back: leave,
    };
  }

  return {
    open,
    detail,
    addView,
    openMatching(key, identity, back, want) {
      const entry = ready(key)?.tables.find((x) => sameTable(x.table, identity));
      if (!entry) return open(key, back);
      // Sa version d'une table qu'on a : droit au choix des parties, celles demandées cochées.
      if (want?.length && matchOf(key, entry.id)?.mine) return openParts(key, entry.id, () => openTable(key, entry.id, back), want);
      openTable(key, entry.id, back);
    },
    liveView(key) {
      const name = friendName(key);
      const s = content.library(key);
      if (s.state !== 'ready') return { key, name, library: s.state, tables: [] };
      const theirs = s.library.tables;
      const plain = theirs.map((x) => ({ table: x.table, ...(x.bytes ? { bytes: x.bytes } : {}) }));
      // Une borne d'avant le 31/10/2026 ne donne pas ses versions : ses tables, sans jugement de version.
      if (!s.library.versions) return { key, name, library: 'old', tables: plain };
      // Les versions seulement des tables qui peuvent être les miennes : sa borne ne lit que celles-là.
      const mineNow = mine();
      let kept = wantedKept.get(key);
      if (!kept || kept.library !== s.library || kept.mine !== mineNow) {
        const own = mineNow.map((m) => ({ identity: m.identity, ...(sizeOf(m.table.file) ? { bytes: sizeOf(m.table.file)! } : {}) }));
        kept = { library: s.library, mine: mineNow, wanted: theirs.filter((x) => own.some((m) => liveCandidate(m, x))) };
        wantedKept.set(key, kept);
      }
      const wanted = kept.wanted;
      const known = content.tableVersions(key, wanted.map((x) => x.id));
      return {
        key,
        name,
        library: 'ready',
        tables: theirs.map((x, i) => {
          const v = known.get(x.id);
          return { ...plain[i]!, ...(v === 'pending' ? { pending: true } : v ? { ...(v.print ? { print: v.print } : {}), ...(v.script ? { script: v.script } : {}) } : {}) };
        }),
      };
    },
  };
}
