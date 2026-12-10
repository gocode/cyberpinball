// Captures pour un rapport, prises depuis le téléphone : la partie Electron (la réserve et la
// réduction : core/report-captures.ts).
//   - « Capturer les écrans de la borne » : chaque écran d'un rôle (playfield, fronton, DMD, topper)
//     par desktopCapturer, tel qu'il est affiché, menu ou partie ; deux rôles sur un même écran
//     (zones) donnent une seule image, « Fronton + DMD ». Sans écran attribué, tous les écrans du PC.
//   - Hors écran (essais), les écrans sont simulés : les fenêtres du menu sont capturées
//     (capturePage), jamais le vrai bureau.
//   - « Photo pour un rapport » : le téléphone l'a déjà redessinée (droite, sans EXIF ni position) ;
//     elle est réduite ici comme une capture.
// La télécommande (phone-remote.ts) les demande et montre les vignettes ; le formulaire des retours
// (feedback-menu.ts) les joint au prochain rapport.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { desktopCapturer, nativeImage, screen, type BrowserWindow, type NativeImage } from 'electron';
import {
  CAPTURE_THUMB_SIDE,
  captureFileName,
  createCaptureShelf,
  fitJpeg,
  fitSize,
  roleLabel,
  t,
  type CaptureShelf,
  type NewCapture,
  type ObservedDisplay,
  type RoleId,
} from '@cyberpinball/core';
import { OFFSCREEN, windowRect } from './offscreen';
import type { PhoneCaptures, RemoteCapturesView } from './phone-remote';

const ROLE_ORDER: readonly RoleId[] = ['playfield', 'backglass', 'dmd', 'topper'];
/** Une capture en cours suffit : un second appui attend la première. */
const SCREENS_TIMEOUT_MS = 15_000;
/** Les captures expirées sont oubliées à ce rythme (le téléphone voit sa liste se vider). */
const EXPIRY_CHECK_MS = 60_000;

export interface ReportCapturesHost {
  /** L'écran de chaque rôle de la borne (frontend.ts, menuAssignments). */
  displays(): Partial<Record<RoleId, ObservedDisplay>>;
  /** Les fenêtres du menu, par rôle : seule source hors écran. */
  windows(): ReadonlyMap<RoleId, BrowserWindow>;
  /** Dossier de passage d'une photo reçue du téléphone. */
  dataDir: string;
  /** Ouvre « Signaler un problème » à la borne (le rapport commencé, s'il y en a un). */
  report(): void;
  /** La table en cours de partie (titre), notée sur les captures prises pendant qu'on la joue. */
  table?(): string | undefined;
  /** Un rapport commencé attend à la borne (feedback-menu.ts) : le téléphone dit « ton rapport en cours ». */
  draft?(): boolean;
  log(line: string): void;
}

export interface ReportCaptures extends PhoneCaptures {
  shelf: CaptureShelf;
  stop(): void;
}

/** Une image réduite pour un rapport : le JPEG qui tient, et sa vignette. */
function encodeCapture(image: NativeImage, kind: NewCapture['kind'], label: string, name: string): NewCapture | undefined {
  if (image.isEmpty()) return undefined;
  const size = image.getSize();
  const scaled = (side: number) => {
    const fit = fitSize(size.width, size.height, side);
    return fit.width < size.width ? image.resize({ ...fit, quality: 'good' }) : image;
  };
  const data = fitJpeg((side, quality) => scaled(side).toJPEG(quality));
  if (!data) return undefined;
  const thumb = scaled(CAPTURE_THUMB_SIDE).toJPEG(70);
  return { kind, label, name, data, thumb, width: size.width, height: size.height };
}

export function createReportCaptures(host: ReportCapturesHost): ReportCaptures {
  const shelf = createCaptureShelf();
  let running: Promise<string | undefined> | undefined;
  const expiry = setInterval(() => void shelf.list(), EXPIRY_CHECK_MS);
  expiry.unref?.();
  // Une photo n'y reste que le temps de la lire : ce qui traîne vient d'un envoi coupé par une fermeture.
  const photoDir = path.join(host.dataDir, 'photos-rapport'); // i18n-ignore : dossier de passage
  try {
    fs.rmSync(photoDir, { recursive: true, force: true });
  } catch {
    // Un fichier encore ouvert : il partira au prochain démarrage.
  }

  /** Écrans de la borne, regroupés : un écran porte un ou plusieurs rôles (zones). */
  function screensByDisplay(): { display: ObservedDisplay; roles: RoleId[] }[] {
    const all = host.displays();
    const out: { display: ObservedDisplay; roles: RoleId[] }[] = [];
    for (const role of ROLE_ORDER) {
      const display = all[role];
      if (!display) continue;
      const same = out.find((g) => g.display.gdiName === display.gdiName);
      if (same) same.roles.push(role);
      else out.push({ display, roles: [role] });
    }
    return out;
  }

  const labelOf = (roles: readonly RoleId[]) => roles.map((r) => roleLabel(r)).join(' + ');

  /** Hors écran : les fenêtres du menu, chacune sous son rôle. */
  async function fromWindows(): Promise<{ label: string; part: string; image: NativeImage }[]> {
    const out: { label: string; part: string; image: NativeImage }[] = [];
    const wins = host.windows();
    for (const role of ROLE_ORDER) {
      const win = wins.get(role);
      if (!win || win.isDestroyed()) continue;
      out.push({ label: roleLabel(role), part: role, image: await win.webContents.capturePage() });
    }
    return out;
  }

  /** Le vrai bureau : la source de desktopCapturer de chaque écran de la borne, ou tous les écrans. */
  async function fromDesktop(): Promise<{ label: string; part: string; image: NativeImage }[]> {
    const groups = screensByDisplay();
    // Assez grand pour la réduction (1920 au plus) : l'image garde ses proportions dans ce carré.
    const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 1920, height: 1920 } });
    if (!groups.length) {
      return sources.map((s, i) => ({ label: t('Écran {n}', { n: i + 1 }), part: `ecran-${i + 1}`, image: s.thumbnail })); // i18n-ignore : nom de fichier (part)
    }
    const out: { label: string; part: string; image: NativeImage }[] = [];
    for (const g of groups) {
      const id = String(screen.getDisplayMatching(windowRect(g.display.bounds)).id);
      const source = sources.find((s) => s.display_id === id);
      if (!source) {
        host.log(`Captures : écran ${g.display.bounds.width} × ${g.display.bounds.height} (${g.roles.join(', ')}) introuvable.`); // i18n-ignore : journal
        continue;
      }
      out.push({ label: labelOf(g.roles), part: g.roles.join('-'), image: source.thumbnail });
    }
    return out;
  }

  async function capture(): Promise<string | undefined> {
    const started = Date.now();
    let shots: { label: string; part: string; image: NativeImage }[];
    try {
      shots = await Promise.race([
        OFFSCREEN ? fromWindows() : fromDesktop(),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('délai dépassé')), SCREENS_TIMEOUT_MS).unref?.()), // i18n-ignore : journal
      ]);
    } catch (error) {
      host.log(`Captures : capture des écrans impossible (${(error as Error).message}).`); // i18n-ignore : journal
      return t('La borne n’a pas pu capturer ses écrans.');
    }
    const at = new Date();
    const table = host.table?.();
    const items = shots
      .map((s) => encodeCapture(s.image, 'screen', s.label, captureFileName('screen', s.part, at)))
      .filter((c): c is NewCapture => Boolean(c))
      .map((c) => (table ? { ...c, table } : c));
    if (!items.length) return t('La borne n’a pas pu capturer ses écrans.');
    shelf.put(items);
    host.log(`Captures : ${items.length} écran(s) capturé(s) en ${Date.now() - started} ms.`); // i18n-ignore : journal
    return undefined;
  }

  return {
    shelf,
    screens() {
      running ??= capture().finally(() => (running = undefined));
      return running;
    },
    photo(data) {
      const image = nativeImage.createFromBuffer(data);
      const item = encodeCapture(image, 'photo', t('Photo'), captureFileName('photo', '', new Date()));
      if (!item) return t('La borne n’a pas pu lire cette photo.');
      const table = host.table?.();
      shelf.put([table ? { ...item, table } : item]);
      host.log(`Captures : photo reçue du téléphone (${image.getSize().width} × ${image.getSize().height}).`); // i18n-ignore : journal
      return undefined;
    },
    // Créé par la télécommande à la réception (phone-remote.ts, startUpload).
    photoDir: () => photoDir,
    drop: (id) => shelf.drop(id),
    report: () => host.report(),
    view(): RemoteCapturesView {
      return {
        items: shelf.list().map((c) => ({ id: c.id, label: c.label, kind: c.kind, size: c.data.length, w: c.width, h: c.height, d: Buffer.from(c.thumb).toString('base64') })),
        joined: shelf.joined(),
        ...(host.draft?.() ? { draft: true as const } : {}),
      };
    },
    onChange: (listener) => void shelf.onChange(listener),
    stop: () => clearInterval(expiry),
  };
}
