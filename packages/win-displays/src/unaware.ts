// Un moniteur tel que le voit un programme qui n'est pas conscient de l'échelle de Windows : ses
// coordonnées sont virtualisées. Pour écrire la place qu'un tel programme relira (UnSpike,
// app/src/unspike-screen.ts).

import * as koffi from 'koffi';

import type { Rect } from '@cyberpinball/core';

const DPI_AWARENESS_CONTEXT_UNAWARE = -1;
const DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2 = -4;
const MONITOR_DEFAULTTONULL = 0;
/** MONITORINFOEXW : cbSize, rcMonitor, rcWork, dwFlags, szDevice[32]. */
const MONITORINFOEX_SIZE = 104;

function load() {
  const user32 = koffi.load('user32.dll');
  const point = koffi.struct('UNAWARE_POINT', { x: 'int32_t', y: 'int32_t' });
  return {
    SetThreadDpiAwarenessContext: user32.func('intptr_t __stdcall SetThreadDpiAwarenessContext(intptr_t value)'),
    MonitorFromPoint: user32.func('__stdcall', 'MonitorFromPoint', 'void *', [point, 'uint32_t']),
    GetMonitorInfoW: user32.func('bool __stdcall GetMonitorInfoW(void *monitor, void *info)'),
  };
}

let api: ReturnType<typeof load> | undefined;

const rectAt = (info: Buffer, offset: number): Rect => {
  const left = info.readInt32LE(offset);
  const top = info.readInt32LE(offset + 4);
  return { x: left, y: top, width: info.readInt32LE(offset + 8) - left, height: info.readInt32LE(offset + 12) - top };
};

/** `bounds` : le moniteur en pixels physiques ; undefined : moniteur absent ou Windows trop ancien. */
export function unawareMonitor(bounds: Rect): { monitor: Rect; work: Rect } | undefined {
  if (process.platform !== 'win32') return undefined;
  const w = (api ??= load());
  // Le moniteur se désigne en pixels physiques, puis se lit comme le programme non conscient le lira.
  const previous = w.SetThreadDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
  if (!previous) return undefined;
  try {
    const monitor = w.MonitorFromPoint({ x: bounds.x + Math.floor(bounds.width / 2), y: bounds.y + Math.floor(bounds.height / 2) }, MONITOR_DEFAULTTONULL);
    if (!monitor) return undefined;
    w.SetThreadDpiAwarenessContext(DPI_AWARENESS_CONTEXT_UNAWARE);
    const info = Buffer.alloc(MONITORINFOEX_SIZE);
    info.writeUInt32LE(MONITORINFOEX_SIZE, 0);
    if (!w.GetMonitorInfoW(monitor, info)) return undefined;
    return { monitor: rectAt(info, 4), work: rectAt(info, 20) };
  } finally {
    w.SetThreadDpiAwarenessContext(previous);
  }
}
