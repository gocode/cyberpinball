// Fenêtre de jeu d'un VPX (reconnue par isVpxPlayWindow, packages/core/src/vpxgamewindow.ts : jamais un titre écrit ici). Léger : testé par
// packages/core/src/test/vpx-player-window.test.ts sans Electron.
//
// Invariant : un VPX dont la fenêtre de jeu existe ne reste jamais derrière l'écran de chargement. La fenêtre
// est cherchée d'abord chez le processus lancé ; à défaut chez un processus du même exécutable qui n'existait
// pas avant le lancement (un VPX qui se relance, un lanceur intermédiaire). Un processus d'avant le lancement
// n'est jamais pris : ce serait la fenêtre d'une autre partie.
// Cas réel : PinCab, 10/12/2026, Stranger Things SE 2.0 avec VPX 10.7.4 : « Visual Pinball Player » au premier
// plan (processus 15204) et « la fenêtre de jeu n'est pas apparue après 90 s ».

import { isVpxPlayWindow, t } from '@cyberpinball/core';

export interface PlayerWindowCandidate {
  pid: number;
  title: string;
  className?: string;
  visible: boolean;
}

/** La fenêtre de jeu parmi les fenêtres, ou rien. `relatedPids` : processus du même exécutable apparus depuis le lancement. */
export function findPlayerWindow<W extends PlayerWindowCandidate>(
  windows: readonly W[],
  opts: { childPid: number; relatedPids: ReadonlySet<number> },
): { window: W; adopted: boolean } | undefined {
  const own = windows.find((w) => w.visible && w.pid === opts.childPid && isVpxPlayWindow(w));
  if (own) return { window: own, adopted: false };
  const other = windows.find((w) => w.visible && w.pid !== opts.childPid && opts.relatedPids.has(w.pid) && isVpxPlayWindow(w));
  return other ? { window: other, adopted: true } : undefined;
}

/** Processus du même exécutable apparus depuis le lancement (jamais ceux d'avant, jamais le processus lancé). */
export function newRelatedPids(current: readonly number[], before: ReadonlySet<number>, childPid: number): Set<number> {
  return new Set(current.filter((pid) => pid !== childPid && !before.has(pid)));
}

/**
 * Phrase de l'échec « fenêtre de jeu absente » : dit ce qui a été vu à la place (fenêtre de jeu d'un autre
 * processus, PinUP Player ouvert avant la partie), au lieu du seul délai.
 */
export function playerWindowTimeoutHints(input: {
  foreign: readonly { pid: number; title: string }[];
  pinupBefore: readonly number[];
  /** Fenêtres visibles du processus de VPX au moment du délai : ce que Cyber Pinball a vu sans la reconnaître. */
  visible?: readonly { title: string; className?: string }[];
}): string[] {
  const hints: string[] = [];
  if (input.visible?.length) hints.push(t('fenêtres visibles de VPX non reconnues : {list}', { list: input.visible.map((w) => `« ${w.title || t('sans titre')} » (${w.className || t('classe inconnue')})`).join(', ') }));
  else if (input.visible) hints.push(t('aucune fenêtre visible chez VPX'));
  if (input.foreign.length) hints.push(t('fenêtre « {title} » vue chez un autre processus ({pids})', { title: input.foreign[0]!.title, pids: [...new Set(input.foreign.map((w) => w.pid))].join(', ') }));
  if (input.pinupBefore.length) hints.push(t('PinUP Player déjà ouvert avant la partie ({pids})', { pids: input.pinupBefore.join(', ') }));
  return hints;
}
