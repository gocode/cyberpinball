import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  configIniPath,
  loadCabinet,
  DEFAULT_VPX_PROFILE,
  readRootPointer,
  resolveLocations,
  setTableIniProfile,
  withBackglassChoice,
  withVpxIniFolder,
  writeRootPointer,
  type Locations,
  type VpxProfile,
} from '@cyberpinball/core';
import { componentStatus, loadManifest } from '@cyberpinball/installer';
import { ownVpx, seedTrialIni, trialProfileName, vpxInUse, type VpxInUse } from './vpx-essai';

/** La version de VPX que les parties lancent : la version d'essai choisie, sinon la version active. */
export function vpxCurrent(loc: Locations): VpxInUse | undefined {
  return vpxInUse(loc);
}

/**
 * Exécutable de la version de VPX des parties : la version active (jonction « current »), ou la
 * version d'essai choisie (son propre dossier).
 */
export function vpxInstall(loc: Locations): { exe: string; version: string; trial?: boolean } | undefined {
  return installOf(loc, vpxCurrent(loc));
}

function installOf(loc: Locations, used: VpxInUse | undefined): { exe: string; version: string; trial?: boolean } | undefined {
  if (!loc.root || !used) return undefined;
  const component = used.entry ?? loadManifest().find((c) => c.id === 'vpx' && !c.trial);
  if (!component) return undefined;
  const status = componentStatus(loc.root, { ...component, version: used.version });
  if (!status.executable) return undefined;
  const dir = used.trial ? status.paths.version : status.paths.current;
  return { exe: path.join(dir, path.basename(status.executable)), version: used.version, ...(used.trial && { trial: true }) };
}

/** Le VPX de Cyber Pinball, même pendant un essai d'une autre version : le serveur du DMD charge sa DLL. */
export function baseVpxInstall(loc: Locations): ReturnType<typeof vpxInstall> {
  return installOf(loc, ownVpx(loc));
}

/**
 * Emplacements effectifs. Installé, l'exécutable se trouve dans <racine>\app\ :
 * il prend le dossier parent comme racine, sans rien demander. Lancé depuis les
 * sources, il utilise la racine mémorisée, ou le bac à sable tant qu'il n'y en a pas.
 * En mode d'essai de VPX, les VPinballX.ini sont ceux de la version d'essai (vpx-essai.ts).
 */
export function locations(): Locations {
  const self = installedRoot();
  const loc = resolveLocations({ ...process.env, CYBERPINBALL_ROOT: process.env.CYBERPINBALL_ROOT ?? self });
  // Les outils lancés à côté (synchronisation, installeur) retrouvent ainsi la même racine.
  if (self && !process.env.CYBERPINBALL_HOME && readRootPointer(loc.pointerFile) !== self) {
    writeRootPointer(loc.pointerFile, self);
  }
  const used = vpxCurrent(loc);
  setTableIniProfile(used?.trial ? trialProfileName(used.version) : '');
  return used?.trial ? withVpxIniFolder(loc, (baseIni) => seedTrialIni(baseIni, used.version, loc.dataDir)) : loc;
}

/** Le VPinballX.ini du VPX de Cyber Pinball, même en mode d'essai. */
export function ownVpxIni(): string {
  const self = installedRoot();
  const own = resolveLocations({ ...process.env, CYBERPINBALL_ROOT: process.env.CYBERPINBALL_ROOT ?? self });
  return configIniPath(own.vpxIni, loadCabinet(own.dataDir));
}

/** Racine d'une installation : le dossier qui contient app\CyberPinball.exe. */
function installedRoot(): string | undefined {
  const exeDir = path.dirname(process.execPath);
  return path.basename(exeDir).toLowerCase() === 'app' ? path.dirname(exeDir) : undefined;
}

export function backupDir(dataDir: string): string {
  return path.join(dataDir, 'backups');
}

/**
 * Profil de la version de VPX installée (manifeste), sinon celui de la version
 * que Cyber Pinball installerait. Une version inconnue du manifeste garde le profil par défaut.
 */
export function vpxProfile(loc: Locations): { profile: VpxProfile; source: string } {
  const active = loc.root ? vpxCurrent(loc) : undefined;
  const entry = active ? active.entry : loadManifest().find((c) => c.id === 'vpx' && !c.trial);
  if (active && !active.entry) {
    return { profile: DEFAULT_VPX_PROFILE, source: `VPX ${active.version}, absent du manifeste : profil par défaut` }; // i18n-ignore : sortie console de npm run sync
  }
  const settings = (entry?.adapterSettings ?? {}) as Partial<VpxProfile>;
  const { installed, defaultIni } = backglassFacts(loc);
  return {
    profile: withBackglassChoice({ ...DEFAULT_VPX_PROFILE, ...settings }, installed, defaultIni?.text),
    source: `VPX ${entry?.version ?? '?'}${active ? '' : ' (pas encore installé)'}`, // i18n-ignore : sortie console de npm run sync
  };
}

/**
 * VPinballX.ini par défaut de VPX : %APPDATA%\\VPinballX\\<majeure.mineure>\\VPinballX.ini, celui que VPX lirait sans -Ini
 * (Cyber Pinball lance VPX avec le sien, vpx-ini.ts).
 */
export function vpxDefaultIniPath(version: string): string {
  const minor = version.split(/[.-]/).slice(0, 2).join('.');
  return path.join(process.env.APPDATA ?? '', 'VPinballX', minor, 'VPinballX.ini');
}

/** Dossiers de plugins\ du VPX des parties qui portent un plugin.cfg (le plugin est posé), et ce que dit le VPinballX.ini par défaut de VPX. */
export function backglassFacts(loc: Locations): { installed: string[]; defaultIni?: { path: string; text: string } } {
  const used = loc.root ? vpxInstall(loc) : undefined;
  if (!used) return { installed: [] };
  const dir = path.join(path.dirname(used.exe), 'plugins');
  let installed: string[] = [];
  try {
    installed = fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory() && fs.existsSync(path.join(dir, e.name, 'plugin.cfg'))).map((e) => {
      const cfg = fs.readFileSync(path.join(dir, e.name, 'plugin.cfg'), 'utf8');
      return /^\s*id\s*=\s*"([^"]+)"/m.exec(cfg)?.[1] ?? e.name;
    });
  } catch {
    /* pas de dossier plugins : rien de posé */
  }
  const file = vpxDefaultIniPath(used.version);
  let text: string | undefined;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch {
    /* pas d'ini par défaut : VPX n'a jamais tourné sans -Ini */
  }
  return { installed, ...(text !== undefined && { defaultIni: { path: file, text } }) };
}
