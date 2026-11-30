// Plantages de VPX reconnus à leur lieu : le module et le décalage de l'instruction en faute.
//
// Rapports du 29 et du 30/11/2026 : deux plantages 0xC0000005 revenaient chez plusieurs joueurs et sur des bornes,
// toujours au même endroit des DLL de VPX 10.8.1-5436.
// - plugin-dmdutil64.dll+0x48A0 : le plugin DMDUtil lisait l'image d'une source DMD qui n'en avait pas encore
//   (PinMAME mis en pause par F1, écran apparu en cours de partie) ;
// - pinmame64.dll+0x1FE9E8 : l'accélération du son DCS de PinMAME (Attack et Revenge from Mars, Tales of the Arabian
//   Nights, Monster Bash…) lisait à quelque 8 Go de la mémoire du son.
// La série 15 du VPX corrigé répare les deux (packages/vpx-corrige). Le lieu se lit dans l'événement « Application
// Error » de Windows (windowsfault.ts), ou dans le crash.txt du VPX corrigé à partir de la série 15, qui nomme le
// module de chaque adresse (« Fault site: pinmame64.dll+0x1FE9E8 », puis la pile) ; celui de la 5436 officielle
// écrivait « <Unknown?> ».

import type { WindowsFault } from './windowsfault';

/** Une adresse rapportée à son module : « pinmame64.dll+0x1FE9E8 ». */
export interface VpxCrashSite {
  module: string;
  offset: number;
}

/** Un plantage connu, et la série du VPX corrigé qui le répare. */
export interface KnownVpxCrash {
  id: 'dmd-no-frame' | 'dcs-speedup';
  module: string;
  offset: number;
  fixedIn: number;
}

/** Les lieux connus, dans les DLL officielles de VPX 10.8.1-5436 (les DLL corrigées ont d'autres décalages). */
export const KNOWN_VPX_CRASHES: readonly KnownVpxCrash[] = [
  { id: 'dmd-no-frame', module: 'plugin-dmdutil64.dll', offset: 0x48a0, fixedIn: 15 },
  { id: 'dcs-speedup', module: 'pinmame64.dll', offset: 0x1fe9e8, fixedIn: 15 },
];

const SITE = /([\w.+-]+\.(?:dll|exe))\+0x([0-9a-f]+)/gi;

/**
 * Les adresses « module+0xdécalage » d'un crash.txt, dans l'ordre : d'abord le lieu de la faute (ligne
 * « Fault site: »), puis la pile. Vide pour un rapport qui ne nomme pas les modules (VPX officiel).
 */
export function vpxCrashSites(report: string): VpxCrashSite[] {
  const fault = /^Fault site:\s*([\w.+-]+\.(?:dll|exe))\+0x([0-9a-f]+)/im.exec(report);
  const sites: VpxCrashSite[] = fault ? [{ module: fault[1]!, offset: parseInt(fault[2]!, 16) }] : [];
  const rest = fault ? report.slice(fault.index + fault[0].length) : report;
  for (const m of rest.matchAll(SITE)) sites.push({ module: m[1]!, offset: parseInt(m[2]!, 16) });
  return sites;
}

/** Le nom du fichier seul, en minuscules (Windows peut donner un chemin). */
const baseName = (module: string) => module.split(/[\\/]/).pop()!.toLowerCase();

function knownAt(module: string, offset: number): KnownVpxCrash | undefined {
  return KNOWN_VPX_CRASHES.find((k) => k.module === baseName(module) && k.offset === offset);
}

/**
 * Le plantage connu qu'indique le lieu de la faute : d'après Windows, sinon d'après le crash.txt (son premier lieu,
 * celui de l'instruction en faute ; une adresse plus bas dans la pile ne suffit pas). undefined : rien de connu.
 */
export function knownVpxCrash(fault?: WindowsFault, report?: string): KnownVpxCrash | undefined {
  if (fault?.offset) {
    const offset = parseInt(fault.offset, 16);
    const known = Number.isFinite(offset) ? knownAt(fault.module, offset) : undefined;
    if (known) return known;
  }
  const first = report ? vpxCrashSites(report)[0] : undefined;
  return first ? knownAt(first.module, first.offset) : undefined;
}
