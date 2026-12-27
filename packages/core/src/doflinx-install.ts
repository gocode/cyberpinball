// DOFLinx installé par Cyber Pinball (12/12/2026), pour qu'une borne dont les LED et les retours sont déjà
// décrits (« LED et retours (DOF) ») les allume aussi avec Pinball FX, Midnight et FX3, sans rien régler à
// la main. Téléchargé à la demande du joueur depuis la publication officielle (github.com/DOFLinx/DOFLinx) :
// DOFLinx n'a pas de licence déclarée, Cyber Pinball ne le redistribue donc pas.
//
// Relevé sur la publication V10.12 (fichier DOFLinx_V10.13.zip, 53 098 668 octets, environ 105 Mo extraits) :
// archive à plat, avec sa propre DirectOutput.dll (aucun DOF à installer à part ; DOFLinx
// préfère pourtant un DOF déjà inscrit dans Windows : voir doflinx-dof.ts), Colours.ini et DOFLinx.INI
// dans config\, les effets des jeux dans FX\, FX3\ et Linx\. Essai du même jour sur une borne : ce DOFLinx lit
// tels quels le GlobalConfig, le Cabinet.xml et les ini du dossier DOF de VPX.
//
// Ici, les règles et les fichiers ; le réseau et l'extraction sont dans app/src/doflinx-tool.ts.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { writeFileAtomic } from './atomicwrite';
import { escapeXml, globalConfigReachesIni, type DofSetup } from './dof';
import { DOFLINX_EXE, DOFLINX_INI, DOFLINX_MSG_EXE, DOFLINX_TRIGGER_DLL, dofLinxTriggerFile, dofLinxTriggerState, parseDofLinxIni, setDofLinxGameSetting, type DofLinxGame } from './doflinx';
import { t } from './i18n';
import { PINBALLFX3_EXE_NAMES } from './pinballfx3-folder';

/** Dernière publication, lue par l'API de GitHub. */
export const DOFLINX_LATEST_URL = 'https://api.github.com/repos/DOFLinx/DOFLinx/releases/latest';
/** Seules adresses de téléchargement acceptées. */
export const DOFLINX_DOWNLOAD_PREFIX = 'https://github.com/DOFLinx/DOFLinx/releases/download/';
/** La page du programme, montrée au joueur. */
export const DOFLINX_HOME = 'github.com/DOFLinx/DOFLinx';
/** Taille annoncée avant le téléchargement (V10.13). */
export const DOFLINX_SIZE_HINT = 53_100_000;
/** Place prise une fois extrait. */
export const DOFLINX_DISK_HINT = 105_000_000;
/** Ce que Cyber Pinball note du DOFLinx qu'il a installé, dans son dossier : c'est aussi ce qui le dit à lui. */
export const DOFLINX_STATE_FILE = 'cyberpinball.json';
/** Sans l'un de ces fichiers, l'archive n'est pas celle attendue. */
export const DOFLINX_NEEDED = [DOFLINX_EXE, DOFLINX_MSG_EXE, DOFLINX_TRIGGER_DLL, 'DirectOutput.dll', path.join('config', 'Colours.ini')] as const;

export interface DofLinxRelease {
  /** « 10.13 », d'après le nom du fichier (l'étiquette de la publication peut être en retard). */
  version: string;
  asset: string;
  url: string;
  size: number;
  sha256: string;
}

export interface DofLinxInstalled {
  version: string;
  asset: string;
  sha256: string;
  installed: string;
}

/** L'archive de DOFLinx d'une réponse de l'API ; undefined sans archive officielle ou sans empreinte. */
export function parseDofLinxRelease(json: unknown): DofLinxRelease | undefined {
  const assets = (json as { assets?: unknown } | undefined)?.assets;
  if (!Array.isArray(assets)) return undefined;
  for (const a of assets as { name?: unknown; browser_download_url?: unknown; size?: unknown; digest?: unknown }[]) {
    const version = typeof a?.name === 'string' ? /^DOFLinx_V(\d+(?:\.\d+)+)\.zip$/i.exec(a.name)?.[1] : undefined;
    const sha256 = typeof a?.digest === 'string' ? /^sha256:([0-9a-f]{64})$/i.exec(a.digest)?.[1]?.toLowerCase() : undefined;
    const url = a?.browser_download_url;
    if (!version || !sha256 || typeof url !== 'string' || !url.startsWith(DOFLINX_DOWNLOAD_PREFIX)) continue;
    return { version, asset: a.name as string, url, size: typeof a.size === 'number' ? a.size : DOFLINX_SIZE_HINT, sha256 };
  }
  return undefined;
}

/** Ce que Cyber Pinball a installé dans `dir` ; undefined : rien, ou un DOFLinx qui n'est pas de lui. */
export function readDofLinxInstalled(dir: string): DofLinxInstalled | undefined {
  try {
    const s = JSON.parse(fs.readFileSync(path.join(dir, DOFLINX_STATE_FILE), 'utf8')) as DofLinxInstalled;
    return typeof s.version === 'string' && fs.existsSync(path.join(dir, DOFLINX_EXE)) ? s : undefined;
  } catch {
    return undefined;
  }
}

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

// Sans accent : DOFLinx relit ce fichier, et le joueur peut l'ouvrir dans n'importe quel éditeur.
const BEGIN = '# >>> Cyber Pinball: this part is rewritten before each game. Put your own settings below it.';
const END = '# <<< Cyber Pinball';

/** Le DOFLinx.INI livré dans l'archive, gardé à côté du nôtre (doflinx-tool.ts) : DOFLinx ne le lit pas. */
export const DOFLINX_SHIPPED_INI = `${DOFLINX_INI}.origine`;

/**
 * Les processus à surveiller : ceux que Cyber Pinball connaît, plus ceux de Pinball FX et de Midnight que ce
 * DOFLinx nomme dans sa configuration livrée. Un jeu renommé (FX3 est devenu « Pinball FX Classic » en avril
 * 2026) suit ainsi la mise à jour de DOFLinx.
 */
export function dofLinxProcesses(dir: string): { fx: string[]; linx: string[] } {
  let shipped = new Map<string, string[]>();
  try {
    // lecture entière : configuration livrée avec DOFLinx, 3 Ko
    shipped = parseDofLinxIni(fs.readFileSync(path.join(dir, 'config', DOFLINX_SHIPPED_INI), 'utf8'));
  } catch {
    // Pas de configuration livrée : nos noms suffisent.
  }
  const merge = (own: string[], key: string, wanted: RegExp) => {
    const out = [...own];
    for (const name of shipped.get(key) ?? []) if (wanted.test(name) && !out.some((o) => o.toLowerCase() === name.toLowerCase())) out.push(name);
    return out;
  };
  return {
    fx: merge(['PinballFX-Win64-Shipping', ...PINBALLFX3_EXE_NAMES.map((n) => n.replace(/\.exe$/i, ''))], 'PROCESSES', /^Pinball ?FX/i),
    linx: merge(['PinballM-Win64-Shipping'], 'PROCESSES_LINX', /^Pinball ?(M|FX)/i),
  };
}

/**
 * La partie de DOFLinx.INI que Cyber Pinball écrit. L'ordre compte : les couleurs avant ce qui les nomme,
 * les effets de Midnight (LINX) après PROCESSES. `globalConfig` : celui qui mène aux LED de la borne.
 */
export function dofLinxIniBlock(dir: string, globalConfig: string | undefined): string {
  const folder = (name: string) => `${path.join(dir, name)}\\`;
  const processes = dofLinxProcesses(dir);
  return [
    BEGIN,
    'DEBUG=0',
    `COLOUR_FILE=${path.join(dir, 'config', 'Colours.ini')}`,
    ...(globalConfig ? [`DIRECTOUTPUTGLOBAL=${globalConfig}`] : []),
    `PATH_FX=${folder('FX')}`,
    `PATH_FX_B2S=${folder('B2S')}`,
    `PATH_FX3=${folder('FX3')}`,
    `PATH_FX3_B2S=${folder('B2S')}`,
    `PROCESSES=${processes.fx.join(',')}`,
    `PATH_LINX=${folder('Linx')}`,
    `PATH_LINX_B2S=${folder('B2S')}`,
    `PROCESSES_LINX=${processes.linx.join(',')}`,
    END,
  ].join('\r\n');
}

/** Ce que le joueur a ajouté sous la partie de Cyber Pinball (ses LINK_xx…) ; vide si le fichier n'a pas cette partie. */
export function dofLinxOwnLines(text: string | undefined): string {
  const lines = (text ?? '').split(/\r?\n/);
  const begin = lines.indexOf(BEGIN);
  const end = lines.indexOf(END);
  if (begin < 0 || end < begin) return '';
  return [...lines.slice(0, begin), ...lines.slice(end + 1)].join('\r\n').trim();
}

/** GlobalConfig écrit pour DOFLinx quand la borne n'en a pas un qui mène à ses ini. */
export function dofLinxGlobalConfigXml(setup: DofSetup): string {
  return [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<!-- Written by Cyber Pinball for DOFLinx, rewritten before each game. -->',
    '<GlobalConfig>',
    `  <IniFilesPath>${escapeXml(setup.iniDir ?? setup.dir)}</IniFilesPath>`,
    ...(setup.cabinet ? [`  <CabinetConfigFilePattern>${escapeXml(setup.cabinet.file)}</CabinetConfigFilePattern>`] : []),
    '  <EnableLogging>true</EnableLogging>',
    '</GlobalConfig>',
    '',
  ].join('\r\n');
}

/** Les LED et retours de la borne peuvent-ils servir à DOFLinx ? Il lui faut les ini du configtool. */
export function dofReadyForDofLinx(setup: DofSetup | undefined): boolean {
  return Boolean(setup?.ini.length);
}

/**
 * Écrit la configuration du DOFLinx installé par Cyber Pinball dans `dir`, d'après les LED et retours de la
 * borne (`setup`) ; les lignes ajoutées par le joueur restent. Renvoie les fichiers réécrits (aucun si rien
 * n'a changé). À n'appeler que sur ce DOFLinx-là : un autre appartient au joueur.
 */
export function writeDofLinxConfig(dir: string, setup: DofSetup | undefined): string[] {
  if (!readDofLinxInstalled(dir)) throw new Error(t('Ce DOFLinx n’a pas été installé par Cyber Pinball : sa configuration n’est pas modifiée.'));
  const written: string[] = [];
  const read = (file: string): string | undefined => {
    try {
      return fs.readFileSync(file, 'utf8');
    } catch {
      return undefined;
    }
  };
  const put = (file: string, content: string) => {
    if (read(file) === content) return;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    writeFileAtomic(file, content);
    written.push(file);
  };
  let globalConfig: string | undefined;
  if (setup && globalConfigReachesIni(setup)) globalConfig = setup.globalConfig!.file;
  else if (setup?.iniDir) {
    globalConfig = path.join(dir, 'config', 'GlobalConfig_CyberPinball.xml');
    put(globalConfig, dofLinxGlobalConfigXml(setup));
  }
  const ini = path.join(dir, 'config', DOFLINX_INI);
  const own = dofLinxOwnLines(read(ini));
  put(ini, `${dofLinxIniBlock(dir, globalConfig)}\r\n${own ? `\r\n${own}\r\n` : ''}`);
  return written;
}

// ---------------------------------------------------------------------------
// Dans le dossier du jeu : DOFLinxTrigger.dll et le réglage DOFLinx du jeu
// ---------------------------------------------------------------------------

/**
 * Active DOFLinx pour un jeu : copie DOFLinxTrigger.dll à côté de son exécutable, et rallume son réglage DOFLinx
 * s'il l'a écrit et qu'il est coupé. Seulement quand le joueur appuie sur « Activer » (décision du 12/12/2026).
 */
export function turnOnDofLinx(dir: string, game: DofLinxGame, gameDir: string): string {
  const target = dofLinxTriggerFile(game, gameDir);
  if (!target) throw new Error(t('Ce jeu n’a pas besoin de {dll}.', { dll: DOFLINX_TRIGGER_DLL }));
  if (!fs.existsSync(path.dirname(target))) throw new Error(t('Dossier du jeu introuvable : {dir}', { dir: path.dirname(target) }));
  if (dofLinxTriggerState(dir, game, gameDir) !== 'same') fs.copyFileSync(path.join(dir, DOFLINX_TRIGGER_DLL), target);
  setDofLinxGameSetting(game, gameDir, true);
  return target;
}

/**
 * Retire DOFLinxTrigger.dll du jeu si c'est bien celle de ce DOFLinx, et coupe alors son réglage DOFLinx (sa
 * valeur d'origine) ; la DLL d'un autre DOFLinx reste, avec le réglage. Dit si elle a été retirée.
 */
export function turnOffDofLinx(dir: string, game: DofLinxGame, gameDir: string): boolean {
  if (dofLinxTriggerState(dir, game, gameDir) !== 'same') return false;
  fs.rmSync(dofLinxTriggerFile(game, gameDir)!);
  setDofLinxGameSetting(game, gameDir, false);
  return true;
}
