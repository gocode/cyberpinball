// La DirectOutput.dll que DOFLinx chargera (27/12/2026). DOFLinx préfère le DOF déjà inscrit dans Windows à sa
// propre copie : un DOF 32 bits inscrit (ancienne installation, souvent C:\DirectOutput) le fait tomber sur une
// erreur .NET (BadImageFormatException) devant le joueur. Avant de le lancer, l'architecture des DLL qu'il peut
// trouver est lue ; au besoin il reçoit « DOF_PATH=<son dossier>\ », l'argument de sa documentation qui passe
// avant tout le reste. Le DOF du joueur et son inscription ne sont jamais modifiés (VPX et le B2S Server s'en
// servent).
//
// Ordre de recherche de DOFLinx (ses notes 8.11 et 8.23) : DOF_PATH, puis le dossier de l'objet COM de DOF
// (CodeBase), puis celui inscrit par DOF (InstallPath), puis X:\DirectOutput sur les disques C à F (et ses
// sous-dossiers x64, x32), et son propre dossier en dernier.

import * as fs from 'node:fs';
import * as path from 'node:path';

export const DIRECTOUTPUT_DLL = 'DirectOutput.dll';

/** Ce qu'une DLL ou un programme accepte : 32 bits, 64 bits, ou les deux (.NET « AnyCPU »). */
export type PeKind = 'x86' | 'x64' | 'anycpu';

/** En-tête PE et drapeaux CLR d'un fichier ; undefined : illisible, ou pas un programme Windows. */
export function peKind(file: string): PeKind | undefined {
  let fd: number | undefined;
  try {
    fd = fs.openSync(file, 'r');
    const read = (at: number, length: number): Buffer => {
      const buffer = Buffer.alloc(length);
      if (fs.readSync(fd!, buffer, 0, length, at) !== length) throw new Error('fichier tronqué'); // i18n-ignore : jamais affiché
      return buffer;
    };
    const dos = read(0, 0x40);
    if (dos.readUInt16LE(0) !== 0x5a4d) return undefined;
    const pe = dos.readUInt32LE(0x3c);
    const coff = read(pe, 24);
    if (coff.readUInt32LE(0) !== 0x00004550) return undefined;
    const machine = coff.readUInt16LE(4);
    if (machine === 0x8664) return 'x64';
    if (machine !== 0x014c) return undefined;
    // Machine « x86 » : un assemblage .NET AnyCPU la porte aussi, seuls ses drapeaux CLR le disent.
    const sections = coff.readUInt16LE(6);
    const optionalSize = coff.readUInt16LE(20);
    const optional = read(pe + 24, optionalSize);
    const directories = optional.readUInt16LE(0) === 0x20b ? 112 : 96;
    const clr = directories + 14 * 8 + 8 <= optionalSize && optional.readUInt32LE(directories - 4) > 14 ? optional.readUInt32LE(directories + 14 * 8) : 0;
    if (!clr) return 'x86';
    const table = read(pe + 24 + optionalSize, sections * 40);
    for (let i = 0; i < sections; i++) {
      const at = i * 40;
      const start = table.readUInt32LE(at + 12);
      if (clr < start || clr >= start + Math.max(table.readUInt32LE(at + 8), table.readUInt32LE(at + 16))) continue;
      const flags = read(table.readUInt32LE(at + 20) + (clr - start), 20).readUInt32LE(16);
      const ilOnly = Boolean(flags & 0x1);
      const required32 = Boolean(flags & 0x2);
      const preferred32 = Boolean(flags & 0x20000);
      return ilOnly && (!required32 || preferred32) ? 'anycpu' : 'x86';
    }
    return undefined;
  } catch {
    return undefined;
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}

/** Ce que Windows dit de DOF, et les disques à parcourir. */
export interface DofSources {
  /** CodeBase de l'objet COM de DOF (DirectOutputComObject.dll), en chemins Windows. */
  codeBases: string[];
  /** Dossiers d'installation que DOF inscrit (InstallPath). */
  installPaths: string[];
  /** Racines où DOFLinx cherche un dossier DirectOutput ; par défaut C:\ à F:\. */
  roots?: string[];
}

export interface DofDll {
  path: string;
  kind: PeKind;
}

/**
 * Ce qu'il faut faire pour lancer DOFLinx :
 *   - 'default' : rien à changer ;
 *   - 'own' : lui désigner sa propre copie (DOF_PATH), `skipped` étant la DLL qu'il aurait pu prendre ;
 *   - 'wrong-bits' : ne pas le lancer, `dll` le ferait tomber et il n'a rien d'autre.
 */
export type DofLinxDof = { use: 'default' } | { use: 'own'; skipped: DofDll; bits: 32 | 64 } | { use: 'wrong-bits'; dll: DofDll; bits: 32 | 64 };

const fits = (kind: PeKind, bits: 32 | 64) => kind === 'anycpu' || (kind === 'x64') === (bits === 64);

/** Les DirectOutput.dll présentes que DOFLinx peut trouver hors de son dossier, dans son ordre. */
function registeredDlls(sources: DofSources, bits: 32 | 64): DofDll[] {
  const sub = bits === 64 ? 'x64' : 'x32';
  const folders = [
    ...sources.codeBases.map((file) => path.dirname(file)),
    ...sources.installPaths.flatMap((dir) => [dir, path.join(dir, sub)]),
    ...(sources.roots ?? ['C:\\', 'D:\\', 'E:\\', 'F:\\']).flatMap((root) => [path.join(root, 'DirectOutput'), path.join(root, 'DirectOutput', sub)]),
  ];
  return folders.flatMap((folder) => {
    const file = path.join(folder, DIRECTOUTPUT_DLL);
    const kind = peKind(file);
    return kind ? [{ path: file, kind }] : [];
  });
}

/**
 * Quelle DOF pour le DOFLinx du dossier `dir`. `managed` : celui de Cyber Pinball, réglé par lui : sa propre
 * copie lui est désignée dès qu'une DLL incompatible traîne quelque part. Celui du joueur garde le DOF choisi
 * par le joueur tant que la première DLL qu'il trouvera lui convient. Une DLL illisible ne bloque rien.
 */
export function dofLinxDof(dir: string, sources: DofSources, managed: boolean): DofLinxDof {
  const exe = peKind(path.join(dir, 'DOFLinx.exe'));
  const bits = exe === 'x86' ? 32 : 64;
  const found = registeredDlls(sources, bits);
  const first = found[0];
  const bad = managed ? found.find((dll) => !fits(dll.kind, bits)) : first && !fits(first.kind, bits) ? first : undefined;
  if (!bad) return { use: 'default' };
  const own = peKind(path.join(dir, DIRECTOUTPUT_DLL));
  if (own && fits(own, bits)) return { use: 'own', skipped: bad, bits };
  return first && !fits(first.kind, bits) ? { use: 'wrong-bits', dll: first, bits } : { use: 'default' };
}

/** L'argument de DOFLinx qui lui impose la DirectOutput.dll de ce dossier. */
export const dofPathArgument = (dir: string): string => `DOF_PATH=${dir.replace(/[\\/]+$/, '')}${path.sep}`;
