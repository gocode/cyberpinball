// Table UnSpike : le jeu Stern ne lit ses boutons qu'une trentaine de secondes après l'ouverture de VPX
// (relevé sur une borne, 12/12/2026). L'écran de chargement reste sur le plateau jusqu'à ce que la retenue
// d'unspike-core.ts rende les bobines et Start (sa ligne dans %TEMP%\unspike-vpx.log), avec un plafond. Sans
// elle (core.vbs du joueur ou inconnu) : jusqu'à « switch table: N ids » dans logs\vpx.log. Le journal dit la
// durée et l'état de la machine au lancement.
//
// Sans electron à l'exécution : les tests le chargent tel quel.

import * as fs from 'node:fs';

import { readSpikeMemory, SPIKE_GATE_OPEN, type SpikeMemory } from '@cyberpinball/core';

/** Au-delà, l'écran de chargement s'en va quand même : la partie n'est jamais retenue. */
export const SPIKE_READY_CAP_MS = 90_000;
/** Avec la retenue : après son propre plafond (120 s depuis le départ de la table). */
export const SPIKE_GATE_CAP_MS = 150_000;
const POLL_MS = 500;

/** Vrai quand, depuis son dernier « Run: », le connecteur a la liste des contacts du jeu. */
export function spikeSwitchesKnown(log: string): boolean {
  const lines = log.split('\n');
  for (let i = lines.length - 1; i >= 0; i--) {
    if (/ switch table: [1-9]\d* ids/.test(lines[i]!)) return true;
    if (/ Run: /.test(lines[i]!)) return false;
  }
  return false;
}

export function spikeStateLine(memory: SpikeMemory | undefined): string {
  const yes = (v: boolean | undefined) => (v === undefined ? 'inconnu' : v ? 'oui' : 'non'); // i18n-ignore : journal
  const read = memory?.kind === 'read' ? memory : undefined;
  const free = read?.settings.freePlay;
  return `mise en route enregistrée : ${yes(read?.saved)} ; Free Play : ${yes(free ? free.value === 1 : undefined)}`; // i18n-ignore : journal
}

export interface SpikeReadyCover {
  show(): void;
  close(): void;
}

export interface SpikeReadyOptions {
  /** logs\vpx.log d'UnSpike. */
  logFile: string;
  /** %TEMP%\unspike-vpx.log, quand la table porte la retenue : le signal est alors son ouverture. */
  gateLog?: string;
  /** Lancement de VPX : un journal d'avant est celui d'une autre partie. */
  since: number;
  /** Dossier de la machine, pour le diagnostic. */
  upper?: string;
  cover: SpikeReadyCover;
  log(line: string): void;
  now?(): number;
  everyMs?: number;
}

/** Le connecteur vide son journal à chaque lancement de VPX : seule une écriture d'après `since` compte. */
function freshLog(file: string, since: number): string | undefined {
  try {
    if (fs.statSync(file).mtimeMs < since - 2000) return undefined;
    return fs.readFileSync(file, 'utf8'); // lecture entière : journal du connecteur, vidé à chaque partie
  } catch {
    return undefined;
  }
}

/** Ce que le journal de la retenue a reçu depuis `from` octets (il s'allonge d'une partie à l'autre). */
function added(file: string, from: number): string {
  try {
    const all = fs.readFileSync(file); // lecture entière : quelques lignes par partie
    return all.subarray(all.length < from ? 0 : from).toString('latin1');
  } catch {
    return '';
  }
}

function sizeOf(file: string): number {
  try {
    return fs.statSync(file).size;
  } catch {
    return 0;
  }
}

export function startSpikeReady(o: SpikeReadyOptions): { poll(): void; end(): void } {
  const now = o.now ?? Date.now;
  const state = spikeStateLine(o.upper ? readSpikeMemory(o.upper) : undefined);
  const seconds = () => Math.round((now() - o.since) / 1000);
  let done = false;
  const from = o.gateLog ? sizeOf(o.gateLog) : 0;
  const cap = o.gateLog ? SPIKE_GATE_CAP_MS : SPIKE_READY_CAP_MS;
  const ready = () => (o.gateLog ? added(o.gateLog, from).includes(SPIKE_GATE_OPEN) : spikeSwitchesKnown(freshLog(o.logFile, o.since) ?? ''));
  o.cover.show();
  const finish = (line: string) => {
    if (done) return;
    done = true;
    clearInterval(timer);
    o.cover.close();
    o.log(line);
  };
  const poll = () => {
    if (done) return;
    if (ready()) {
      finish(`UnSpike : boutons lus ${seconds()} s après le lancement de VPX ; ${state}.`); // i18n-ignore : journal
    } else if (now() - o.since >= cap) {
      finish(`[avertissement] UnSpike : boutons non rendus après ${seconds()} s ; ${state}.`); // i18n-ignore : journal
    }
  };
  const timer = setInterval(poll, o.everyMs ?? POLL_MS);
  return { poll, end: () => finish(`UnSpike : partie quittée ${seconds()} s après le lancement, avant que les boutons soient lus ; ${state}.`) }; // i18n-ignore : journal
}
