// Pré-réglage de VPX par table (packages/core/src/vpxtablequality.ts, 14/12/2026) : le choix de chaque table, rangé dans
// qualite-vpx-tables.json, appliqué au lancement par un INI à part (l'INI de la borne n'est jamais changé pour une table),
// et le mode Auto appris par table. Choisi sur la fiche de la table, dans les réglages en partie (pour la partie suivante)
// et dans Menu système > Ma borne > Émulateurs > VPX > Pré-réglages > Par table.

import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  adaptTableQuality,
  autoReference,
  generalQualityLevel,
  IniDocument,
  initialQuality,
  isQualityLevel,
  machineKey,
  QUALITY_AUTO,
  QUALITY_KEYS,
  readTextIfExists,
  resolveTableQuality,
  separateIniCarryBack,
  t,
  TABLE_QUALITY_CHOICES,
  tn,
  tableAutoStart,
  tableFollowsAuto,
  tableQualityIniText,
  writeFileAtomic,
  type QualityGame,
  type QualityLevel,
  type QualityState,
  type TableAutoState,
  type TableEntry,
  type TableQualityChoice,
  type TableQualityEntry,
  type TableQualityPlan,
} from '@cyberpinball/core';
import type { Action, Built } from './library';
import { effectiveQualityState, gameMeasure, qualityHelp, qualityLabel, qualityMachine, qualitySummary, readQualityState, tableIniOverridesQuality, writeQualityState } from './qualite-vpx';
import { writeIniSettings } from './vr';

export function tableQualityFile(dataDir: string): string {
  return path.join(dataDir, 'qualite-vpx-tables.json');
}

const isRecord = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);

/** Une entrée incohérente est ignorée (la table suit la borne) : jamais une référence douteuse pour une partie. */
function validatedEntry(raw: unknown): TableQualityEntry | undefined {
  if (!isRecord(raw)) return undefined;
  const entry: TableQualityEntry = {};
  if (raw.choice !== undefined) {
    if (raw.choice !== 'auto' && raw.choice !== 'custom' && !isQualityLevel(raw.choice)) return undefined;
    entry.choice = raw.choice;
  }
  if (raw.auto !== undefined) {
    const a = raw.auto;
    if (!isRecord(a) || !isQualityLevel(a.level) || typeof a.machine !== 'string' || !a.machine.trim()) return entry.choice ? entry : undefined;
    if ((a.ceiling !== undefined && !isQualityLevel(a.ceiling)) || (a.trial !== undefined && typeof a.trial !== 'boolean')) return entry.choice ? entry : undefined;
    const games: QualityGame[] = [];
    if (Array.isArray(a.games)) {
      for (const g of a.games) {
        if (!isRecord(g) || typeof g.at !== 'string' || !Number.isFinite(Date.parse(g.at)) || !isQualityLevel(g.level) || typeof g.load !== 'number' || !Number.isFinite(g.load) || g.load < 0 || typeof g.frames !== 'number' || !Number.isSafeInteger(g.frames) || g.frames <= 0) continue;
        games.push({ at: g.at, level: g.level, load: g.load, frames: g.frames });
      }
    }
    const auto: TableAutoState = {
      level: a.level,
      machine: a.machine,
      ...(isQualityLevel(a.ceiling) && { ceiling: a.ceiling }),
      ...(a.trial === true && { trial: true }),
      ...(games.length && { games: games.slice(-QUALITY_AUTO.keep) }),
    };
    entry.auto = auto;
  }
  return entry.choice || entry.auto ? entry : undefined;
}

/** Les tables qui ont un choix ou un mode Auto appris, par identifiant de table. */
export function readTableQualities(dataDir: string): Record<string, TableQualityEntry> {
  const result = Object.create(null) as Record<string, TableQualityEntry>;
  try {
    const raw: unknown = JSON.parse(fs.readFileSync(tableQualityFile(dataDir), 'utf8'));
    if (!isRecord(raw) || !isRecord(raw.tables)) return result;
    for (const [id, value] of Object.entries(raw.tables)) {
      const entry = validatedEntry(value);
      if (entry && id.trim()) result[id] = entry;
    }
  } catch {
    // Absent ou illisible : chaque table suit la borne.
  }
  return result;
}

function writeTableEntry(dataDir: string, tableId: string, entry: TableQualityEntry | undefined): void {
  const tables = readTableQualities(dataDir);
  if (entry && (entry.choice || entry.auto)) tables[tableId] = entry;
  else delete tables[tableId];
  fs.mkdirSync(dataDir, { recursive: true });
  writeFileAtomic(tableQualityFile(dataDir), `${JSON.stringify({ tables }, null, 2)}\n`);
}

/** Le choix de la table : « Comme la borne » sans choix retenu. */
export function tableQualityChoice(dataDir: string, tableId: string): TableQualityChoice {
  return readTableQualities(dataDir)[tableId]?.choice ?? 'general';
}

/** Retient le choix de la table, pour ses prochains lancements ; le mode Auto appris reste, pour un retour à Auto. */
export function chooseTableQuality(dataDir: string, tableId: string, choice: TableQualityChoice): void {
  const entry = readTableQualities(dataDir)[tableId];
  const { choice: _old, ...rest } = entry ?? {};
  writeTableEntry(dataDir, tableId, choice === 'general' ? rest : { ...rest, choice });
  console.log(`Pré-réglage de VPX (${tableId}) : ${choice === 'general' ? 'comme la borne' : choice} pour cette table.`); // i18n-ignore : journal
}

interface MachineFacts {
  key: string;
  /** Départ du mode Auto d'après la machine (Performance ou Équilibré). */
  start: QualityLevel;
}

function machineFacts(dataDir: string): MachineFacts {
  const machine = qualityMachine(dataDir);
  return { key: machineKey(machine), start: initialQuality(machine).level };
}

/** Le mode de la borne en Auto sur cette machine : celui de l'INI, sinon le départ d'après la machine. */
function referenceLevel(general: QualityState | undefined, m: MachineFacts): QualityLevel {
  return general?.choice === 'auto' && general.level && general.machine === m.key ? general.level : m.start;
}

/** Le plan d'une partie de la table, d'après le choix de la borne en vigueur dans `iniPath`. */
export function planTableQuality(dataDir: string, iniPath: string, tableId: string): TableQualityPlan {
  const general = effectiveQualityState(dataDir, iniPath);
  const entry = readTableQualities(dataDir)[tableId];
  if (!entry?.choice && general.choice !== 'auto') return { kind: 'general', separate: false };
  const m = machineFacts(dataDir);
  return resolveTableQuality(general, entry, m.key, referenceLevel(general, m));
}

/** Le texte d'INI d'une partie de la table, à partir de celui de la borne (`text`). */
export function tableQualityText(dataDir: string, iniPath: string, plan: TableQualityPlan, text: string): string {
  const general = readQualityState(dataDir, iniPath);
  const own = general?.customSettings ?? Object.fromEntries(QUALITY_KEYS.map((key) => [key, IniDocument.parse(text).get('Player', key) ?? null]));
  return tableQualityIniText(text, plan, own, general?.choice === 'custom' ? undefined : general?.written);
}

/** Les mots du journal pour un plan. */
export function planWords(plan: TableQualityPlan): string {
  return plan.kind === 'level' ? `${plan.level}${plan.auto ? ' (Auto, appris pour cette table)' : ''}` : plan.kind === 'custom' ? 'réglages du joueur' : 'comme la borne'; // i18n-ignore : journal
}

/** INI à part d'une partie : où il est, ce que VPX a reçu, et l'INI de la borne où reviennent ses changements. */
export interface TableQualityIni {
  ini: string;
  base: string;
  launched: string;
  plan: TableQualityPlan;
}

/**
 * Avant une partie sur les écrans : un INI à part si la table a un mode différent de celui de la borne (sinon undefined,
 * la partie lit l'INI de la borne). `launched` est relu juste avant le lancement (noteTableQualityLaunched), après les
 * autres préparations écrites dans cet INI.
 */
export function prepareTableQualityIni(dataDir: string, iniPath: string, table: TableEntry, plan = planTableQuality(dataDir, iniPath, table.id)): TableQualityIni | undefined {
  if (!plan.separate) return undefined;
  const ini = path.join(dataDir, 'partie-vpx', 'VPinballX.ini');
  const text = tableQualityText(dataDir, iniPath, plan, readTextIfExists(iniPath));
  fs.mkdirSync(path.dirname(ini), { recursive: true });
  writeFileAtomic(ini, text);
  console.log(`Pré-réglage de VPX (${table.id}) : ${planWords(plan)} pour cette partie (INI à part : ${ini}).`); // i18n-ignore : journal
  return { ini, base: iniPath, launched: text, plan };
}

/** Juste avant le lancement : l'INI tel que VPX le reçoit (touches, lunettes 3D écrites après la préparation). */
export function noteTableQualityLaunched(r: TableQualityIni): void {
  r.launched = readTextIfExists(r.ini);
}

/** Après la partie : ce que VPX a changé dans l'INI à part (réglages en partie) revient dans celui de la borne. */
export function finishTableQualityIni(r: TableQualityIni, table: TableEntry): void {
  try {
    const settings = separateIniCarryBack(r.launched, readTextIfExists(r.ini));
    if (!settings.length) return;
    writeIniSettings(r.base, settings);
    console.log(`Pré-réglage de VPX (${table.id}) : ${settings.length} réglage(s) changé(s) dans VPX pendant la partie, repris dans l'INI de la borne (${settings.map((s) => `${s.section}.${s.key}`).join(', ')}).`); // i18n-ignore : journal
  } catch (error) {
    console.log(`Pré-réglage de VPX (${table.id}) : réglages de la partie pas repris (${(error as Error).message}).`); // i18n-ignore : journal
  }
}

/** Une copie de l'INI déjà faite pour la partie (double d'une partie entre amis) : le mode de la table y est écrit. */
export function applyTableQualityTo(dataDir: string, iniPath: string, table: TableEntry, copy: string): TableQualityPlan | undefined {
  const plan = planTableQuality(dataDir, iniPath, table.id);
  if (!plan.separate) return undefined;
  writeFileAtomic(copy, tableQualityText(dataDir, iniPath, plan, readTextIfExists(copy)));
  console.log(`Pré-réglage de VPX (${table.id}) : ${planWords(plan)} dans l'INI de la partie (${copy}).`); // i18n-ignore : journal
  return plan;
}

/** Le pré-réglage joué par la table (constat « La table rame ») : « custom » pour une surcharge de son .ini ou les réglages du joueur. */
export function playedTableQuality(dataDir: string, iniPath: string, tableId: string, tableFile: string): QualityLevel | 'custom' | undefined {
  if (tableIniOverridesQuality(tableFile)) return 'custom';
  const plan = planTableQuality(dataDir, iniPath, tableId);
  if (plan.kind === 'level') return plan.level;
  if (plan.kind === 'custom') return 'custom';
  const general = readQualityState(dataDir, iniPath);
  return general ? (generalQualityLevel(general) ?? 'custom') : undefined;
}

/**
 * Après une partie sur les écrans : le mode Auto apprend pour cette table seule (si elle le suit), puis le mode de la
 * borne devient celui de la plupart des tables. Rend une ligne pour le journal.
 */
export function tableQualityAfterGame(dataDir: string, lines: readonly string[], iniPath: string, tableId: string, tableFile: string): string | undefined {
  // Une surcharge du .ini de la table masque le mode : son bilan ne peut pas servir à l'apprentissage.
  if (tableIniOverridesQuality(tableFile)) return undefined;
  const general = effectiveQualityState(dataDir, iniPath);
  const tables = readTableQualities(dataDir);
  const entry = tables[tableId];
  if (!tableFollowsAuto(general, entry)) return undefined;
  const measure = gameMeasure(lines);
  if (!measure) return undefined;
  const m = machineFacts(dataDir);
  const reference = referenceLevel(general, m);
  const { entry: next, change } = adaptTableQuality(entry, measure.stats, m.key, tableAutoStart(reference, m.start), new Date(), measure.canRaise);
  if (next === entry) return undefined;
  writeTableEntry(dataDir, tableId, next);
  tables[tableId] = next;
  const notes: string[] = [];
  if (change) notes.push(`${change.from} → ${change.to} pour cette table à la partie suivante, ${change.why}`); // i18n-ignore : journal
  else if (next.auto) notes.push(`${next.auto.level} pour cette table, carte graphique à ${Math.round((next.auto.games?.at(-1)?.load ?? 0) * 100)} % du temps disponible par image`); // i18n-ignore : journal
  // Le mode de la borne suit la plupart des tables : c'est le départ d'une nouvelle table, et l'INI de la borne le porte.
  if (general.choice === 'auto') {
    const level = autoReference(Object.values(tables), m.key, reference);
    if (level !== general.level || general.machine !== m.key) {
      const saved = readQualityState(dataDir, iniPath) ?? general;
      writeQualityState(dataDir, iniPath, { ...saved, level, machine: m.key });
      notes.push(`la borne passe en ${level}, le mode de la plupart des tables`); // i18n-ignore : journal
    }
  }
  return `Pré-réglage de VPX (Auto, ${tableId}) : ${notes.join(' ; ')}.`; // i18n-ignore : journal
}

/** Le choix de la table, en une ligne : « Comme la borne · Équilibré », « Léger », « Auto · actuellement Léger ». */
export function tableQualitySummary(dataDir: string, iniPath: string, tableId: string): string {
  const choice = tableQualityChoice(dataDir, tableId);
  const plan = planTableQuality(dataDir, iniPath, tableId);
  if (choice === 'general') {
    const borne = qualitySummary(dataDir, iniPath);
    // La borne en Auto : la table a pu apprendre un autre mode que celui de la borne.
    return plan.kind === 'level' && plan.auto && plan.separate ? t('Comme la borne (Auto) · {mode} pour cette table', { mode: qualityLabel(plan.level) }) : t('Comme la borne · {mode}', { mode: borne });
  }
  if (choice === 'auto') return plan.kind === 'level' ? t('Auto · actuellement {mode}', { mode: qualityLabel(plan.level) }) : t('Auto');
  return qualityLabel(choice);
}

/** Le libellé d'un choix de table. */
export function tableChoiceLabel(choice: TableQualityChoice): string {
  if (choice === 'general') return t('Comme la borne');
  if (choice === 'auto') return t('Auto pour cette table');
  return qualityLabel(choice);
}

/** Le mot court d'un choix dans les réglages en partie. */
export function tableChoiceWord(choice: TableQualityChoice): string {
  return choice === 'general' ? t('Comme la borne') : qualityLabel(choice);
}

/** Le choix suivant dans les réglages en partie (les flippers font le tour de la liste). */
export function nextTableChoice(choice: TableQualityChoice): TableQualityChoice {
  const i = TABLE_QUALITY_CHOICES.indexOf(choice);
  return TABLE_QUALITY_CHOICES[(i + 1) % TABLE_QUALITY_CHOICES.length]!;
}

export interface TableQualityMenuHost {
  /** `kept` : ce que l'écran lit du disque, lu à son ouverture et gardé tant qu'il reste affiché (pas à chaque bouton). */
  library: { openCustom(build: () => Built, at?: number): void; kept<T>(key: string, read: () => T): T };
  dataDir(): string;
  /** VPinballX.ini de la configuration active. */
  iniPath(): string;
  /** Les tables de la roue (page « Par table »). */
  tables(): readonly TableEntry[];
}

const CHOICE_ICONS: Record<TableQualityChoice, Action['icon']> = { general: 'cabinet', auto: 'auto', leger: 'pulse', performance: 'rocket', equilibre: 'gauge', qualite: 'eye', ultra: 'sparkle', custom: 'sliders' };

export function createTableQualityMenu(host: TableQualityMenuHost): {
  /** La liste des choix pour une table ; « Retour » ramène à `back`. */
  open(table: TableEntry, back: () => void, at?: number): void;
  /** Ce que dit la ligne de la fiche. */
  detail(table: TableEntry): string;
  /** Le mode qui sera joué (« Léger ») : le détail de « Jouer » sur la fiche ; undefined : inconnu. */
  mode(table: TableEntry): string | undefined;
  /** Menu système > Ma borne > Émulateurs > VPX > Pré-réglages > Par table ; « Retour » ramène à `back`. */
  openByTable(back: () => void, at?: number): void;
  /** Ce que dit la ligne « Par table ». */
  byTableDetail(): string;
} {
  function open(table: TableEntry, back: () => void, at = 0): void {
    const build = (): Built => {
      const dataDir = host.dataDir();
      const ini = host.iniPath();
      const { choice, plan, machine, general } = host.library.kept(`pre-reglage-vpx:${table.id}`, () => {
        const learned = readTableQualities(dataDir)[table.id]?.auto;
        return {
          choice: tableQualityChoice(dataDir, table.id),
          plan: planTableQuality(dataDir, ini, table.id),
          machine: learned && learned.machine === machineFacts(dataDir).key ? learned.level : undefined,
          general: qualitySummary(dataDir, ini),
        };
      });
      const pick = (c: TableQualityChoice, i: number) => () => {
        chooseTableQuality(dataDir, table.id, c);
        open(table, back, i);
      };
      const detailOf = (c: TableQualityChoice): string => {
        switch (c) {
          case 'general':
            return t('Le choix de Ma borne > Émulateurs > VPX > Pré-réglages, comme les autres tables : {mode}', { mode: general });
          case 'auto':
            return [t('Ajusté d’après les parties de cette table seule : plus léger si la carte graphique sature, plus beau quand elle a de la marge.'), ...(machine ? [t('Actuellement : {mode}', { mode: qualityLabel(machine) })] : [])].join(' · ');
          case 'custom':
            return t('Tes propres réglages (Réglages de VPX, et Réglages de cette table) : aucun pré-réglage pour cette table.');
          default:
            return qualityHelp(c);
        }
      };
      const actions: Action[] = TABLE_QUALITY_CHOICES.map((c, i) => ({
        label: tableChoiceLabel(c),
        detail: detailOf(c),
        icon: CHOICE_ICONS[c],
        key: `quality-${c}`,
        activeChoice: choice === c ? t('Choix actuel') : undefined,
        tone: choice === c ? ('ok' as const) : undefined,
        run: pick(c, i),
      }));
      actions.push({ label: t('Retour'), icon: 'back', run: back });
      const now = plan.kind === 'level' ? qualityLabel(plan.level) : plan.kind === 'custom' ? qualityLabel('custom') : general;
      return {
        heading: t('Pré-réglage de VPX'),
        subheading: table.title || table.id,
        icon: 'gauge',
        lead: t('Le mode de VPX pour cette table seule ; les autres tables gardent le choix de la borne. Il s’applique à chaque lancement de la table (à la partie suivante si elle est en cours). Prochaine partie : {mode}.', { mode: now }),
        sections: [],
        actions,
        back,
      };
    };
    host.library.openCustom(build, at);
  }

  /** Les tables à montrer dans « Par table » : celles qui ont un choix, ou un mode Auto différent de la borne. */
  function listed(): { table: TableEntry; summary: string }[] {
    const dataDir = host.dataDir();
    const ini = host.iniPath();
    const entries = readTableQualities(dataDir);
    const out: { table: TableEntry; summary: string }[] = [];
    for (const table of host.tables()) {
      const entry = entries[table.id];
      if (!entry) continue;
      if (!entry.choice && !planTableQuality(dataDir, ini, table.id).separate) continue;
      out.push({ table, summary: tableQualitySummary(dataDir, ini, table.id) });
    }
    return out.sort((a, b) => (a.table.title || a.table.id).localeCompare(b.table.title || b.table.id));
  }

  function openByTable(back: () => void, at = 0): void {
    const build = (): Built => {
      const rows = host.library.kept('pre-reglage-vpx:par-table', listed);
      const actions: Action[] = rows.map((r, i) => ({
        label: r.table.title || r.table.id,
        detail: r.summary,
        key: `table-${r.table.id}`,
        opens: false, // une ligne par table : on indexe les réglages, pas les données
        run: () => open(r.table, () => openByTable(back, i)),
      }));
      actions.push({ label: t('Retour'), icon: 'back', run: back });
      return {
        heading: t('Par table'),
        icon: 'list',
        lead: rows.length
          ? t('Les tables qui ne suivent pas le pré-réglage de la borne : un mode choisi pour elles, ou appris par le mode Auto. Choisis-en une pour la changer.')
          : t('Toutes les tables suivent le pré-réglage de la borne. Un mode pour une table seule se choisit sur sa fiche (Pré-réglage de VPX), ou dans les réglages en partie.'),
        sections: [],
        actions,
        back,
      };
    };
    host.library.openCustom(build, at);
  }

  return {
    open,
    detail: (table) => host.library.kept(`pre-reglage-vpx:resume:${table.id}`, () => tableQualitySummary(host.dataDir(), host.iniPath(), table.id)),
    mode: (table) =>
      host.library.kept(`pre-reglage-vpx:mode:${table.id}`, () => {
        const level = playedTableQuality(host.dataDir(), host.iniPath(), table.id, table.file);
        return level && qualityLabel(level);
      }),
    openByTable,
    byTableDetail: () => {
      const n = host.library.kept('pre-reglage-vpx:par-table', listed).length;
      return n ? tn(n, '{n} table avec son propre mode', '{n} tables avec leur propre mode', { n }) : t('Toutes les tables suivent la borne');
    },
  };
}
