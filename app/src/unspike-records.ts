// Records d'une table UnSpike ou VPMU sur cette borne : ceux de sa machine Stern (core/unspike-scores.ts), à la
// place du VPReg.stg du dossier, qui est celui de la table d'origine. UnSpike : le dossier de la machine ;
// VPMU : son fichier .nv (core/vpmu.ts), là où il est entre deux parties (mémoire d'essai) ou pendant.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { createFileWitness, readSpikeRecords, readVpmuRecords, type FileWitness, spikeRecordsStamp, SPIKE_RECORDS_STORAGE, type TableEntry, type TableRecords } from '@cyberpinball/core';

import { registeredUnspike, spikeFactsOf } from './unspike';
import { spikeGameMachine } from './unspike-prepare';
import { cachedScript } from './vbs';

export interface SpikeRecordsSource {
  /** Change quand la mémoire change. */
  stamp(): string;
  /** undefined : aucun record lisible (la raison est au journal). */
  read(): TableRecords | undefined;
  /** Témoin des fichiers de la machine pendant la partie (lecture seule) ; undefined : machine pas trouvée. */
  witness(): FileWitness | undefined;
}

/**
 * `vpmuNv` : où est maintenant la mémoire (.nv) de cette machine VPMU (vpmu-partie.ts, vpmuCurrentNv) ; undefined :
 * pas de VPX d'essai ni de dossier pinmame, aucune table VPMU n'a de records.
 */
export function createSpikeRecords(
  dataDir: string,
  log: (line: string) => void,
  registered: () => string | undefined = registeredUnspike,
  vpmuNv?: (rom: string) => string | undefined,
): (table: TableEntry) => SpikeRecordsSource | undefined {
  /** Chaque raison n'est dite qu'une fois : la fiche relit souvent. */
  const said = new Set<string>();
  const say = (table: TableEntry, reason: string): undefined => {
    const line = `Records Stern (${table.id}) : ${reason}, aucun score.`; // i18n-ignore : journal
    if (!said.has(line)) log(line);
    said.add(line);
    return undefined;
  };

  /**
   * Table VPMU : les records dans la mémoire .nv de la machine, déballée (vpmu.ts, readVpmuRecords). Sans elle, le
   * retour de partie cherchait une ROM PinMAME et ne relevait rien (Guardians VPMU, borne, 20/12/2026).
   */
  const vpmuSource = (table: TableEntry): SpikeRecordsSource | undefined => {
    if (!vpmuNv) return undefined;
    let rom: string;
    try {
      const facts = cachedScript(table.file, dataDir)?.spike;
      if (facts?.engine !== 'vpmu' || !facts.rom) return undefined;
      rom = facts.rom;
    } catch {
      return undefined;
    }
    const stampOf = (file: string | undefined) => {
      try {
        const st = file ? fs.statSync(file) : undefined;
        return st ? `${file}:${st.size}:${st.mtimeMs}` : '';
      } catch {
        return '';
      }
    };
    return {
      witness: () => undefined,
      stamp: () => stampOf(vpmuNv(rom)),
      read() {
        const file = vpmuNv(rom);
        if (!file) return say(table, 'dossier pinmame de VPMU pas trouvé'); // i18n-ignore : journal
        try {
          const memory = readVpmuRecords(file);
          if (memory.kind !== 'read') return say(table, memory.kind === 'absent' ? `mémoire VPMU ${path.basename(file)} pas encore écrite` : memory.reason); // i18n-ignore : journal
          return { file: memory.file, storage: SPIKE_RECORDS_STORAGE, scores: memory.records };
        } catch (error) {
          return say(table, `mémoire VPMU illisible (${(error as Error).message})`); // i18n-ignore : journal
        }
      },
    };
  };

  return (table) => {
    if (table.emulator !== 'vpx') return undefined;
    // La table d'origine du même dossier a aussi UnSpike.vbs à côté : son script, lui, tranche.
    if (!fs.existsSync(path.join(path.dirname(table.file), 'UnSpike.vbs'))) return vpmuSource(table);
    let game: string;
    try {
      const facts = spikeFactsOf(table, dataDir);
      if (facts?.engine !== 'unspike' || !facts.game) return undefined;
      game = facts.game;
    } catch (error) {
      say(table, `script de la table illisible (${(error as Error).message})`); // i18n-ignore : journal
      return undefined;
    }
    const upper = () => {
      const dll = registered();
      return dll ? spikeGameMachine(dataDir, path.dirname(dll), game)?.upper : undefined;
    };
    return {
      witness() {
        const dll = registered();
        const found = dll ? spikeGameMachine(dataDir, path.dirname(dll), game) : undefined;
        if (!dll || !found) return undefined;
        const root = path.dirname(dll);
        return createFileWitness({
          dirs: [
            { label: 'mémoire', dir: found.upper }, // i18n-ignore : journal
            { label: 'données', dir: path.join(root, 'data') }, // i18n-ignore : journal
            { label: 'dump', dir: path.join(root, 'tmp', found.machine, 'dump'), keep: true },
          ],
          keepDir: path.join(dataDir, 'tmp', 'unspike-temoin', new Date().toISOString().replace(/[:.]/g, '-')),
          log,
        });
      },
      stamp() {
        const dir = upper();
        return dir ? spikeRecordsStamp(dir) : '';
      },
      read() {
        try {
          const dir = upper();
          if (!dir) return say(table, 'machine Stern pas trouvée'); // i18n-ignore : journal
          const memory = readSpikeRecords(dir);
          if (memory.kind !== 'read') return say(table, memory.kind === 'absent' ? 'mémoire de la machine pas encore écrite' : memory.reason); // i18n-ignore : journal
          return { file: memory.file, storage: SPIKE_RECORDS_STORAGE, scores: memory.records };
        } catch (error) {
          return say(table, `mémoire illisible (${(error as Error).message})`); // i18n-ignore : journal
        }
      },
    };
  };
}
