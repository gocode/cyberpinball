// i18n-ignore-file : compteurs de performance Windows ; une lecture qui échoue rend undefined, sans message.
// Charge du moteur 3D de la carte graphique, par processus : le compteur « GPU Engine » de PDH (pdh.dll),
// celui du Gestionnaire des tâches. Lecture seule, sans droits d'administrateur, sans programme lancé
// (Get-Counter, lui, échoue sur un Windows en français : PdhAddEnglishCounter nomme les compteurs en anglais).
// Sert au bilan d'une partie de Future Pinball (app/src/futurepinball-charge.ts) : ce que prend le jeu,
// ce que prend Cyber Pinball pendant ce temps.

import * as koffi from 'koffi';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type NativeFn = (...args: any[]) => any;

/** PDH_FMT_DOUBLE | PDH_FMT_NOCAP100 : pourcentage décimal, sans plafond à 100 (plusieurs moteurs). */
const FORMAT = 0x200 | 0x8000;
/** Taille d'un PDH_FMT_COUNTERVALUE_ITEM_W en 64 bits : nom (8), état (4 + 4 d'alignement), valeur double (8). */
const ITEM_SIZE = 24;
const COUNTER = '\\GPU Engine(*)\\Utilization Percentage';

interface Api {
  open: NativeFn;
  add: NativeFn;
  collect: NativeFn;
  array: NativeFn;
  close: NativeFn;
}

let api: Api | undefined;

function loadApi(): Api {
  if (api) return api;
  const pdh = koffi.load('pdh.dll');
  api = {
    open: pdh.func('uint32_t __stdcall PdhOpenQueryW(void *source, uintptr_t user, _Out_ intptr_t *query)'),
    add: pdh.func('uint32_t __stdcall PdhAddEnglishCounterW(intptr_t query, str16 path, uintptr_t user, _Out_ intptr_t *counter)'),
    collect: pdh.func('uint32_t __stdcall PdhCollectQueryData(intptr_t query)'),
    array: pdh.func('uint32_t __stdcall PdhGetFormattedCounterArrayW(intptr_t counter, uint32_t format, _Inout_ uint32_t *size, _Inout_ uint32_t *count, void *buffer)'),
    close: pdh.func('uint32_t __stdcall PdhCloseQuery(intptr_t query)'),
  };
  return api;
}

export interface GpuMeter {
  /** Charge du moteur 3D de chaque processus (pourcentage) depuis la lecture précédente ; undefined si la lecture échoue. */
  read(): Map<number, number> | undefined;
  close(): void;
}

/** « pid_1234_luid_…_eng_0_engtype_3D » : le numéro du processus, si c'est un moteur 3D. */
export function gpuInstancePid(instance: string): number | undefined {
  const m = /^pid_(\d+)_.*_engtype_3D$/i.exec(instance);
  return m ? Number(m[1]) : undefined;
}

/** Ouvre le compteur ; undefined hors Windows ou si PDH ou le compteur manque. La première lecture ne sert qu'à amorcer. */
export function openGpuMeter(): GpuMeter | undefined {
  if (process.platform !== 'win32') return undefined;
  try {
    const w = loadApi();
    const query = [0];
    if (w.open(null, 0, query) !== 0) return undefined;
    const counter = [0];
    if (w.add(query[0], COUNTER, 0, counter) !== 0) {
      w.close(query[0]);
      return undefined;
    }
    w.collect(query[0]);
    return {
      read() {
        try {
          if (w.collect(query[0]) !== 0) return undefined;
          const size = [0];
          const count = [0];
          w.array(counter[0], FORMAT, size, count, null); // PDH_MORE_DATA : la taille voulue
          const wanted = size[0] ?? 0;
          if (!wanted) return undefined;
          const buffer = Buffer.alloc(wanted);
          if (w.array(counter[0], FORMAT, size, count, buffer) !== 0) return undefined;
          const base = koffi.address(buffer) as bigint;
          const byPid = new Map<number, number>();
          for (let i = 0; i < (count[0] ?? 0); i++) {
            const at = i * ITEM_SIZE;
            const start = Number(buffer.readBigUInt64LE(at) - base);
            let end = start;
            while (end + 1 < buffer.length && buffer.readUInt16LE(end) !== 0) end += 2;
            const pid = gpuInstancePid(buffer.toString('utf16le', start, end));
            if (pid === undefined || buffer.readUInt32LE(at + 8) !== 0) continue;
            byPid.set(pid, (byPid.get(pid) ?? 0) + buffer.readDoubleLE(at + 16));
          }
          return byPid;
        } catch {
          return undefined;
        }
      },
      close() {
        try {
          w.close(query[0]);
        } catch {
          // Déjà fermé.
        }
      },
    };
  } catch {
    return undefined;
  }
}
