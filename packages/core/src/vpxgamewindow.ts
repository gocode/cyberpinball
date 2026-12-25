// Reconnaissance des fenêtres de jeu de VPX : la SEULE place où un titre de fenêtre de VPX est écrit.
//
// Pourquoi (24/12/2026, borne de Davidaames, préversion 0.3.1-essai.52) : le titre « Visual Pinball Player » était
// recopié à quatre endroits et comparé exactement. VPX 10.9.0-7468 titre sa fenêtre « <fichier>.vpx - Visual Pinball »
// (classe Windows VPPlayer) : la table tournait (« Startup done », 59,8 images/s), Cyber Pinball ne voyait aucune
// fenêtre de jeu, laissait la vidéo de chargement devant et tuait VPX après 90 s. Les titres changent d'une
// révision à l'autre ; la classe VPPlayer et le suffixe « - Visual Pinball » les couvrent. Garde de test :
// vpxgamewindow.test.ts interdit tout titre de VPX en dur hors de ce module.
//
// Titres relevés : 10.8.1 et 10.9.0-7328 « Visual Pinball Player » (Window.cpp) ; 10.9.0-7468 « <fichier>.vpx -
// Visual Pinball », classe VPPlayer (journal de la borne). Les fenêtres annexes (Backglass, Score View, Topper) et
// l'aperçu VR gardent leur titre propre ; les fenêtres B2S, DMD et PuP n'ont jamais ce titre ni cette classe.

/** Classe des boîtes de dialogue Windows (MessageBox, CDialog). */
export const DIALOG_CLASS = '#32770';

/** Classe Windows de la fenêtre de jeu de VPX 10.9 (7468 et suivantes). */
export const VPX_PLAYER_CLASS = 'VPPlayer';

/** Classes des fenêtres de l'éditeur de VPX : jamais la fenêtre de jeu, quel que soit leur titre. */
const VPX_EDITOR_CLASSES: readonly string[] = ['VPinball', 'CVFrame'];

/** Titre de l'aperçu de la VR : la fenêtre de jeu d'une partie dans le casque. */
export const VPX_VR_PREVIEW_TITLE = 'Visual Pinball VR Preview';

/** Titres des fenêtres annexes de VPX (Window.cpp), et le rôle dont chacune occupe l'écran. */
export const VPX_ANCILLARY_TITLES = {
  'Visual Pinball Backglass': 'backglass',
  'Visual Pinball Score View': 'dmd',
  'Visual Pinball Topper': 'topper',
} as const;

/** Fenêtre de VPX qui dessine son DMD (plugin ScoreView) : sert à fabriquer un titre d'essai ; pour reconnaître la fenêtre, vpxAncillaryRole. */
export const VPX_SCORE_VIEW_TITLE = 'Visual Pinball Score View';

/** Titre de la fenêtre de jeu de VPX jusqu'à 10.9.0-7328. */
const PLAYER_TITLE = 'Visual Pinball Player';
/** Titre sans fichier de la fenêtre de jeu de 10.9.0-7468 : « <fichier>.vpx - Visual Pinball ». */
const BARE_TITLE = 'Visual Pinball';
const FILE_PREFIX = /^.+?\s-\s+(Visual Pinball(?:\s.+)?)$/;

export interface VpxWindowLike {
  title: string;
  /** Classe Windows, quand l'appelant la connaît. */
  className?: string;
}

/** Tous les titres exacts de fenêtres de jeu connus (jeu, annexes, aperçu VR), pour les tests et l'inventaire. */
export const VPX_GAME_TITLES = [PLAYER_TITLE, ...Object.keys(VPX_ANCILLARY_TITLES), VPX_VR_PREVIEW_TITLE] as readonly string[];

type Kind = 'player' | 'ancillary' | 'vr' | undefined;

function kindOf(w: VpxWindowLike): Kind {
  const className = (w.className ?? '').trim();
  const title = w.title.trim();
  if (className === DIALOG_CLASS || VPX_EDITOR_CLASSES.includes(className)) return undefined;
  const prefixed = FILE_PREFIX.exec(title);
  const base = prefixed ? prefixed[1]! : title;
  if (Object.hasOwn(VPX_ANCILLARY_TITLES, base)) return 'ancillary';
  if (base === VPX_VR_PREVIEW_TITLE) return 'vr';
  if (base === PLAYER_TITLE) return 'player';
  if (className === VPX_PLAYER_CLASS) return 'player';
  if (prefixed && base === BARE_TITLE) return 'player';
  return undefined;
}

/** La fenêtre de jeu (le playfield) d'une partie à l'écran, quelle que soit la révision de VPX. Ni l'éditeur, ni une annexe, ni l'aperçu VR. */
export const isVpxPlayerWindow = (w: VpxWindowLike): boolean => kindOf(w) === 'player';

/** La fenêtre de la partie : le playfield, ou l'aperçu VR quand la partie est dans le casque. */
export const isVpxPlayWindow = (w: VpxWindowLike): boolean => {
  const k = kindOf(w);
  return k === 'player' || k === 'vr';
};

/** L'aperçu VR : la partie est dans le casque. */
export const isVpxVrWindow = (w: VpxWindowLike): boolean => kindOf(w) === 'vr';

/** Une fenêtre de jeu de VPX quelconque : playfield, aperçu VR ou annexe (Backglass, Score View, Topper). */
export const isVpxGameWindow = (w: VpxWindowLike): boolean => kindOf(w) !== undefined;

/** Rôle d'une fenêtre annexe de VPX (Backglass, Score View, Topper), sinon rien. */
export function vpxAncillaryRole(w: VpxWindowLike): 'backglass' | 'dmd' | 'topper' | undefined {
  if (kindOf(w) !== 'ancillary') return undefined;
  const title = w.title.trim();
  return VPX_ANCILLARY_TITLES[(FILE_PREFIX.exec(title)?.[1] ?? title) as keyof typeof VPX_ANCILLARY_TITLES];
}

/** Titre canonique d'une annexe ou de l'aperçu VR (« <fichier>.vpx - Visual Pinball Backglass » → « Visual Pinball Backglass »), sinon rien. */
export function vpxCanonicalTitle(w: VpxWindowLike): string | undefined {
  const k = kindOf(w);
  if (k !== 'ancillary' && k !== 'vr') return undefined;
  const title = w.title.trim();
  return FILE_PREFIX.exec(title)?.[1] ?? title;
}
