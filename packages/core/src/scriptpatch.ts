// Script de table adapté par Cyber Pinball. VPX 10.8.1 joue un .vbs nommé comme la
// table, posé à côté d'elle, à la place du script écrit dans la table
// (PinTable::LoadScriptOverride, pintable.cpp l. 2199-2209 au commit af26b2d93 ; le
// journal le dit : « Loading script: <fichier> »). Quand le script coupe un PuP-Pack
// pourtant bien installé (« usePUP = False »), Cyber Pinball écrit ce .vbs : le script
// d'origine octet pour octet, sauf la valeur de chaque interrupteur (le pack, et la PuP-DMD
// quand l'option du pack occupe la fenêtre du DMD), plus une dernière ligne
// de commentaire qui dit d'où il vient (en fin de fichier : les numéros de ligne des
// erreurs de script ne bougent pas). Quand le script ne lance jamais le pack, et que la
// table ne joue pas de ROM (pupLoaderNeeded), le .vbs le lance lui-même (addPupLoader). Quand le
// pack attend des images d'un DMD que dessine FlexDMD (PupCapture), le .vbs les reconnaît et lui
// envoie ses déclencheurs (pupcapture.ts, addCaptureWatch). Quand le script fait ce que le core.vbs
// actuel refuse (vpmInit appelé deux fois), le .vbs le corrige (scriptcompat.ts).
// Le médecin le reconnaît, le refait quand la table est mise à jour, et un .vbs venu
// d'ailleurs reste signalé comme avant.

import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import { addCaptureWatch, captureBlock, type PupCapture } from './pupcapture';
import { applyCompatFixes, COMPAT_VERSION, compatFixesApplicable, compatFixesFound, type CompatFix } from './scriptcompat';
import { addPupLoader, enablePupSwitch, pupLoaderNeeded, pupScriptFacts, pupSwitchesToEnable, repointPupName, usesPinmameCode, type PupLoader, type PupSwitch } from './puppack';
import { scriptCode } from './vbscript';
import { addFlexPrewarm, flexDmdVariable, type FlexPrewarm } from './flexprewarm';

/** Début de la dernière ligne d'un script adapté par Cyber Pinball. */
export const SCRIPT_PATCH_MARK = "' CyberPinball-script ";

export interface ScriptPatch {
  /** Empreinte (SHA-1) du script écrit dans la table, d'où le .vbs est tiré. */
  from: string;
  /** Interrupteurs allumés. */
  switches: PupSwitch[];
  /** Lancement du pack ajouté, quand le script ne le fait pas. */
  loader?: PupLoader;
  /** Reconnaissance des images du DMD ajoutée (déclencheurs PupCapture d'une table FlexDMD). */
  capture?: PupCapture;
  /** Correctifs pour le core.vbs actuel (scriptcompat.ts). */
  compat?: CompatFix[];
  /** Version du texte de ces correctifs (COMPAT_VERSION) ; absente : 1. */
  compatVersion?: number;
  /** Images du DMD que FlexDMD charge pendant le chargement de la table (flexprewarm.ts). */
  prewarm?: FlexPrewarm;
}

/** Reconnaissance à poser : ses réglages et ses lignes (captureWatchLines, ou celles d'un .vbs déjà écrit). */
export interface CaptureBlock {
  settings: PupCapture;
  lines: string[];
}

/** Empreinte d'un script lu en latin1 (un caractère par octet). */
export function scriptHash(script: string): string {
  return createHash('sha1').update(Buffer.from(script, 'latin1')).digest('hex');
}

/**
 * Le .vbs que VPX joue : le script d'origine, interrupteurs allumés, lancement du pack ajouté
 * s'il le faut, reconnaissance des images du DMD s'il le faut, correctifs pour le core.vbs
 * actuel s'il le faut, et la ligne de Cyber Pinball. undefined si un interrupteur n'est plus à
 * sa place, si le minuteur où brancher la reconnaissance n'est plus dans le script, ou si un
 * correctif ne trouve plus sa place.
 */
export function buildScriptPatch(original: string, switches: PupSwitch[], loader?: PupLoader, capture?: CaptureBlock, compat: CompatFix[] = [], prewarm?: FlexPrewarm): string | undefined {
  let text: string | undefined = original;
  for (const sw of switches) {
    text = text === undefined ? undefined : enablePupSwitch(text, sw);
  }
  if (text === undefined) return undefined;
  // A pack name replaced in the script (loader.replaces): undefined when the name is no longer there.
  if (loader) text = loader.replaces !== undefined ? repointPupName(text, loader.replaces, loader.pack) : addPupLoader(text, loader);
  if (text === undefined) return undefined;
  if (capture) text = addCaptureWatch(text, capture.settings.timer, capture.lines);
  if (text !== undefined && compat.length) text = applyCompatFixes(text, compat);
  if (text !== undefined && prewarm) text = addFlexPrewarm(text, prewarm);
  if (text === undefined) return undefined;
  const eol = /\r\n/.test(original) ? '\r\n' : '\n';
  const patch: ScriptPatch = {
    from: scriptHash(original),
    switches,
    ...(loader ? { loader } : {}),
    ...(capture ? { capture: capture.settings } : {}),
    ...(compat.length ? { compat, compatVersion: COMPAT_VERSION } : {}),
    ...(prewarm ? { prewarm } : {}),
  };
  return `${text}${/\r?\n$/.test(text) ? '' : eol}${SCRIPT_PATCH_MARK}${JSON.stringify(patch)}${eol}`;
}

/** Ce que dit la dernière ligne d'un .vbs écrit par Cyber Pinball ; undefined pour un autre .vbs. */
export function readScriptPatch(vbs: string): ScriptPatch | undefined {
  const last = vbs.trimEnd().split(/\r?\n/).at(-1) ?? '';
  if (!last.startsWith(SCRIPT_PATCH_MARK)) return undefined;
  try {
    const patch = JSON.parse(last.slice(SCRIPT_PATCH_MARK.length)) as ScriptPatch;
    return typeof patch.from === 'string' && Array.isArray(patch.switches) ? patch : undefined;
  } catch {
    return undefined;
  }
}

export type ScriptPatchState =
  /** Écrit par Cyber Pinball d'après le script actuel de la table. */
  | { kind: 'ours'; patch: ScriptPatch }
  /**
   * Écrit d'après le script d'une version précédente de la table : VPX joue l'ancien
   * script avec la nouvelle table. `content` : le .vbs refait d'après le nouveau script ;
   * absent si le nouveau script lance déjà le pack (le .vbs n'a plus lieu d'être).
   * `older` : même script de table, mais correctifs écrits par une version précédente de
   * Cyber Pinball (compatVersion) ; `content` les écrit tels qu'aujourd'hui.
   */
  | { kind: 'stale'; patch: ScriptPatch; content?: string; older?: true }
  /** Un .vbs venu d'ailleurs (auteur, extraction), ou modifié à la main depuis. */
  | { kind: 'foreign' };

/**
 * État d'un .vbs posé à côté d'une table. `embedded` : le script écrit dans la table
 * (readVpxScript) ; inconnu (table protégée, illisible), le .vbs marqué est cru sur parole.
 */
export function scriptPatchState(vbs: string, embedded: string | undefined): ScriptPatchState {
  const patch = readScriptPatch(vbs);
  if (!patch) return { kind: 'foreign' };
  if (embedded === undefined) return { kind: 'ours', patch };
  const sameScript = scriptHash(embedded) === patch.from;
  if (sameScript && buildScriptPatch(embedded, patch.switches, patch.loader, ownCapture(vbs, patch), patch.compat, patch.prewarm) === vbs) return { kind: 'ours', patch };
  // Correctifs écrits par une version précédente de Cyber Pinball : le texte refait n'est plus le même, sans que
  // personne ait touché au .vbs. Il est refait comme pour une table mise à jour (dernière ligne marquée, même script).
  const older = sameScript && !!patch.compat?.length && (patch.compatVersion ?? 1) < COMPAT_VERSION;
  if (sameScript && !older) return { kind: 'foreign' };
  // Refait avec les mêmes sortes d'interrupteurs : la PuP-DMD seulement si l'ancien l'allumait ;
  // le lancement du pack, tant que le nouveau script ne le fait pas lui-même.
  const code = scriptCode(embedded);
  const switches = pupSwitchesToEnable(code, patch.switches.some((s) => s.kind === 'dmd'));
  const newFacts = { usesPinmame: usesPinmameCode(code), roms: [], pup: pupScriptFacts(code) };
  // A pack started by a Sub of ours stays while the new script does not start one; a replaced name, while the new script still has it first.
  // An empty name (replaces ""), while the new script still leaves one empty.
  const stillReplaced = (replaces: string) => (replaces === '' ? newFacts.pup?.emptyName === true : newFacts.pup?.packNames[0]?.toLowerCase() === replaces.toLowerCase());
  const loader = patch.loader && (patch.loader.replaces !== undefined ? stillReplaced(patch.loader.replaces) : pupLoaderNeeded(newFacts)) ? patch.loader : undefined;
  // La reconnaissance est gardée si le nouveau script a encore son minuteur ; sinon le médecin
  // la refera, ou dira pourquoi il ne le peut plus (pupCaptureUnseen).
  const capture = ownCapture(vbs, patch);
  // Les correctifs pour le core.vbs, tant que le nouveau script s'y prête ; s'il en réclame un
  // autre, le médecin l'ajoute (scriptCoreCompat). Refaits par une version plus récente, ils comprennent d'office ceux
  // qu'elle a appris à repérer depuis (le .vbs est réécrit une seule fois, avant la partie).
  const compat = compatFixesApplicable([...(patch.compat ?? []), ...(older ? compatFixesFound(code) : [])], code);
  // Le chargement d'avance, tant que le nouveau script lance encore le même FlexDMD ; sinon le médecin le refait.
  const prewarm = patch.prewarm && flexDmdVariable(code) === patch.prewarm.variable ? patch.prewarm : undefined;
  const kept = capture ? buildScriptPatch(embedded, switches, loader, capture, compat, prewarm) : undefined;
  const content = kept ?? (switches.length || loader || compat.length || prewarm ? buildScriptPatch(embedded, switches, loader, undefined, compat, prewarm) : undefined);
  const why = older ? { older: true as const } : {};
  return content ? { kind: 'stale', patch, content, ...why } : { kind: 'stale', patch, ...why };
}

/** Le bloc de reconnaissance d'un .vbs de Cyber Pinball, tel quel, quand sa dernière ligne en annonce un. */
export function ownCapture(vbs: string, patch: ScriptPatch): CaptureBlock | undefined {
  if (!patch.capture) return undefined;
  const block = captureBlock(vbs);
  return block ? { settings: patch.capture, lines: block.lines } : undefined;
}

/** Ce que dit la dernière ligne d'un fichier .vbs écrit par Cyber Pinball ; undefined pour un autre fichier. */
export function readScriptPatchFile(file: string): ScriptPatch | undefined {
  try {
    return readScriptPatch(fs.readFileSync(file, 'latin1'));
  } catch {
    return undefined;
  }
}

/** Le fichier est un .vbs écrit par Cyber Pinball (dernière ligne marquée). */
export function isScriptPatchFile(file: string): boolean {
  return readScriptPatchFile(file) !== undefined;
}
