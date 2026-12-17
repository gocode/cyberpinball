// Catalogue des créateurs : ce qui va avec quelle table. Une création sans table (fronton, PuP-Pack, couleurs,
// sons, POV, médias…) nomme les tables qu'elle complète (WorkSheet.tables : un jeu VPS, et au besoin une
// version précise de sa table). Ici, l'ordre dans lequel la borne les propose, partout où elle choisit une
// partie (plan d'ajout d'une table, Parties du jeu, fiche d'une table) et, dans l'autre sens, les tables du
// joueur qui conviennent à une création.
//
// Ordre décidé le 16/12/2026 : même jeu et même version d'abord, puis les versions plus récentes de la table,
// puis les plus anciennes ; « Autre jeu » toujours en dernier, jamais d'office.

import { tableSourceOf } from './acquisition';
import type { CatalogIndex, CatalogWork } from './creator-catalog';
import { isTableKind, type WorkKind } from './creator-kinds';
import { workKinds, type WorkSheet, type WorkTarget } from './creator-work';
import { knownVpsId, type GamePart } from './gameparts';
import type { TableInfoFile } from './tables';
import type { VpsGame } from './vps';

/** Propositions montrées d'office ; « Voir tout » montre le reste. */
export const FIT_FIRST = 3;

/** « version » : va avec ta version ; « autre-version » : même jeu, version de la table non annoncée ; « autre-jeu » : fait pour un autre jeu. */
export type FitLevel = 'version' | 'autre-version' | 'autre-jeu';

/** Une table, telle que la borne la connaît : de quoi la reconnaître dans les tables que complète une création. */
export interface FitSubject {
  title: string;
  /** Jeu de la base VPS, quand il est connu. */
  vps?: string;
  /** Fichier de table de la base VPS dont elle vient (CyberPinball.source.vpsFileId). */
  vpsFile?: string;
  /** Numéro de version de la table. */
  version?: string;
  /** Le jeu de la base VPS : ses fichiers de table disent quelle version est la plus récente. */
  game?: Pick<VpsGame, 'id' | 'tableFiles'>;
}

export interface Fit {
  level: FitLevel;
  /** 0 : ta version ; 1 : une version plus récente de la table ; 2 : une plus ancienne ou inconnue ; 3 : un autre jeu. */
  rank: 0 | 1 | 2 | 3;
  /** La table de la fiche qui a fait le rapprochement. */
  target?: WorkTarget;
}

/** La partie du jeu (Parties du jeu) que range une catégorie de fichier ; undefined : aucune (une configuration DOF). */
export function gamePartOfKind(kind: WorkKind): GamePart | undefined {
  if (isTableKind(kind)) return 'table';
  if (kind === 'b2s' || kind === 'pup' || kind === 'altsound' || kind === 'altcolor' || kind === 'pov' || kind === 'music') return kind;
  if (kind === 'dof') return undefined;
  return 'media';
}

/** Ce que le .info d'une table dit de son jeu et de sa version chez VPS (de quoi la reconnaître dans les tables que complète une création). */
export function fitIdentityOf(info: TableInfoFile): Pick<FitSubject, 'vps' | 'vpsFile' | 'version'> {
  const source = tableSourceOf(info);
  const vps = knownVpsId(info);
  return { ...(vps ? { vps } : {}), ...(source ? { vpsFile: source.vpsFileId } : {}), ...(source?.version ? { version: source.version } : {}) };
}

const norm = (text: string): string => text.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

const stampOf = (game: FitSubject['game'], file: string | undefined): number | undefined => {
  const f = file ? game?.tableFiles?.find((x) => x.id === file) : undefined;
  return f ? (f.updatedAt ?? f.createdAt) : undefined;
};

/** La création complète une table (au lieu d'en apporter une) : seule celle-là est proposée comme « va avec ». */
export function isComplement(sheet: WorkSheet): boolean {
  return !sheet.parties.some((p) => isTableKind(p.sorte));
}

function rankOfTarget(x: WorkTarget, s: FitSubject): 0 | 1 | 2 | undefined {
  const sameGame = x.vps && s.vps ? x.vps === s.vps : norm(x.titre) === norm(s.title);
  if (!sameGame) return undefined;
  if (!x.vpsVersion || (s.vpsFile && x.vpsVersion === s.vpsFile)) return 0;
  if (x.version && s.version && norm(x.version) === norm(s.version)) return 0;
  const there = stampOf(s.game, x.vpsVersion);
  const here = stampOf(s.game, s.vpsFile);
  return there !== undefined && here !== undefined && there > here ? 1 : 2;
}

const LEVEL: Record<0 | 1 | 2 | 3, FitLevel> = { 0: 'version', 1: 'autre-version', 2: 'autre-version', 3: 'autre-jeu' };

/** Ce que vaut une création pour une table : la meilleure de ses tables compatibles, sinon « autre jeu ». undefined : elle apporte sa table. */
export function fitOf(sheet: WorkSheet, subject: FitSubject): Fit | undefined {
  if (!isComplement(sheet)) return undefined;
  // Un pack n'est proposé qu'aux tables dont il a le fichier : 300 roues ne s'offrent pas à toutes les autres tables.
  if (sheet.pack) return subject.vps && sheet.pack.jeux.includes(subject.vps) ? { level: 'version', rank: 0 } : undefined;
  let best: Fit = { level: 'autre-jeu', rank: 3 };
  for (const target of sheet.tables ?? []) {
    const rank = rankOfTarget(target, subject);
    if (rank !== undefined && rank < best.rank) best = { level: LEVEL[rank], rank, target };
  }
  return best;
}

export interface FitEntry {
  work: CatalogWork;
  creator: string;
  fit: Fit;
  /** Les catégories de la création qui répondent à la partie demandée (toutes, sans partie). */
  kinds: WorkKind[];
}

/**
 * Les créations de l'index qui peuvent compléter une table, la meilleure en premier. `part` : seulement celles qui
 * ont un fichier pour cette partie. Un index absent (PC non invité) ne propose rien.
 */
export function suggestionsFor(index: CatalogIndex | undefined, subject: FitSubject, part?: GamePart): FitEntry[] {
  if (!index || part === 'table' || part === 'rom' || part === 'ini') return [];
  const names = new Map(index.createurs.map((c) => [c.id, c.nom]));
  const found: FitEntry[] = [];
  for (const work of index.oeuvres) {
    const sheet = work.fiche;
    if (!sheet) continue;
    const fit = fitOf(sheet, subject);
    if (!fit) continue;
    const kinds = workKinds(sheet).filter((k) => (part ? gamePartOfKind(k) === part : gamePartOfKind(k) !== undefined));
    if (kinds.length) found.push({ work, creator: names.get(work.createur) ?? '', fit, kinds: [...new Set(kinds)] });
  }
  return found.sort((a, b) => a.fit.rank - b.fit.rank || a.work.titre.localeCompare(b.work.titre, undefined, { sensitivity: 'base' }));
}

/** Les propositions d'office (du même jeu, trois au plus) et ce que « Voir tout » montre en plus. */
export function firstSuggestions(entries: readonly FitEntry[]): { first: FitEntry[]; more: number } {
  const first = entries.filter((e) => e.fit.level !== 'autre-jeu').slice(0, FIT_FIRST);
  return { first, more: entries.length - first.length };
}

/** Les tables du joueur pour une création : celles qui lui conviennent d'abord (même version, plus récentes, plus anciennes), les autres jeux ensuite. */
export function rankTables<T extends FitSubject>(sheet: WorkSheet, tables: readonly T[]): { table: T; fit: Fit }[] {
  const ranked = tables.flatMap((table) => {
    const fit = fitOf(sheet, table);
    return fit ? [{ table, fit }] : [];
  });
  return ranked.sort((a, b) => a.fit.rank - b.fit.rank || a.table.title.localeCompare(b.table.title, undefined, { sensitivity: 'base' }));
}
