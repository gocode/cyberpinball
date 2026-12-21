import { vpxLogLineTime } from './vpxshutdown';

// Écran de chargement de VPX 10.9 (19/12/2026, PinCab, 10.9.0-7328) : VPX montre sa fenêtre de jeu dès
// qu'il charge la table (LoadingUIController::BeginStartupLoadingScreen, `m_playfieldWnd->Show()`) et y
// dessine son propre chargement (logo « Visual pinball », fond bleu étoilé, barre « PREPARING »). Sous 10.8
// la fenêtre n'apparaissait qu'une fois la table prête : « fenêtre de jeu visible » valait « table à
// l'écran », et Cyber Pinball retirait alors son chargement. Sous 10.9 ce repère est faux ; le journal de
// VPX dit quand la table est vraiment dessinée : « Startup done », puis « Static PreRender done » (la
// dernière image de chargement reste affichée jusque-là, LoadingUIController::EndStartupLoadingScreen).
// Aucun réglage ni média de VPX ne remplace cet écran (LoadingPage.cpp : look tiré au sort dans le code).

/** Premier VPX qui dessine son chargement dans la fenêtre de jeu (10.9 et suivants). */
export function vpxDrawsOwnLoading(version: string | undefined): boolean {
  const m = /^(\d+)[.](\d+)/.exec(version ?? '');
  if (!m) return false;
  const major = Number(m[1]);
  return major > 10 || (major === 10 && Number(m[2]) >= 9);
}

/** Quand le journal de VPX (cette partie seule) dit que la table est préparée et dessinée. */
export function vpxLoadFinished(logFromLaunch: string): boolean {
  const done = logFromLaunch.lastIndexOf('Startup done');
  if (done < 0) return false;
  return logFromLaunch.indexOf('Static PreRender done', done) >= 0;
}

/** VPX a commencé à écrire le journal de cette partie (le repère est lisible). */
export function vpxLogStarted(logFromLaunch: string): boolean {
  return logFromLaunch.includes('Starting VPX');
}

/** Durée maximale de la retenue après l'apparition de la fenêtre : un chargement de table très lourd. */
export const VPX_LOAD_HOLD_MAX_MS = 180_000;
/** Sans une ligne du journal de cette partie après ce délai, le repère est inconnu : on ne retient plus. */
export const VPX_LOAD_HOLD_BLIND_MS = 15_000;

/**
 * La fenêtre de jeu est là depuis `sinceMs` ; faut-il encore couvrir ? Jamais sans fin : un journal muet
 * ou jamais « prêt » libère la partie, pour ne pas l'enfermer derrière l'écran de Cyber Pinball.
 */
export function holdLoadingScreen(input: { sinceMs: number; log: string }): 'hold' | 'release' {
  if (vpxLoadFinished(input.log)) return 'release';
  if (!vpxLogStarted(input.log)) return input.sinceMs >= VPX_LOAD_HOLD_BLIND_MS ? 'release' : 'hold';
  return input.sinceMs >= VPX_LOAD_HOLD_MAX_MS ? 'release' : 'hold';
}

/**
 * Le journal de cette partie seule : de la dernière ligne « Starting VPX » jusqu'à la fin, si elle date
 * d'après `since` (le journal est cumulatif : une partie précédente finie ne compte pas). Sinon ''.
 */
export function vpxLaunchLog(tail: string, since: number): string {
  const at = tail.lastIndexOf('Starting VPX');
  if (at < 0) return '';
  const start = tail.lastIndexOf('\n', at) + 1;
  const time = vpxLogLineTime(tail.slice(start, tail.indexOf('\n', at) < 0 ? undefined : tail.indexOf('\n', at)));
  if (time !== undefined && time < since - 1000) return '';
  return tail.slice(start);
}

/** Une fenêtre dans la pile de Windows : sa poignée et son premier plan permanent. */
export interface StackEntry {
  handle: bigint;
  topmost: boolean;
}

/**
 * Dans la pile (la plus haute d'abord), la couverture de Cyber Pinball est-elle devant la fenêtre de jeu ?
 * Une fenêtre absente de la pile ne couvre rien : faux pour la couverture, vrai si c'est le jeu qui manque.
 */
export function coverAbovePlayer(stack: readonly StackEntry[], cover: bigint, player: bigint): boolean {
  const c = stack.findIndex((w) => w.handle === cover);
  if (c < 0) return false;
  const p = stack.findIndex((w) => w.handle === player);
  return p < 0 || c < p;
}

/**
 * Comment la couverture rend la main. VPX n'est jamais déplacé ni réactivé : c'est elle qui bouge.
 * - `untop` : VPX est au premier plan permanent, elle le quitte et passe donc derrière lui ;
 * - `below-player` : elle se range juste sous la fenêtre de jeu (et perd son premier plan permanent).
 * Sans `untop`, une couverture qui retombe en haut de la bande ordinaire resterait devant VPX.
 */
export function coverReleaseMove(player: { topmost: boolean } | undefined): 'untop' | 'below-player' | 'untop-only' {
  if (!player) return 'untop-only';
  return player.topmost ? 'untop' : 'below-player';
}

/**
 * Table UnSpike (Stern SPIKE 2), 21/12/2026 : l'écran de chargement reste devant du lancement aux boutons
 * rendus, quelle que soit la version de VPX. Tant que la retenue Stern tient (`sternHolding`), ni la
 * fenêtre de jeu de VPX (10.8 : table prête, 10.9 : repère du journal) ni son journal ne libèrent la
 * couverture : la table n'est « à l'écran » (onPlaying, priorité de VPX) que lorsque la machine Stern lit
 * ses boutons. Sans retenue Stern, le chemin d'avant : 10.9 suit le journal de VPX, 10.8 libère aussitôt.
 */
export function loadingVerdict(input: { sternHolding: boolean; vpxOwnLoading: boolean; sinceMs: number; log: string }): 'hold' | 'release' {
  if (input.sternHolding) return 'hold';
  return input.vpxOwnLoading ? holdLoadingScreen({ sinceMs: input.sinceMs, log: input.log }) : 'release';
}

/** Journal de la couverture à sa libération : combien d'instants sans écran de chargement devant ont été vus. */
export function holeLine(holes: number, heldMs: number): string {
  const s = Math.round(heldMs / 100) / 10;
  return holes === 0
    ? `Chargement : l'écran de Cyber Pinball est resté devant le jeu pendant ${s} s, aucun trou vu.` // i18n-ignore : journal
    : `[avertissement] Chargement : ${holes} instant(s) sans écran de Cyber Pinball devant le jeu en ${s} s (la table était visible) ; la couverture l'a remis devant.`; // i18n-ignore : journal
}
