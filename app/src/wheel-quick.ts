// Les réglages rapides de la roue (demande du 19/12/2026) : les deux MagnaSave appuyés ensemble
// un court instant (packages/core/src/wheel-chord.ts) posent sur l'écran des tables une carte qui
// règle tout l'affichage de la roue sans passer par le Menu système. La roue reste visible derrière
// et change à chaque appui. Les réglages sont ceux de Menu système > Tables > Roue
// (wheel-settings.ts), dans l'ordre où l'on voit leur effet : la forme de la roue, les scores,
// l'ordre des tables, puis le reste ; suivis des volumes des médias du front-end (ceux de Médias,
// son et attente, menu-settings.ts : rapport d'un joueur, régler le son de la roue et du lancement
// sans toucher à celui de Windows).
//
// Gestes : les flippers changent de ligne, Valider passe à la valeur suivante (le curseur reste sur
// la ligne), les MagnaSave qui ne sont ni Valider ni Retour reculent ou avancent la valeur, Retour
// ou de nouveau la combinaison ferment. Un volume va par pas de 10 % et s'arrête aux bouts (jamais
// de 100 % à muet d'un coup) : Valider sur sa ligne passe en réglage, où les flippers baissent ou
// montent le son (une borne dont les MagnaSave sont Valider et Retour n'a pas d'autre bouton), et
// Valider ou Retour rendent les flippers aux lignes. La dernière ligne ouvre l'écran des médaillons,
// dont le Retour revient ici, sur elle. Chaque choix est enregistré tout de suite, à la portée de son
// réglage (MENU_MEDIA_SCOPES : les volumes sont ceux de la borne).
// Dessin : app/renderer/wheel-quick.js et wheel-quick.css.

import {
  MENU_LAYOUT_LABELS,
  MENU_LAYOUTS,
  START_TABLE_LABELS,
  START_TABLES,
  TABLE_ORDER_LABELS,
  TABLE_ORDERS,
  VOLUME_CHOICES,
  WHEEL_MOTION_LABELS,
  WHEEL_MOTIONS,
  WHEEL_SCORES,
  WHEEL_SCORES_LABELS,
  WHEEL_START_LABELS,
  WHEEL_STARTS,
  nearestChoice,
  t,
  volumeLabel,
  type MenuMediaSettings,
  type menuButton,
} from '@cyberpinball/core';
import { volumeRowDetail, volumeTitles } from './menu-settings';
import { medallionsSummary } from './wheel-medallions-menu';
import {
  LAYOUT_DETAILS,
  ORDER_DETAILS,
  SCORES_DETAILS,
  START_DETAILS,
  capitalized,
  medallionsDetail,
  tableColorDetail,
  wheelMotionDetail,
  wheelStartDetail,
} from './wheel-settings';

/** Les volumes du panneau, pris dans Médias, son et attente (MENU_SETTINGS_ROWS, vérifié par un test). */
export const WHEEL_QUICK_VOLUMES = ['videoVolume', 'musicVolume', 'launchVolume'] as const;
export type WheelQuickVolume = (typeof WHEEL_QUICK_VOLUMES)[number];

/**
 * Les lignes, dans l'ordre affiché : le même ensemble que l'écran Roue (WHEEL_SETTINGS_ROWS), plus
 * les volumes, avant la ligne des médaillons qui ouvre son écran (vérifié par un test).
 */
export const WHEEL_QUICK_ROWS = ['menuLayout', 'wheelScores', 'tableOrder', 'wheelMotion', 'tableColor', 'wheelStart', 'startTable', ...WHEEL_QUICK_VOLUMES, 'medallions'] as const;
export type WheelQuickRow = (typeof WHEEL_QUICK_ROWS)[number];

const isVolume = (row: WheelQuickRow): row is WheelQuickVolume => (WHEEL_QUICK_VOLUMES as readonly string[]).includes(row);

/** Le rôle du bouton appuyé, résolu par l'écran des tables (menuButton). */
export type WheelQuickButton = ReturnType<typeof menuButton>;

export interface WheelQuickHost {
  settings(): MenuMediaSettings;
  /** Enregistre et applique (état renvoyé aux fenêtres). */
  save(next: MenuMediaSettings): void;
  /** Ouvre l'écran des médaillons ; son Retour appelle `back`. */
  openMedallions(back: () => void): void;
  /** Vrai si des MagnaSave seuls reculent ou avancent la valeur (ni Valider ni Retour sur cette borne). */
  magnaValues(): boolean;
  /** Vrai si la table choisie a un son de lancement à faire entendre. */
  launchSound(): boolean;
  /** Fait entendre un instant le son de lancement de la table choisie, au volume enregistré. */
  previewLaunch(): void;
}

export interface WheelQuickLine {
  key: WheelQuickRow;
  icon: string;
  name: string;
  value: string;
  /** Une ligne qui ouvre un écran (les médaillons) plutôt que de changer une valeur. */
  opens?: boolean;
  /** Intertitre posé au-dessus de la ligne (« Son », avant les volumes). */
  section?: string;
  /** Un volume en cours de réglage : les flippers le baissent ou le montent. */
  adjusting?: boolean;
  /** Le volume en pour cent, pour sa jauge. */
  level?: number;
}

export interface WheelQuickView {
  heading: string;
  lines: WheelQuickLine[];
  cursor: number;
  /** Ce que fait la valeur de la ligne choisie. */
  detail: string;
  /** Les gestes, avec les boutons de la borne. */
  hint: string;
  /** La présentation des tables : en liste, la carte se cale sur les rangées (wheel-quick.css). */
  layout: MenuMediaSettings['menuLayout'];
}

export interface WheelQuick {
  isOpen(): boolean;
  /** Ouvre, le curseur sur `at` (la première ligne par défaut). */
  open(at?: WheelQuickRow): void;
  close(): void;
  toggle(): void;
  /** Un bouton pendant que le panneau est ouvert ; vrai si l'état a changé. */
  key(button: WheelQuickButton, repeat: boolean): boolean;
  view(): WheelQuickView | undefined;
}

/** Une liste de valeurs, avec le pas : la valeur suivante, en boucle. */
function step<T>(list: readonly T[], current: T, by: 1 | -1): T {
  const at = Math.max(0, list.indexOf(current));
  return list[(at + by + list.length) % list.length]!;
}

/** Un volume d'un pas de 10 %, arrêté à 0 % et à 100 %. */
function volumeStep(current: number, by: 1 | -1): number {
  const at = VOLUME_CHOICES.indexOf(nearestChoice(VOLUME_CHOICES, current));
  return VOLUME_CHOICES[Math.min(VOLUME_CHOICES.length - 1, Math.max(0, at + by))]!;
}

const ICONS: Record<Exclude<WheelQuickRow, WheelQuickVolume>, string> = {
  menuLayout: 'layout-menu',
  wheelScores: 'trophy',
  tableOrder: 'sort',
  wheelMotion: 'sparkle',
  tableColor: 'bulb',
  wheelStart: 'start',
  startTable: 'pin',
  medallions: 'move-right',
};

/** Le réglage changé d'un pas, ou undefined pour la ligne des médaillons et pour un volume déjà au bout. */
export function wheelQuickStep(row: WheelQuickRow, v: MenuMediaSettings, by: 1 | -1): Partial<MenuMediaSettings> | undefined {
  switch (row) {
    case 'menuLayout':
      return { menuLayout: step(MENU_LAYOUTS, v.menuLayout, by) };
    case 'wheelScores':
      return { wheelScores: step(WHEEL_SCORES, v.wheelScores, by) };
    case 'tableOrder':
      return { tableOrder: step(TABLE_ORDERS, v.tableOrder, by) };
    case 'wheelMotion':
      return { wheelMotion: step(WHEEL_MOTIONS, v.wheelMotion, by) };
    case 'tableColor':
      return { tableColor: !v.tableColor };
    case 'wheelStart':
      return { wheelStart: step(WHEEL_STARTS, v.wheelStart, by) };
    case 'startTable':
      return { startTable: step(START_TABLES, v.startTable, by) };
    case 'videoVolume':
    case 'musicVolume':
    case 'launchVolume': {
      const next = volumeStep(v[row], by);
      return next === v[row] ? undefined : { [row]: next };
    }
    case 'medallions':
      return undefined;
  }
}

function line(row: WheelQuickRow, v: MenuMediaSettings): WheelQuickLine & { detail: string } {
  if (isVolume(row)) {
    const titles = volumeTitles(row);
    return {
      key: row,
      icon: titles.icon,
      name: titles.heading,
      value: volumeLabel(v[row]),
      level: v[row],
      detail: volumeRowDetail(row, v) ?? titles.lead,
      ...(row === WHEEL_QUICK_VOLUMES[0] ? { section: t('Son') } : {}),
    };
  }
  const base = { key: row, icon: ICONS[row] };
  switch (row) {
    case 'menuLayout':
      return { ...base, name: t('Présentation des tables'), value: capitalized(MENU_LAYOUT_LABELS[v.menuLayout]), detail: LAYOUT_DETAILS[v.menuLayout] };
    case 'wheelScores':
      return { ...base, name: t('Scores de la table'), value: capitalized(WHEEL_SCORES_LABELS[v.wheelScores]), detail: SCORES_DETAILS[v.wheelScores] };
    case 'tableOrder':
      return { ...base, name: t('Ordre des tables'), value: capitalized(TABLE_ORDER_LABELS[v.tableOrder]), detail: ORDER_DETAILS[v.tableOrder] };
    case 'wheelMotion':
      return { ...base, name: t('Logos animés'), value: capitalized(WHEEL_MOTION_LABELS[v.wheelMotion]), detail: wheelMotionDetail(v) };
    case 'tableColor':
      return { ...base, name: t('Couleur de chaque table'), value: v.tableColor ? t('Affichée') : t('Coupée'), detail: tableColorDetail(v) };
    case 'wheelStart':
      return { ...base, name: t('Valider sur la roue'), value: capitalized(WHEEL_START_LABELS[v.wheelStart]), detail: wheelStartDetail(v) };
    case 'startTable':
      return { ...base, name: t('Table au démarrage'), value: capitalized(START_TABLE_LABELS[v.startTable]), detail: START_DETAILS[v.startTable] };
    case 'medallions':
      return { ...base, name: t('Médaillons de la roue'), value: medallionsSummary(v), detail: medallionsDetail(), opens: true };
  }
}

export function createWheelQuick(host: WheelQuickHost): WheelQuick {
  let shown = false;
  let cursor = 0;
  /** Un volume en réglage : les flippers le baissent ou le montent. */
  let adjusting = false;

  /** Un pas du réglage de la ligne ; faux si rien n'a changé (volume au bout). */
  const change = (by: 1 | -1): boolean => {
    const row = WHEEL_QUICK_ROWS[cursor]!;
    const patch = wheelQuickStep(row, host.settings(), by);
    if (row === 'medallions') {
      // Les médaillons : leur écran, dont le Retour rouvre le panneau sur cette ligne.
      shown = false;
      host.openMedallions(() => api.open('medallions'));
      return true;
    }
    if (!patch) return false;
    host.save({ ...host.settings(), ...patch });
    // Le son du lancement ne joue jamais sur la roue : il se fait entendre, au nouveau volume.
    if (row === 'launchVolume') host.previewLaunch();
    return true;
  };

  const api: WheelQuick = {
    isOpen: () => shown,
    open(at) {
      shown = true;
      adjusting = false;
      cursor = at ? Math.max(0, WHEEL_QUICK_ROWS.indexOf(at)) : 0;
    },
    close() {
      shown = false;
      adjusting = false;
    },
    toggle() {
      if (shown) api.close();
      else api.open();
    },
    key(button, repeat) {
      if (!shown) return false;
      if (adjusting) {
        switch (button) {
          // Flippers et MagnaSave : un pas, et un bouton tenu continue (répétitions comprises).
          case 'previous':
          case 'collection-previous':
            return change(-1);
          case 'next':
          case 'collection-next':
            return change(1);
          case 'confirm':
          case 'exit':
            if (repeat) return false;
            adjusting = false;
            return true;
          default:
            return false;
        }
      }
      const row = WHEEL_QUICK_ROWS[cursor]!;
      switch (button) {
        case 'previous':
        case 'next': {
          // Pas de tour complet : en bout de liste, le curseur s'arrête (une répétition ne repart pas en haut).
          const next = Math.min(WHEEL_QUICK_ROWS.length - 1, Math.max(0, cursor + (button === 'next' ? 1 : -1)));
          if (next === cursor) return false;
          cursor = next;
          return true;
        }
        case 'confirm':
          if (repeat) return false;
          if (isVolume(row)) {
            adjusting = true;
            return true;
          }
          return change(1);
        // Un volume se règle aussi MagnaSave tenu ; les autres valeurs, un appui à la fois.
        case 'collection-next':
          return repeat && !isVolume(row) ? false : change(1);
        case 'collection-previous':
          return repeat && !isVolume(row) ? false : change(-1);
        case 'exit':
          if (repeat) return false;
          shown = false;
          return true;
        default:
          return false;
      }
    },
    view() {
      if (!shown) return undefined;
      const v = host.settings();
      const lines = WHEEL_QUICK_ROWS.map((row) => line(row, v));
      const current = lines[cursor]!;
      const row = WHEEL_QUICK_ROWS[cursor]!;
      // Le volume du lancement sur une table sans son de lancement : rien ne s'entendra.
      const detail = row === 'launchVolume' && !host.launchSound() ? `${current.detail} · ${t('Cette table n’a pas de son de lancement à faire entendre.')}` : current.detail;
      return {
        heading: t('Réglages de la roue'),
        lines: lines.map(({ detail: _detail, ...rest }, i) => (i === cursor && adjusting ? { ...rest, adjusting: true } : rest)),
        cursor,
        detail,
        layout: v.menuLayout,
        hint: adjusting
          ? t('Flippers : baisser ou monter · Valider ou Retour : terminer')
          : isVolume(row)
            ? host.magnaValues()
              ? t('Flippers : choisir · Valider : régler · MagnaSave : baisser ou monter · Retour : fermer')
              : t('Flippers : choisir · Valider : régler · Retour : fermer')
            : host.magnaValues()
              ? t('Flippers : choisir · Valider : changer · MagnaSave : valeur précédente ou suivante · Retour : fermer')
              : t('Flippers : choisir · Valider : changer · Retour : fermer'),
      };
    },
  };
  return api;
}
