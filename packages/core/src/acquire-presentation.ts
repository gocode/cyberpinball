// Présentation de la fenêtre « Récupérer » (navigateur intégré) et repli quand elle reste noire.
//
// Origine (09 au 12/12/2026) : sur la borne d'un joueur (Windows 11, NVIDIA 621.47), la fenêtre est bien
// placée, peinte pour Chromium, et l'écran reste noir ; les fenêtres du front-end (plein écran, sans premier
// plan absolu ni vue incorporée) et le pointeur (premier plan absolu, sans plein écran) s'affichent. Seule
// « Récupérer » cumule le plein écran, le premier plan absolu et une WebContentsView. Windows (et la carte,
// par la superposition matérielle) présente différemment une fenêtre plein écran au premier plan : la cause
// n'est pas prouvée, d'où des présentations de rechange, essayées l'une après l'autre quand la mesure
// (paint-probe.ts) trouve du noir, et celle qui marche est retenue pour les ouvertures suivantes.
//
// Tout est pur : l'application des présentations et les mesures viennent de app/src.

import type { PaintVerdictCode } from './paint-probe';

/**
 * - standard : plein écran d'Electron et premier plan absolu (la présentation d'origine) ;
 * - ajuste : plus de plein écran, la fenêtre prend l'écran moins une ligne de pixels (pas de présentation
 *   directe par la carte), toujours au premier plan absolu ;
 * - sans-sommet : comme ajuste, sans premier plan absolu ;
 * - recree : comme sans-sommet, dans une fenêtre recréée (nouvelle fenêtre native).
 */
export type Presentation = 'standard' | 'ajuste' | 'sans-sommet' | 'recree';

/** Ordre des essais : de la plus proche de l'origine à la plus éloignée. */
export const PRESENTATIONS: readonly Presentation[] = ['standard', 'ajuste', 'sans-sommet', 'recree'];

export const isPresentation = (value: unknown): value is Presentation => typeof value === 'string' && (PRESENTATIONS as readonly string[]).includes(value);

/** La présentation d'après dans l'ordre des essais ; undefined après la dernière. */
export function nextPresentation(current: Presentation): Presentation | undefined {
  return PRESENTATIONS[PRESENTATIONS.indexOf(current) + 1];
}

/** Vrai pour la présentation qui garde le plein écran d'Electron. */
export const keepsFullScreen = (p: Presentation): boolean => p === 'standard';

/** Vrai pour celles qui gardent le premier plan absolu (« toujours au-dessus »). */
export const staysOnTop = (p: Presentation): boolean => p === 'standard' || p === 'ajuste';

/** Celle qui recrée la fenêtre : la fenêtre native d'avant est détruite, la page reprend dans une neuve. */
export const recreatesWindow = (p: Presentation): boolean => p === 'recree';

/**
 * Les lectures qui désignent une fenêtre dont l'image n'arrive pas : compositeur arrêté, bandeau noir, bureau noir.
 * Jamais « page-blank » (le bandeau est peint, seule la page du site est noire : une page sombre, vide ou
 * en échec n'est pas un problème de présentation), ni « unknown » ou « render-ok-screen-unknown » (rien de prouvé).
 */
export const BLACK_VERDICTS: readonly PaintVerdictCode[] = ['frames-stopped', 'bar-blank', 'screen-black'];

export const isBlackVerdict = (code: PaintVerdictCode): boolean => BLACK_VERDICTS.includes(code);

/**
 * Par où la fenêtre commence : l'affichage compatible choisi dans le menu (sans plein écran ni premier plan
 * absolu), sinon la présentation retenue d'une ouverture précédente, sinon l'origine.
 */
export function startPresentation(choice: { compat?: boolean; retained?: Presentation }): Presentation {
  if (choice.compat) return 'sans-sommet';
  return choice.retained ?? 'standard';
}

/** Une mesure faite après une présentation, pour le journal et les tests. */
export interface SettleStep {
  presentation: Presentation;
  code: PaintVerdictCode;
}

/**
 * Une fenêtre transparente de Cyber Pinball posée sur « Récupérer » (le pointeur du téléphone, la flèche
 * dessinée à la place du curseur de Windows). Sur certains PC, une fenêtre transparente s'affiche opaque et
 * noire : la page est peinte dessous, aucune présentation de la fenêtre ne la ferait revoir.
 */
export interface OverlayLayer {
  /** Son nom dans le journal. */
  name: string;
  /** L'écarte de l'image ; false si elle n'y était pas (rien à remesurer). */
  remove(): Promise<boolean> | boolean;
  /** La remet comme avant : l'écarter n'a rien changé, elle n'est pas en cause. */
  restore(): void;
}

export interface SettleResult {
  /** Les calques écartés, dans l'ordre, quand les écarter a suffi : le dernier (au moins) cachait la page. */
  layers?: string[];
  /** La présentation qui a rendu l'image (la première si elle n'était pas noire) ; undefined si aucune. */
  chosen?: Presentation;
  /** La dernière lecture faite (celle de `chosen`, ou la dernière d'une série sans succès). */
  last: PaintVerdictCode;
  /** Les présentations essayées après la première, dans l'ordre, chacune avec sa lecture. */
  steps: SettleStep[];
  /** Une fenêtre neuve a pris le relais (recree) : la suite se joue dans sa propre mesure. */
  handedOver?: Presentation;
}

/**
 * Le repli, tel qu'il se joue quand la première mesure de `start` donne `first` : aucun essai si la lecture n'est
 * pas noire. Sinon nos propres calques sont écartés d'abord, l'un après l'autre, chacun suivi d'une mesure : si
 * l'image revient, ils restent écartés et la présentation ne change pas ; sinon ils sont tous remis. Puis chaque
 * présentation suivante est appliquée et remesurée, jusqu'à la première qui rend l'image. `apply` rend false
 * quand une fenêtre neuve prend le relais (elle se mesure elle-même).
 */
export async function settlePresentation(
  start: Presentation,
  first: PaintVerdictCode,
  io: { apply(next: Presentation): Promise<boolean> | boolean; measure(): Promise<PaintVerdictCode>; layers?: readonly OverlayLayer[] },
): Promise<SettleResult> {
  const steps: SettleStep[] = [];
  if (!isBlackVerdict(first)) return { chosen: start, last: first, steps };
  let last = first;
  const removed: OverlayLayer[] = [];
  for (const layer of io.layers ?? []) {
    if (!(await layer.remove())) continue;
    removed.push(layer);
    last = await io.measure();
    if (!isBlackVerdict(last)) return { chosen: start, last, steps, layers: removed.map((l) => l.name) };
  }
  for (const layer of removed) layer.restore();
  for (let next = nextPresentation(start); next; next = nextPresentation(next)) {
    if (!(await io.apply(next))) return { last, steps, handedOver: next };
    last = await io.measure();
    steps.push({ presentation: next, code: last });
    if (!isBlackVerdict(last)) return { chosen: next, last, steps };
  }
  return { last, steps };
}

/** Pilote d'une carte graphique pour le journal : « NVIDIA 621.47 (32.0.16.2147) », sans rien de personnel. */
export function gpuDriverLabel(info: unknown): string | undefined {
  const devices = ((info ?? {}) as { gpuDevice?: Record<string, unknown>[] }).gpuDevice ?? [];
  const device = devices.find((d) => d.active === true) ?? devices[0];
  if (!device) return undefined;
  const vendor = vendorName(device.vendorId);
  const driver = typeof device.driverVersion === 'string' ? device.driverVersion : undefined;
  if (!driver) return vendor;
  const shown = vendor === 'NVIDIA' ? nvidiaRelease(driver) : undefined;
  return `${vendor} ${shown ? `${shown} (${driver})` : driver}`;
}

function vendorName(id: unknown): string {
  switch (id) {
    case 0x10de:
      return 'NVIDIA';
    case 0x1002:
    case 0x1022:
      return 'AMD';
    case 0x8086:
      return 'Intel';
    default:
      return typeof id === 'number' ? `0x${id.toString(16)}` : '?';
  }
}

/** Numéro de version NVIDIA que le joueur connaît (« 621.47 ») d'après celui de Windows (« 32.0.16.2147 »). */
export function nvidiaRelease(driver: string): string | undefined {
  const parts = driver.split('.');
  if (parts.length !== 4 || parts.some((p) => !/^\d+$/.test(p))) return undefined;
  const digits = `${parts[2]}${parts[3]}`;
  if (digits.length < 5) return undefined;
  const tail = digits.slice(-5);
  return `${Number(tail.slice(0, 3))}.${tail.slice(3)}`;
}
