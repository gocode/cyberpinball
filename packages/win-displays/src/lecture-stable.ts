// Lecture des écrans pendant qu'un écran s'allume ou s'éteint : QueryDisplayConfig le liste encore,
// DisplayConfigGetDeviceInfo ne sait plus le nommer (code Win32 31), et toute la lecture tombait en exception.

/** Lectures exigeantes avant de se contenter d'écrans sans nom. */
const STRICT_READS = 2;

/**
 * Refait une lecture exigeante qui échoue (chaque essai relit la liste de Windows), puis une dernière
 * tolérante, dont l'erreur éventuelle remonte.
 */
export function readSettling<T>(read: (strict: boolean) => T): T {
  for (let i = 0; i < STRICT_READS; i++) {
    try {
      return read(true);
    } catch {
      // La liste a changé entre deux appels : la suivante est relue en entier.
    }
  }
  return read(false);
}
