// Les réglages du VPX que le joueur utilise ailleurs (PinUP Popper, PinballY, VPX seul), pour reprendre sa lumière dans le
// VPinballX.ini de Cyber Pinball (packages/core/src/vpx-lumiere.ts). Lecture seule : rien n'y est jamais écrit.
// VPX range ses réglages dans %APPDATA%\VPinballX (10.8.0), dans un dossier par version (10.8.1 et après, qui recopie à
// son premier lancement ceux de la version d'avant, date d'écriture comprise), à côté de son exécutable (installation
// portable) ou dans le registre (10.7 et avant). VPX réécrit son fichier en quittant : le plus récent est celui du VPX
// en usage.

import { spawn } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { latestVpxSettingsFile, registryPlayerIni, type PlayerVpxSettings, type VpxSetting } from '@cyberpinball/core';
import { installationHintsIfKnown } from './installation-hints';

/** Où VPX 10.7 et avant rangeaient leurs réglages. */
const VP10_PLAYER_KEY = 'HKCU\\Software\\Visual Pinball\\VP10\\Player';

/** Les VPinballX.ini que les VPX du PC lisent sans -Ini, avec leur date d'écriture. */
function settingsFiles(): { path: string; mtimeMs: number }[] {
  const files: string[] = [];
  const base = process.env.APPDATA ? path.join(process.env.APPDATA, 'VPinballX') : undefined;
  if (base) {
    files.push(path.join(base, 'VPinballX.ini'));
    try {
      for (const entry of fs.readdirSync(base, { withFileTypes: true })) {
        if (entry.isDirectory() && /^\d+\.\d+$/.test(entry.name)) files.push(path.join(base, entry.name, 'VPinballX.ini'));
      }
    } catch {
      /* pas de dossier : aucun VPX n'a tourné sans -Ini sur ce compte */
    }
  }
  // Le dossier de VPinballX.exe que VPinMAME connaît (vpxpath), s'il a déjà été lu : une installation portable.
  const vpx = installationHintsIfKnown()?.vpx;
  if (vpx) files.push(path.join(vpx, 'VPinballX.ini'));
  return files.flatMap((file) => {
    try {
      return [{ path: file, mtimeMs: fs.statSync(file).mtimeMs }];
    } catch {
      return [];
    }
  });
}

/**
 * Les réglages du VPX en usage hors de Cyber Pinball : son VPinballX.ini le plus récent, hors des dossiers `exclude`
 * (ceux de Cyber Pinball), sinon le registre. undefined : aucun autre VPX sur ce compte.
 */
export function playerVpxSettings(exclude: readonly string[]): PlayerVpxSettings | undefined {
  const file = latestVpxSettingsFile(settingsFiles(), exclude);
  if (file) {
    try {
      // lecture entière : fichier de réglages de quelques dizaines de Ko
      return { path: file, text: fs.readFileSync(file, 'utf8') };
    } catch {
      /* illisible : le registre, s'il en dit quelque chose */
    }
  }
  return registrySettings();
}

/**
 * Le registre ne change pas sous Cyber Pinball : lu une fois par lancement, tant qu'aucun fichier ne répond. La
 * synchronisation du VPinballX.ini peut tourner au démarrage : reg.exe est lancé sans l'attendre, et ce premier appel
 * ne répond rien. Rien n'étant alors noté comme repris, la synchronisation suivante (au plus tard la partie suivante)
 * reprend la lumière lue.
 */
let registryRead: { value: PlayerVpxSettings | undefined } | undefined;
let registryPending = false;
function registrySettings(): PlayerVpxSettings | undefined {
  if (process.platform !== 'win32') return undefined;
  if (registryRead) return registryRead.value;
  if (!registryPending) {
    registryPending = true;
    readRegistry((value) => {
      registryRead = { value };
    });
  }
  return undefined;
}

function readRegistry(done: (value: PlayerVpxSettings | undefined) => void): void {
  let finished = false;
  const finish = (value: PlayerVpxSettings | undefined): void => {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    done(value);
  };
  let out = '';
  let child: ReturnType<typeof spawn>;
  try {
    child = spawn('reg', ['query', VP10_PLAYER_KEY], { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
  } catch {
    done(undefined);
    return;
  }
  const timer = setTimeout(() => {
    child.kill();
    finish(undefined);
  }, 5000);
  child.stdout?.setEncoding('utf8');
  child.stdout?.on('data', (chunk: string) => {
    out += chunk;
  });
  child.on('error', () => finish(undefined));
  child.on('close', (code) => finish(code === 0 && out ? { path: VP10_PLAYER_KEY, text: registryPlayerIni(out) } : undefined));
}

/** La ligne du journal d'une reprise de la lumière du joueur. */
export function playerLightLog(light: { source: string; settings: readonly VpxSetting[] }): string {
  if (!light.settings.length) return `Lumière des tables : rien à reprendre de ${light.source} (aucun niveau imposé, ou déjà réglé ici).`; // i18n-ignore : journal
  const list = light.settings.map((s) => `[${s.section}] ${s.key} = ${s.value}`).join(', ');
  return `Lumière des tables : reprise de ${light.source} : ${list}.`; // i18n-ignore : journal
}
