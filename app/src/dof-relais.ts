// DOF des tables originales : lance le relais (relais-dof.ts, processus à part) le temps d'une partie,
// et garde de son journal ce qui sert à comprendre une borne qui reste éteinte.

import { spawn } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';

export interface DofRelayJob {
  dll: string;
  base: string;
  table: string;
  rom: string;
  tap: string;
}

export interface DofRelay {
  /** Le port des LED est rendu : libdof peut s'initialiser (et ouvrir les sorties). */
  begin(): void;
  /** Fin de partie : libdof éteint ses sorties et le relais sort (arrêté de force après 5 s). */
  stop(): void;
  /** Code de sortie du relais (null : arrêté de force, ou pas lancé). */
  done: Promise<number | null>;
  /** true : libdof initialisée (« prêt ») ; false : le relais est sorti avant. Absent : pas suivi (essais). */
  ready?: Promise<boolean>;
}

/** Ce que la config DOF suit : les événements relayés hors de cet ensemble n'allument et ne bougent rien. */
export interface DofRelayEffects {
  /** Numéros E qu'un effet de la ligne suit ; undefined : config illisible. */
  followed(): ReadonlySet<number> | undefined;
  /** Sorties laissées hors du compte (bandes en sommeil), dites au journal. */
  without?: string;
}

/** « dont combien avaient un effet » : « 55 relayés » ne dit rien quand la config n'en suit aucun (13/12/2026). */
function effectSummary(numbers: Record<string, number>, effects: DofRelayEffects): string {
  const followed = effects.followed();
  if (!followed) return '';
  const received = Object.entries(numbers).map(([n, count]) => [Number(n), count] as const).sort((a, b) => a[0] - b[0]);
  const hit = received.filter(([n]) => followed.has(n));
  const list = (l: typeof received) => l.slice(0, 20).map(([n]) => `E${n}`).join(', ') + (l.length > 20 ? '…' : '');
  const note = effects.without ? ` (hors ${effects.without})` : '';
  if (!hit.length) return ` ; aucun n’a d’effet dans la config DOF${note} (reçus : ${list(received)})`; // i18n-ignore : journal
  return ` ; ${hit.reduce((s, [, count]) => s + count, 0)} avec un effet dans la config DOF${note} : ${list(hit)}`; // i18n-ignore : journal
}

/** Ligne de journal du bilan d'une partie relayée, d'après la ligne « bilan » du relais. */
export function relayGameSummary(prefix: string, json: string, effects?: DofRelayEffects): string | undefined {
  try {
    const c = JSON.parse(json) as { events?: number; pulses?: number; ignored?: number; numbers?: Record<string, number> };
    const events = Number(c.events) || 0;
    const pulses = Number(c.pulses) || 0;
    const ignored = Number(c.ignored) || 0;
    const effect = events && effects && c.numbers ? effectSummary(c.numbers, effects) : '';
    return `${prefix} fin de partie, ${events} événement(s) relayé(s) à libdof (dont ${pulses} impulsion(s))${ignored ? `, ${ignored} ignoré(s)` : ''}${events ? '' : ' : le script n’a appelé aucun DOF que l’écoute ait vu'}${effect}.`; // i18n-ignore : journal
  } catch {
    return undefined;
  }
}

/** La libdof de VPX (plugins\dof\dof64.dll) ; undefined si cette installation n'a pas le plugin. */
export function vpxDofDll(vpxExe: string): string | undefined {
  const dll = path.join(path.dirname(vpxExe), 'plugins', 'dof', 'dof64.dll');
  return fs.existsSync(dll) ? dll : undefined;
}

/** Lignes d'information de libdof gardées au journal : ce qui dit quelle config a été lue et ce qui a été ouvert. */
const USEFUL = /romname|table ?config|config loading|toys?\b|cabinet|globalconfig|output controller|no (?:config|table)|ledcontrol file|ledcontrol\.ini files loaded/i;
const MAX_LINES = 40;

export function startDofRelay(job: DofRelayJob, log: (line: string) => void, script = path.join(__dirname, 'relais-dof.js'), effects?: DofRelayEffects): DofRelay {
  const prefix = `DOF de la table originale (${job.rom}) :`; // i18n-ignore : journal
  const child = spawn(process.execPath, [script, Buffer.from(JSON.stringify(job)).toString('base64')], {
    windowsHide: true,
    cwd: path.dirname(job.dll),
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  let out = '';
  let err = '';
  let kept = 0;
  let readyNow: (ok: boolean) => void = () => undefined;
  const ready = new Promise<boolean>((resolve) => (readyNow = resolve));
  child.stdout?.on('data', (data: Buffer) => {
    out += data.toString('utf8');
    const cut = out.lastIndexOf('\n');
    if (cut < 0) return;
    const lines = out.slice(0, cut).split(/\r?\n/);
    out = out.slice(cut + 1);
    for (const line of lines) {
      const [level, text = ''] = line.split('\t');
      if (level === 'ready') {
        log(`${prefix} prêt.`); // i18n-ignore : journal
        readyNow(true);
      } else if (level === 'bilan') {
        const summary = relayGameSummary(prefix, text, effects);
        if (summary) log(summary);
      } else if (kept < MAX_LINES && (level === '1' || level === '2' || USEFUL.test(text))) {
        kept++;
        log(`${prefix} ${text}`);
      }
    }
  });
  child.stderr?.on('data', (data: Buffer) => (err = (err + data.toString('utf8')).slice(-2000)));
  let exited = false;
  const done = new Promise<number | null>((resolve) => {
    child.once('error', (error) => {
      exited = true;
      log(`${prefix} relais non lancé (${error.message}).`); // i18n-ignore : journal
      readyNow(false);
      resolve(null);
    });
    child.once('exit', (code, signal) => {
      exited = true;
      readyNow(false);
      if (code !== 0) log(`${prefix} le relais s'est arrêté (${signal ?? `code ${code}`})${err.trim() ? ` : ${err.trim().split(/\r?\n/).slice(-3).join(' | ')}` : ''}.`); // i18n-ignore : journal
      resolve(code);
    });
  });
  // Un relais qui n'est plus là (planté) ne fait pas tomber le front-end quand on lui écrit.
  child.stdin?.on('error', () => undefined);
  return {
    begin() {
      if (!exited) child.stdin?.write('init\n');
    },
    stop() {
      if (exited) return;
      child.stdin?.end();
      const kill = setTimeout(() => child.kill(), 5000);
      kill.unref();
      void done.then(() => clearTimeout(kill));
    },
    done,
    ready,
  };
}
