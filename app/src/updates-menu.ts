// Menu système > « Aide et infos » > « Mise à jour de Cyber Pinball » : recherche de la dernière version
// publiée (lancée dès l'ouverture de l'entrée), ses nouveautés, puis, à la demande seulement, téléchargement vérifié et
// installation (packages/core/src/update.ts). « Journal des versions » : les notes de toutes les versions (version-journal.ts).
//
// Une recherche discrète part aussi en arrière-plan : dès le démarrage, puis toutes les 30 min
// tant que Cyber Pinball tourne (toutes les 5 min tant qu'elle échoue : réseau pas encore prêt
// au démarrage de la borne), et au réveil du PC ou au retour d'une partie si la dernière date
// de plus de 5 min. Elle ne télécharge rien, elle signale seulement une version
// disponible par une pastille rouge sur la roue dentée et sur cette entrée (attention), sans
// qu'il faille ouvrir le menu. Sans réseau, rien ne s'affiche.
//
// L'installeur, lancé en mode /MAJ, attend que Cyber Pinball se ferme, remplace app\
// puis le relance : au démarrage suivant, le menu dit si la nouvelle version est là.
// Mise à jour légère (même socle : Electron et l'exécutable inchangés) : le paquet de
// l'application est téléchargé, vérifié et déplié à côté, puis maj-legere.ts le met en place
// une fois Cyber Pinball fermé et le relance. La source se règle ici aussi (« Versions reçues ») :
// versions finales, préversions, ou essais d'un canal privé quand ce poste en a un (update.ts).
// « Mise à jour automatique au lancement » (case cochée par défaut, 24/11/2026) : la première
// recherche discrète qui aboutit après le démarrage télécharge et installe d'elle-même une version
// plus récente, sauf pendant une partie ou si la tentative précédente a échoué.
// GitHub muet ou injoignable : les mêmes fichiers passent par le relais de Cyber Pinball
// (updaterelay.ts), sans rien demander au joueur ; l'écran d'erreur propose en plus « Installer
// automatiquement la dernière version », le relais d'abord.

import { spawn } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  type DownloadManager,
  autoUpdateHeldBack,
  channelFetch,
  clearUpdateFailures,
  lastSwapLines,
  recordUpdateFailure,
  repairAppDir,
  updateFiles,
  writeFileAtomic,
  checkForUpdate,
  downloadAppPackage,
  downloadUpdate,
  formatDate,
  formatMebibytes,
  installedSocle,
  trialBlocksAutoUpdate,
  installedVersionLabel,
  effectiveUpdateSource,
  layoutOf,
  loadPrivateChannel,
  lightUpdateInterrupted,
  loadAutoUpdate,
  loadUpdateSource,
  saveAutoUpdate,
  recordPendingUpdate,
  relaunchArguments,
  removePreviousApp,
  removePreviousAppSoon,
  saveUpdateSource,
  stagedAppDir,
  t,
  tLater,
  takeUpdateOutcome,
  unpackAppPackage,
  updateDownloadsDir,
  updateInstallerArguments,
  updatePlan,
  updateFetchWithRelay,
  missedReleases,
  type LightUpdateJob,
  type Locations,
  type UpdateManifest,
  type UpdatePlan,
  type UpdateSource,
} from '@cyberpinball/core';
import type { Action, Built, ProvidedSystemItem, Row, Section } from './library';
import { opening } from './system-index';
import { stopRelaunchWatcher } from './start-relaunch';
import { createVersionJournal } from './version-journal';

export interface UpdatesHost {
  loc: Locations;
  /** Version qui tourne (app.getVersion()). */
  version: string;
  /** Dossier de CyberPinball.exe. */
  exeDir: string;
  /** Dossier de l'application (app.getAppPath()) : app\resources\app d'une installation. */
  appDir: string;
  /** Hors écran (essais) : installeur silencieux, aucune fenêtre. */
  silent: boolean;
  library: {
    openCustom(build: () => Built, at?: number): void;
    openSystem(): void;
  };
  broadcast(): void;
  /** Ferme Cyber Pinball pour laisser l'installeur remplacer ses fichiers. */
  quit(): void;
  /** Recherche en arrière-plan : faux pendant les essais hors écran sans site d'essai. */
  background: boolean;
  /** Gestionnaire de téléchargements : le téléchargement de la mise à jour y est suivi. */
  downloads?: DownloadManager;
  /** Une recherche en arrière-plan trouve une version plus récente : Activité récente la consigne (une fois par version). */
  available?(version: string, current: string): void;
  /** Au démarrage, la mise à jour lancée avant la fermeture : faite (`installed`), ou restée sans effet. */
  outcome?(o: { installed: boolean; to: string; previous: string }): void;
  /** Essais : les lectures des mises à jour (par défaut GitHub, puis le relais de Cyber Pinball). */
  fetch?: typeof fetch;
  /** Essais : celles du secours « Installer automatiquement la dernière version » (par défaut le relais d'abord). */
  rescueFetch?: typeof fetch;
  /** Une partie est lancée ou en cours : la mise à jour automatique au lancement n'interrompt rien. */
  busy?(): boolean;
}

type State =
  | { kind: 'idle' }
  | { kind: 'checking' }
  | { kind: 'up-to-date'; latest: UpdateManifest }
  | { kind: 'available'; latest: UpdateManifest }
  | { kind: 'downloading'; latest: UpdateManifest; received: number; total: number; abort: AbortController; auto?: boolean }
  | { kind: 'installing'; latest: UpdateManifest; light: boolean; auto?: boolean }
  | { kind: 'error'; message: string; latest?: UpdateManifest };

const leadInstall = () =>
  t('Tables, médias, configuration et données ne sont pas touchés. Pendant l’installation (une minute environ), Cyber Pinball se ferme puis redémarre tout seul ; en cas d’échec, la version actuelle reste en place.');
const leadLight = () =>
  t('Tables, médias, configuration et données ne sont pas touchés. Cyber Pinball se ferme, remplace ses fichiers et redémarre en quelques secondes ; en cas d’échec, la version actuelle reste en place.');

/** Délai entre l'écran « Installation » et la fermeture : le temps de le lire. */
const QUIT_DELAY_MS = 2500;
/** Mise à jour décidée par Cyber Pinball seul (au lancement) : l'écran qui le dit reste lisible avant la fermeture. */
const AUTO_QUIT_DELAY_MS = 5000;
/** Première recherche en arrière-plan : dès que le menu est affiché. */
const FIRST_CHECK_MS = 2_000;
/**
 * Puis toutes les 30 min tant que l'application tourne ; toutes les 5 min tant qu'elle échoue.
 * Toutes les 6 h jusqu'à la 0.2.3 : une version sortie juste après une recherche restait sans
 * pastille jusqu'à 6 h (20/11/2026, la 0.2.2 sortie à 23 h 58, recherche suivante à 4 h 14).
 * Une recherche coûte une requête à GitHub (60 par heure permises sans compte).
 */
export const CHECK_EVERY_MS = 30 * 60_000;
const RETRY_MS = 5 * 60_000;
/** Au réveil du PC ou au retour d'une partie : une recherche, si la dernière a plus de 5 min. */
export const SOON_AFTER_MS = 5 * 60_000;
/** Mise à jour automatique au lancement : la recherche doit aboutir dans ce délai après le démarrage. */
export const LAUNCH_WINDOW_MS = 15 * 60_000;

export function createUpdatesMenu(host: UpdatesHost) {
  let state: State = { kind: 'idle' };
  /** La mise à jour lancée avant la fermeture n'a pas abouti (startupNotice) : pastille rouge ici, jusqu'à ce qu'on ouvre l'entrée. */
  let failed: { to: string } | undefined;
  const date = (iso: string) => formatDate(iso);

  /**
   * L'application tourne installée : CyberPinball.exe dans le dossier app\ d'une racine, qu'il
   * y ait été posé par l'installeur ou par npm run deployer (sans installation.ini). Lancée
   * depuis les sources (npm start), on peut chercher mais pas installer.
   */
  function installedRoot(): string | undefined {
    // Captures et essais, dans un bac à sable seulement : sa racine passe pour une installation.
    if (process.env.CYBERPINBALL_HOME && process.env.CYBERPINBALL_MAJ_INSTALLEE === '1') return host.loc.root;
    if (path.basename(host.exeDir).toLowerCase() !== 'app' || !fs.existsSync(path.join(host.exeDir, 'CyberPinball.exe'))) return undefined;
    return path.dirname(host.exeDir);
  }

  /** L'application installée peut être remplacée par le paquet léger : celle de app\resources\app, à côté de CyberPinball.exe. */
  const swappable = () => path.resolve(host.appDir).toLowerCase() === path.join(host.exeDir, 'resources', 'app').toLowerCase();

  /** Socle de l'application qui tourne, s'il peut recevoir la mise à jour légère. */
  const socle = () => (swappable() ? installedSocle(host.appDir) : undefined);

  /** Canal d'essai privé de ce poste (canal-essai.json), relu à chaque fois : posé ou retiré sans redémarrer. */
  const channel = () => loadPrivateChannel();
  /** Source suivie : « essais » sans canal sur ce poste revient aux préversions publiques. */
  const source = (): UpdateSource => effectiveUpdateSource(loadUpdateSource(host.loc.dataDir), channel());
  /** Options de recherche de la source suivie. */
  const sourceOptions = (get: typeof fetch = updateFetch) => {
    const s = source();
    return { prereleases: s !== 'finales', fetch: get, ...(s === 'essais' && { channel: channel() }) };
  };
  /** Version affichée : « (essai de borne) » quand l'application qui tourne est un essai posé par le guichet (update-essai.ts). */
  const shown = () => installedVersionLabel(host.version, host.appDir);
  const plan = (latest: UpdateManifest): UpdatePlan => updatePlan(latest, host.version, socle());

  /**
   * Lectures de GitHub : en direct, puis par le relais de Cyber Pinball si GitHub ne répond pas
   * (updaterelay.ts) ; le joueur n'a rien à faire. Le secours (« Installer automatiquement la
   * dernière version », écran d'erreur) prend le relais d'abord.
   */
  const log = (line: string) => console.log(line);
  const updateFetch = host.fetch ?? updateFetchWithRelay({ log });
  const rescueFetch = host.rescueFetch ?? updateFetchWithRelay({ relayFirst: true, log });

  const sourceName = (s: UpdateSource) => ({ finales: t('versions finales'), preversions: t('préversions'), essais: t('essais privés') })[s];

  /** La source choisie est gardée, puis une recherche repart. */
  function chooseSource(chosen: UpdateSource): void {
    try {
      saveUpdateSource(host.loc.dataDir, chosen);
    } catch (error) {
      state = { kind: 'error', message: (error as Error).message };
      return show();
    }
    void check();
  }

  /** Écran « Versions reçues » : les sources, le curseur sur celle suivie. */
  function buildSources(): Built {
    {
      const current = source();
      const c = channel();
      const choices: { source: UpdateSource; label: string; detail: string; icon: Action['icon'] }[] = [
        { source: 'finales', label: t('Versions finales'), detail: t('Seulement les versions publiées pour tous'), icon: 'medal' },
        { source: 'preversions', label: t('Préversions'), detail: t('Les versions d’essai publiques aussi (0.2.0-essai.1…)'), icon: 'flask' },
        ...(c ? [{ source: 'essais' as const, label: t('Essais privés'), detail: t('Les versions d’essai du canal privé {repository} aussi, et les préversions', { repository: c.repository }), icon: 'lock' as const }] : []),
      ];
      const lost = loadUpdateSource(host.loc.dataDir) === 'essais' && !c;
      return {
        icon: 'upgrade',
        heading: t('Versions reçues'),
        subheading: t('Version installée : {version}', { version: shown() }),
        lead: t('Une borne ne revient jamais à une version plus ancienne : en changeant de source, elle garde la sienne jusqu’à ce que la source choisie en publie une plus récente.'),
        sections: lost ? [{ rows: [{ text: t('Canal d’essai privé introuvable sur ce poste'), detail: t('Fichier {file} absent ou incomplet : les préversions publiques sont suivies', { file: 'canal-essai.json' }), tone: 'warning' }] }] : [],
        actions: [
          ...choices.map((choice): Action => ({
            label: choice.label,
            detail: choice.source === current ? t('Choix actuel · {detail}', { detail: choice.detail }) : choice.detail,
            ...(choice.source === current && { tone: 'ok' as const }),
            icon: choice.icon,
            run: () => chooseSource(choice.source),
          })),
          { label: t('Retour'), icon: 'back', run: () => show() },
        ],
        back: () => show(),
      };
    }
  }

  const sourcesAt = () => Math.max(0, (['finales', 'preversions', 'essais'] as UpdateSource[]).indexOf(source()));

  function openSources(): void {
    host.library.openCustom(buildSources, sourcesAt());
  }

  /** Case « Mise à jour automatique au lancement » : cochée tant que rien n'est réglé. */
  const autoAction = (): Action => {
    const on = loadAutoUpdate(host.loc.dataDir);
    return {
      label: on ? t('Mise à jour automatique au lancement : oui') : t('Mise à jour automatique au lancement : non'),
      detail: on ? t('Une version plus récente s’installe d’elle-même au démarrage (Valider : désactiver)') : t('Au démarrage, une version plus récente est seulement signalée (Valider : activer)'),
      icon: on ? 'check' : 'close',
      ...(on && { tone: 'ok' as const }),
      run: () => {
        try {
          saveAutoUpdate(host.loc.dataDir, !on);
        } catch (error) {
          state = { kind: 'error', message: (error as Error).message };
          return show();
        }
        // Le même écran redessiné : le curseur reste sur la case.
        host.library.openCustom(build);
      },
    };
  };

  const sourceAction = (): Action => ({
    label: t('Versions reçues : {source}', { source: sourceName(source()) }),
    detail: t('Choisir entre versions finales, préversions{essais}', { essais: channel() ? t(' et essais privés') : '' }),
    icon: 'flask',
    ...opening((screen, at) => host.library.openCustom(screen, at), buildSources, sourcesAt),
  });

  /** « Journal des versions » : sur chaque écran de résultat. */
  const journal = createVersionJournal({ version: host.version, appDir: host.appDir, library: host.library, back: () => show() });

  const systemItem: ProvidedSystemItem = {
    /** Pastille rouge : une version plus récente attend l'utilisateur, ou la dernière mise à jour n'a pas abouti. */
    get attention() {
      return state.kind === 'available' || failed !== undefined;
    },
    get detail() {
      const s = source();
      const installed =
        s === 'essais'
          ? t('Version {version} installée, essais privés reçus', { version: shown() })
          : s === 'preversions'
            ? t('Version {version} installée, préversions reçues', { version: shown() })
            : t('Version {version} installée', { version: shown() });
      if (state.kind === 'available' || state.kind === 'downloading') return t('{installed} · {version} disponible', { installed, version: state.latest.version });
      if (failed) return t('{installed} · la mise à jour vers {to} n’a pas abouti', { installed, to: failed.to });
      if (state.kind === 'up-to-date') return t('{installed}, la dernière', { installed });
      return t('{installed} · chercher une version plus récente', { installed });
    },
    // L'écran se construit sans effet ; la recherche part à l'ouverture (open), pas ici.
    screen: build,
    run: () => open(),
  };

  function show(at = 0): void {
    host.library.openCustom(build, at);
  }

  /**
   * Ouvre l'écran : la recherche part aussitôt, sans attendre « Rechercher à nouveau ».
   * Jusqu'à la 0.2.3, un résultat de moins de 10 min (recherche en arrière-plan) s'affichait
   * tel quel : une version publiée entre-temps restait cachée derrière « Cyber Pinball est à jour ».
   * Seule exception : une opération en cours (recherche, téléchargement, installation) s'affiche telle quelle.
   */
  function open(): void {
    failed = undefined;
    if (state.kind !== 'downloading' && state.kind !== 'installing' && state.kind !== 'checking') void check();
    else show();
  }

  /** Une recherche discrète peut remplacer l'état : rien n'est en cours (recherche, téléchargement, installation). */
  const quietAllowed = () => state.kind === 'idle' || state.kind === 'up-to-date' || state.kind === 'available' || state.kind === 'error';

  /**
   * Recherche discrète : aucun écran, aucune erreur affichée ; seul l'état (et la pastille)
   * change. Vrai si elle a abouti, ou si elle n'avait pas à se faire (opération en cours).
   * Une erreur d'une recherche faite à la main ne l'arrête pas : elle la remplace si elle aboutit.
   */
  async function checkQuietly(): Promise<boolean> {
    if (!quietAllowed()) return true;
    quietAt = Date.now();
    try {
      const result = await checkForUpdate({ current: host.version, ...sourceOptions() });
      // L'utilisateur a pu lancer une opération entre-temps : son état prime.
      if (!quietAllowed()) return true;
      state = result.status === 'available' ? { kind: 'available', latest: result.latest } : { kind: 'up-to-date', latest: result.latest };
      if (state.kind === 'available') host.available?.(state.latest.version, host.version);
      console.log(`Mise à jour (arrière-plan) : ${describe()}`);
      const launch = atLaunch && Date.now() - launchedAt < LAUNCH_WINDOW_MS;
      atLaunch = false;
      if (launch && state.kind === 'available' && autoInstallAllowed(state.latest)) {
        console.log(`Mise à jour automatique au lancement : ${state.latest.version}`); // i18n-ignore : journal
        void download(state.latest, updateFetch, true);
        return true;
      }
      host.broadcast();
      return true;
    } catch (error) {
      console.log(`Mise à jour (arrière-plan) : pas de réponse (${(error as Error).message}) ; nouvel essai dans 5 min`); // i18n-ignore : journal
      return false;
    }
  }

  /** Heure de la dernière recherche discrète lancée (réussie ou non). */
  let quietAt = 0;

  /**
   * Vrai du démarrage jusqu'à la première recherche discrète qui aboutit (24/11/2026) : celle-là
   * seule peut installer d'elle-même (« Mise à jour automatique au lancement »), et seulement dans
   * les premières minutes (réseau lent à venir). Les suivantes, toutes les 30 min, ne font que la
   * pastille : rien ne ferme Cyber Pinball en cours de route.
   */
  let atLaunch = false;
  let launchedAt = 0;

  /**
   * Installation automatique permise : case cochée, application installée, version installable,
   * aucune partie en cours, et la tentative précédente n'a pas échoué (sinon elle recommencerait à
   * chaque démarrage).
   */
  function autoInstallAllowed(latest: UpdateManifest): boolean {
    if (!loadAutoUpdate(host.loc.dataDir) || failed || !installedRoot() || plan(latest).kind === 'none') return false;
    // Un essai posé sur la borne n'est interrompu par aucune mise à jour automatique (relance du veilleur, de Start) : seule la remise le fait.
    if (trialBlocksAutoUpdate(host.appDir, latest)) {
      console.log('Mise à jour automatique au lancement : version d\'essai de borne, rien n\'est installé d\'elle-même.'); // i18n-ignore : journal
      return false;
    }
    // Échecs mémorisés sur disque : sans eux, chaque démarrage retenterait la mise à jour qui a échoué.
    const held = autoUpdateHeldBack(host.loc.dataDir);
    if (held) {
      console.log(`Mise à jour automatique au lancement : suspendue jusqu'au ${held.until} (${held.failures} échec(s), dernier ${held.last}) ; la mise à jour à la main reste possible.`); // i18n-ignore : journal
      return false;
    }
    if (host.busy?.()) {
      console.log('Mise à jour automatique au lancement : partie en cours, seulement signalée.'); // i18n-ignore : journal
      return false;
    }
    return true;
  }

  /**
   * Réveil du PC, retour d'une partie : une recherche discrète tout de suite, si la dernière a
   * plus de 5 min. Les minuteries ne comptent pas le temps de veille : sans elle, un PC réveillé
   * attendait la fin de l'intervalle commencé avant la veille.
   */
  function checkSoon(): void {
    if (!host.background || Date.now() - quietAt < SOON_AFTER_MS) return;
    // Au réveil, le réseau revient parfois quelques secondes après : un second essai dans 5 min.
    void checkQuietly().then((ok) => {
      if (ok) return;
      const timer = setTimeout(() => void checkQuietly(), RETRY_MS);
      timer.unref?.();
    });
  }

  /** Recherches en arrière-plan, du démarrage à la fermeture : chacune programme la suivante. */
  function startBackgroundChecks(): void {
    if (!host.background) return;
    atLaunch = true;
    launchedAt = Date.now();
    const next = (ms: number) => {
      const timer = setTimeout(async () => next((await checkQuietly()) ? CHECK_EVERY_MS : RETRY_MS), ms);
      timer.unref?.();
    };
    next(FIRST_CHECK_MS);
  }

  async function check(): Promise<void> {
    // Une version déjà trouvée reste proposée si cette recherche n'obtient pas de réponse (réseau coupé).
    const known = state.kind === 'available' ? state : undefined;
    state = { kind: 'checking' };
    show();
    try {
      const result = await checkForUpdate({ current: host.version, ...sourceOptions() });
      state = result.status === 'available' ? { kind: 'available', latest: result.latest } : { kind: 'up-to-date', latest: result.latest };
    } catch (error) {
      state = known ?? { kind: 'error', message: (error as Error).message };
    }
    console.log(`Mise à jour : ${describe()}`);
    show();
  }

  /**
   * Secours de l'écran d'erreur (« Installer automatiquement la dernière version », 21/11/2026) :
   * recherche par le relais de Cyber Pinball d'abord, puis, si une version
   * plus récente est publiée, téléchargement et installation dans la foulée, sans autre clic.
   * Vérifiée comme d'habitude (signature du flux, empreinte du fichier).
   */
  async function rescue(): Promise<void> {
    const known = state.kind === 'error' ? state.latest : undefined;
    if (known) return download(known, rescueFetch);
    state = { kind: 'checking' };
    show();
    try {
      const result = await checkForUpdate({ current: host.version, ...sourceOptions(rescueFetch) });
      state = result.status === 'available' ? { kind: 'available', latest: result.latest } : { kind: 'up-to-date', latest: result.latest };
    } catch (error) {
      state = { kind: 'error', message: (error as Error).message };
    }
    console.log(`Mise à jour (secours) : ${describe()}`); // i18n-ignore : journal
    if (state.kind === 'available' && installedRoot() && plan(state.latest).kind !== 'none') return download(state.latest, rescueFetch);
    show();
  }

  async function download(latest: UpdateManifest, get: typeof fetch = updateFetch, auto = false): Promise<void> {
    const root = installedRoot();
    const how = plan(latest);
    if (!root || !host.loc.root || how.kind === 'none') return;
    const abort = new AbortController();
    state = { kind: 'downloading', latest, received: 0, total: how.asset.size, abort, ...(auto && { auto }) };
    show();
    let shown = 0;
    const dir = updateDownloadsDir(layoutOf(host.loc.root).downloads);
    // Suivi dans le gestionnaire de téléchargements ; « Revenir à » ramène à cet écran.
    const job = host.downloads?.track({
      id: `maj-${latest.version}`,
      kind: 'update',
      title: tLater('Cyber Pinball {version}', { version: latest.version }),
      source: { kind: 'http', label: 'github.com' },
      files: [{ ref: how.asset.url, name: how.asset.name, bytes: how.asset.size, part: path.join(dir, `${how.asset.name}.part`) }],
      back: { screen: 'updates' },
      resumable: true,
    });
    const progress = {
      signal: abort.signal,
      // Fichier d'un canal d'essai privé : lu avec son jeton ; toute autre adresse, telle quelle.
      fetch: channelFetch(channel(), get),
      onProgress: (received: number, total: number) => {
        job?.progress(received, total);
        if (state.kind !== 'downloading') return;
        state = { ...state, received, total };
        // Quelques images par seconde suffisent.
        if (Date.now() - shown > 250 || received === total) {
          shown = Date.now();
          host.broadcast();
        }
      },
    };
    try {
      if (how.kind === 'light') {
        const file = await downloadAppPackage(latest, dir, progress);
        job?.done();
        const staged = stagedAppDir(dir, latest);
        unpackAppPackage(file, staged, latest);
        installLight(latest, staged, dir, auto);
      } else {
        const installer = await downloadUpdate(latest, dir, progress);
        job?.done();
        install(latest, installer, root, how.installs, auto);
      }
    } catch (error) {
      if (abort.signal.aborted) job?.cancel();
      // Un partiel gardé : une coupure, que « Réessayer le téléchargement » reprendra là où elle s'est arrêtée.
      else job?.fail(fs.existsSync(dir) && fs.readdirSync(dir).some((f) => f.endsWith('.part')) ? 'network' : 'http', (error as Error).message);
      state = abort.signal.aborted ? { kind: 'available', latest } : { kind: 'error', message: (error as Error).message, latest };
      console.log(`Mise à jour : ${describe()}`);
      show();
    }
  }

  function install(latest: UpdateManifest, installer: string, root: string, installs: string, auto = false): void {
    state = { kind: 'installing', latest, light: false, ...(auto && { auto }) };
    show();
    recordPendingUpdate(host.loc.dataDir, { from: host.version, to: installs, started: new Date().toISOString(), installer });
    const args = updateInstallerArguments(root, { silent: host.silent });
    console.log(`Mise à jour : ${installer} ${args.join(' ')}`);
    // Le veilleur de la relance par Start tient CyberPinball.exe ouvert : l'installeur ne pourrait pas le remplacer.
    // Cyber Pinball relancé après la mise à jour le relance.
    stopRelaunchWatcher(host.loc.dataDir);
    try {
      // Détaché : il survit à la fermeture de Cyber Pinball, qu'il attend avant de remplacer app\.
      const child = spawn(installer, args, {
        detached: true,
        stdio: 'ignore',
        // Hors de app\ : un dossier de travail ne se renomme pas, et Cyber Pinball tourne souvent
        // depuis app\ (raccourci). L'installeur hériterait de ce dossier et ne pourrait plus le remplacer.
        cwd: path.dirname(installer),
        // Hors écran, l'installeur est silencieux (/S) : aucune fenêtre ne s'ouvre.
        // L'installeur relance Cyber Pinball avec les mêmes arguments (données de Chromium, configuration…).
        env: { ...process.env, CYBERPINBALL_MAJ_ARGS: relaunchArguments(process.argv.slice(1)) },
      });
      child.on('error', (error) => {
        takeUpdateOutcome(host.loc.dataDir, host.version);
        state = { kind: 'error', message: t('L’installeur n’a pas démarré : {message}', { message: error.message }), latest };
        show();
      });
      child.unref();
    } catch (error) {
      takeUpdateOutcome(host.loc.dataDir, host.version);
      state = { kind: 'error', message: t('L’installeur n’a pas démarré : {message}', { message: (error as Error).message }), latest };
      return show();
    }
    setTimeout(() => {
      if (state.kind === 'installing') host.quit();
    }, auto ? AUTO_QUIT_DELAY_MS : QUIT_DELAY_MS);
  }

  /**
   * Mise à jour légère : maj-legere.js de la nouvelle version, lancé par CyberPinball.exe en mode
   * Node, attend la fermeture, remplace app\resources\app puis relance Cyber Pinball.
   */
  function installLight(latest: UpdateManifest, staged: string, dir: string, auto = false): void {
    state = { kind: 'installing', latest, light: true, ...(auto && { auto }) };
    show();
    const fail = (message: string) => {
      takeUpdateOutcome(host.loc.dataDir, host.version);
      state = { kind: 'error', message: t('La mise à jour légère n’a pas démarré : {message}', { message }), latest };
      show();
    };
    try {
      // Hors du paquet déplié : il est renommé pendant la mise en place.
      const helper = path.join(dir, 'maj-legere.js');
      fs.copyFileSync(path.join(staged, 'dist', 'maj-legere.js'), helper);
      const job: LightUpdateJob = {
        pid: process.pid,
        appDir: host.appDir,
        staged,
        version: latest.version,
        exe: process.execPath,
        // Relance avec les mêmes arguments (données de Chromium, configuration…).
        args: process.argv.slice(1),
        cwd: process.cwd(),
        // Dans un bac à sable (essais), « Programmes et fonctionnalités » n'est pas touché.
        registry: !process.env.CYBERPINBALL_HOME,
        log: path.join(dir, 'maj-legere.txt'),
      };
      const jobFile = path.join(dir, 'maj-legere.json');
      fs.writeFileSync(jobFile, `${JSON.stringify(job, null, 2)}\n`, 'utf8');
      recordPendingUpdate(host.loc.dataDir, { from: host.version, to: latest.version, started: new Date().toISOString(), installer: staged, log: job.log });
      console.log(`Mise à jour légère : ${helper} ${jobFile}`);
      // Le veilleur de la relance par Start tient le dossier de l'application : arrêté, relancé par la nouvelle version.
      stopRelaunchWatcher(host.loc.dataDir);
      const child = spawn(process.execPath, [helper, jobFile], {
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
        // Hors de app\ : rien ne doit tenir le dossier à remplacer.
        cwd: dir,
        env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
      });
      child.on('error', (error) => fail(error.message));
      child.unref();
    } catch (error) {
      return fail((error as Error).message);
    }
    setTimeout(() => {
      if (state.kind === 'installing') host.quit();
    }, auto ? AUTO_QUIT_DELAY_MS : QUIT_DELAY_MS);
  }

  /** Pour le journal de la console : reste en français. */
  function describe(): string {
    switch (state.kind) {
      case 'up-to-date':
        return `à jour (${host.version} ; dernière publiée : ${state.latest.version})`; // i18n-ignore : journal
      case 'available':
        return `${state.latest.version} disponible (installée : ${host.version})`; // i18n-ignore : journal
      case 'error':
        return `erreur : ${state.message}`; // i18n-ignore : journal
      default:
        return state.kind;
    }
  }

  /** Nouveautés de chaque version manquée, la plus récente d'abord : une section par version. */
  function notesSections(latest: UpdateManifest): Section[] {
    const releases = missedReleases(latest, host.version);
    return releases.map((release) => ({
      title: releases.length > 1 ? t('Nouveautés de la {version}', { version: release.version }) : t('Nouveautés'),
      rows: release.notes.length ? release.notes.map((text) => ({ text })) : [{ text: t('Pas de liste des nouveautés pour cette version.'), tone: 'quiet' as const }],
    }));
  }

  /** Chaque état de l'écran garde l'icône de l'entrée du menu système. */
  function build(): Built {
    return { icon: 'upgrade', ...buildState() };
  }

  function buildState(): Built {
    const back = () => host.library.openSystem();
    const heading = t('Mise à jour de Cyber Pinball');
    const subheading = t('Version installée : {version}', { version: host.version });
    const retour: Action = { label: t('Retour'), icon: 'back', run: back };
    const root = installedRoot();

    switch (state.kind) {
      case 'idle':
      case 'checking':
        return {
          heading,
          subheading,
          lead: t('Recherche de la dernière version publiée…'),
          sections: [],
          actions: [retour],
          back,
        };
      case 'up-to-date':
        return {
          heading,
          subheading,
          sections: [
            {
              rows: [{ text: t('Cyber Pinball est à jour'), detail: t('Dernière version publiée : {version}, le {date}', { version: state.latest.version, date: date(state.latest.date) }), tone: 'ok' }],
            },
          ],
          actions: [{ label: t('Rechercher à nouveau'), icon: 'refresh', run: () => void check() }, journal.action(), sourceAction(), autoAction(), retour],
          back,
        };
      case 'available': {
        const latest = state.latest;
        const how = plan(latest);
        const actions: Action[] = [];
        const checked = t('Vérifié avant l’installation : flux signé par l’éditeur, empreinte SHA-256');
        const download_: Row[] = [
          how.kind === 'light'
            ? { text: t('Mise à jour légère, {size}', { size: formatMebibytes(how.asset.size) }), detail: t('L’application seule, sans réinstallation. {checked}', { checked }) }
            : how.kind === 'installer' && how.thenLight
              ? { text: t('Installeur de la {installs}, {size}', { installs: how.installs, size: formatMebibytes(how.asset.size) }), detail: t('Puis la mise à jour légère vers {version}, proposée au redémarrage. {checked}', { version: latest.version, checked }) }
              : how.kind === 'installer'
                ? { text: t('Installeur, {size}', { size: formatMebibytes(how.asset.size) }), detail: checked }
                : { text: t('Cette version demande une réinstallation, et son installeur n’est pas encore publié'), detail: t('Installeur publié : {installs}', { installs: how.installs }), tone: 'warning' },
        ];
        if (root && how.kind !== 'none') {
          actions.push({
            label: t('Mettre à jour maintenant'),
            detail: how.kind === 'light' ? t('Télécharge {version} ; Cyber Pinball redémarre en quelques secondes', { version: latest.version }) : t('Télécharge et installe {version} ; Cyber Pinball redémarre', { version: how.installs }),
            tone: 'ok',
            icon: 'download',
            run: () => void download(latest),
          });
        } else if (!root) {
          download_.push({
            text: t('Lancé depuis les sources : pas d’installation possible d’ici'),
            detail: t('Mettre à jour le dépôt (git pull), puis npm run build ; ou installer avec l’installeur'),
            tone: 'warning',
          });
        }
        actions.push(journal.action(), sourceAction(), autoAction(), { label: t('Plus tard'), icon: 'back', run: back });
        return {
          heading: t('Cyber Pinball {version} est disponible', { version: latest.version }),
          subheading: t('{subheading} · publiée le {date}', { subheading, date: date(latest.date) }),
          lead: !root || how.kind === 'none' ? undefined : how.kind === 'light' ? leadLight() : leadInstall(),
          sections: [...notesSections(latest), { title: t('Téléchargement'), rows: download_ }],
          actions,
          back,
        };
      }
      case 'downloading': {
        const { received, total, latest, abort, auto } = state;
        const percent = total ? Math.floor((received / total) * 100) : 0;
        const then =
          plan(latest).kind === 'light'
            ? t('Une fois vérifiée, la mise à jour se met en place : Cyber Pinball se ferme puis redémarre.')
            : t('Une fois vérifié, l’installeur se lance : Cyber Pinball se ferme puis redémarre.');
        return {
          heading: t('Téléchargement de Cyber Pinball {version}', { version: latest.version }),
          subheading,
          // Lancée d'elle-même : dire pourquoi, et où la couper.
          lead: auto ? t('Mise à jour automatique au lancement : « Annuler » la remet à plus tard, et l’écran suivant permet de la couper. {then}', { then }) : then,
          sections: [{ rows: [{ text: t('{received} sur {total}', { received: formatMebibytes(received), total: formatMebibytes(total) }), detail: t('{percent} %', { percent }), tone: 'info' }] }],
          actions: [{ label: t('Annuler'), detail: t('Le téléchargement s’arrête ; rien n’est installé'), icon: 'close', run: () => abort.abort() }],
          back: () => abort.abort(),
        };
      }
      case 'installing':
        return {
          heading: state.auto
            ? t('Mise à jour vers la {version}', { version: state.latest.version })
            : t('Installation de Cyber Pinball {version}', { version: state.latest.version }),
          subheading,
          lead: state.auto
            ? state.light
              ? t('Mise à jour automatique : Cyber Pinball se ferme, remplace ses fichiers puis redémarre tout seul dans quelques secondes. Ne le relance pas.')
              : t('Mise à jour automatique : Cyber Pinball se ferme pour laisser l’installeur faire, puis redémarre tout seul dans une minute environ. Ne le relance pas.')
            : state.light
              ? t('Cyber Pinball se ferme, remplace ses fichiers puis redémarre dans quelques secondes.')
              : t('Cyber Pinball se ferme pour laisser l’installeur faire, puis redémarre dans une minute environ.'),
          sections: [],
          actions: [],
          back: () => undefined,
        };
      case 'error':
        return {
          heading: t('Mise à jour impossible'),
          subheading,
          sections: [{ rows: [{ text: state.message, tone: 'error' }] }],
          actions: [
            state.latest
              ? { label: t('Réessayer le téléchargement'), icon: 'download', run: () => void download((state as { latest: UpdateManifest }).latest) }
              : { label: t('Réessayer'), icon: 'refresh', run: () => void check() },
            // Si le problème persiste : un clic, par un autre chemin (le relais de Cyber Pinball).
            ...(root
              ? [
                  {
                    label: t('Installer automatiquement la dernière version'),
                    detail: t('Si le problème persiste : par le service de Cyber Pinball, vérifiée comme d’habitude ; tables, médias et configuration gardés'),
                    icon: 'download' as const,
                    run: () => void rescue(),
                  },
                ]
              : []),
            journal.action(),
            sourceAction(),
            autoAction(),
            retour,
          ],
          back,
        };
    }
  }

  /** La mise à jour que ce démarrage vient de constater (startupNotice) : le pare-feu est vérifié en conséquence. */
  let installed: { from: string; to: string } | undefined;

  /**
   * Retire <app>.precedente sans jamais bloquer le démarrage. S'il reste tenu, c'est d'ordinaire
   * le veilleur de la relance par Start lancé par l'ancienne version depuis ce dossier (il y garde
   * koffi.node chargé, 25/11/2026) : il est arrêté, puis relancé depuis la nouvelle version par la
   * synchronisation du veilleur, quelques secondes après l'ouverture.
   */
  function removeLeftover(): void {
    if (removePreviousApp(host.appDir)) return void console.log('Mise à jour légère : ancienne version retirée.'); // i18n-ignore : journal
    if (stopRelaunchWatcher(host.loc.dataDir)) console.log('Mise à jour légère : veilleur de l’ancienne version arrêté, il tenait l’ancienne version.'); // i18n-ignore : journal
    void removePreviousAppSoon(host.appDir, { retryMs: 30_000, delayMs: 1_000 }).then((removed) =>
      console.log(`Mise à jour légère : ancienne version ${removed ? 'retirée' : 'toujours tenue (retirée au prochain démarrage)'}.`), // i18n-ignore : journal
    );
  }

  /**
   * Le compte rendu du dernier remplacement de fichiers (maj-legere.txt, écrit hors du dossier de données par
   * un processus à part) : ses lignes passent au journal, et le fichier est recopié dans logs\ pour le rapport technique.
   */
  function echoSwapLog(to: string | undefined): void {
    if (!host.loc.root) return;
    try {
      const file = updateFiles(updateDownloadsDir(layoutOf(host.loc.root).downloads)).log;
      if (!fs.existsSync(file)) return;
      const text = fs.readFileSync(file, 'utf8');
      const copy = path.join(host.loc.dataDir, 'logs', 'maj-legere.txt');
      fs.mkdirSync(path.dirname(copy), { recursive: true });
      if (!fs.existsSync(copy) || fs.readFileSync(copy, 'utf8') !== text) writeFileAtomic(copy, text);
      if (!to) return;
      for (const line of lastSwapLines(text, to)) console.log(`Mise à jour légère, compte rendu : ${line}`); // i18n-ignore : journal
    } catch (error) {
      console.log(`Compte rendu de la mise à jour légère illisible (${(error as Error).message}).`); // i18n-ignore : journal
    }
  }

  /**
   * Au démarrage : constat de la mise à jour lancée avant la fermeture (version attendue
   * là, ou ancienne version restée en place). Undefined s'il n'y en avait pas.
   */
  function startupNotice(): string | undefined {
    // État intermédiaire d'une mise en place interrompue (dossiers .nouvelle, .cassee) : nettoyé, jamais laissé.
    if (swappable()) {
      try {
        const repaired = repairAppDir(host.appDir);
        if (repaired.restored || repaired.removed.length || repaired.error) console.log(`Mise à jour légère : état intermédiaire réparé (${repaired.restored ? 'ancienne version remise, ' : ''}${repaired.removed.length} dossier(s) retiré(s)${repaired.error ? `, ${repaired.error}` : ''}).`); // i18n-ignore : journal
      } catch (error) {
        console.log(`Mise à jour légère : réparation impossible (${(error as Error).message}).`); // i18n-ignore : journal
      }
    }
    // Reste d'une mise à jour légère dont l'ancienne version était encore tenue à la mise en place.
    if (swappable() && fs.existsSync(`${host.appDir}.precedente`)) removeLeftover();
    const outcome = takeUpdateOutcome(host.loc.dataDir, host.version);
    echoSwapLog(outcome?.to);
    if (!outcome) return undefined;
    try {
      // L'échec est mémorisé sur disque : la mise à jour automatique au lancement ne recommence pas à chaque démarrage.
      if (outcome.kind === 'installed') clearUpdateFailures(host.loc.dataDir);
      else {
        const record = recordUpdateFailure(host.loc.dataDir, outcome.to);
        console.log(`Mise à jour automatique au lancement suspendue ${record.failures === 1 ? '6 h' : record.failures === 2 ? '24 h' : '72 h'} (échec n° ${record.failures} vers ${outcome.to}).`); // i18n-ignore : journal
      }
    } catch (error) {
      console.log(`Échec de mise à jour non mémorisé (${(error as Error).message}).`); // i18n-ignore : journal
    }
    if (outcome.kind === 'installed') installed = { from: outcome.from, to: outcome.to };
    else failed = { to: outcome.to };
    host.outcome?.(outcome.kind === 'installed' ? { installed: true, to: outcome.to, previous: outcome.from } : { installed: false, to: outcome.to, previous: outcome.current });
    const text =
      outcome.kind === 'installed'
        ? t('Cyber Pinball {to} est installé (avant : {from}).', { to: outcome.to, from: outcome.from })
        : t('La mise à jour vers {to} n’a pas abouti : la version {current} est restée en place.', { to: outcome.to, current: outcome.current });
    console.log(`Mise à jour : ${text}`);
    // Aucune ligne de maj-legere.txt pour cette tentative : l'application a été fermée avant de lancer la mise en place.
    if (outcome.kind === 'failed' && lightUpdateInterrupted(outcome)) {
      console.warn(`Mise à jour interrompue : la mise à jour légère vers ${outcome.to} n’a jamais démarré (aucune ligne dans ${outcome.log}) ; Cyber Pinball a été fermé avant de lancer la mise en place (les écrans sont rendus au démarrage d’après orientation-ecrans.json).`); // i18n-ignore : journal
    }
    return text;
  }

  return { systemItem, startupNotice, justInstalled: () => installed, startBackgroundChecks, checkSoon };
}
