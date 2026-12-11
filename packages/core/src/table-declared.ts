// Version installée « déclarée » d'une table (11/12/2026, issue 19) : celle que le joueur ou son ancien menu
// (Popper : GAMEVER) dit avoir, plutôt que celle écrite dans le .vpx, que les auteurs oublient de changer
// (Sorcerer : le .vpx dit 4.0.1, c'est la 4.0.4). Gardée dans le .info (CyberPinball.installedVersion), elle passe
// avant la version du .vpx et avant celle d'une provenance plus ancienne qu'elle, pour comparer à VPS.

import { compareVersions } from './acquisition';
import { tableSourceOf } from './acquisition';
import type { TableInfoFile } from './tables';
import type { VpsTableFile } from './vps';

export interface DeclaredVersion {
  /** Numéro de version, lisible par compareVersions. */
  version?: string;
  /** Mise à jour du fichier chez VPS quand la version n'a pas de numéro comparable. */
  updatedAt?: number;
  /** Quand c'a été dit (ISO) : une provenance plus récente (nouvelle installation) l'emporte. */
  at: string;
  /** « popper » : lu dans le menu importé ; « player » : « J'ai cette version ». */
  by: 'popper' | 'player';
}

/** Un numéro de version que compareVersions sait comparer (« 4.0.4 », « v1.2 »), sinon rien. */
export function readableVersion(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const v = value.trim();
  if (!v || v.length > 40) return undefined;
  return compareVersions(v, v) === 0 ? v : undefined;
}

/** Identifiant d'un jeu VPS (« BunvWvh9 ») tel que Popper ou VPin Studio le gardent ; les nombres seuls (IPDB…) sont écartés. */
export function vpsIdOf(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const v = value.trim();
  return /^[A-Za-z0-9_-]{6,14}$/.test(v) && /[A-Za-z]/.test(v) ? v : undefined;
}

/** Ce qu'une ligne du menu (GAMEVER, WEBGameID, CUSTOM3) dit de la version et du jeu VPS. */
export function declaredFromMenu(version: unknown, ids: unknown[]): { version?: string; vpsId?: string } {
  const v = readableVersion(version);
  const id = ids.map(vpsIdOf).find(Boolean);
  return { ...(v ? { version: v } : {}), ...(id ? { vpsId: id } : {}) };
}

/** Ce que disent les entrées du menu pour une table : la première version et le premier jeu VPS trouvés. */
export function menuFacts(entries: readonly { version?: string; vpsId?: string }[]): { version?: string; vpsId?: string } {
  const version = entries.find((e) => e.version)?.version;
  const vpsId = entries.find((e) => e.vpsId)?.vpsId;
  return { ...(version ? { version } : {}), ...(vpsId ? { vpsId } : {}) };
}

/** La version déclarée d'une table, si elle compte encore : pas plus ancienne que la dernière installation depuis VPS. */
export function declaredVersionOf(info: TableInfoFile): DeclaredVersion | undefined {
  const raw = (info.CyberPinball as { installedVersion?: Partial<DeclaredVersion> } | undefined)?.installedVersion;
  if (!raw || typeof raw !== 'object' || typeof raw.at !== 'string') return undefined;
  const version = readableVersion(raw.version);
  const updatedAt = typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) ? raw.updatedAt : undefined;
  if (!version && updatedAt === undefined) return undefined;
  const source = tableSourceOf(info);
  if (source && !(Date.parse(raw.at) > Date.parse(source.installedAt))) return undefined;
  return { ...(version ? { version } : {}), ...(updatedAt !== undefined ? { updatedAt } : {}), at: raw.at, by: raw.by === 'player' ? 'player' : 'popper' };
}

export function setDeclaredVersion(info: TableInfoFile, declared: DeclaredVersion): TableInfoFile {
  const own = (info.CyberPinball && typeof info.CyberPinball === 'object' ? info.CyberPinball : {}) as Record<string, unknown>;
  return { ...info, CyberPinball: { ...own, installedVersion: declared } };
}

/** « J'ai cette version » : la table est à jour de ce fichier VPS ; une version plus récente la fera revenir dans la liste. */
export function markUpToDate(info: TableInfoFile, latest: Pick<VpsTableFile, 'version' | 'updatedAt'>, now = new Date()): TableInfoFile {
  const version = readableVersion(latest.version);
  return setDeclaredVersion(info, { ...(version ? { version } : {}), ...(latest.updatedAt !== undefined ? { updatedAt: latest.updatedAt } : {}), at: now.toISOString(), by: 'player' });
}

/** Import depuis un menu : la version qu'il notait, et le jeu VPS s'il en notait un (sans écraser celui du .info). */
export function withMenuFacts(info: TableInfoFile, facts: { version?: string; vpsId?: string }, now = new Date()): TableInfoFile {
  let next = info;
  if (facts.vpsId && !next.Info?.VPSId && !tableSourceOf(next)) next = { ...next, Info: { ...next.Info, VPSId: facts.vpsId } };
  if (facts.version && !declaredVersionOf(next)) next = setDeclaredVersion(next, { version: facts.version, at: now.toISOString(), by: 'popper' });
  return next;
}

/** Clé de la version déclarée, gardée avec la table reconnue : si elle change, la table est reconnue de nouveau. */
export function declaredKey(declared: DeclaredVersion | undefined): string {
  return declared ? `${declared.version ?? ''}@${declared.updatedAt ?? ''}` : '';
}
