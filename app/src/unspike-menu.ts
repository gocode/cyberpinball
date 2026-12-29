// UnSpike, les écrans (essai) : de la fiche d'une table gérée à la copie qui fait tourner le programme
// Stern. Le parcours ne retient rien : son étape se lit sur le disque (UnSpike posé et inscrit, carte
// rangée, copie préparée), donc quitter et revenir reprend au même endroit. Le programme de la machine
// n'est jamais téléchargé pour le joueur : il ouvre la page de Stern et accepte le contrat lui-même.

import * as fs from 'node:fs';
import * as path from 'node:path';

import { compareCardVersions, formatList, formatSize, pageOf, PINNED_CARDS, readInfo, spikeCatalogue, spikeMap, t, tableMediaDir, writeFileAtomic, type TableEntry, type TableInfoFile } from '@cyberpinball/core';

import { watchDownloads } from './downloads-watch';
import { emulatorsFolder } from './emulateurs';
import type { Action, Built, JourneyStepView, Tone } from './library-types';
import { registeredUnspike, spikeFactsOf } from './unspike';
import { cardBytes, cardsFor, newerCardLine, newerCardText, searchCard, STERN_CARDS_PAGE, sternLinks, storeCard, storedCard, wrongCardText, wrongEditions, type CardSearch, type SpikeCard, type SpikeUpdate } from './unspike-card';
import { SpikeError } from './unspike-files';
import { existingSpike, installSpike, loadSpikeState, removeSpike, saveSpikeState, spikeComplete, UNSPIKE_SOURCE, spikeSystemRegistry, type SpikeInstallOptions, type SpikeRegistry } from './unspike-install';
import type { SternMachineOutcome } from './unspike-machines';
import { cardWaitingForUpdateAsync, compareEngineVersions, isPrerelease, updateBadgeAsync } from './unspike-update';
import { prepareSpikeTable, spikeCopyPlace, toolFiles, type RunTool } from './unspike-table';
import type { AcquireRequest } from './acquire-window';

/** Entre deux dessins pendant un travail long. */
const PROGRESS_EVERY_MS = 250;

/** Ce que les essais remplacent : registre, téléchargement, outil de préparation, place disque. */
export interface SpikeServices {
  registry: SpikeRegistry;
  fetch?: typeof fetch;
  source?: NonNullable<SpikeInstallOptions['source']>;
  tool?: { exe: string; vbs: string };
  run?: RunTool;
  free?(dir: string): number | undefined;
  /** Windows « N » sans le Media Feature Pack : le jeu tourne sans vidéo (notice d'UnSpike). */
  noVideo?(): boolean;
  /** La carte (8 à 32 Go en vrai) : doublée par les essais. */
  cards?: { searchCard: typeof searchCard; storedCard: typeof storedCard; storeCard: typeof storeCard };
}

export interface SpikeScreensHost {
  dataDir: string;
  root(): string | undefined;
  /** Dossier de l'application (natif\unspike). */
  appDir: string;
  library: {
    openCustom(build: () => Built, at?: number): void;
    openNotice(heading: string, lines: string[], then?: () => void): void;
    openSheet(table: TableEntry): void;
    changed(): void;
    showing(build: () => Built): boolean;
    reloadTables(file?: string): void;
  };
  tables(): TableEntry[];
  tablesDir(): string;
  /** Téléchargements de Windows. */
  downloadsDir(): string;
  /** La page dans le navigateur intégré. */
  openPage(request: AcquireRequest): void;
  services: SpikeServices;
  log?(line: string): void;
  /**
   * La machine Stern de cette table mise en route (Stern, langue, Free Play, volume), sur l'écran du parcours
   * plutôt qu'au début de la première partie. Absent (essais hors écran) : la première partie s'en charge.
   */
  prepareMachine?(file: string, o: { starting(): void; signal: AbortSignal }): Promise<SternMachineOutcome>;
  /** La machine de cette table attend-elle encore sa mise en route ? */
  machinePending?(file: string): boolean;
  /** Combien de temps la pastille de mise à jour garde sa réponse (registre et dossiers relus au-delà) ; 0 : jamais (essais). */
  badgeEveryMs?: number;
  /** Délai entre la demande de la pastille et son calcul : l'écran qui la demande est dessiné avant. Défaut 2 s ; 0 (essais). */
  badgeDelayMs?: number;
}

/**
 * Les services réels. Hors écran (essais, captures), jamais le vrai registre ni le vrai téléchargement :
 * le module désigné par CYBERPINBALL_UNSPIKE_SIMULE les fournit, sinon tout est inerte.
 */
export function spikeServices(offscreen: boolean, env: NodeJS.ProcessEnv = process.env): SpikeServices {
  // Le décodeur H.264 de Windows est le fichier que les éditions « N » n'ont pas sans le pack.
  const noVideo = () => !fs.existsSync(path.join(env.SystemRoot ?? 'C:\\Windows', 'System32', 'msmpeg2vdec.dll'));
  if (!offscreen) return { registry: spikeSystemRegistry(registeredUnspike), noVideo };
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  if (env.CYBERPINBALL_UNSPIKE_SIMULE) return require(env.CYBERPINBALL_UNSPIKE_SIMULE) as SpikeServices;
  return {
    registry: { registered: () => undefined, register: async () => {}, unregister: async () => {} },
    fetch: async () => Promise.reject(new SpikeError(t('Aucun réseau pendant les essais.'), 'reseau')), // i18n-ignore : essais
  };
}

/** Ce que le parcours fait d'une table : préparer une copie d'une originale, ou réparer une copie. */
export interface SpikeTarget {
  kind: 'original' | 'copie';
  games: string[];
  /** Cartes de table (originale seulement). */
  maps: string[];
}

/** Une copie, ou une table qui attend déjà UnSpike : réparer, rien à préparer. */
export function spikeTargetOf(table: TableEntry, dataDir: string): SpikeTarget | undefined {
  if (table.emulator !== 'vpx') return undefined;
  const facts = spikeFactsOf(table, dataDir);
  return facts?.engine === 'unspike' && facts.game ? { kind: 'copie', games: [facts.game], maps: [] } : undefined;
}

/** La cible d'une originale, d'après les cartes de table gardées avec ses faits. */
export function spikeOriginal(maps: readonly string[] | undefined): SpikeTarget | undefined {
  const games = [...new Set((maps ?? []).map((m) => spikeMap(m)?.game).filter((g): g is string => Boolean(g)))];
  return games.length && maps ? { kind: 'original', games, maps: [...maps] } : undefined;
}

interface SpikeMark {
  source?: string;
  droppedVbs?: string;
}

const markOf = (info: TableInfoFile): SpikeMark | undefined => (info as { UnSpike?: SpikeMark }).UnSpike;
const relative = (tablesDir: string, file: string) => path.relative(tablesDir, file).split(path.sep).join('/').toLowerCase();

/** La copie préparée d'une originale, si elle est dans la roue. */
export function spikeCopyOf(table: TableEntry, tables: readonly TableEntry[], tablesDir: string): TableEntry | undefined {
  const source = relative(tablesDir, table.file);
  return tables.find((x) => markOf(x.info)?.source === source);
}

/** Les médias de l'originale, renommés au nom de la copie quand ils portent le sien. */
export async function copyMedia(original: TableEntry, copyFolder: string, copyFile: string): Promise<void> {
  const from = tableMediaDir(original);
  if (!fs.existsSync(from)) return;
  const renames: [string, string][] = [
    [path.parse(original.file).name, path.parse(copyFile).name],
    [path.basename(original.folder), path.basename(copyFolder)],
  ];
  // « (Type) nom.ext » et ses pages « (Type) nom 2.ext » (pageOf, comme resolveMedia les cherche) : au nom de la
  // copie, sinon la page 2 d'un fronton ou d'un chargement resterait au nom de l'originale, que la copie ne cherche pas.
  const renamed = (name: string) => {
    const m = /^(\([^()]+\)\s*)(.*?)(\.[^.]+)$/.exec(name);
    if (!m) return name;
    const stem = m[2]!;
    for (const [old, next] of renames) if (pageOf(stem, old) !== undefined) return `${m[1]}${next}${stem.slice(old.length)}${m[3]}`;
    return name;
  };
  const walk = async (dir: string, to: string): Promise<void> => {
    await fs.promises.mkdir(to, { recursive: true });
    for (const entry of await fs.promises.readdir(dir, { withFileTypes: true })) {
      const source = path.join(dir, entry.name);
      if (entry.isDirectory()) await walk(source, path.join(to, entry.name));
      else await fs.promises.copyFile(source, path.join(to, renamed(entry.name)));
    }
  };
  await walk(from, path.join(copyFolder, 'medias'));
}

/** La fiche de la copie dans la roue : un nom distinct, rien qui la fasse passer pour l'originale (ni VPSId, ni source). */
export function writeCopyInfo(original: TableEntry, copyFolder: string, mark: SpikeMark): void {
  const info = readInfo(original.infoFile).Info ?? {};
  const kept = {
    Title: `${original.title} (SPIKE 2)`,
    ...(original.manufacturer ? { Manufacturer: original.manufacturer } : {}),
    ...(original.year ? { Year: original.year } : {}),
    ...(info.Authors ? { Authors: info.Authors } : {}),
    ...(info.IPDBId ? { IPDBId: info.IPDBId } : {}),
  };
  writeFileAtomic(path.join(copyFolder, `${path.basename(copyFolder)}.info`), `${JSON.stringify({ Info: kept, UnSpike: mark }, null, 2)}\n`);
}

type Engine = { state: 'pret'; dll: string; origin: 'installe' | 'repris'; version: string; screen?: boolean } | { state: 'accord'; dll: string } | { state: 'absent' };

interface Job {
  step: 'moteur' | 'carte' | 'copie' | 'machine' | 'retrait';
  abort: AbortController;
  text: string;
}

export interface SpikeScreens {
  /** « Jouer avec UnSpike (SPIKE 2) », pour la fiche d'une originale gérée ; `back` y revient. */
  open(table: TableEntry, target: SpikeTarget, back: () => void): void;
  /** La page d'UnSpike (Menu système > Ma borne > Émulateurs > UnSpike) ; `back` y ramène. */
  openEmulator(back: () => void): void;
  /** Ce que dit la ligne « UnSpike » de la liste des émulateurs : l'état de l'installation. */
  emulatorDetail(): string;
  /**
   * Une mise à jour d'UnSpike utile existe (pastille de la roue dentée au bouton) : voir unspike-update.ts. Ne lit
   * jamais le disque ni le registre : la dernière réponse gardée (faux avant la première), le calcul se fait ensuite,
   * en arrière-plan.
   */
  updateBadge(): boolean;
  /** Recalcule la pastille maintenant (sans bloquer la boucle plus d'un instant à la fois) ; essais et fin d'installation. */
  refreshBadge(): Promise<boolean>;
  dispose(): void;
}

export function createSpikeScreens(host: SpikeScreensHost): SpikeScreens {
  const { services } = host;
  const cards = services.cards ?? { searchCard, storedCard, storeCard };
  const log = (line: string) => host.log?.(line);
  const emulators = () => emulatorsFolder(host.root(), host.dataDir);
  let job: Job | undefined;
  /** Le dernier message du parcours affiché (fait, échec, annulation). */
  let notice: { text: string; tone: Tone } | undefined;
  /** Ce que la recherche de la carte a trouvé, relu à l'ouverture et à chaque arrivée. */
  let search: CardSearch = {};
  let watch: { stop(): void } | undefined;
  let drawn = 0;
  /** Le parcours ouvert : la mise en route de la machine ne tourne que tant qu'il est à l'écran. */
  let journey: (() => Built) | undefined;

  const stopWatch = () => {
    watch?.stop();
    watch = undefined;
  };

  function engine(): Engine {
    const registered = services.registry.registered();
    const state = loadSpikeState(host.dataDir);
    if (state && registered && path.resolve(state.dll).toLowerCase() === path.resolve(registered).toLowerCase() && spikeComplete(state.dll)) {
      return { state: 'pret', dll: state.dll, origin: state.origin, version: state.version, ...(state.screen ? { screen: true } : {}) };
    }
    const found = existingSpike(emulators(), services.registry);
    return found ? { state: 'accord', dll: found } : { state: 'absent' };
  }

  /** UnSpike du joueur repris sans que la place de sa fenêtre ait été acceptée : elle se propose à part. */
  const screenPending = (current: Engine) => current.state === 'pret' && current.origin === 'repris' && !current.screen;
  const screenAction = (): Action => ({
    label: t('Placer la fenêtre du jeu Stern'),
    detail: t('Sur l’écran du DMD, par un fichier dans ton dossier UnSpike'),
    icon: 'check',
    key: 'spike:screen',
    run: () => {
      const state = loadSpikeState(host.dataDir);
      if (state) saveSpikeState(host.dataDir, { ...state, screen: true });
      host.library.changed();
    },
  });

  const percent = (received: number, total: number) => (total > 0 ? Math.min(100, Math.floor((received / total) * 100)) : 0);

  function progress(text: string, force = false): void {
    if (!job) return;
    job.text = text;
    if (!force && Date.now() - drawn < PROGRESS_EVERY_MS) return;
    drawn = Date.now();
    host.library.changed();
  }

  /** Un travail long à la fois ; sa fin redessine l'écran affiché, avec son résultat ou son échec. */
  function run(step: Job['step'], text: string, work: (signal: AbortSignal) => Promise<string | void>): void {
    if (job) return;
    const current: Job = { step, abort: new AbortController(), text };
    job = current;
    notice = undefined;
    host.library.changed();
    void work(current.abort.signal)
      .then((done) => (done ? (notice = { text: done, tone: 'ok' }) : undefined))
      .catch((error: unknown) => {
        const cancelled = current.abort.signal.aborted;
        log(`UnSpike : ${step} arrêté (${error instanceof SpikeError ? error.reason : 'imprévu'}) : ${(error as Error).message}`); // i18n-ignore : journal
        notice = cancelled ? { text: step === 'moteur' ? t('Annulé. Ce qui est déjà reçu est gardé pour reprendre.') : t('Annulé. Rien n’a été changé.'), tone: 'info' } : { text: (error as Error).message, tone: 'error' };
      })
      .finally(() => {
        job = undefined;
        badge = badge && { ...badge, at: 0 };
        void refreshBadge();
        host.library.changed();
      });
  }

  const cancel = () => job?.abort.abort();

  /**
   * Fin d'installation : la machine Stern de la table mise en route ici, où le joueur attend déjà, plutôt
   * qu'au début de sa première partie (30 à 50 s) ; jamais sur la roue. Annulée, coupée ou manquée : la
   * première partie la fait, derrière l'écran de chargement. Rend la phrase à ajouter au message de fin.
   */
  async function machine(file: string | undefined, signal: AbortSignal): Promise<string | undefined> {
    if (!file || !host.prepareMachine || signal.aborted) return undefined;
    const later = t('La machine Stern sera mise en route au début de ta première partie, derrière l’écran de chargement.');
    // Le joueur a quitté le parcours (la roue, une partie) : rien ne tourne derrière lui.
    const left = () => journey !== undefined && !host.library.showing(journey);
    if (left()) return later;
    let tick: ReturnType<typeof setInterval> | undefined;
    const stop = new AbortController();
    const abort = () => stop.abort();
    signal.addEventListener('abort', abort, { once: true });
    const say = (began: number) => progress(t('Mise en route de la machine Stern (langue, Free Play, volume) : {seconds} s. Environ une minute, une fois pour toutes.', { seconds: Math.round((Date.now() - began) / 1000) }), true);
    try {
      const outcome = await host.prepareMachine(file, {
        signal: stop.signal,
        starting: () => {
          const began = Date.now();
          if (job) job.step = 'machine';
          say(began);
          tick = setInterval(() => (left() ? stop.abort() : say(began)), 1000);
        },
      });
      if (outcome === 'faite') return t('La machine Stern est prête : ta première partie démarre sans sa mise en route.');
      if (outcome === 'rien') return undefined;
      return later;
    } catch (error) {
      log(`UnSpike : machine non préparée à l'installation (${(error as Error).message}).`); // i18n-ignore : journal
      return later;
    } finally {
      if (tick) clearInterval(tick);
      signal.removeEventListener('abort', abort);
    }
  }

  const joined = (...texts: (string | undefined)[]) => texts.filter(Boolean).join(' ');

  // ---------- Les travaux ----------

  function install(): void {
    run('moteur', t('Téléchargement d’UnSpike…'), async (signal) => {
      const state = await installSpike(emulators(), host.dataDir, {
        registry: services.registry,
        signal,
        ...(services.fetch ? { fetch: services.fetch } : {}),
        ...(services.source ? { source: services.source } : {}),
        ...(services.free ? { free: services.free } : {}),
        onProgress: (step, received, total) => progress(step === 'installation' ? t('Installation d’UnSpike…') : t('Téléchargement d’UnSpike : {percent} %', { percent: percent(received, total) })),
      });
      return state.origin === 'repris' ? t('Ton UnSpike est repris : Cyber Pinball ne le déplace pas.') : t('UnSpike est installé, version {version}.', { version: state.version });
    });
  }

  /** `prepared` : la table déjà prête à jouer (copie faite, ou copie réparée), dont la machine est mise en route ensuite. */
  function store(dll: string, prepared: string | undefined): void {
    const found = search.found;
    if (!found) return;
    const total = cardBytes(found.card);
    run('carte', t('Contrôle de la carte…'), async (signal) => {
      await cards.storeCard(found, path.dirname(dll), {
        signal,
        ...(services.free ? { free: services.free } : {}),
        onBytes: (bytes) => progress(t('Contrôle et rangement de la carte : {percent} % de {size}', { percent: percent(bytes, total), size: formatSize(total) })),
      });
      stopWatch();
      return joined(t('La carte est contrôlée et rangée. Ton fichier reste dans Téléchargements : tu peux le garder ou le supprimer.'), await machine(prepared, signal));
    });
  }

  /** Une table installée avant que la machine se prépare à l'installation : sa mise en route, à la demande. */
  function startMachine(file: string): void {
    run('machine', t('Mise en route de la machine Stern…'), async (signal) => (await machine(file, signal)) ?? t('La machine Stern était déjà prête.'));
  }

  function prepare(table: TableEntry, target: SpikeTarget, game: string): void {
    run('copie', t('Préparation de la copie…'), async (signal) => {
      const tool = services.tool ?? toolFiles(host.appDir);
      if (!tool) throw new SpikeError(t('L’outil de préparation manque dans Cyber Pinball. Réinstalle la dernière version.'), 'outil');
      const place = spikeCopyPlace(table.file, host.tablesDir());
      let copy: string;
      let droppedVbs: string | undefined;
      // Une préparation interrompue après le dernier renommage : le dossier est là, il ne manque que sa fiche.
      const left = fs.existsSync(place.target) ? fs.readdirSync(place.target).find((f) => /\.vpx$/i.test(f)) : undefined;
      if (left && fs.existsSync(path.join(place.target, 'UnSpike.vbs'))) copy = path.join(place.target, left);
      else {
        const done = await prepareSpikeTable({
          table: table.file,
          tablesDir: host.tablesDir(),
          maps: target.maps,
          game,
          tool,
          signal,
          ...(services.run ? { run: services.run } : {}),
          ...(services.free ? { free: services.free } : {}),
        });
        copy = done.copy;
        droppedVbs = done.droppedVbs;
      }
      const folder = path.dirname(copy);
      progress(t('Copie des médias…'), true);
      try {
        await copyMedia(table, folder, copy);
      } catch (error) {
        log(`UnSpike : médias non recopiés (${(error as Error).message})`); // i18n-ignore : journal
      }
      writeCopyInfo(table, folder, { source: relative(host.tablesDir(), table.file), ...(droppedVbs ? { droppedVbs } : {}) });
      host.library.reloadTables(copy);
      return joined(t('La copie est dans la roue. Ta table d’origine n’a pas changé.'), await machine(copy, signal));
    });
  }

  function restoreVbs(table: TableEntry): void {
    const tool = services.tool ?? toolFiles(host.appDir);
    if (!tool) notice = { text: t('L’outil de préparation manque dans Cyber Pinball. Réinstalle la dernière version.'), tone: 'error' };
    else {
      try {
        fs.copyFileSync(tool.vbs, path.join(table.folder, 'UnSpike.vbs'));
        notice = { text: t('UnSpike.vbs est remis à côté de la table.'), tone: 'ok' };
      } catch (error) {
        notice = { text: (error as Error).message, tone: 'error' };
      }
    }
    host.library.changed();
  }

  // ---------- La carte ----------

  /** Les cartes que connaît l'UnSpike installé (son roms.ini) ; celles de la version prévue tant qu'il n'est pas là. */
  function known(current = engine()): { cards: readonly SpikeCard[]; installed: boolean } {
    return current.state === 'pret' ? spikeCatalogue(path.dirname(current.dll)) : { cards: PINNED_CARDS, installed: false };
  }

  /** Pour dire à l'écran quelle carte prendre : celles de l'UnSpike installé, puis celles de la version prévue qu'il n'a pas. */
  function shown(current = engine()): readonly SpikeCard[] {
    const have = known(current).cards;
    return [...have, ...PINNED_CARDS.filter((c) => !have.some((h) => h.id === c.id))];
  }

  /** UnSpike posé par Cyber Pinball et plus ancien que la version prévue : il se met à jour d'un geste. */
  const updatable = (current: Engine) => current.state === 'pret' && current.origin === 'installe' && compareEngineVersions(current.version || '0', UNSPIKE_SOURCE.version) < 0;

  function updateHow(current: Engine, newer: NonNullable<CardSearch['newer']>): SpikeUpdate {
    if (current.state === 'pret' && current.origin === 'repris') return 'player';
    return updatable(current) && PINNED_CARDS.some((c) => c.game === newer.game && c.version === newer.version) ? 'cyberpinball' : 'none';
  }

  let loggedNewer = '';

  /**
   * La réponse de la pastille, gardée : la roue dentée la demande à chaque dessin, et la calculer lit le registre, des dossiers
   * et le sommaire de zips (671 ms mesurés au démarrage de la borne, le 21/12/2026). Ce qui est demandé ici est donc la
   * dernière réponse, jamais un calcul ; si elle est vieille, un calcul part en arrière-plan, après le dessin en cours.
   */
  let badge: { at: number; on: boolean } | undefined;
  let computing: Promise<boolean> | undefined;
  let timer: NodeJS.Timeout | undefined;

  /** Le calcul : cède la boucle entre chaque dossier et chaque zip lu (unspike-update.ts), jamais plus d'un à la fois. */
  function refreshBadge(): Promise<boolean> {
    computing ??= (async () => {
      let on = false;
      try {
        const current = engine();
        const dirs = current.state === 'pret' ? [host.downloadsDir(), path.join(path.dirname(current.dll), 'roms')] : [];
        on = await updateBadgeAsync({
          installed: current.state === 'pret' ? { origin: current.origin, version: current.version } : undefined,
          source: UNSPIKE_SOURCE.version,
          cardWaiting: async () => current.state === 'pret' && (await cardWaitingForUpdateAsync(dirs, known(current).cards, PINNED_CARDS)) !== undefined,
        });
      } catch (error) {
        log(`UnSpike : pastille de mise à jour non calculée (${(error as Error).message}).`); // i18n-ignore : journal
      }
      const changed = badge?.on !== on;
      badge = { at: Date.now(), on };
      if (changed) host.library.changed();
      return on;
    })().finally(() => {
      computing = undefined;
    });
    return computing;
  }

  /**
   * Le détail du bouton « Mettre à jour UnSpike » : pastille allumée, il dit pourquoi et que les cartes restent (texte de la
   * branche des cartes, 21/12/2026) ; sinon, la version proposée et sa source.
   */
  function updateButtonDetail(): string {
    if (badgeOn()) {
      return isPrerelease(UNSPIKE_SOURCE.version)
        ? t('Une carte SD plus récente attend dans Téléchargements : la version {version} la lit. Tes cartes, records et réglages restent.', { version: UNSPIKE_SOURCE.version })
        : t('La version {version} remplace la tienne. Tes cartes, records et réglages restent.', { version: UNSPIKE_SOURCE.version });
    }
    return t('Version {version}, depuis {host}', { version: UNSPIKE_SOURCE.version, host: new URL(UNSPIKE_SOURCE.url).hostname });
  }

  function badgeOn(): boolean {
    const every = host.badgeEveryMs ?? 30_000;
    if (!computing && !timer && (!badge || Date.now() - badge.at >= every)) {
      timer = setTimeout(() => {
        timer = undefined;
        void refreshBadge();
      }, host.badgeDelayMs ?? 2_000);
      timer.unref?.();
    }
    return badge?.on ?? false;
  }

  function look(target: SpikeTarget): void {
    const current = engine();
    const dirs = [host.downloadsDir(), ...(current.state === 'pret' ? [path.join(path.dirname(current.dll), 'roms')] : [])];
    const { cards: catalogue, installed } = known(current);
    search = current.state === 'pret' && cards.storedCard(path.dirname(current.dll), target.games, catalogue) ? {} : cards.searchCard(dirs, target.games, undefined, catalogue);
    if (search.newer) {
      const line = newerCardLine(search.newer, catalogue, installed);
      if (line !== loggedNewer) log(line);
      loggedNewer = line;
    }
  }

  const newerNotice = (current = engine()): string | undefined => (search.newer && !search.found ? newerCardText(search.newer, updateHow(current, search.newer)) : undefined);

  /** Recherche demandée (bouton, fichier reçu de la page) : la réponse se voit toujours, trouvée ou non. */
  function lookAndSay(target: SpikeTarget): void {
    look(target);
    const newerText = newerNotice();
    notice = search.found
      ? { text: t('Carte trouvée : {file}.', { file: path.basename(search.found.file) }), tone: 'ok' }
      : newerText
        ? { text: newerText, tone: 'warning' }
        : search.other
        ? { text: wrongCardText(search.other, target.games), tone: 'warning' }
        : { text: t('Aucune carte de ce jeu dans Téléchargements.'), tone: 'info' };
    host.library.changed();
  }

  function watchCard(target: SpikeTarget): void {
    if (watch) return;
    watch = watchDownloads({
      dir: host.downloadsDir(),
      arrived: () => {
        look(target);
        host.library.changed();
      },
    });
  }

  function openStern(target: SpikeTarget): void {
    // Les noms des liens de la page, jamais celui du fichier, qu'elle ne montre pas (JAWS Pro pris pour JAWS LE, 14/12/2026).
    const links = sternLinks(target.games, shown());
    const avoid = wrongEditions(target.games, shown());
    host.openPage({
      url: STERN_CARDS_PAGE,
      game: t('Carte SD Stern'),
      expected: links,
      host: 'sternpinball.com',
      status: [
        t('Accepte le contrat de Stern, puis télécharge {links}. Il arrive dans Téléchargements.', { links }),
        ...(avoid ? [t('Pas {avoid} : cette table ne tourne pas avec.', { avoid })] : []),
        t('Fermer (Échap) revient au parcours.'),
      ].join(' '),
      info: true,
      claim: {
        dir: host.downloadsDir(),
        title: t('Carte SD Stern'),
        received: t('Fichier reçu. Fermer (Échap) pour revenir au parcours, qui le contrôle.'),
        done: () => lookAndSay(target),
      },
    });
  }

  // ---------- Le parcours ----------

  function journeyBuild(file: string, target: SpikeTarget, back: () => void): () => Built {
    return function build(): Built {
      const table = host.tables().find((x) => x.file === file);
      const exit = () => {
        stopWatch();
        back();
      };
      const leaveAction: Action = { label: t('Retour à la fiche'), icon: 'back', key: 'back', run: exit };
      if (!table) return { heading: t('Table introuvable'), sections: [], actions: [leaveAction], back: exit };

      const current = engine();
      const ready = current.state === 'pret';
      const card = ready ? cards.storedCard(path.dirname(current.dll), target.games, known(current).cards) : undefined;
      const original = target.kind === 'original';
      const copy = original ? spikeCopyOf(table, host.tables(), host.tablesDir()) : undefined;
      const vbsMissing = !original && !fs.existsSync(path.join(table.folder, 'UnSpike.vbs'));
      const prepared = original ? Boolean(copy) : !vbsMissing;
      /** La table qui se joue (la copie, ou la table elle-même) : sa machine Stern se met en route à l'installation. */
      const playable = original ? copy?.file : vbsMissing ? undefined : table.file;
      const done = [ready, Boolean(card), prepared];
      const step = done.indexOf(false);
      const at = step < 0 ? 3 : step;
      const actions: Action[] = [];
      const first: (number | undefined)[] = [undefined, undefined, undefined, undefined];
      const act = (i: number, action: Action) => {
        first[i] ??= actions.length;
        actions.push(action);
      };
      const cardNames = sternLinks(target.games, shown(current));
      const size = formatSize(cardBytes(cardsFor(target.games, shown(current))[0]!));

      if (job) act(at, { label: t('Annuler'), detail: job.text, icon: 'close', key: 'spike:cancel', run: cancel });
      else if (at === 0) {
        if (current.state === 'accord') {
          act(0, { label: t('Utiliser mon UnSpike'), detail: t('La carte et la place de sa fenêtre iront dans son dossier'), tone: 'ok', icon: 'check', key: 'spike:adopt', run: install });
        } else {
          act(0, { label: t('Installer UnSpike'), detail: t('{size}, depuis {host}', { size: formatSize(UNSPIKE_SOURCE.size), host: new URL(UNSPIKE_SOURCE.url).hostname }), tone: 'ok', icon: 'download', key: 'spike:install', run: install });
        }
      } else if (at === 1 && ready) {
        watchCard(target);
        if (search.found) {
          const found = search.found;
          act(1, { label: t('Contrôler et ranger la carte'), detail: t('{file}, {size} à écrire', { file: path.basename(found.file), size: formatSize(cardBytes(found.card)) }), tone: 'ok', icon: 'check', key: 'spike:store', run: () => store(current.dll, playable) });
        }
        if (search.newer && !search.found && updatable(current)) act(1, { label: t('Mettre à jour UnSpike'), detail: updateButtonDetail(), tone: 'ok', icon: 'download', key: 'spike:update', ...(badgeOn() ? { attention: true } : {}), run: install });
        act(1, { label: t('Ouvrir la page de Stern'), detail: t('Tu acceptes le contrat et tu télécharges la carte'), ...(search.found || search.newer ? {} : { tone: 'ok' as const }), icon: 'link', key: 'spike:stern', opens: false as const /* ouvre la page de Stern dans le navigateur intégré : pas un écran du menu */, run: () => openStern(target) });
        act(1, { label: t('Chercher à nouveau'), detail: t('Dans Téléchargements'), icon: 'refresh', key: 'spike:look', run: () => lookAndSay(target) });
      } else if (at === 2) {
        if (original) act(2, { label: t('Préparer la copie de ta table'), detail: t('Une seconde entrée dans la roue ; ta table ne change pas'), tone: 'ok', icon: 'plus', key: 'spike:prepare', run: () => prepare(table, target, card!.game) });
        else act(2, { label: t('Remettre UnSpike.vbs'), detail: t('À côté de la table'), tone: 'ok', icon: 'plus', key: 'spike:vbs', run: () => restoreVbs(table) });
      } else if (copy) {
        act(3, { label: t('Ouvrir la fiche de la copie'), detail: copy.title, tone: 'ok', icon: 'play', key: 'spike:copy', opens: false as const /* fiche de la copie de la table (donnée) */, run: () => (stopWatch(), host.library.openSheet(copy)) });
      }
      if (!job && at === 3 && playable && host.machinePending?.(playable)) {
        act(3, { label: t('Mettre en route la machine Stern'), detail: t('Environ une minute ici, plutôt qu’au début de ta première partie'), icon: 'check', key: 'spike:machine', run: () => startMachine(playable) });
      }
      if (!job && at === 3 && screenPending(current)) act(3, screenAction());
      actions.push(leaveAction);

      const words = (i: number): Pick<JourneyStepView, 'state' | 'word' | 'sign' | 'tone'> => {
        if (done[i]) return { state: 'done', word: t('Réglé'), sign: '✓', tone: 'ok' };
        if (i === at && job) return { state: 'waiting', word: t('En cours'), sign: '…', tone: 'warning' };
        if (i === 3 && i === at) return { state: 'todo', word: t('Prête'), sign: '▶', tone: 'ok' };
        if (i === at) return { state: 'todo', word: t('À faire'), sign: '!', tone: 'warning' };
        return { state: 'pending', word: t('En attente'), sign: '·', tone: 'quiet' };
      };
      const copyMark = copy ? markOf(copy.info) : markOf(table.info);
      // Déjà dite par l'avis (bouton, fichier reçu) : pas une seconde fois dans la note de l'étape.
      const otherCard = !search.found ? newerNotice(current) ?? (search.other ? wrongCardText(search.other, target.games) : undefined) : undefined;
      const otherNote = otherCard && notice?.text !== otherCard ? otherCard : undefined;
      const titles = [t('UnSpike, qui fait tourner le programme Stern'), t('La carte SD de la machine'), original ? t('Une copie de ta table') : t('Son script UnSpike.vbs'), t('Jouer (essai)')];
      const details = [
        current.state === 'pret'
          ? current.origin === 'repris'
            ? t('Ton installation : {folder}', { folder: path.dirname(current.dll) })
            : t('Installé par Cyber Pinball, version {version}', { version: current.version })
          : current.state === 'accord'
            ? t('UnSpike est déjà sur ce PC : {folder}', { folder: path.dirname(current.dll) })
            : t('Logiciel libre de mGGk, installé dans le dossier de Cyber Pinball'),
        card ? card.file : t('{file}, carte de {size}', { file: cardNames, size }),
        !original ? t('UnSpike.vbs à côté de la table') : copy ? copy.title : t('Préparée à côté de la tienne, avec son PuP-Pack et ses médias'),
        t('Première version : rien ne garantit encore que tout marche en partie'),
      ];
      const stepNotes = [
        services.noVideo?.() ? t('Ton Windows est une édition « N » : sans le Media Feature Pack de Microsoft, le jeu Stern n’aura pas de vidéo.') : t('Un autre UnSpike incomplet ou inscrit ailleurs n’est jamais remplacé sans que tu le saches.'),
        otherNote ?? t('Cyber Pinball ne la télécharge pas à ta place : Stern demande d’accepter son contrat. Elle peut aussi être déjà là, zippée ou non.'),
        t('Ta table d’origine reste telle quelle, à côté.'),
        [
          screenPending(current)
            ? t('La fenêtre du jeu Stern s’ouvre là où ton UnSpike la laisse, tant que tu ne demandes pas à la placer.')
            : t('Le jeu Stern s’ouvre dans sa propre fenêtre, sur l’écran du DMD (à défaut, le fronton). Si tu la déplaces, à la souris ou en partie avec « Position du DMD » (les deux MagnaSave), elle reste où tu l’as mise.'),
          copyMark?.droppedVbs ? t('Les corrections de {file}, à côté de ta table, ne sont pas dans la copie.', { file: copyMark.droppedVbs }) : t('Les records et le DOF de la copie ne sont pas encore ceux de ta table.'),
        ].join(' '),
      ];
      const steps: JourneyStepView[] = titles.map((title, i) => ({
        n: i + 1,
        title,
        detail: details[i]!,
        ...(i === at ? { note: job ? job.text : stepNotes[i] } : {}),
        ...words(i),
        current: i === at,
        ...(first[i] !== undefined ? { action: first[i] } : {}),
      }));
      return {
        heading: t('Jouer avec UnSpike (SPIKE 2)'),
        subheading: [table.title, t('essai')].join(' · '),
        sections: [],
        journey: {
          position: t('Étape {n} sur {total}', { n: at + 1, total: 4 }),
          summary: t('Tu peux quitter : le parcours reprendra là où il en est.'),
          ...(notice ? { notice } : {}),
          steps,
          extrasTitle: '',
          extras: [],
        },
        actions,
        back: exit,
      };
    };
  }

  function open(table: TableEntry, target: SpikeTarget, back: () => void): void {
    stopWatch();
    notice = undefined;
    look(target);
    journey = journeyBuild(table.file, target, back);
    host.library.openCustom(journey);
  }

  // ---------- Dans les émulateurs ----------

  function engineLine(current = engine()): string {
    if (job?.step === 'moteur') return job.text;
    if (current.state === 'accord') return t('Déjà sur ce PC · à reprendre');
    if (current.state === 'absent') return t('Pas installé');
    return current.origin === 'repris' ? t('Repris') : t('Installé · version {version}', { version: current.version });
  }

  function openEmulator(back: () => void): void {
    notice = undefined;
    const build = (): Built => {
      const current = engine();
      const show = () => host.library.openCustom(build);
      const where = current.state === 'absent' ? undefined : path.dirname(current.dll);
      return {
        heading: 'UnSpike', // i18n-ignore : nom du logiciel
        subheading: t('Émulateur · essai'),
        icon: 'chip',
        lead: notice?.text ?? t('Fait tourner le programme d’une carte SD Stern SPIKE 2 à côté de Visual Pinball. Une table UnSpike se lance depuis sa fiche, comme les autres.'),
        sections: [
          {
            kind: 'spec',
            rows: [
              { label: t('Auteur'), text: t('mGGk (licence MIT)') },
              { label: t('Version'), text: current.state === 'pret' && current.version ? current.version : UNSPIKE_SOURCE.version },
              { label: t('Source'), text: new URL(UNSPIKE_SOURCE.page).hostname + new URL(UNSPIKE_SOURCE.page).pathname },
              { label: t('Sur la borne'), text: where ? `${engineLine(current)} · ${where}` : engineLine(current) },
            ],
          },
        ],
        variant: 'facts',
        actions: [
          ...(job?.step === 'moteur' ? [{ label: t('Annuler'), detail: job.text, icon: 'close' as const, key: 'spike:cancel', run: cancel }] : []),
          ...(!job && current.state === 'absent' ? [{ label: t('Installer UnSpike'), detail: t('{size}, depuis {host}', { size: formatSize(UNSPIKE_SOURCE.size), host: new URL(UNSPIKE_SOURCE.url).hostname }), icon: 'download' as const, key: 'spike:install', run: install }] : []),
          ...(!job && current.state === 'accord' ? [{ label: t('Utiliser mon UnSpike'), detail: t('La carte et la place de sa fenêtre iront dans son dossier'), icon: 'check' as const, key: 'spike:adopt', run: install }] : []),
          ...(!job && updatable(current) ? [{ label: t('Mettre à jour UnSpike'), detail: updateButtonDetail(), icon: 'download' as const, key: 'spike:update', ...(badgeOn() ? { attention: true } : {}), run: install }] : []),
          ...(!job && current.state === 'pret' ? [{ label: current.origin === 'repris' ? t('Ne plus utiliser') : t('Retirer'), detail: t('Cartes, records et réglages restent'), icon: 'trash' as const, key: 'spike:remove', run: () => confirmRemove(current.origin, show) }] : []),
          ...(!job && screenPending(current) ? [screenAction()] : []),
          { label: t('Retour'), icon: 'back' as const, key: 'back', run: back },
        ],
        back,
      };
    };
    host.library.openCustom(build);
  }

  function confirmRemove(origin: 'installe' | 'repris', show: () => void): void {
    const build = (): Built => ({
      heading: origin === 'repris' ? t('Ne plus utiliser UnSpike ?') : t('Retirer UnSpike ?'),
      icon: 'trash',
      lead: origin === 'repris' ? t('Cyber Pinball oublie ton installation sans rien y toucher.') : t('Le programme et son inscription dans Windows sont retirés. Les cartes, les records, les réglages et les copies de tables restent.'),
      sections: [],
      actions: [
        { label: t('Retour'), icon: 'back', key: 'back', run: show },
        {
          label: origin === 'repris' ? t('Ne plus utiliser') : t('Retirer'),
          icon: 'trash',
          key: 'spike:confirm',
          run: () => {
            run('retrait', t('Retrait…'), async () => {
              await removeSpike(emulators(), host.dataDir, services.registry);
              return t('UnSpike est retiré.');
            });
            show();
          },
        },
      ],
      back: show,
    });
    host.library.openCustom(build);
  }

  return {
    open,
    openEmulator,
    emulatorDetail: () => `${t('Essai')} · ${engineLine()} · ${t('programme des machines Stern SPIKE 2')}`,
    updateBadge: badgeOn,
    refreshBadge,
    dispose() {
      if (timer) clearTimeout(timer);
      timer = undefined;
      stopWatch();
      cancel();
    },
  };
}
