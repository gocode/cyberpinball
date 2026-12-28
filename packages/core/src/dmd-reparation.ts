// Réparer ce que la fiche « quel DMD utilise cette table » (dmd-utilise.ts) a trouvé et qui cache ou double le DMD.
//
// La fiche ne fait que proposer (DmdRepair) ; ce module écrit, et seulement ce qu'elle propose :
//  - une réparation est d'abord validée (fichier et clés connus, jamais un chemin ou une clé quelconque) ;
//  - rien n'est écrit si le fichier a changé depuis l'analyse (tableOption) ;
//  - ce qui va changer est calculé en entier avant la première écriture, l'ancien contenu est gardé dans le
//    journal (reparations-dmd.json) pour revenir en arrière, une écriture qui échoue remet tout comme avant ;
//  - après l'écriture, le fichier ou le registre est relu : « réparé » veut dire relu et conforme.
// Les lectures et écritures du poste (fichiers, registre de PinMAME) sont injectées : les tests n'en touchent aucune.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { writeFileAtomic } from './atomicwrite';
import { dmdTextSha1, type DmdFinding, type DmdRepair } from './dmd-utilise';
import { t } from './i18n';
import { IniDocument } from './ini';
import { validRomName } from './vpinspa-dmd';

/** Ce que les réparations lisent et écrivent sur le poste. */
export interface DmdRepairHost {
  /** Texte d'un fichier ; undefined s'il manque ou ne se lit pas. */
  readText(file: string): string | undefined;
  /** Écrit le fichier d'un coup (writeFileAtomic), le dossier créé au besoin. */
  writeText(file: string, text: string): void;
  /** Retire un fichier que la réparation avait créé. */
  removeFile(file: string): void;
  /** Valeur DWORD de HKCU\Software\Freeware\Visual PinMame\<rom>\<name> ; undefined si elle manque. */
  registryGet(rom: string, name: string): number | undefined;
  /** Écrit cette valeur DWORD (la clé de la ROM existe déjà : la fiche ne propose rien sinon). */
  registrySet(rom: string, name: string, value: number): void;
}

/** Une modification de fichier : le texte d'avant (null : le fichier n'existait pas) et celui d'après. */
export interface DmdFileChange {
  file: string;
  before: string | null;
  after: string;
}

/** Une modification du registre de PinMAME : la valeur d'avant (null : elle n'existait pas). */
export interface DmdRegistryChange {
  rom: string;
  name: string;
  before: number | null;
  after: number;
}

/** Ce qu'une réparation change, calculé sans rien écrire. */
export interface DmdRepairPlan {
  files: DmdFileChange[];
  registry: DmdRegistryChange[];
}

/** Ce qu'il faut pour revenir en arrière : l'ancien contenu et ce que la réparation a écrit. */
export interface DmdRepairUndo extends DmdRepairPlan {
  id: string;
  at: string;
  label: string;
}

export type DmdRepairOutcome =
  | {
      ok: true;
      /** Ce qui a changé ; vide : tout était déjà en ordre. */
      undo?: DmdRepairUndo;
      /** Relu après l'écriture et conforme. */
      verified: boolean;
      message: string;
    }
  | { ok: false; reason: 'invalid' | 'stale' | 'failed'; message: string };

// ---------------------------------------------------------------------------
// Ce qu'une réparation a le droit de viser

const INI_SECTIONS: Record<string, RegExp> = {
  ScoreView: /^ScoreView[A-Za-z0-9]+$/,
  DMD: /^Profile[1-7][A-Za-z]+$/,
  'Plugin.B2SLegacy': /^B2SHide(B2S)?DMD$/,
};
const REGISTRY_NAMES = new Set(['dmd_pos_x', 'dmd_pos_y', 'showwindmd']);
const XML_TAGS = new Set(['HideDMD', 'HideB2SDMD']);

const hasExt = (file: string, ext: string): boolean => path.isAbsolute(file) && file.toLowerCase().endsWith(ext);
const dword = (n: number): number => n >>> 0;

/** Vrai quand la réparation vise un réglage connu ; sinon rien ne s'écrit. */
export function validDmdRepair(action: DmdRepair): boolean {
  switch (action.type) {
    case 'iniRemove': {
      const keyRe = INI_SECTIONS[action.section];
      return hasExt(action.file, '.ini') && !!keyRe && action.keys.length > 0 && action.keys.every((k) => keyRe.test(k));
    }
    case 'registrySet': {
      const names = Object.entries(action.values);
      return validRomName(action.rom) && names.length > 0 && names.every(([name, value]) => REGISTRY_NAMES.has(name) && Number.isInteger(value));
    }
    case 'xmlSet':
      return hasExt(action.file, '.xml') && /^[\w.-]+$/.test(action.element) && XML_TAGS.has(action.tag) && ['0', '1', '2'].includes(action.value);
    case 'tableOption':
      return hasExt(action.file, '.ini') && typeof action.content === 'string' && action.content.length > 0 && /^[0-9a-f]{40}$/.test(action.baseSha1);
  }
}

// ---------------------------------------------------------------------------
// Le calcul

/** Ce que la réparation changerait ; 'invalid' si elle ne vise rien de connu, 'stale' si le .ini a changé depuis l'analyse. */
export function planDmdRepair(action: DmdRepair, host: Pick<DmdRepairHost, 'readText' | 'registryGet'>): DmdRepairPlan | 'invalid' | 'stale' {
  if (!validDmdRepair(action)) return 'invalid';
  const plan: DmdRepairPlan = { files: [], registry: [] };
  switch (action.type) {
    case 'iniRemove': {
      const before = host.readText(action.file);
      if (before === undefined) break;
      const doc = IniDocument.parse(before);
      let removed = false;
      for (const key of action.keys) removed = doc.remove(action.section, key) || removed;
      if (removed) plan.files.push({ file: action.file, before, after: doc.toString() });
      break;
    }
    case 'registrySet':
      for (const [name, value] of Object.entries(action.values)) {
        const current = host.registryGet(action.rom, name);
        if (current === undefined || dword(current) !== dword(value)) plan.registry.push({ rom: action.rom, name, before: current ?? null, after: value });
      }
      break;
    case 'xmlSet': {
      const before = host.readText(action.file);
      if (before === undefined) break;
      const escaped = action.element.replace(/[.]/g, '\\.');
      const block = new RegExp(`(<${escaped}>)([\\s\\S]*?)(</${escaped}>)`, 'i').exec(before);
      if (!block) break;
      const tag = new RegExp(`(<${action.tag}>\\s*)\\d(\\s*</${action.tag}>)`, 'i');
      if (!tag.test(block[2]!)) break;
      const inner = block[2]!.replace(tag, `$1${action.value}$2`);
      if (inner === block[2]) break;
      plan.files.push({ file: action.file, before, after: before.slice(0, block.index) + block[1] + inner + block[3] + before.slice(block.index + block[0].length) });
      break;
    }
    case 'tableOption': {
      const before = host.readText(action.file);
      if (dmdTextSha1(before) !== action.baseSha1) return 'stale';
      if (before !== action.content) plan.files.push({ file: action.file, before: before ?? null, after: action.content });
      break;
    }
  }
  return plan;
}

// ---------------------------------------------------------------------------
// L'écriture, la relecture, le retour en arrière

function restore(done: { files: DmdFileChange[]; registry: DmdRegistryChange[] }, host: DmdRepairHost): void {
  for (const c of [...done.files].reverse()) {
    try {
      if (c.before === null) host.removeFile(c.file);
      else host.writeText(c.file, c.before);
    } catch {
      /* au mieux : l'erreur d'origine est celle qu'on rend */
    }
  }
  for (const c of [...done.registry].reverse()) {
    if (c.before === null) continue;
    try {
      host.registrySet(c.rom, c.name, c.before);
    } catch {
      /* idem */
    }
  }
}

function relireOk(plan: DmdRepairPlan, host: DmdRepairHost): boolean {
  return plan.files.every((c) => host.readText(c.file) === c.after) && plan.registry.every((c) => { const v = host.registryGet(c.rom, c.name); return v !== undefined && dword(v) === dword(c.after); });
}

/**
 * Écrit la réparation. Rien n'est écrit si elle ne vise rien de connu ou si le fichier a changé depuis l'analyse.
 * Une écriture qui échoue remet ce qui était déjà écrit comme avant. `label` est le libellé du constat (journal).
 */
export function applyDmdRepair(action: DmdRepair, label: string, host: DmdRepairHost, now: Date = new Date()): DmdRepairOutcome {
  const plan = planDmdRepair(action, host);
  if (plan === 'invalid') return { ok: false, reason: 'invalid', message: t('Cette réparation ne vise pas un réglage connu : rien n’est écrit.') };
  if (plan === 'stale') {
    const file = action.type === 'tableOption' ? path.basename(action.file) : '';
    return { ok: false, reason: 'stale', message: t('{file} a changé depuis l’analyse : refais l’analyse de la table avant de réparer.', { file }) };
  }
  if (!plan.files.length && !plan.registry.length) return { ok: true, verified: true, message: t('Déjà en ordre : rien à changer.') };

  const done: DmdRepairPlan = { files: [], registry: [] };
  try {
    for (const c of plan.files) {
      host.writeText(c.file, c.after);
      done.files.push(c);
    }
    for (const c of plan.registry) {
      host.registrySet(c.rom, c.name, c.after);
      done.registry.push(c);
    }
  } catch (error) {
    restore(done, host);
    return { ok: false, reason: 'failed', message: t('Écriture impossible ({detail}) : tout est remis comme avant.', { detail: (error as Error).message }) };
  }
  const verified = relireOk(plan, host);
  const undo: DmdRepairUndo = { id: `${now.getTime().toString(36)}-${Math.random().toString(36).slice(2, 7)}`, at: now.toISOString(), label, files: plan.files, registry: plan.registry };
  return { ok: true, undo, verified, message: verified ? t('Réparé : {label}.', { label }) : t('Écrit, mais la relecture ne donne pas ce qui était attendu : {label}.', { label }) };
}

/** Ce qu'un retour en arrière a remis, et ce qu'il a laissé. */
export interface DmdUndoResult {
  restored: number;
  /** Changé depuis la réparation (par toi ou par VPX) : laissé tel quel. */
  kept: string[];
  /** Valeur de registre qui n'existait pas avant : un registre ne se vide pas d'ici. */
  notRestored: string[];
}

/** Remet l'état d'avant une réparation, sauf ce qui a changé depuis. */
export function undoDmdRepair(undo: DmdRepairUndo, host: DmdRepairHost): DmdUndoResult {
  const result: DmdUndoResult = { restored: 0, kept: [], notRestored: [] };
  for (const c of undo.files) {
    if (host.readText(c.file) !== c.after) {
      result.kept.push(path.basename(c.file));
      continue;
    }
    if (c.before === null) host.removeFile(c.file);
    else host.writeText(c.file, c.before);
    result.restored++;
  }
  for (const c of undo.registry) {
    const current = host.registryGet(c.rom, c.name);
    if (current === undefined || dword(current) !== dword(c.after)) {
      result.kept.push(`${c.rom}\\${c.name}`);
      continue;
    }
    if (c.before === null) {
      result.notRestored.push(`${c.rom}\\${c.name}`);
      continue;
    }
    host.registrySet(c.rom, c.name, c.before);
    result.restored++;
  }
  return result;
}

// ---------------------------------------------------------------------------
// Toutes les réparations d'une fiche

/** Ordre d'écriture : l'option de table réécrit le .ini en entier, avant que les retraits de clés n'en changent l'empreinte. */
const order = (finding: DmdFinding): number => (finding.repair?.action.type === 'tableOption' ? 0 : 1);

export interface DmdRepairRun {
  finding: DmdFinding;
  outcome: DmdRepairOutcome;
}

/**
 * Applique les réparations des constats qui cachent ou doublent le DMD, l'une après l'autre. Les constats
 * « info » (rien ne change à l'écran) ne sont réparés qu'avec `includeInfo`. Une réparation refusée n'arrête pas les autres.
 */
export function applyDmdRepairs(findings: readonly DmdFinding[], host: DmdRepairHost, opts: { includeInfo?: boolean; now?: Date } = {}): DmdRepairRun[] {
  const wanted = findings.filter((f) => f.repair && (opts.includeInfo || f.severity !== 'info')).sort((a, b) => order(a) - order(b));
  return wanted.map((finding) => ({ finding, outcome: applyDmdRepair(finding.repair!.action, finding.repair!.label, host, opts.now) }));
}

// ---------------------------------------------------------------------------
// Le journal (<données>\reparations-dmd.json)

export const DMD_REPAIR_JOURNAL = 'reparations-dmd.json';
const JOURNAL_MAX = 30;

export interface DmdRepairJournal {
  version: 1;
  entries: DmdRepairUndo[];
}

const isEntry = (e: unknown): e is DmdRepairUndo => {
  const x = e as Partial<DmdRepairUndo> | null;
  return !!x && typeof x.id === 'string' && typeof x.at === 'string' && typeof x.label === 'string' && Array.isArray(x.files) && Array.isArray(x.registry);
};

/** Lit le journal ; absent ou illisible : vide. */
export function readDmdRepairJournal(dataDir: string): DmdRepairJournal {
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(dataDir, DMD_REPAIR_JOURNAL), 'utf8')) as Partial<DmdRepairJournal>;
    if (raw.version !== 1 || !Array.isArray(raw.entries)) return { version: 1, entries: [] };
    return { version: 1, entries: raw.entries.filter(isEntry) };
  } catch {
    return { version: 1, entries: [] };
  }
}

/** Ajoute une réparation au journal (les plus anciennes sortent au-delà de trente). */
export function recordDmdRepair(dataDir: string, undo: DmdRepairUndo): void {
  const journal = readDmdRepairJournal(dataDir);
  journal.entries = [...journal.entries, undo].slice(-JOURNAL_MAX);
  writeFileAtomic(path.join(dataDir, DMD_REPAIR_JOURNAL), JSON.stringify(journal, null, 2) + '\n');
}

/** Retire une entrée du journal (après un retour en arrière). */
export function forgetDmdRepair(dataDir: string, id: string): void {
  const journal = readDmdRepairJournal(dataDir);
  journal.entries = journal.entries.filter((e) => e.id !== id);
  writeFileAtomic(path.join(dataDir, DMD_REPAIR_JOURNAL), JSON.stringify(journal, null, 2) + '\n');
}

/** Répare, puis range ce qu'il faut pour revenir en arrière dans le journal. */
export function repairDmdAndRecord(action: DmdRepair, label: string, host: DmdRepairHost, dataDir: string, now?: Date): DmdRepairOutcome {
  const outcome = applyDmdRepair(action, label, host, now);
  if (outcome.ok && outcome.undo) recordDmdRepair(dataDir, outcome.undo);
  return outcome;
}

/** Revient en arrière sur une entrée du journal ; undefined si elle n'y est plus. */
export function undoDmdRepairById(dataDir: string, id: string, host: DmdRepairHost): DmdUndoResult | undefined {
  const entry = readDmdRepairJournal(dataDir).entries.find((e) => e.id === id);
  if (!entry) return undefined;
  const result = undoDmdRepair(entry, host);
  forgetDmdRepair(dataDir, id);
  return result;
}
