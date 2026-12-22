// Statistiques d'usage anonymes : ce que la borne compte, garde dans un fichier local et envoie au
// service du projet (t.cyberpinball.com), voir packages/core/src/statistiques.ts pour le détail de ce
// qui est mesuré et packages/service-telephone/statistiques.mjs pour la réception.
//
// Deux étages (packages/core/src/statistiques.ts) : le socle (lancements, parties, rubriques et menus,
// sans aucun identifiant) part toujours, annoncé mais pas désactivable ; les options (tables jouées,
// technique, matériel, fonctions) sont actives par défaut et se coupent une à une depuis le Menu système.
// Une option coupée : rien n'est compté, rien n'est gardé, rien n'est envoyé, et ce qu'elle avait compté
// en attente est effacé.
//
// Jamais bloquant ni visible : un service injoignable (pas d'Internet, Worker pas encore déployé,
// lot refusé) laisse les jours dans la file locale, plafonnée, et l'envoi est repris plus tard à
// intervalles espacés. Aucune erreur n'est montrée au joueur.

import fs from 'node:fs';
import {
  buildUsageBatch,
  buildUsageLive,
  markUsageLiveSent,
  markUsageSent,
  newUsageLog,
  setUsageOption,
  noteUsageFunction,
  noteUsageGame,
  noteUsageLaunch,
  noteUsageMenu,
  noteUsageScreen,
  noteUsageUpdate,
  pruneUsageLog,
  readUsageLog,
  refuseUsageInstalled,
  PRESENCE_ORIGIN,
  RELAY_ORIGIN,
  usageDayOf,
  usagePlayerMark,
  usageScreenOfKind,
  USAGE_FIRST_SEND_MS,
  USAGE_HW_FORMAT,
  USAGE_HW_FORMAT_BASE,
  USAGE_HW_HEADER,
  USAGE_LIVE_EVERY_MS,
  USAGE_LIVE_FIRST_MS,
  USAGE_LIVE_ROUTE,
  USAGE_PRESENCE_TIMEOUT_MS,
  USAGE_RETRY_MS,
  USAGE_ROUTE,
  USAGE_SEND_EVERY_MS,
  USAGE_TIMEOUT_MS,
  writeFileAtomic,
  type UsageFunction,
  type UsageGame,
  type UsageHardware,
  type UsageInstalledTable,
  type UsageLog,
  type UsageOptionName,
  type UsageOptions,
  type UsageScreen,
} from '@cyberpinball/core';

/** Le fichier : réglages et file locale. Il vit dans le dossier de données de la machine. */
export const USAGE_FILE = 'statistiques.json';

/** Les écritures groupées : un geste n'écrit pas le disque à chaque fois. */
const SAVE_DELAY_MS = 5_000;

/** Un démarrage qui suit une relance interne de moins de ce délai n'est pas compté. */
export const USAGE_RELAUNCH_MS = 2 * 60_000;

export type SendResult = 'envoye' | 'rien' | 'refuse' | 'hors-ligne';

export interface UsageStatsOptions {
  /** Chemin complet du fichier d'état. */
  file: string;
  version: string;
  /** Installation neuve : l'assistant du premier lancement est en cours ou va l'être. */
  fresh: boolean;
  hardware: () => UsageHardware;
  /** Option « tables » : les tables installées, identité VPS ou empreinte (statistiques-tables.ts) ; undefined tant qu'elles ne sont pas connues. */
  installed?: () => UsageInstalledTable[] | undefined;
  /** Le service ; par défaut RELAY_ORIGIN (CYBERPINBALL_RELAIS pendant un essai). */
  origin?: string;
  /**
   * Le VPS qui reçoit le battement en premier (le Worker `origin` reste le secours). Absent : PRESENCE_ORIGIN, sauf si `origin` est donné (un essai
   * qui change de relais envoie tout à ce relais) ; `null` : Worker seul.
   */
  presenceOrigin?: string | null;
  fetch?: typeof fetch;
  now?: () => number;
  /** Faux pendant les essais : aucun minuteur, aucun envoi tout seul. */
  timers?: boolean;
  /**
   * Faux : AUCUN envoi, même demandé (send, sendLive, sortie de l'appli). Seule une appli installée (empaquetée), ou un essai qui
   * donne son propre relais (CYBERPINBALL_RELAIS), parle au vrai service : les essais, les démonstrations et l'appli lancée depuis
   * les sources ne polluent jamais les statistiques. Vrai par défaut pour le module seul (ses essais passent un faux fetch).
   */
  network?: boolean;
  log?: (line: string) => void;
}

interface State {
  announced: boolean;
  /** Version vue au dernier lancement : un changement compte une mise à jour. */
  version: string;
  log: UsageLog;
  /** Heure de la dernière relance interne de l'OS (langue, assistant…) : le lancement qui suit n'est pas une connexion de plus. */
  relaunchAt: number;
  /**
   * Dernier format du matériel que le service a dit accepter (en-tête de sa réponse). Tant qu'il n'a rien dit, le format que tout
   * service déjà en ligne connaît : le matériel plus récent ne part pas, et aucun lot n'est refusé.
   */
  hwFormat: number;
}

/** Le format du matériel que le service annonce dans l'en-tête de sa réponse ; undefined : il n'en dit rien (ancien service, proxy, essai). */
function announcedHwFormat(response: { headers?: { get?: (name: string) => string | null } }): number | undefined {
  const raw = response.headers?.get?.(USAGE_HW_HEADER);
  if (typeof raw !== 'string' || !/^\d{1,2}$/.test(raw.trim())) return undefined;
  const n = Number(raw);
  return n >= USAGE_HW_FORMAT_BASE ? Math.min(n, USAGE_HW_FORMAT) : undefined;
}

export function createUsageStats(opts: UsageStatsOptions) {
  const origin = (opts.origin ?? RELAY_ORIGIN).replace(/\/+$/, '');
  const presenceOrigin = (opts.presenceOrigin === undefined ? (opts.origin === undefined ? PRESENCE_ORIGIN : null) : opts.presenceOrigin)?.replace(/\/+$/, '') || null;
  const network = opts.network ?? true;
  const doFetch: typeof fetch = network ? (opts.fetch ?? fetch) : () => Promise.reject(new TypeError('réseau coupé : essai ou appli non installée')); // i18n-ignore : erreur interne, jamais affichée
  const now = opts.now ?? Date.now;
  const log = opts.log ?? (() => undefined);
  const timers = (opts.timers ?? true) && network;
  const today = () => usageDayOf(now());

  let state: State = load();
  let dirty = false;
  let saveTimer: NodeJS.Timeout | undefined;
  let sendTimer: NodeJS.Timeout | undefined;
  let liveTimer: NodeJS.Timeout | undefined;
  let liveBusy = false;
  /** Code HTTP du dernier envoi du direct : seul un refus de forme (400, 413) écarte la liste des tables pour la journée. */
  let lastLiveStatus = 0;
  let failures = 0;
  let busy = false;
  let started = false;

  function load(): State {
    let raw: Record<string, unknown> = {};
    let existed = false;
    try {
      raw = JSON.parse(fs.readFileSync(opts.file, 'utf8')) as Record<string, unknown>;
      existed = true;
    } catch {
      /* pas de fichier, ou illisible : on repart à neuf */
    }
    const day = usageDayOf(now());
    const l = readUsageLog(raw.log, day);
    // Le fichier naît ici : l'installation est neuve si l'assistant n'a pas encore tourné.
    if (!existed) l.fresh = opts.fresh;
    const hwFormat = typeof raw.hwFormat === 'number' && Number.isInteger(raw.hwFormat) && raw.hwFormat >= USAGE_HW_FORMAT_BASE && raw.hwFormat <= USAGE_HW_FORMAT ? raw.hwFormat : USAGE_HW_FORMAT_BASE;
    return { announced: raw.announced === true, version: typeof raw.version === 'string' ? raw.version : '', log: l, relaunchAt: typeof raw.relaunchAt === 'number' ? raw.relaunchAt : 0, hwFormat };
  }

  function save(): void {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = undefined;
    dirty = false;
    try {
      writeFileAtomic(opts.file, JSON.stringify(state));
    } catch (error) {
      log(`[statistiques] écriture impossible : ${(error as Error).message}`); // i18n-ignore : journal
    }
  }

  function touch(): void {
    dirty = true;
    if (!timers || saveTimer) return;
    saveTimer = setTimeout(save, SAVE_DELAY_MS);
    saveTimer.unref?.();
  }

  function schedule(ms: number): void {
    if (!timers) return;
    if (sendTimer) clearTimeout(sendTimer);
    sendTimer = setTimeout(() => void send(), ms);
    sendTimer.unref?.();
  }

  function scheduleLive(ms: number): void {
    if (!timers) return;
    if (liveTimer) clearTimeout(liveTimer);
    liveTimer = setTimeout(() => void sendLive(), ms);
    liveTimer.unref?.();
  }

  /**
   * Le direct : un petit envoi au lancement puis toutes les 15 minutes, qui dit « une borne tourne » et porte ce
   * qui s'est passé depuis le précédent (parties, tables, premier envoi du jour, installation neuve). Aucun
   * identifiant. Jamais d'exception ; un échec n'est pas rejoué plus tôt : l'envoi suivant reprend la différence.
   */
  async function sendLive(): Promise<SendResult> {
    if (liveBusy) return 'rien';
    liveBusy = true;
    const day = today();
    const utc = new Date(now()).toISOString().slice(0, 10);
    try {
      let installed: UsageInstalledTable[] | undefined;
      try {
        installed = state.log.options.tables ? opts.installed?.() : undefined;
      } catch {
        installed = undefined;
      }
      let live = buildUsageLive(state.log, { today: day, utc, version: opts.version, installed });
      // La clé du jour de la liste est née dans buildUsageLive : gardée sur le disque avant l'envoi.
      if (live.ev.it) touch();
      let result = await postLive(live);
      // Un service qui ne connaît pas encore la liste refuse tout l'envoi : la liste ne repart plus aujourd'hui, le battement repart sans elle.
      if (result === 'refuse' && (lastLiveStatus === 400 || lastLiveStatus === 413) && refuseUsageInstalled(state.log, live)) {
        touch();
        live = buildUsageLive(state.log, { today: day, utc, version: opts.version, installed });
        result = await postLive(live);
      }
      if (result === 'envoye') {
        markUsageLiveSent(state.log, live, day, utc);
        touch();
      }
      return result;
    } finally {
      liveBusy = false;
      scheduleLive(USAGE_LIVE_EVERY_MS);
    }
  }

  /** Un POST du battement à `base`. `secours` : réseau, délai ou 5xx (seulement pour le VPS, qui a le Worker derrière lui). */
  async function postLiveTo(base: string, body: string, timeoutMs: number, hasFallback: boolean): Promise<{ result: SendResult | 'secours'; status: number }> {
    const ctl = new AbortController();
    const timeout = setTimeout(() => ctl.abort(), timeoutMs);
    try {
      const response = await doFetch(`${base}${USAGE_LIVE_ROUTE}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, signal: ctl.signal });
      if (response.ok) return { result: 'envoye', status: response.status };
      return { result: hasFallback && response.status >= 500 ? 'secours' : 'refuse', status: response.status };
    } catch {
      return { result: hasFallback ? 'secours' : 'hors-ligne', status: 0 };
    } finally {
      clearTimeout(timeout);
    }
  }

  /**
   * Le VPS d'abord, le Worker en secours dans le MÊME battement (jamais perdu, jamais envoyé deux fois à qui l'a reçu). Un 4xx du VPS est
   * un refus de forme : le Worker refuserait pareil, pas de repli. Le battement n'est marqué envoyé que si l'un des deux l'a accepté.
   */
  async function postLive(live: ReturnType<typeof buildUsageLive>): Promise<SendResult> {
    const body = JSON.stringify(live);
    if (presenceOrigin) {
      const first = await postLiveTo(presenceOrigin, body, USAGE_PRESENCE_TIMEOUT_MS, true);
      if (first.result !== 'secours') {
        lastLiveStatus = first.status;
        return first.result;
      }
    }
    const last = await postLiveTo(origin, body, USAGE_TIMEOUT_MS, false);
    lastLiveStatus = last.status;
    return last.result as SendResult;
  }

  /** Envoie les jours en attente. Jamais d'exception ; le résultat sert aux essais et au Menu système. */
  async function send(): Promise<SendResult> {
    if (busy) return 'rien';
    busy = true;
    try {
      pruneUsageLog(state.log, today());
      const batch = buildUsageBatch(state.log, { today: today(), hardware: opts.hardware, hwFormat: state.hwFormat });
      if (!batch) {
        schedule(USAGE_SEND_EVERY_MS);
        return 'rien';
      }
      const ctl = new AbortController();
      const timeout = setTimeout(() => ctl.abort(), USAGE_TIMEOUT_MS);
      let ok = false;
      let reached = false;
      try {
        const response = await doFetch(`${origin}${USAGE_ROUTE}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(batch),
          signal: ctl.signal,
        });
        reached = true;
        ok = response.ok;
        // Le service dit ce qu'il accepte : le matériel plus récent ne part qu'après. Un refus de forme sans un mot de sa part (service
        // plus ancien, retour en arrière) ramène au format que tout service connaît, pour que le lot suivant passe.
        const announced = announcedHwFormat(response);
        const next = announced ?? (response.status === 400 ? USAGE_HW_FORMAT_BASE : state.hwFormat);
        if (next !== state.hwFormat) {
          state.hwFormat = next;
          touch();
        }
      } catch {
        reached = false;
      } finally {
        clearTimeout(timeout);
      }
      if (ok) {
        failures = 0;
        markUsageSent(state.log, batch);
        save();
        schedule(USAGE_SEND_EVERY_MS);
        return 'envoye';
      }
      const wait = USAGE_RETRY_MS[Math.min(failures, USAGE_RETRY_MS.length - 1)]!;
      failures += 1;
      schedule(wait);
      log(`[statistiques] envoi ${reached ? 'refusé' : 'impossible'}, nouvel essai plus tard`); // i18n-ignore : journal
      return reached ? 'refuse' : 'hors-ligne';
    } finally {
      busy = false;
    }
  }

  return {
    /** Un lancement de l'OS : compté, avec la mise à jour éventuelle ; premier envoi différé. */
    start(): void {
      if (started) return;
      started = true;
      const day = today();
      // Une relance que l'OS s'est faite lui-même (langue, assistant, retour du bureau) n'est pas un lancement du joueur.
      const internal = state.relaunchAt > 0 && now() - state.relaunchAt >= 0 && now() - state.relaunchAt < USAGE_RELAUNCH_MS;
      state.relaunchAt = 0;
      if (!internal) noteUsageLaunch(state.log, day, opts.version);
      if (state.version && state.version !== opts.version) noteUsageUpdate(state.log, day);
      state.version = opts.version;
      pruneUsageLog(state.log, day);
      save();
      schedule(USAGE_FIRST_SEND_MS);
      scheduleLive(USAGE_LIVE_FIRST_MS);
    },
    /** L'OS va se relancer lui-même : le prochain démarrage (dans la minute) ne compte pas comme un lancement. */
    noteRelaunch(): void {
      state.relaunchAt = now();
      save();
    },
    announced: (): boolean => state.announced,
    markAnnounced(): void {
      if (state.announced) return;
      state.announced = true;
      save();
    },
    options: (): UsageOptions => ({ ...state.log.options }),
    /** Coupe ou rétablit une option ; coupée, ce qu'elle avait déjà compté est effacé. */
    setOption(name: UsageOptionName, value: boolean): void {
      if (state.log.options[name] === value) return;
      setUsageOption(state.log, name, value);
      save();
    },
    /** La roue ou le juke-box est à l'écran. */
    view(phase: string): void {
      const screen: UsageScreen | undefined = phase === 'menu' ? 'roue' : phase === 'jukebox' ? 'jukebox' : undefined;
      if (!screen) return;
      noteUsageScreen(state.log, today(), screen);
      touch();
    },
    /** Un écran de la médiathèque : `Screen.kind`. */
    screen(kind: string): void {
      const screen = usageScreenOfKind(kind);
      if (!screen) return;
      noteUsageScreen(state.log, today(), screen);
      touch();
    },
    /** Une entrée du Menu système ouverte. */
    menu(id: string): void {
      if (noteUsageMenu(state.log, today(), id)) touch();
    },
    use(fn: UsageFunction): void {
      noteUsageFunction(state.log, today(), fn);
      touch();
    },
    /** Une partie finie. `profileId` ne sert qu'à une empreinte locale pour compter les joueurs distincts. */
    game(game: Omit<UsageGame, 'player'>, profileId: string): void {
      noteUsageGame(state.log, today(), { ...game, player: usagePlayerMark(state.log, profileId) });
      touch();
    },
    send,
    sendLive,
    /** À la sortie de l'appli : l'état en attente est écrit, et le direct part une dernière fois (au mieux : l'appli se ferme). */
    flush(): void {
      if (sendTimer) clearTimeout(sendTimer);
      sendTimer = undefined;
      if (liveTimer) clearTimeout(liveTimer);
      liveTimer = undefined;
      if (timers) void sendLive();
      if (dirty) save();
    },
    /** Pour les essais : le compte en cours. */
    snapshot: (): UsageLog => state.log,
    /** Format du matériel que le service a dit accepter (USAGE_HW_FORMAT_BASE tant qu'il n'a rien dit). */
    hwFormat: (): number => state.hwFormat,
  };
}

export type UsageStats = ReturnType<typeof createUsageStats>;
