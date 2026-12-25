// VPMU (VPMUnleashed, github.com/VPMUnleashed/vpmu) : un plugin de VPX 10.9 (id VPMU) qui fait tourner le
// programme d'une machine Stern SPIKE 2 dans VPX, à partir d'un jeu de ROM construit depuis la carte SD du
// joueur. La table est convertie par vpmu-patcher (spike2.vbs, Spike2UseVPMU = True : unspike.ts la reconnaît).
// Ce module dit ce qui manque pour en jouer une, pose les réglages de la partie dans VPinballX.ini et lit ou
// règle la mémoire de la machine (<jeu>.nv). Il n'installe ni ne lance rien.
//
// Prouvé sur la borne le 20/12/2026 (Guardians 1.15, VPX 10.9.0-7328, VPMU 1.2.16) : partie complète avec
// [Plugin.VPMU] Enable = 1 et PinMAMEPath, [Plugin.PinMAME] Enable = 0 ; spike2.vbs et cgc.vbs du paquet
// VPMU dans le dossier scripts de VPX (ils demandent au plugin son vrai script système).
//
// La mémoire (VPMU 1.2.16, src/spike2/spike2_linux.cpp nvram() et src/spike1/spike1_vfs.cpp save()) :
//   "S1ST" u8 version(1) | u32 n0 | n0 octets : fichiers écrits | u32 n1 | n1 octets : EEPROM des cartes
//   fichiers : "S1NV" u8 version(1) puis enregistrements [u8 type 1 fichier, 2 dossier, 3 supprimé]
//              [u16 longueur][chemin][u32 longueur][données], petit-boutiste. Aucune somme globale.
// Les réglages vivent sous /data/nv, aux mêmes fichiers LKRAM qu'UnSpike : unspike-memory.ts les lit et les
// écrit tels quels (empreintes identiques sur JAWS LE 1.02 et Guardians 1.15).

import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

import { writeFileAtomic } from './atomicwrite';
import { readWholeFile } from './boundedread';
import { t } from './i18n';
import type { GameIniSetting } from './partie-ini';
import type { SpikeFacts } from './unspike';
import { romVolumeAdvice } from './romvolume';
import { GAIN_DEFAULT, gainKey } from './table-mix';
import { readSpikeMemory, writeSpikeMemory, type SpikeMemory, type SpikeSetting, type SpikeSettingName, type SpikeWrite } from './unspike-memory';
import { readSpikeRecords, type SpikeRecordsRead } from './unspike-scores';

/** Le plugin, relatif au dossier de VPX. */
export const VPMU_PLUGIN_FILE = path.join('plugins', 'vpmu', 'plugin-vpmu64.dll');

/** Les scripts du paquet VPMU que VPX doit trouver dans son dossier scripts (spike2.vbs : SPIKE 2 ; cgc.vbs : Chicago Gaming). */
export const VPMU_SCRIPTS: readonly string[] = ['spike2.vbs', 'cgc.vbs'];

export type VpmuProblem =
  | { code: 'vpmuNeedsVpx109'; version?: string }
  | { code: 'vpmuOtherVpx'; vpx: string }
  | { code: 'vpmuPluginMissing'; vpx: string }
  | { code: 'vpmuNoPinmame' }
  | { code: 'vpmuScriptMissing'; folder: string; files: string[] }
  | { code: 'vpmuRomMissing'; rom: string; folder: string }
  | { code: 'vpmuMachineNew'; rom: string; file: string };

export interface VpmuSetup {
  /** L'exécutable du VPX d'essai qui jouera la table ; undefined : la partie ne passerait pas par le VPX d'essai. */
  vpxExe: string | undefined;
  /** Sa version : une version antérieure à 10.9 n'a pas l'API de plugins de VPMU. */
  vpxVersion?: string;
  /**
   * La table est réglée pour un autre VPX (autres-vpx.ts) : Cyber Pinball n'y pose aucun réglage de partie, donc jamais
   * le plugin VPMU. Son nom, pour le message.
   */
  otherVpx?: string;
  /** Le dossier que VPMU reçoit en PinMAMEPath (roms\ et nvram\ dedans) ; undefined : aucun connu. */
  pinmamePath: string | undefined;
  /** Où la mémoire de cette machine est gardée hors partie, si ce n'est pas dans pinmamePath (mémoire de la version d'essai). */
  keptNv?: (rom: string) => string;
}

/** Version de VPX au moins 10.9 (« 10.9.0-7328 », « 10.10 ») ; une version illisible ne passe pas. */
export function vpxHasPluginApi(version: string): boolean {
  const m = /^(\d+)\.(\d+)/.exec(version.trim());
  if (!m) return false;
  const [major, minor] = [Number(m[1]), Number(m[2])];
  return major > 10 || (major === 10 && minor >= 9);
}

/**
 * Le layout Nixie de la table (`<table>.nix`, VPX 10.9) dessine l'écran de VPMU (`ctrl://VPMU/…`) : la table attend
 * VPMU même quand son script ne le montre pas.
 */
export function nixNeedsVpmu(text: string): boolean {
  return /ctrl:\/\/VPMU\b/i.test(text);
}

/** Le fichier de la mémoire de la machine, là où VPMU l'écrit en quittant. */
export function vpmuNvFile(pinmamePath: string, rom: string): string {
  return path.join(pinmamePath, 'nvram', `${rom}.nv`);
}

/**
 * Fichiers de VPMU qui manquent dans le dossier d'un VPX : le plugin (plugins\\vpmu), puis ceux des scripts
 * (spike2.vbs, cgc.vbs) que `scripts` demande. Lus sur le disque, jamais supposés : aucun VPX ne livre VPMU et Cyber Pinball
 * ne l'installe pas (24/12/2026, borne de Davidaames : « Rien à installer ici » alors que rien n'y était).
 */
export function vpmuMissingFiles(vpxDir: string, scripts: readonly string[] = VPMU_SCRIPTS): { plugin: boolean; scripts: string[] } {
  return {
    plugin: !fs.existsSync(path.join(vpxDir, VPMU_PLUGIN_FILE)),
    scripts: scripts.filter((f) => !fs.existsSync(path.join(vpxDir, 'scripts', f))),
  };
}

/** L'état de VPMU sur la borne, sans table : le VPX d'essai installé et ce qui manque dans son dossier. */
export type VpmuHostState =
  | { kind: 'no-vpx' }
  | { kind: 'too-old'; version: string }
  | { kind: 'ready'; version: string }
  | { kind: 'missing'; version: string; plugin: boolean; scripts: string[]; folder: string };

/** Jamais « prêt » sans le plugin ni les scripts sur le disque (invariant testé). `vpxDir` : le dossier du VPX d'essai installé. */
export function vpmuHostState(host: { vpxDir: string | undefined; version?: string | undefined }): VpmuHostState {
  if (!host.vpxDir) return { kind: 'no-vpx' };
  const version = host.version ?? '';
  if (!vpxHasPluginApi(version)) return { kind: 'too-old', version };
  const missing = vpmuMissingFiles(host.vpxDir);
  return missing.plugin || missing.scripts.length ? { kind: 'missing', version, ...missing, folder: host.vpxDir } : { kind: 'ready', version };
}

/**
 * Ce qui manque pour jouer une table VPMU ; vide : rien. La règle : une table qui a besoin de VPMU ne part que si la
 * partie activera le plugin (VPX d'essai 10.9 et plus, plugin présent, dossier PinMAME connu, ROM et mémoire là) ;
 * sinon elle démarrerait sans machine (20/12/2026, version sans VPMU : « Variable is undefined: 'vpmInit' », table qui
 * clignote, aucune partie possible).
 */
export function vpmuProblems(facts: SpikeFacts, setup: VpmuSetup): VpmuProblem[] {
  if (facts.engine !== 'vpmu') return [];
  if (setup.otherVpx) return [{ code: 'vpmuOtherVpx', vpx: setup.otherVpx }];
  if (!setup.vpxExe) return [{ code: 'vpmuNeedsVpx109' }];
  if (setup.vpxVersion !== undefined && !vpxHasPluginApi(setup.vpxVersion)) return [{ code: 'vpmuNeedsVpx109', version: setup.vpxVersion }];
  const vpxDir = path.dirname(setup.vpxExe);
  const problems: VpmuProblem[] = [];
  const absent = vpmuMissingFiles(vpxDir, facts.vbs ? VPMU_SCRIPTS : []);
  if (absent.plugin) problems.push({ code: 'vpmuPluginMissing', vpx: vpxDir });
  if (absent.scripts.length) problems.push({ code: 'vpmuScriptMissing', folder: path.join(vpxDir, 'scripts'), files: absent.scripts });
  if (!setup.pinmamePath) return [...problems, { code: 'vpmuNoPinmame' }];
  if (facts.rom) {
    const roms = path.join(setup.pinmamePath, 'roms');
    if (!fs.existsSync(path.join(roms, `${facts.rom}.zip`))) problems.push({ code: 'vpmuRomMissing', rom: facts.rom, folder: roms });
    // Machine jamais mise en route : le jeu ouvrirait sa mise en route guidée (Guided Setup), jamais imposée au joueur.
    else if (!fs.existsSync(vpmuNvFile(setup.pinmamePath, facts.rom)) && !(setup.keptNv && fs.existsSync(setup.keptNv(facts.rom)))) problems.push({ code: 'vpmuMachineNew', rom: facts.rom, file: vpmuNvFile(setup.pinmamePath, facts.rom) });
  }
  return problems;
}

/** Titre et explication d'un manque : les mêmes mots pour le journal et pour le refus d'une partie. */
export function vpmuProblemText(p: VpmuProblem): { title: string; detail: string } {
  switch (p.code) {
    case 'vpmuNeedsVpx109':
      return p.version
        ? { title: t('VPMU demande le VPX d’essai 10.9'), detail: t('Cette table fait tourner la machine Stern par VPMU, un plugin de VPX 10.9 : le VPX d’essai installé est en {version}. Installe une version 10.9 dans les réglages de VPX.', { version: p.version }) }
        : { title: t('VPMU demande le VPX d’essai 10.9'), detail: t('Cette table fait tourner la machine Stern par VPMU, un plugin de VPX 10.9. Installe le VPX d’essai dans les réglages de VPX.') };
    case 'vpmuOtherVpx':
      return { title: t('VPMU demande le VPX d’essai 10.9'), detail: t('Cette table est réglée pour jouer avec {vpx}, où Cyber Pinball ne peut pas activer VPMU. Dans Gérer la table, choisis le VPX de Cyber Pinball.', { vpx: p.vpx }) };
    case 'vpmuNoPinmame':
      return { title: t('Dossier PinMAME introuvable pour VPMU'), detail: t('VPMU cherche la ROM et la mémoire de la machine dans le dossier PinMAME, que ni VPinballX.ini ni Cyber Pinball ne donnent.') };
    case 'vpmuPluginMissing':
      return { title: t('Le plugin VPMU manque à VPX'), detail: t('Cette table fait tourner la machine Stern par VPMU, absent de {folder}.', { folder: path.join(p.vpx, 'plugins') }) };
    case 'vpmuScriptMissing':
      return { title: t('Scripts de VPMU absents'), detail: t('Il manque {files} dans {folder} : la table ne démarre pas sans eux.', { files: p.files.join(', '), folder: p.folder }) };
    case 'vpmuRomMissing':
      return { title: t('ROM de la machine absente : {rom}', { rom: p.rom }), detail: t('VPMU cherche {file} dans {folder}. Elle se construit depuis la carte SD Stern de ce jeu.', { file: `${p.rom}.zip`, folder: p.folder }) };
    case 'vpmuMachineNew':
      return { title: t('Machine Stern pas encore mise en route : {rom}', { rom: p.rom }), detail: t('Sans {file}, le jeu ouvrirait sa mise en route guidée au lieu de la partie.', { file: p.file }) };
  }
}

// ---------------------------------------------------------------------------
// VPinballX.ini de la partie

/**
 * Ce qu'une partie VPMU pose dans VPinballX.ini (partie-ini.ts le remet ensuite) : le plugin activé sur ce dossier,
 * le PinMAME de VPX coupé (configuration prouvée ; VPMU ne fait tourner que ses propres systèmes), et sa notice
 * « Table Update Notice » coupée.
 *
 * La notice (20/12/2026, borne, Guardians 1.15) : à chaque partie d'une table qui charge spike2.vbs ou cgc.vbs elle-même,
 * le plugin affichait par-dessus le playfield « This table's script is out of date for this version of VPMU… ». Le
 * joueur n'y peut rien (c'est au script de la table de changer) : Cyber Pinball le dit au journal et sur la fiche de la
 * table (vpmuScriptOutdated), jamais en partie. Réglage lu dans plugin-vpmu64.dll 1.2.16 (UpdateNotice).
 *
 * Et le gain de la source VPMU sans réglage (GAIN_DEFAULT, 2) quand ce VPinballX.ini n'en a pas : le .ini de la
 * table, où l'amplification de la ROM choisie par le joueur s'écrit, passe devant.
 */
export function vpmuIniSettings(pinmamePath: string): GameIniSetting[] {
  return [
    { section: 'Plugin.VPMU', key: 'Enable', value: '1' },
    { section: 'Plugin.VPMU', key: 'PinMAMEPath', value: pinmamePath.endsWith(path.sep) ? pinmamePath : pinmamePath + path.sep },
    { section: 'Plugin.VPMU', key: 'UpdateNotice', value: '0' },
    { section: 'Plugin.PinMAME', key: 'Enable', value: '0' },
    { section: 'Player', key: gainKey('VPMU'), value: String(GAIN_DEFAULT.VPMU), unlessSet: true },
  ];
}

/**
 * La table charge spike2.vbs elle-même (`LoadVPMALT "", "spike2.vbs"`), l'ancien départ d'un script VPMU : elle tourne,
 * mais VPMU la compte parmi les tables à mettre à jour (vpmu-tables-to-update.txt dans le dossier de réglages de VPX).
 * La mise à jour, selon VPMU : après controller.vbs, `Set Controller = CreateObject("VPMU.Controller")` et le nom du jeu.
 */
export function vpmuScriptOutdated(facts: SpikeFacts | undefined): boolean {
  return facts?.engine === 'vpmu' && facts.vbs === true;
}

// ---------------------------------------------------------------------------
// Mémoire de la machine (<jeu>.nv)

interface NvRecord {
  kind: number;
  name: string;
  data: Buffer;
}

export interface VpmuNv {
  records: NvRecord[];
  eeprom: Buffer;
}

export function parseVpmuNv(buf: Buffer): VpmuNv {
  if (buf.length < 5 || buf.toString('latin1', 0, 4) !== 'S1ST' || buf[4] !== 1) throw new Error('pas un bloc S1ST version 1'); // i18n-ignore : journal
  let p = 5;
  const parts: Buffer[] = [];
  for (let i = 0; i < 2; i++) {
    if (p + 4 > buf.length) throw new Error(`partie ${i} tronquée`); // i18n-ignore : journal
    const n = buf.readUInt32LE(p);
    p += 4;
    if (p + n > buf.length) throw new Error(`partie ${i} tronquée`); // i18n-ignore : journal
    parts.push(buf.subarray(p, p + n));
    p += n;
  }
  if (p !== buf.length) throw new Error(`${buf.length - p} octets en trop après les deux parties`); // i18n-ignore : journal
  const vfs = parts[0]!;
  if (vfs.length < 5 || vfs.toString('latin1', 0, 4) !== 'S1NV' || vfs[4] !== 1) throw new Error('pas un bloc S1NV version 1'); // i18n-ignore : journal
  const records: NvRecord[] = [];
  let q = 5;
  while (q < vfs.length) {
    if (q + 3 > vfs.length) throw new Error(`enregistrement tronqué en ${q}`); // i18n-ignore : journal
    const kind = vfs[q]!;
    const plen = vfs.readUInt16LE(q + 1);
    q += 3;
    const name = vfs.toString('latin1', q, q + plen);
    q += plen;
    if (q + 4 > vfs.length) throw new Error(`enregistrement tronqué en ${q}`); // i18n-ignore : journal
    const dlen = vfs.readUInt32LE(q);
    q += 4;
    if (![1, 2, 3].includes(kind) || !name.startsWith('/') || q + dlen > vfs.length) throw new Error(`enregistrement illisible en ${q}`); // i18n-ignore : journal
    records.push({ kind, name, data: Buffer.from(vfs.subarray(q, q + dlen)) });
    q += dlen;
  }
  return { records, eeprom: Buffer.from(parts[1]!) };
}

export function buildVpmuNv(nv: VpmuNv): Buffer {
  const u32 = (n: number) => {
    const b = Buffer.alloc(4);
    b.writeUInt32LE(n);
    return b;
  };
  const chunks: Buffer[] = [Buffer.from('S1NV', 'latin1'), Buffer.from([1])];
  for (const r of nv.records) {
    const head = Buffer.alloc(3);
    head[0] = r.kind;
    head.writeUInt16LE(Buffer.byteLength(r.name, 'latin1'), 1);
    chunks.push(head, Buffer.from(r.name, 'latin1'), u32(r.data.length), r.data);
  }
  const vfs = Buffer.concat(chunks);
  return Buffer.concat([Buffer.from('S1ST', 'latin1'), Buffer.from([1]), u32(vfs.length), vfs, u32(nv.eeprom.length), nv.eeprom]);
}

const NV_DIR = '/data/nv/';

/** Les fichiers de /data/nv déballés dans un dossier temporaire, au chemin qu'unspike-memory attend ; le dossier part ensuite. */
function withUnpacked<T>(nv: VpmuNv, fn: (upper: string) => T): T {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-vpmu-'));
  try {
    for (const r of nv.records) {
      if (r.kind !== 1 || !r.name.startsWith(NV_DIR)) continue;
      const file = path.join(dir, ...r.name.split('/').filter(Boolean));
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, r.data);
    }
    return fn(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

/** Au-delà, ce n'est pas une mémoire de machine VPMU (quelques Mo sur Guardians et JAWS) : on ne la lit pas. */
const NV_MAX = 64 * 1024 * 1024;

/** Les réglages de la machine dans ce fichier .nv. */
export function readVpmuMemory(nvFile: string): SpikeMemory {
  return withUnpacked(parseVpmuNv(readWholeFile(nvFile, NV_MAX)), (upper) => readSpikeMemory(upper));
}

/**
 * Les records de la machine dans ce fichier .nv : le même tableau LKRAM qu'UnSpike (unspike-scores.ts). Les copies
 * déballées ont toutes la même date : la plus récente ne se reconnaît plus qu'à son tableau écrit et vérifié.
 * `file` : le .nv, pas le dossier temporaire qui part ensuite.
 */
export function readVpmuRecords(nvFile: string): SpikeRecordsRead {
  if (!fs.existsSync(nvFile)) return { kind: 'absent' };
  const read = withUnpacked(parseVpmuNv(readWholeFile(nvFile, NV_MAX)), (upper) => readSpikeRecords(upper));
  return read.kind === 'read' ? { ...read, file: nvFile } : read;
}

/**
 * Le volume Stern qu'une partie VPMU pose d'avance : jamais sous la valeur d'usine du jeu. La règle des ROM
 * (romVolumeAdvice, 75 % de l'étendue) relève un volume d'usine faible ; appliquée seule, elle baissait Guardians de
 * 64 (usine) à 48 sur 64, la musique, les voix et les sons Stern « un tout petit peu faibles » sur la borne (20/12/2026)
 * à côté des sons mécaniques de VPX.
 */
export function vpmuVolumeTarget(volume: Pick<SpikeSetting, 'stern' | 'min' | 'max'>): number {
  return Math.min(volume.max, SPIKE_VOLUME_TOP, Math.max(volume.stern, romVolumeAdvice(volume).recommended));
}

/**
 * Le plus fort volume Stern qu'une machine SPIKE 2 joue : 63. La définition du réglage dit 0 à 64 (unspike-memory),
 * mais l'échelle du jeu s'arrête à 63 (UnSpike : gain v/63) ; 64 a été posé par la règle 2 (20/12/2026), 63 a
 * été validé sur la borne (21/12/2026). Jamais au-dessus.
 */
export const SPIKE_VOLUME_TOP = 63;

/**
 * La valeur d'usine des mémoires SPIKE 2 relues jusqu'ici (Guardians : 14 sur 64, -13 dB), restée telle quelle dans
 * une mémoire copiée ou jamais mise à notre règle : relevée comme un préréglage, jamais tenue pour un choix du joueur.
 */
const SPIKE_VOLUME_FACTORY_LOW = 14;

/**
 * Machine réglée d'avance par une règle d'avant : son volume va à vpmuVolumeTarget s'il est encore une valeur que
 * Cyber Pinball ou l'usine ont posée (l'ancien préréglage romVolumeAdvice, l'ancienne cible 64, la valeur d'usine 14)
 * ou au-dessus du plafond ; un autre volume a été choisi par le joueur dans le jeu et reste. undefined : rien à faire.
 */
export function vpmuVolumeMigration(volume: SpikeSetting): number | undefined {
  const target = vpmuVolumeTarget(volume);
  if (volume.value === target) return undefined;
  const oldTarget = Math.min(volume.max, Math.max(volume.stern, romVolumeAdvice(volume).recommended));
  const posed = [romVolumeAdvice(volume).recommended, oldTarget, SPIKE_VOLUME_FACTORY_LOW].includes(volume.value);
  return posed || volume.value > SPIKE_VOLUME_TOP ? target : undefined;
}

/**
 * Pose des réglages reconnus (langue, Free Play, volume) dans ce fichier .nv. La machine ne doit pas tourner : VPMU
 * réécrit sa mémoire en quittant. `original` : copie du fichier d'avant toute écriture de Cyber Pinball, faite une fois.
 */
export function writeVpmuMemory(nvFile: string, values: Partial<Record<SpikeSettingName, number>>, original: string): SpikeWrite {
  const buf = readWholeFile(nvFile, NV_MAX);
  const nv = parseVpmuNv(buf);
  return withUnpacked(nv, (upper) => {
    const written = writeSpikeMemory(upper, values);
    if (!written.ok || !written.changed.length) return written;
    for (const r of nv.records) {
      if (r.kind !== 1 || !r.name.startsWith(NV_DIR)) continue;
      // lecture entière : fichier déballé par nous du .nv, borné par sa taille
      r.data = fs.readFileSync(path.join(upper, ...r.name.split('/').filter(Boolean)));
    }
    const out = buildVpmuNv(nv);
    parseVpmuNv(out); // relu avant d'écrire : un fichier que VPMU ne lirait pas ne remplace jamais le bon
    if (!fs.existsSync(original)) {
      fs.mkdirSync(path.dirname(original), { recursive: true });
      writeFileAtomic(original, buf);
    }
    writeFileAtomic(nvFile, out);
    return written;
  });
}
