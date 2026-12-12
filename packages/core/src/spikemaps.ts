// Quelles tables UnSpike sait préparer, d'après leur seul script : la même règle que son outil
// (patch_table.cpp, version 1.1.0), sans le lancer ni relire la table. Le résultat est gardé avec les
// faits du script (ScriptFacts.spikeMaps). La signature du fichier, elle, est vérifiée par l'outil.

import { SPIKE_MAPS } from './spikemaps-data';

export interface SpikeMap {
  /** Nom de la carte de table chez UnSpike (« guardians_le »). */
  stem: string;
  /** Jeu de la carte SD qu'elle fait tourner. */
  game: string;
  /** Textes que le script doit tous contenir (sans la casse). */
  detect: string[];
  detectNot?: string[];
  /** La table annonce sa version : seules ces valeurs sont préparées. */
  version?: { constant: string; values: string[] };
  /** Nom du fichier de la copie préparée. */
  output: string;
}

const literal = (s: string) => s.replace(/[^\w]/g, '\\$&');

function releaseMatches(script: string, map: SpikeMap): boolean {
  if (!map.version) return true;
  const re = new RegExp(`^[ \\t]*(?:(?:public|private)[ \\t]+)?const[ \\t]+${literal(map.version.constant)}[ \\t]*=[ \\t]*"([^"\\r\\n]+)"[ \\t]*(?:'[^\\r\\n]*)?\\r?$`, 'i');
  const found = script.split('\n').flatMap((line) => re.exec(line)?.[1] ?? []);
  return found.length === 1 && map.version.values.includes(found[0]!);
}

/**
 * Les cartes de table qui conviennent à ce script, une par jeu de carte SD (une table Premium convient
 * à la carte Pro comme à la LE). Vide : table non gérée, ou version autre que celle attendue.
 */
export function spikeMapsFor(script: string): SpikeMap[] {
  const low = script.toLowerCase();
  const has = (w: string) => low.includes(w.toLowerCase());
  const detected = SPIKE_MAPS.filter((m) => m.detect.length > 0 && m.detect.every(has) && !(m.detectNot ?? []).some(has));
  // UnSpike 1.1.0 s'arrête à la première carte reconnue dont la version ne convient pas.
  const out: SpikeMap[] = [];
  for (const map of detected) {
    if (!releaseMatches(script, map)) break;
    if (!out.some((m) => m.game === map.game)) out.push(map);
  }
  return out;
}

/** La carte de table d'un nom gardé avec les faits d'un script. */
export function spikeMap(stem: string): SpikeMap | undefined {
  return SPIKE_MAPS.find((m) => m.stem === stem);
}
