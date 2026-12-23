// Les restrictions d'un profil Enfant, choisies par le maître (Communauté > Profils de la borne).
//
// Le contrôle parental (parental.ts) protège des tables par un PIN, pour toute la borne. Ici, c'est
// par profil et à l'envers : une liste blanche. Une table qui n'y est pas est absente de la roue, de la
// recherche et des médias ; seul le PIN du profil principal l'ouvre, « pour cette fois » (jusqu'au changement de
// joueur). Un Enfant n'a jamais de PIN à lui, ne publie aucun score en ligne et n'ouvre jamais le Menu
// système. Le mode invité garde ses limites d'avant (réseau, juke-box et applications fermés).
//
// Pur, sans Electron : l'application (app/src/profile-child.ts) ne fait que demander.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { writeFileAtomic } from './atomicwrite';
import { PARENTAL_TIMEOUTS, parentalTableKey } from './parental';
import { profileFile } from './profiles';
import { t } from './i18n';

export const CHILD_FILE = 'restrictions-enfant.json';

export const CHILD_NETWORKS = ['none', 'friends', 'full'] as const;
export type ChildNetwork = (typeof CHILD_NETWORKS)[number];

/** Ce qu'un Enfant peut ouvrir, hors tables : le réglage du maître décide de chacun. */
export type ChildFeature = 'friends' | 'rooms' | 'jukebox' | 'youtube' | 'edge';

export interface ChildSettings {
  /** Tables permises, une à une (clé de dossier, comme parental.ts). */
  tables: string[];
  /** Collections permises : toutes leurs tables, y compris celles qui s'y ajoutent plus tard. */
  collections: string[];
  /** Après tant de minutes sans rien toucher, le PIN du profil principal donné « pour cette fois » ne vaut plus. */
  idleMinutes: number;
  network: ChildNetwork;
  jukebox: boolean;
  /** YouTube dans le Juke-box (sans effet si le Juke-box est fermé). */
  youtube: boolean;
  /** Applications : Edge, YouTube et les autres. */
  edge: boolean;
  /**
   * Éteindre la borne depuis « Éteindre ou quitter » (une confirmation reste demandée). Jamais quitter Cyber Pinball,
   * ni le bureau, ni redémarrer : l'Enfant n'obtient que l'arrêt (guest-exits.ts). Fermé par défaut.
   */
  shutdown: boolean;
}

export const DEFAULT_CHILD_SETTINGS: Readonly<ChildSettings> = {
  tables: [],
  collections: [],
  idleMinutes: 5,
  network: 'none',
  jukebox: false,
  youtube: false,
  edge: false,
  shutdown: false,
};

const lower = (id: string): string => id.replaceAll('\\', '/').toLowerCase();
const idList = (raw: unknown): string[] =>
  Array.isArray(raw) ? [...new Set(raw.filter((item): item is string => typeof item === 'string' && item.length > 0 && item.length < 1000).map(lower))] : [];

/** Réglages lus d'un fichier : tout ce qui est faux ou absent prend la valeur la plus fermée. */
export function normalizeChildSettings(raw: unknown): ChildSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const base = DEFAULT_CHILD_SETTINGS;
  return {
    tables: idList(r.tables),
    collections: idList(r.collections),
    idleMinutes: PARENTAL_TIMEOUTS.find((n) => n === r.idleMinutes) ?? base.idleMinutes,
    network: CHILD_NETWORKS.find((n) => n === r.network) ?? base.network,
    jukebox: r.jukebox === true,
    youtube: r.jukebox === true && r.youtube === true,
    edge: r.edge === true,
    shutdown: r.shutdown === true,
  };
}

export function loadChildSettings(dataDir: string, profileId: string): ChildSettings {
  try {
    const raw = JSON.parse(fs.readFileSync(profileFile(dataDir, profileId, CHILD_FILE), 'utf8').replace(new RegExp(`^${String.fromCharCode(0xfeff)}`), '')) as unknown;
    return normalizeChildSettings(raw);
  } catch {
    return normalizeChildSettings(undefined);
  }
}

export function saveChildSettings(dataDir: string, profileId: string, settings: ChildSettings): void {
  const file = profileFile(dataDir, profileId, CHILD_FILE);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  writeFileAtomic(file, JSON.stringify({ version: 1, ...normalizeChildSettings(settings) }, null, 2) + '\n');
}

type Group = { id: string; tables: readonly { id: string }[] };

/** Cette table est dans la liste blanche : posée une à une, ou membre d'une collection permise. */
export function childTableAllowed(settings: ChildSettings, tableId: string, groups: readonly Group[]): boolean {
  const key = parentalTableKey(tableId);
  if (settings.tables.includes(lower(tableId)) || settings.tables.includes(key)) return true;
  if (!settings.collections.length) return false;
  return groups.some((group) => settings.collections.includes(lower(group.id)) && group.tables.some((entry) => parentalTableKey(entry.id) === key));
}

/** Ce que le réglage laisse ouvrir ; `once` : le PIN du profil principal a été donné pour cette fois. */
export function childFeatureOpen(settings: ChildSettings, feature: ChildFeature, once: boolean): boolean {
  if (once) return true;
  switch (feature) {
    case 'friends':
      return settings.network !== 'none';
    case 'rooms':
      return settings.network === 'full';
    case 'jukebox':
      return settings.jukebox;
    case 'youtube':
      return settings.jukebox && settings.youtube;
    case 'edge':
      return settings.edge;
  }
}

/** La raison, dite à l'enfant, d'une fonction fermée ; `by` : qui a choisi, ou « le maître ». */
export function childRefusalReason(settings: ChildSettings, feature: ChildFeature | 'system', by: string): string {
  switch (feature) {
    case 'system':
      return t('Le Menu système est toujours fermé pour un profil Enfant. {by} peut tout régler.', { by });
    case 'friends':
    case 'rooms':
      return settings.network === 'none'
        ? t('{by} a choisi « Réseau : aucun » pour ton profil. Les amis, les salons et les classements en ligne sont fermés.', { by })
        : t('{by} a choisi « Réseau : amis seulement » pour ton profil. Tes amis restent là ; les salons et les joueurs que tu ne connais pas sont fermés.', { by });
    case 'jukebox':
      return t('{by} a fermé le Juke-box pour ton profil.', { by });
    case 'youtube':
      return t('{by} a fermé YouTube dans le Juke-box pour ton profil.', { by });
    case 'edge':
      return t('{by} a fermé les applications pour ton profil.', { by });
  }
}

/** Ce qui reste ouvert à l'enfant, en clair : montré sous la raison d'un refus. */
export function childStillOpen(settings: ChildSettings): string[] {
  return [
    t('Les tables permises'),
    ...(settings.network !== 'none' ? [t('Mes amis')] : []),
    ...(settings.network === 'full' ? [t('Les salons et les classements en ligne')] : []),
    ...(settings.jukebox ? [t('Le Juke-box')] : []),
    ...(settings.jukebox && settings.youtube ? [t('YouTube dans le Juke-box')] : []),
    ...(settings.edge ? [t('Les applications')] : []),
    ...(settings.shutdown ? [t('Éteindre la borne')] : []),
  ];
}
