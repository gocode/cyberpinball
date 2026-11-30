// Sortie audio des jeux qui n'ont aucun choix de sortie : Pinball FX, Pinball FX3, Pinball FX Midnight et
// Future Pinball jouent sur la sortie par défaut de Windows, alors que VPX reçoit son périphérique dans
// son INI. 28/11/2026, borne : « le son ne sort pas par les bonnes enceintes » (Pinball FX). Cyber
// Pinball pose donc la sortie de l'étape « Son » comme sortie par défaut le temps de la partie, et la
// remet ensuite (app/src/game-audio-route.ts). Ici, seulement la décision, sans toucher à Windows.
// Lignes de journal : en français seulement, comme celles du reste du journal.

import { audioScreen } from './audio';
import type { AudioRole, CabinetAudio, ObservedAudioOutput, ObservedDisplay } from './model';

export interface GameAudioRoute {
  /** La sortie à poser comme sortie par défaut ; absente : rien à changer. */
  target?: { id: string; name: string; role: AudioRole };
  /** Pourquoi rien n'est changé (ou ce qui est fait), pour le journal. */
  line: string;
}

const same = (a: string | undefined, b: string | undefined) => !!a && !!b && a.toLowerCase() === b.toLowerCase();

/**
 * Ordre des rôles à essayer. Pinball FX et Future Pinball n'ont qu'une sortie, tout le son de la table :
 * le playfield d'abord. Pour VPX, la sortie par défaut ne reçoit que ce qui n'a pas de choix de sortie
 * (son de la ROM par VPinMAME ou VPinSPA, B2S) : le son du fronton, donc le fronton d'abord.
 */
export const GAME_AUDIO_ORDER: readonly AudioRole[] = ['playfield', 'backglass'];
export const VPX_DEFAULT_AUDIO_ORDER: readonly AudioRole[] = ['backglass', 'playfield'];

/**
 * Sortie de l'étape « Son » dont le son compte pour la partie, dans l'ordre `order` (par défaut le
 * playfield, à défaut le fronton). Le haut-parleur d'un écran de la borne (HDMI d'un moniteur) ne
 * vaut que s'il n'y a rien d'autre (28/11/2026 : playfield sur l'écran, enceintes sur le fronton, le son
 * sortait de l'écran). Une sortie absente (carte débranchée) passe après celles qui sont là.
 */
export function wantedGameOutput(
  audio: CabinetAudio | undefined,
  outputs: readonly ObservedAudioOutput[] = [],
  displays: readonly ObservedDisplay[] = [],
  order: readonly AudioRole[] = GAME_AUDIO_ORDER,
): { id: string; role: AudioRole } | undefined {
  const candidates: { id: string; role: AudioRole }[] = [];
  for (const role of order) {
    const id = audio?.roles[role];
    if (id) candidates.push({ id, role });
  }
  const seen = (c: { id: string }) => outputs.find((o) => same(o.endpointId, c.id));
  const speakers = (c: { id: string }) => {
    const o = seen(c);
    return !!o && !audioScreen(o, [...displays]);
  };
  return candidates.find(speakers) ?? candidates.find((c) => seen(c)) ?? candidates[0];
}

/**
 * La sortie par défaut de Windows à poser pour une partie (`defaultId` : celle d'avant, vide si Core Audio
 * ne répond pas ; `outputs` : les sorties actives ; `audio` : l'étape « Son »). Une sortie voulue absente
 * des sorties actives (écran éteint, carte débranchée) n'est jamais posée : Windows garde la sienne.
 */
export function gameAudioRoute(input: { defaultId: string | undefined; outputs: readonly ObservedAudioOutput[]; audio: CabinetAudio | undefined; displays?: readonly ObservedDisplay[]; order?: readonly AudioRole[] }): GameAudioRoute {
  const wanted = wantedGameOutput(input.audio, input.outputs, input.displays, input.order);
  if (!wanted) return { line: 'aucune sortie à l’étape « Son » : la sortie par défaut de Windows reste celle du jeu.' }; // i18n-ignore : journal
  const seen = input.outputs.find((o) => same(o.endpointId, wanted.id));
  const name = seen?.friendlyName ?? input.audio?.outputs.find((o) => same(o.endpointId, wanted.id))?.lastSeen?.friendlyName ?? wanted.id;
  if (!seen) return { line: `la sortie « ${name} » de l’étape « Son » (${wanted.role}) est introuvable (écran éteint, carte débranchée ?) : la sortie par défaut de Windows reste celle du jeu.` }; // i18n-ignore : journal
  if (same(input.defaultId, wanted.id)) return { line: `le jeu joue déjà sur « ${name} », la sortie de l’étape « Son » (${wanted.role}).` }; // i18n-ignore : journal
  return { target: { id: seen.endpointId, name, role: wanted.role }, line: `ce qui n’a pas de choix de sortie joue sur la sortie par défaut : « ${name} » (étape « Son », ${wanted.role}) est posée comme sortie par défaut de Windows pour la partie.` }; // i18n-ignore : journal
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

/** Une sortie audio et ses sessions, telles que Windows les donne (audioSnapshot de win-displays). */
export interface PlayingEndpoint {
  id: string;
  sessions: readonly { pid: number; state: string }[];
}

/**
 * Après une partie : sur quelles sorties Cyber Pinball (`pids` : ses processus, dont le service audio de
 * Chromium) joue vraiment, d'après Windows, face à la sortie du menu. Rend la ligne du journal, et `wrong`
 * quand il joue ailleurs que sur la sortie du menu sans y jouer (le défaut ci-dessus revenu).
 */
export function menuAudioCheck(input: { menuOutput: string | undefined; endpoints: readonly PlayingEndpoint[]; pids: ReadonlySet<number>; outputs: readonly ObservedAudioOutput[] }): { line: string; wrong: boolean } | undefined {
  if (!input.menuOutput) return undefined;
  const nameOf = (id: string) => input.outputs.find((o) => same(o.endpointId, id))?.friendlyName ?? id;
  const playing = input.endpoints.filter((e) => e.sessions.some((s) => s.state === 'active' && input.pids.has(s.pid))).map((e) => nameOf(e.id));
  if (!playing.length) return { line: `Son du menu après la partie : rien ne joue en ce moment, sortie voulue « ${input.menuOutput} ».`, wrong: false }; // i18n-ignore : journal
  const list = playing.map((n) => `« ${n} »`).join(', ');
  if (playing.includes(input.menuOutput)) return { line: `Son du menu après la partie : Cyber Pinball joue sur ${list}, dont la sortie du menu.`, wrong: false }; // i18n-ignore : journal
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

/** Délai de Chromium avant de remettre sur sa sortie un groupe de flux replié, sans aucun flux ouvert. */
export const CHROMIUM_STREAM_CLOSE_DELAY_MS = 5000;
/** Temps pendant lequel le menu quitte sa sortie pour la réparer : le délai de Chromium, et une marge. */
export const MENU_SINK_RESET_MS = 6500;
/** Attente avant de demander à Windows où joue le menu (après la partie, après une réparation). */
export const MENU_AUDIO_CHECK_DELAY_MS = 8000;
/** Réparations essayées avant de laisser le constat au journal. */
export const MENU_SINK_REPAIR_TRIES = 2;

export interface MenuAudioWatch {
  /** Jeu et table, en tête des lignes du journal. */
  label: string;
  /** Où joue le menu d'après Windows (menuAudioCheck) ; undefined : pas de sortie de menu. */
  check: () => { line: string; wrong: boolean } | undefined;
  /** Le menu quitte sa sortie nommée (il joue sur la sortie par défaut) ; tenu quand c'est fait. */
  leave: () => Promise<void> | void;
  /** Le menu retrouve sa sortie nommée. */
  back: () => void;
  wait: (ms: number) => Promise<void>;
  /** Faux dès qu'une autre partie commence (ou qu'une autre surveillance la remplace) : on s'arrête. */
  alive: () => boolean;
  log: (line: string, warning?: boolean) => void;
}

/**
 * Après une partie qui a touché à la sortie par défaut de Windows : vérifie où joue le son du menu et, s'il
 * joue ailleurs que sur sa sortie, le répare (voir plus haut), puis revérifie. Ne lève jamais.
 * Rend : « ok », « réparé », « perdu » (toujours faux après les réparations), « muet » (rien à conclure), « arrêté ».
 */
export async function watchMenuAudio(w: MenuAudioWatch): Promise<'ok' | 'repaired' | 'lost' | 'unchecked' | 'stopped'> {
  for (let attempt = 0; ; attempt++) {
    await w.wait(MENU_AUDIO_CHECK_DELAY_MS);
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
    if (!check.wrong) return attempt ? 'repaired' : 'ok';
    if (attempt >= MENU_SINK_REPAIR_TRIES) {
      w.log(`${w.label} : Son du menu : toujours pas sur sa sortie après ${attempt} réparation(s) ; redémarrer Cyber Pinball la rend.`, true); // i18n-ignore : journal
      return 'lost';
    }
    w.log(`${w.label} : Son du menu : Chromium l'a sans doute replié sur la sortie par défaut ; le menu quitte sa sortie ${MENU_SINK_RESET_MS / 1000} s puis y revient (réparation ${attempt + 1}).`); // i18n-ignore : journal
    try {
      await w.leave();
      await w.wait(MENU_SINK_RESET_MS);
    } finally {
      w.back();
    }
    if (!w.alive()) return 'stopped';
  }
}
