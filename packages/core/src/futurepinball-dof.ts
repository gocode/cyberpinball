// DOF (LED, vibreurs, toys) avec Future Pinball : les règles, sans réseau ni registre (le montage est dans
// app/src/futurepinball-dof.ts). Relevé le 18/12/2026 sur une borne et dans les sources de DirectOutput (MIT) :
//
// - Une table Future Pinball parle à DOF par l'objet COM « DirectOutput.ComObject » (BAM, plugin iCOM, ou le
//   script de la table : PinEvent V2 comme Masters of the Universe). Si l'objet n'existe pas, la table coupe DOF
//   sans rien dire ; PinEvent V2 ne le sollicite d'ailleurs que si BAM est en mode cabinet (Camera.Mode = 1).
// - Future Pinball, FPLoader et BAM sont des programmes 32 bits : seul le DOF « x86 » s'y charge. L'objet COM
//   enregistré par l'ancien DOF de la borne pointait vers C:\DirectOutput\x64, dossier disparu, et sous la
//   clé 64 bits : une table 32 bits ne le voyait même pas.
// - DOF cherche son GlobalConfig_<application>.xml dans <dossier de la DLL>\Config ; Init("B2SServer", "", profil)
//   lit les ini du configtool et prend la configuration de la ROM / du profil demandé (fp_pe_motu_ce…).
// - Le port des LED (COM3) ne s'ouvre qu'une fois : Cyber Pinball doit le lâcher avant la partie.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { escapeXml, type DofSetup } from './dof';

/** Dernière publication de DOF, lue par l'API de GitHub. */
export const DOF_LATEST_URL = 'https://api.github.com/repos/DirectOutput/DirectOutput/releases/latest';
/** Seules adresses de téléchargement acceptées. */
export const DOF_DOWNLOAD_PREFIX = 'https://github.com/DirectOutput/DirectOutput/releases/download/';
/** Taille annoncée avant le téléchargement (v3.3, build x86). */
export const DOF_SIZE_HINT = 10_841_506;
/** Ce que Cyber Pinball note du DOF qu'il a installé, dans son dossier. */
export const DOF_STATE_FILE = 'cyberpinball.json';
/** Sans l'un de ces fichiers, l'archive n'est pas celle attendue. */
export const DOF_NEEDED = ['DirectOutput.dll', 'DirectOutputComObject.dll'] as const;
/** Nom sous lequel les tables créent l'objet (CreateObject, iCOM). */
export const DOF_PROG_ID = 'DirectOutput.ComObject';
/** Classe COM de l'objet (DirectOutputCom.ComObject) : la même dans toutes les versions de DOF. */
export const DOF_COM_CLSID = '{A23BFDBC-9A8A-46C0-8672-60F23D54FFB6}';
/** Application que les tables annoncent à Init : d'où le nom du GlobalConfig. */
export const DOF_HOST_NAME = 'B2SServer';
export const DOF_GLOBAL_CONFIG = `GlobalConfig_${DOF_HOST_NAME}.xml`;
export const DOF_LOG = 'DirectOutput.log';

export interface DofRelease {
  /** « 3.3.30 », d'après le nom du fichier. */
  version: string;
  asset: string;
  url: string;
  size: number;
  sha256: string;
}

export interface DofInstalled {
  version: string;
  asset: string;
  sha256: string;
  installed: string;
  /** Empreinte de l'archive pour laquelle l'objet COM a été enregistré (change à chaque mise à jour). */
  registeredFor?: string;
}

/** L'archive 32 bits d'une réponse de l'API ; undefined sans archive officielle ou sans empreinte. */
export function parseDofRelease(json: unknown): DofRelease | undefined {
  const assets = (json as { assets?: unknown } | undefined)?.assets;
  if (!Array.isArray(assets)) return undefined;
  for (const a of assets as { name?: unknown; browser_download_url?: unknown; size?: unknown; digest?: unknown }[]) {
    const version = typeof a?.name === 'string' ? /^DirectOutput-(\d+(?:\.\d+)+)-[0-9a-f]+-Release-x86(?:\.\d+)?\.zip$/i.exec(a.name)?.[1] : undefined;
    const sha256 = typeof a?.digest === 'string' ? /^sha256:([0-9a-f]{64})$/i.exec(a.digest)?.[1]?.toLowerCase() : undefined;
    const url = a?.browser_download_url;
    if (!version || !sha256 || typeof url !== 'string' || !url.startsWith(DOF_DOWNLOAD_PREFIX)) continue;
    return { version, asset: a.name as string, url, size: typeof a.size === 'number' ? a.size : DOF_SIZE_HINT, sha256 };
  }
  return undefined;
}

/** Ce que Cyber Pinball a installé dans `dir` ; undefined : rien, ou un DOF qui n'est pas de lui. */
export function readDofInstalled(dir: string): DofInstalled | undefined {
  try {
    const s = JSON.parse(fs.readFileSync(path.join(dir, DOF_STATE_FILE), 'utf8')) as DofInstalled;
    return typeof s.version === 'string' && DOF_NEEDED.every((f) => fs.existsSync(path.join(dir, f))) ? s : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Le relais d'événements de Cyber Pinball (dof-evenements-jeu.ts) ne sert que les tables de VPX. Une partie d'un autre
 * moteur (Future Pinball, Pinball FX…) ne le consulte pas : le port des LED va à DOF dès le chargement, sinon
 * Cyber Pinball le garde et DOF répond « COM3 est déjà utilisé » (18/12/2026, Future Pinball).
 */
export function tapAppliesTo(emulator: string): boolean {
  return emulator === 'vpx';
}

/** DOF peut-il servir une table ? Il lui faut les ini du configtool, comme à DOFLinx. */
export function dofReadyForFuturePinball(setup: DofSetup | undefined): boolean {
  return Boolean(setup?.ini.length);
}

/** GlobalConfig_B2SServer.xml du DOF de Cyber Pinball : les ini et le Cabinet.xml de la borne, le journal dans notre dossier. */
export function dofGlobalConfigXml(setup: DofSetup, logFile: string): string {
  return [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<!-- Written by Cyber Pinball for Future Pinball tables, rewritten before each game. -->',
    '<GlobalConfig>',
    `  <IniFilesPath>${escapeXml(setup.iniDir ?? setup.dir)}</IniFilesPath>`,
    ...(setup.cabinet ? [`  <CabinetConfigFilePattern>${escapeXml(setup.cabinet.file)}</CabinetConfigFilePattern>`] : []),
    '  <EnableLogging>true</EnableLogging>',
    '  <ClearLogOnSessionStart>true</ClearLogOnSessionStart>',
    `  <LogFilePattern>${escapeXml(logFile)}</LogFilePattern>`,
    '</GlobalConfig>',
    '',
  ].join('\r\n');
}

// ---------------------------------------------------------------------------
// Enregistrement de l'objet COM (sans droits d'administrateur : HKCU, vue 32 bits)
// ---------------------------------------------------------------------------

/** Le fichier .reg que regasm /regfile a écrit (Unicode ou ANSI), en texte. */
export function decodeRegFile(bytes: Buffer): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return bytes.subarray(2).toString('utf16le');
  return bytes.toString('utf8');
}

/**
 * Le .reg de regasm vise HKEY_CLASSES_ROOT, qu'il faut être administrateur pour écrire : le même, visant
 * HKEY_CURRENT_USER\Software\Classes. Importé avec « reg import /reg:32 », ses CLSID vont dans la vue 32 bits
 * (Wow6432Node) que Future Pinball lit. undefined : ce n'est pas le .reg d'un objet COM.
 */
export function userRegFile(text: string): string | undefined {
  if (!text.includes('HKEY_CLASSES_ROOT')) return undefined;
  const out = text.replace(/\[(-?)HKEY_CLASSES_ROOT\\/g, '[$1HKEY_CURRENT_USER\\Software\\Classes\\').replace(/^\uFEFF/, '');
  // Jamais de suppression de clé : un .reg qui en contiendrait serait refusé.
  if (/^\[-/m.test(out) || !/CodeBase/i.test(out) || !out.toLowerCase().includes(DOF_COM_CLSID.toLowerCase())) return undefined;
  return out.replace(/\r?\n/g, '\r\n');
}

/** Le CodeBase lu par « reg query » (`CodeBase    REG_SZ    file:///C:\DirectOutput\x86\DirectOutputComObject.dll`), en chemin Windows. */
export function parseRegCodeBase(output: string): string | undefined {
  const m = /^\s*CodeBase\s+REG_SZ\s+(.+?)\s*$/im.exec(output);
  return m ? codeBasePath(m[1]!) : undefined;
}

/** La valeur CodeBase (« file:///C:/… » ou un chemin) en chemin Windows. */
export function codeBasePath(codeBase: string): string {
  let value = codeBase;
  if (/^file:\/\//i.test(value)) value = value.replace(/^file:\/\/\//i, '').replace(/^file:\/\//i, '\\\\');
  try {
    value = decodeURIComponent(value);
  } catch {
    // pas d'échappement à lire
  }
  return value.replace(/\//g, '\\');
}

export type DofComVerdict =
  /** Aucun objet COM visible d'un programme 32 bits : à enregistrer. */
  | { action: 'register'; why: 'absent' | 'dead' | 'wrong-bits' | 'update'; codeBase?: string }
  /** Enregistré par Cyber Pinball pour cette version : rien à faire. */
  | { action: 'keep'; owner: 'cyberpinball' }
  /** Enregistré par le joueur, vers un DOF 32 bits qui existe : jamais touché. */
  | { action: 'keep'; owner: 'player'; codeBase: string };

export interface DofComFacts {
  /** CodeBase de la vue 32 bits (HKCU, sinon HKLM) ; undefined : pas d'enregistrement. */
  codeBase?: string;
  /** Le fichier du CodeBase existe-t-il ? */
  exists: boolean;
  /** Son architecture, si on a pu la lire. */
  architecture?: 'x86' | 'x64' | undefined;
  /** Dossier du DOF de Cyber Pinball, et ce qu'il y a noté. */
  ownDir: string;
  installed?: DofInstalled;
}

const sameFolder = (a: string, b: string) => path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();

/** Que faire de l'enregistrement de l'objet COM : jamais toucher à celui d'un joueur qui marche, remplacer celui qui ne peut pas marcher. */
export function dofComVerdict(facts: DofComFacts): DofComVerdict {
  if (!facts.codeBase) return { action: 'register', why: 'absent' };
  if (!facts.exists) return { action: 'register', why: 'dead', codeBase: facts.codeBase };
  if (facts.architecture === 'x64') return { action: 'register', why: 'wrong-bits', codeBase: facts.codeBase };
  if (sameFolder(path.dirname(facts.codeBase), facts.ownDir)) {
    return facts.installed?.registeredFor && facts.installed.registeredFor === facts.installed.sha256 ? { action: 'keep', owner: 'cyberpinball' } : { action: 'register', why: 'update', codeBase: facts.codeBase };
  }
  return { action: 'keep', owner: 'player', codeBase: facts.codeBase };
}

// ---------------------------------------------------------------------------
// Journal de DOF après la partie
// ---------------------------------------------------------------------------

export interface DofLogFacts {
  /** Le journal a-t-il des lignes ? Sans lui, aucune table n'a créé l'objet. */
  written: boolean;
  globalConfig: 'loaded' | 'missing' | 'unknown';
  cabinet: 'loaded' | 'missing' | 'unknown';
  /** Ini lus (« N directoutputconfig.ini… loaded »). */
  iniFiles?: number;
  /** Nom de ROM / profil que la table a demandé à Init. */
  romName?: string;
  romConfig: 'found' | 'missing' | 'no-name' | 'unknown';
  controllers: string[];
  exceptions: string[];
  started: boolean;
  finished: boolean;
}

/** Ce que le journal de DirectOutput dit de la partie. Ne lève jamais. */
export function parseDofLog(text: string | undefined): DofLogFacts {
  const facts: DofLogFacts = { written: false, globalConfig: 'unknown', cabinet: 'unknown', romConfig: 'unknown', controllers: [], exceptions: [], started: false, finished: false };
  if (!text?.trim()) return facts;
  facts.written = true;
  for (const line of text.split(/\r?\n/)) {
    if (/Global config successfully loaded/i.test(line)) facts.globalConfig = 'loaded';
    else if (/No global config file loaded|Global config filename is unknown/i.test(line)) facts.globalConfig = 'missing';
    if (/Cabinet config loaded successfully/i.test(line)) facts.cabinet = 'loaded';
    else if (/Cabinet config file .* does not exist|No cabinet config file loaded/i.test(line)) facts.cabinet = 'missing';
    const ini = /(\d+) directoutputconfig\.ini or ledcontrol\.ini files loaded/i.exec(line);
    if (ini) facts.iniFiles = Number(ini[1]);
    else if (/No directoutputconfig\.ini or ledcontrol\.ini files found/i.test(line)) facts.iniFiles = 0;
    const asked = /load configs from .* for RomName (.+?)\s*$/i.exec(line);
    if (asked) facts.romName = asked[1]!;
    if (/Config for RomName .* exists in LedControl data/i.test(line)) facts.romConfig = 'found';
    else if (/No config for table found in LedControl data/i.test(line)) facts.romConfig = 'missing';
    else if (/no RomName was supplied/i.test(line)) facts.romConfig = 'no-name';
    const ctl = /Loaded output controller:?\s*(.+?)\s*$/i.exec(line);
    if (ctl) facts.controllers.push(ctl[1]!);
    if (/exception/i.test(line) && !/AutoConfig/i.test(line)) facts.exceptions.push(line.trim().slice(0, 200));
    if (/Framework initialized/i.test(line)) facts.started = true;
    if (/DirectOutput framework finished/i.test(line)) facts.finished = true;
  }
  return facts;
}

export interface DofGameReportInput {
  facts: DofLogFacts;
  /** Le journal a-t-il été (ré)écrit pendant cette partie ? Un vieux journal ne dit rien de celle-ci. */
  fresh: boolean;
  /** L'objet COM répondait-il à un essai fait avant la partie ? */
  comWorks: boolean | undefined;
}

/**
 * Lignes du journal de Cyber Pinball après une partie de Future Pinball : ce que DOF a fait, ou pourquoi les
 * toys n'ont rien reçu (pas d'objet COM, table qui n'appelle pas DOF, profil inconnu des ini…).
 */
export function dofGameReport(input: DofGameReportInput): string[] {
  const { facts, fresh, comWorks } = input;
  const lines: string[] = [];
  if (comWorks === false) lines.push('DOF : l’objet COM « DirectOutput.ComObject » ne répond pas à un programme 32 bits ; les tables ne peuvent pas lui parler (enregistrement à refaire).'); // i18n-ignore : journal
  if (!fresh || !facts.written) {
    lines.push('DOF : la table n’a pas appelé DOF pendant cette partie (aucune ligne dans le journal de DOF). Ses toys sont restés éteints : la table n’a pas de DOF (script sans objet DirectOutput), ou elle le coupe — PinEvent V2 ne l’active que si BAM est en mode cabinet (Camera.Mode = 1) ; la ligne « Vue : » du lancement dit le mode arcade et la caméra.'); // i18n-ignore : journal
    return lines;
  }
  if (facts.globalConfig === 'missing') lines.push('DOF : son GlobalConfig_B2SServer.xml n’a pas été trouvé, DOF a pris ses réglages par défaut (aucun ini, aucun Cabinet.xml).'); // i18n-ignore : journal
  if (facts.cabinet === 'missing') lines.push('DOF : le Cabinet.xml de la borne n’a pas été chargé ; aucun toy ne peut s’allumer.'); // i18n-ignore : journal
  if (facts.iniFiles === 0) lines.push('DOF : aucun directoutputconfig.ini trouvé ; règle « LED et retours (DOF) » avec le DOF Config Tool.'); // i18n-ignore : journal
  const name = facts.romName ? `« ${facts.romName} »` : 'de la table'; // i18n-ignore : journal
  if (facts.romConfig === 'missing') lines.push(`DOF : aucune configuration ${name} dans les ini de la borne : la table demande un nom que le DOF Config Tool ne connaît pas. Ses toys ne reçoivent rien ; génère les ini avec la ligne de cette table cochée (profil Future Pinball).`); // i18n-ignore : journal
  else if (facts.romConfig === 'no-name') lines.push('DOF : la table n’a donné aucun nom de ROM ni de profil à DOF : il ne sait pas quels toys allumer.'); // i18n-ignore : journal
  else if (facts.romConfig === 'found') lines.push(`DOF : configuration ${name} trouvée${facts.controllers.length ? `, ${facts.controllers.length} contrôleur(s) chargé(s) (${facts.controllers.join(', ')})` : ''}.`); // i18n-ignore : journal
  for (const e of facts.exceptions.slice(0, 3)) lines.push(`DOF : erreur dans son journal : ${e}`); // i18n-ignore : journal
  if (!facts.started && !facts.exceptions.length) lines.push('DOF : son journal s’arrête avant « Framework initialized » : il n’a pas fini de démarrer.'); // i18n-ignore : journal
  return lines;
}
