// Écrans du front-end après un plantage du processus GPU de Chromium : mesures et rechargement.
// La décision (quand mesurer, quel écran est en panne, quand recharger) est dans le cœur :
// packages/core/src/gpu-recovery.ts.

import { app, BrowserWindow, desktopCapturer, screen, type NativeImage, type WebContents } from 'electron';
import { gpuRecovery, imageStats, type GpuScreen, type ImageStats, type ScreenProbe, type VideoProbe } from '@cyberpinball/core';

import { isQuitting } from './app-lifetime';
import { createWindow, isShown, OFFSCREEN } from './offscreen';

/** Une mesure qui ne répond pas (rendu bloqué) est abandonnée. */
const MEASURE_TIMEOUT_MS = 4000;
const SAMPLE_WIDTH = 192;

const within = <T>(work: Promise<T>, ms = MEASURE_TIMEOUT_MS): Promise<T | undefined> =>
  Promise.race([work.catch(() => undefined), new Promise<undefined>((resolve) => setTimeout(() => resolve(undefined), ms).unref?.())]);

function statsOf(image: NativeImage): ImageStats | undefined {
  if (image.isEmpty()) return undefined;
  const small = image.getSize().width > SAMPLE_WIDTH ? image.resize({ width: SAMPLE_WIDTH }) : image;
  const { width, height } = small.getSize();
  return imageStats(small.toBitmap(), width, height);
}

/**
 * Dans la page, sur une seconde : images dessinées pendant la première demi-seconde, et chaque vidéo
 * montrée (dans la page, avec une taille) : en lecture, a-t-elle avancé, son état, son erreur.
 */
const PAGE_PROBE = `new Promise((resolve) => {
  const videos = [...document.querySelectorAll('video')].filter((v) => v.isConnected && v.offsetWidth > 0 && v.offsetHeight > 0);
  const start = videos.map((v) => v.currentTime);
  let n = 0;
  const t0 = performance.now();
  const tick = () => { n++; if (performance.now() - t0 < 500) requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  setTimeout(() => resolve({
    frames: n,
    lostCanvases: Number(window.__cpLostCanvases) || 0,
    videos: videos.map((v, i) => ({
      playing: !v.paused && !v.ended,
      advanced: v.currentTime !== start[i],
      readyState: v.readyState,
      ...(v.error ? { error: String(v.error.code) + (v.error.message ? ' ' + v.error.message : '') } : {}),
    })),
  }), 1000);
})`;

/**
 * Posé dans chaque page : un arrêt du GPU rend vides les canevas accélérés (événement contextrestored,
 * qui passe par document en capture). Une page qui redessine elle-même un canevas le marque
 * data-redraws (fallback.js, Matrix) ; les autres canevas montrés sont comptés pour PAGE_PROBE.
 */
const CANVAS_WATCH = `void (window.__cpCanvasWatch || (window.__cpCanvasWatch = true, window.__cpLostCanvases = 0,
  document.addEventListener('contextrestored', (e) => {
    const c = e.target;
    if (c instanceof HTMLCanvasElement && c.isConnected && c.offsetWidth > 0 && !c.hasAttribute('data-redraws')) window.__cpLostCanvases++;
  }, true)))`;

function watchCanvases(win: BrowserWindow): void {
  const install = (): void => {
    if (!win.isDestroyed() && !win.webContents.isDestroyed()) win.webContents.executeJavaScript(CANVAS_WATCH).catch(() => undefined);
  };
  win.webContents.on('dom-ready', install);
  if (!win.webContents.isLoadingMainFrame() && win.webContents.getURL()) install();
}

async function desktopStats(win: BrowserWindow): Promise<ImageStats | undefined> {
  if (OFFSCREEN) return undefined;
  const display = screen.getDisplayMatching(win.getBounds());
  const sources = await within(desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: SAMPLE_WIDTH, height: Math.round((SAMPLE_WIDTH * display.bounds.height) / Math.max(1, display.bounds.width)) } }), 6000);
  const source = sources?.find((s) => s.display_id === String(display.id)) ?? (sources?.length === 1 ? sources[0] : undefined);
  return source ? statsOf(source.thumbnail) : undefined;
}

/** Mesure d'un écran (exportée pour le banc gpu-ecran-noir.test.ts). */
export async function probeWindow(win: BrowserWindow, contents: WebContents = win.webContents): Promise<ScreenProbe> {
  const [inPage, image, desk] = await Promise.all([
    within(contents.executeJavaScript(PAGE_PROBE) as Promise<{ frames: number; lostCanvases: number; videos: VideoProbe[] }>),
    within(contents.capturePage()),
    desktopStats(win),
  ]);
  return { frames: inPage?.frames, videos: inPage?.videos, lostCanvases: inPage?.lostCanvases, page: image ? statsOf(image) : undefined, screen: desk };
}

function asScreen(name: string, win: BrowserWindow): GpuScreen {
  return {
    name,
    shown: () => !win.isDestroyed() && !win.webContents.isDestroyed() && isShown(win) && !win.isMinimized(),
    probe: () => probeWindow(win),
    reload: () => {
      if (!win.isDestroyed() && !win.webContents.isDestroyed()) win.webContents.reload();
    },
  };
}

/**
 * Suit les arrêts du processus GPU de Chromium. `screens` : les fenêtres du front-end, relues à chaque
 * plantage ; `quiet` : ni ouverture, ni chargement, ni partie.
 */
export function watchGpuCrashes(screens: () => Iterable<[string, BrowserWindow]>, quiet: () => boolean): void {
  const recovery = gpuRecovery({
    screens: () => [...screens()].filter(([, win]) => !win.isDestroyed()).map(([name, win]) => asScreen(name, win)),
    quiet,
    quitting: isQuitting,
    wait: (ms) => new Promise<void>((resolve) => setTimeout(resolve, ms).unref()),
    now: () => Date.now(),
    log: (line, warning) => (warning ? console.warn(line) : console.log(line)),
  });
  for (const win of BrowserWindow.getAllWindows()) watchCanvases(win);
  app.on('browser-window-created', (_event, win) => watchCanvases(win));
  app.on('child-process-gone', (_event, details) => {
    if (details.type !== 'GPU' || details.reason === 'clean-exit' || isQuitting()) return;
    void recovery.gpuGone(`Écrans après l’arrêt du GPU de Chromium (${details.reason}, code ${details.exitCode})`); // i18n-ignore : journal
  });
  crashGpuForTrial(process.env.CYBERPINBALL_ESSAI_GPU);
}

/**
 * Essai sur une borne : CYBERPINBALL_ESSAI_GPU="40000,120000" arrête le GPU de Chromium à ces délais
 * après le démarrage (menu ou partie), par chrome://gpucrash dans une page cachée. Sans la variable, rien.
 */
function crashGpuForTrial(spec: string | undefined): void {
  const delays = (spec ?? '').split(',').map(Number).filter((ms) => Number.isFinite(ms) && ms > 0);
  for (const ms of delays) {
    setTimeout(() => {
      if (isQuitting()) return;
      console.log(`Essai : arrêt du GPU de Chromium provoqué (${ms} ms après le démarrage).`); // i18n-ignore : journal des essais
      const page = createWindow({ show: false, width: 64, height: 64, skipTaskbar: true, focusable: false });
      page.loadURL('chrome://gpucrash').catch(() => undefined);
      setTimeout(() => { if (!page.isDestroyed()) page.destroy(); }, 3000).unref();
    }, ms).unref();
  }
}
