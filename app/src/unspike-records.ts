// Records d'une table UnSpike sur cette borne : ceux de sa machine Stern (core/unspike-scores.ts), à la
// place du VPReg.stg du dossier, qui est celui de la table d'origine.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { readSpikeRecords, spikeRecordsStamp, SPIKE_RECORDS_STORAGE, type TableEntry, type TableRecords } from '@cyberpinball/core';

import { registeredUnspike, spikeFactsOf } from './unspike';
import { spikeGameMachine } from './unspike-prepare';

export interface SpikeRecordsSource {
  /** Change quand la mémoire change. */
  stamp(): string;
  /** undefined : aucun record lisible (la raison est au journal). */
  read(): TableRecords | undefined;
}

export function createSpikeRecords(dataDir: string, log: (line: string) => void, registered: () => string | undefined = registeredUnspike): (table: TableEntry) => SpikeRecordsSource | undefined {
  /** Chaque raison n'est dite qu'une fois : la fiche relit souvent. */
  const said = new Set<string>();
  const say = (table: TableEntry, reason: string): undefined => {
    const line = `Records Stern (${table.id}) : ${reason}, aucun score.`; // i18n-ignore : journal
    if (!said.has(line)) log(line);
    said.add(line);
    return undefined;
  };

  return (table) => {
    // La table d'origine du même dossier a aussi UnSpike.vbs à côté : son script, lui, tranche.
    if (table.emulator !== 'vpx' || !fs.existsSync(path.join(path.dirname(table.file), 'UnSpike.vbs'))) return undefined;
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
