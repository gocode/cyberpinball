// Backbox de Future Pinball réparti sur deux écrans (19/12/2026). Une table PinEvent V2 dessine, dans la seule
// fenêtre de fronton du jeu, le translite (haut) ET un panneau (bas : vidéo et DMD façon FullDMD). Sur une borne
// qui a un fronton et un écran de DMD, chacun doit être sur son écran. Le jeu ne sait pas le faire : Cyber Pinball
// découpe la fenêtre du jeu par miniatures DWM (DwmRegisterThumbnail) : la zone du translite va sur notre fenêtre du
// fronton, celle du panneau sur notre fenêtre du DMD, en direct et sans copie d'image.
//
// Les zones : la fenêtre du jeu n'en dit rien, et le .fpt n'a pas de lecteur d'objets du backbox ; l'analyse d'une
// trame serait fragile (un translite sombre, une vidéo noire). On s'appuie donc sur le gabarit de la famille de
// tables, relevé sur la borne en mode BAM « Backglass » (la fenêtre du jeu montre alors tout le backbox, 1920 × 1080,
// centré), en FRACTIONS de la fenêtre : la découpe vaut pour toute taille de fenêtre de même proportion 16/9. Une
// table hors d'une famille connue garde le comportement d'avant (fenêtre du jeu posée sur le fronton, mode Full width).

import type { Rect } from './model';

/** Un rectangle en fractions (0 à 1) de la fenêtre du backbox du jeu. */
export interface FractionRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Les zones d'une famille de tables : le translite (fronton) et le panneau (écran du DMD). */
export interface BackboxZones {
  family: string;
  translite: FractionRect;
  panel: FractionRect;
}

/**
 * PinEvent V2 (relevé sur la borne le 19/12/2026, fenêtre 1920 × 1080, mode « Backglass ») : translite de
 * (460, 0) à (1456, 628), panneau de (692, 738) à (1220, 1020).
 */
export const PINEVENT_V2_ZONES: BackboxZones = {
  family: 'PinEvent V2',
  translite: { x: 460 / 1920, y: 0, width: (1456 - 460) / 1920, height: 628 / 1080 },
  panel: { x: 692 / 1920, y: 738 / 1080, width: (1220 - 692) / 1920, height: (1020 - 738) / 1080 },
};

/** La fenêtre du backbox du jeu doit être ≈ 16/9 (le gabarit en dépend) : écart toléré. */
export const BACKBOX_ASPECT = 16 / 9;
export const BACKBOX_ASPECT_TOLERANCE = 0.02;

/**
 * La famille d'une table d'après son script (et le nom de son fichier) : « PinEvent V2 » s'y annonce
 * (« PinEvent V2 only supports FullDMD », nom des fichiers de réglages, nom de la table). undefined : inconnue.
 */
export function backboxZonesOf(script: string | undefined, tableFile: string): BackboxZones | undefined {
  if (script && /pinevent[ _]*v2/i.test(script)) return PINEVENT_V2_ZONES;
  if (/pinevent[ _]*v2/i.test(tableFile)) return PINEVENT_V2_ZONES;
  return undefined;
}

/** Les fractions appliquées à la zone utile d'une fenêtre (pixels). */
export function backboxZoneRect(zone: FractionRect, window: { width: number; height: number }): Rect {
  const x = Math.round(zone.x * window.width);
  const y = Math.round(zone.y * window.height);
  return { x, y, width: Math.max(1, Math.round((zone.x + zone.width) * window.width) - x), height: Math.max(1, Math.round((zone.y + zone.height) * window.height) - y) };
}

/** `source` agrandi ou réduit pour tenir en entier dans un écran `width` × `height`, centré, proportions gardées. */
export function containRect(source: { width: number; height: number }, screen: { width: number; height: number }): Rect {
  const scale = Math.min(screen.width / source.width, screen.height / source.height);
  const width = Math.round(source.width * scale);
  const height = Math.round(source.height * scale);
  return { x: Math.floor((screen.width - width) / 2), y: Math.floor((screen.height - height) / 2), width, height };
}

/** `source` étiré sur tout l'écran (mode « stretch » : pas de bande noire, proportions du translite non gardées). */
export function stretchRect(screen: { width: number; height: number }): Rect {
  return { x: 0, y: 0, width: screen.width, height: screen.height };
}

/** Une pièce de la découpe : la zone du jeu (source, dans sa fenêtre) montrée sur l'écran d'un de nos rôles (dest, dans cet écran). */
export interface CutPiece {
  role: 'backglass' | 'dmd';
  source: Rect;
  dest: Rect;
}

export interface BackboxCutFacts {
  /** Script de la table (readFpScript) ; undefined : illisible. */
  script: string | undefined;
  tableFile: string;
  /** La borne a un écran de fronton ET un écran de DMD, distincts. */
  backglassScreen: { width: number; height: number } | undefined;
  dmdScreen: { width: number; height: number } | undefined;
  /** Un PuP-Pack utilisable dessine le fronton ou le DMD : il garde ses écrans. */
  packDraws: boolean;
  /** Le cfg de BAM montre tout le backbox (mode « Backglass »). */
  bamShowsAll: boolean;
}

export type BackboxCutDecision = { cut: true; zones: BackboxZones } | { cut: false; reason: 'no-backglass' | 'no-dmd' | 'pup-pack' | 'unknown-family' | 'bam-mode' };

/** Faut-il découper le backbox du jeu sur deux écrans ? Sans raison de le faire, la raison de ne pas le faire. */
export function decideBackboxCut(facts: BackboxCutFacts): BackboxCutDecision {
  if (!facts.backglassScreen) return { cut: false, reason: 'no-backglass' };
  if (!facts.dmdScreen) return { cut: false, reason: 'no-dmd' };
  if (facts.packDraws) return { cut: false, reason: 'pup-pack' };
  const zones = backboxZonesOf(facts.script, facts.tableFile);
  if (!zones) return { cut: false, reason: 'unknown-family' };
  if (!facts.bamShowsAll) return { cut: false, reason: 'bam-mode' };
  return { cut: true, zones };
}

/** La fenêtre du backbox du jeu a-t-elle la proportion que le gabarit suppose ? */
export function backboxWindowFits(window: { width: number; height: number }): boolean {
  if (window.width <= 0 || window.height <= 0) return false;
  return Math.abs(window.width / window.height / BACKBOX_ASPECT - 1) <= BACKBOX_ASPECT_TOLERANCE;
}

/**
 * Les deux pièces de la découpe pour la fenêtre du jeu (zone utile `window`) : le translite sur l'écran du fronton, ÉTIRÉ
 * sur tout l'écran (choix du propriétaire de la borne, 19/12/2026 : pas de bandes noires), le panneau sur l'écran du DMD, tenant en entier
 * (proportions gardées : un DMD étiré serait déformé). [] quand la fenêtre n'a pas la proportion du gabarit.
 */
export function backboxCutPieces(zones: BackboxZones, window: { width: number; height: number }, backglass: { width: number; height: number }, dmd: { width: number; height: number }): CutPiece[] {
  if (!backboxWindowFits(window)) return [];
  const translite = backboxZoneRect(zones.translite, window);
  const panel = backboxZoneRect(zones.panel, window);
  return [
    { role: 'backglass', source: translite, dest: stretchRect(backglass) },
    { role: 'dmd', source: panel, dest: containRect(panel, dmd) },
  ];
}

/**
 * Quand poser la découpe ? Pas pendant le chargement de la table (PinCab, 19/12/2026) : le jeu y affiche son écran
 * d'accueil (logo) dans la fenêtre du backbox ; découpé, le fronton en montrait un morceau rogné et l'écran du DMD
 * restait noir. Le signal est celui que Windows donne lui-même : FP charge la table dans le fil de sa fenêtre, qui ne
 * traite plus ses messages (IsHungAppWindow, la fenêtre « ne répond pas » après 5 s, écrans gelés) ; la table est en
 * jeu quand le fil répond de nouveau. Mesuré sur la borne (MOTU, 656 Mo) : fenêtre « fantôme » pendant tout le
 * chargement, et à la seconde où elle disparaît le DMD et le fronton se redessinent.
 * Une table qui se charge en moins de 5 s ne « ne répond » jamais : sans blocage vu {@link NEVER_HUNG_MS} après la
 * première fenêtre du jeu (largement plus que les 5 s de Windows), elle est tenue pour chargée.
 */
export const LOAD_STEADY_TICKS = 2;
export const NEVER_HUNG_MS = 12000;

export type BackboxLoadVerdict = { ready: false } | { ready: true; reason: 'answers-again' | 'never-hung' };

export interface BackboxLoadGate {
  /** Un relevé (chaque seconde) : `windows` = le jeu a ses fenêtres, `hung` = l'une d'elles ne répond plus, `now` en ms. */
  step(obs: { windows: boolean; hung: boolean; now: number }): BackboxLoadVerdict;
  /** Le jeu a-t-il déjà été vu bloqué ? (pour le journal) */
  hungSeen(): boolean;
}

/** Porte de chargement : une fois « prête » elle le reste (pas de retour en arrière en pleine partie). */
export function createBackboxLoadGate(): BackboxLoadGate {
  let firstSeen: number | undefined;
  let hungSeen = false;
  let answering = 0;
  let verdict: BackboxLoadVerdict = { ready: false };
  return {
    hungSeen: () => hungSeen,
    step({ windows, hung, now }) {
      if (verdict.ready) return verdict;
      if (!windows) return verdict;
      firstSeen ??= now;
      if (hung) {
        hungSeen = true;
        answering = 0;
        return verdict;
      }
      answering++;
      if (hungSeen && answering >= LOAD_STEADY_TICKS) verdict = { ready: true, reason: 'answers-again' };
      else if (!hungSeen && now - firstSeen >= NEVER_HUNG_MS) verdict = { ready: true, reason: 'never-hung' };
      return verdict;
    },
  };
}

/** Le message du journal quand la découpe n'a pas lieu. */
export function describeBackboxCutSkipped(reason: Extract<BackboxCutDecision, { cut: false }>['reason']): string {
  switch (reason) {
    case 'no-backglass':
      return 'pas d\'écran de fronton'; // i18n-ignore : journal
    case 'no-dmd':
      return 'pas d\'écran de DMD'; // i18n-ignore : journal
    case 'pup-pack':
      return 'un PuP-Pack dessine les écrans'; // i18n-ignore : journal
    case 'unknown-family':
      return 'famille de table sans gabarit des zones du backbox'; // i18n-ignore : journal
    case 'bam-mode':
      return 'le mode du fronton de BAM ne montre pas tout le backbox'; // i18n-ignore : journal
  }
}
