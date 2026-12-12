// Empreinte du script joué à côté d'une table, pour la version stricte que les amis et les classements
// comparent (live-game.ts, createTableVersions).
//
// Dire si le .vbs posé à côté d'une table vient de Cyber Pinball demande de relire le script écrit dans
// le .vpx et de refaire le correctif : 70 à 90 ms par table sur un bon poste, une demi-seconde à une
// seconde sur une borne. Ce calcul se refaisait à chaque demande d'un ami ou d'un classement, dans le
// processus principal, qui sert aussi les touches et les images : la roue se vidait et se figeait
// pendant qu'on la faisait défiler (12/12/2026). Ici :
// - le calcul tourne dans un fil (script-print-worker.ts), une table à la fois ;
// - son résultat est gardé sur le disque, « aucune empreinte » compris, tant que ni le .vpx, ni le .vbs,
//   ni les correctifs que Cyber Pinball sait écrire n'ont changé.

import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { Worker } from 'node:worker_threads';
import { COMPAT_FIXES, COMPAT_VERSION, readScriptPatch, readVpxScript, saveOrWarn, scriptPatchState, writeFileAtomic } from '@cyberpinball/core';
import { loopTask } from './event-loop-watch';

/** Au-delà, le fil est remplacé (fichier sur un disque qui ne répond plus). */
export const SCRIPT_PRINT_TIMEOUT_MS = 60_000;
/** Les résultats s'écrivent ensemble : une collection entière peut être demandée d'un coup. */
const SAVE_AFTER_MS = 1_000;

/** À changer si la règle ci-dessous change : les résultats gardés sont alors refaits. */
const RULE = 1;
const RULES = [RULE, COMPAT_VERSION, COMPAT_FIXES.join(',')].join('|');

/**
 * Empreinte (SHA-256) du .vbs posé à côté de la table quand il remplace son script : un .vbs venu
 * d'ailleurs, ou celui d'une version précédente ; undefined pour celui que Cyber Pinball a tiré du
 * script de la table (réparations PuP, d'une borne à l'autre). Lent : à n'appeler que dans le fil.
 */
export function scriptPrintOf(vpx: string, vbs: string): string | undefined {
  // lecture entière : script .vbs d'une table, quelques centaines de ko
  const bytes = fs.readFileSync(vbs);
  const text = bytes.toString('latin1');
  // Sans la marque de Cyber Pinball, il vient d'ailleurs : inutile de lire le .vpx.
  if (readScriptPatch(text) && scriptPatchState(text, readVpxScript(vpx)).kind === 'ours') return undefined;
  return createHash('sha256').update(bytes).digest('hex');
}

export interface ScriptPrintRequest {
  id: number;
  vpx: string;
  vbs: string;
}
export interface ScriptPrintAnswer {
  id: number;
  print: string | null;
  /** Le fichier n'a pas pu être lu : rien à garder. */
  failed?: true;
}

/** Un résultat gardé ; `print` null : le .vbs est celui de Cyber Pinball. */
interface Kept {
  key: string;
  print: string | null;
}

export interface ScriptPrints {
  of(vpx: string): Promise<string | undefined>;
  stop(): void;
}

export interface ScriptPrintsOptions {
  /** Fichier des résultats gardés. */
  file: string;
  /** Script du fil (essais) ; défaut : script-print-worker.js, à côté de ce module. */
  worker?: string;
  timeoutMs?: number;
}

export function createScriptPrints(opts: ScriptPrintsOptions): ScriptPrints {
  const script = opts.worker ?? path.join(__dirname, 'script-print-worker.js');
  const timeoutMs = opts.timeoutMs ?? SCRIPT_PRINT_TIMEOUT_MS;
  const running = new Map<string, Promise<string | undefined>>();
  let kept: Map<string, Kept> | undefined;
  let saving: NodeJS.Timeout | undefined;
  let worker: Worker | undefined;
  let queue: Promise<unknown> = Promise.resolve();
  let count = 0;

  function load(): Map<string, Kept> {
    if (kept) return kept;
    kept = new Map();
    try {
      const raw = JSON.parse(fs.readFileSync(opts.file, 'utf8')) as Record<string, Partial<Kept> | null>;
      for (const [vpx, one] of Object.entries(raw)) {
        if (typeof one?.key === 'string' && (one.print === null || typeof one.print === 'string')) kept.set(vpx, { key: one.key, print: one.print });
      }
    } catch {
      // Pas encore de fichier, ou illisible : tout se recalcule.
    }
    return kept;
  }

  function save(): void {
    clearTimeout(saving);
    saving = undefined;
    const all = load();
    saveOrWarn(opts.file, () => {
      fs.mkdirSync(path.dirname(opts.file), { recursive: true });
      writeFileAtomic(opts.file, JSON.stringify(Object.fromEntries(all), null, 1) + '\n');
    });
  }

  function keep(vpx: string, one: Kept): void {
    load().set(vpx.toLowerCase(), one);
    if (saving) return;
    saving = setTimeout(save, SAVE_AFTER_MS);
    saving.unref();
  }

  function drop(): void {
    const w = worker;
    worker = undefined;
    if (w) void w.terminate().catch(() => undefined);
  }

  function start(): Worker {
    if (worker) return worker;
    const w = new Worker(script);
    w.unref();
    w.on('error', () => worker === w && drop());
    w.on('exit', () => {
      if (worker === w) worker = undefined;
    });
    worker = w;
    return w;
  }

  /** La réponse du fil ; undefined : il n'a pas répondu (absent, tombé, trop long). */
  function ask(vpx: string, vbs: string): Promise<ScriptPrintAnswer | undefined> {
    return new Promise((resolve) => {
      let w: Worker;
      try {
        w = start();
      } catch {
        resolve(undefined);
        return;
      }
      const id = ++count;
      const done = (answer: ScriptPrintAnswer | undefined) => {
        clearTimeout(timer);
        w.off('message', onMessage);
        w.off('exit', onExit);
        resolve(answer);
      };
      const onMessage = (m: ScriptPrintAnswer) => {
        if (m?.id === id) done(m);
      };
      const onExit = () => done(undefined);
      const timer = setTimeout(() => {
        if (worker === w) drop();
        done({ id, print: null, failed: true });
      }, timeoutMs);
      w.on('message', onMessage);
      w.on('exit', onExit);
      w.postMessage({ id, vpx, vbs } satisfies ScriptPrintRequest);
    });
  }

  async function compute(vpx: string, vbs: string, key: string): Promise<string | undefined> {
    const answer = await ask(vpx, vbs);
    let print: string | null;
    if (answer) {
      if (answer.failed) return undefined;
      print = answer.print;
    } else {
      // Pas de fil : calculé ici, une fois, et dit au journal des arrêts (event-loop-watch.ts).
      const end = loopTask('empreinte d’un script'); // i18n-ignore : journal
      try {
        print = scriptPrintOf(vpx, vbs) ?? null;
      } catch {
        return undefined;
      } finally {
        end();
      }
    }
    keep(vpx, { key, print });
    return print ?? undefined;
  }

  return {
    async of(vpx) {
      const found = await neighbor(vpx);
      if (!found) return undefined;
      const known = load().get(vpx.toLowerCase());
      if (known?.key === found.key) return known.print ?? undefined;
      const id = `${vpx.toLowerCase()}|${found.key}`;
      const already = running.get(id);
      if (already) return already;
      // Une table à la fois : le fil n'a qu'un calcul en cours, le délai ne compte que le sien.
      const work = queue.then(() => compute(vpx, found.vbs, found.key)).finally(() => running.delete(id));
      queue = work.catch(() => undefined);
      running.set(id, work);
      return work;
    },
    stop() {
      if (saving) save();
      drop();
    },
  };
}

/** Le .vbs que VPX joue à la place du script de la table, et ce qui dit que rien n'a changé. */
async function neighbor(vpx: string): Promise<{ vbs: string; key: string } | undefined> {
  const dir = path.dirname(vpx);
  const wanted = `${path.basename(vpx, path.extname(vpx)).toLowerCase()}.vbs`;
  try {
    const name = (await fs.promises.readdir(dir)).find((f) => f.toLowerCase() === wanted);
    if (!name) return undefined;
    const vbs = path.join(dir, name);
    const [table, script] = await Promise.all([fs.promises.stat(vpx), fs.promises.stat(vbs)]);
    const mark = (s: fs.Stats) => `${s.size}:${Math.round(s.mtimeMs)}`;
    return { vbs, key: `${mark(table)}|${mark(script)}|${RULES}` };
  } catch {
    return undefined;
  }
}
