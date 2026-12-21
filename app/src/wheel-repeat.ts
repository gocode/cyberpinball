// Cadence de la roue quand un bouton reste tenu (21/11/2026). Un bouton tenu se répète toutes les
// 33 ms (joystick-input.ts, comme le clavier de Windows ; 70 ms pour le téléphone et les manettes du
// casque) : la roue changeait de table 30 fois par seconde, chaque fois avec l'état complet envoyé à
// tous les écrans, un son de solénoïde et un glissement de 320 ms. Illisible, et la page du plateau
// occupée à 85 % (mesuré en 2160 × 3840). Les répétitions sont ramenées à une table toutes les
// WHEEL_REPEAT_MS ; un nouvel appui, aussi rapide soit-il, passe toujours.
//
// Accélération (20/12/2026) : à 10 tables par seconde, traverser 500 tables prenait 50 s. Chaque table
// passe toujours au centre, une par cran (le joueur doit voir le jeu qu'il cherche) : c'est la
// cadence qui monte. La première seconde à 10 tables par seconde, pour viser ; puis jusqu'à une table
// par répétition du bouton. Ce qui coûtait par cran est allégé en défilement rapide : glissement
// court, une onde de temps en temps (frontend.js, wheelMoved). Une collection de moins de WHEEL_FAST_MIN_TABLES tables garde 10 tables par seconde.
//
// Régularité (21/12/2026) : un cran visé toutes les 40 ms sur des répétitions de 33 ms donnait quatre
// crans rapprochés puis un trou, et le solénoïde, espacé à l'horloge, tombait sur une image sur deux ou
// trois au hasard : le son n'était plus corrélé aux images. Le cran se compte donc en répétitions (une
// sur trois, puis une sur deux, puis chacune) : images à intervalle fixe, et un claquement par table,
// raccourci en rafale (wheelClick, frontend.ts ; ui-sounds.js).

/** Un cran toutes les 100 ms au plus, la première seconde d'un bouton tenu : 10 tables par seconde. */
export const WHEEL_REPEAT_MS = 100;
/** Pleine vitesse : une table par répétition du clavier et du joystick (33 ms), 30 par seconde. */
export const WHEEL_FASTEST_MS = 33;
/** Tenu moins longtemps, la cadence reste celle de WHEEL_REPEAT_MS : de quoi viser une voisine. */
export const WHEEL_FAST_AFTER_MS = 1000;
/** Durée de la montée, de WHEEL_REPEAT_MS à WHEEL_FASTEST_MS. */
export const WHEEL_RAMP_MS = 2000;
/** En deçà, la collection se traverse déjà vite : pas d'accélération. */
export const WHEEL_FAST_MIN_TABLES = 40;
/** Plus long silence d'un même maintien : délai avant la première répétition (400 ms au téléphone), puis 33 à 70 ms. */
const WHEEL_HOLD_GAP_MS = 600;

/** Intervalle visé entre deux crans pour un bouton tenu depuis `heldMs` sur une roue de `count` tables. */
export function wheelInterval(heldMs: number, count: number, every = WHEEL_REPEAT_MS): number {
  if (count < WHEEL_FAST_MIN_TABLES || heldMs < WHEEL_FAST_AFTER_MS || every <= WHEEL_FASTEST_MS) return every;
  const ramp = Math.min(1, (heldMs - WHEEL_FAST_AFTER_MS) / WHEEL_RAMP_MS);
  return Math.round(every - (every - WHEEL_FASTEST_MS) * ramp);
}

export class WheelRepeat {
  private last = -Infinity;
  private since = -Infinity;
  private seen = -Infinity;
  /** Le dernier signal était une répétition : l'écart suivant mesure la cadence du bouton. */
  private repeating = false;
  /** Écart moyen entre deux répétitions de ce maintien (lissé : la minuterie de Windows vacille). */
  private period: number | undefined;
  /** Répétitions reçues depuis le dernier cran. */
  private repeats = 0;
  /** Répétitions par cran de ce maintien : ne fait que baisser (3, 2, 1), sans revenir en arrière sur un écart qui vacille. */
  private stride = Infinity;

  constructor(
    private readonly every = WHEEL_REPEAT_MS,
    private readonly now: () => number = Date.now,
  ) {}

  /**
   * Un appui sur précédent ou suivant fait-il tourner la roue d'une table ? `repeat` : répétition d'un
   * bouton tenu ; `count` : tables de la roue (0 : cadence fixe, pour une liste qui règle son propre pas).
   * Vrai pour tout nouvel appui ; pour une répétition, une sur N, N suivant la cadence visée (wheelInterval).
   */
  take(repeat: boolean, count = 0): boolean {
    const t = this.now();
    const gap = t - this.seen;
    this.seen = t;
    if (!repeat) {
      this.last = t;
      this.since = t;
      this.repeating = false;
      this.period = undefined;
      this.repeats = 0;
      this.stride = Infinity;
      return true;
    }
    // Répétition sans appui vu juste avant (appui reçu sur un autre écran, puis la roue) : le maintien part d'ici.
    if (gap > WHEEL_HOLD_GAP_MS) {
      this.since = t;
      this.period = undefined;
      this.repeating = false;
      this.stride = Infinity;
    } else if (this.repeating) this.period = this.period === undefined ? gap : this.period * 0.75 + gap * 0.25;
    this.repeating = true;
    this.repeats++;
    const every = wheelInterval(t - this.since, count, this.every);
    if (this.period === undefined) {
      // Cadence du bouton pas encore connue (première répétition) : à l'horloge.
      if (t - this.last < every) return false;
    } else {
      this.stride = Math.min(this.stride, Math.max(1, Math.round(every / this.period)));
      if (this.repeats < this.stride) return false;
    }
    this.repeats = 0;
    this.last = t;
    return true;
  }
}
