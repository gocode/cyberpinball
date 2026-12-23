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
  FRONT_GRILLE_DMD_MEDIA,
  FRONT_GRILLE_DMD_MEDIA_LABELS,
  FRONT_GRILLE_DMD_MARGINS,
  FRONT_GRILLE_DMD_MARGIN_LABELS,
  FRONT_GRILLE_LED_DENSITIES,
  FRONT_GRILLE_LED_DENSITY_LABELS,
  FRONT_GRILLE_LED_LABELS,
  FRONT_GRILLE_MATERIALS,
  FRONT_GRILLE_MATERIAL_LABELS,
  FRONT_GRILLE_SHAPES,
  FRONT_GRILLE_SHAPE_LABELS,
  FRONT_GRILLE_TINTS,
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
  library: { openCustom(build: () => Built, at?: number): void; openSystem(): void; showing(build: () => Built): boolean };
  settings(): MenuMediaSettings;
  /** Enregistre et applique (état renvoyé aux fenêtres : la grille change sous les yeux du joueur). */
  save(next: MenuMediaSettings): void;
  /** Renvoie l'état aux fenêtres sans rien enregistrer : l'aperçu du choix survolé. */
  preview(): void;
  /** Écrans du front-end, une fenêtre chacun (screenSurfaces). */
  surfaces(): readonly ScreenSurface[];
  /** Couleur mesurée de la table montrée (table-tint.ts) ; undefined : rien de mesuré. */
  tint(): { color?: string; leds?: readonly string[] } | undefined;
  /** Le média de la zone du DMD change (DMD seul ou Full DMD) : les médias sont à relire. */
  dmdMediaChanged?(): void;
}

type ChoiceKey = 'shape' | 'material' | 'backMaterial' | 'backColor' | 'leds' | 'ledDensity' | 'backglass' | 'dmdMedia' | 'dmdMargin';
const ROWS = ['on', 'shape', 'material', 'backMaterial', 'backColor', 'leds', 'ledDensity', 'backglass', 'dmdMedia', 'dmdMargin'] as const;
type RowKey = (typeof ROWS)[number];

/** La case du nuancier en CSS : la couleur moyenne du panneau ; la table, un dégradé de ses teintes. */
export function swatchOf(color: FrontGrilleSettings['backColor'], table: readonly string[] = []): string {
  if (color === 'natural') return 'linear-gradient(90deg, #0a0d0e, #15191b 50%, #0a0d0e)';
  if (color === 'table') return `linear-gradient(90deg, ${table[2] ?? '#2a1640'}55, #08070f 50%, ${table[0] ?? '#10283a'}55)`;
  return FRONT_GRILLE_TINTS[color];
}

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
    lead: () => t('Naturelle : la matière seule. Noir pur : un panneau sans aucun reflet. Couleurs de la table : un dégradé discret dans ses teintes. Chaque teinte existe en trois profondeurs, toujours sombres ; la case survolée se voit aussitôt sur le fronton.'),
    values: FRONT_GRILLE_BACK_COLORS,
    label: (v) => capitalized(FRONT_GRILLE_BACK_COLOR_LABELS[v as FrontGrilleSettings['backColor']]),
  },
  leds: {
    heading: () => t('LED derrière la grille'),
    icon: 'bulb',
    lead: () => t('Comme sur les bornes équipées : les LED sont derrière la grille et ne se voient qu’à travers ses trous. Hors partie, elles s’animent aux couleurs de la table ; en partie, elles suivent ses effets comme une vraie bande de LED. Anneau : une couronne qui suit le bord du haut-parleur, quelle que soit sa forme ; matrice : toute la surface.'),
    values: FRONT_GRILLE_LEDS,
    label: (v) => capitalized(FRONT_GRILLE_LED_LABELS[v as FrontGrilleSettings['leds']]),
  },
  backglass: {
    heading: () => t('Placement du backglass'),
    icon: 'image',
    lead: () => t('Où se pose le backglass au-dessus des haut-parleurs. Plein écran : il couvre tout l’écran, son bas caché par le panneau, ou bien sans panneau, les haut-parleurs et le DMD posés dessus.'),
    values: FRONT_GRILLE_BACKGLASS,
    label: (v) => capitalized(FRONT_GRILLE_BACKGLASS_LABELS[v as FrontGrilleSettings['backglass']]),
  },
  dmdMedia: {
    heading: () => t('Zone du DMD'),
    icon: 'image',
    lead: () => t('Ce que montre la zone du DMD, entre les haut-parleurs. DMD seul : l’afficheur de la table, le plus lisible en bande. Full DMD : l’image de la table avec son logo, plus petite à cette taille. Dans les deux cas, les haut-parleurs se collent à l’image.'),
    values: FRONT_GRILLE_DMD_MEDIA,
    label: (v) => FRONT_GRILLE_DMD_MEDIA_LABELS[v as FrontGrilleSettings['dmdMedia']],
  },
  dmdMargin: {
    heading: () => t('Marge du DMD'),
    icon: 'image',
    lead: () => t('L’espace laissé entre le DMD et la grille, au-dessus et au-dessous comme sur les côtés. Le DMD garde ses proportions et se réduit au centre de sa zone, dans le front-end comme en partie. Le choix survolé se voit tout de suite.'),
    values: FRONT_GRILLE_DMD_MARGINS,
    label: (v) => capitalized(FRONT_GRILLE_DMD_MARGIN_LABELS[v as FrontGrilleSettings['dmdMargin']]),
  },
  ledDensity: {
    heading: () => t('Densité des LED'),
    icon: 'bulb',
    lead: () => t('Le nombre de LED derrière chaque grille : plus elles sont serrées, plus la lumière est continue et les dégradés fins, en anneau comme en matrice.'),
    values: FRONT_GRILLE_LED_DENSITIES,
    label: (v) => capitalized(FRONT_GRILLE_LED_DENSITY_LABELS[v as FrontGrilleSettings['ledDensity']]),
  },
};

export function createFrontGrille(host: FrontGrilleHost) {
  // Aperçu en direct : le choix survolé se voit sur le fronton tant que son écran est ouvert ;
  // Valider l'enregistre, Retour (ou tout autre écran) rend le réglage enregistré.
  let trial: { screen: () => Built; patch: Partial<FrontGrilleSettings> } | undefined;
  const saved = () => host.settings().frontGrille;
  const s = (): FrontGrilleSettings => (trial && host.library.showing(trial.screen) ? { ...saved(), ...trial.patch } : saved());
  const set = (patch: Partial<FrontGrilleSettings>) => {
    const media = s().dmdMedia;
    trial = undefined;
    host.save({ ...host.settings(), frontGrille: { ...saved(), ...patch } });
    if (s().dmdMedia !== media) host.dmdMediaChanged?.();
  };
  /** Aperçu posé ou retiré : relit les médias si la zone du DMD en change. */
  const previewing = (next: typeof trial) => {
    const media = s().dmdMedia;
    trial = next;
    if (s().dmdMedia !== media) host.dmdMediaChanged?.();
    host.preview();
  };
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
      ledDensity: {
        label: t('Densité des LED : {value}', { value: FRONT_GRILLE_LED_DENSITY_LABELS[v.ledDensity] }),
        ...(noGrille || v.leds === 'none' ? { detail: t('Sans effet sur cette forme') } : {}),
        icon: 'bulb',
        ...openChoice('ledDensity'),
      },
      backglass: {
        label: t('Backglass : {value}', { value: FRONT_GRILLE_BACKGLASS_LABELS[v.backglass] }),
        icon: 'image',
        ...openChoice('backglass'),
      },
      dmdMedia: {
        label: t('Zone du DMD : {value}', { value: FRONT_GRILLE_DMD_MEDIA_LABELS[v.dmdMedia] }),
        icon: 'image',
        ...openChoice('dmdMedia'),
      },
      dmdMargin: {
        label: t('Marge du DMD : {value}', { value: FRONT_GRILLE_DMD_MARGIN_LABELS[v.dmdMargin] }),
        icon: 'image',
        ...openChoice('dmdMargin'),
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
    const leave = () => {
      if (trial) previewing(undefined);
      open(row);
    };
    const swatches = key === 'backColor';
    const built = (): Built => ({
      heading: c.heading(),
      icon: c.icon,
      lead: c.lead(),
      sections: [],
      // La couleur se choisit dans un nuancier : trois cases par ligne, la teinte en grand.
      ...(swatches ? { variant: 'swatches' } : {}),
      actions: [
        ...c.values.map((value) => ({
          label: c.label(value),
          detail: value === saved()[key] ? t('choix actuel') : undefined,
          tone: value === saved()[key] ? ('ok' as const) : undefined,
          ...(swatches ? { swatch: swatchOf(value as FrontGrilleSettings['backColor'], backdropPalette(host.tint())) } : {}),
          preview: () => previewing({ screen: built, patch: { [key]: value } as Partial<FrontGrilleSettings> }),
          run: () => {
            set({ [key]: value } as Partial<FrontGrilleSettings>);
            open(row);
          },
        })),
        { label: t('Retour'), preview: () => { if (trial) previewing(undefined); }, run: leave },
      ],
      back: leave,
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
    /** La zone du DMD montre le DMD seul, jamais le Full DMD de la table (grille affichée, réglage DMD seul). */
    dmdOnly(): boolean {
      const v = s();
      return v.on && v.dmdMedia === 'dmd' && room();
    },
    /** Les LED de la grille sont dessinées : leurs bandes virtuelles s'animent (grille-fronton-leds.ts). */
    leds(): Exclude<FrontGrilleSettings['leds'], 'none'> | undefined {
      const v = s();
      return v.on && v.leds !== 'none' && v.shape !== 'flat' && room() ? v.leds : undefined;
    },
    /** Marge du DMD à respecter en partie (la fenêtre du DMD de VPX réduite comme au menu) ; undefined : aucune. */
    dmdMargin(): Exclude<FrontGrilleSettings['dmdMargin'], 'none'> | undefined {
      const v = saved();
      return v.on && v.dmdMargin !== 'none' && room() ? v.dmdMargin : undefined;
    },
    /**
     * La grille est affichée : la zone du DMD est habillée par son panneau, le fond FullDMD de Cyber Pinball
     * n'y a pas sa place (retour d'essai, 22/12/2026, Les Gardiens de la Galaxie : un fond, et le DMD du jeu
     * par-dessus dans une bande plus petite).
     */
    shown(): boolean {
      const v = s();
      return v.on && room();
    },
    /** La grille prend les couleurs de la table : elles doivent être mesurées. */
    used(): boolean {
      const v = s();
      return v.on && (v.leds !== 'none' || v.backColor === 'table') && room();
    },
  };
}

export type FrontGrille = ReturnType<typeof createFrontGrille>;
