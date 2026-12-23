// Sortie audio des jeux qui n'ont aucun choix de sortie : Pinball FX, Pinball FX3, Pinball FX Midnight et
// Future Pinball jouent sur la sortie par défaut de Windows, alors que VPX reçoit son périphérique dans
// son INI. 28/11/2026, borne : « le son ne sort pas par les bonnes enceintes » (Pinball FX). Cyber
// Pinball pose donc la sortie de l'étape « Son » comme sortie par défaut le temps de la partie, et la
// remet ensuite (app/src/game-audio-route.ts). Ici, seulement la décision, sans toucher à Windows.
// Lignes de journal : en français seulement, comme celles du reste du journal.

import { audioScreen, audioWithCurrentEndpoints } from './audio';
import type { AudioRole, CabinetAudio, ObservedAudioOutput, ObservedDisplay } from './model';

export interface GameAudioRoute {
  /** La sortie à poser comme sortie par défaut ; absente : rien à changer. */
  target?: { id: string; name: string; role: AudioRole };
  /** Pourquoi rien n'est changé (ou ce qui est fait), pour le journal. */
  line: string;
}

const same = (a: string | undefined, b: string | undefined) => !!a && !!b && a.toLowerCase() === b.toLowerCase();

/**
 * Ordre des rôles de l'ancienne règle, gardé pour VPX : la sortie par défaut ne reçoit là que ce qui n'a pas
 * de choix de sortie (son de la ROM par VPinMAME ou VPinSPA, B2S), le son du fronton, donc le fronton d'abord.
 */
export const GAME_AUDIO_ORDER: readonly AudioRole[] = ['playfield', 'backglass'];
export const VPX_DEFAULT_AUDIO_ORDER: readonly AudioRole[] = ['backglass', 'playfield'];

/** Choix du joueur pour les jeux sans choix de sortie : automatique (par défaut), plateau ou fronton. */
export type GameOutputChoice = 'auto' | 'playfield' | 'backglass';
export const GAME_OUTPUT_CHOICES: readonly GameOutputChoice[] = ['auto', 'playfield', 'backglass'];

/** Le choix enregistré dans l'étape « Son » ; tout ce qui n'est pas « plateau » ou « fronton » vaut automatique. */
export function gameOutputChoice(audio: Pick<CabinetAudio, 'gameOutput'> | undefined): GameOutputChoice {
  return audio?.gameOutput === 'playfield' || audio?.gameOutput === 'backglass' ? audio.gameOutput : 'auto';
}

/**
 * Pourquoi une sortie est voulue. Un jeu sans choix de sortie joue tout (musique, voix, bruits mécaniques)
 * sur UN périphérique pour tout son processus, et un flux stéréo ne sort que sur l'AVANT d'une carte 5.1 ou 7.1
 * (Windows ne le recopie pas sur les autres paires, sauf option « Speaker Fill » du pilote) : la règle part de
 * là. La table de décision par profil est fixée par packages/core/src/test/game-audio-route.test.ts.
 */
export type GameOutputReason =
  | 'single' /** une seule sortie à l'étape « Son », ou les deux rôles sur la même */
  | 'ssf-shared' /** SSF sur une seule carte : l'avant de la carte est le fronton */
  | 'ssf-front' /** SSF, cartes distinctes : l'avant du plateau n'alimente rien, le fronton reçoit le stéréo */
  | 'playfield' /** stéréo, surround, avant-arrière : le plateau d'abord, là où les bruits sont attendus */
  | 'screen-speaker' /** le haut-parleur d'un écran écarté au profit de l'autre sortie */
  | 'fallback' /** la sortie préférée est absente : l'autre, présente */
  | 'manual' /** le choix du joueur */
  | 'manual-fallback' /** le choix du joueur est absent : l'autre sortie, présente */
  | 'vpx-order'; /** ordre de VPX : le fronton d'abord */

export interface WantedGameOutput {
  id: string;
  role: AudioRole;
  reason: GameOutputReason;
  /** Le choix du joueur vise le plateau d'une borne SSF aux cartes distinctes : l'avant de cette carte n'alimente rien. */
  silentFront?: boolean;
}

/**
 * Sortie de l'étape « Son » que Windows doit prendre comme sortie par défaut pour la partie d'un jeu sans choix
 * de sortie (Future Pinball, Pinball FX, FX3, Midnight : la même décision pour tous). D'après le mixage
 * (`playfieldMode`), les sorties de l'étape « Son » et les sorties branchées :
 *  - le choix du joueur (`audio.gameOutput`) d'abord, si cette sortie est là (sinon l'autre) ;
 *  - une seule sortie, ou la même pour les deux rôles : celle-là ;
 *  - SSF, cartes distinctes : le fronton, car le plateau n'a que l'arrière et les côtés ; un jeu stéréo sort sur l'avant ;
 *  - sinon (stéréo, surround, avant-arrière) : le plateau, mais le haut-parleur d'un écran de la borne ne vaut
 *    que s'il n'y a pas d'autre sortie (28/11/2026 : plateau sur l'écran, enceintes au fronton, la musique sortait de l'écran) ;
 *  - une sortie absente (carte débranchée, écran éteint) passe après celles qui sont là.
 * Avec `order` (VPX), l'ancienne règle : l'ordre donné, le haut-parleur d'un écran en dernier.
 */
export function wantedGameOutput(
  audio: CabinetAudio | undefined,
  outputs: readonly ObservedAudioOutput[] = [],
  displays: readonly ObservedDisplay[] = [],
  order?: readonly AudioRole[],
): WantedGameOutput | undefined {
  const seen = (id: string | undefined) => (id ? outputs.find((o) => same(o.endpointId, id)) : undefined);
  const isScreen = (id: string | undefined) => {
    const o = seen(id);
    return !!o && !!audioScreen(o, [...displays]);
  };
  const pick = (role: AudioRole, reason: GameOutputReason): WantedGameOutput | undefined => {
    const id = audio?.roles[role];
    return id ? { id, role, reason } : undefined;
  };
  const other = (role: AudioRole): AudioRole => (role === 'playfield' ? 'backglass' : 'playfield');

  // VPX : l'ordre donné ; le haut-parleur d'un écran passe après les autres sorties.
  if (order) {
    const candidates = order.map((role) => pick(role, 'vpx-order')).filter((c): c is WantedGameOutput => !!c);
    return candidates.find((c) => seen(c.id) && !isScreen(c.id)) ?? candidates.find((c) => seen(c.id)) ?? candidates[0];
  }

  const playfield = audio?.roles.playfield;
  const backglass = audio?.roles.backglass;
  if (!playfield && !backglass) return undefined;
  // Une seule sortie en tout, ou les deux rôles sur la même (SSF sur une carte, tout sur la carte en stéréo).
  if (!playfield || !backglass || same(playfield, backglass)) {
    const role: AudioRole = playfield ? 'playfield' : 'backglass';
    return { ...pick(role, audio?.playfieldMode === 'ssf' && playfield && backglass ? 'ssf-shared' : 'single')! };
  }

  const ssf = audio?.playfieldMode === 'ssf';
  // Le choix du joueur : sa sortie si elle est là, sinon l'autre si elle est là, sinon sa sortie (« introuvable » au journal).
  const choice = gameOutputChoice(audio);
  if (choice !== 'auto') {
    const first = pick(choice, 'manual')!;
    const second = pick(other(choice), 'manual-fallback')!;
    if (seen(first.id)) return { ...first, ...(ssf && choice === 'playfield' && { silentFront: true }) };
    return seen(second.id) ? second : first;
  }

  // Automatique. SSF : l'avant du plateau est le fronton, ses rangées arrière et côtés ne reçoivent rien d'un jeu stéréo.
  if (ssf) return pick('backglass', 'ssf-front');
  // Sinon, le plateau, sauf si c'est le haut-parleur d'un écran et que l'autre sortie en est un vrai (ou l'inverse : à défaut).
  const first = pick('playfield', 'playfield')!;
  const second = pick('backglass', 'fallback')!;
  if (seen(first.id) && !isScreen(first.id)) return first;
  if (seen(second.id) && !isScreen(second.id)) return seen(first.id) ? { ...second, reason: 'screen-speaker' } : second;
  if (seen(first.id)) return first;
  return seen(second.id) ? second : first;
}

const ROLE_NAME: Record<AudioRole, string> = { playfield: 'plateau', backglass: 'fronton' }; // i18n-ignore : journal

const REASON_TEXT: Record<GameOutputReason, string> = {
  single: 'la seule sortie de l’étape « Son »', // i18n-ignore : journal
  'ssf-shared': 'SSF sur une seule carte : un jeu stéréo ne sort que sur l’avant de la carte, c’est-à-dire au fronton (ses autres prises ne reçoivent rien, sauf si le pilote remplit les autres haut-parleurs)', // i18n-ignore : journal
  'ssf-front': 'SSF : le plateau n’a que l’arrière et les côtés, un jeu stéréo sort sur l’avant, qui est le fronton', // i18n-ignore : journal
  playfield: 'le plateau d’abord, là où les bruits sont attendus', // i18n-ignore : journal
  'screen-speaker': 'le haut-parleur d’un écran de la borne ne sert qu’à défaut d’autre sortie, la musique n’y est pas à sa place', // i18n-ignore : journal
  fallback: 'la sortie du plateau est absente, le fronton la remplace', // i18n-ignore : journal
  manual: 'ton choix dans l’étape « Son »', // i18n-ignore : journal
  'manual-fallback': 'ta sortie choisie est absente, l’autre la remplace', // i18n-ignore : journal
  'vpx-order': 'ce qui n’a pas de choix de sortie dans VPX (ROM, B2S) suit le fronton d’abord', // i18n-ignore : journal
};

function why(wanted: WantedGameOutput): string {
  return `${REASON_TEXT[wanted.reason]}${wanted.silentFront ? ' ; attention : en SSF le plateau n’a que l’arrière et les côtés, et un jeu stéréo sort sur l’avant de cette carte, que rien n’alimente : peu ou pas de son' : ''}`; // i18n-ignore : journal
}

/**
 * La sortie par défaut de Windows à poser pour une partie (`defaultId` : celle d'avant, vide si Core Audio
 * ne répond pas ; `outputs` : les sorties actives ; `audio` : l'étape « Son »). Une sortie voulue absente
 * des sorties actives (écran éteint, carte débranchée) n'est jamais posée : Windows garde la sienne.
 */
export function gameAudioRoute(given: { defaultId: string | undefined; outputs: readonly ObservedAudioOutput[]; audio: CabinetAudio | undefined; displays?: readonly ObservedDisplay[]; order?: readonly AudioRole[] }): GameAudioRoute {
  // Sortie recréée par Windows sous un autre identifiant : retrouvée par son ContainerId, comme pour VPX.
  const input = { ...given, audio: audioWithCurrentEndpoints(given.audio, given.outputs) };
  const wanted = wantedGameOutput(input.audio, input.outputs, input.displays, input.order);
  if (!wanted) return { line: 'aucune sortie à l’étape « Son » : la sortie par défaut de Windows reste celle du jeu.' }; // i18n-ignore : journal
  const seen = input.outputs.find((o) => same(o.endpointId, wanted.id));
  const name = seen?.friendlyName ?? input.audio?.outputs.find((o) => same(o.endpointId, wanted.id))?.lastSeen?.friendlyName ?? wanted.id;
  const role = ROLE_NAME[wanted.role];
  const mode = input.audio?.playfieldMode ?? 'stereo';
  const because = `${why(wanted)} (mixage « ${mode} »)`; // i18n-ignore : journal
  if (!seen) return { line: `la sortie « ${name} » de l’étape « Son » (${role}) est introuvable (écran éteint, carte débranchée ?) : la sortie par défaut de Windows reste celle du jeu ; voulue parce que ${because}.` }; // i18n-ignore : journal
  if (same(input.defaultId, wanted.id)) return { line: `le jeu joue déjà sur « ${name} », la sortie de l’étape « Son » (${role}) : ${because}.` }; // i18n-ignore : journal
  return { target: { id: seen.endpointId, name, role: wanted.role }, line: `ce qui n’a pas de choix de sortie joue sur la sortie par défaut : « ${name} » (étape « Son », ${role}) est posée comme sortie par défaut de Windows pour la partie, parce que ${because}.` }; // i18n-ignore : journal
}

// Son du menu et sortie par défaut posée pour un jeu. Chromium (Electron) perd la sortie nommée d'un flux
// quand cette sortie devient la sortie par défaut de Windows alors que le flux joue, puis que le flux
// s'arrête avant qu'elle ne soit rendue : tout nouveau son demandé sur elle part ensuite sur la sortie par
// défaut, jusqu'au redémarrage de Cyber Pinball, même en refaisant setSinkId (29/11/2026, PinCab : après
// une partie de Pinball FX, la roue sur l'écran du DMD au lieu des enceintes du fronton ; reproduit sur un
// poste de dev, banc hors écran). Un flux posé sur la sortie par défaut, lui, suit la sortie de Windows
// sans dommage. Donc : quand la sortie posée pour le jeu est celle du menu, le menu joue d'abord sur la
// sortie par défaut (c'est la même pendant la partie), et revient sur sa sortie nommée une fois l'ancienne
// rendue.

/**
 * Vrai quand la sortie posée pour la partie (`targetId`) est celle du son du menu (`menuOutput`, nom
 * Windows) : le menu doit quitter sa sortie nommée avant le changement (voir plus haut).
 */
export function menuAudioMustFollowDefault(menuOutput: string | undefined, targetId: string | undefined, outputs: readonly ObservedAudioOutput[]): boolean {
  if (!menuOutput || !targetId) return false;
  const menu = outputs.find((o) => o.friendlyName === menuOutput);
  return same(menu?.endpointId, targetId);
}

// Retour sur la roue (30/11/2026, essai.37 sur la borne) : le redémarrage du son rendait la bonne sortie,
// mais après 5 s sur la mauvaise et un rechargement des écrans visible. Le repli de Chromium vient d'une
// sortie qui refuse de s'ouvrir quand le menu y revient (reproduit au banc : sortie tenue au moment de
// l'ouverture → son sur la sortie par défaut, et il y reste une fois la sortie libérée). Donc, dans cet
// ordre : le menu reste sur la sortie par défaut, qui est encore la sienne ; Windows dit quand sa sortie
// accepte un son (sonde d'ouverture partagée) ; le menu y revient ; alors seulement l'ancienne sortie par
// défaut est rendue. Rien ne joue ailleurs entre-temps, et rien ne se recharge.

/** Attente la plus longue que la sortie du menu accepte un son, au retour sur la roue. */
export const MENU_OUTPUT_FREE_WAIT_MS = 8000;
/** Intervalle entre deux sondes de la sortie du menu. */
export const MENU_OUTPUT_PROBE_EVERY_MS = 250;

/**
 * Attend que la sortie du menu accepte un son (`probe` : HRESULT de l'ouverture partagée, 0 quand elle
 * l'accepte, undefined quand Windows ne dit rien), au plus MENU_OUTPUT_FREE_WAIT_MS. Rend le premier refus vu
 * (pour le journal), le temps attendu, et si elle est libre à la fin. Ne lève jamais.
 */
export async function waitMenuOutputFree(w: { probe: () => number | undefined; wait: (ms: number) => Promise<void>; alive: () => boolean }): Promise<{ refused?: number; waitedMs: number; free: boolean }> {
  let refused: number | undefined;
  let waitedMs = 0;
  for (;;) {
    let hr: number | undefined;
    try {
      hr = w.probe();
    } catch {
      hr = undefined;
    }
    if (hr === undefined || hr >= 0) return { refused, waitedMs, free: true };
    refused ??= hr;
    if (waitedMs >= MENU_OUTPUT_FREE_WAIT_MS || !w.alive()) return { refused, waitedMs, free: false };
    await w.wait(MENU_OUTPUT_PROBE_EVERY_MS);
    waitedMs += MENU_OUTPUT_PROBE_EVERY_MS;
  }
}

/** HRESULT de Windows, lisible au journal : 0x8889000A. */
export function hresultText(hr: number): string {
  const known: Record<number, string> = { 0x8889000a: 'tenue en exclusif par un programme', 0x88890004: 'invalidée, en train de changer', 0x88890010: 'service audio de Windows arrêté' }; // i18n-ignore : journal
  const code = hr >>> 0;
  return `0x${code.toString(16).toUpperCase()}${known[code] ? ` : ${known[code]}` : ''}`;
}

/** Une sortie audio et ses sessions, telles que Windows les donne (audioSnapshot de win-displays). */
export interface PlayingEndpoint {
  id: string;
  sessions: readonly { pid: number; state: string }[];
}

/**
 * Après une partie : sur quelles sorties Cyber Pinball (`pids` : ses processus, dont le service audio de
 * Chromium) joue vraiment, d'après Windows, face à la sortie du menu et aux autres sorties voulues (`others` :
 * celles du Juke-box). Rend la ligne du journal, et `wrong` quand il joue sur une sortie qui n'est pas voulue
 * (le défaut ci-dessus revenu, en tout ou en partie : un flux replié joue sur la sortie par défaut).
 */
export function menuAudioCheck(input: { menuOutput: string | undefined; others?: readonly string[]; endpoints: readonly PlayingEndpoint[]; pids: ReadonlySet<number>; outputs: readonly ObservedAudioOutput[] }): { line: string; wrong: boolean } | undefined {
  if (!input.menuOutput) return undefined;
  const nameOf = (id: string) => input.outputs.find((o) => same(o.endpointId, id))?.friendlyName ?? id;
  const playing = input.endpoints.filter((e) => e.sessions.some((s) => s.state === 'active' && input.pids.has(s.pid))).map((e) => nameOf(e.id));
  if (!playing.length) return { line: `Son du menu après la partie : rien ne joue en ce moment, sortie voulue « ${input.menuOutput} ».`, wrong: false }; // i18n-ignore : journal
  const list = playing.map((n) => `« ${n} »`).join(', ');
  const wanted = new Set([input.menuOutput, ...(input.others ?? [])]);
  const stray = playing.filter((n) => !wanted.has(n));
  if (!stray.length) return { line: `Son du menu après la partie : Cyber Pinball joue sur ${list}, les sorties voulues.`, wrong: false }; // i18n-ignore : journal
  if (playing.includes(input.menuOutput)) return { line: `Son du menu après la partie : Cyber Pinball joue sur ${list} ; ${stray.map((n) => `« ${n} »`).join(', ')} n'est pas voulue, une partie du son a quitté « ${input.menuOutput} », la sortie du menu.`, wrong: true }; // i18n-ignore : journal
  return { line: `Son du menu après la partie : Cyber Pinball joue sur ${list} et pas sur « ${input.menuOutput} », la sortie du menu ; le son de la roue n'est pas sur la bonne sortie.`, wrong: true }; // i18n-ignore : journal
}

// Réparation. 30/11/2026, PinCab : après Ghostbusters (VPX bloqué à l'arrêt du PuP-Pack, fermé de force, son
// contrôleur VPinSPA arrêté), la roue jouait sur l'écran du DMD alors que tout avait été fait dans l'ordre ;
// après Halloween, fermé normalement, non. Mécanisme lu dans Chromium (media/audio/audio_output_resampler.cc) :
// quand le premier flux d'un groupe (même format, même sortie) n'arrive pas à ouvrir la sortie, Chromium
// replie ce groupe sur waveOut, qui joue toujours sur la sortie par défaut de Windows, et ne le remet sur la
// sortie demandée qu'après 5 s sans aucun flux dans le groupe (kStreamCloseDelaySeconds). La musique et la
// vidéo de la roue ne s'arrêtant jamais, le repli durait jusqu'au redémarrage, et refaire setSinkId sur la
// même sortie n'y change rien. Une sortie peut refuser de s'ouvrir un instant pour des raisons hors de
// Cyber Pinball (jeu fermé de force, pilote, sortie reconfigurée) : on ne peut pas l'empêcher, on le constate
// (menuAudioCheck, d'après Windows) et on répare : le menu quitte sa sortie plus de 5 s, puis y revient.
// Tout le son du front-end doit la quitter : un seul flux resté sur elle, même en pause, garde le groupe replié
// (30/11/2026, même borne, la première réparation sans effet : les routes du Juke-box, ses contextes Web Audio
// et la page YouTube restaient sur la sortie nommée ; jukeboxRoutesOnDefault, audioSinkScript sur '').
// Le remède retenu, essayé en premier : redémarrer le son de Cyber Pinball. Arrêter le service audio de
// Chromium remet tous les groupes à zéro ; les sons en cours y meurent (élément en erreur, AudioContext
// suspendu), d'où les fenêtres rechargées. Banc du 30/11/2026 : son replié sur la sortie par défaut, service
// arrêté, page rechargée : il joue sur la sortie nommée, et seulement là. Même jour, PinCab : réussi du
// premier coup, après six réparations sans effet (un flux resté sur la sortie, jamais identifié). Les
// réparations ne servent plus que si le redémarrage est impossible.

/** Délai de Chromium avant de remettre sur sa sortie un groupe de flux replié, sans aucun flux ouvert. */
export const CHROMIUM_STREAM_CLOSE_DELAY_MS = 5000;
/**
 * Temps pendant lequel le menu quitte sa sortie, à chaque réparation : le délai de Chromium et une marge,
 * puis plus longtemps (une sortie encore tenue un moment par un jeu fermé de force, un pilote lent à la rendre).
 */
export const MENU_SINK_RESETS_MS = [6500, 15000, 30000] as const;
/** La première réparation. */
export const MENU_SINK_RESET_MS = MENU_SINK_RESETS_MS[0];
/**
 * Attente avant de demander à Windows où joue le menu, après un redémarrage du son ou une réparation (les
 * écrans de la roue se rechargent et relancent leurs sons).
 */
export const MENU_AUDIO_CHECK_DELAY_MS = 8000;
/**
 * Premier constat, au retour sur la roue : court, chaque seconde sur la mauvaise sortie s'entend (« c'est trop
 * long », essai sur la borne, 30/11/2026). Au banc, Windows donne la bonne sortie 2,5 s après un changement.
 */
export const MENU_AUDIO_FIRST_CHECK_MS = 4000;
/** Réparations essayées avant de laisser le constat au journal. */
export const MENU_SINK_REPAIR_TRIES = MENU_SINK_RESETS_MS.length;

export interface MenuAudioWatch {
  /** Jeu et table, en tête des lignes du journal. */
  label: string;
  /** Où joue le menu d'après Windows (menuAudioCheck) ; undefined : pas de sortie de menu. */
  check: () => { line: string; wrong: boolean } | undefined;
  /** Le menu quitte sa sortie nommée (il joue sur la sortie par défaut) ; tenu quand c'est fait. */
  leave: () => Promise<void> | void;
  /** Le menu retrouve sa sortie nommée. */
  back: () => void;
  /**
   * Premier remède quand le menu joue ailleurs : Cyber Pinball redémarre son propre son (le
   * service audio de Chromium est arrêté, les fenêtres de la roue rechargées : tous les flux se rouvrent sur
   * leur sortie). Rend ce qui a été fait, pour le journal, ou undefined si ce n'était pas possible.
   */
  restart?: () => Promise<string | undefined>;
  wait: (ms: number) => Promise<void>;
  /** Faux dès qu'une autre partie commence (ou qu'une autre surveillance la remplace) : on s'arrête. */
  alive: () => boolean;
  log: (line: string, warning?: boolean) => void;
}

/**
 * Après une partie qui a touché à la sortie par défaut de Windows : vérifie où joue le son du menu et, s'il
 * joue ailleurs que sur sa sortie, redémarre tout de suite le son de Cyber Pinball (restart), puis revérifie.
 * Sans redémarrage possible, les réparations (voir plus haut), puis revérifie. Ne lève jamais.
 * Redémarrage d'abord : 30/11/2026, PinCab, deux parties de Ghostbusters, six réparations sans effet (6,5 à
 * 30 s), le redémarrage du son réussi du premier coup ; il venait 85 s après le retour sur la roue.
 * Rend : « ok », « réparé », « redémarré », « perdu » (toujours faux à la fin), « muet » (rien à conclure),
 * « arrêté ».
 */
export async function watchMenuAudio(w: MenuAudioWatch): Promise<'ok' | 'repaired' | 'restarted' | 'lost' | 'unchecked' | 'stopped'> {
  let restarted = false;
  let repairs = 0;
  for (let attempt = 0; ; attempt++) {
    await w.wait(attempt ? MENU_AUDIO_CHECK_DELAY_MS : MENU_AUDIO_FIRST_CHECK_MS);
    if (!w.alive()) return 'stopped';
    let check: { line: string; wrong: boolean } | undefined;
    try {
      check = w.check();
    } catch (error) {
      w.log(`${w.label} : Son du menu après la partie pas vérifié (${(error as Error).message}).`); // i18n-ignore : journal
      return 'unchecked';
    }
    if (!check) return 'unchecked';
    w.log(`${w.label} : ${check.line}${attempt && !check.wrong ? ' Réparé.' : ''}`, check.wrong); // i18n-ignore : journal
    if (!check.wrong) return restarted ? 'restarted' : attempt ? 'repaired' : 'ok';
    if (restarted) {
      w.log(`${w.label} : Son du menu : toujours pas sur sa sortie après le redémarrage du son ; redémarrer Cyber Pinball la rend.`, true); // i18n-ignore : journal
      return 'lost';
    }
    if (!repairs && w.restart) {
      w.log(`${w.label} : Son du menu : Chromium l'a replié sur une autre sortie ; Cyber Pinball redémarre son son.`, true); // i18n-ignore : journal
      let done: string | undefined;
      try {
        done = await w.restart();
      } catch (error) {
        w.log(`${w.label} : Son du menu : redémarrage du son impossible (${(error as Error).message}) ; réparations.`, true); // i18n-ignore : journal
      }
      if (done) {
        restarted = true;
        w.log(`${w.label} : Son du menu : ${done}.`); // i18n-ignore : journal
        if (!w.alive()) return 'stopped';
        continue;
      }
    }
    if (repairs >= MENU_SINK_REPAIR_TRIES) {
      w.log(`${w.label} : Son du menu : toujours pas sur sa sortie après ${MENU_SINK_REPAIR_TRIES} réparation(s) ; redémarrer Cyber Pinball la rend.`, true); // i18n-ignore : journal
      return 'lost';
    }
    const away = MENU_SINK_RESETS_MS[repairs++]!;
    w.log(`${w.label} : Son du menu : Chromium l'a sans doute replié sur la sortie par défaut ; le menu quitte sa sortie ${away / 1000} s puis y revient (réparation ${repairs}).`); // i18n-ignore : journal
    try {
      await w.leave();
      await w.wait(away);
    } finally {
      w.back();
    }
    if (!w.alive()) return 'stopped';
  }
}

// Diagnostic du 30/11/2026 (essai.40, PinCab) : le menu revenu sur sa sortie avant que la sortie par défaut
// soit rendue, Windows l'entendait pourtant 4 s plus tard sur l'ancienne sortie par défaut. Trois causes
// possibles : repli de Chromium déjà en place pendant la partie, repli à la remise de la sortie par défaut, ou
// un flux resté sur la sortie par défaut. Le journal dit laquelle : trace audio de Chromium autour du retour,
// et relevé des flux de chaque fenêtre avant de redémarrer le son.

/** Un événement de trace de Chromium (format JSON de contentTracing). */
export interface AudioTraceEvent {
  name?: string;
  cat?: string;
  ph?: string;
  ts?: number;
  args?: Record<string, unknown>;
}

/** Événements audio de Chromium qui disent le chemin du son, et leur nom au journal. */
// Noms relevés au banc du 30/11/2026 (Electron de Cyber Pinball) : RecreateStream a aussi ses étapes
// (RecreateStream_Open…), comptées à part ; OnError vient sans argument.
const AUDIO_TRACE_WATCHED: readonly (readonly [RegExp, string])[] = [
  [/^PCMWaveOutAudioOutputStream/, 'waveOut (repli sur la sortie par défaut)'], // i18n-ignore : journal
  [/^WASAPIAudioOutputStream::Open$/, 'ouverture WASAPI'], // i18n-ignore : journal
  [/^WASAPIAudioOutputStream::Start$/, 'démarrage WASAPI'], // i18n-ignore : journal
  [/^WASAPIAudioOutputStream::Stop$/, 'arrêt WASAPI'], // i18n-ignore : journal
  [/RecreateStream$/, 'flux recréés'], // i18n-ignore : journal
  [/OnError$/, 'erreurs signalées (OnError)'], // i18n-ignore : journal
  [/Reinitialize$/, 'groupes remis à zéro'], // i18n-ignore : journal
];

/**
 * Résumé d'une trace audio de Chromium pour le journal : pour chaque événement suivi, nombre, premier et dernier
 * instant (en secondes par rapport à `markUs`, la sortie par défaut rendue, si l'horloge concorde ; sinon par
 * rapport au début de la trace), et motifs (args). Puis les autres événements les plus fréquents.
 */
export function audioTraceSummary(events: readonly AudioTraceEvent[], markUs?: number): string {
  const timed = events.filter((e) => typeof e.name === 'string' && typeof e.ts === 'number' && e.ph !== 'M');
  if (!timed.length) return 'trace audio de Chromium : aucun événement.'; // i18n-ignore : journal
  const times = timed.map((e) => e.ts!);
  const start = Math.min(...times);
  const end = Math.max(...times);
  // Même horloge (QueryPerformanceCounter) que process.hrtime sous Windows : le repère tombe dans la trace, à une minute près.
  const marked = markUs !== undefined && markUs > start - 60e6 && markUs < end + 60e6;
  const origin = marked ? markUs! : start;
  const at = (us: number) => `${us - origin >= 0 && marked ? '+' : ''}${((us - origin) / 1e6).toFixed(2)} s`;
  const parts: string[] = [];
  const used = new Set<AudioTraceEvent>();
  for (const [key, label] of AUDIO_TRACE_WATCHED) {
    const hits = timed.filter((e) => key.test(e.name!));
    if (!hits.length) continue;
    for (const h of hits) used.add(h);
    const ts = hits.map((h) => h.ts!);
    const reasons = [...new Set(hits.flatMap((h) => Object.entries(h.args ?? {}).filter(([, v]) => typeof v === 'string' || typeof v === 'number').map(([k, v]) => `${k}=${String(v)}`)))].slice(0, 4);
    parts.push(`${label} ×${hits.length} (${at(Math.min(...ts))} → ${at(Math.max(...ts))})${reasons.length ? ` [${reasons.join(', ')}]` : ''}`);
  }
  const others = new Map<string, number>();
  for (const e of timed) if (!used.has(e)) others.set(e.name!, (others.get(e.name!) ?? 0) + 1);
  const top = [...others].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([n, c]) => `${n} ×${c}`);
  const span = `${timed.length} événement(s) de ${at(start)} à ${at(end)} ${marked ? 'par rapport à la sortie par défaut rendue' : 'depuis le début de la trace (horloge sans repère)'}`; // i18n-ignore : journal
  return `trace audio de Chromium : ${span} ; ${parts.length ? parts.join(' ; ') : 'aucun événement de sortie suivi'}${top.length ? ` ; autres : ${top.join(', ')}` : ''}.`; // i18n-ignore : journal
}

/** Relevé d'une fenêtre (menu-audio.js, report) : sortie, flux qui s'entendent ou sont ailleurs, contextes. */
export interface MenuStreamsReport {
  sortie?: unknown;
  flux?: unknown;
  sonsUi?: unknown;
  medias?: unknown;
  jukebox?: unknown;
}

/** Ligne du journal d'une fenêtre d'après son relevé ; undefined quand rien n'y joue ni n'est ailleurs. */
export function menuStreamsLine(role: string, report: MenuStreamsReport | undefined): string | undefined {
  if (!report || typeof report !== 'object') return undefined;
  const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : typeof v === 'string' ? [v] : []);
  const items = [...list(report.flux), ...list(report.sonsUi).map((s) => `sons de l'interface : ${s}`), ...list(report.medias), ...list(report.jukebox).map((s) => `Juke-box ${s}`)]; // i18n-ignore : journal
  if (!items.length) return undefined;
  const output = typeof report.sortie === 'string' ? report.sortie : '?';
  return `${role} (sortie « ${output} ») : ${items.join(' ; ')}`; // i18n-ignore : journal
}
