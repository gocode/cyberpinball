// Menu système > Tables > Roue : tous les réglages de la roue des tables au même endroit
// (demande du 12/11/2026 : « réunir dans un même menu toutes les options de la roue »).
// Présentation (une des quatre roues, ou la liste), ordre des tables, table au démarrage, ce que
// fait Start, logos animés (la table choisie seule, ou tous), couleur de chaque table, médaillons
// (ordre et affichage, wheel-medallions-menu.ts). Ils étaient dans « Médias, son et attente », qui garde le son, l'attente et le DMD.
// Tout se règle aux boutons : Start change un choix ou ouvre la liste des valeurs, Exit revient.
// Les réglages s'appliquent tout de suite et sont gardés dans <données>\medias.json.

import {
  MENU_LAYOUT_LABELS,
  MENU_LAYOUTS,
  START_TABLE_LABELS,
  START_TABLES,
  TABLE_ORDER_LABELS,
  TABLE_ORDERS,
  WHEEL_MOTION_LABELS,
  WHEEL_SCORES,
  WHEEL_SCORES_LABELS,
  WHEEL_START_LABELS,
  t,
  type MenuLayout,
  type MenuMediaSettings,
  type StartTable,
  type TableOrder,
  type WheelScores,
} from '@cyberpinball/core';
import type { Action, Built, ProvidedSystemItem } from './library';
import { opening } from './system-index';
import { createWheelMedallionsMenu, medallionsSummary, type WheelMedallionsHost } from './wheel-medallions-menu';

export interface WheelSettingsHost {
  library: {
    openCustom(build: () => Built, at?: number): void;
    openSystem(): void;
  };
  settings(): MenuMediaSettings;
  /** Enregistre et applique (état renvoyé aux fenêtres). */
  save(next: MenuMediaSettings): void;
  /** Boutons de la borne et médaillons retirés pour un moment (« Médaillons de la roue »). */
  keys: WheelMedallionsHost['keys'];
  blocked: WheelMedallionsHost['blocked'];
  /** Les boutons des réglages rapides de la roue (« les deux MagnaSave »), dits en tête de l'écran. */
  chordPhrase?: () => string;
}

const heading = () => t('Roue');

export const ORDER_DETAILS: Record<TableOrder, string> = {
  get title() {
    return t('De A à Z, comme les noms des tables');
  },
  get recent() {
    return t('La dernière table lancée en tête, les tables jamais jouées à la fin');
  },
  get played() {
    return t('Les tables lancées le plus souvent en tête, les tables jamais jouées à la fin');
  },
  get year() {
    return t('Des plus anciennes aux plus récentes ; année inconnue à la fin');
  },
  get manufacturer() {
    return t('Regroupées par fabricant (Bally, Stern, Williams…), puis par année');
  },
  get shuffle() {
    return t('Un ordre tiré au hasard à chaque démarrage de la borne, gardé jusqu’au suivant');
  },
};

export const START_DETAILS: Record<StartTable, string> = {
  get first() {
    return t('La première table dans l’ordre choisi');
  },
  get random() {
    return t('Une table tirée au hasard : la borne ne s’ouvre pas toujours sur la même');
  },
  get last() {
    return t('La dernière table lancée, pour reprendre où l’on s’était arrêté');
  },
};

export const LAYOUT_DETAILS: Record<MenuLayout, string> = {
  get medaillons() {
    return t('Médaillons sur un bandeau de verre éclairé au néon, la table choisie au centre dans un anneau vert');
  },
  get bandeau() {
    return t('Cinq médaillons sur une lame de verre droite bordée de néon, le titre dessous');
  },
  get minimal() {
    return t('Cinq médaillons sur un simple filet lumineux : la table reste dégagée');
  },
  get arche() {
    return t('Cinq médaillons le long d’une arche de métal et de verre, comme un fronton');
  },
  get list() {
    return t('Titres des tables les uns sous les autres, la table choisie au milieu');
  },
};

export const SCORES_DETAILS: Record<WheelScores, string> = {
  get window() {
    return t('Trois tuiles au-dessus de la roue : ton record, celui de la borne et celui du monde, avec ta place et le joueur à battre');
  },
  get full() {
    return t('Les trois records, puis le score à battre pour gagner une place dans le monde, dans ton pays et sur la borne');
  },
  get band() {
    return t('Une seule ligne compacte au-dessus de la roue : ton record, celui de la borne, celui du monde');
  },
  get off() {
    return t('Aucun score sur la roue');
  },
};

/**
 * Ce que fait la valeur actuelle des réglages à deux valeurs, et ce que Valider en ferait : l'écran
 * Roue et les réglages rapides (wheel-quick.ts) disent la même chose, et Valider y bascule pareil.
 */
export const wheelStartDetail = (v: MenuMediaSettings) =>
  v.wheelStart === 'play'
    ? t('Valider lance la table choisie ; sa fiche s’ouvre à Valider maintenu, ou F6 d’un clavier (Valider : ouvrir plutôt la fiche)')
    : t('Valider ouvre la fiche de la table (Jouer, Prospectus…), un second Valider la lance (Valider : jouer directement)');
export const wheelMotionDetail = (v: MenuMediaSettings) =>
  v.wheelMotion === 'selected'
    ? t('Seul le logo de la table choisie s’anime ; les autres restent fixes, sur leur première image (Valider : animer tous les logos)')
    : t('Chaque logo animé de la roue joue son animation, même loin du centre (Valider : seulement la table choisie)');
export const tableColorDetail = (v: MenuMediaSettings) =>
  v.tableColor
    ? t('La lumière du bandeau de la roue, le halo des cadres et le fond des affichages par défaut prennent la couleur du fronton de la table ; la table choisie reste en vert (Valider : couper)')
    : t('Le front-end garde la sarcelle de Cyber Pinball pour toutes les tables (Valider : la couleur de chaque table)');
export const medallionsDetail = () =>
  t('L’ordre du Juke-box, des Applications, des Jeux, de la Communauté, de l’Arène et des Collections dans la roue, et ceux qu’on masque (Valider : ranger)');

/** Libellé d'une présentation en tête de ligne : « roue Médaillons » devient « Roue Médaillons ». */
export const capitalized = (text: string) => text.charAt(0).toLocaleUpperCase() + text.slice(1);

/**
 * Lignes de l'écran, dans l'ordre : un sous-écran revient sur sa ligne par son rang, tiré
 * d'ici (une ligne ajoutée ne décale pas les retours).
 */
export const WHEEL_SETTINGS_ROWS = ['menuLayout', 'tableOrder', 'startTable', 'wheelStart', 'wheelMotion', 'wheelScores', 'tableColor', 'medallions'] as const;
type Row = (typeof WHEEL_SETTINGS_ROWS)[number];
const row = (key: Row) => WHEEL_SETTINGS_ROWS.indexOf(key);

export interface WheelSettings extends ProvidedSystemItem {
  /** Ouvre « Médaillons de la roue » seul ; son Retour mène à `back` (les réglages rapides, wheel-quick.ts). */
  openMedallions(back: () => void): void;
}

export function createWheelSettings(host: WheelSettingsHost): WheelSettings {
  const s = () => host.settings();
  const set = (patch: Partial<MenuMediaSettings>) => host.save({ ...s(), ...patch });
  const medallions = createWheelMedallionsMenu({
    openCustom: (build, at) => host.library.openCustom(build, at),
    settings: s,
    save: (next) => host.save(next),
    keys: () => host.keys(),
    blocked: (m) => host.blocked(m),
  });

  // Les sous-écrans, chacun déclaré par la ligne qui l'ouvre (opening) : la recherche du Menu système les parcourt.
  const openCustom = (build: () => Built, at?: number) => host.library.openCustom(build, at);
  const medallionsBack = () => open(row('medallions'));

  function actions(): Action[] {
    const v = s();
    const rows: Record<Row, Action> = {
      menuLayout: {
        label: t('Présentation des tables : {layout}', { layout: MENU_LAYOUT_LABELS[v.menuLayout] }),
        detail: t('{detail} (Valider : choisir)', { detail: LAYOUT_DETAILS[v.menuLayout] }),
        icon: 'layout-menu',
        ...opening(openCustom, layoutScreen, () => Math.max(0, MENU_LAYOUTS.indexOf(s().menuLayout))),
      },
      tableOrder: {
        label: t('Ordre des tables : {order}', { order: TABLE_ORDER_LABELS[v.tableOrder] }),
        detail: t('{detail} (Valider : choisir)', { detail: ORDER_DETAILS[v.tableOrder] }),
        icon: 'sort',
        ...opening(openCustom, orderScreen, () => Math.max(0, TABLE_ORDERS.indexOf(s().tableOrder))),
      },
      startTable: {
        label: t('Table au démarrage : {start}', { start: START_TABLE_LABELS[v.startTable] }),
        detail: t('{detail} (Valider : changer)', { detail: START_DETAILS[v.startTable] }),
        icon: 'pin',
        run: () => set({ startTable: START_TABLES[(START_TABLES.indexOf(v.startTable) + 1) % START_TABLES.length]! }),
      },
      wheelStart: {
        label: t('Valider sur la roue : {start}', { start: WHEEL_START_LABELS[v.wheelStart] }),
        detail: wheelStartDetail(v),
        icon: 'start',
        run: () => set({ wheelStart: v.wheelStart === 'play' ? 'sheet' : 'play' }),
      },
      // Logos animés (APNG, GIF, WebP) : les voisins figés sur leur première image, ou tous animés.
      wheelMotion: {
        label: t('Logos animés : {motion}', { motion: WHEEL_MOTION_LABELS[v.wheelMotion] }),
        detail: wheelMotionDetail(v),
        icon: 'sparkle',
        run: () => set({ wheelMotion: v.wheelMotion === 'selected' ? 'all' : 'selected' }),
      },
      // Les scores de la table centrée : fenêtre, complet, bande ou masqués (wheel-scores.ts).
      wheelScores: {
        label: t('Scores de la table : {scores}', { scores: WHEEL_SCORES_LABELS[v.wheelScores] }),
        detail: t('{detail} (Valider : choisir)', { detail: SCORES_DETAILS[v.wheelScores] }),
        icon: 'trophy',
        ...opening(openCustom, scoresScreen, () => Math.max(0, WHEEL_SCORES.indexOf(s().wheelScores))),
      },
      tableColor: {
        label: v.tableColor ? t('Couleur de chaque table dans le front-end : affichée') : t('Couleur de chaque table dans le front-end : coupée'),
        detail: tableColorDetail(v),
        icon: 'bulb',
        run: () => set({ tableColor: !v.tableColor }),
      },
      medallions: {
        label: t('Médaillons de la roue : {summary}', { summary: medallionsSummary(v) }),
        detail: medallionsDetail(),
        icon: 'move-right',
        ...opening(openCustom, medallions.screen(medallionsBack)),
      },
    };
    return WHEEL_SETTINGS_ROWS.map((key) => rows[key]);
  }

  function build(): Built {
    return {
      heading: heading(),
      icon: 'wheel',
      lead: [
        t('Comment la roue présente les tables. Chaque choix s’applique aussitôt ; les collections qu’elle montre se règlent dans « Collections ».'),
        // Le geste des réglages rapides, avec les boutons de cette borne (wheel-quick.ts).
        ...(host.chordPhrase ? [t('Sur la roue, {chord} appuyés ensemble un court instant ouvrent ces réglages par-dessus la roue.', { chord: host.chordPhrase() })] : []),
      ].join(' '),
      sections: [],
      actions: [...actions(), { label: t('Retour'), icon: 'back', run: () => host.library.openSystem() }],
      back: () => host.library.openSystem(),
    };
  }

  function open(at = 0): void {
    host.library.openCustom(build, at);
  }

  function layoutScreen(): Built {
    return {
      heading: t('Présentation des tables'),
      icon: 'layout-menu',
      lead: t('Comment les tables défilent dans le front-end. Les roues font glisser les logos d’une place à l’autre ; la liste montre les titres.'),
      sections: [],
      actions: [
        ...MENU_LAYOUTS.map((layout) => ({
          label: capitalized(MENU_LAYOUT_LABELS[layout]),
          detail: layout === s().menuLayout ? t('{detail} · choix actuel', { detail: LAYOUT_DETAILS[layout] }) : LAYOUT_DETAILS[layout],
          tone: layout === s().menuLayout ? ('ok' as const) : undefined,
          run: () => {
            set({ menuLayout: layout });
            open(row('menuLayout'));
          },
        })),
        { label: t('Retour'), run: () => open(row('menuLayout')) },
      ],
      back: () => open(row('menuLayout')),
    };
  }

  function scoresScreen(): Built {
    const back = row('wheelScores');
    return {
      heading: t('Scores de la table'),
      icon: 'trophy',
      lead: t('Ce que la roue montre des scores de la table choisie, un instant après que la roue s’arrête. Rien n’apparaît pendant un défilement rapide ni au chargement.'),
      sections: [],
      actions: [
        ...WHEEL_SCORES.map((mode) => ({
          label: capitalized(WHEEL_SCORES_LABELS[mode]),
          detail: mode === s().wheelScores ? t('{detail} · choix actuel', { detail: SCORES_DETAILS[mode] }) : SCORES_DETAILS[mode],
          tone: mode === s().wheelScores ? ('ok' as const) : undefined,
          run: () => {
            set({ wheelScores: mode });
            open(back);
          },
        })),
        { label: t('Retour'), run: () => open(back) },
      ],
      back: () => open(back),
    };
  }

  function orderScreen(): Built {
    const back = row('tableOrder');
    return {
      heading: t('Ordre des tables'),
      icon: 'sort',
      lead: t('Comment les médaillons se suivent dans la roue, et les titres dans la liste. La table choisie reste la même quand l’ordre change.'),
      sections: [],
      actions: [
        ...TABLE_ORDERS.map((order) => ({
          label: capitalized(TABLE_ORDER_LABELS[order]),
          detail: order === s().tableOrder ? t('{detail} · choix actuel', { detail: ORDER_DETAILS[order] }) : ORDER_DETAILS[order],
          tone: order === s().tableOrder ? ('ok' as const) : undefined,
          run: () => {
            set({ tableOrder: order });
            open(back);
          },
        })),
        { label: t('Retour'), run: () => open(back) },
      ],
      back: () => open(back),
    };
  }

  return {
    get detail() {
      const v = s();
      return t('{layout} · ordre : {order} · logos animés : {motion} · scores : {scores}', {
        layout: capitalized(MENU_LAYOUT_LABELS[v.menuLayout]),
        order: TABLE_ORDER_LABELS[v.tableOrder],
        motion: WHEEL_MOTION_LABELS[v.wheelMotion],
        scores: WHEEL_SCORES_LABELS[v.wheelScores],
      });
    },
    screen: build,
    run: () => open(),
    openMedallions: (back) => host.library.openCustom(medallions.screen(back)),
  };
}
