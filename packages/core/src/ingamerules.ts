// Règles du jeu en partie (demande du 05/12/2026) : pendant une partie, les règles de la table s'affichent
// à la demande, sur le plateau ou sur le backglass. Trois accès : le bouton avancé « Afficher les règles »
// quand la borne en a un, Crédit maintenu une seconde, et la ligne « Règles du jeu » du menu en partie
// (dmdplace.ts). La partie est en pause pendant la lecture ; les flippers choisissent l'écran (retenu pour
// la fois suivante), les MagnaSave tournent les pages, le lanceur les fait défiler en boucle (borne sans
// MagnaSave), Start, Exit ou le bouton des règles referment et reprennent.
//
// Dans le casque VR, ces règles ne se verraient pas : le bouton « Afficher les règles » y reste à VPX, qui
// montre sa propre page. Sur les écrans, VPX ne le reçoit pas (buttons.ts, `headsetOnly`).
//
// Ce module ne connaît ni les fenêtres ni VPX (in-game-menu.ts) : les touches, la page montrée, l'écran
// retenu et ce que le bas de page rappelle.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { writeFileAtomic } from './atomicwrite';
import { buttonInfo, buttonKeys, coinButton, joystickButton, magnasInDoubt, mappingHasButton, mappingKey, sdlScancode, VPX_INPUT_SECTION, withButtonMapping } from './buttons';
import { t } from './i18n';
import { IniDocument } from './ini';
import type { CabinetButtons } from './model';
import { HoldDetector } from './start-relaunch';
import { applyVpxSettings } from './vpx';

/** Action de VPX qui ouvre sa propre page de règles. */
const VPX_RULES = 'ShowRules';

/** L'INI d'une partie dans le casque (vr.ts) : le bouton « Afficher les règles » rendu à VPX. */
export function withHeadsetRulesButton(text: string, buttons: CabinetButtons | undefined): string {
  const code = buttonKeys(buttons).showRules;
  if (!code) return text;
  const scancode = sdlScancode(code);
  const doc = IniDocument.parse(text);
  const key = mappingKey(VPX_RULES);
  const value = withButtonMapping(doc.get(VPX_INPUT_SECTION, key) ?? '', scancode === undefined ? [] : [scancode], joystickButton(code) ? code : undefined);
  return applyVpxSettings(doc, [{ section: VPX_INPUT_SECTION, key, value }]).length ? doc.toString() : text;
}

/**
 * Le bouton qui ouvre nos règles pendant cette partie : « Afficher les règles », sauf si l'INI passé à VPX
 * (`ini`) le lui donne, comme celui de la VR quand le casque n'est pas prêt et que la partie se joue sur les
 * écrans : une seule des deux pages s'ouvre.
 */
export function ownRulesButton(buttons: CabinetButtons | undefined, ini: string): string | undefined {
  const code = buttonKeys(buttons).showRules;
  if (!code) return undefined;
  return mappingHasButton(IniDocument.parse(ini).get(VPX_INPUT_SECTION, mappingKey(VPX_RULES)), code) ? undefined : code;
}

/** Écran où les règles s'affichent. */
export type RulesPlace = 'playfield' | 'backglass';

/** Écrans de la borne capables de montrer les règles. */
export type RulesScreens = Record<RulesPlace, boolean>;

/** Crédit tenu ce temps pendant la partie : les règles s'ouvrent. */
export const RULES_HOLD_MS = 1000;

export const RULES_PLACE_FILE = 'regles-en-partie.json';

/** Écran retenu ; le backglass la première fois (le plateau reste visible). */
export function readRulesPlace(dataDir: string): RulesPlace {
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(dataDir, RULES_PLACE_FILE), 'utf8')) as { place?: unknown };
    return raw.place === 'playfield' ? 'playfield' : 'backglass';
  } catch {
    return 'backglass';
  }
}

export function saveRulesPlace(dataDir: string, place: RulesPlace): void {
  writeFileAtomic(path.join(dataDir, RULES_PLACE_FILE), JSON.stringify({ version: 1, place }, null, 2) + '\n');
}

/** L'écran voulu s'il existe sur cette borne, sinon l'autre : le choix retenu n'est pas oublié. */
export function shownRulesPlace(wanted: RulesPlace, screens: RulesScreens): RulesPlace {
  if (screens[wanted]) return wanted;
  return wanted === 'backglass' ? 'playfield' : 'backglass';
}

export interface InGameRulesKeys {
  /** Montrer sur le plateau (flipper gauche). */
  playfield: string[];
  /** Montrer sur le backglass (flipper droit). */
  backglass: string[];
  /** Page précédente (MagnaSave gauche). */
  previous: string[];
  /** Page suivante (MagnaSave droit). */
  next: string[];
  /** Tir suivant du guide, puis page suivante, puis la première (lanceur) : une borne sans MagnaSave lit tout avec lui. */
  loop: string[];
  /** Refermer et reprendre la partie (Start, Exit, bouton « Afficher les règles »). */
  close: string[];
  /** La borne a ses deux MagnaSave : le bas de page les annonce, sinon le lanceur. */
  magnas: boolean;
  /** La borne a son bouton « Afficher les règles » : le bas de page dit qu'il referme aussi. */
  rules: boolean;
}

export function inGameRulesKeys(buttons: CabinetButtons | undefined): InGameRulesKeys {
  const keys = buttonKeys(buttons);
  const group = (...codes: (string | undefined)[]) => codes.filter((c): c is string => Boolean(c));
  const magnas = Boolean(keys.leftMagna && keys.rightMagna) && !magnasInDoubt(keys);
  return {
    playfield: group(keys.leftFlipper),
    backglass: group(keys.rightFlipper),
    previous: group(keys.leftMagna),
    next: group(keys.rightMagna),
    loop: group(keys.plunger),
    close: group(keys.start, keys.exit, keys.showRules),
    magnas,
    rules: Boolean(keys.showRules),
  };
}

export interface InGameRulesState {
  /** Écran voulu par le joueur (shownRulesPlace dit celui qui sert). */
  wanted: RulesPlace;
  page: number;
  /** Tir du guide regardé de près, de 1 au nombre de tirs de la page ; 0 : la page entière. */
  shot: number;
}

export function startInGameRules(wanted: RulesPlace): InGameRulesState {
  return { wanted, page: 0, shot: 0 };
}

/** Geste sur les règles : `place`, l'écran choisi a changé (à retenir) ; `close`, la partie reprend. */
export type InGameRulesAct = 'playfield' | 'backglass' | 'previous' | 'next' | 'loop' | 'close';

export type InGameRulesOutcome = 'unhandled' | 'handled' | 'place' | 'close';

/**
 * Applique un geste. `pages` : le nombre de pages ; `shots` : le nombre de tirs que la page montrée laisse
 * regarder de près (0 : aucun). Le lanceur les regarde un à un puis passe à la page suivante ; une page
 * tournée, même au bout, ramène à la page entière.
 */
export function inGameRulesAct(s: InGameRulesState, act: InGameRulesAct, screens: RulesScreens, pages: number, shots = 0): InGameRulesOutcome {
  const last = Math.max(0, pages - 1);
  s.page = Math.min(Math.max(0, s.page), last);
  s.shot = Math.min(Math.max(0, s.shot), Math.max(0, shots));
  const moved = (): InGameRulesOutcome => {
    s.shot = 0;
    return 'handled';
  };
  switch (act) {
    case 'close':
      return 'close';
    case 'previous':
      s.page = Math.max(0, s.page - 1);
      return moved();
    case 'next':
      s.page = Math.min(last, s.page + 1);
      return moved();
    case 'loop':
      if (s.shot < shots) {
        s.shot++;
        return 'handled';
      }
      s.page = s.page >= last ? 0 : s.page + 1;
      s.shot = 0;
      return 'handled';
    default:
      if (!screens[act] || shownRulesPlace(s.wanted, screens) === act) return 'handled';
      s.wanted = act;
      return 'place';
  }
}

/** Au clavier, quand aucun bouton de la borne n'a cette touche. */
const KEYBOARD: Record<string, InGameRulesAct> = {
  ArrowDown: 'playfield',
  ArrowUp: 'backglass',
  ArrowLeft: 'previous',
  ArrowRight: 'next',
  Escape: 'close',
  NumpadEnter: 'close',
  Enter: 'loop',
};

/**
 * Touche ou bouton (KeyboardEvent.code, ou jeton de joystick) pendant la lecture. Un bouton tenu ne
 * répète rien : un appui, un geste (le bouton qui a ouvert les règles est encore enfoncé).
 */
export function inGameRulesKey(
  s: InGameRulesState,
  keys: InGameRulesKeys,
  screens: RulesScreens,
  pages: number,
  input: { code: string; isAutoRepeat?: boolean },
  shots = 0,
): InGameRulesOutcome {
  const act = (['close', 'playfield', 'backglass', 'previous', 'next', 'loop'] as const).find((a) => keys[a].includes(input.code)) ?? KEYBOARD[input.code];
  if (!act) return 'unhandled';
  if (input.isAutoRepeat) return 'handled';
  return inGameRulesAct(s, act, screens, pages, shots);
}

/**
 * Crédit maintenu une seconde. Crédit et Start ensemble ouvrent le menu sur certaines bornes
 * (inGameMenuChords) : Start enfoncé pendant l'appui l'annule jusqu'au relâchement de Crédit.
 */
export class CreditHold {
  private readonly hold = new HoldDetector(RULES_HOLD_MS);

  /** À chaque sondage ; vrai une seule fois par appui. */
  update(coin: boolean, start: boolean, now: number): boolean {
    if (coin && start) {
      this.hold.waitRelease();
      return false;
    }
    return this.hold.update(coin, now);
  }

  /** Un Crédit déjà tenu ne compte pas (menu ouvert, partie qui démarre) : il faut le relâcher. */
  waitRelease(): void {
    this.hold.waitRelease();
  }
}

/**
 * Bouton « Afficher les règles » : un appui, une ouverture. Déjà tenu (partie qui démarre, règles ou menu
 * qui se ferment), il doit d'abord être relâché.
 */
export class PressEdge {
  private held = true;

  /** À chaque sondage ; vrai au seul moment de l'appui. */
  update(down: boolean): boolean {
    const pressed = down && !this.held;
    this.held = down;
    return pressed;
  }

  waitRelease(): void {
    this.held = true;
  }
}

/**
 * Le geste direct tel qu'il est dit au joueur, à côté de la ligne du menu : son bouton des règles
 * (`button`), sinon « Crédit maintenu 1 s », au monnayeur de sa borne.
 */
export function rulesShortcutPhrase(buttons: CabinetButtons | undefined, button: boolean): string {
  if (button) return t('le bouton Règles');
  return t('{coin} maintenu {n} s', { coin: buttonInfo(coinButton(buttonKeys(buttons))).label, n: RULES_HOLD_MS / 1000 });
}

/** Bas de page : les boutons de la lecture, ceux que la borne a. */
export function inGameRulesHelp(keys: InGameRulesKeys, screens: RulesScreens, pages: number, shots = 0): { button: string; action: string }[] {
  const label = (id: 'leftFlipper' | 'rightFlipper' | 'leftMagna' | 'rightMagna' | 'plunger' | 'start' | 'exit') => buttonInfo(id).label;
  const out: { button: string; action: string }[] = [];
  if (screens.playfield && screens.backglass) {
    out.push({ button: label('leftFlipper'), action: t('sur le plateau') });
    out.push({ button: label('rightFlipper'), action: t('sur le backglass') });
  }
  if (keys.magnas) {
    if (pages > 1) {
      out.push({ button: label('leftMagna'), action: t('page précédente') });
      out.push({ button: label('rightMagna'), action: t('page suivante') });
    }
  }
  if (shots) out.push({ button: label('plunger'), action: pages > 1 ? t('tir, puis page suivante') : t('tir suivant') });
  else if (!keys.magnas && pages > 1) out.push({ button: label('plunger'), action: t('page suivante') });
  out.push({ button: [...(keys.rules ? [t('Règles')] : []), label('start'), label('exit')].join(' / '), action: t('reprendre la partie') });
  return out;
}
