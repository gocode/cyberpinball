// Reprise des monnayeurs réglés avant le « crédit plein » (0.2.5-essai.44). Jusque-là, le bouton
// « Crédit » (credit, « 1 crédit » aujourd'hui) envoyait Credit1 de VPX (AddCreditKey) et « Crédit 2 »
// (credit2, « 1/2 crédit ») envoyait Credit2 ; depuis, c'est
// l'inverse. cabinet.json garde les touches par bouton : sans reprise, une borne déjà réglée envoyait
// l'autre pièce sans que le joueur ait rien changé (des tables n'écoutent qu'AddCreditKey).
//
// La reprise range chaque touche sous le bouton qui envoie la pièce qu'elle envoyait : le menu et les
// bornes neuves ne changent pas. Elle se fait une seule fois (CabinetSet.coinLayout).

import type { CabinetSet } from './configurations';
import type { CabinetButtons } from './model';

/** Publication de la première version où « Crédit » envoie Credit2. */
export const COINS_CHANGED_AT = Date.parse('2026-11-30T17:34:00Z');

/** Rangement actuel des monnayeurs : « 1 crédit » envoie Credit2, « 1/2 crédit » envoie Credit1. */
export const COIN_LAYOUT = 2;

/** Enregistré par une version d'avant le changement, d'après sa date. */
export function savedBeforeCoinChange(at: string | undefined): boolean {
  return at !== undefined && Date.parse(at) < COINS_CHANGED_AT;
}

function swapCoins(buttons: CabinetButtons): CabinetButtons {
  const { credit, credit2, ...others } = buttons;
  return { ...others, ...(credit2 !== undefined && { credit: credit2 }), ...(credit !== undefined && { credit2: credit }) };
}

/**
 * Le relevé d'une borne qui existait avant le changement, enregistré à `savedAt`. Réenregistré depuis,
 * un relevé sans « 1 crédit » mais avec « 1/2 crédit » reste tel quel : le joueur y a rangé sa pièce dans
 * le menu actuel, pour retrouver celle d'avant.
 */
export function carryCoinButtons(buttons: CabinetButtons, savedAt: string | undefined): CabinetButtons {
  if (buttons.credit === undefined && (buttons.credit2 === undefined || !savedBeforeCoinChange(savedAt))) return buttons;
  return swapCoins(buttons);
}

/**
 * Reprend les configurations (corbeille comprise) d'un cabinet.json écrit par une version qui ne
 * marquait pas le rangement des monnayeurs. La borne existait avant le changement quand ses données
 * (`installedAt`, création de leur dossier) ou l'une de ses configurations sont plus anciennes ; sinon
 * elle a été réglée avec le menu actuel, et rien ne bouge. Rend l'ensemble reçu s'il est déjà marqué.
 */
export function carryCoins(set: CabinetSet, installedAt?: number): CabinetSet {
  if (set.coinLayout === COIN_LAYOUT) return set;
  const existed =
    (installedAt !== undefined && installedAt < COINS_CHANGED_AT) || [...set.configurations, ...(set.trash ?? [])].some((c) => savedBeforeCoinChange(c.updatedAt));
  if (!existed) return { ...set, coinLayout: COIN_LAYOUT };
  const carry = <C extends { buttons?: CabinetButtons; updatedAt?: string }>(c: C): C => (c.buttons ? { ...c, buttons: carryCoinButtons(c.buttons, c.updatedAt) } : c);
  return {
    ...set,
    coinLayout: COIN_LAYOUT,
    coinsCarried: true,
    configurations: set.configurations.map(carry),
    ...(set.trash && { trash: set.trash.map(carry) }),
  };
}

/** Pièce de VPX qu'envoie le bouton « Crédit » des manettes du casque : celle d'avant sur une borne reprise. */
export function headsetCoin(set: CabinetSet | undefined): 'Credit1' | 'Credit2' {
  return set?.coinsCarried ? 'Credit1' : 'Credit2';
}
