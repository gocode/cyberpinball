// Les écrans des émulateurs (10/12/2026), ouverts depuis la grille de Jeux :
// - « Ajouter un émulateur » : le catalogue des émulateurs, la fiche de chacun (source officielle, taille),
//   son installation dans le dossier des données (suivie dans le gestionnaire de téléchargements) ou la
//   reprise de celui que le poste a déjà (Popper, LaunchBox…) ;
// - « Ajouter des jeux » : un dossier de ROM à soi, que l'émulateur lit pour reconnaître les jeux, ou le
//   navigateur intégré, qui range ce qu'il reçoit dans le dossier de ROM de l'émulateur. Les sites proposés
//   d'office ne donnent que des jeux libres ; le joueur ouvre l'adresse qu'il veut, sans question sur
//   l'origine d'un fichier.
//
// Cyber Pinball ne fournit, n'héberge ni ne télécharge de lui-même aucun jeu sous licence d'un tiers.
// Ce module ne dessine rien : il bâtit des écrans ordinaires du front-end (Action, Built) pour jeux-menu.ts.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { formatSize, gamesImageDir, GameInstallError, needsAdmin, t, tLater, updateGameEntry, type DownloadManager, type GameEntry, type GameInstallFailure, type GameInstallProgress, type GamesStore, type DownloadReason } from '@cyberpinball/core';
import {
  addRecognized,
  defaultRomDir,
  dropEmulatorDownload,
  EMULATORS,
  emulatedLaunch,
  type EmulatedLaunch,
  type EmulatedPlay,
  emulatorDef,
  emulatorsFolder,
  findExistingEmulator,
  installEmulator,
  loadEmulators,
  mameVersionOf,
  recognizeRoms,
  runEmulator,
  saveEmulators,
  snapshotGame,
  usableEmulator,
  withRomDir,
  type EmulatorDef,
  type EmulatorInstallOptions,
  type EmulatorRun,
  type EmulatorSite,
  type EmulatorState,
  type EmulatorsStore,
  type SnapshotOptions,
} from './emulateurs';
import type { PickRequest } from './file-picker';
import type { Action, Built } from './library-types';

const PROGRESS_EVERY_MS = 250;
/** Ce que le gestionnaire de téléchargements dit d'un échec. */
const DOWNLOAD_REASON: Readonly<Record<Exclude<GameInstallFailure, 'annule'>, DownloadReason>> = { reseau: 'network', empreinte: 'sha', archive: 'check', admin: 'refused' };

/** Ce que le navigateur intégré reçoit pour ouvrir une page d'où le joueur télécharge ses jeux. */
export interface EmulatorBrowse {
  url: string;
  /** Pour quoi la page est ouverte (« Jeux MAME »). */
  game: string;
  expected: string;
  host: string;
  status: string;
  title: string;
  /** Où ranger ce que la page donne : le dossier de jeux de l'émulateur. */
  dir: string;
  /** Un fichier est arrivé (nom reçu) : les jeux du dossier sont relus. */
  received(file: string, filename: string): void;
}

/** Ce que le front-end met à la disposition de ces écrans, et que les essais remplacent. */
export interface EmulatorServices {
  browse?(request: EmulatorBrowse): void;
  run?: EmulatorRun;
  install?: typeof installEmulator;
  snapshot?: (entry: GameEntry, store: EmulatorsStore, emulators: string, into: string, opts?: SnapshotOptions) => Promise<string | undefined>;
  fetch?: EmulatorInstallOptions['fetch'];
  extract?: EmulatorInstallOptions['extract'];
}

export interface EmulatorScreensHost {
  dataDir: string;
  root(): string | undefined;
  library: {
    openCustom(build: () => Built, at?: number): void;
    openNotice(heading: string, lines: string[], then?: () => void): void;
    openPrompt(heading: string, label: string, value: string, done: (value: string | undefined) => void, lead?: string): void;
    changed(): void;
    showing(build: () => Built): boolean;
    pick(request: Omit<PickRequest, 'done' | 'cancel'>): Promise<string[] | undefined>;
  };
  shortcuts(): { name: string; exe: string }[];
  downloads?: Pick<DownloadManager, 'track'>;
  /** La liste des jeux telle qu'elle est, et son enregistrement. */
  games(): GamesStore;
  apply(next: GamesStore): void;
  /** Revenir à la grille des jeux, sur `id` quand il y en a un. */
  home(id?: string): void;
  services?: EmulatorServices;
  /** Lignes du catalogue qui ne sont pas des émulateurs de la rubrique (UnSpike). */
  extra?(back: () => void): Action[];
  log?(line: string): void;
  now?(): Date;
}

export interface EmulatorScreens {
  /** « Ajouter un émulateur » ; `from` : l'écran d'où l'on vient. */
  openCatalog(from: () => void): void;
  /** De quoi lancer ce jeu ; undefined : l'émulateur n'est plus là. */
  launch(entry: GameEntry, play: EmulatedPlay): EmulatedLaunch | undefined;
  /** L'émulateur est posé et le fichier du jeu est là. */
  ready(entry: GameEntry): boolean;
  /** Ce qui manque à un jeu, dit au joueur. */
  missing(entry: GameEntry): string;
  /** Les jeux sans image demandent leur photo à l'émulateur, l'un après l'autre. */
  photographAll(): void;
  /** Cyber Pinball se ferme : téléchargements interrompus, photos arrêtées. */
  dispose(): void;
}

interface Install {
  def: EmulatorDef;
  abort: AbortController;
  progress: GameInstallProgress;
  cancelled?: boolean;
}

export function createEmulatorScreens(host: EmulatorScreensHost): EmulatorScreens {
  const services = host.services ?? {};
  const now = () => host.now?.() ?? new Date();
  const log = (line: string) => host.log?.(line);
  const emulators = () => emulatorsFolder(host.root(), host.dataDir);
  const run: EmulatorRun = services.run ?? runEmulator;
  const install = services.install ?? installEmulator;
  const photograph = services.snapshot ?? snapshotGame;
  let state: EmulatorsStore = loadEmulators(host.dataDir);
  const installs = new Map<string, Install>();
  const stopAll = new AbortController();
  let scanning = false;
  let photos: Promise<void> = Promise.resolve();
  /** Les jeux dont la photo a déjà été demandée pendant cette session : un échec ne se redemande pas à chaque ouverture. */
  const tried = new Set<string>();

  const keep = (next: EmulatorsStore) => {
    state = next;
    try {
      saveEmulators(host.dataDir, state);
    } catch (error) {
      log(`Émulateurs : enregistrement impossible (${(error as Error).message})`); // i18n-ignore : journal
    }
  };

  const usable = (def: EmulatorDef) => usableEmulator(state, def.id);
  const percentOf = (p: GameInstallProgress) => (p.step !== 'telechargement' ? 100 : p.total > 0 ? Math.min(100, Math.floor((p.received / p.total) * 100)) : 0);

  function line(def: EmulatorDef): string {
    const installing = installs.get(def.id);
    if (installing) return t('Téléchargement {percent} %', { percent: percentOf(installing.progress) });
    const have = usable(def);
    if (have) return have.origin === 'repris' ? t('Repris · version {version}', { version: have.version || '?' }) : t('Installé · version {version}', { version: have.version });
    return t('{size} à télécharger', { size: formatSize(def.source.size) });
  }

  // ---------- Le catalogue ----------

  function openCatalog(from: () => void): void {
    const build = (): Built => ({
      heading: t('Ajouter un émulateur'),
      icon: 'chip',
      lead: t('Un émulateur fait tourner les jeux d’une autre époque. Il s’installe dans le dossier de Cyber Pinball, depuis sa source officielle, sans droits d’administrateur.'),
      sections: [],
      actions: [
        ...EMULATORS.map((def, i) => ({ label: def.name, detail: `${line(def)} · ${def.what}`, icon: i === 0 ? ('chip' as const) : ('drive' as const), key: `emulateur:${def.id}`, opens: false as const /* une ligne par émulateur (donnée) */, run: () => openSheet(def, () => host.library.openCustom(build)) })),
        ...(host.extra?.(() => host.library.openCustom(build)) ?? []),
        { label: t('Retour'), icon: 'back' as const, key: 'back', run: from },
      ],
      back: from,
    });
    host.library.openCustom(build);
  }

  // ---------- La fiche d'un émulateur ----------

  function openSheet(def: EmulatorDef, from: () => void): void {
    const build = (): Built => {
      const have = usable(def);
      const installing = installs.get(def.id);
      const show = () => host.library.openCustom(build);
      const rows = [
        { label: t('Éditeur'), text: def.maker },
        { label: t('Version'), text: def.source.version },
        { label: t('Taille'), text: formatSize(def.source.size) },
        { label: t('Source'), text: new URL(def.source.page).hostname },
        { label: t('Empreinte'), text: `SHA-256 ${def.source.sha256.slice(0, 16)}…` },
        { label: t('Jeux'), text: def.extensions.map((e) => `.${e}`).join(', ') },
        ...(have ? [{ label: t('Sur la borne'), text: have.origin === 'repris' ? t('Repris : {folder}', { folder: path.dirname(have.exe) }) : t('Installé : {folder}', { folder: path.dirname(have.exe) }) }] : []),
      ];
      return {
        heading: def.name,
        subheading: t('Émulateur'),
        icon: 'chip',
        lead: def.what,
        sections: [{ kind: 'spec', rows }],
        variant: 'facts',
        actions: [
          ...(installing ? [{ label: t('Voir le téléchargement'), icon: 'download' as const, key: 'voir', opens: false as const /* suivi d'un téléchargement en cours (état) */, run: () => host.library.openCustom(() => installBuild(def, from)) }] : []),
          ...(have ? [{ label: t('Ajouter des jeux'), detail: t('Un dossier à toi, ou le navigateur intégré'), icon: 'plus' as const, key: 'jeux', opens: false as const /* écran propre à un émulateur (donnée) */, run: () => openAddGames(def, show) }] : []),
          ...(!have && !installing ? [{ label: t('Installer {name}', { name: def.name }), detail: t('{size}, depuis {host}', { size: formatSize(def.source.size), host: new URL(def.source.url).hostname }), icon: 'download' as const, key: 'installer', run: () => start(def, show) }] : []),
          ...(!installing ? [{ label: have ? t('Utiliser un autre {name}', { name: def.name }) : t('Reprendre un {name} déjà installé', { name: def.name }), detail: t('Celui d’un autre programme du poste : il reste où il est'), icon: 'folder' as const, key: 'reprendre', opens: false as const /* écran propre à un émulateur (donnée) */, run: () => openExisting(def, show) }] : []),
          { label: t('Retour'), icon: 'back' as const, key: 'back', run: from },
        ],
        back: from,
      };
    };
    host.library.openCustom(build);
  }

  // ---------- Reprendre un émulateur déjà là ----------

  function openExisting(def: EmulatorDef, from: () => void): void {
    const found = findExistingEmulator(def, host.shortcuts());
    const build = (): Built => ({
      heading: t('Reprendre un {name}', { name: def.name }),
      icon: 'folder',
      lead: found.length ? t('Cyber Pinball a trouvé {name} sur le poste. Il n’est ni copié ni déplacé : il garde ses dossiers, et Cyber Pinball ses réglages à lui.', { name: def.name }) : t('Aucun {name} trouvé aux endroits habituels. Choisis son programme, {exe}.', { name: def.name, exe: def.exe }),
      sections: [],
      actions: [
        ...found.map((exe, i) => ({ label: path.dirname(exe), icon: i === 0 ? ('folder' as const) : ('drive' as const), key: `trouve:${i}`, run: () => void adopt(def, exe, from) })),
        { label: t('Choisir {exe}…', { exe: def.exe }), icon: 'search' as const, key: 'choisir', run: () => void choose(def, from) },
        { label: t('Retour'), icon: 'back' as const, key: 'back', run: from },
      ],
      back: from,
    });
    host.library.openCustom(build);
  }

  async function choose(def: EmulatorDef, from: () => void): Promise<void> {
    const paths = await host.library.pick({ title: t('Choisir {exe}', { exe: def.exe }), icon: 'folder', purpose: tLater('Reprise d’un émulateur'), mode: 'file', start: 'desktop', filter: { label: t('Programmes'), extensions: ['exe'] } });
    const exe = paths?.[0];
    if (exe) await adopt(def, exe, from);
  }

  async function adopt(def: EmulatorDef, exe: string, from: () => void): Promise<void> {
    if (path.basename(exe).toLowerCase() !== def.exe.toLowerCase()) return host.library.openNotice(def.name, [t('Ce programme n’est pas {exe}.', { exe: def.exe })], from);
    if (needsAdmin(exe)) return host.library.openNotice(def.name, [t('Un programme qui demande les droits d’administrateur ne se lance pas depuis la borne.')], from);
    const version = await mameVersionOf(exe, run);
    if (!version) return host.library.openNotice(def.name, [t('Ce programme n’a pas répondu comme {name} : il n’est pas repris.', { name: def.name })], from);
    // Ses jeux restent où ils sont ; ceux que Cyber Pinball reçoit vont dans son propre dossier de jeux.
    const own = path.join(path.dirname(exe), 'roms');
    let next: EmulatorState = { exe, version, origin: 'repris', romDirs: [defaultRomDir(emulators(), def)] };
    if (fs.existsSync(own)) next = withRomDir(next, own);
    fs.mkdirSync(next.romDirs[0] ?? own, { recursive: true });
    keep({ ...state, emulators: { ...state.emulators, [def.id]: next } });
    log(`Émulateurs : ${def.id} ${version} repris (${exe})`); // i18n-ignore : journal
    openAddGames(def, from);
  }

  // ---------- L'installation ----------

  function installBuild(def: EmulatorDef, from: () => void): Built {
    const installing = installs.get(def.id);
    if (!installing) return { heading: def.name, icon: 'chip', sections: [], actions: [{ label: t('Retour'), icon: 'back', key: 'back', run: from }], back: from };
    const p = installing.progress;
    const step = p.step === 'telechargement' ? t('Téléchargement') : p.step === 'verification' ? t('Vérification de l’empreinte') : t('Installation');
    return {
      heading: t('Installation : {name}', { name: def.name }),
      icon: 'download',
      lead: t('{name} est pris à sa source officielle, vérifié, puis installé dans le dossier de Cyber Pinball.', { name: def.name }),
      sections: [{ kind: 'spec', rows: [{ label: t('Étape'), text: step }, { label: t('Avancement'), text: p.step === 'telechargement' ? `${percentOf(p)} % · ${formatSize(p.received)} / ${formatSize(p.total)}` : '100 %' }] }],
      variant: 'facts',
      actions: [
        { label: t('Continuer en fond'), icon: 'back', key: 'back', run: from },
        { label: t('Annuler le téléchargement'), icon: 'close', key: 'cancel', run: () => cancel(def, from) },
      ],
      back: from,
    };
  }

  function cancel(def: EmulatorDef, from: () => void): void {
    const installing = installs.get(def.id);
    if (installing) {
      installing.cancelled = true;
      installing.abort.abort();
    }
    from();
  }

  function start(def: EmulatorDef, from: () => void): void {
    if (installs.has(def.id)) return host.library.openCustom(() => installBuild(def, from));
    const installing: Install = { def, abort: new AbortController(), progress: { step: 'telechargement', received: 0, total: def.source.size } };
    installs.set(def.id, installing);
    stopAll.signal.addEventListener('abort', () => installing.abort.abort(), { once: true });
    const job = host.downloads?.track({
      id: `emulateur-${def.id}`,
      kind: 'game',
      title: tLater('Émulateur : {name}', { name: def.name }),
      source: { kind: 'http', label: new URL(def.source.url).hostname },
      files: [{ ref: def.source.url, name: def.name, bytes: def.source.size, part: path.join(emulators(), '.telechargements', `${def.id}-${def.source.version}.exe.part`) }],
      back: { screen: 'jeux' },
      resumable: true,
    });
    // Arrêté dans le gestionnaire (pause, annulation) : le motif dit s'il faut garder ce qui est reçu.
    job?.signal.addEventListener('abort', () => installing.abort.abort(job.signal.reason), { once: true });
    const build = () => installBuild(def, from);
    host.library.openCustom(build);
    let drawn = 0;
    const onProgress = (progress: GameInstallProgress) => {
      const fresh = progress.step !== installing.progress.step;
      installing.progress = progress;
      if (progress.step === 'telechargement') job?.progress(progress.received, progress.total);
      if (!fresh && Date.now() - drawn < PROGRESS_EVERY_MS) return;
      drawn = Date.now();
      host.library.changed();
    };
    /** Le joueur regarde ce téléchargement : sa fin change d'écran ; sinon elle ne dérange pas. */
    const end = (then: () => void) => {
      const watching = host.library.showing(build);
      installs.delete(def.id);
      if (watching) then();
      else host.library.changed();
    };
    void install(def, emulators(), { signal: installing.abort.signal, onProgress, now, ...(services.fetch ? { fetch: services.fetch } : {}), ...(services.extract ? { extract: services.extract } : {}) }).then(
      (exe) => {
        job?.done([{ index: 0, file: exe }]);
        fs.mkdirSync(defaultRomDir(emulators(), def), { recursive: true });
        keep({ ...state, emulators: { ...state.emulators, [def.id]: { exe, version: def.source.version, origin: 'installe', romDirs: [defaultRomDir(emulators(), def)] } } });
        log(`Émulateurs : ${def.id} ${def.source.version} installé`); // i18n-ignore : journal
        end(() => openAddGames(def, from));
      },
      (error: unknown) => {
        const reason: GameInstallFailure = installing.cancelled || job?.signal.aborted ? 'annule' : error instanceof GameInstallError ? error.reason : 'reseau';
        log(`Émulateurs : installation de ${def.id} arrêtée (${reason}) : ${(error as Error).message}`); // i18n-ignore : journal
        if (reason === 'annule') {
          installs.delete(def.id);
          // Annulé par le joueur : rien n'est gardé. Mis en pause ou fermé : repris la fois suivante.
          if (installing.cancelled) {
            dropEmulatorDownload(emulators(), def);
            job?.cancel();
          }
          return host.library.changed();
        }
        job?.fail(DOWNLOAD_REASON[reason], (error as Error).message);
        end(() => host.library.openNotice(t('Installation de {name}', { name: def.name }), [(error as Error).message, t('Ce qui est déjà reçu est gardé : relance l’installation pour la reprendre.')], from));
      },
    );
  }

  // ---------- Les jeux d'un émulateur ----------

  /** Les jeux de l'émulateur déjà à la liste. */
  const gamesOf = (def: EmulatorDef) => host.games().games.filter((g) => g.kind === 'emulateur' && g.emulator === def.id);

  /** Lit les dossiers de jeux avec l'émulateur : les jeux reconnus et pas encore là s'ajoutent à la liste. */
  async function scan(def: EmulatorDef): Promise<GameEntry[]> {
    const have = usable(def);
    if (!have || scanning) return [];
    scanning = true;
    host.library.changed();
    try {
      const found = await recognizeRoms(def, have, host.games(), run);
      const { store, added } = addRecognized(host.games(), def, found, now());
      if (added.length) {
        host.apply(store);
        log(`Émulateurs : ${added.length} jeu(x) de ${def.id} ajouté(s)`); // i18n-ignore : journal
        queuePhotos(added);
      }
      return added;
    } catch (error) {
      log(`Émulateurs : lecture des jeux de ${def.id} impossible (${(error as Error).message})`); // i18n-ignore : journal
      return [];
    } finally {
      scanning = false;
      host.library.changed();
    }
  }

  function addedLines(count: number): string[] {
    return [count === 0 ? t('Aucun nouveau jeu reconnu dans ces dossiers.') : count === 1 ? t('1 jeu ajouté à ta liste.') : t('{n} jeux ajoutés à ta liste.', { n: count })];
  }

  function openAddGames(def: EmulatorDef, from: () => void): void {
    const build = (): Built => {
      const have = usable(def);
      const show = () => host.library.openCustom(build);
      const count = gamesOf(def).length;
      return {
        heading: t('Ajouter des jeux {name}', { name: def.name }),
        icon: 'plus',
        lead: t('Les jeux se lisent dans des dossiers : {name} reconnaît chaque fichier et les ajoute à ta liste. Cyber Pinball ne fournit aucun jeu : ils viennent de toi.', { name: def.name }),
        sections: [
          {
            kind: 'spec',
            rows: [
              { label: t('Dans ta liste'), text: count === 1 ? t('1 jeu') : t('{n} jeux', { n: count }) },
              ...(have?.romDirs ?? []).map((dir, i) => ({ label: i === 0 ? t('Dossier des jeux reçus') : t('Autre dossier'), text: dir })),
              ...(scanning ? [{ text: t('{name} lit les jeux…', { name: def.name }), tone: 'warning' as const }] : []),
            ],
          },
        ],
        variant: 'facts',
        actions: [
          { label: t('Choisir un dossier de jeux'), detail: t('Un dossier du poste : les jeux y sont reconnus'), icon: 'folder', key: 'dossier', run: () => void chooseFolder(def, show) },
          { label: t('Relire les dossiers'), detail: t('Après avoir ajouté des fichiers à la main'), icon: 'refresh', key: 'relire', run: () => void rescan(def, show) },
          ...def.sites.map((site, i) => ({ label: t('Chercher sur {site}', { site: site.name }), detail: site.what, icon: i === 0 ? ('globe' as const) : ('search' as const), key: `site:${i}`, run: () => browse(def, site.url, site, show) })),
          { label: t('Ouvrir une adresse…'), detail: t('Le site que tu veux : ce que tu télécharges arrive dans le dossier des jeux'), icon: 'keyboard', key: 'adresse', run: () => ask(def, show) },
          { label: t('Voir ma liste de jeux'), icon: 'gamepad', key: 'liste', run: () => host.home() },
          { label: t('Retour'), icon: 'back', key: 'back', run: from },
        ],
        back: from,
      };
    };
    host.library.openCustom(build);
    // Un dossier de jeux déjà garni se lit à l'ouverture : les jeux sont là sans autre geste.
    void scan(def);
  }

  async function rescan(def: EmulatorDef, from: () => void): Promise<void> {
    const added = await scan(def);
    host.library.openNotice(def.name, addedLines(added.length), from);
  }

  async function chooseFolder(def: EmulatorDef, from: () => void): Promise<void> {
    const have = usable(def);
    if (!have) return;
    const paths = await host.library.pick({ title: t('Choisir un dossier de jeux'), icon: 'folder', purpose: tLater('Ajout de jeux d’un émulateur'), mode: 'folder', start: 'desktop' });
    const dir = paths?.[0];
    if (!dir) return;
    keep({ ...state, emulators: { ...state.emulators, [def.id]: withRomDir(have, dir) } });
    await rescan(def, from);
  }

  function ask(def: EmulatorDef, from: () => void): void {
    host.library.openPrompt(
      t('Adresse du site'),
      t('Adresse'),
      'https://',
      (typed) => {
        const url = typed?.trim();
        if (!url || url === 'https://') return from();
        let address: URL;
        try {
          address = new URL(/^[a-z][a-z0-9+.-]*:/i.test(url) ? url : `https://${url}`);
        } catch {
          return host.library.openNotice(t('Adresse du site'), [t('Cette adresse n’est pas valable.')], from);
        }
        if (address.protocol !== 'https:' && address.protocol !== 'http:') return host.library.openNotice(t('Adresse du site'), [t('Cette adresse n’est pas valable.')], from);
        browse(def, address.toString(), undefined, from);
      },
      t('Le navigateur intégré s’ouvre sur ce site. Ce que tu y télécharges est rangé dans le dossier des jeux de {name}.', { name: def.name }),
    );
  }

  function browse(def: EmulatorDef, url: string, site: EmulatorSite | undefined, from: () => void): void {
    const have = usable(def);
    if (!have) return;
    if (!services.browse) return host.library.openNotice(def.name, [t('Le navigateur intégré n’est pas disponible ici.')], from);
    const dir = have.romDirs[0] ?? defaultRomDir(emulators(), def);
    fs.mkdirSync(dir, { recursive: true });
    const hostName = (() => {
      try {
        return new URL(url).hostname;
      } catch {
        return url;
      }
    })();
    services.browse({
      url,
      game: t('Jeux {name}', { name: def.name }),
      expected: t('Un fichier de jeu : {extensions}', { extensions: def.extensions.map((e) => `.${e}`).join(', ') }),
      host: site ? `${site.name} · ${site.what}` : hostName,
      status: t('Télécharge un jeu : il est rangé dans le dossier des jeux de {name} et s’ajoute à ta liste. Fermer (Échap) garde la page.', { name: def.name }),
      title: t('Jeux {name}', { name: def.name }),
      dir,
      received: () => {
        void scan(def);
      },
    });
  }

  // ---------- Les photos ----------

  /** Chaque jeu sans image demande la sienne à l'émulateur, l'un après l'autre, sans rien montrer. */
  function queuePhotos(entries: readonly GameEntry[]): void {
    for (const first of entries) {
      if (tried.has(first.id)) continue;
      tried.add(first.id);
      photos = photos.then(async () => {
        if (stopAll.signal.aborted) return;
        const current = host.games().games.find((g) => g.id === first.id);
        if (!current || current.image) return;
        const file = await photograph(current, state, emulators(), gamesImageDir(host.dataDir), { signal: stopAll.signal }).catch(() => undefined);
        if (!file) return;
        host.apply(updateGameEntry(host.games(), current.id, { image: file }));
        host.library.changed();
      });
    }
  }

  return {
    openCatalog,
    launch: (entry, play) => emulatedLaunch(entry, state, emulators(), play),
    ready(entry) {
      const def = emulatorDef(entry.emulator);
      const have = def ? usable(def) : undefined;
      if (!def || !have || !entry.rom) return false;
      return have.romDirs.some((dir) => def.extensions.some((e) => fs.existsSync(path.join(dir, `${entry.rom}.${e}`))));
    },
    missing(entry) {
      const def = emulatorDef(entry.emulator);
      if (!def || !usable(def)) return t('{name} n’est plus installé : ajoute-le de nouveau depuis « Ajouter un émulateur ».', { name: def?.name ?? entry.emulator ?? '?' });
      return t('Le fichier du jeu est introuvable : il a été déplacé ou supprimé.');
    },
    photographAll() {
      queuePhotos(host.games().games.filter((g) => g.kind === 'emulateur' && !g.image));
    },
    dispose() {
      stopAll.abort();
    },
  };
}
