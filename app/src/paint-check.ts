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
import { describeStats, imageStats, offscreenMode, paintVerdict, summarizeGpuInfo, summarizeGpuStatus, type ImageStats, type PaintMeasure } from '@cyberpinball/core';

import { desktopDisplays } from './offscreen';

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

/** Moteur, commutateurs et carte graphique : une fois par lancement. */
export async function noteEngine(): Promise<void> {
  if (engineNoted || OFFSCREEN) return;
  engineNoted = true;
  const switches = SWITCHES.filter((name) => app.commandLine.hasSwitch(name)).map((name) => {
    const value = app.commandLine.getSwitchValue(name);
    return value ? `${name}=${value}` : name;
  });
  const displays = desktopDisplays().map((d) => `${d.bounds.width} × ${d.bounds.height}${d.displayFrequency ? ` à ${d.displayFrequency} Hz` : ''}, ${d.colorDepth} bits, espace ${d.colorSpace || 'non dit'}`); // i18n-ignore : journal
  console.log(`Moteur d’affichage : Electron ${process.versions.electron}, Chromium ${process.versions.chrome}, ${process.arch} ; commutateurs : ${switches.join(' ') || 'aucun'} ; écrans : ${displays.join(' | ')}.`); // i18n-ignore : journal
  try {
    console.log(`Carte graphique (Chromium) : ${summarizeGpuStatus(app.getGPUFeatureStatus() as unknown as Record<string, unknown>)}.`); // i18n-ignore : journal
    const info = await within(app.getGPUInfo('basic'), 6000);
    console.log(`Carte graphique (détail) : ${info ? summarizeGpuInfo(info) : 'sans réponse'}.`); // i18n-ignore : journal
  } catch (error) {
    console.warn(`Carte graphique : relevé impossible (${(error as Error).message}).`); // i18n-ignore : journal
  }
}

/**
 * Suit la peinture d'une fenêtre « Récupérer » qui vient d'être montrée : une
 * mesure de chaque couche à PAINT_CHECK_MS (la seconde seulement si la première trouve du noir), notée au
 * journal avec sa lecture. `where` : l'écran voulu, pour les lignes du journal.
 */
export function watchPaint(win: BrowserWindow, page: WebContents, where: string): void {
  if (OFFSCREEN) return;
  void noteEngine();
  let second: NodeJS.Timeout | undefined;
  PAINT_CHECK_MS.forEach((delay, index) => {
    const timer = setTimeout(() => {
      if (win.isDestroyed() || page.isDestroyed()) return;
      void measure(win, page).then((m) => {
        if (win.isDestroyed()) return;
        const verdict = paintVerdict(m);
        console.log( // i18n-ignore : journal
          `Navigateur intégré : peinture à +${delay / 1000} s sur ${where} : bandeau ${describeStats(m.bar)}, ${m.barFrames ?? '?'} images ; page ${describeStats(m.page)}, ${m.pageFrames ?? '?'} images ; bureau ${describeStats(m.screen)} → ${verdict.code} : ${verdict.text}.`,
        );
        // Tout va bien : la seconde mesure est inutile.
        if (verdict.code === 'ok' && index === 0) clearTimeout(second);
      });
    }, delay);
    timer.unref?.();
    if (index === 1) second = timer;
  });
  win.once('closed', () => clearTimeout(second));
}

async function measure(win: BrowserWindow, page: WebContents): Promise<PaintMeasure> {
  const bar = win.webContents;
  const [barStats, pageStats, barFrames, pageFrames, screenStats] = await Promise.all([capture(bar), capture(page), frames(bar), frames(page), within(desktop(win), 6000)]);
  return { bar: barStats, page: pageStats, barFrames, pageFrames, screen: screenStats };
}
