// Fenêtres de Cyber Pinball : chacune couvre tout son écran, barre des tâches comprise.
import { screen, type BrowserWindow, type Rectangle } from 'electron';
import { offscreenMode } from '@cyberpinball/core';

// Sans electron à l'exécution : le module est aussi chargé par les tests du cœur.
const OFFSCREEN = offscreenMode(process.env);

/**
 * Fait couvrir à `win` tout l'écran de `bounds` (coordonnées Electron, DIP), barre des
 * tâches de Windows comprise. Seule façon de dimensionner une fenêtre à un écran :
 * une fenêtre sans cadre simplement posée aux limites de l'écran reste sous la barre
 * des tâches (le bas de la page, et ce qu'on y clique, devient inaccessible).
 *
 * Plein écran d'Electron, sans premier plan forcé : Windows met la barre des tâches
 * derrière la fenêtre, mais VPX passe devant pendant une partie et les boîtes de
 * dialogue natives (ouvertes avec la fenêtre pour parent) restent au-dessus.
 * Appelée de nouveau quand la géométrie des écrans change (rotation) : le plein écran
 * est quitté, la fenêtre replacée, puis remise en plein écran sur son nouvel écran.
 * À chaque affichage (le menu est masqué pendant une partie, puis réaffiché) et à chaque
 * retour du bureau Windows (fenêtre réduite, puis rouverte), la fenêtre reprend tout son
 * écran si elle l'a perdu.
 *
 * Jamais d'écran clair : une fenêtre qui apparaît déjà en plein écran (montrée, ou rouverte
 * depuis la barre des tâches) est peinte en bleu pâle (#D3E3FD) par Windows quelques dizaines
 * de millisecondes, à chaque fois ; montrée à la taille de son écran puis mise en plein écran,
 * jamais (mesures sur les vrais écrans, 24 octobre 2026). Une fenêtre pas encore montrée prend
 * donc seulement la taille de son écran, et passe en plein écran dès qu'elle s'affiche ; pour
 * la réduire, minimizeCovered.
 *
 * Hors écran (essai sans opérateur, app/src/offscreen.ts), ni plein écran ni reprise :
 * la fenêtre prend seulement la taille de son écran, réel ou simulé, pivotement compris.
 */
export function coverDisplay(win: BrowserWindow, bounds: Rectangle, windowed = false): void {
  if (win.isDestroyed()) return;
  if (OFFSCREEN) {
    win.setBounds(bounds);
    return;
  }
  if (windowed) snug.add(win);
  else snug.delete(win);
  if (!covered.has(win)) {
    tracked.add(win);
    win.once('closed', () => tracked.delete(win));
    const recover = () => {
      const wanted = covered.get(win);
      if (wanted && !win.isDestroyed() && coverProblem(stateOf(win), wanted, snug.has(win))) cover(win, wanted);
    };
    // Suivi par les événements : le module est chargé sans electron par les tests du cœur.
    win.on('show', () => {
      displayed.add(win);
      recover();
    });
    // Rouverte depuis la barre des tâches, une fenêtre restée en plein écran émet
    // « enter-full-screen », pas « restore » (Electron, Windows).
    win.on('enter-full-screen', () => displayed.add(win));
    win.on('hide', () => displayed.delete(win));
    win.on('minimize', () => displayed.delete(win));
    win.on('restore', () => {
      displayed.add(win);
      recover();
    });
  }
  covered.set(win, bounds);
  cover(win, bounds);
}

/**
 * Calque transparent posé sur tout un écran sans plein écran (réglages en partie, in-game-menu.ts :
 * par-dessus VPX, qu'on voit au travers). Une fenêtre sans cadre posée aux limites de l'écran peut
 * en être amputée de la barre des tâches (coverProblem) : le 13/11/2026, sur l'écran du DMD de la
 * borne de référence, le cadre du DMD n'atteignait plus le bas de l'écran. Une fois le calque
 * montré, il est reposé à sa place s'il ne la couvre pas exactement. Rend l'écart, pour le journal,
 * ou undefined.
 */
export function keepOverlayOnScreen(win: BrowserWindow, bounds: Rectangle): string | undefined {
  if (win.isDestroyed() || OFFSCREEN) return undefined;
  const before = win.getContentBounds();
  if (sameBox(before, bounds)) return undefined;
  win.setBounds(bounds);
  const after = win.getContentBounds();
  const where = (r: Rectangle) => `${r.width} × ${r.height} en ${r.x}, ${r.y}`;
  return `${where(before)} au lieu de ${where(bounds)} ; reposée, ${sameBox(after, bounds) ? 'elle couvre l’écran' : `toujours ${where(after)}`}`; // i18n-ignore : journal
}

/** Deux rectangles égaux, au pixel près (arrondis d'Electron). */
function sameBox(a: Rectangle, b: Rectangle): boolean {
  return Math.abs(a.x - b.x) <= 1 && Math.abs(a.y - b.y) <= 1 && Math.abs(a.width - b.width) <= 1 && Math.abs(a.height - b.height) <= 1;
}

/**
 * Réduit une fenêtre couverte par coverDisplay (mode bureau, desktop-mode.ts) : elle
 * quitte d'abord le plein écran, pour ne pas revenir en bleu pâle ; rouverte, elle le reprend.
 */
export function minimizeCovered(win: BrowserWindow): void {
  if (win.isDestroyed()) return;
  if (!OFFSCREEN && win.isFullScreen()) win.setFullScreen(false);
  win.minimize();
}

/**
 * Cache une fenêtre couverte par coverDisplay (voile du gardien des écrans, en mode bureau) :
 * même précaution que minimizeCovered ; remontrée, elle reprend le plein écran (événement show).
 */
export function hideCovered(win: BrowserWindow): void {
  if (win.isDestroyed()) return;
  if (!OFFSCREEN && win.isFullScreen()) win.setFullScreen(false);
  win.hide();
}

/** Écran que chaque fenêtre doit couvrir (coordonnées Electron). */
const covered = new WeakMap<BrowserWindow, Rectangle>();
/** Fenêtres suivies par coverDisplay, pour les reprendre toutes (recoverCovered). */
const tracked = new Set<BrowserWindow>();

/**
 * Reprend chaque fenêtre affichée qui a perdu son écran : Windows chasse vers l'écran principal les
 * fenêtres d'un écran qui disparaît (débranché, éteint, ou redétecté par la carte graphique), et ne
 * les y ramène pas toujours quand il revient. Seulement si l'écran voulu est de nouveau là
 * (`present`) ; `only` : les fenêtres à reprendre. Rend, pour chaque fenêtre reprise, son titre et
 * la place où elle était.
 */
export function recoverCovered(present: (bounds: Rectangle) => boolean, only: (win: BrowserWindow) => boolean = () => true): string[] {
  if (OFFSCREEN) return [];
  const moved: string[] = [];
  for (const win of tracked) {
    const wanted = covered.get(win);
    if (!wanted || win.isDestroyed() || !displayed.has(win) || !only(win) || !present(wanted)) continue;
    const problem = coverProblem(stateOf(win), wanted, snug.has(win));
    if (!problem) continue;
    cover(win, wanted);
    moved.push(`« ${win.getTitle()} » (${problem})`); // i18n-ignore : constat pour la console
  }
  return moved;
}
/** Fenêtres affichées (ni cachées, ni réduites, ni encore jamais montrées). */
const displayed = new WeakSet<BrowserWindow>();

function cover(win: BrowserWindow, bounds: Rectangle): void {
  if (win.isFullScreen()) win.setFullScreen(false);
  if (snug.has(win)) {
    win.setBounds(snugRect(bounds));
    const problem = coverProblem(stateOf(win), bounds, true);
    if (problem) console.warn(`Fenêtre « ${win.getTitle()} » : ne couvre pas son écran (${problem}).`); // i18n-ignore : journal
    return;
  }
  win.setBounds(bounds);
  // Pas encore affichée : le plein écran viendra à son apparition (événement show ou restore).
  if (!displayed.has(win)) return;
  win.setFullScreen(true);
  const problem = coverProblem(stateOf(win), bounds);
  if (problem) console.warn(`Fenêtre « ${win.getTitle()} » : ne couvre pas son écran (${problem}).`);
}

/**
 * Fenêtres posées sur leur écran sans plein écran (affichage compatible du navigateur intégré, acquire-window.ts) :
 * Windows ne les présente pas en plein écran direct, que certains pilotes graphiques affichent noir.
 */
const snug = new WeakSet<BrowserWindow>();

/** L'écran moins une ligne de pixels en bas : assez pour que Windows ne tienne plus la fenêtre pour un plein écran. */
export function snugRect(bounds: Rectangle): Rectangle {
  return { ...bounds, height: Math.max(1, bounds.height - 1) };
}

/**
 * Passe une fenêtre déjà couverte (coverDisplay) en fenêtre posée sur son écran, ou la remet en plein écran ;
 * rend false si elle n'est pas suivie par coverDisplay.
 */
export function setWindowed(win: BrowserWindow, windowed: boolean): boolean {
  const wanted = covered.get(win);
  if (OFFSCREEN || win.isDestroyed() || !wanted) return false;
  if (windowed) snug.add(win);
  else snug.delete(win);
  cover(win, wanted);
  return true;
}

function stateOf(win: BrowserWindow): { fullScreen: boolean; bounds: Rectangle } {
  return { fullScreen: win.isFullScreen(), bounds: win.getBounds() };
}

/** Écart entre la place prise par la fenêtre et l'écran demandé, en clair ; undefined si elle le couvre. */
export function coverProblem(state: { fullScreen: boolean; bounds: Rectangle }, wanted: Rectangle, windowed = false): string | undefined {
  const { bounds } = state;
  if (windowed) {
    const need = snugRect(wanted);
    const fits = bounds.x <= need.x && bounds.y <= need.y && bounds.x + bounds.width >= need.x + need.width && bounds.y + bounds.height >= need.y + need.height;
    if (!state.fullScreen && fits) return undefined;
    const at = (r: Rectangle) => `${r.width} × ${r.height} en ${r.x}, ${r.y}`;
    return `${state.fullScreen ? 'en plein écran' : 'posée'}, ${at(bounds)} au lieu de ${at(need)}`; // i18n-ignore : constat pour la console
  }
  const covers = bounds.x <= wanted.x && bounds.y <= wanted.y && bounds.x + bounds.width >= wanted.x + wanted.width && bounds.y + bounds.height >= wanted.y + wanted.height;
  if (state.fullScreen && covers) return undefined;
  const where = (r: Rectangle) => `${r.width} × ${r.height} en ${r.x}, ${r.y}`;
  return `${state.fullScreen ? 'en plein écran' : 'pas en plein écran'}, ${where(bounds)} au lieu de ${where(wanted)}`; // i18n-ignore : constat pour la console
}


/**
 * Place une vue (WebContentsView) sur une zone de sa fenêtre, en pixels de la page : le lecteur
 * YouTube du Juke-box sur le cadre du clip (jukebox-player.ts). Une zone vide la réduit à rien.
 */
export function placeView(view: { setBounds(bounds: Rectangle): void }, zone: Rectangle | undefined): void {
  view.setBounds(zone ?? { x: 0, y: 0, width: 0, height: 0 });
}

/**
 * Place une vue (WebContentsView) dans sa fenêtre, sous un bandeau de `top` pixels, sur
 * toute la place restante : la page d'un site sous le bandeau de la fenêtre
 * « Récupérer ». Suit les changements de taille de la fenêtre (plein écran, rotation).
 * Rend de quoi changer la hauteur du bandeau (une ligne par téléchargement en cours).
 */
export function fillBelow(win: BrowserWindow, view: { setBounds(bounds: Rectangle): void }, top: number): (top: number) => void {
  const place = () => {
    if (win.isDestroyed()) return;
    const [width, height] = win.getContentSize();
    view.setBounds({ x: 0, y: top, width: width!, height: Math.max(0, height! - top) });
  };
  win.on('resize', place);
  place();
  return (next) => {
    if (next === top) return;
    top = next;
    place();
  };
}

/**
 * Pose une fenêtre transparente sur tout le contenu d'une autre, et l'y garde quand celle-ci
 * bouge, change de taille ou passe en plein écran : le pointeur du téléphone sur la fenêtre
 * « Récupérer » (phone-remote.ts), qui couvre déjà son écran par coverDisplay.
 */
export function overlayContent(child: BrowserWindow, parent: BrowserWindow): void {
  const place = () => {
    if (!child.isDestroyed() && !parent.isDestroyed()) child.setBounds(parent.getContentBounds());
  };
  const events = ['move', 'resize', 'enter-full-screen', 'leave-full-screen', 'restore', 'show'] as const;
  for (const event of events) parent.on(event as 'move', place);
  child.once('closed', () => {
    if (!parent.isDestroyed()) for (const event of events) parent.off(event as 'move', place);
  });
  place();
}

/** Pose une petite fenêtre sur une partie du contenu d'une autre ; `part` en pixels de ce contenu. */
export function overlayPart(child: BrowserWindow, parent: BrowserWindow, part: Rectangle): void {
  if (child.isDestroyed() || parent.isDestroyed()) return;
  const content = parent.getContentBounds();
  child.setBounds({ x: Math.round(content.x + part.x), y: Math.round(content.y + part.y), width: part.width, height: part.height });
}

/**
 * Ce que la fenêtre couvre vraiment, comparé à l'écran où Windows la voit (diagnostic du journal) :
 * l'écran (zone, zone de travail, mise à l'échelle, rotation), la fenêtre (bornes, contenu), et l'écart.
 * Une fenêtre plus grande que son écran « le couvre » pour coverProblem, mais sa page déborde à droite
 * et en bas : seul l'écart exact au contenu le dit (dimensions prises à l'échelle d'un autre écran).
 */
export function coverReport(win: BrowserWindow): { text: string; exact: boolean; display?: Rectangle } {
  if (win.isDestroyed()) return { text: 'fenêtre fermée', exact: true }; // i18n-ignore : journal
  const bounds = win.getBounds();
  const content = win.getContentBounds();
  const where = (r: Rectangle) => `${r.width} × ${r.height} en ${r.x}, ${r.y}`;
  if (OFFSCREEN) return { text: `hors écran, fenêtre ${where(bounds)}`, exact: true }; // i18n-ignore : journal
  const wanted = covered.get(win);
  const d = screen.getDisplayMatching(wanted ?? bounds);
  const exact = Math.abs(content.x - d.bounds.x) <= 1 && Math.abs(content.y - d.bounds.y) <= 1 && Math.abs(content.width - d.bounds.width) <= 1 && Math.abs(content.height - d.bounds.height) <= 1;
  const text = [
    `écran ${where(d.bounds)} (travail ${where(d.workArea)}), échelle ${d.scaleFactor}, rotation ${d.rotation}°`, // i18n-ignore : journal
    `fenêtre ${where(bounds)}, contenu ${where(content)}${win.isFullScreen() ? ', plein écran' : ''}`, // i18n-ignore : journal
    ...(wanted && (wanted.width !== d.bounds.width || wanted.height !== d.bounds.height) ? [`demandée ${where(wanted)}`] : []), // i18n-ignore : journal
    exact ? 'couvre exactement l’écran' : 'NE COUVRE PAS exactement l’écran', // i18n-ignore : journal
  ].join(' ; '); // i18n-ignore : journal
  return { text, exact, display: d.bounds };
}

/**
 * Recale une fenêtre qui ne couvre pas exactement son écran (coverReport) sur la zone de cet écran,
 * telle que Windows la donne ; rend ce qui a été fait, pour le journal, ou undefined si tout allait bien.
 */
export function recoverExact(win: BrowserWindow): string | undefined {
  const report = coverReport(win);
  if (report.exact || !report.display) return undefined;
  covered.set(win, report.display);
  cover(win, report.display);
  return `${report.text} → recalée sur ${report.display.width} × ${report.display.height} en ${report.display.x}, ${report.display.y}`; // i18n-ignore : journal
}
