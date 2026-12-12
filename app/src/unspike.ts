// Branchement d'UnSpike (packages/core/src/unspike.ts) sur ce poste : l'inscription lue dans HKCU,
// jamais écrite, et le refus d'une partie qui n'afficherait qu'une MsgBox derrière les écrans.

import * as fs from 'node:fs';

import { readVpxScript, scriptCode, spikeProblems, spikeProblemText, spikeTable, t, UNSPIKE_REGISTRY_KEY, type TableEntry } from '@cyberpinball/core';
import { hkcuValue } from '@cyberpinball/win-displays';

import { cachedScript } from './vbs';

/** La DLL inscrite d'UnSpike.Controller ; undefined sans inscription (ou registre illisible). */
export function registeredUnspike(): string | undefined {
  try {
    const value = hkcuValue(UNSPIKE_REGISTRY_KEY, '');
    return typeof value === 'string' && value ? value : undefined;
  } catch {
    return undefined;
  }
}

/** Les faits UnSpike d'une table, même si son script n'a encore jamais été lu. */
export function spikeFactsOf(table: TableEntry, dataDir: string) {
  const known = cachedScript(table.file, dataDir);
  if (known) return known.spike;
  const beside = table.file.replace(/\.vpx$/i, '.vbs');
  const text = fs.existsSync(beside) ? fs.readFileSync(beside, 'latin1') : readVpxScript(table.file); // lecture entière : script .vbs d'une table
  return text === undefined ? undefined : spikeTable(scriptCode(text));
}

/** Message qui remplace la partie (même forme que tooNewRefusal) ; undefined : rien ne manque. */
export function spikeRefusal(table: TableEntry, dataDir: string, vpxExe: string, dll = registeredUnspike()): { title: string; lines: string[] } | undefined {
  if (table.emulator !== 'vpx') return undefined;
  const facts = spikeFactsOf(table, dataDir);
  if (!facts) return undefined;
  const texts = spikeProblems(facts, { dll, tableDir: table.folder, vpxExe }).map(spikeProblemText);
  if (!texts.length) return undefined;
  return { title: texts[0]!.title, lines: [...texts.map((p) => p.detail), t('Valider ou Retour : revenir au front-end.')] };
}
