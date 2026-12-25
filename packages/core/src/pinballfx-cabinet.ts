// Pinball FX sur une vraie borne : ce que Cyber Pinball règle pour lui avant chaque partie, et
// comment les boutons de la borne lui parviennent (19/11/2026, essai sur un PinCab).
//
// Rotation : le jeu sait tourner son image (Options > Vidéo, « rotation forcée de l'affichage »),
// enregistrée dans %LOCALAPPDATA%\PinballFX\Saved\PersistentDownloadDir\<boutique>\LocalSettings.cfg
// (JSON, section « video » : useForcedDisplayRotation, forcedDisplayRotation « Rot_90 », « Rot_270 »…).
// Sans elle, le jeu dessine en paysage sur un playfield couché et tourné : la table n'est pas face au
// joueur. Cyber Pinball connaît le bord des flippers (layout.ts) : il y écrit la même rotation que
// celle de ses propres fenêtres du playfield, horaire, en degrés.
//
// Boutons : Pinball FX ne lit que le clavier et les manettes XInput, pas un joystick DirectInput
// (Pinscape, encodeur en mode manette). Pendant la partie, chaque bouton de joystick relevé par
// l'assistant envoie la touche que le jeu attend pour son rôle (ZEN_GAME_KEYS). Ses touches ne sont
// pas celles des encodeurs de VPX : son écran Options > Contrôles > Clavier, relevé sur un PinCab le
// 19/11/2026, donne Flipper gauche Maj gauche, Flipper droit Maj droite, Lance-billes Entrée,
// Ut. pouvoir S, Décaler à gauche Alt gauche, Décaler à droite Alt droite, Décaler vers l'avant
// Espace, Modifier caméra C, Activer mode visuel G, Vue fronton Haut, Tir gauche et Tir droit
// (Judge Dredd) Ctrl gauche et Bas ; pas de MagnaSave. Ses menus se parcourent aux flippers (barre
// du haut), aux flèches haut et bas (fenêtres qu'elle ouvre : les MagnaSave de la borne), Entrée pour
// valider, Échap pour revenir. Les boutons de volume restent à Cyber Pinball (son de Windows). Les
// touches du clavier d'une borne arrivent déjà au jeu : rien n'est rejoué pour elles.
//
// Pinball FX3 (« Pinball FX Classic ») reçoit les mêmes touches (essai sur un PinCab le 19/11/2026 :
// en partie, flippers, Start et MagnaSave répondent), mais ses menus se parcourent aux flèches gauche
// et droite, sur lesquelles Maj ne fait rien. Sans elles, impossible d'atteindre l'icône de borne pour
// activer son mode borne. Ses flippers envoient donc aussi la flèche de leur côté (PINBALLFX3_EXTRA_KEYS).
// Sur une borne au clavier (encodeur clavier, clavier), la touche du flipper arrive seule au jeu : bonne
// en partie, sans effet dans les menus (retour d'un joueur, 20/11/2026). Cyber Pinball lit alors ces
// touches pendant la partie et envoie la flèche en plus (zenKeyboardEchoes, app/src/zen-keys.ts).
//
// Mode borne (20/11/2026) : en clair dans <jeu>\PinballFX\Mods\Cabinet\Settings.ini, relevé sur un
// PinCab : [General] CabinetEnabled, [DotMatrixWindow] et [BackglassWindow] (Enabled, MonitorNumber,
// PositionX, PositionY, Width, Height…). FAQ du mode borne de Zen (pinballfx.com/?page_id=7754) : les
// positions se comptent en pixels depuis le coin haut gauche de l'écran principal (le bureau de
// Windows, des valeurs négatives sont possibles), le jeu reste sur l'écran principal, et « Reload
// Configuration » relit le fichier. Cyber Pinball y écrit, avant chaque partie, l'activation et la place
// des fenêtres du DMD et du fronton d'après ses propres écrans ; il ne touche à rien d'autre (MonitorNumber, dont
// rien ne documente le sens, ExternalDevice, Padding, taille des points…).
//
// Fronton (décision du 27/11/2026, qui remplace celle du 20/11) : comme pour tous les jeux, la roue
// montre les médias de Cyber Pinball, et pendant la partie Pinball FX affiche ce qu'il a lui-même (fronton,
// DMD, playfield). Sa fenêtre du fronton ([BackglassWindow]) est donc allumée et posée sur l'écran du
// fronton. Elle n'affiche que Table_<n>.png (pas de fronton propre au jeu) : frontend.ts ne lui donne la zone
// du fronton que si cette image est là (pinballfx-backglass.ts). Du 20 au 27/11 elle était toujours éteinte.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { writeFileAtomic } from './atomicwrite';
import { buttonKeys, COIN_BUTTONS, windowsVk, type ButtonsSource } from './buttons';
import { centeredDmdBand } from './dmdscreen';
import { IniDocument } from './ini';
import type { ButtonId, DmdKind, Rotation } from './model';
import type { ZenGameKey } from './zen';
import { zoneRect } from './zones';

/** Fichier du mode borne de Pinball FX, dans son dossier du mode borne (PinballFxInstall.cabinetDir). */
export const PINBALLFX_CABINET_SETTINGS = 'Settings.ini';

/** Rectangle en pixels physiques, dans le repère du bureau de Windows (origine : écran principal). */
export interface DesktopRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Place des fenêtres du mode borne de Pinball FX : celle du DMD et celle du fronton, si la borne a leur écran. */
export interface PinballFxCabinetLayout {
  dmd?: DesktopRect;
  backglass?: DesktopRect;
}

/**
 * Place des fenêtres du jeu d'après la zone de chaque rôle chez Cyber Pinball. Sur un FullDMD
 * (écran 16:9), le DMD du jeu (points en 4:1) prend la bande 4:1 centrée de sa zone, comme le DMD
 * de VPX ; sur un DMD seul, toute sa zone. `fullZone` : le joueur a choisi toute la zone pour cette table
 * (afficheur couleur plein format des tables récentes de Zen, issue n° 31 du 22/12/2026) : la bande est laissée.
 */
export function pinballFxCabinetLayout(roles: { dmd?: DesktopRect; backglass?: DesktopRect }, dmdKind: DmdKind | undefined, fullZone = false): PinballFxCabinetLayout {
  const out: PinballFxCabinetLayout = {};
  if (roles.dmd) {
    const d = roles.dmd;
    if (dmdKind === 'fulldmd' && !fullZone) {
      const band = zoneRect(centeredDmdBand(d), d);
      out.dmd = { x: d.x + band.x, y: d.y + band.y, width: band.width, height: band.height };
    } else out.dmd = { ...d };
  }
  if (roles.backglass) out.backglass = { ...roles.backglass };
  return out;
}

/**
 * Tables de Zen dont le DMD prend toute la zone du DMD de la borne (<données>\\dmd-pinballfx.json, liste de
 * `table.id`). Seul le joueur sait si l'afficheur d'une table est un écran couleur plein format (Knight Rider,
 * tables récentes) : aucune source du jeu ne le dit de façon fiable, le défaut reste la bande 4:1.
 * Le jeu relit Settings.ini à son lancement : le choix est posé avant chaque partie (frontend.ts).
 */
export const PINBALLFX_DMD_FILE = 'dmd-pinballfx.json';

export function readPinballFxFullDmd(dataDir: string): string[] {
  return diagnosePinballFxFullDmd(dataDir).full;
}

/**
 * La liste des tables à toute la zone du DMD, et ce qui ne va pas dans le fichier (absent = rien à dire) : un joueur
 * qui l'édite à la main et se trompe ne doit pas voir son réglage ignoré sans un mot dans le journal.
 */
export function diagnosePinballFxFullDmd(dataDir: string): { full: string[]; problem?: string } {
  const file = path.join(dataDir, PINBALLFX_DMD_FILE);
  let text: string;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch {
    return { full: [] };
  }
  let raw: { full?: unknown };
  try {
    raw = JSON.parse(text) as { full?: unknown };
  } catch (error) {
    return { full: [], problem: `${PINBALLFX_DMD_FILE} illisible (${(error as Error).message}) : aucune table à toute la zone du DMD` }; // i18n-ignore : message de journal
  }
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.full)) return { full: [], problem: `${PINBALLFX_DMD_FILE} : la liste "full" manque ou n'est pas une liste : aucune table à toute la zone du DMD` }; // i18n-ignore : message de journal
  const full = raw.full.filter((id): id is string => typeof id === 'string');
  const ignored = raw.full.length - full.length;
  return { full, ...(ignored > 0 && { problem: `${PINBALLFX_DMD_FILE} : ${ignored} entrée(s) ignorée(s), ce ne sont pas des identifiants de table (texte)` }) }; // i18n-ignore : message de journal
}

/** Règle le choix d'une table (true : toute la zone du DMD) et rend la nouvelle liste. */
export function savePinballFxFullDmd(dataDir: string, tableId: string, full: boolean): string[] {
  const now = readPinballFxFullDmd(dataDir).filter((id) => id !== tableId);
  if (full) now.push(tableId);
  now.sort();
  writeFileAtomic(path.join(dataDir, PINBALLFX_DMD_FILE), JSON.stringify({ version: 1, full: now }, null, 2) + '\n');
  return now;
}

/**
 * Texte de Settings.ini avec le mode borne activé, les fenêtres du DMD et du fronton du jeu à leur place
 * (celle du fronton éteinte si la borne n'a pas d'écran du fronton) ; undefined si rien ne change. Le
 * reste du fichier est gardé tel quel (IniDocument).
 */
export function pinballFxSettingsWithCabinet(text: string, layout: PinballFxCabinetLayout): string | undefined {
  if (!layout.dmd && !layout.backglass) return undefined;
  const doc = IniDocument.parse(text);
  const set = (section: string, key: string, value: string) => {
    if (doc.get(section, key) !== value) doc.set(section, key, value);
  };
  set('General', 'CabinetEnabled', 'True');
  if (layout.dmd) {
    const rect = layout.dmd;
    set('DotMatrixWindow', 'Enabled', 'True');
    set('DotMatrixWindow', 'PositionX', String(Math.round(rect.x)));
    set('DotMatrixWindow', 'PositionY', String(Math.round(rect.y)));
    set('DotMatrixWindow', 'Width', String(Math.max(1, Math.round(rect.width))));
    set('DotMatrixWindow', 'Height', String(Math.max(1, Math.round(rect.height))));
  }
  // Pendant la partie, le jeu affiche ses propres éléments, comme tous les jeux : sa fenêtre du fronton sur
  // l'écran du fronton (la fenêtre du front-end passe derrière, game-screens.ts). Borne sans fronton : éteinte.
  if (layout.backglass) {
    const rect = layout.backglass;
    set('BackglassWindow', 'Enabled', 'True');
    set('BackglassWindow', 'PositionX', String(Math.round(rect.x)));
    set('BackglassWindow', 'PositionY', String(Math.round(rect.y)));
    set('BackglassWindow', 'Width', String(Math.max(1, Math.round(rect.width))));
    set('BackglassWindow', 'Height', String(Math.max(1, Math.round(rect.height))));
  } else set('BackglassWindow', 'Enabled', 'False');
  const next = doc.toString();
  return next === text ? undefined : next;
}

/**
 * Change un petit fichier de réglages du jeu (dossier Mods\Cabinet) sans en changer l'encodage : un fichier
 * en UTF-16 (BOM FF FE) reste en UTF-16. `change` rend le nouveau texte, ou undefined : rien à changer. Rend le
 * fichier changé, ou undefined (rien à changer, ou pas de fichier : le jeu le crée, on ne l'invente pas).
 */
export function rewriteCabinetIni(file: string, change: (text: string) => string | undefined): string | undefined {
  let raw: Buffer;
  try {
    // lecture entière : réglages du mode borne écrits par le jeu, quelques centaines d'octets
    raw = fs.readFileSync(file);
  } catch {
    return undefined;
  }
  const utf16 = raw.length >= 2 && raw[0] === 0xff && raw[1] === 0xfe;
  const utf8Bom = raw.length >= 3 && raw[0] === 0xef && raw[1] === 0xbb && raw[2] === 0xbf;
  const text = utf16 ? raw.subarray(2).toString('utf16le') : raw.subarray(utf8Bom ? 3 : 0).toString('utf8');
  const next = change(text);
  if (next === undefined) return undefined;
  const body = utf16 ? Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(next, 'utf16le')]) : Buffer.concat([utf8Bom ? Buffer.from([0xef, 0xbb, 0xbf]) : Buffer.alloc(0), Buffer.from(next, 'utf8')]);
  writeFileAtomic(file, body);
  return file;
}

/**
 * Écrit le mode borne dans Settings.ini avant la partie. Rend le fichier changé, ou undefined (rien à
 * changer, ou pas de fichier : le jeu le crée quand le joueur ouvre une fois « Cabinet Support »).
 */
export function applyPinballFxCabinet(cabinetDir: string, layout: PinballFxCabinetLayout): string | undefined {
  return rewriteCabinetIni(path.join(cabinetDir, PINBALLFX_CABINET_SETTINGS), (text) => pinballFxSettingsWithCabinet(text, layout));
}

/** Valeur de forcedDisplayRotation pour une rotation horaire de l'image ; undefined : image droite, rien à forcer. */
export function pinballFxRotationValue(rotation: Rotation): string | undefined {
  return rotation === 0 ? undefined : `Rot_${rotation}`;
}

/**
 * Texte de LocalSettings.cfg avec la rotation forcée `rotation` ; undefined si rien ne change, si
 * l'image est déjà droite (le réglage du joueur est gardé) ou si le fichier n'est pas du JSON lisible.
 * Le reste du fichier est gardé tel quel, avec ses tabulations et ses fins de ligne.
 */
export function pinballFxSettingsWithRotation(text: string, rotation: Rotation): string | undefined {
  const value = pinballFxRotationValue(rotation);
  if (!value) return undefined;
  let doc: Record<string, unknown>;
  try {
    doc = JSON.parse(text) as Record<string, unknown>;
  } catch {
    return undefined;
  }
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) return undefined;
  const video = doc['video'] && typeof doc['video'] === 'object' && !Array.isArray(doc['video']) ? (doc['video'] as Record<string, unknown>) : {};
  if (video['useForcedDisplayRotation'] === true && video['forcedDisplayRotation'] === value) return undefined;
  doc['video'] = { ...video, useForcedDisplayRotation: true, forcedDisplayRotation: value };
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  return JSON.stringify(doc, null, '\t').replace(/\n/g, eol) + (/\r?\n$/.test(text) ? eol : '');
}

/**
 * Fichiers de réglages de Pinball FX (un par boutique : Steam, Epic) sous %LOCALAPPDATA%. `appDir` : le
 * dossier du jeu (« PinballFX » ; Midnight, même moteur et même arborescence, « PinballM », 27/11/2026,
 * non relevé sur une borne : sans ce dossier, rien n'est écrit).
 */
export function pinballFxLocalSettingsFiles(localAppData: string, appDir = 'PinballFX'): string[] {
  const root = path.join(localAppData, appDir, 'Saved', 'PersistentDownloadDir');
  let dirs: string[];
  try {
    dirs = fs.readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
  } catch {
    return [];
  }
  return dirs.map((d) => path.join(root, d, 'LocalSettings.cfg')).filter((f) => fs.existsSync(f));
}

export interface PinballFxRotationChange {
  file: string;
  /** Valeur écrite (« Rot_270 »). */
  value: string;
}

/**
 * Écrit la rotation de la borne dans les réglages de Pinball FX, avant la partie. Rend les fichiers
 * changés ; aucun si l'image est droite, si le jeu n'a encore jamais été ouvert (pas de fichier : il
 * l'écrira à sa première ouverture, la partie suivante le recevra) ou si tout est déjà réglé.
 */
export function applyPinballFxRotation(localAppData: string, rotation: Rotation, appDir = 'PinballFX'): PinballFxRotationChange[] {
  const value = pinballFxRotationValue(rotation);
  if (!value) return [];
  const changed: PinballFxRotationChange[] = [];
  for (const file of pinballFxLocalSettingsFiles(localAppData, appDir)) {
    let text: string;
    try {
      text = fs.readFileSync(file, 'utf8');
    } catch {
      continue;
    }
    const next = pinballFxSettingsWithRotation(text, rotation);
    if (next === undefined) continue;
    writeFileAtomic(file, next);
    changed.push({ file, value });
  }
  return changed;
}

/**
 * Touche (KeyboardEvent.code) que les jeux de Zen reçoivent pour chaque bouton de la borne, d'après
 * leurs commandes par défaut (voir plus haut). Start et lanceur valident (Entrée), Exit et Pause
 * reviennent ou ouvrent la pause (Échap), les MagnaSave montent et descendent dans les fenêtres du
 * jeu (en partie : Vue fronton et Tir droit de Judge Dredd). Crédit, porte du monnayeur, tilt : le jeu
 * n'a pas de commande pour eux. Volume : reste à Cyber Pinball.
 */
export const ZEN_GAME_KEYS: Readonly<Partial<Record<ButtonId, string>>> = {
  leftFlipper: 'ShiftLeft',
  rightFlipper: 'ShiftRight',
  plunger: 'Enter',
  start: 'Enter',
  exit: 'Escape',
  pause: 'Escape',
  leftMagna: 'ArrowUp',
  rightMagna: 'ArrowDown',
  nudgeLeft: 'AltLeft',
  nudgeRight: 'AltRight',
  nudgeCenter: 'Space',
};

/**
 * Touches de plus pour Pinball FX3 : les flèches gauche et droite parcourent ses menus, où Maj ne
 * fait rien ; en partie, Maj lève toujours les flippers.
 */
export const PINBALLFX3_EXTRA_KEYS: Readonly<Partial<Record<ButtonId, string>>> = {
  leftFlipper: 'ArrowLeft',
  rightFlipper: 'ArrowRight',
};

/**
 * Jeux de Zen dont les menus se parcourent aux flèches gauche et droite : Pinball FX3.
 * Pinball FX (2023) se parcourt aux flippers eux-mêmes. Pinball FX Midnight a ses flèches haut et bas
 * seulement dans son menu pause, et Maj y changerait d'onglet : voir pinballfx-menu.ts (28/11/2026 :
 * Maj et flèche ensemble, envoyés à chaque coup de flipper, rendaient ses menus impossibles à parcourir).
 */
export function hasArrowMenus(game?: ZenGameKey): boolean {
  return game === 'pinballfx3';
}

/** Touches d'un rôle dans le jeu de Zen `game` (sans jeu précisé : celles de Pinball FX). */
export function zenGameKeys(game?: ZenGameKey): Partial<Record<ButtonId, string[]>> {
  const out: Partial<Record<ButtonId, string[]>> = {};
  const add = (keys: Readonly<Partial<Record<ButtonId, string>>>) => {
    for (const [id, key] of Object.entries(keys) as [ButtonId, string][]) out[id] = [...(out[id] ?? []), key];
  };
  add(ZEN_GAME_KEYS);
  if (hasArrowMenus(game)) add(PINBALLFX3_EXTRA_KEYS);
  return out;
}

/** Bouton de joystick (jeton de VPX « SDLJoy_… »), pas une touche du clavier. */
export function isJoystickCode(code: string | undefined): code is string {
  return typeof code === 'string' && code.startsWith('SDLJoy_');
}

/**
 * Pour chaque bouton de joystick de la borne, les touches à appuyer dans le jeu de Zen `zenGame` : celles
 * de son rôle en jeu (zenGameKeys ; relevé de l'étape « Boutons », qui ne donne jamais un bouton à deux rôles ; relevé
 * incohérent : touches par défaut, rien à rejouer). Un bouton du clavier n'y est pas (il arrive déjà au jeu).
 */
export function zenJoystickKeys(source: ButtonsSource, zenGame?: ZenGameKey): Map<string, string[]> {
  return joystickKeysFor(source, zenGameKeys(zenGame));
}

/**
 * Pour chaque bouton de joystick de la borne, les touches de son rôle d'après `table` (touches d'un jeu
 * qui ne lit que le clavier : jeux de Zen, Future Pinball). Un bouton du clavier n'y est pas.
 */
export function joystickKeysFor(source: ButtonsSource, table: Partial<Record<ButtonId, string[]>>): Map<string, string[]> {
  const map = new Map<string, string[]>();
  const game = buttonKeys(source?.buttons);
  for (const [id, keys] of Object.entries(table) as [ButtonId, string[]][]) {
    // La touche de pièce du jeu : chacun des monnayeurs de la borne l'envoie, quel que soit le bouton
    // (Crédit à Crédit 4) où il est relevé.
    for (const code of (id === 'credit' ? COIN_BUTTONS : [id]).map((button) => game[button])) {
      if (isJoystickCode(code)) map.set(code, [...new Set([...(map.get(code) ?? []), ...keys])]);
    }
  }
  return map;
}

/**
 * Borne au clavier dans Pinball FX3 : pour chaque flipper relevé au clavier (KeyboardEvent.code), les
 * touches à envoyer en plus de la sienne, qui arrive déjà au jeu (la flèche de son côté, pour les
 * menus). Vide pour un autre jeu, pour un flipper de joystick (zenJoystickKeys envoie déjà les deux)
 * et pour une touche sans code de Windows ou qui est déjà cette flèche.
 */
export function zenKeyboardEchoes(source: ButtonsSource, zenGame?: ZenGameKey): Map<string, string[]> {
  const map = new Map<string, string[]>();
  if (!hasArrowMenus(zenGame)) return map;
  const game = buttonKeys(source?.buttons);
  for (const [id, extra] of Object.entries(PINBALLFX3_EXTRA_KEYS) as [ButtonId, string][]) {
    const code = game[id];
    if (!code || isJoystickCode(code) || code === extra || windowsVk(code) === undefined) continue;
    map.set(code, [...new Set([...(map.get(code) ?? []), extra])]);
  }
  return map;
}

/**
 * Touches tenues d'après les boutons appuyés : compte, par touche, les boutons qui la tiennent. Une
 * touche partagée (Entrée de Start et du lanceur) n'est relâchée qu'au dernier bouton lâché.
 * `press` rend les touches à enfoncer ou à relâcher maintenant.
 */
export class ZenKeyPresser {
  private readonly holders = new Map<string, Set<string>>();
  /** Touches de chaque bouton tenu, prises à l'appui : le relâchement les lâche même si le menu a changé entre-temps. */
  private readonly active = new Map<string, readonly string[]>();
  /** Menu du jeu ouvert : `menuKeys` remplace les touches des boutons qu'il nomme. */
  menuOpen = false;

  constructor(
    private readonly keys: ReadonlyMap<string, readonly string[]>,
    private readonly menuKeys: ReadonlyMap<string, readonly string[]> = new Map(),
  ) {}

  press(button: string, down: boolean): { key: string; down: boolean }[] {
    const out: { key: string; down: boolean }[] = [];
    if (down) this.active.set(button, (this.menuOpen ? this.menuKeys.get(button) : undefined) ?? this.keys.get(button) ?? []);
    const pressed = this.active.get(button) ?? [];
    if (!down) this.active.delete(button);
    for (const key of pressed) {
      const set = this.holders.get(key) ?? new Set<string>();
      const before = set.size;
      if (down) set.add(button);
      else set.delete(button);
      this.holders.set(key, set);
      if (before === 0 && set.size > 0) out.push({ key, down: true });
      if (before > 0 && set.size === 0) out.push({ key, down: false });
    }
    return out;
  }

  /** Touches encore tenues, à relâcher à la fin de la partie (un bouton tenu pendant la fermeture). */
  releaseAll(): string[] {
    const held = [...this.holders].filter(([, set]) => set.size > 0).map(([key]) => key);
    this.holders.clear();
    return held;
  }
}
