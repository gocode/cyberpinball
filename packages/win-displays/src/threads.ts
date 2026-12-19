// i18n-ignore-file : appels Win32 ; une lecture qui échoue rend undefined, sans message.
// Temps de processeur de chaque fil d'un processus (instantané Toolhelp des fils, GetThreadTimes) : un jeu comme
// Future Pinball tient son rendu sur UN fil, et le temps total du processus (qui additionne le son, la physique,
// les scripts, PinUP…) ne dit pas si ce fil-là est plein. Lecture seule, sans droits particuliers.

import * as koffi from 'koffi';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type NativeFn = (...args: any[]) => any;

const TH32CS_SNAPTHREAD = 0x4;
const INVALID_HANDLE_VALUE = -1;
const THREAD_QUERY_LIMITED_INFORMATION = 0x800;
/** THREADENTRY32 : taille, usage, fil (offset 8), processus propriétaire (offset 12), priorités, indicateurs. */
const ENTRY_SIZE = 28;
const OFFSET_THREAD_ID = 8;
const OFFSET_OWNER_PID = 12;

interface Api {
  CreateToolhelp32Snapshot: NativeFn;
  Thread32First: NativeFn;
  Thread32Next: NativeFn;
  CloseHandle: NativeFn;
  OpenThread: NativeFn;
  GetThreadTimes: NativeFn;
}

let api: Api | undefined;

function loadApi(): Api {
  if (api) return api;
  const kernel32 = koffi.load('kernel32.dll');
  api = {
    CreateToolhelp32Snapshot: kernel32.func('intptr_t __stdcall CreateToolhelp32Snapshot(uint32_t flags, uint32_t pid)'),
    Thread32First: kernel32.func('bool __stdcall Thread32First(intptr_t snapshot, void *entry)'),
    Thread32Next: kernel32.func('bool __stdcall Thread32Next(intptr_t snapshot, void *entry)'),
    CloseHandle: kernel32.func('bool __stdcall CloseHandle(intptr_t handle)'),
    OpenThread: kernel32.func('intptr_t __stdcall OpenThread(uint32_t access, bool inherit, uint32_t tid)'),
    GetThreadTimes: kernel32.func('bool __stdcall GetThreadTimes(intptr_t thread, void *creation, void *exit, void *kernel, void *user)'),
  };
  return api;
}

/**
 * Temps de processeur de chaque fil des processus `pids` depuis leur départ, en millisecondes (noyau et
 * utilisateur), par numéro de fil ; undefined hors Windows ou si l'instantané échoue. Un fil qui part entre le
 * relevé et la lecture manque simplement.
 */
export function threadCpuMs(pids: number[]): Map<number, number> | undefined {
  if (process.platform !== 'win32' || !pids.length) return undefined;
  try {
    const w = loadApi();
    const snapshot = Number(w.CreateToolhelp32Snapshot(TH32CS_SNAPTHREAD, 0));
    if (snapshot === INVALID_HANDLE_VALUE) return undefined;
    const wanted = new Set(pids);
    const threads: number[] = [];
    try {
      const entry = Buffer.alloc(ENTRY_SIZE);
      entry.writeUInt32LE(ENTRY_SIZE, 0);
      for (let ok = w.Thread32First(snapshot, entry); ok; ok = w.Thread32Next(snapshot, entry)) {
        if (wanted.has(entry.readUInt32LE(OFFSET_OWNER_PID))) threads.push(entry.readUInt32LE(OFFSET_THREAD_ID));
      }
    } finally {
      w.CloseHandle(snapshot);
    }
    const out = new Map<number, number>();
    for (const tid of threads) {
      const handle = w.OpenThread(THREAD_QUERY_LIMITED_INFORMATION, false, tid) as number | bigint;
      if (!handle) continue;
      try {
        const [creation, exit, kernel, user] = [Buffer.alloc(8), Buffer.alloc(8), Buffer.alloc(8), Buffer.alloc(8)];
        if (w.GetThreadTimes(handle, creation, exit, kernel, user)) out.set(tid, Number(kernel.readBigUInt64LE(0) + user.readBigUInt64LE(0)) / 10_000);
      } finally {
        w.CloseHandle(handle);
      }
    }
    return out;
  } catch {
    return undefined;
  }
}
