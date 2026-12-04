// Rubrique Jeux : ce que Windows sait des jeux déjà installés, pour « Ajouter un jeu » (jeux-menu.ts) :
// les raccourcis du Bureau qui mènent à un programme, et l'icône de ce programme.

import { app, nativeImage, shell } from 'electron';
import * as fs from 'node:fs';
import * as path from 'node:path';

const MAX_SHORTCUTS = 12;
/** Ce qu'un raccourci du Bureau ouvre souvent et qui n'est pas un jeu. */
const NOT_A_GAME = /^(unins.*|setup|install|update|chrome|msedge|firefox|brave|opera|explorer|cmd|powershell|pwsh|mstsc|notepad.*)\.exe$/i;

/** Raccourcis du Bureau (le sien et celui commun) vers un programme présent, hors ceux de Windows et Cyber Pinball. */
export function desktopShortcuts(env: NodeJS.ProcessEnv = process.env): { name: string; exe: string }[] {
  const windows = (env.SystemRoot ?? 'C:\\Windows').toLowerCase() + path.sep;
  const found = new Map<string, { name: string; exe: string }>();
  for (const dir of [app.getPath('desktop'), path.join(env.PUBLIC ?? 'C:\\Users\\Public', 'Desktop')]) {
    let names: string[];
    try {
      names = fs.readdirSync(dir).filter((n) => n.toLowerCase().endsWith('.lnk'));
    } catch {
      continue;
    }
    for (const file of names) {
      let exe: string;
      try {
        exe = shell.readShortcutLink(path.join(dir, file)).target;
      } catch {
        continue;
      }
      const key = exe.toLowerCase();
      if (!key.endsWith('.exe') || key.startsWith(windows) || NOT_A_GAME.test(path.basename(exe)) || key === process.execPath.toLowerCase() || !fs.existsSync(exe)) continue;
      if (!found.has(key)) found.set(key, { name: file.slice(0, -4), exe });
    }
  }
  return [...found.values()].sort((a, b) => a.name.localeCompare(b.name)).slice(0, MAX_SHORTCUTS);
}

/** Icône d'un programme, en PNG : la grande (Windows en vignette), sinon celle de l'Explorateur. */
export async function programIcon(exe: string): Promise<Buffer | undefined> {
  const image = await nativeImage.createThumbnailFromPath(exe, { width: 256, height: 256 }).catch(() => app.getFileIcon(exe, { size: 'large' }));
  return image.isEmpty() ? undefined : image.toPNG();
}
