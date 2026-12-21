// Grille du fronton (packages/core/src/grillefronton.ts) : l'écran « Grille du fronton » de Menu système >
// Ma borne > DMD et LED, et ce que la fenêtre du fronton reçoit pour la dessiner (app/renderer/grille-fronton.js).
// frontend.ts ne fait que le brancher : il donne les écrans du front-end et les couleurs de la table.

import {
  FRONT_GRILLE_BACKGLASS,
  FRONT_GRILLE_BACKGLASS_LABELS,
  FRONT_GRILLE_BACK_COLORS,
  FRONT_GRILLE_BACK_COLOR_LABELS,
  FRONT_GRILLE_BACK_MATERIALS,
  FRONT_GRILLE_BACK_MATERIAL_LABELS,
  FRONT_GRILLE_LEDS,
  FRONT_GRILLE_LED_LABELS,
  FRONT_GRILLE_MATERIALS,
  FRONT_GRILLE_MATERIAL_LABELS,
  FRONT_GRILLE_SHAPES,
  FRONT_GRILLE_SHAPE_LABELS,
  backdropPalette,
  frontGrilleLayout,
  frontGrilleSummary,
  frontGrilleView,
  t,
  type FrontGrilleSettings,
  type FrontGrilleView,
  type IconName,
  type MenuMediaSettings,
  type RoleId,
  type ScreenSurface,
} from '@cyberpinball/core';
import type { Action, Built, ProvidedSystemItem } from './library';
import { opening } from './system-index';

export interface FrontGrilleHost {
  library: { openCustom(build: () => Built, at?: number): void; openSystem(): void };
  settings(): MenuMediaSettings;
  /** Enregistre et applique (état renvoyé aux fenêtres : la grille change sous les yeux du joueur). */
  save(next: MenuMediaSettings): void;
  /** Écrans du front-end, une fenêtre chacun (screenSurfaces). */
  surfaces(): readonly ScreenSurface[];
  /** Couleur mesurée de la table montrée (table-tint.ts) ; undefined : rien de mesuré. */
  tint(): { color?: string; leds?: readonly string[] } | undefined;
}

type ChoiceKey = 'shape' | 'material' | 'backMaterial' | 'backColor' | 'leds' | 'backglass';
const ROWS = ['on', 'shape', 'material', 'backMaterial', 'backColor', 'leds', 'backglass'] as const;
type RowKey = (typeof ROWS)[number];

const capitalized = (text: string) => text.charAt(0).toLocaleUpperCase() + text.slice(1);

const CHOICES: Record<ChoiceKey, { heading: () => string; icon: IconName; lead: () => string; values: readonly string[]; label: (value: string) => string }> = {
  shape: {
    heading: () => t('Forme des haut-parleurs'),
    icon: 'volume',
    lead: () => t('Deux haut-parleurs de part et d’autre du DMD, comme sur le panneau d’un vrai flipper. Panneau seul : le fond, sans haut-parleur.'),
    values: FRONT_GRILLE_SHAPES,
    label: (v) => capitalized(FRONT_GRILLE_SHAPE_LABELS[v as FrontGrilleSettings['shape']]),
  },
  material: {
    heading: () => t('Matière de la grille'),
    icon: 'volume',
    lead: () => t('La grille posée devant chaque haut-parleur, derrière son cerclage chromé. Les ouïes sont découpées dans le panneau : elles n’ont pas de grille.'),
    values: FRONT_GRILLE_MATERIALS,
    label: (v) => capitalized(FRONT_GRILLE_MATERIAL_LABELS[v as FrontGrilleSettings['material']]),
  },
  backMaterial: {
    heading: () => t('Matière du panneau'),
    icon: 'palette',
    lead: () => t('Le panneau autour des haut-parleurs et du DMD. Sa couleur se choisit à part : la matière garde son relief dans toutes les teintes.'),
    values: FRONT_GRILLE_BACK_MATERIALS,
    label: (v) => capitalized(FRONT_GRILLE_BACK_MATERIAL_LABELS[v as FrontGrilleSettings['backMaterial']]),
  },
  backColor: {
    heading: () => t('Couleur du panneau'),
    icon: 'palette',
    lead: () => t('Naturelle : la matière seule. Couleurs de la table : un dégradé discret dans les teintes de la table montrée. Les teintes restent sombres, le panneau ne s’éclaire jamais.'),
    values: FRONT_GRILLE_BACK_COLORS,
    label: (v) => capitalized(FRONT_GRILLE_BACK_COLOR_LABELS[v as FrontGrilleSettings['backColor']]),
  },
  leds: {
    heading: () => t('LED derrière la grille'),
    icon: 'bulb',
    lead: () => t('Comme sur les bornes équipées : les LED sont derrière la grille et ne se voient qu’à travers ses trous, aux couleurs de la table. Anneau : une couronne qui suit le bord du haut-parleur, quelle que soit sa forme ; matrice : toute la surface.'),
    values: FRONT_GRILLE_LEDS,
    label: (v) => capitalized(FRONT_GRILLE_LED_LABELS[v as FrontGrilleSettings['leds']]),
  },
  backglass: {
    heading: () => t('Placement du backglass'),
    icon: 'image',
    lead: () => t('Où se pose le backglass au-dessus des haut-parleurs. Plein écran : il couvre tout l’écran, son bas caché par le panneau, ou bien sans panneau, les haut-parleurs et le DMD posés dessus. En partie, un fronton B2S garde la place réglée dans B2S.'),
    values: FRONT_GRILLE_BACKGLASS,
    label: (v) => capitalized(FRONT_GRILLE_BACKGLASS_LABELS[v as FrontGrilleSettings['backglass']]),
  },
};

export function createFrontGrille(host: FrontGrilleHost) {
  const s = () => host.settings().frontGrille;
  const set = (patch: Partial<FrontGrilleSettings>) => host.save({ ...host.settings(), frontGrille: { ...s(), ...patch } });
  let back: () => void = () => host.library.openSystem();

  /** Un écran du front-end a la place de la grille. */
  const room = () => host.surfaces().some((surface) => frontGrilleLayout(surface));

  function actions(): Action[] {
    const v = s();
    const placed = room();
    const off = !v.on;
    const noGrille = v.shape === 'flat';
    const rows: Record<RowKey, Action> = {
      on: {
        label: v.on ? t('Grille du fronton : affichée') : t('Grille du fronton : masquée'),
        detail: !placed
          ? t('Aucun écran n’a la place : il faut un fronton qui porte le backglass et, dessous, le DMD en bande, avec du noir de chaque côté')
          : v.on
            ? t('Haut-parleurs dessinés de part et d’autre du DMD, dans le front-end et en partie (Valider : masquer)')
            : t('Le bas du fronton reste noir autour du DMD (Valider : afficher)'),
        tone: placed ? undefined : 'warning',
        icon: 'volume',
        run: () => set({ on: !v.on }),
      },
      shape: {
        label: t('Forme : {value}', { value: FRONT_GRILLE_SHAPE_LABELS[v.shape] }),
        ...(off ? { detail: t('Grille masquée : le choix se voit en l’affichant') } : {}),
        icon: 'volume',
        ...openChoice('shape'),
      },
      material: {
        label: t('Grille : {value}', { value: FRONT_GRILLE_MATERIAL_LABELS[v.material] }),
        ...(noGrille || v.shape === 'slots' ? { detail: t('Sans effet sur cette forme') } : {}),
        icon: 'volume',
        ...openChoice('material'),
      },
      backMaterial: { label: t('Panneau : {value}', { value: FRONT_GRILLE_BACK_MATERIAL_LABELS[v.backMaterial] }), icon: 'palette', ...openChoice('backMaterial') },
      backColor: { label: t('Couleur : {value}', { value: FRONT_GRILLE_BACK_COLOR_LABELS[v.backColor] }), icon: 'palette', ...openChoice('backColor') },
      leds: {
        label: t('LED : {value}', { value: FRONT_GRILLE_LED_LABELS[v.leds] }),
        ...(noGrille ? { detail: t('Sans effet sur cette forme') } : {}),
        icon: 'bulb',
        ...openChoice('leds'),
      },
      backglass: {
        label: t('Backglass : {value}', { value: FRONT_GRILLE_BACKGLASS_LABELS[v.backglass] }),
        icon: 'image',
        ...openChoice('backglass'),
      },
    };
    return ROWS.map((key) => rows[key]);
  }

  function build(): Built {
    return {
      heading: t('Grille du fronton'),
      icon: 'volume',
      lead: t('Sur une borne à deux écrans, le bas du fronton autour du DMD devient le panneau des haut-parleurs d’un vrai flipper. Chaque choix se voit tout de suite sur le fronton.'),
      sections: [],
      actions: [...actions(), { label: t('Retour'), icon: 'back', run: () => back() }],
      back: () => back(),
    };
  }

  function open(at = 0): void {
    host.library.openCustom(build, at);
  }

  const rowOf = (key: RowKey) => ROWS.indexOf(key);
  const openChoice = (key: ChoiceKey) => opening((screen, at) => host.library.openCustom(screen, at), choiceScreen(key), () => Math.max(0, CHOICES[key].values.indexOf(s()[key])));

  const choiceScreens = new Map<ChoiceKey, () => Built>();
  function choiceScreen(key: ChoiceKey): () => Built {
    const known = choiceScreens.get(key);
    if (known) return known;
    const c = CHOICES[key];
    const row = rowOf(key);
    const built = (): Built => ({
      heading: c.heading(),
      icon: c.icon,
      lead: c.lead(),
      sections: [],
      actions: [
        ...c.values.map((value) => ({
          label: c.label(value),
          detail: value === s()[key] ? t('choix actuel') : undefined,
          tone: value === s()[key] ? ('ok' as const) : undefined,
          run: () => {
            set({ [key]: value } as Partial<FrontGrilleSettings>);
            open(row);
          },
        })),
        { label: t('Retour'), run: () => open(row) },
      ],
      back: () => open(row),
    });
    choiceScreens.set(key, built);
    return built;
  }

  const item: ProvidedSystemItem = {
    get detail() {
      return room() ? frontGrilleSummary(s()) : t('Pour une borne à deux écrans : DMD en bande au bas du fronton');
    },
    screen: build,
    run: () => {
      back = () => host.library.openSystem();
      open(0);
    },
  };

  return {
    item,
    /** La grille de la fenêtre de ce rôle ; undefined : pas de grille sur son écran. */
    view(role: RoleId): FrontGrilleView | undefined {
      const v = s();
      if (!v.on) return undefined;
      const surface = host.surfaces().find((x) => x.role === role);
      return surface ? frontGrilleView(v, frontGrilleLayout(surface), backdropPalette(host.tint())) : undefined;
    },
    /** La grille prend les couleurs de la table : elles doivent être mesurées. */
    used(): boolean {
      const v = s();
      return v.on && (v.leds !== 'none' || v.backColor === 'table') && room();
    },
  };
}

export type FrontGrille = ReturnType<typeof createFrontGrille>;
