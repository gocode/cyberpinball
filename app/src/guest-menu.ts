// Menu système > Communauté > « Profils de la borne » > « Mode invité » : pour une soirée ou les enfants. L'écran dit ce que
// l'invité peut faire, comment en sortir (profils allumés : Retour, puis son profil dans « Qui joue ? » ; éteints :
// la combinaison qui déverrouille, que ni le menu ni la partie ne montrent) et ce qui reste fermé ; Start l'active, et le menu des tables
// s'ouvre aussitôt, verrouillé (guestmode.ts). « Tables proposées » peut le restreindre à une
// collection (les favoris, un fabricant…) : les MagnaSave n'en changent plus, et la collection
// d'avant revient au déverrouillage.

import { GUEST_UNLOCK_MS, guestUnlockHands, t, tn, type CabinetButtons, type GuestExit, type GuestMode } from '@cyberpinball/core';
import type { Built, ProvidedSystemItem } from './library';
import type { Action, Section } from './library-types';

export interface GuestMenuHost {
  library: {
    openCustom(build: () => Built, at?: number): void;
    openSystem(): void;
    leave(): void;
  };
  guest: Pick<GuestMode, 'active' | 'set' | 'remindExit'>;
  /** Collections non vides, que l'invité peut se voir imposer (collections.ts), et l'active. */
  collections(): { choices: { id: string; label: string; count: number }[]; active: string };
  /** Boutons de la borne en vigueur : la combinaison les nomme. */
  buttons(): CabinetButtons | undefined;
  /** Profils allumés : la sortie par « Qui joue ? » ; undefined : la combinaison. */
  exitByProfile(): GuestExit | undefined;
  /** Les sorties laissées à l'invité (quitter, redémarrer, éteindre) : réglées par le profil principal (guest-exits.ts). */
  exits(): Action[];
}

export function createGuestMenu(host: GuestMenuHost): ProvidedSystemItem {
  /** Collection imposée à l'invité ; undefined : toutes, au choix des MagnaSave. */
  let only: string | undefined;

  /** Comment sortir du mode invité, sur cette borne. */
  function exitSection(): Section {
    const exit = host.exitByProfile();
    if (exit)
      return {
        title: t('Pour sortir'),
        rows: [
          { icon: 'back', text: t('Retour, depuis l’écran des tables'), detail: t('« Qui joue ? » s’ouvre.') },
          {
            icon: exit.pin ? 'lock' : 'unlock',
            text: t('Choisis ton profil'),
            detail: exit.pin ? t('Le profil principal demande son PIN.') : t('Sans PIN, l’invité peut le choisir aussi. Le PIN se règle dans Ma borne > Contrôle parental.'),
          },
        ],
      };
    const hands = guestUnlockHands(host.buttons());
    const seconds = GUEST_UNLOCK_MS / 1000;
    return {
      title: t('Pour déverrouiller'),
      rows: [
        { text: t('Main gauche'), detail: hands.left },
        { text: t('Main droite'), detail: hands.right },
        {
          icon: 'lock',
          text: tn(seconds, 'Maintenir les quatre boutons pendant {n} seconde', 'Maintenir les quatre boutons pendant {n} secondes'),
          detail: t('Depuis le front-end, hors partie : l’anneau du cadenas se remplit.'),
        },
      ],
    };
  }

  function open(): void {
    const { active } = host.collections();
    // Par défaut, ce que montre déjà la roue : Favoris si on y est, sinon toutes.
    only = active === 'all' ? undefined : active;
    host.library.openCustom(() => {
      const back = () => host.library.openSystem();
      const { choices } = host.collections();
      const chosen = choices.find((c) => c.id === only);
      if (!chosen) only = undefined;
      // Start passe au choix suivant : toutes (MagnaSave libres), puis chaque collection non vide.
      const ring: (string | undefined)[] = [undefined, ...choices.filter((c) => c.id !== 'all').map((c) => c.id)];
      const next = () => {
        only = ring[(ring.indexOf(only) + 1) % ring.length];
      };
      return {
        heading: t('Mode invité'),
        icon: 'guest',
        lead: t('Pour une soirée ou les enfants : choisir une table, jouer, lire le prospectus, les règles et les commandes. Le verrouillage reste actif après un redémarrage.'),
        sections: [
          { rows: [{ icon: 'unlock', text: t('Désactivé · menu complet accessible'), tone: 'info' }] },
          exitSection(),
          {
            title: t('Fermé en mode invité'),
            rows: [
              { icon: 'lock', text: t('Menu système, réglages de VPX, Bureau Windows, fichiers glissés') },
              { icon: 'lock', text: t('Dans la fiche : modifier, médias, fichiers, réglages, diagnostic, supprimer') },
            ],
          },
        ],
        actions: [
          {
            label: chosen ? t('Tables proposées : {collection} ({n})', { collection: chosen.label, n: chosen.count }) : t('Tables proposées : toutes'),
            detail: chosen ? t('Valider : choix suivant · les MagnaSave ne changent pas de collection') : t('Valider : choix suivant · les MagnaSave passent d’une collection à l’autre'),
            icon: chosen ? 'star' : 'tables',
            key: 'guest-collection',
            run: next,
          },
          {
            label: t('Activer le mode invité'),
            detail: chosen ? t('Ouvre l’écran des tables, verrouillé sur « {collection} »', { collection: chosen.label }) : t('Ouvre l’écran des tables, verrouillé'),
            icon: 'lock',
            tone: 'ok',
            run: () => {
              host.library.leave();
              host.guest.set(true, only);
              host.guest.remindExit();
              if (only) console.log(`Mode invité : limité à la collection ${only}.`); // i18n-ignore : journal
            },
          },
          // Quitter, redémarrer, éteindre : ce que l'invité garde (par Retour), au choix du profil principal.
          ...host.exits(),
          { label: t('Retour'), icon: 'back', run: back },
        ],
        back,
      };
    });
  }

  return {
    get detail() {
      return t('Pour une soirée ou les enfants : on joue, rien d’autre');
    },
    run: open,
  };
}
