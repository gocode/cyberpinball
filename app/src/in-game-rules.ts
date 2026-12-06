// Règles du jeu en partie (packages/core/src/ingamerules.ts) : ce que le menu en partie
// (in-game-menu.ts) délègue pendant la lecture. Sur quel écran la page se pose (plateau ou
// backglass), la page montrée, la recherche encore en cours, ce que le téléphone en voit.
// Les fenêtres sont celles du menu : une par écran, par-dessus VPX en pause.

import {
  FULL_ZONE,
  guideFocusOrder,
  inGameRulesAct,
  inGameRulesHelp,
  inGameRulesKey,
  inGameRulesKeys,
  isFullZone,
  readRulesPlace,
  roleZone,
  sameZone,
  saveRulesPlace,
  shownRulesPlace,
  startInGameRules,
  t,
  type CabinetConfiguration,
  type DmdScreen,
  type InGameRulesAct,
  type InGameRulesOutcome,
  type Rect,
  type RemoteButton,
  type Rotation,
  type ScreenZone,
} from '@cyberpinball/core';
import type { HelpPage } from './table-rules';

/** Les pages se retrouvent à ce rythme tant que la recherche court (réseau, lecture du .vpx). */
const SEARCH_POLL_MS = 700;

/** Les règles de la table, telles qu'elles sont connues à cet instant ; l'appel lance leur recherche. */
export type GameRulesSource = () => { pages: HelpPage[]; searching: boolean };

/**
 * Les pages de la fiche qui se lisent en partie : ni commandes, ni vidéo (la pause est pour lire, en
 * silence), ni demande de fiche (elle s'envoie depuis le livret, pas d'ici).
 */
export function inGameRulesPages(pages: HelpPage[]): HelpPage[] {
  return pages.filter((p) => p.kind !== 'video' && p.kind !== 'controls' && p.kind !== 'request' && !(p.kind === 'media' && p.page.kind === 'video'));
}

/** Écran du menu qui peut montrer les règles : son rang, la zone (fractions de sa fenêtre), le sens de lecture. */
export interface RulesTarget {
  screen: number;
  zone: ScreenZone;
  rotation: Rotation;
}

export interface RulesTargets {
  playfield?: RulesTarget;
  backglass?: RulesTarget;
}

/** Ce que la fenêtre d'un écran dessine pendant la lecture (in-game-rules.js). */
export interface RulesView {
  zone: ScreenZone;
  rotation: Rotation;
  page?: HelpPage;
  /** « 2 / 7 », quand il y a plusieurs pages. */
  counter?: string;
  /** Tir du guide regardé de près (son numéro dans le guide, son rang et le nombre de tirs de la page). */
  shot?: { n: string; index: number; count: number };
  help: { button: string; action: string }[];
  /** Aucune page à montrer : recherche en cours, ou aucune règle trouvée. */
  empty?: string;
}

/**
 * Le plateau : la fenêtre du panneau du menu, dans la zone du plateau, tournée vers le joueur. Le
 * backglass : sa zone sur son écran, droit. Sans écran à part (ni zone distincte sur le même),
 * pas de backglass : les règles restent sur le plateau.
 */
export function rulesTargets(
  cabinet: CabinetConfiguration,
  screens: DmdScreen[],
  panel: number,
  place: { zone: Rect; rotation: Rotation } | undefined,
): RulesTargets {
  const bounds = screens[panel]!.bounds;
  const playfield: RulesTarget = {
    screen: panel,
    zone: place ? { x: (place.zone.x - bounds.x) / bounds.width, y: (place.zone.y - bounds.y) / bounds.height, width: place.zone.width / bounds.width, height: place.zone.height / bounds.height } : { x: 0, y: 0, width: 1, height: 1 },
    rotation: place?.rotation ?? 0,
  };
  const screen = screens.findIndex((s) => s.fingerprint === cabinet.roles.backglass);
  if (screen < 0) return { playfield };
  const zone = roleZone(cabinet, 'backglass');
  if (screen === panel && (sameZone(zone, playfield.zone) || isFullZone(zone))) return { playfield };
  const whole = screen !== panel && cabinet.roles.dmd === cabinet.roles.backglass && stacked(zone, roleZone(cabinet, 'dmd'));
  return { playfield, backglass: { screen, zone: whole ? FULL_ZONE : zone, rotation: 0 } };
}

/**
 * Backglass au-dessus du DMD sur toute la hauteur de leur écran, sans bande entre eux (le partage
 * automatique) : rien n'y est caché par un panneau, et la partie est en pause. Les règles prennent
 * alors l'écran entier ; dans la seule zone du backglass, le guide devient trop petit.
 */
function stacked(backglass: ScreenZone, dmd: ScreenZone): boolean {
  const near = (a: number, b: number) => Math.abs(a - b) < 1e-3;
  return near(backglass.x, 0) && near(backglass.width, 1) && near(backglass.y, 0) && near(backglass.y + backglass.height, dmd.y) && near(dmd.y + dmd.height, 1);
}

export function createInGameRules(opts: {
  source: GameRulesSource;
  cabinet: CabinetConfiguration;
  targets: RulesTargets;
  dataDir: string;
  log: (line: string) => void;
  /** La page, l'écran ou la liste des pages a changé : à redessiner. */
  changed: () => void;
}) {
  const keys = inGameRulesKeys(opts.cabinet.buttons);
  const screens = { playfield: Boolean(opts.targets.playfield), backglass: Boolean(opts.targets.backglass) };
  const state = startInGameRules(readRulesPlace(opts.dataDir));
  let found = opts.source();
  let seen = JSON.stringify(found);
  let timer: NodeJS.Timeout | undefined;

  function stop(): void {
    if (timer) clearInterval(timer);
    timer = undefined;
  }

  function refresh(): void {
    const next = opts.source();
    if (!next.searching) stop();
    const text = JSON.stringify(next);
    if (text === seen) return;
    seen = text;
    found = next;
    opts.changed();
  }

  if (found.searching) timer = setInterval(refresh, SEARCH_POLL_MS);

  const shown = () => shownRulesPlace(state.wanted, screens);
  const index = () => Math.min(state.page, Math.max(0, found.pages.length - 1));
  /** Les tirs que la page montrée laisse regarder de près, dans l'ordre où on les joue. */
  const focus = (): string[] => {
    const page = found.pages[index()];
    return page?.kind === 'guide' ? guideFocusOrder(page) : [];
  };

  /** Un geste fait : le choix d'écran est retenu ; `close` : à l'appelant de reprendre la partie. */
  function done(out: InGameRulesOutcome): InGameRulesOutcome {
    if (out === 'place') {
      try {
        saveRulesPlace(opts.dataDir, state.wanted);
      } catch (error) {
        opts.log(`Règles en partie : écran choisi pas retenu (${(error as Error).message}).`); // i18n-ignore : journal
      }
    }
    if (out === 'handled' || out === 'place') opts.changed();
    return out;
  }

  const act = (a: InGameRulesAct) => done(inGameRulesAct(state, a, screens, found.pages.length, focus().length));

  return {
    key: (input: { code: string; isAutoRepeat?: boolean }) => done(inGameRulesKey(state, keys, screens, found.pages.length, input, focus().length)),
    act,
    /** Un bouton tenu au téléphone, comme celui de la borne ; maintenu, il ne répète rien. */
    button(b: RemoteButton, repeat: boolean): InGameRulesOutcome {
      if (repeat) return 'handled';
      const acts: Record<RemoteButton, InGameRulesAct> = { previous: 'playfield', next: 'backglass', confirm: 'close', exit: 'close', zone: 'loop' };
      return act(acts[b]);
    },
    /** Écran qui montre les règles, et la page ; pour le journal. */
    where: () => `${shown() === 'playfield' ? 'sur le plateau' : 'sur le backglass'}, ${found.pages.length} page(s)${found.searching ? ', recherche en cours' : ''}`, // i18n-ignore : journal
    /** Ce que la fenêtre de l'écran `screen` dessine ; undefined : elle ne couvre rien. */
    view(screen: number): RulesView | undefined {
      const target = opts.targets[shown()];
      if (!target || target.screen !== screen) return undefined;
      const count = found.pages.length;
      const page = found.pages[index()];
      const order = focus();
      const rank = Math.min(state.shot, order.length);
      return {
        zone: target.zone,
        rotation: target.rotation,
        help: inGameRulesHelp(keys, screens, count, order.length),
        ...(rank > 0 && { shot: { n: order[rank - 1]!, index: rank, count: order.length } }),
        ...(page ? { page } : { empty: found.searching ? t('Recherche des règles de cette table…') : t('Aucune règle trouvée pour cette table.') }),
        ...(count > 1 && { counter: `${index() + 1} / ${count}` }),
      };
    },
    /** Le menu vu du téléphone pendant la lecture : chaque ligne, un geste. */
    remote(pick: (a: InGameRulesAct) => void) {
      const count = found.pages.length;
      const shots = focus().length;
      const line = (label: string, a: InGameRulesAct) => ({ label, pick: () => pick(a) });
      return {
        title: t('Règles du jeu'),
        note: count ? `${index() + 1} / ${count}` : found.searching ? t('Recherche des règles de cette table…') : t('Aucune règle trouvée pour cette table.'),
        items: [
          ...(shots ? [line(t('Tir suivant'), 'loop')] : []),
          ...(count > 1 ? [line(t('Page suivante'), shots ? 'next' : 'loop'), line(t('Page précédente'), 'previous')] : []),
          ...(screens.playfield && screens.backglass ? [shown() === 'playfield' ? line(t('Sur le backglass'), 'backglass') : line(t('Sur le plateau'), 'playfield')] : []),
          line(t('Reprendre la partie'), 'close'),
        ],
        current: -1,
      };
    },
    end: stop,
  };
}

export type InGameRules = ReturnType<typeof createInGameRules>;
