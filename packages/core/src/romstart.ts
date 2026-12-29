// ROM que PinMAME n'a pas pu démarrer, lue dans vpinball.log. VPX reste alors ouvert, la table muette et
// sans DMD, puis se ferme normalement : la partie passe pour réussie, et un zip présent mais incomplet
// (mauvaise révision, fichier manquant) ne se voit pas en regardant pinmame\roms. Messages de VPX 10.8.1 :
// - plugins/pinmame/Controller.cpp, Run : « Failed to start emulation of rom '<rom>' » ;
// - PinMAME, juste avant, sur des lignes sans date : « <fichier> NOT FOUND », « ERROR: required files are
//   missing, the game cannot be run. ».

import * as fs from 'node:fs';
import * as path from 'node:path';
import type { Finding } from './doctor';
import { formatList, t, tn } from './i18n';
import { repairMojibake } from './mojibake';
import { storedRom, tableRomsDir } from './romlibrary';
import { readZipEntries } from './romzip';

export interface RomStartFailure {
  /** La ROM que PinMAME a essayé de démarrer (après un éventuel alias). */
  rom: string;
  /** Les fichiers que PinMAME n'a pas trouvés ; vide s'il n'en a nommé aucun. */
  missing: string[];
  /** PinMAME a continué sans eux (« WARNING: the game might not run correctly ») : VPX plante ensuite (romIncompleteFailure). */
  incomplete?: true;
}

const FAILED = /\bFailed to start emulation of rom '([^']+)'/;
const DATED = /^\d{4}-\d\d-\d\d /;

/** La dernière ROM qui n'a pas démarré dans ces lignes ; undefined si elles n'en disent rien. */
export function romStartFailure(lines: readonly string[]): RomStartFailure | undefined {
  for (let i = lines.length - 1; i >= 0; i--) {
    // Un jeu démarré ensuite : le script s'est rabattu sur une autre ROM.
    if (/\bNew PinMAME game started\b/.test(lines[i]!)) return undefined;
    const failed = FAILED.exec(lines[i]!);
    if (!failed) continue;
    // Une émulation déjà en cours refuse la suivante : la ROM n'y est pour rien.
    if (lines.slice(i + 1, i + 4).some((l) => /\bGame already running\b/.test(l))) return undefined;
    const missing: string[] = [];
    for (let j = i - 1; j >= 0; j--) {
      const line = lines[j]!;
      if (FAILED.test(line) || /\bLoadGameFromFilename\b|\bSetGameName\b/.test(line)) break;
      if (DATED.test(line) || /NO GOOD DUMP/i.test(line)) continue;
      const file = /^\s*(\S.*?)\s+NOT FOUND\b/.exec(line)?.[1];
      if (file && !missing.includes(file)) missing.unshift(file);
    }
    return { rom: failed[1]!, missing };
  }
  return undefined;
}

/**
 * ROM incomplète : PinMAME ne dit pas « Failed to start emulation » mais continue sans le fichier, puis VPX plante
 * (rapport du 20/12/2026, AC/DC, acd_170hc.bin absent du zip : 0xC0000005 dans pinmame64.dll quelques secondes plus tard).
 * Le journal, sur des lignes sans date juste après « display_rom_load_results(): » :
 *   acd_170hc.bin NOT FOUND (NO GOOD DUMP KNOWN)
 *   WARNING: the game might not run correctly.
 * Il faut les deux, et que la partie ne se soit pas fermée normalement (« Closing player ») : un fichier sans
 * dump connu (« demo.u1 NO GOOD DUMP NOT FOUND ») ne gêne pas une partie qui se joue. La ROM est la dernière
 * « Game found: name=… » avant le bilan.
 */
export function romIncompleteFailure(lines: readonly string[]): RomStartFailure | undefined {
  const at = lines.findLastIndex((l) => /\bdisplay_rom_load_results\(\)/.test(l));
  if (at < 0) return undefined;
  if (lines.slice(at + 1).some((l) => /\bClosing player\b/.test(l) || /\bNew PinMAME game started\b/.test(l))) return undefined;
  const missing: string[] = [];
  let warned = false;
  for (let i = at + 1; i < lines.length && !DATED.test(lines[i]!); i++) {
    if (/^\s*WARNING: the game might not run correctly/i.test(lines[i]!)) warned = true;
    const file = /^\s*(\S+)\s+NOT FOUND\b/.exec(lines[i]!)?.[1];
    if (file && !missing.includes(file)) missing.push(file);
  }
  if (!warned || !missing.length) return undefined;
  let rom: string | undefined;
  for (let i = at - 1; i >= 0 && !rom; i--) rom = /\bGame found: name=([^,\s]+)/.exec(lines[i]!)?.[1];
  return rom ? { rom, missing, incomplete: true } : undefined;
}

/**
 * Les fichiers manquants sont-ils arrivés depuis ? Le journal date de la dernière partie : un zip remplacé
 * entre-temps ne doit plus être signalé. Lus à la racine des zips que PinMAME consulte (pinmame\roms de la
 * table s'il existe, sinon la ROM de la bibliothèque).
 */
function filesArrived(folder: string, failure: RomStartFailure, library: string | undefined): boolean {
  if (!failure.missing.length) return false;
  const dir = tableRomsDir(folder);
  let zips: string[] = [];
  try {
    zips = fs.readdirSync(dir).filter((f) => /\.zip$/i.test(f)).map((f) => path.join(dir, f));
  } catch {
    const stored = library ? storedRom(library, `${failure.rom}.zip`) : undefined;
    if (stored) zips = [stored.path];
  }
  const present = new Set(zips.flatMap((zip) => readZipEntries(zip)?.map((e) => e.name.toLowerCase()) ?? []));
  return failure.missing.every((f) => present.has(f.toLowerCase()));
}

/** Titre et explication : ce qui s'est passé, puis quoi faire. */
export function romStartText(failure: RomStartFailure): { title: string; lines: string[] } {
  const rom = failure.rom;
  if (failure.incomplete) {
    const file = failure.missing.slice(0, 6).join(', ') + (failure.missing.length > 6 ? ', …' : '');
    return {
      title: t('ROM incomplète : {file} manque dans {rom}.zip', { file, rom }),
      lines: [
        t('PinMAME a continué sans {file} (ROM {rom}), puis VPX a planté : le jeu n’a pas son programme.', { file, rom }),
        t('Remplace {rom}.zip, dans pinmame\\roms de la table, par un zip complet de cette révision, puis relance la table.', { rom }),
      ],
    };
  }
  const shown = failure.missing.slice(0, 6);
  const list = formatList(failure.missing.length > shown.length ? [...shown, '…'] : shown, 'and');
  return {
    title: t('La ROM « {rom} » n’a pas démarré', { rom }),
    lines: failure.missing.length
      ? [
          tn(failure.missing.length, 'PinMAME n’a pas pu démarrer la ROM {rom} : le fichier {list} manque dans son zip.', 'PinMAME n’a pas pu démarrer la ROM {rom} : les fichiers {list} manquent dans son zip.', { rom, list }),
          t('Remplace {rom}.zip, dans pinmame\\roms de la table, par un zip complet de cette révision exacte (une version dérivée d’un jeu demande aussi le zip du jeu d’origine), puis relance la table.', { rom }),
        ]
      : [
          t('PinMAME n’a pas pu démarrer la ROM {rom}, sans dire quel fichier lui manque.', { rom }),
          t('Vérifie que {rom}.zip, dans pinmame\\roms de la table, est complet et de cette révision exacte, ou remplace-le, puis relance la table.', { rom }),
        ],
  };
}

/** La ligne du journal de la borne après la partie ; undefined si la ROM a démarré. */
export function romStartJournal(table: string, lines: readonly string[]): string | undefined {
  const failure = romStartFailure(lines) ?? romIncompleteFailure(lines);
  if (!failure) return undefined;
  if (failure.incomplete) return `ROM de la partie (${table}) : ROM incomplète, ${failure.missing.join(', ')} manque dans ${failure.rom}.zip ; PinMAME a continué sans, VPX a planté.`; // i18n-ignore : journal
  const files = failure.missing.length ? `fichiers introuvables : ${failure.missing.join(', ')}` : 'aucun fichier nommé'; // i18n-ignore : journal
  return `ROM de la partie (${table}) : PinMAME n’a pas pu démarrer « ${failure.rom} » ; ${files}.`; // i18n-ignore : journal
}

/** Le constat du diagnostic, d'après la dernière partie de cette table (les extractions ne comptent pas). */
export function romStartFinding(entry: { file: string; folder: string }, log: string, library?: string): Finding | undefined {
  const lines = log.split(/\r?\n/);
  const key = (value: string) => repairMojibake(value).replace(/\\/g, '/').toLowerCase();
  const loads = lines.flatMap((line, index) => {
    const match = /\bLoadGameFromFilename (.+)$/.exec(line);
    return match ? [{ index, file: match[1]!.trim() }] : [];
  });
  for (let i = loads.length - 1; i >= 0; i--) {
    const load = loads[i]!;
    if (key(load.file) !== key(entry.file)) continue;
    const session = lines.slice(load.index, loads[i + 1]?.index ?? lines.length);
    const failure = romStartFailure(session) ?? romIncompleteFailure(session);
    if (!failure) {
      if (session.some((line) => /\bStarting script\b|\bStartup done\b/.test(line))) return undefined;
      continue;
    }
    if (filesArrived(entry.folder, failure, library)) return undefined;
    const text = romStartText(failure);
    return {
      code: 'romStartFailed',
      severity: 'warning',
      rom: failure.rom,
      title: text.title,
      detail: `${t('À la dernière partie :')} ${text.lines.join(' ')}`,
    };
  }
  return undefined;
}
