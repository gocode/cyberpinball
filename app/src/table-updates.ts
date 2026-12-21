// Mises à jour des tables installées (05/12/2026) : la détection (tableupdates.ts, core) tenue à jour
// en arrière-plan, et ses écrans.
//
// Charge : la base VPS déjà en cache (vps.ts : 13 octets vérifiés au plus toutes les 12 h, la base
// téléchargée seulement quand elle a changé, et seulement si une table est reliée à VPS). Chaque table
// n'est lue qu'une fois (taille et date gardées) ; ensuite, la comparaison se fait en mémoire, à
// chaque nouvelle base ou quand les tables changent. Rien n'est téléchargé d'office : « Récupérer la
// nouvelle version » ouvre « Ce qu'il faut » du catalogue.
//
// Signalement (décidé le 05/12/2026) : pastille de la roue dentée, de la rubrique Tables et
// de son entrée « Mises à jour des tables » (attention()) ; pastille sur la table dans « Toutes les
// tables » ; ligne « Mise à jour disponible » du menu en partie. Vue une fois (la liste ou l'écran
// de la table ouverts, 06/12/2026), une mise à jour garde sa ligne mais perd toutes ses pastilles,
// même sans rien installer ; seule une version plus récente les rallume. Cela remplace le bouton
// « Ignorer cette version » de la 0.2.6-essai.51.

// Index de recherche (18/12/2026) : `opens: false` marque un écran par donnée (une table, un fichier, un téléchargement, un créateur…), de geste ou de confirmation : rien à y chercher (system-index.ts).
import * as fs from 'node:fs';
import {
  SYSTEM_ITEMS,
  formatDay,
  declaredKey,
  declaredVersionOf,
  identifyVpsFile,
  markUpToDate,
  pendingTableUpdate,
  tableUpdateSeen,
  readTableUpdateStore,
  readVpxTableInfo,
  t,
  tableSourceOf,
  tableUpdateKey,
  tn,
  versionKey,
  versionLabel,
  vpxVersions,
  writeTableUpdateStore,
  type TableEntry,
  type TableInfoFile,
  type TableUpdate,
  type TableUpdateRecord,
  type TableUpdateStore,
  type VpsDb,
  type VpsGame,
  type VpsRefresh,
  type VpsTableFile,
} from '@cyberpinball/core';
import type { Action, Built, Row, Section } from './library';

/** Première vérification après le démarrage : le front-end a fini de s'ouvrir. */
const FIRST_CHECK_MS = 60_000;
/** Vérifications suivantes : la base elle-même n'est relue chez VPS qu'au plus toutes les 12 h (vps.ts). */
const CHECK_EVERY_MS = 3600_000;
/** Une pause rendue à la boucle d'évènements toutes les N tables lues. */
const YIELD_EVERY = 8;

export interface TableUpdatesOptions {
  dataDir: () => string;
  tables: () => TableEntry[];
  /** La base VPS en cache, sans réseau (undefined : jamais reçue). */
  cached: () => VpsDb | undefined;
  /** Vérifie la base chez VPS (au plus toutes les 12 h, sauf `force`) et la télécharge si elle a changé. */
  refresh: (force?: boolean) => Promise<VpsRefresh>;
  changed: () => void;
  log: (line: string) => void;
  /** Réécrit le .info de la table (celui de son dossier, partagé par ses versions) ; renvoie le nouveau contenu, déjà posé sur `table.info`. */
  saveInfo: (table: TableEntry, change: (info: TableInfoFile) => TableInfoFile) => TableInfoFile;
}

export interface TableUpdatesScreens {
  show: (build: () => Built, at?: number) => void;
  /** « Ce qu'il faut » du catalogue pour cette version (rien n'est téléchargé d'office). */
  openNeeds: (gameId: string, fileId: string) => void;
  openSheet: (table: TableEntry, back: () => void) => void;
  /** Le menu système, sur l'entrée « Mises à jour des tables ». */
  home: () => void;
  /** La ligne « Compléments pour cette version » du Catalogue (creator-update-fit-menu.ts) ; undefined : rien à proposer. */
  complements?: (table: TableEntry, update: TableUpdate, back: () => void) => Action | undefined;
}

export interface PendingUpdate {
  table: TableEntry;
  update: TableUpdate;
  /** Jamais vue : pastille rouge. Vue, elle reste listée sans pastille (06/12/2026). */
  fresh: boolean;
}

export function createTableUpdates(opts: TableUpdatesOptions) {
  let store: TableUpdateStore | undefined;
  let pending = new Map<string, PendingUpdate>();
  /** Tables reliées à un jeu VPS dont la version reste à confirmer : les candidates. */
  let unsure = new Map<string, { table: TableEntry; game: VpsGame; candidates: string[] }>();
  let scanning: Promise<void> | undefined;
  let again = false;
  let checking = false;
  let lastProblem: string | undefined;
  let timers: NodeJS.Timeout[] = [];

  const load = () => (store ??= readTableUpdateStore(opts.dataDir()));
  const save = () => {
    try {
      writeTableUpdateStore(opts.dataDir(), load());
    } catch (e) {
      opts.log(`Mises à jour des tables : état non gardé (${(e as Error).message}).`); // i18n-ignore : journal
    }
  };
  const vpx = (table: TableEntry) => table.emulator === 'vpx' && /\.vpx$/i.test(table.file);
  const linked = (table: TableEntry) => vpx(table) && Boolean(tableSourceOf(table.info) ?? table.info.Info?.VPSId);

  /** Ce que la table dit d'elle-même, lu une seule fois par fichier. */
  function identify(table: TableEntry, game: VpsGame, size: number, mtime: number): TableUpdateRecord {
    const source = tableSourceOf(table.info);
    // La version que le joueur ou son menu déclare (Popper : GAMEVER) passe avant celle du .vpx, que les auteurs oublient de changer.
    const declared = declaredVersionOf(table.info);
    const mark = { declared: declaredKey(declared) };
    if (source && source.vpsGameId === game.id) return { size, mtime, gameId: game.id, match: { kind: 'found', fileId: source.vpsFileId, by: 'source' }, ...(source.version ? { version: source.version } : {}), ...mark };
    const info = readVpxTableInfo(table.file);
    const version = declared?.version ?? info?.version;
    const authors = table.info.Info?.Authors?.length ? table.info.Info.Authors : info?.author ? [info.author] : [];
    const match = identifyVpsFile(game, { title: table.info.Info?.Title ?? table.title, fileName: table.file, authors, version });
    return { size, mtime, gameId: game.id, match, ...(version ? { version } : {}), ...mark };
  }

  /** La mise à jour en attente d'une table, d'après ce qui est gardé. */
  function compute(db: VpsDb, games: Map<string, VpsGame>, table: TableEntry, record: TableUpdateRecord | undefined, key: string): void {
    pending.delete(key);
    unsure.delete(key);
    if (!record) return;
    const update = pendingTableUpdate(db, record, tableSourceOf(table.info), declaredVersionOf(table.info));
    if (update) pending.set(key, { table, update, fresh: !tableUpdateSeen(record, update) });
    else if (record.match.kind === 'unsure') {
      const game = games.get(record.gameId);
      if (game) unsure.set(key, { table, game, candidates: record.match.candidates });
    }
  }

  async function scanNow(): Promise<void> {
    const db = opts.cached();
    if (!db) return;
    const games = new Map(db.games.map((g) => [g.id, g] as const));
    const s = load();
    const seen = new Set<string>();
    let dirty = false;
    let read = 0;
    const nextPending = new Map<string, PendingUpdate>();
    const nextUnsure = new Map<string, { table: TableEntry; game: VpsGame; candidates: string[] }>();
    // Les cartes en cours restent montrées pendant la lecture : remplacées d'un coup à la fin.
    const was = { pending, unsure };
    pending = nextPending;
    unsure = nextUnsure;
    try {
      for (const table of opts.tables()) {
        if (!linked(table)) continue;
        const key = tableUpdateKey(table.file);
        seen.add(key);
        const gameId = tableSourceOf(table.info)?.vpsGameId ?? table.info.Info!.VPSId!;
        const game = games.get(gameId);
        if (!game) continue;
        let stat: fs.Stats;
        try {
          stat = fs.statSync(table.file);
        } catch {
          continue;
        }
        let record = s.tables[key];
        if (!record || record.size !== stat.size || record.mtime !== stat.mtimeMs || record.gameId !== gameId || (record.declared ?? '') !== declaredKey(declaredVersionOf(table.info))) {
          record = identify(table, game, stat.size, stat.mtimeMs);
          s.tables[key] = record;
          dirty = true;
          if (++read % YIELD_EVERY === 0) await new Promise((r) => setImmediate(r));
        }
        compute(db, games, table, record, key);
      }
    } catch (e) {
      pending = was.pending;
      unsure = was.unsure;
      throw e;
    }
    for (const key of Object.keys(s.tables)) {
      if (!seen.has(key)) {
        delete s.tables[key];
        dirty = true;
      }
    }
    if (dirty) save();
    opts.log(`Mises à jour des tables : ${pending.size} en attente, ${unsure.size} à confirmer (${read} table(s) lue(s)).`); // i18n-ignore : journal
    opts.changed();
  }

  /** Relit ce qui a changé et recompare ; une demande pendant la lecture la relance une fois à la fin. */
  function scan(): Promise<void> {
    if (scanning) {
      again = true;
      return scanning;
    }
    scanning = scanNow()
      .catch((e) => opts.log(`Mises à jour des tables : lecture interrompue (${(e as Error).message}).`)) // i18n-ignore : journal
      .finally(() => {
        scanning = undefined;
        if (again) {
          again = false;
          void scan();
        }
      });
    return scanning;
  }

  /** Vérifie la base VPS (rien sur le réseau si elle a moins de 12 h), puis recompare si elle a changé ou si rien n'est encore lu. */
  async function check(force = false): Promise<void> {
    if (!opts.tables().some(linked)) return;
    checking = true;
    opts.changed();
    try {
      const result = await opts.refresh(force);
      lastProblem = result.status === 'offline' ? result.message ?? t('Base VPS injoignable') : undefined;
      if (result.status === 'updated' || !store || force) await scan();
    } finally {
      checking = false;
      opts.changed();
    }
  }

  function start(): void {
    stop();
    const first = setTimeout(() => {
      // Ce qui est déjà en cache d'abord : les pastilles sans attendre le réseau.
      void scan().then(() => check());
    }, FIRST_CHECK_MS);
    const every = setInterval(() => void check(), CHECK_EVERY_MS);
    first.unref?.();
    every.unref?.();
    timers = [first, every];
  }

  function stop(): void {
    for (const x of timers) clearTimeout(x);
    timers = [];
  }

  /** Les tables ont changé (ajout, retrait, nouvelle version installée) : recomparées, la base n'est pas relue. */
  function tablesChanged(): void {
    if (!store && !pending.size) return;
    void scan();
  }

  const keyOf = (table: TableEntry) => tableUpdateKey(table.file);

  /** Le fichier VPS que la table installée est reconnue pour être (jamais un candidat à confirmer) ; undefined : pas reconnue. */
  function vpsFileOf(table: TableEntry): { gameId: string; fileId: string } | undefined {
    const record = load().tables[keyOf(table)];
    return record?.match.kind === 'found' ? { gameId: record.gameId, fileId: record.match.fileId } : undefined;
  }

  function forTable(table: TableEntry): TableUpdate | undefined {
    return pending.get(keyOf(table))?.update;
  }

  function sorted<T extends { table: TableEntry }>(list: Iterable<T>): T[] {
    return [...list].sort((a, b) => a.table.title.localeCompare(b.table.title));
  }

  /** Change ce qui est gardé pour une table, puis la recompare. */
  function edit(table: TableEntry, change: (record: TableUpdateRecord) => void): void {
    const db = opts.cached();
    const key = keyOf(table);
    const record = load().tables[key];
    if (!db || !record) return;
    change(record);
    save();
    compute(db, new Map(db.games.map((g) => [g.id, g] as const)), table, record, key);
    opts.changed();
  }

  /** Une mise à jour jamais vue : sa pastille. */
  function isNew(table: TableEntry): boolean {
    return pending.get(keyOf(table))?.fresh ?? false;
  }

  /**
   * Le joueur a pris connaissance de ces mises à jour (liste ou écran de la table ouverts) : leurs pastilles
   * s'éteignent, même sans rien installer ; une version plus récente chez VPS les rallumera.
   */
  function markSeen(list: readonly PendingUpdate[]): void {
    const s = load();
    let n = 0;
    for (const p of list) {
      const record = s.tables[keyOf(p.table)];
      if (!p.fresh || !record) continue;
      record.seen = versionKey(p.update.latest);
      delete record.ignored;
      p.fresh = false;
      n++;
    }
    if (!n) return;
    save();
    opts.log(`Mises à jour des tables : ${n} vue(s), pastille éteinte.`); // i18n-ignore : journal
    opts.changed();
  }

  /**
   * « J'ai cette version » (issue 19) : ces tables sont à jour de la version VPS qu'elles attendent. La version est
   * gardée dans leur .info (table-declared.ts) : elles sortent de la liste jusqu'à une version VPS plus récente, et
   * seule leur pastille s'éteint avec `markSeen`, qui ne dit rien de ce qui est installé. Le nombre marqué est rendu.
   */
  function markCurrent(list: readonly PendingUpdate[]): number {
    const db = opts.cached();
    if (!db || !list.length) return 0;
    const games = new Map(db.games.map((g) => [g.id, g] as const));
    const s = load();
    let n = 0;
    for (const p of [...list]) {
      const key = keyOf(p.table);
      try {
        opts.saveInfo(p.table, (info) => markUpToDate(info, p.update.latest));
      } catch (e) {
        opts.log(`Mises à jour des tables : ${p.table.title} non marquée à jour (${(e as Error).message}).`); // i18n-ignore : journal
        continue;
      }
      const declared = declaredVersionOf(p.table.info);
      const record = s.tables[key];
      if (record) {
        record.declared = declaredKey(declared);
        if (declared?.version) record.version = declared.version;
        delete record.seen;
        delete record.ignored;
      }
      compute(db, games, p.table, record, key);
      n++;
    }
    if (n) {
      save();
      opts.log(`Mises à jour des tables : ${n} table(s) marquée(s) à jour par le joueur.`); // i18n-ignore : journal
      opts.changed();
    }
    return n;
  }

  function choose(table: TableEntry, fileId: string | undefined): void {
    edit(table, (r) => {
      r.match = fileId ? { kind: 'found', fileId, by: 'player' } : { kind: 'none', by: 'player' };
      delete r.seen;
      delete r.ignored;
    });
  }

  // ---------- Écrans ----------

  function screens(ui: TableUpdatesScreens) {
    const item = SYSTEM_ITEMS['table-updates'];
    /** Les mises à jour nouvelles à l'ouverture de l'écran : elles gardent leur marque le temps de la visite. */
    let shownFresh = new Set<string>();

    function openList(focus?: TableEntry): void {
      const list = sorted(pending.values());
      const at = focus ? list.findIndex((p) => p.table.file === focus.file) : -1;
      shownFresh = new Set(list.filter((p) => p.fresh).map((p) => keyOf(p.table)));
      ui.show(buildList, Math.max(0, at));
      markSeen(list);
    }

    function buildList(): Built {
      const list = sorted(pending.values());
      const doubt = sorted(unsure.values());
      const actions: Action[] = [];
      const sections: Section[] = [];
      if (list.length) {
        sections.push({
          title: tn(list.length, '{n} table à mettre à jour', '{n} tables à mettre à jour'),
          rows: list.map(({ table, update }): Row => ({
            text: table.title,
            detail: t('{version} : {reason}', { version: versionLabel(update.latest), reason: update.reason }),
            badges: [t('Mise à jour')],
            ...(shownFresh.has(keyOf(table)) && { unread: true }),
            pick: true,
            action: actions.push({ label: table.title, key: `update:${table.file}`, opens: false as const, run: () => openFor(table, () => openList(table)) }) - 1,
          })),
        });
      }
      if (doubt.length) {
        sections.push({
          title: tn(doubt.length, '{n} table à confirmer', '{n} tables à confirmer'),
          rows: doubt.map(({ table, candidates }): Row => ({
            text: table.title,
            detail: tn(candidates.length, '{n} version possible chez VPS : choisis la tienne une fois', '{n} versions possibles chez VPS : choisis la tienne une fois'),
            badges: [t('À confirmer')],
            pick: true,
            action: actions.push({ label: table.title, key: `choose:${table.file}`, opens: false as const, run: () => openChoose(table, () => openList()) }) - 1,
          })),
        });
      }
      if (!sections.length) {
        const any = opts.tables().some(linked);
        sections.push({
          rows: [
            any
              ? { text: t('Toutes tes tables sont à jour'), detail: t('Comparées à la base VPS à chaque nouvelle version de la base.'), tone: 'ok', icon: 'check' }
              : { text: t('Aucune table reliée à la base VPS'), detail: t('Les tables installées depuis le catalogue, ou reconnues dans la base VPS, sont suivies ici.'), tone: 'quiet' },
          ],
        });
      }
      if (list.length) {
        actions.push({
          label: t('Tout marquer à jour'),
          detail: tn(list.length, 'Tu as déjà la dernière version de cette table : elle sort de la liste jusqu’à une version plus récente', 'Tu as déjà la dernière version de ces {n} tables : elles sortent de la liste jusqu’à une version plus récente'),
          icon: 'check',
          key: 'mark-all',
          opens: false as const, run: () => ui.show(() => buildConfirmAll(list.length)),
        });
      }
      actions.push({
        label: checking ? t('Vérification en cours…') : t('Vérifier maintenant'),
        detail: lastProblem ? t('Dernier essai : {reason}', { reason: lastProblem }) : t('Une petite requête : la base n’est téléchargée que si elle a changé'),
        icon: 'refresh',
        key: 'check',
        run: () => void check(true),
      });
      actions.push({ label: t('Retour'), icon: 'back', key: 'back', run: ui.home });
      return {
        heading: item.label,
        icon: item.icon,
        subheading: checking ? t('Vérification de la base VPS…') : list.length ? tn(list.length, '{n} mise à jour disponible', '{n} mises à jour disponibles') : t('Tout est à jour'),
        lead: t('Chaque table est comparée à la base VPS, sans requête par table. Rien n’est téléchargé d’office : valider ouvre la table, puis ce qu’il faut pour sa nouvelle version.'),
        sections,
        actions,
        back: ui.home,
      };
    }

    /** Demande une fois avant de marquer toute la liste : la liste ne dit pas ce qui est vraiment installé. */
    function buildConfirmAll(count: number): Built {
      return {
        heading: t('Tout marquer à jour'),
        place: item.label,
        icon: item.icon,
        subheading: tn(count, '{n} table', '{n} tables'),
        lead: t('Cyber Pinball ne peut pas vérifier ce qui est installé : il compare à la version que tu dis avoir. Marque tout seulement si tu as déjà les dernières versions. Une version plus récente chez VPS remettra la table dans la liste.'),
        sections: [],
        actions: [
          {
            label: tn(count, 'Oui, marquer cette table à jour', 'Oui, marquer ces {n} tables à jour'),
            icon: 'check',
            key: 'confirm-mark-all',
            run: () => {
              markCurrent(sorted(pending.values()));
              openList();
            },
          },
          { label: t('Annuler'), icon: 'back', key: 'cancel', opens: false as const, run: () => openList() },
        ],
        back: () => openList(),
      };
    }

    /** L'écran de mise à jour d'une table (depuis la liste, « Toutes les tables », la fiche ou après une partie). */
    function openFor(table: TableEntry, back: () => void = () => openList(table)): void {
      if (!forTable(table)) {
        if (unsure.has(keyOf(table))) return openChoose(table, back);
        return openList();
      }
      const current = pending.get(keyOf(table));
      const fresh = current?.fresh ?? false;
      ui.show(() => buildFor(table, back, fresh));
      if (current) markSeen([current]);
    }

    function buildFor(table: TableEntry, back: () => void, fresh = false): Built {
      const update = forTable(table);
      const record = load().tables[keyOf(table)];
      const actions: Action[] = [];
      const rows: Row[] = [];
      if (update) {
        const latest = update.latest;
        rows.push({ label: t('Installée'), text: update.installed.version ? t('Version {version}', { version: update.installed.version }) : t('Version inconnue'), detail: update.installed.updatedAt ? t('Publiée le {date}', { date: formatDay(update.installed.updatedAt) }) : undefined });
        rows.push({ label: t('Chez VPS'), text: versionLabel(latest), detail: latest.updatedAt ? t('Mise à jour le {date}', { date: formatDay(latest.updatedAt) }) : undefined, badges: [t('Nouvelle version')], ...(fresh && { unread: true }) });
        rows.push({ label: t('Pourquoi'), text: update.reason });
        actions.push({ label: t('Récupérer la nouvelle version'), detail: t('Ce qu’il faut pour cette version : rien n’est téléchargé sans toi'), icon: 'download', key: 'get', opens: false as const, run: () => ui.openNeeds(update.game.id, latest.id) });
        const complements = ui.complements?.(table, update, () => openFor(table, back));
        if (complements) actions.push(complements);
        actions.push({
          label: t('J’ai cette version'),
          detail: t('Ta table est déjà à jour (la version écrite dans le fichier n’a pas été changée par son auteur) : elle sort de la liste jusqu’à une version plus récente'),
          icon: 'check',
          key: 'have',
          run: () => {
            markCurrent([{ table, update, fresh: false }]);
            back();
          },
        });
      }
      if (record && record.match.kind === 'found' && record.match.by !== 'source') {
        actions.push({ label: t('Ce n’est pas ma version'), detail: t('Choisir parmi les versions de ce jeu chez VPS'), icon: 'list', key: 'choose', opens: false as const, run: () => openChoose(table, () => openFor(table, back)) });
      }
      actions.push({ label: t('Fiche de la table'), icon: 'tables', key: 'sheet', opens: false as const, run: () => ui.openSheet(table, () => openFor(table, back)) });
      actions.push({ label: t('Retour'), icon: 'back', key: 'back', run: back });
      return {
        heading: table.title,
        place: item.label,
        icon: item.icon,
        subheading: update ? t('Mise à jour disponible') : t('À jour'),
        sections: [{ kind: 'facts', rows }],
        variant: 'facts',
        actions,
        back,
      };
    }

    /** Choisir une fois la version VPS de cette table : les candidates d'abord, puis les autres versions du jeu. */
    function openChoose(table: TableEntry, back: () => void): void {
      ui.show(() => buildChoose(table, back));
    }

    function buildChoose(table: TableEntry, back: () => void): Built {
      const record = load().tables[keyOf(table)];
      const game = record ? opts.cached()?.games.find((g) => g.id === record.gameId) : undefined;
      const candidates = record?.match.kind === 'unsure' ? record.match.candidates : [];
      const files: VpsTableFile[] = game ? vpxVersions(game) : [];
      const ordered = [...files.filter((f) => candidates.includes(f.id)), ...files.filter((f) => !candidates.includes(f.id))];
      const current = record?.match.kind === 'found' ? record.match.fileId : undefined;
      const actions: Action[] = [];
      const rows: Row[] = ordered.map((f) => ({
        text: versionLabel(f),
        detail: [f.edition, f.updatedAt ? t('mise à jour le {date}', { date: formatDay(f.updatedAt) }) : undefined].filter(Boolean).join(' · ') || undefined,
        badges: candidates.includes(f.id) ? [t('Probable')] : [],
        current: f.id === current,
        pick: true,
        action:
          actions.push({
            label: versionLabel(f),
            key: `file:${f.id}`,
            run: () => {
              choose(table, f.id);
              if (forTable(table)) openFor(table, back);
              else back();
            },
          }) - 1,
      }));
      actions.push({ label: t('Aucune de ces versions'), detail: t('Cette table ne sera plus comparée'), icon: 'eye-off', key: 'none', run: () => (choose(table, undefined), back()) });
      actions.push({ label: t('Retour'), icon: 'back', key: 'back', run: back });
      return {
        heading: t('Quelle version est installée ?'),
        place: item.label,
        icon: item.icon,
        subheading: table.title,
        lead: t('Plusieurs versions de {game} existent chez VPS. Choisis celle de ta table une fois : ses mises à jour seront ensuite signalées.', { game: game?.name ?? table.title }),
        sections: [{ rows }],
        actions,
        back,
      };
    }

    return { openList, openFor };
  }

  return {
    start,
    stop,
    check,
    scan,
    tablesChanged,
    forTable,
    vpsFileOf,
    isNew,
    choose,
    /** « J'ai cette version » pour une table : à jour jusqu'à une version VPS plus récente. */
    markTableCurrent: (table: TableEntry) => {
      const p = pending.get(keyOf(table));
      return p ? markCurrent([p]) : 0;
    },
    screens,
    /** Pastille rouge (engrenage, Tables, l'entrée) : une mise à jour que le joueur n'a pas encore vue. */
    attention: () => [...pending.values()].some((p) => p.fresh),
    count: () => pending.size,
    unsureCount: () => unsure.size,
    pending: () => sorted(pending.values()),
  };
}

export type TableUpdates = ReturnType<typeof createTableUpdates>;
