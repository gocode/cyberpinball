// Fermeture de VPX qui ne se termine pas (PinCab, 28/11/2026, Back to the Future, trois sorties sur
// cinq) : Exit tenu quelques secondes, VPX écrit « Closing player… » puis « PUP Manager stop » et plus
// rien, ni déchargement des plugins ni fin de processus. Le fil principal reste bloqué dans l'arrêt du
// PuP-Pack, le son de la bille tourne en boucle sur le dernier tampon, l'écran reste figé et le
// front-end attend toujours la fin du processus : le joueur doit redémarrer la borne. Une fermeture
// normale prend moins de deux secondes (arrêt de DOF compris) ; passé VPX_SHUTDOWN_KILL_MS, Cyber
// Pinball ferme VPX (la partie a eu lieu, son score est relevé comme pour toute sortie).

/** Durée de fermeture au-delà de laquelle VPX est jugé bloqué. */
export const VPX_SHUTDOWN_KILL_MS = 10_000;

/** Heure locale d'une ligne du journal de VPX (« 2026-11-28 01:34:54.694 INFO … »), en ms, sinon undefined. */
export function vpxLogLineTime(line: string): number | undefined {
  const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})\.(\d{3})\b/.exec(line);
  if (!m) return undefined;
  return new Date(+m[1]!, +m[2]! - 1, +m[3]!, +m[4]!, +m[5]!, +m[6]!, +m[7]!).getTime();
}

/** La fin du journal de VPX dit-elle que la partie se ferme (« Closing player… »), depuis `since` ? */
export function vpxClosingLogged(tail: string, since: number): boolean {
  const lines = tail.split(/\r?\n/);
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i]!;
    if (!line.includes('Closing player')) continue;
    const at = vpxLogLineTime(line);
    // Une partie précédente (journal cumulé) ne compte pas ; une ligne sans heure compte (journal reformaté).
    return at === undefined || at >= since - 1000;
  }
  return false;
}

/** VPX s'est tu en arrêtant le PuP-Pack : la dernière ligne utile du journal est « PUP Manager stop ». */
export function vpxStuckInPup(tail: string): boolean {
  const last = tail.split(/\r?\n/).filter((l) => l.trim()).pop() ?? '';
  return /PUP Manager stop/.test(last);
}

/**
 * Silence du journal après « PUP Manager stop » au-delà duquel VPX est jugé bloqué dans l'arrêt du
 * PuP-Pack. Une sortie normale enchaîne tout de suite sur le déchargement des plugins (moins de deux
 * secondes pour toute la fermeture) : 3 s de silence sont déjà un blocage, inutile d'attendre 10 s.
 */
export const VPX_PUP_STOP_KILL_MS = 3_000;

/**
 * Depuis combien de temps (ms) le journal n'a rien écrit après « PUP Manager stop », si c'est sa dernière
 * ligne utile et qu'elle date de la partie en cours (`since`) ; undefined sinon (autre dernière ligne,
 * ligne sans heure, partie précédente).
 */
export function vpxPupStopSilenceMs(tail: string, now: number, since: number): number | undefined {
  const last = tail.split(/\r?\n/).filter((l) => l.trim()).pop() ?? '';
  if (!/PUP Manager stop/.test(last)) return undefined;
  const at = vpxLogLineTime(last);
  if (at === undefined || at < since - 1000) return undefined;
  return Math.max(0, now - at);
}

// Fermeture de VPX 10.9.0-7328 qui dure 15 à 20 s (PinCab, 19 et 20/12/2026, cinq parties sur treize,
// jamais sous 10.8.1) : « Closing player… » est écrit, puis le journal se tait à un endroit qui change
// d'une partie à l'autre (arrêt de DOF et du LedWiz, déchargement de plugins) ; la fenêtre reste affichée,
// figée, et la musique du PuP-Pack continue : le joueur croit que Exit n'a pas été pris. Une fermeture
// normale écrit « Player closed. » 0,4 à 0,5 s après « Closing player… », sans trou de plus de 0,2 s
// entre deux lignes. Le journal seul distingue donc les deux, sans attendre que Windows juge la fenêtre
// figée ni que la fenêtre ait disparu.

/** Fermeture en cours sans « Player closed. » depuis ce délai (le double de la plus longue fermeture normale relevée) : le joueur est servi sans attendre (roue au premier plan, son coupé). */
export const VPX_CLOSING_REACT_MS = 1_000;

/**
 * Silence du journal, après « Closing player… » et sans « Player closed. », au-delà duquel VPX est fermé
 * par Cyber Pinball : plus de dix fois la fermeture normale, mais sous les 10 s de VPX_SHUTDOWN_KILL_MS.
 */
export const VPX_CLOSING_SILENCE_KILL_MS = 4_000;

export interface VpxClosing {
  /** Heure de « Closing player… », en ms. */
  at: number;
  /** « Player closed. » est écrit : le processus est sur le point de se terminer. */
  closed: boolean;
  /** Depuis combien de temps (ms) rien n'a été écrit après « Closing player… » (la dernière ligne datée compte). */
  silenceMs: number;
  /** Depuis combien de temps (ms) la fermeture dure. */
  elapsedMs: number;
}

/**
 * La fermeture de cette partie d'après la fin du journal : undefined tant que « Closing player… » n'est pas
 * écrit depuis `since` (partie précédente d'un journal cumulé, ou ligne sans heure : rien n'est mesurable).
 */
export function vpxClosing(tail: string, now: number, since: number): VpxClosing | undefined {
  const lines = tail.split(/\r?\n/);
  let index = -1;
  for (let i = lines.length - 1; i >= 0; i--) {
    if (lines[i]!.includes('Closing player')) {
      index = i;
      break;
    }
  }
  if (index < 0) return undefined;
  const at = vpxLogLineTime(lines[index]!);
  if (at === undefined || at < since - 1000) return undefined;
  let last = at;
  let closed = false;
  for (let i = index + 1; i < lines.length; i++) {
    const time = vpxLogLineTime(lines[i]!);
    if (time !== undefined && time > last) last = time;
    if (lines[i]!.includes('Player closed')) closed = true;
  }
  return { at, closed, silenceMs: Math.max(0, now - last), elapsedMs: Math.max(0, now - at) };
}

export interface ShutdownWatch {
  /** Depuis quand la fermeture dure ; undefined : la partie tourne. */
  since: number | undefined;
  /** La fermeture a trop duré : VPX est à fermer. */
  kill: boolean;
}

/**
 * Un tour du guet. `ending` : la fenêtre de jeu a disparu, ou ne répond plus pendant que le journal
 * dit « Closing player… ». Revenu à faux (fenêtre retrouvée), le compte repart de zéro.
 */
export function watchVpxShutdown(
  since: number | undefined,
  ending: boolean,
  now: number,
  limitMs = VPX_SHUTDOWN_KILL_MS,
  pupSilenceMs?: number,
  closingSilenceMs?: number,
): ShutdownWatch {
  if (!ending) return { since: undefined, kill: false };
  const start = since ?? now;
  // Seuils courts : silence après « PUP Manager stop » (pupSilenceMs) ou après « Closing player… » sans
  // « Player closed. » (closingSilenceMs), sinon seuil général.
  const pupStuck = pupSilenceMs !== undefined && pupSilenceMs > VPX_PUP_STOP_KILL_MS;
  const closingStuck = closingSilenceMs !== undefined && closingSilenceMs > VPX_CLOSING_SILENCE_KILL_MS;
  return { since: start, kill: pupStuck || closingStuck || now - start > limitMs };
}
