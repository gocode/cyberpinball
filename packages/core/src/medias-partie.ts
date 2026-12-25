// Médias en partie : ce qui se dessine sur chaque écran, dans quel ordre, et pourquoi (14/12/2026).
//
// Avant : quatorze écrivains posaient chacun leurs clés (Priority.PUP à 100, 0 ou -1, Priority.B2S à 0, incrustation…),
// chacun avec sa trace, à des moments différents, et un choix du joueur se devinait d'après le .ini de la table : double DMD,
// FullDMD éteint par une place enregistrée, DMD absent d'un coup. Ici une seule fonction pure décide, d'après les faits
// relevés une fois avant la partie et les choix enregistrés du joueur ; les écrivains n'appliquent que sa décision.
//
// Le modèle est celui de VPX : pour chaque fenêtre, VPX essaie les sources par Priority.<source> décroissante et garde la
// première qui dessine (player.cpp, OnAuxRendererChanged) ; une priorité négative retire la source. La décision est donc,
// pour chaque écran, une liste ordonnée d'éléments ; le fond (média de la table montré par Cyber Pinball) est derrière.
//
// Règles du DMD (la première qui s'applique fixe l'ordre ; le choix du joueur s'applique ensuite, élément par élément) :
//   D1  le .directb2s a un FullDMD avec ses afficheurs de score : lui seul, sans incrustation (Back to the Future) ;
//   D2a le pack dessine dans la fenêtre et écrit le score, ou la table n'a pas de DMD : le pack ;
//   D2b le pack dessine sans écrire le score, la table a un DMD : le pack et le score dans un rectangle (Aerosmith, Elvira) ;
//   D3  le .directb2s montre le score sur son fond, sans FullDMD ni pack : pas de points, le média FullDMD (brentgl #21) ;
//   D4  le .directb2s a un FullDMD sans afficheurs : ce FullDMD et les points incrustés ;
//   D5  le média FullDMD a un cadre : les points posés dans ce cadre (habillage, Star Wars) ;
//   D6  sinon : les points.
//   S1  table UnSpike : l'image du jeu Stern a sa fenêtre sur l'écran du DMD ; ni points ni pack (la fenêtre vide de VPX
//       faisait du noir autour de l'image 16:9, Grille du fronton, PinCab 22/12/2026).
// Principes : le choix du joueur est enregistré, jamais deviné d'après un .ini (P1) ; les clés de source sont à Cyber
// Pinball, recalculées à chaque partie (P2) ; le score ne s'affiche qu'une fois (P3) ; jamais d'écran noir quand la table a
// de quoi le remplir (P4) ; la place ne change pas la source (P5) ; le choix du joueur l'emporte, le masquage automatique ne
// touche jamais une fenêtre où dessine un pack (P6).

import { IniDocument } from './ini';
import type { TableInfoFile } from './tables';
import { VPX_RENDERER_PRIORITIES, type VpxAncillarySection } from './vpx';

export type DisplayScreen = 'backglass' | 'dmd' | 'topper' | 'playfield';
export const DISPLAY_SCREENS: readonly DisplayScreen[] = ['backglass', 'dmd', 'topper', 'playfield'];

/** pup : écran du PuP-Pack ; b2s : image du .directb2s (sur le DMD, son FullDMD) ; points : DMD de la table ; fond : média de la table ; pupscreen<n> : écran du pack copié sur le plateau. */
export type DisplayElementId = 'pup' | 'b2s' | 'points' | 'fond' | `pupscreen${number}`;

/** Écran du DMD de la borne : FullDMD (16:9), bande 4:1, ou aucun (le DMD va dans le fronton). */
export type DmdScreenKind = 'fulldmd' | 'dmd41' | 'none';

/** Ce que la décision lit, relevé une fois avant la partie, après les réparations qui changent les fichiers. */
export interface DisplayFacts {
  cabinet: {
    dmd: DmdScreenKind;
    topper: boolean;
    /**
     * La Grille du fronton montre le DMD dans sa zone (dmdMedia « DMD ») : la fenêtre du DMD est une bande de DMD, jamais
     * l'écran FullDMD d'un PuP-Pack (le fond doré des Gardiens de la Galaxie en partie, PinCab 22/12/2026).
     */
    grille?: boolean;
  };
  /** Le script dessine un DMD (ROM, FlexDMD, UltraDMD : ScriptFacts.drawsDmd). */
  drawsDmd: boolean;
  /** Table UnSpike : le jeu Stern montre son écran dans sa propre fenêtre, posée sur l'écran du DMD (unspike-screen.ts). */
  stern?: boolean;
  /** Le .directb2s de la table ; absent : elle n'en a pas (ou il est illisible). */
  b2s?: {
    /** Il a une image FullDMD (DMDImage). */
    fullDmd: boolean;
    /** Ce FullDMD porte les afficheurs du score (b2sDmdScore ; détecté, peut être faux). */
    fullDmdScore: boolean;
    /** Son fond montre le score (dmdRepeatsBackglassScore ; détecté, peut être faux). */
    backglassScore: boolean;
    /** Il porte lui-même un <DMD> (<Displays>, VPX 10.9) : le plugin B2S y dessine le DMD sans notre aide (b2sHasDmdDisplay). */
    ownDmd?: boolean;
  };
  /** Le PuP-Pack que la partie lance ; absent : aucun. */
  pack?: {
    /** Il dessine sur le fronton, dans la fenêtre du DMD de cette borne, sur le topper. */
    backglass: boolean;
    dmd: boolean;
    /** Ce qu'il dessine dans la fenêtre du DMD est son écran FullDMD (5, 16:9), pas un DMD (1). */
    dmdFull?: boolean;
    topper: boolean;
    /** Écrans du pack copiés sur des flashers du plateau (PUPSCREEN<n>). */
    playfield: readonly number[];
    /** Le script du pack écrit le score lui-même (détecté d'après ses labels, peut être faux). */
    writesScore: boolean;
  };
  /** Médias de la table pour le fond de partie. */
  media: {
    backglass: boolean;
    fullDmd: boolean;
    /** Le média FullDMD a un cadre où poser le DMD (habillage). */
    fullDmdFrame: boolean;
    topper: boolean;
  };
  /** Le plugin de Cyber Pinball sait tenir la fenêtre du DMD (pack, score dans un rectangle, ou l'un des deux). */
  pluginCapable: boolean;
  /**
   * Le plugin B2S de ce VPX incruste les points du DMD dans l'image FullDMD du .directb2s (ScoreViewDMDOverlay, VPX 10.8.1).
   * false : VPX 10.9 ne le fait plus sans un <DMD> écrit dans le .directb2s (B2SDataModel : sans lui, la découpe reste noire,
   * brentgl #29) ; absent : oui.
   */
  b2sOverlay?: boolean;
}

export interface ElementOptions {
  /** b2s : les points du DMD incrustés dans son image (ScoreViewDMDOverlay, BackglassDMDOverlay). */
  overlay?: boolean;
  /** pup sur le DMD : le score de la table dessiné dans un rectangle du pack (plugin de Cyber Pinball). */
  scoreRect?: boolean;
  /** fond du DMD : la fenêtre de VPX posée dans le cadre du média FullDMD. */
  dressing?: boolean;
}

/** Choix du joueur pour un écran d'une table (outil « éléments affichés », menu en partie). */
export interface ScreenChoice {
  /** Ordre voulu ; les éléments qui n'y sont pas suivent, dans l'ordre automatique. */
  order?: readonly DisplayElementId[];
  hidden?: readonly DisplayElementId[];
  shown?: readonly DisplayElementId[];
  options?: Partial<Record<DisplayElementId, ElementOptions>>;
}
export type DisplayChoices = Partial<Record<DisplayScreen, ScreenChoice>>;

/** Règle qui a fixé l'ordre d'un écran. */
export type DisplayRule = 'D1' | 'D2a' | 'D2b' | 'D3' | 'D4' | 'D5' | 'D6' | 'S1' | 'F1' | 'F2' | 'F3' | 'T1' | 'T2' | 'P1' | 'sans-dmd' | 'sans-ecran';

export interface PlannedElement {
  id: DisplayElementId;
  visible: boolean;
  options: ElementOptions;
  /** La règle, ou le joueur quand il a changé la place, la visibilité ou une option de cet élément. */
  reason: DisplayRule | 'joueur';
}

export interface ScreenPlan {
  rule: DisplayRule;
  /** Dans l'ordre : le premier visible qui a quelque chose à dessiner prend l'écran ; le fond est toujours le dernier. */
  elements: PlannedElement[];
}

export type DisplayPlan = Record<DisplayScreen, ScreenPlan>;

const el = (id: DisplayElementId, rule: DisplayRule, options: ElementOptions = {}, visible = true): PlannedElement => ({ id, visible, options, reason: rule });

/** Le .directb2s de ce VPX ne peut pas montrer les points dans son image FullDMD : 10.9 sans <DMD> dans le fichier, sans afficheurs de score. */
function b2sBlind(f: DisplayFacts): boolean {
  return f.b2sOverlay === false && Boolean(f.b2s?.fullDmd) && !f.b2s!.fullDmdScore && !f.b2s!.ownDmd;
}

/** L'ordre automatique de la fenêtre du DMD. */
function dmdDefault(f: DisplayFacts): ScreenPlan {
  if (f.cabinet.dmd === 'none') return { rule: 'sans-ecran', elements: [] };
  const fullDmd = f.cabinet.dmd === 'fulldmd';
  // Sur une bande 4:1, jamais d'image FullDMD (B2S y est à 0, vpx.ts DMD_ONLY_PRIORITIES), ni d'habillage.
  const b2sFull = fullDmd && Boolean(f.b2s?.fullDmd);
  // Bande de la Grille : un pack fait pour le FullDMD n'y entre pas ; il reste masqué (VPX ne le montre pas, le plugin le garde
  // dessous) et le DMD de la table prend la fenêtre. Le joueur peut le remettre (réglage du score, éléments affichés).
  const packOutOfBand = Boolean(f.pack?.dmd && f.cabinet.grille && f.pack.dmdFull);
  const pack = Boolean(f.pack?.dmd) && !packOutOfBand;
  const fond = fullDmd && f.media.fullDmd;
  // Sans incrustation possible (VPX 10.9), l'image FullDMD du .directb2s ne peut pas porter les points : si le média FullDMD
  // de la table a un cadre, elle reste masquée et les points vont dans ce cadre, comme sans .directb2s (D5). Un .directb2s qui
  // porte son propre <DMD>, ou une table sans cadre, ne changent pas (D4).
  const hideB2s = b2sFull && b2sBlind(f) && fond && f.media.fullDmdFrame;
  const tail = (rule: DisplayRule, opts: { b2s?: ElementOptions; points?: boolean } = {}): PlannedElement[] => [
    ...(b2sFull ? [el('b2s', rule, opts.b2s ?? { overlay: false }, !hideB2s)] : []),
    el('points', rule, {}, opts.points ?? true),
    ...(fond ? [el('fond', rule)] : []),
  ];
  const packEl = (rule: DisplayRule, scoreRect: boolean): PlannedElement => el('pup', rule, { scoreRect });
  // S1 : le jeu Stern dessine dans sa fenêtre ; celle du DMD de VPX, vide, reste rangée. Le fond peut rester derrière.
  if (f.stern) return { rule: 'S1', elements: [...(f.pack?.dmd ? [el('pup', 'S1', {}, false)] : []), ...tail('S1', { points: false })] };
  if (b2sFull && f.b2s!.fullDmdScore) {
    // D1 : le FullDMD prévu pour la table, ses afficheurs portent le score ; incruster les points le doublerait.
    return { rule: 'D1', elements: [el('b2s', 'D1', { overlay: false }), ...(pack ? [packEl('D1', false)] : []), el('points', 'D1'), ...(fond ? [el('fond', 'D1')] : [])] };
  }
  if (pack) {
    const withRect = !f.pack!.writesScore && f.drawsDmd;
    // Sans le plugin, pas de rectangle : le pack garde la fenêtre (mettre les points devant éteignait un pack fait pour le
    // FullDMD, brentgl #22).
    if (withRect && f.pluginCapable) return { rule: 'D2b', elements: [packEl('D2b', true), ...tail('D2b')] };
    return { rule: 'D2a', elements: [packEl('D2a', false), ...tail('D2a')] };
  }
  if (packOutOfBand) return { rule: 'D6', elements: [el('pup', 'D6', {}, false), ...tail('D6')] };
  if (f.b2s?.backglassScore && !b2sFull) {
    // D3 : le fond du .directb2s montre déjà le score (P3) ; le média FullDMD remplit la fenêtre (P4).
    return { rule: 'D3', elements: [el('points', 'D3', {}, false), ...(fond ? [el('fond', 'D3')] : [])] };
  }
  if (b2sFull && !hideB2s) return { rule: 'D4', elements: [el('b2s', 'D4', { overlay: true }), el('points', 'D4'), ...(fond ? [el('fond', 'D4')] : [])] };
  if (fond && f.media.fullDmdFrame) return { rule: 'D5', elements: [...(hideB2s ? [el('b2s', 'D5', { overlay: false }, false)] : []), el('points', 'D5'), el('fond', 'D5', { dressing: true })] };
  return { rule: 'D6', elements: tail('D6') };
}

function backglassDefault(f: DisplayFacts): ScreenPlan {
  const rule: DisplayRule = f.pack?.backglass ? 'F1' : f.b2s ? 'F2' : 'F3';
  // Pas d'écran DMD : les points vont dans le fronton, incrustés dans l'image du .directb2s.
  const overlay = f.cabinet.dmd === 'none' && f.drawsDmd;
  return {
    rule,
    elements: [
      ...(f.pack?.backglass ? [el('pup', rule)] : []),
      ...(f.b2s ? [el('b2s', rule, overlay ? { overlay: true } : {})] : []),
      ...(f.media.backglass ? [el('fond', rule)] : []),
    ],
  };
}

function topperDefault(f: DisplayFacts): ScreenPlan {
  if (!f.cabinet.topper) return { rule: 'T2', elements: [] };
  const rule: DisplayRule = f.pack?.topper ? 'T1' : 'T2';
  return { rule, elements: [...(f.pack?.topper ? [el('pup', rule)] : []), ...(f.media.topper ? [el('fond', rule)] : [])] };
}

function playfieldDefault(f: DisplayFacts): ScreenPlan {
  return { rule: 'P1', elements: (f.pack?.playfield ?? []).map((n) => el(`pupscreen${n}`, 'P1')) };
}

/** Le choix du joueur, élément par élément ; le fond reste le dernier (il est derrière la fenêtre de VPX). */
function applyChoice(plan: ScreenPlan, choice: ScreenChoice | undefined): ScreenPlan {
  if (!choice) return plan;
  const byId = new Map(plan.elements.map((e) => [e.id, { ...e, options: { ...e.options } }]));
  const ordered: PlannedElement[] = [];
  for (const id of choice.order ?? []) {
    const e = byId.get(id);
    if (e && !ordered.includes(e)) ordered.push(e);
  }
  const rest = plan.elements.map((e) => byId.get(e.id)!).filter((e) => !ordered.includes(e));
  const elements = [...ordered, ...rest];
  const fondAt = elements.findIndex((e) => e.id === 'fond');
  if (fondAt >= 0) elements.push(elements.splice(fondAt, 1)[0]!);
  const before = plan.elements.map((e) => e.id);
  elements.forEach((e, i) => {
    let mine = Boolean(choice.order?.length) && before.indexOf(e.id) !== i;
    if (choice.hidden?.includes(e.id) && e.visible) {
      e.visible = false;
      mine = true;
    }
    if (choice.shown?.includes(e.id) && !e.visible) {
      e.visible = true;
      mine = true;
    }
    const opts = choice.options?.[e.id];
    if (opts) {
      for (const [k, v] of Object.entries(opts) as [keyof ElementOptions, boolean | undefined][]) {
        if (v === undefined || e.options[k] === v) continue;
        e.options[k] = v;
        mine = true;
      }
    }
    if (mine) e.reason = 'joueur';
  });
  return { rule: plan.rule, elements };
}

/** La décision : pour chaque écran, les éléments dans l'ordre, visibles ou masqués, avec leurs options et leur raison. */
export function decideDisplays(facts: DisplayFacts, choices: DisplayChoices = {}): DisplayPlan {
  return {
    backglass: applyChoice(backglassDefault(facts), choices.backglass),
    dmd: applyChoice(dmdDefault(facts), choices.dmd),
    topper: applyChoice(topperDefault(facts), choices.topper),
    playfield: applyChoice(playfieldDefault(facts), choices.playfield),
  };
}

/** Le premier élément visible d'un écran : celui qui le remplit quand il a quelque chose à dessiner. */
export function firstShown(plan: ScreenPlan): PlannedElement | undefined {
  return plan.elements.find((e) => e.visible);
}

/**
 * Ligne de journal quand la découpe du DMD reste vide : l'image FullDMD du .directb2s est le premier élément visible de la
 * fenêtre du DMD, VPX n'y incruste pas les points (10.9) et ses afficheurs ne portent pas le score. Rien (undefined) sinon.
 * Cas du joueur qui montre l'image lui-même (choix enregistré) : la décision automatique ne le produit plus.
 */
export function emptyCutoutLine(facts: DisplayFacts, plan: DisplayPlan): string | undefined {
  if (facts.cabinet.dmd !== 'fulldmd' || !b2sBlind(facts)) return undefined;
  const first = firstShown(plan.dmd);
  if (first?.id !== 'b2s') return undefined;
  return 'découpe du DMD vide : l\'image FullDMD du .directb2s passe avant les points et ce VPX (10.9) ne les y incruste plus'; // i18n-ignore : journal
}

// --- Traduction en réglages de VPX -----------------------------------------------------------------------------------------

/** Clés de source que Cyber Pinball tient dans le .ini de la table (P2) : posées, ou retirées quand elles valent le réglage général. */
export const DISPLAY_OWN_KEYS: Readonly<Record<string, readonly string[]>> = {
  Backglass: ['Priority.PUP', 'Priority.B2S'],
  ScoreView: ['Priority.PUP', 'Priority.B2S', 'Priority.ScoreView', 'Priority.Nixie', 'Priority.CyberPinballDmd.Pup'],
  Topper: ['Priority.PUP'],
  'Plugin.B2S': ['ScoreViewDMDOverlay', 'BackglassDMDOverlay'],
};

/** Priorité selon la place parmi les sources de VPX d'un écran : celles du réglage général dans l'ordre habituel (vpx.ts). */
const SLOT_PRIORITIES = [100, 50, 10, 5];

/** Ce que le plugin de Cyber Pinball montre au départ dans la fenêtre du DMD (ScoreShown, dmdpupscore.ts). */
export type PluginShown = 'both' | 'pack' | 'score';

export interface VpxDisplaySettings {
  /** Valeur voulue de chaque clé tenue, par section ; undefined : la clé n'a pas à être dans le .ini de la table. */
  keys: Record<string, Record<string, string | undefined>>;
  /** Le plugin de Cyber Pinball tient la fenêtre du DMD, et ce qu'il y montre au départ. */
  plugin?: PluginShown;
  /** Aucune source de VPX visible dans la fenêtre du DMD : elle est rangée, le fond de Cyber Pinball se voit (P4). */
  parkDmd: boolean;
  /** La fenêtre du DMD est posée dans le cadre du média FullDMD. */
  dressing: boolean;
}

const VPX_SOURCE: Partial<Record<DisplayElementId, readonly string[]>> = { pup: ['PUP'], b2s: ['B2S'], points: ['ScoreView', 'Nixie'] };

function screenPriorities(plan: ScreenPlan, section: VpxAncillarySection, plugin: boolean): Record<string, string> {
  const out: Record<string, string> = {};
  const sources = plan.elements.filter((e) => VPX_SOURCE[e.id]);
  // L'ordre habituel garde les priorités du réglage général (rien à écrire dans le .ini de la table) ; un autre ordre prend
  // les places 100, 50, 10.
  const general = (e: PlannedElement): number | undefined => (e.id === 'pup' && plugin ? undefined : VPX_RENDERER_PRIORITIES[section][VPX_SOURCE[e.id]![0]!]);
  const shown = sources.filter((e) => e.visible).map(general);
  const keepGeneral = shown.every((v, i) => v !== undefined && (i === 0 || v < shown[i - 1]!));
  sources.forEach((e, i) => {
    const slot = String(keepGeneral ? (general(e) ?? 0) : (SLOT_PRIORITIES[i] ?? 1));
    if (e.id === 'pup' && plugin) {
      // Le plugin dessine le pack lui-même ; masqué, il garde sa place et laisse la fenêtre au suivant (« score »), ce que le
      // menu en partie peut changer sans relancer VPX.
      out['Priority.PUP'] = '-1';
      out['Priority.CyberPinballDmd.Pup'] = slot;
      return;
    }
    for (const id of VPX_SOURCE[e.id]!) out[`Priority.${id}`] = e.visible ? slot : '-1';
  });
  return out;
}

/** Les réglages de VPX qui donnent la décision. */
export function vpxDisplaySettings(plan: DisplayPlan, facts: DisplayFacts): VpxDisplaySettings {
  const dmd = plan.dmd;
  const pup = dmd.elements.find((e) => e.id === 'pup');
  const plugin = Boolean(pup && facts.pluginCapable);
  const b2sDmd = dmd.elements.find((e) => e.id === 'b2s');
  const b2sBg = plan.backglass.elements.find((e) => e.id === 'b2s');
  const fond = dmd.elements.find((e) => e.id === 'fond');
  const keys: VpxDisplaySettings['keys'] = {
    Backglass: screenPriorities(plan.backglass, 'Backglass', false),
    ScoreView: screenPriorities(dmd, 'ScoreView', plugin),
    Topper: screenPriorities(plan.topper, 'Topper', false),
    'Plugin.B2S': {
      ...(b2sDmd && !(facts.b2sOverlay === false && !facts.b2s?.ownDmd) && { ScoreViewDMDOverlay: b2sDmd.options.overlay ? '1' : '0' }),
      ...(b2sBg && facts.cabinet.dmd === 'none' && { BackglassDMDOverlay: b2sBg.options.overlay ? '1' : '0' }),
    },
  };
  const vpxShown = dmd.elements.some((e) => e.visible && VPX_SOURCE[e.id]);
  return {
    keys,
    ...(plugin && { plugin: !pup!.visible ? 'score' : pup!.options.scoreRect ? 'both' : 'pack' }),
    parkDmd: facts.cabinet.dmd !== 'none' && dmd.elements.length > 0 && !vpxShown,
    dressing: Boolean(fond?.visible && fond.options.dressing),
  };
}

/**
 * Le .ini de la table avec les clés tenues (DISPLAY_OWN_KEYS) à leur valeur : posée quand elle diffère du réglage général
 * (`globals`, lu dans VPinballX.ini), retirée sinon, comme VPX ne garde pas dans un .ini de table une valeur égale à la
 * valeur générale. Une clé tenue sans valeur voulue est retirée : une ligne de priorité sans trace (Stargate) n'est jamais
 * prise pour un choix du joueur (P1). undefined : rien ne change ; '' : le .ini n'a plus rien.
 */
export function iniWithDisplayKeys(iniText: string, settings: VpxDisplaySettings, globals: (section: string, key: string) => string | undefined): string | undefined {
  const doc = IniDocument.parse(iniText);
  let changed = false;
  for (const [section, keys] of Object.entries(DISPLAY_OWN_KEYS)) {
    for (const key of keys) {
      const wanted = settings.keys[section]?.[key];
      const current = doc.get(section, key)?.trim();
      const global = globals(section, key)?.trim();
      if (wanted !== undefined && wanted !== global) {
        if (current !== wanted) {
          doc.set(section, key, wanted);
          changed = true;
        }
      } else if (current !== undefined) {
        doc.remove(section, key);
        changed = true;
      }
    }
  }
  if (!changed) return undefined;
  return doc.entries().length ? doc.toString() : '';
}

// --- Choix du joueur enregistrés --------------------------------------------------------------------------------------------

const ELEMENT_ID = /^(pup|b2s|points|fond|pupscreen\d+)$/;
const idList = (v: unknown): DisplayElementId[] | undefined => (Array.isArray(v) ? (v.filter((x) => typeof x === 'string' && ELEMENT_ID.test(x)) as DisplayElementId[]) : undefined);

/** Les choix d'un écran tels que le .info les garde (CyberPinball.medias.choix), lus sans faire confiance au fichier. */
function storedScreenChoice(raw: unknown): ScreenChoice | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const options: Partial<Record<DisplayElementId, ElementOptions>> = {};
  if (r.options && typeof r.options === 'object') {
    for (const [id, o] of Object.entries(r.options as Record<string, unknown>)) {
      if (!ELEMENT_ID.test(id) || !o || typeof o !== 'object') continue;
      const picked: ElementOptions = {};
      for (const k of ['overlay', 'scoreRect', 'dressing'] as const) if (typeof (o as Record<string, unknown>)[k] === 'boolean') picked[k] = (o as Record<string, boolean>)[k];
      options[id as DisplayElementId] = picked;
    }
  }
  const choice: ScreenChoice = {
    ...(idList(r.order) && { order: idList(r.order) }),
    ...(idList(r.hidden) && { hidden: idList(r.hidden) }),
    ...(idList(r.shown) && { shown: idList(r.shown) }),
    ...(Object.keys(options).length && { options }),
  };
  return Object.keys(choice).length ? choice : undefined;
}

/**
 * Les choix du joueur pour une table : ceux de l'outil « éléments affichés » (CyberPinball.medias.choix), et ceux d'avant,
 * repris tels quels : le réglage du score du menu en partie (dmdScore) et la place du DMD (masquée par le joueur, ou
 * réglée visible). Un DMD masqué par Cyber Pinball (b2sDmdHide, même date que la place) n'est pas un choix : la règle D3
 * le décide désormais. Un écran que l'outil a réglé remplace ce qu'en disaient les réglages d'avant.
 */
export function legacyDisplayChoices(info: TableInfoFile, place: { hidden?: boolean; at?: string } | undefined, configuration: string | undefined): DisplayChoices {
  const own = (info.CyberPinball ?? {}) as Record<string, unknown>;
  const dmd: { order?: DisplayElementId[]; hidden?: DisplayElementId[]; shown?: DisplayElementId[]; options?: Partial<Record<DisplayElementId, ElementOptions>> } = {};
  const mode = own.dmdScore;
  if (mode === 'pack' || mode === 'both') {
    dmd.order = ['pup'];
    dmd.shown = ['pup'];
    dmd.options = { pup: { scoreRect: mode === 'both' } };
  }
  if (mode === 'score') dmd.hidden = ['pup'];
  const autoAt = configuration ? (own.b2sDmdHide as Record<string, unknown> | undefined)?.[configuration] : undefined;
  if (place?.hidden && !(typeof autoAt === 'string' && place.at === autoAt)) dmd.hidden = ['pup', 'b2s', 'points'];
  else if (place && !place.hidden) dmd.shown = [...(dmd.shown ?? []), 'points'];
  const choices: DisplayChoices = Object.keys(dmd).length ? { dmd } : {};
  const stored = (own.medias as Record<string, unknown> | undefined)?.choix;
  if (stored && typeof stored === 'object') {
    for (const screen of DISPLAY_SCREENS) {
      const c = storedScreenChoice((stored as Record<string, unknown>)[screen]);
      if (c) choices[screen] = c;
    }
  }
  return choices;
}
