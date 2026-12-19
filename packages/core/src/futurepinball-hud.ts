// Cadre « LAUNCH PERK » (DMD de la table) et logo « Future Pinball » sur le playfield, en partie (18/12/2026).
// Sur une borne qui a un fronton ou un écran DMD, ces deux éléments n'ont rien à faire sur le playfield : le DMD a
// son écran. Constat à la date : ils viennent de BAM (BAM.dll de la borne contient « Hide FP logo », « Hide
// overlays », « Overlay aspect fix », « Hide overlay key » et les objets HudDMD).
//
// Relevé du 19/12/2026 (BAM.dll et essais sur la borne) : "Hide FP logo" (0 off, 1 on) et "Hide overlays" (0 off, 1 on game
// start) ne sont pas dans les cfg (default.cfg, <table>.cfg) mais dans BAM\Reality.dat (928 octets, global), octets 0x38C et
// 0x390 : écrits par futurepinball-bam.ts avant la partie.

export interface FuturePinballHudFacts {
  /** La borne a un écran de fronton. */
  backglass: boolean;
  /** La borne a un écran DMD. */
  dmd: boolean;
  /** Le jeu est lancé par BAM (FPLoader). */
  bam: boolean;
}

/**
 * La ligne de journal sur le cadre du DMD et le logo du playfield ; undefined sur un PC sans fronton ni écran DMD
 * (le jeu y reste comme il est, sans rien dire).
 */
export function describeFuturePinballHud(facts: FuturePinballHudFacts): string | undefined {
  if (!facts.backglass && !facts.dmd) return undefined;
  const screens = [facts.backglass ? 'fronton' : undefined, facts.dmd ? 'écran DMD' : undefined].filter(Boolean).join(' et '); // i18n-ignore : journal
  return facts.bam
    ? `HUD : cette borne a un ${screens} ; le cadre du DMD et le logo de Future Pinball vus sur le playfield viennent de BAM (menu BAM Addons : « Hide overlays » et « Hide FP logo ») ; Cyber Pinball les cache avant la partie (octets de Reality.dat de BAM).` // i18n-ignore : journal
    : `HUD : cette borne a un ${screens} ; sans BAM, le cadre du DMD et le logo de Future Pinball ne se règlent pas d'ici.`; // i18n-ignore : journal
}
