// Menu système > Tables > Roue > Médaillons de la roue (05/12/2026) : l'ordre des médaillons qui ne
// sont pas des tables, et ceux qu'on masque, au même endroit. Valider prend un médaillon, les
// flippers le déplacent (sous le dernier affiché, il passe dans les masqués), Valider le pose,
// Retour annule. Chaque déplacement s'applique aussitôt à la roue (wheelmedallions.ts).

import { MEDALLION_SETTING, medallionShelves, moveMedallion, t, tn, type IconName, type Medallion, type MenuMediaSettings } from '@cyberpinball/core';
import type { Input } from 'electron';
import type { Action, Built, Row } from './library';

export interface WheelMedallionsHost {
  openCustom(build: () => Built, at?: number): void;
  settings(): MenuMediaSettings;
  /** Enregistre et applique (état renvoyé aux fenêtres). */
  save(next: MenuMediaSettings): void;
  /** Boutons de la borne : flippers et Valider. */
  keys(): { previous: readonly string[]; next: readonly string[]; confirm: readonly string[] };
  /** Pourquoi un médaillon affiché ne se voit pas en ce moment (jeu local) ; sinon rien. */
  blocked(medallion: Medallion): string | undefined;
}

const ICONS: Record<Medallion, IconName> = { jukebox: 'jukebox', applications: 'layout', games: 'gamepad', community: 'friends', arena: 'trophy', catalogue: 'toolbox', collections: 'star' };

export function medallionName(medallion: Medallion): string {
  const names: Record<Medallion, () => string> = {
    jukebox: () => t('Juke-box'),
    applications: () => t('Applications'),
    games: () => t('Jeux'),
    community: () => t('Communauté'),
    arena: () => t('Arène'),
    catalogue: () => t('Catalogue'),
    collections: () => t('Collections'),
  };
  return names[medallion]();
}

/** Ce que dit la ligne « Médaillons de la roue » de l'écran Roue : combien sont affichés. */
export function medallionsSummary(settings: MenuMediaSettings): string {
  const n = medallionShelves(settings).shown.length;
  return n ? tn(n, '{n} affiché', '{n} affichés') : t('tous masqués');
}

export function createWheelMedallionsMenu(host: WheelMedallionsHost) {
  /** Les deux listes : « Sur la roue » (numérotée, dans son ordre) puis « Masqués ». */
  function sections(taken?: Medallion): Built['sections'] {
    const { shown, hidden } = medallionShelves(host.settings());
    const row = (m: Medallion, action: number, rank?: number): Row => {
      const reason = rank === undefined ? undefined : host.blocked(m);
      return {
        text: medallionName(m),
        icon: ICONS[m],
        ...(rank === undefined ? { tone: 'quiet' as const } : { aside: `${rank}` }),
        ...(reason ? { detail: reason } : {}),
        ...(taken === undefined ? { pick: true, action } : {}),
        ...(m === taken ? { current: true, badges: [t('Se déplace')] } : {}),
      };
    };
    return [
      { title: t('Sur la roue'), rows: shown.length ? shown.map((m, i) => row(m, i, i + 1)) : [{ text: t('Aucun médaillon : la roue ne montre que les tables'), tone: 'quiet' }] },
      { title: t('Masqués'), rows: hidden.length ? hidden.map((m, i) => row(m, shown.length + i)) : [{ text: t('Aucun'), tone: 'quiet' }] },
    ];
  }

  /** Rang d'un médaillon dans les actions de la liste : les affichés, puis les masqués. */
  function rankOf(medallion: Medallion): number {
    const { shown, hidden } = medallionShelves(host.settings());
    return Math.max(0, [...shown, ...hidden].indexOf(medallion));
  }

  /**
   * La construction de la liste pour ce `back`, toujours la même : la recherche du Menu système la
   * parcourt (Action.opens, system-index.ts) et l'écran se reconnaît quand on y revient.
   */
  const screens = new Map<() => void, () => Built>();
  function screen(back: () => void): () => Built {
    const known = screens.get(back);
    if (known) return known;
    const build = (): Built => {
      const { shown, hidden } = medallionShelves(host.settings());
      return {
        heading: t('Médaillons de la roue'),
        icon: 'wheel',
        lead: t('Valider : prendre un médaillon pour le déplacer ou le masquer. Ils se suivent dans cet ordre, les tables après le dernier ; la roue bouclant, le premier suit la dernière table.'),
        sections: sections(),
        actions: [
          // Prendre un médaillon ouvre l'écran du geste, rien à y chercher.
          ...[...shown, ...hidden].map((m) => ({ label: medallionName(m), key: m, icon: ICONS[m], opens: false as const, run: () => take(m, back) })),
          { label: t('Retour'), icon: 'back' as const, key: 'back', run: back },
        ],
        back,
        listStart: t('prendre'),
      };
    };
    screens.set(back, build);
    return build;
  }

  function open(back: () => void, at = 0): void {
    host.openCustom(screen(back), at);
  }

  /** Un médaillon pris : les flippers le déplacent, Valider le pose, Retour remet tout comme avant. */
  function take(medallion: Medallion, back: () => void): void {
    const start = host.settings();
    const drop = () => open(back, rankOf(medallion));
    const cancel = () => {
      // L'ordre et les affichages d'avant la prise, sans défaire un autre réglage changé entre-temps.
      const flags = Object.fromEntries(Object.values(MEDALLION_SETTING).map((key) => [key, start[key]]));
      host.save({ ...host.settings(), ...flags, medallionOrder: [...start.medallionOrder] });
      drop();
    };
    const move = (delta: -1 | 1) => {
      const patch = moveMedallion(host.settings(), medallion, delta);
      if (patch) host.save({ ...host.settings(), ...(patch as Partial<MenuMediaSettings>) });
    };
    host.openCustom(() => {
      const { shown, hidden } = medallionShelves(host.settings());
      const at = shown.indexOf(medallion);
      const quiet = (detail: string) => ({ tone: 'quiet' as const, detail });
      const up: Action = {
        label: at < 0 ? t('Remettre sur la roue') : t('Monter'),
        icon: 'move-up',
        key: 'up',
        run: () => move(-1),
        ...(at === 0 ? quiet(t('Déjà en tête')) : {}),
      };
      const down: Action = {
        label: at === shown.length - 1 ? t('Masquer') : t('Descendre'),
        icon: 'move-down',
        key: 'down',
        run: () => move(1),
        ...(hidden.includes(medallion) ? { label: t('Descendre'), ...quiet(t('Déjà masqué')) } : {}),
      };
      return {
        heading: t('Déplacer un médaillon'),
        icon: 'wheel',
        subheading: medallionName(medallion),
        lead: t('Flippers : monter ou descendre ; sous le dernier de la roue, il est masqué. Valider : poser. Retour : annuler.'),
        sections: sections(medallion),
        actions: [up, down, { label: t('Poser ici'), icon: 'check', key: 'drop', run: drop }, { label: t('Annuler'), icon: 'close', key: 'cancel', run: cancel }],
        back: cancel,
        hint: t('Flippers : déplacer · Valider : poser · Retour : annuler'),
        keys: (input: Input) => {
          if (input.type !== 'keyDown') return false;
          const k = host.keys();
          if (k.previous.includes(input.code)) return (move(-1), true);
          if (k.next.includes(input.code)) return (move(1), true);
          if (k.confirm.includes(input.code)) return (drop(), true);
          return false;
        },
      };
    }, 2);
  }

  return { open, screen };
}
