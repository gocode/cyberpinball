// Relevé de peinture de la fenêtre « Récupérer » (acquire-window.ts), au journal.
//
// Sur la borne d'un joueur (09/12/2026, 0.2.7-essai.37), la fenêtre était bien placée, sa page « visible »,
// et l'écran restait noir. Chaque couche est mesurée à part pour que le rapport suivant dise où l'image se
// perd, sans rien demander au joueur (paint-probe.ts, paintVerdict) :
//   - Chromium a-t-il peint le bandeau et la page (capturePage), et le compositeur tourne-t-il (images
//     dessinées pendant une demi-seconde) ?
//   - Windows montre-t-il quelque chose à cet endroit (capture du bureau par desktopCapturer) ?
// Le moteur (Electron, Chromium, commutateurs de lancement) et l'état de la carte graphique sont notés une
// fois par lancement, à la première ouverture.

import { app, desktopCapturer, screen, type BrowserWindow, type NativeImage, type WebContents } from 'electron';
import { describeStats, gpuDriverLabel, imageStats, isBlackVerdict, offscreenMode, paintVerdict, settlePresentation, summarizeGpuInfo, summarizeGpuStatus, type ImageStats, type OverlayLayer, type PaintMeasure, type Presentation } from '@cyberpinball/core';

import { desktopDisplays, isShown } from './offscreen';

const OFFSCREEN = offscreenMode(process.env);

/** Première mesure, une fois la page chargée ; la seconde (si la première trouve du noir) laisse le temps à un site lent. */
export const PAINT_CHECK_MS = [3500, 12000] as const;
/** Une mesure qui ne répond pas (fenêtre cachée : capturePage n'aboutit jamais) est abandonnée. */
const MEASURE_TIMEOUT_MS = 4000;
/** Largeur de l'image réduite sur laquelle on mesure. */
const SAMPLE_WIDTH = 192;

/** Commutateurs de Chromium qui changent la composition ; notés avec leur valeur quand ils sont posés. */
const SWITCHES = [
  'enable-features',
  'disable-features',
  'use-angle',
  'use-gl',
  'disable-gpu',
  'disable-gpu-compositing',
  'disable-software-rasterizer',
  'in-process-gpu',
  'ignore-gpu-blocklist',
  'disable-direct-composition',
  'disable-gpu-vsync',
  'force-color-profile',
  'force-device-scale-factor',
  'high-dpi-support',
] as const;

const within = <T>(work: Promise<T>, ms = MEASURE_TIMEOUT_MS): Promise<T | undefined> =>
  Promise.race([work.catch(() => undefined), new Promise<undefined>((resolve) => setTimeout(() => resolve(undefined), ms).unref?.())]);

function statsOf(image: NativeImage): ImageStats | undefined {
  if (image.isEmpty()) return undefined;
  const small = image.getSize().width > SAMPLE_WIDTH ? image.resize({ width: SAMPLE_WIDTH }) : image;
  const { width, height } = small.getSize();
  return imageStats(small.toBitmap(), width, height);
}

/** Ce que Chromium a peint d'une page ou d'un bandeau. */
async function capture(contents: WebContents): Promise<ImageStats | undefined> {
  const image = await within(contents.capturePage());
  return image ? statsOf(image) : undefined;
}

/** Images dessinées pendant une demi-seconde : zéro, le compositeur est arrêté. */
async function frames(contents: WebContents): Promise<number | undefined> {
  const script = `new Promise((resolve) => { let n = 0; const t0 = performance.now(); const tick = () => { n++; if (performance.now() - t0 < 500) requestAnimationFrame(tick); else resolve(n); }; requestAnimationFrame(tick); setTimeout(() => resolve(n), 1500); })`;
  const n = await within(contents.executeJavaScript(script) as Promise<number>, 3000);
  return typeof n === 'number' ? n : undefined;
}

/** Ce que le bureau montre, vu par Windows, sur l'écran de la fenêtre. */
async function desktop(win: BrowserWindow): Promise<ImageStats | undefined> {
  const display = screen.getDisplayMatching(win.getBounds());
  const sources = await within(desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: SAMPLE_WIDTH, height: Math.round((SAMPLE_WIDTH * display.bounds.height) / Math.max(1, display.bounds.width)) } }));
  const source = sources?.find((s) => s.display_id === String(display.id)) ?? (sources?.length === 1 ? sources[0] : undefined);
  return source ? statsOf(source.thumbnail) : undefined;
}

let engineNoted = false;
let enginePromise: Promise<void> = Promise.resolve();
/** Pilote de la carte graphique active, quand Chromium l'a dit (journal, avec chaque lecture). */
let gpuDriver: string | undefined;

/** Moteur, commutateurs et carte graphique : une fois par lancement. */
export function noteEngine(): Promise<void> {
  if (engineNoted || OFFSCREEN) return enginePromise;
  engineNoted = true;
  enginePromise = readEngine();
  return enginePromise;
}

async function readEngine(): Promise<void> {
  const switches = SWITCHES.filter((name) => app.commandLine.hasSwitch(name)).map((name) => {
    const value = app.commandLine.getSwitchValue(name);
    return value ? `${name}=${value}` : name;
  });
  const displays = desktopDisplays().map((d) => `${d.bounds.width} × ${d.bounds.height}${d.displayFrequency ? ` à ${d.displayFrequency} Hz` : ''}, ${d.colorDepth} bits, espace ${d.colorSpace || 'non dit'}`); // i18n-ignore : journal
  console.log(`Moteur d’affichage : Electron ${process.versions.electron}, Chromium ${process.versions.chrome}, ${process.arch} ; commutateurs : ${switches.join(' ') || 'aucun'} ; écrans : ${displays.join(' | ')}.`); // i18n-ignore : journal
  try {
    console.log(`Carte graphique (Chromium) : ${summarizeGpuStatus(app.getGPUFeatureStatus() as unknown as Record<string, unknown>)}.`); // i18n-ignore : journal
    const info = await within(app.getGPUInfo('basic'), 6000);
    gpuDriver = gpuDriverLabel(info);
    console.log(`Carte graphique (détail) : ${info ? summarizeGpuInfo(info) : 'sans réponse'}.`); // i18n-ignore : journal
  } catch (error) {
    console.warn(`Carte graphique : relevé impossible (${(error as Error).message}).`); // i18n-ignore : journal
  }
}

/** Temps laissé à Windows pour présenter la fenêtre après un changement de présentation, avant de la remesurer. */
const SETTLE_MS = 2500;
/** Le calque du pointeur du téléphone vient d'être montré : délai avant la mesure qui dit s'il cache la page. */
const OVERLAY_CHECK_MS = 1500;

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms).unref?.());

/** La présentation en clair, pour le journal. */
export function presentationText(p: Presentation): string {
  switch (p) {
    case 'standard':
      return 'plein écran au premier plan absolu'; // i18n-ignore : journal
    case 'ajuste':
      return 'fenêtre posée sur l’écran (une ligne de moins), au premier plan absolu'; // i18n-ignore : journal
    case 'sans-sommet':
      return 'fenêtre posée sur l’écran (une ligne de moins), sans premier plan absolu'; // i18n-ignore : journal
    case 'recree':
      return 'fenêtre recréée, posée sur l’écran sans premier plan absolu'; // i18n-ignore : journal
  }
}

/** Ce que la fenêtre fait de sa présentation : lue, changée, retenue (acquire-window.ts). */
export interface PaintHooks {
  /** La présentation en cours. */
  current(): Presentation;
  /** Applique la présentation suivante ; false : une fenêtre neuve a pris le relais (elle se mesure elle-même). */
  apply(next: Presentation): Promise<boolean> | boolean;
  /** Retient la présentation qui rend l'image pour les ouvertures suivantes ; undefined : aucune ne l'a rendue. */
  retain(p: Presentation | undefined): void;
  /** Cette fenêtre vient d'être recréée par le repli : sa mesure décide de la présentation retenue. */
  recreated?: boolean;
  /** Nos fenêtres transparentes posées sur celle-ci : écartées d'abord quand l'écran est noir. */
  layers?: readonly OverlayLayer[];
}

/** Le suivi d'une fenêtre ouverte. */
export interface PaintWatch {
  /** Un calque vient d'être posé sur la fenêtre : une mesure de plus, une seule fois par fenêtre. */
  overlaid(): void;
}

/**
 * Suit la peinture d'une fenêtre « Récupérer » qui vient d'être montrée : une mesure de chaque couche à
 * PAINT_CHECK_MS (la seconde seulement si la première trouve du noir), notée au journal avec sa lecture, la
 * présentation et le pilote graphique. Si la lecture dit que l'image n'arrive pas (compositeur arrêté,
 * bandeau noir, bureau noir), nos calques transparents sont écartés, puis les présentations de rechange sont
 * essayées l'une après l'autre, chacune remesurée, et la première qui rend l'image est retenue
 * (acquire-presentation.ts). `where` : l'écran voulu.
 */
export function watchPaint(win: BrowserWindow, page: WebContents, where: string, hooks: PaintHooks): PaintWatch {
  if (OFFSCREEN) return { overlaid: () => undefined };
  const engine = noteEngine();
  let second: NodeJS.Timeout | undefined;
  let settling = false;
  const say = (text: string) => console.log(`Navigateur intégré : ${text}`); // i18n-ignore : journal
  const line = (label: string, m: PaintMeasure, verdict: { code: string; text: string }) =>
    say(`${label} sur ${where} : bandeau ${describeStats(m.bar)}, ${m.barFrames ?? '?'} images ; page ${describeStats(m.page)}, ${m.pageFrames ?? '?'} images ; bureau ${describeStats(m.screen)} → ${verdict.code} : ${verdict.text} ; présentation : ${presentationText(hooks.current())} ; pilote graphique : ${gpuDriver ?? 'inconnu'}.`); // i18n-ignore : journal
  const check = async (label: string, index: number): Promise<void> => {
    if (win.isDestroyed() || page.isDestroyed() || settling) return;
    const m = await measure(win, page);
    if (win.isDestroyed()) return;
    await within(engine, 6500);
    // Un autre relevé a commencé le repli pendant cette mesure : il va au bout seul.
    if (win.isDestroyed() || settling) return;
    const verdict = paintVerdict(m);
    line(label, m, verdict);
    // Tout va bien : la seconde mesure est inutile.
    if (verdict.code === 'ok' && index === 0) clearTimeout(second);
    if (isBlackVerdict(verdict.code) && (!isShown(win) || win.isMinimized())) {
      say('fenêtre cachée ou réduite : le noir mesuré n’est pas un défaut d’affichage, pas de repli'); // i18n-ignore : journal
      return;
    }
    const start = hooks.current();
    settling = true;
    try {
      const result = await settlePresentation(start, verdict.code, {
        apply: async (next) => {
          say(`image absente, essai de la présentation : ${presentationText(next)}`); // i18n-ignore : journal
          const here = await hooks.apply(next);
          if (here) await sleep(SETTLE_MS);
          return here;
        },
        measure: async () => {
          const again = await measure(win, page);
          const v = paintVerdict(again);
          line('après changement', again, v); // i18n-ignore : journal
          return v.code;
        },
        layers: hooks.layers?.map((layer) => ({
          name: layer.name,
          remove: async () => {
            if (!(await layer.remove())) return false;
            say(`image absente, calque écarté : ${layer.name}`); // i18n-ignore : journal
            await sleep(SETTLE_MS);
            return true;
          },
          restore: () => layer.restore(),
        })),
      });
      if (result.layers) {
        // La présentation n'y est pour rien : rien n'est retenu, même dans une fenêtre recréée.
        say(`l’image est revenue sans : ${result.layers.join(', ')} ; écarté jusqu’au prochain démarrage`); // i18n-ignore : journal
        return;
      }
      if (result.handedOver) {
        say('fenêtre recréée : la suite se mesure dans la nouvelle'); // i18n-ignore : journal
        return;
      }
      if (result.chosen && (result.chosen !== start || hooks.recreated)) {
        hooks.retain(result.chosen);
        say(`présentation retenue pour les prochaines ouvertures : ${presentationText(result.chosen)}`); // i18n-ignore : journal
      } else if (!result.chosen) {
        hooks.retain(undefined);
        say(`aucune présentation n’a rendu l’image (dernière lecture : ${result.last}) ; rien n’est retenu`); // i18n-ignore : journal
      }
    } finally {
      settling = false;
    }
  };
  PAINT_CHECK_MS.forEach((delay, index) => {
    const timer = setTimeout(() => void check(`peinture à +${delay / 1000} s`, index), delay); // i18n-ignore : journal
    timer.unref?.();
    if (index === 1) second = timer;
  });
  let overlay: NodeJS.Timeout | undefined;
  win.once('closed', () => {
    clearTimeout(second);
    clearTimeout(overlay);
  });
  return {
    overlaid: () => {
      if (overlay || win.isDestroyed()) return;
      overlay = setTimeout(() => void check('peinture sous le pointeur du téléphone', PAINT_CHECK_MS.length), OVERLAY_CHECK_MS); // i18n-ignore : journal
      overlay.unref?.();
    },
  };
}

async function measure(win: BrowserWindow, page: WebContents): Promise<PaintMeasure> {
  const bar = win.webContents;
  const [barStats, pageStats, barFrames, pageFrames, screenStats] = await Promise.all([capture(bar), capture(page), frames(bar), frames(page), within(desktop(win), 6000)]);
  return { bar: barStats, page: pageStats, barFrames, pageFrames, screen: screenStats };
}
