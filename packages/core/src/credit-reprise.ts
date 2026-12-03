// Rangement des monnayeurs dans cabinet.json, qui garde les touches par bouton.
//
// 1. Jusqu'au 30/11/2026 : « Crédit » (credit) envoyait Credit1 de VPX (AddCreditKey, la touche 5 de
//    VPX et de PinUP Popper) et « Crédit 2 » (credit2) envoyait Credit2.
// 2. Du 30/11 (0.2.5-essai.44) à la 0.2.6-essai.17 : l'inverse, « 1 crédit » sur Credit2 et
//    « 1/2 crédit » sur Credit1. Une erreur : beaucoup de tables (originales surtout) n'écoutent
//    qu'AddCreditKey, et sur les ROM Credit2 est un autre monnayeur, au tarif de la table (plusieurs
//    crédits, ou aucun). Une borne qui n'avait que ce bouton ne prenait plus la pièce (YZ2Z-DTN5, 02/12).
// 3. Depuis : retour au rangement 1, pour de bon. Le monnayeur principal envoie Credit1.
//
// La reprise se fait une seule fois (CabinetSet.coinLayout). Du rangement 2 au 3, la touche qui
// envoyait Credit1 le garde et devient le monnayeur principal ; une borne qui n'avait que « 1 crédit »
// (Credit2) le voit passer sur Credit1, la pièce que toutes les tables lisent.

import type { CabinetSet } from './configurations';
import type { CabinetButtons } from './model';

/** Publication de la première version où « Crédit » envoyait Credit2 (rangement 2). */
export const COINS_CHANGED_AT = Date.parse('2026-11-30T17:34:00Z');

/** Rangement 2 : « 1 crédit » sur Credit2, « 1/2 crédit » sur Credit1. */
const LAYOUT_CREDIT2 = 2;

/** Rangement actuel : le monnayeur principal (credit) envoie Credit1, le deuxième (credit2) Credit2. */
export const COIN_LAYOUT = 3;

/** Enregistré par une version d'avant le rangement 2, d'après sa date. */
export function savedBeforeCoinChange(at: string | undefined): boolean {
  return at !== undefined && Date.parse(at) < COINS_CHANGED_AT;
}

function swapCoins(buttons: CabinetButtons): CabinetButtons {
  const { credit, credit2, ...others } = buttons;
  return { ...others, ...(credit2 !== undefined && { credit: credit2 }), ...(credit !== undefined && { credit2: credit }) };
}

/**
 * Rangement 1 → 2 (la reprise du 02/12) : le relevé d'une borne qui existait avant le rangement 2,
 * enregistré à `savedAt`. Réenregistré depuis, un relevé sans « 1 crédit » mais avec « 1/2 crédit »
 * restait tel quel : le joueur y avait rangé sa pièce pour retrouver celle d'avant.
 */
function toLayoutCredit2(buttons: CabinetButtons, savedAt: string | undefined): CabinetButtons {
  if (buttons.credit === undefined && (buttons.credit2 === undefined || !savedBeforeCoinChange(savedAt))) return buttons;
  return swapCoins(buttons);
}

/**
 * Rangement 2 → actuel. Avec un « 1/2 crédit » (Credit1), sa touche redevient le monnayeur principal
 * et celle de « 1 crédit » le deuxième : chaque touche garde sa pièce. Sans lui, « 1 crédit » reste le
 * monnayeur principal et envoie désormais Credit1.
 */
export function coinButtonsFromLayoutCredit2(buttons: CabinetButtons): CabinetButtons {
  return buttons.credit2 !== undefined ? swapCoins(buttons) : buttons;
}

/**
 * Le relevé gardé à part (boutons-precedents.json) au rangement actuel. `layout` : celui qu'il porte
 * (absent : version d'avant le marquage) ; `carried` : la borne a eu la reprise 1 → 2.
 */
export function carryCoinButtons(buttons: CabinetButtons, savedAt: string | undefined, layout: number | undefined, carried: boolean): CabinetButtons {
  if (layout === COIN_LAYOUT) return buttons;
  const layout2 = layout === LAYOUT_CREDIT2 || !(savedBeforeCoinChange(savedAt) || carried) ? buttons : toLayoutCredit2(buttons, savedAt);
  return coinButtonsFromLayoutCredit2(layout2);
}

/**
 * Reprend les configurations (corbeille comprise) d'un cabinet.json d'un rangement d'avant. Sans
 * marque, la borne existait avant le rangement 2 quand ses données (`installedAt`, création de leur
 * dossier) ou l'une de ses configurations sont plus anciennes ; sinon elle a été réglée au rangement 2.
 * Rend l'ensemble reçu s'il est déjà au rangement actuel.
 */
export function carryCoins(set: CabinetSet, installedAt?: number): CabinetSet {
  if (set.coinLayout === COIN_LAYOUT) return set;
  let layout2 = set;
  if (set.coinLayout !== LAYOUT_CREDIT2) {
    const existed =
      (installedAt !== undefined && installedAt < COINS_CHANGED_AT) || [...set.configurations, ...(set.trash ?? [])].some((c) => savedBeforeCoinChange(c.updatedAt));
    if (existed) {
      const carry = <C extends { buttons?: CabinetButtons; updatedAt?: string }>(c: C): C => (c.buttons ? { ...c, buttons: toLayoutCredit2(c.buttons, c.updatedAt) } : c);
      layout2 = { ...set, coinsCarried: true, configurations: set.configurations.map(carry), ...(set.trash && { trash: set.trash.map(carry) }) };
    }
  }
  const step = <C extends { buttons?: CabinetButtons }>(c: C): C => (c.buttons ? { ...c, buttons: coinButtonsFromLayoutCredit2(c.buttons) } : c);
  return {
    ...layout2,
    coinLayout: COIN_LAYOUT,
    configurations: layout2.configurations.map(step),
    ...(layout2.trash && { trash: layout2.trash.map(step) }),
  };
}
