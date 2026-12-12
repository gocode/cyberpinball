// Écrans branchés sans rôle dans la borne (demande de joueurs sur PC, 12/12/2026 : se servir de Cyber
// Pinball sans lui donner les écrans supplémentaires). Réglage de chaque configuration
// (Cabinet.unusedScreens) : noirs, comme depuis toujours, ou laissés à Windows. Un écran laissé à
// Windows n'a ni fond noir ni barre des tâches masquée (app/src/screen-guard.ts), partie comprise.
// Ici, rien que du calcul : quels écrans sont concernés, et ce que l'assistant et le menu en disent.

import { describeDisplay } from './fingerprint';
import { formatList, t, tn } from './i18n';
import { matchScreens } from './match';
import type { Cabinet, ObservedDisplay } from './model';
import { displayOf, type CoverRect } from './screencover';

/** Ce que deviennent les écrans sans rôle : noirs, ou laissés à Windows. */
export type UnusedScreens = 'black' | 'windows';

export const UNUSED_SCREENS: readonly UnusedScreens[] = ['black', 'windows'];

type ScreensModel = Pick<Cabinet, 'screens' | 'roles' | 'unusedScreens'>;

/** Choix en vigueur : noir tant que le joueur n'a rien dit. */
export function unusedScreensOf(cabinet: Pick<Cabinet, 'unusedScreens'> | undefined): UnusedScreens {
  return cabinet?.unusedScreens === 'windows' ? 'windows' : 'black';
}

/** Écrans branchés auxquels aucun rôle de la borne n'est donné, dans l'ordre de Windows. */
export function screensWithoutRole(cabinet: Pick<Cabinet, 'screens' | 'roles'>, observed: ObservedDisplay[]): ObservedDisplay[] {
  const { matched } = matchScreens(cabinet.screens, observed);
  const taken = new Set(Object.values(cabinet.roles).map((fingerprint) => matched.get(fingerprint)));
  return observed.filter((d) => !taken.has(d));
}

/**
 * Écrans à laisser à Windows maintenant. Aucun tant que l'écran du playfield n'est pas reconnu : les
 * rôles ne sont alors pas sûrs, et un écran de la borne montrerait le bureau.
 */
export function screensLeftToWindows(cabinet: ScreensModel | undefined, observed: ObservedDisplay[]): ObservedDisplay[] {
  if (!cabinet || unusedScreensOf(cabinet) !== 'windows') return [];
  const playfield = cabinet.roles.playfield;
  if (!playfield || !matchScreens(cabinet.screens, observed).matched.has(playfield)) return [];
  return screensWithoutRole(cabinet, observed);
}

/**
 * `rect` (un écran, ou une barre des tâches) est-il sur un écran laissé à Windows ? L'écran est celui
 * qu'il recouvre le plus : Electron arrondit parfois d'un pixel à côté des mesures de Windows.
 */
export function onScreenLeft(rect: CoverRect, screens: { all: CoverRect[]; left: ReadonlySet<CoverRect> }): boolean {
  const own = screens.left.size ? displayOf(rect, screens.all) : undefined;
  return own !== undefined && screens.left.has(own);
}

/** Réponse courte : le choix, dans la liste de l'assistant et le menu. */
export function unusedScreensLabel(choice: UnusedScreens): string {
  return choice === 'windows' ? t('Laisser à Windows') : t('Noir');
}

/** Ce que fait ce choix. */
export function unusedScreensDetail(choice: UnusedScreens): string {
  return choice === 'windows'
    ? t('Le bureau, tes fenêtres et la barre des tâches y restent, même pendant une partie')
    : t('Un fond noir cache le bureau Windows tant que Cyber Pinball est ouvert');
}

/** « Écran sans rôle : laissé à Windows », au récapitulatif de l'assistant ; `count` écrans concernés. */
export function unusedScreensLine(choice: UnusedScreens, count: number): string {
  return choice === 'windows'
    ? tn(count, 'Écran sans rôle : laissé à Windows', '{n} écrans sans rôle : laissés à Windows')
    : tn(count, 'Écran sans rôle : noir', '{n} écrans sans rôle : noirs');
}

/** Ligne du menu : le choix et les écrans concernés, ou qu'il n'y en a pas pour l'instant. */
export function unusedScreensSummary(cabinet: ScreensModel, observed: ObservedDisplay[]): string {
  const label = unusedScreensLabel(unusedScreensOf(cabinet));
  const screens = screensWithoutRole(cabinet, observed);
  return screens.length ? `${label} · ${formatList(screens.map(describeDisplay))}` : t('{choice} · tous les écrans branchés ont un rôle', { choice: label });
}

/** La borne avec ce choix ; noir : le champ disparaît, comme dans les modèles d'avant. */
export function withUnusedScreens<C extends Pick<Cabinet, 'unusedScreens'>>(cabinet: C, choice: UnusedScreens): C {
  const next = { ...cabinet };
  if (choice === 'windows') next.unusedScreens = choice;
  else delete next.unusedScreens;
  return next;
}
