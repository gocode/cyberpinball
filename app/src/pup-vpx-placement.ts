// Partie d'un VPX qui lance lui-même PinUP Player (objet COM du script de la table) : ses fenêtres sont
// reportées sur l'écran de leur rôle quand son PinUpPlayer.ini, hérité de PinUP Popper, les place sur un autre
// écran (pupplayer-screens.ts). Rien ne bouge quand ce fichier est cohérent avec les écrans de la borne, ni
// pour un PinUP Player qui tournait avant la partie ; aucun fichier de PinUP n'est modifié.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { activePacks, createPupPlayerPlacer, exeDirOfCommandLine, parsePinupPlayerIni, pupVideosDir, PINUP_PLAYER_PROCESSES, type PupPlayerRole, type Rect } from '@cyberpinball/core';
import { listWindows, processCommandLine, processIdsByName, setWindowBounds, type WindowInfo } from '@cyberpinball/win-displays';

const ROLE_NAMES: Record<PupPlayerRole, string> = { topper: 'topper', backglass: 'fronton', dmd: 'DMD' }; // i18n-ignore : journal

const fmt = (r: Rect) => `(${r.x}, ${r.y}, ${r.width} × ${r.height})`; // i18n-ignore : journal

/** screens.pup du seul PuP-Pack actif de la table ; plusieurs packs ou aucun : undefined (place seule). */
function tableScreensPup(tableFolder: string | undefined): string | undefined {
  if (!tableFolder) return undefined;
  const packs = activePacks(tableFolder);
  const dir = pupVideosDir(tableFolder);
  if (packs.length !== 1 || !dir) return undefined;
  try {
    return fs.readFileSync(path.join(dir, packs[0]!, 'screens.pup'), 'latin1');
  } catch {
    return undefined;
  }
}

export interface PupVpxPlacementOptions {
  label: string;
  tableFolder?: string;
  roleRect: (role: PupPlayerRole) => Rect | undefined;
  log: (line: string) => void;
  /** Essais : processus, fenêtres et déplacement simulés. */
  pids?: () => number[];
  commandLine?: (pid: number) => string | undefined;
  readFile?: (file: string) => string | undefined;
  windows?: () => WindowInfo[];
  setBounds?: (w: WindowInfo, r: Rect) => boolean;
}

/**
 * À lancer au début d'une partie de VPX : relevé chaque seconde des fenêtres des processus de PinUP Player
 * apparus depuis. Rend l'arrêt du suivi.
 */
export function watchPupVpxPlacement(options: PupVpxPlacementOptions): () => void {
  const tick = pupVpxPlacement(options);
  const timer = setInterval(tick, 1000);
  timer.unref?.();
  return () => clearInterval(timer);
}

/** Un relevé du suivi (watchPupVpxPlacement) ; les processus de PinUP présents à l'appel ne sont jamais touchés. */
export function pupVpxPlacement(options: PupVpxPlacementOptions): () => void {
  const pids = options.pids ?? (() => PINUP_PLAYER_PROCESSES.flatMap((exe) => processIdsByName(exe)));
  const commandLine = options.commandLine ?? processCommandLine;
  const readFile =
    options.readFile ??
    ((file: string) => {
      try {
        return fs.readFileSync(file, 'latin1');
      } catch {
        return undefined;
      }
    });
  const windows = options.windows ?? (() => listWindows((w) => w.visible));
  const setBounds = options.setBounds ?? setWindowBounds;
  const before = new Set(pids());
  let placer: ReturnType<typeof createPupPlayerPlacer> | undefined;
  let done = false;

  const tick = () => {
    if (done) return;
    const started = pids().filter((p) => !before.has(p));
    if (!started.length) return;
    if (!placer) {
      const dir = started.map((p) => exeDirOfCommandLine(commandLine(p))).find(Boolean);
      const text = dir ? readFile(path.join(dir, 'PinUpPlayer.ini')) : undefined;
      if (text === undefined) {
        options.log(`${options.label} : PinUP Player lancé par la table, son PinUpPlayer.ini est introuvable : ses fenêtres restent où il les met.`); // i18n-ignore : journal
        done = true;
        return;
      }
      placer = createPupPlayerPlacer(parsePinupPlayerIni(text), options.roleRect, tableScreensPup(options.tableFolder));
      for (const s of placer.shifts) {
        options.log(`${options.label} : le PinUpPlayer.ini de PinUP Player place son écran ${s.display} (${ROLE_NAMES[s.role]}) en ${fmt(s.from)}, hors de l'écran ${ROLE_NAMES[s.role]} de la borne ${fmt(s.to)} (réglage hérité d'une autre disposition des écrans) : ses fenêtres y sont reportées pendant la partie, le fichier n'est pas modifié.`); // i18n-ignore : journal
      }
    }
    if (!placer.shifts.length) return;
    const own = windows().filter((w) => started.includes(w.pid) && w.visible);
    for (const m of placer.tick(own.map((w) => ({ key: w.handle, title: w.title, rect: w.rect, w })))) {
      if (setBounds(m.window.w, m.to)) options.log(`${options.label} : fenêtre ${m.window.title || '(sans titre)'} de PinUP Player reportée de ${fmt(m.window.rect)} à ${fmt(m.to)} (écran ${ROLE_NAMES[m.shift.role]}).`); // i18n-ignore : journal
    }
  };
  return tick;
}
