// Charge pendant une partie de Future Pinball (packages/core/src/futurepinball-charge.ts) : toutes les
// SAMPLE_MS, le processeur du jeu (GetProcessTimes), le moteur 3D de la carte (compteur « GPU Engine » de PDH)
// et ce que prennent les processus de Cyber Pinball (app.getAppMetrics). Rien n'est lancé : aucun programme de
// mesure, aucun droit d'administrateur. Le bilan et ce qu'il désigne vont au journal à la fin de la partie.

import { app } from 'electron';
import { cpuPercent, fpLoadFindings, fpLoadReport, loadSample, type FpLoadSample, type FpRefresh } from '@cyberpinball/core';
import { hkcuValue, openGpuMeter, processCpuMs, threadCpuMs } from '@cyberpinball/win-displays';

const SAMPLE_MS = 5_000;

export interface FuturePinballLoadWatch {
  /** Fin de la partie : les relevés s'arrêtent ; rend les lignes du journal (rien sans assez de relevés). */
  stop(): string[];
}

/** VerticalSync de Future Pinball (registre, HKCU) : undefined si le jeu ne l'a pas écrit. */
export function futurePinballVerticalSync(read: (key: string, name: string) => unknown = hkcuValue): boolean | undefined {
  const value = read('Software\\Future Pinball\\GamePlayer', 'VerticalSync');
  return typeof value === 'number' ? value !== 0 : undefined;
}

/**
 * Relève la partie. `pids` : les processus du jeu (lanceur et « Future Pinball.exe »), relus à chaque relevé
 * puisque le jeu apparaît après le lanceur. `refresh` : fréquence de l'écran du playfield, lue à la fin.
 */
export function watchFuturePinballLoad(pids: () => number[], refresh: () => FpRefresh): FuturePinballLoadWatch {
  const samples: FpLoadSample[] = [];
  const meter = openGpuMeter();
  // Le premier appel remet à zéro le compteur de chaque processus d'Electron.
  app.getAppMetrics();
  let lastAt = Date.now();
  const lastCpu = new Map<number, number>();
  const lastThread = new Map<number, number>();
  const timer = setInterval(() => {
    const now = Date.now();
    const elapsed = now - lastAt;
    lastAt = now;
    let fp: number | undefined;
    const game = pids();
    for (const pid of game) {
      let ms: number | undefined;
      try {
        ms = processCpuMs(pid);
      } catch {
        ms = undefined;
      }
      if (ms === undefined) continue;
      const before = lastCpu.get(pid);
      lastCpu.set(pid, ms);
      if (before !== undefined) fp = (fp ?? 0) + cpuPercent(before, ms, elapsed);
    }
    // Fil le plus chargé du jeu : celui du rendu, quand il est plein, borne la cadence.
    let hottest: number | undefined;
    const threads = threadCpuMs(game);
    if (threads) {
      for (const [tid, ms] of threads) {
        const before = lastThread.get(tid);
        if (before !== undefined) hottest = Math.max(hottest ?? 0, cpuPercent(before, ms, elapsed));
      }
      lastThread.clear();
      for (const [tid, ms] of threads) lastThread.set(tid, ms);
    }
    const metrics = app.getAppMetrics();
    const base = loadSample(metrics.map((m) => ({ type: m.type, cpu: m.cpu.percentCPUUsage })));
    const sample: FpLoadSample = { ours: base.ours, ...(fp === undefined ? {} : { fp }), ...(hottest === undefined ? {} : { fpThread: hottest }) };
    const gpu = meter?.read();
    if (gpu) {
      const sum = (list: number[]) => list.reduce((total, pid) => total + (gpu.get(pid) ?? 0), 0);
      sample.gpuFp = sum(game);
      sample.gpuOurs = sum(metrics.map((m) => m.pid));
      sample.gpuAll = [...gpu.values()].reduce((total, v) => total + v, 0);
    }
    samples.push(sample);
  }, SAMPLE_MS);
  timer.unref();
  return {
    stop() {
      clearInterval(timer);
      meter?.close();
      const report = fpLoadReport(samples, SAMPLE_MS, refresh());
      return report ? [report, ...fpLoadFindings(samples).map((f) => `Future Pinball : ${f.message}`)] : [];
    },
  };
}

/** Fréquence de l'écran qui porte le playfield (même rectangle) et VerticalSync du jeu, pour lire la charge. */
export function futurePinballRefresh(
  playfield: { x: number; y: number; width: number; height: number } | undefined,
  displays: { gdiName: string; bounds: { x: number; y: number; width: number; height: number } }[],
  links: { gdiName: string; hz?: number }[],
  verticalSync: boolean | undefined,
): FpRefresh {
  const display = playfield ? displays.find((d) => d.bounds.x === playfield.x && d.bounds.y === playfield.y && d.bounds.width === playfield.width && d.bounds.height === playfield.height) : undefined;
  const hz = display ? links.find((l) => l.gdiName === display.gdiName)?.hz : undefined;
  return { ...(hz ? { playfieldHz: hz } : {}), ...(verticalSync === undefined ? {} : { verticalSync }) };
}
