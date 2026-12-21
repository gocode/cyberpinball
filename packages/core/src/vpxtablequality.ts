// Pré-réglage de VPX par table (14/12/2026) : une table lourde (Last Action Hero sur un playfield 4K)
// peut garder son propre mode (Auto, Léger… Ultra, Personnalisé), sans toucher au choix général des autres tables.
//
// Décisions du 14/12/2026 :
// - le choix se fait sur la fiche de la table, dans les réglages en partie (pour la partie suivante) et dans Menu système >
//   Ma borne > Émulateurs > VPX > Pré-réglages > Par table ;
// - il s'applique par un INI à part, le temps de la partie : l'INI de la borne n'est jamais changé pour une table, et ce
//   que le joueur change dans VPX pendant la partie y revient ensuite (comme pour l'enregistrement d'une partie) ;
// - le mode Auto apprend par table : une table qui sature descend seule, pour elle seule (jusqu'à Léger), et peut
//   remonter à l'essai ; le mode de la borne est celui de la plupart des tables (le départ d'une table encore jamais jouée) ;
// - le constat « La table rame » propose de fixer un mode plus léger pour cette table seule.
//
// Ce module est la logique pure (sans fichiers) ; l'application la range et l'applique (app/src/qualite-vpx-table.ts).

import { IniDocument } from './ini';
import {
  adaptQuality,
  QUALITY_KEYS,
  QUALITY_LEVELS,
  qualitySettings,
  qualityValuesEqual,
  type GpuFrameStats,
  type QualityChoice,
  type QualityGame,
  type QualityLevel,
  type QualityState,
} from './vpxquality';

/** Le choix d'une table : « Comme la borne » (`general`, le défaut), ou l'un des choix généraux. */
export type TableQualityChoice = 'general' | QualityChoice;

/** Les choix proposés pour une table, dans l'ordre des listes. */
export const TABLE_QUALITY_CHOICES: readonly TableQualityChoice[] = ['general', 'auto', ...QUALITY_LEVELS, 'custom'];

/** Ce que le mode Auto a appris d'une table, sur une machine (carte graphique et playfield, machineKey). */
export interface TableAutoState {
  level: QualityLevel;
  machine: string;
  /** Plus haut mode tenu par cette table sur cette machine (après un essai raté). */
  ceiling?: QualityLevel;
  /** Le mode vient d'être monté (ou la table commence au-dessus du départ de la machine) : à l'essai. */
  trial?: boolean;
  games?: QualityGame[];
}

/** Ce qui est retenu pour une table (qualite-vpx-tables.json). */
export interface TableQualityEntry {
  /** Choix du joueur pour cette table ; absent : comme la borne. */
  choice?: Exclude<TableQualityChoice, 'general'>;
  /** Mode Auto appris pour cette table (gardé même quand le joueur fixe un mode : il le retrouve en revenant à Auto). */
  auto?: TableAutoState;
}

/**
 * Ce que joue une partie de cette table : `general` (l'INI de la borne tel quel), un mode (`auto` : appris par le mode
 * Auto pour cette table), ou les réglages personnels du joueur (`custom`). `separate` : différent de ce que l'INI de la
 * borne porte, la partie a besoin d'un INI à part.
 */
export type TableQualityPlan = ({ kind: 'general' } | { kind: 'level'; level: QualityLevel; auto: boolean } | { kind: 'custom' }) & { separate: boolean };

export const isQualityLevel = (value: unknown): value is QualityLevel => typeof value === 'string' && (QUALITY_LEVELS as readonly string[]).includes(value);
const rank = (level: QualityLevel): number => QUALITY_LEVELS.indexOf(level);

/** Le mode que l'INI de la borne porte d'après son état : le mode fixe, celui du mode Auto, ou rien (Personnalisé). */
export function generalQualityLevel(general: QualityState | undefined): QualityLevel | undefined {
  if (!general) return undefined;
  if (general.choice === 'auto') return general.level;
  return isQualityLevel(general.choice) ? general.choice : undefined;
}

/** La table suit-elle le mode Auto (son choix, ou celui de la borne quand elle n'en a pas) ? */
export function tableFollowsAuto(general: QualityState | undefined, entry: TableQualityEntry | undefined): boolean {
  return entry?.choice === 'auto' || (entry?.choice === undefined && general?.choice === 'auto');
}

/**
 * Le plan d'une partie de cette table. `start` : le mode d'une table que le mode Auto n'a pas encore vue sur cette
 * machine (le mode de la borne en Auto, sinon le départ d'après la machine).
 */
export function resolveTableQuality(general: QualityState | undefined, entry: TableQualityEntry | undefined, machine: string, start: QualityLevel): TableQualityPlan {
  const choice = entry?.choice;
  const ini = generalQualityLevel(general);
  const level = (level: QualityLevel, auto: boolean): TableQualityPlan => ({ kind: 'level', level, auto, separate: level !== ini });
  if (isQualityLevel(choice)) return level(choice, false);
  if (choice === 'custom') return { kind: 'custom', separate: general !== undefined && general.choice !== 'custom' };
  if (tableFollowsAuto(general, entry)) return level(entry?.auto?.machine === machine ? entry.auto.level : start, true);
  return { kind: 'general', separate: false };
}

/**
 * Le texte de l'INI à part d'une partie : celui de la borne, avec les clés du mode de la table (`level`) ou les valeurs
 * personnelles du joueur (`custom`). Une clé gérée que le mode de la table n'écrit pas (MaxTexDimension hors de Léger),
 * encore à la valeur qu'un pré-réglage de la borne y a mise (`written`), reprend la valeur personnelle (`own`), ou
 * disparaît s'il n'en avait pas : défaut de VPX. Les autres réglages restent ceux de la borne.
 */
export function tableQualityIniText(text: string, plan: TableQualityPlan, own: Readonly<Record<string, string | null>>, written: Readonly<Record<string, string>> | undefined): string {
  if (plan.kind === 'general') return text;
  const doc = IniDocument.parse(text);
  const managed = new Map(plan.kind === 'level' ? qualitySettings(plan.level).map((s) => [s.key, s.value] as const) : []);
  for (const key of QUALITY_KEYS) {
    const want = managed.get(key);
    if (want !== undefined) {
      doc.set('Player', key, want);
      continue;
    }
    const value = own[key];
    const fromPreset = written?.[key] !== undefined && qualityValuesEqual(doc.get('Player', key), written[key]);
    if (plan.kind === 'custom' && value !== undefined) {
      if (value === null) doc.remove('Player', key);
      else doc.set('Player', key, value);
    } else if (fromPreset) {
      if (value === null || value === undefined) doc.remove('Player', key);
      else doc.set('Player', key, value);
    }
  }
  return doc.toString();
}

/**
 * Le mode Auto après une partie de cette table : celui de la table s'ajuste seul (adaptQuality), jamais celui des autres.
 * Rend l'entrée mise à jour et le changement (undefined : pas de changement, ou partie qui ne compte pas).
 */
export function adaptTableQuality(
  entry: TableQualityEntry | undefined,
  stats: GpuFrameStats | undefined,
  machine: string,
  start: { level: QualityLevel; trial?: boolean },
  now = new Date(),
  canRaise = true,
): { entry: TableQualityEntry; change?: { from: QualityLevel; to: QualityLevel; why: string } } {
  const known = entry?.auto?.machine === machine ? entry.auto : undefined;
  const auto: TableAutoState = known ?? { level: start.level, machine, ...(start.trial && { trial: true }) };
  const before: QualityState = { choice: 'auto', level: auto.level, ...(auto.ceiling && { ceiling: auto.ceiling }), ...(auto.trial && { trial: true }), games: auto.games ?? [] };
  const { state, change } = adaptQuality(before, stats, now, canRaise);
  // Partie qui ne compte pas (trop courte, sans bilan) : rien d'appris, l'entrée reste telle quelle.
  if (state === before) return { entry: entry ?? {} };
  const next: TableAutoState = {
    level: state.level!,
    machine,
    ...(state.ceiling && { ceiling: state.ceiling }),
    ...(state.trial && { trial: true }),
    ...(state.games?.length && { games: state.games }),
  };
  return { entry: { ...entry, auto: next }, ...(change && { change }) };
}

/** Tables apprises qu'il faut au moins pour que le mode de la borne suive leur majorité. */
export const AUTO_REFERENCE_MIN_TABLES = 3;

/**
 * Le mode de la borne en Auto : celui de plus de la moitié des tables apprises sur cette machine qui suivent la borne,
 * dès qu'il y en a AUTO_REFERENCE_MIN_TABLES ; sinon le mode actuel (`current`). Une table lourde seule ne fait donc
 * pas descendre la borne. C'est le départ d'une table encore jamais jouée, et ce que l'INI de la borne porte : la
 * plupart des tables se jouent alors sans INI à part.
 */
export function autoReference(entries: Iterable<TableQualityEntry>, machine: string, current: QualityLevel): QualityLevel {
  const counts = new Map<QualityLevel, number>();
  let total = 0;
  for (const entry of entries) {
    if (entry.auto?.machine !== machine || entry.choice !== undefined) continue;
    counts.set(entry.auto.level, (counts.get(entry.auto.level) ?? 0) + 1);
    total++;
  }
  if (total < AUTO_REFERENCE_MIN_TABLES) return current;
  for (const level of QUALITY_LEVELS) if ((counts.get(level) ?? 0) * 2 > total) return level;
  return current;
}

/** Le mode d'une table qui arrive en Auto : le mode de la borne, à l'essai s'il est au-dessus du départ de la machine. */
export function tableAutoStart(reference: QualityLevel, machineStart: QualityLevel): { level: QualityLevel; trial?: boolean } {
  return rank(reference) > rank(machineStart) ? { level: reference, trial: true } : { level: reference };
}

/**
 * Après une partie jouée avec l'INI à part : les réglages que VPX y a changés (`after` contre `launched`, l'INI qu'il a
 * reçu), à reporter dans l'INI de la borne. Une valeur réécrite par VPX sous une autre forme (0.75 et 0.750000) n'est pas
 * un changement : sans cela, le mode de la table passerait dans l'INI de la borne.
 */
export function separateIniCarryBack(launched: string, after: string): { section: string; key: string; value: string }[] {
  if (!after.trim()) return [];
  const before = IniDocument.parse(launched);
  const out: { section: string; key: string; value: string }[] = [];
  for (const e of IniDocument.parse(after).entries()) {
    const was = before.get(e.section, e.key);
    if (was === e.value || qualityValuesEqual(was, e.value) || (was === undefined && !e.value.trim())) continue;
    out.push({ section: e.section, key: e.key, value: e.value });
  }
  return out;
}

/**
 * Le mode plus léger que le constat « La table rame » propose pour cette table seule, d'après le mode joué : Performance
 * depuis Équilibré et au-dessus, Léger depuis Performance ou des réglages du joueur ; rien en Léger.
 */
export function lighterTableLevel(played: QualityLevel | 'custom' | undefined): QualityLevel | undefined {
  if (played === 'leger') return undefined;
  if (played === 'equilibre' || played === 'qualite' || played === 'ultra') return 'performance';
  return 'leger';
}
