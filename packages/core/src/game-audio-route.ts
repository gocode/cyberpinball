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
  return { line: `Son du menu après la partie : Cyber Pinball joue sur ${list} et pas sur « ${input.menuOutput} », la sortie du menu ; le son de la roue n'est pas sur la bonne sortie (redémarrer Cyber Pinball la rend).`, wrong: true }; // i18n-ignore : journal
}
