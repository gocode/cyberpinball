// Profils des joueurs d'une borne : qui existe, et où sont les fichiers de chacun.
//
// Sans profils.json, la borne a un seul profil, le principal (type « maître ») : ses fichiers sont là
// où ils ont toujours été, à la racine du dossier des données, et rien n'est écrit tant qu'aucun
// second profil n'est créé. Un profil ajouté vit sous <données>\profils\<id>\, avec la même
// arborescence. Ce qui est à la borne (data-files.ts, portée « machine ») ne bouge jamais.
//
// Les profils sont allumés pour tous. CYBERPINBALL_PROFILS=0 les éteint (essais, secours) : il n'y a alors que le
// profil principal, et les dossiers des autres restent en place, sans être lus.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { writeFileAtomic } from './atomicwrite';
import { dataEntryOf, MENU_MEDIA_SCOPES } from './data-files';
import { forgetCachedFile, readFileCached } from './filecache';
import { loadMenuMediaSettings, menuMediaSettingsFile, normalizeMenuMediaSettings, saveMenuMediaSettings, type MenuMediaSettings } from './mediaview';

export const PROFILE_TYPES = ['maitre', 'adulte', 'enfant', 'invite'] as const;
export type ProfileType = (typeof PROFILE_TYPES)[number];

/** Un joueur de la borne. Les noms des champs sont ceux de profils.json. */
export interface PlayerProfile {
  id: string;
  nom: string;
  type: ProfileType;
  avatar?: string;
  initiales?: string;
  /** PIN facultatif d'un adulte (profile-admin.ts) ; jamais montré aux écrans. */
  pin?: ProfilePin;
  /** Les PIN faux à la suite, gardés d'un démarrage à l'autre (profile-admin.ts). */
  essais?: PinTries;
  creeLe: string;
  /** Date à laquelle le profil a reçu sa propre identité en ligne (profile-online.ts) ; absent : jamais mis en ligne. Le principal est en ligne d'office. */
  enLigne?: string;
  /** Mis hors ligne après coup : le réseau est coupé, mais la clé, les amis et le niveau sont gardés pour le remettre en ligne (profile-online.ts). */
  horsLigne?: true;
  /** Ce que le profil principal a réglé pour ce profil (profile-rights.ts, profilePermits) ; absent : les défauts de son type. */
  autorise?: Partial<Record<ProfilePermission, boolean>>;
}

/** Ce qu'un profil créé peut faire de lui-même : se mettre en ligne ou hors ligne, changer son nom et son portrait, choisir son PIN. */
export const PROFILE_PERMISSIONS = ['enLigne', 'identite', 'pin'] as const;
export type ProfilePermission = (typeof PROFILE_PERMISSIONS)[number];

export interface PinTries {
  echecs: number;
  /** Instant (Date.now) avant lequel aucun essai n'est vérifié ; 0 : tout de suite. */
  jusqua: number;
}

export interface ProfilePin {
  sel: string;
  hache: string;
}

/** Les choix de la borne sur ses profils, gardés avec leur liste. */
export interface ProfilesChoice {
  /** Le dernier profil choisi : celui du démarrage suivant. */
  dernier: string;
  /** Après le mode attente, redemander « Qui joue ? » au lieu de garder le dernier joueur. */
  redemander: boolean;
  /** Les autres profils (sans le principal) peuvent créer un profil, toujours de type Enfant. Non par défaut. */
  creationLibre: boolean;
}

export const MAIN_PROFILE_ID = 'principal';
export const PROFILES_FILE = 'profils.json';
export const PROFILES_DIR = 'profils';
export const PROFILES_ENV = 'CYBERPINBALL_PROFILS';

/** Allumés, sauf CYBERPINBALL_PROFILS=0 : un seul profil, le principal, et aucun changement possible. */
export function profilesEnabled(env: Readonly<Record<string, string | undefined>> = process.env): boolean {
  return env[PROFILES_ENV]?.trim() !== '0';
}

const BOM = new RegExp(`^${String.fromCharCode(0xfeff)}`);

const mainProfile = (): PlayerProfile => ({ id: MAIN_PROFILE_ID, nom: '', type: 'maitre', creeLe: '' });

/** Un identifiant sert de nom de dossier : minuscules, chiffres et tirets seulement. */
export function isProfileId(id: unknown): id is string {
  return typeof id === 'string' && /^[a-z0-9][a-z0-9-]{0,39}$/.test(id);
}

function isPin(v: unknown): v is ProfilePin {
  const p = v as Partial<ProfilePin> | null | undefined;
  return typeof p?.sel === 'string' && /^[0-9a-f]{32}$/.test(p.sel) && typeof p.hache === 'string' && /^[0-9a-f]{64}$/.test(p.hache);
}

function triesOf(v: unknown): PinTries | undefined {
  const r = v as Partial<PinTries> | null | undefined;
  if (!Number.isInteger(r?.echecs) || !(r!.echecs! > 0) || !Number.isFinite(r!.jusqua)) return undefined;
  return { echecs: r!.echecs!, jusqua: r!.jusqua! };
}

/** Les autorisations lues : seulement les booléens connus ; aucune : absent (les défauts du type). */
function permitsOf(raw: unknown): PlayerProfile['autorise'] {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: Partial<Record<ProfilePermission, boolean>> = {};
  for (const key of PROFILE_PERMISSIONS) if (typeof (raw as Record<string, unknown>)[key] === 'boolean') out[key] = (raw as Record<string, boolean>)[key];
  return Object.keys(out).length ? out : undefined;
}

function profileOf(raw: unknown): PlayerProfile | undefined {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  if (!isProfileId(r.id)) return undefined;
  const main = r.id === MAIN_PROFILE_ID;
  // Un seul maître, le principal : un type inconnu donne un adulte, jamais un second maître.
  const type = main ? 'maitre' : (PROFILE_TYPES.find((t) => t === r.type && t !== 'maitre') ?? 'adulte');
  return {
    id: r.id,
    nom: typeof r.nom === 'string' ? r.nom : '',
    type,
    ...(typeof r.avatar === 'string' ? { avatar: r.avatar } : {}),
    ...(typeof r.initiales === 'string' ? { initiales: r.initiales } : {}),
    ...(type !== 'enfant' && isPin(r.pin) ? { pin: { sel: r.pin.sel, hache: r.pin.hache } } : {}),
    ...(triesOf(r.essais) ? { essais: triesOf(r.essais) } : {}),
    creeLe: typeof r.creeLe === 'string' ? r.creeLe : '',
    ...(!main && permitsOf(r.autorise) ? { autorise: permitsOf(r.autorise) } : {}),
    ...(!main && typeof r.enLigne === 'string' && r.enLigne ? { enLigne: r.enLigne, ...(r.horsLigne === true ? { horsLigne: true as const } : {}) } : {}),
  };
}

const profilesListFile = (dataDir: string) => path.join(dataDir, PROFILES_FILE);

/** Délai de grâce de la lecture : `othersMayCreate` l'interroge à chaque carte et chaque requête de la roue (banc de fluidité, 13/12/2026 : 8 s de statSync). */
const PROFILES_FILE_TTL_MS = 500;

/** Relu seulement quand le fichier change (filecache.ts) : la roue le lit à chaque carte, et chaque ouverture passe par l'antivirus. */
function readProfilesFile(dataDir: string): Record<string, unknown> {
  try {
    return (
      readFileCached(profilesListFile(dataDir), (text) => {
        const raw = JSON.parse(text.replace(BOM, '')) as unknown;
        return raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
      }, PROFILES_FILE_TTL_MS) ?? {}
    );
  } catch {
    return {};
  }
}

function writeProfilesFile(dataDir: string, profiles: readonly PlayerProfile[], choice: ProfilesChoice): void {
  fs.mkdirSync(dataDir, { recursive: true });
  writeFileAtomic(profilesListFile(dataDir), JSON.stringify({ version: 1, ...choice, profils: profiles }, null, 2) + '\n');
  forgetCachedFile(profilesListFile(dataDir));
}

/** Le dernier profil choisi (le principal s'il n'existe plus) et l'option du mode attente. */
export function loadProfilesChoice(dataDir: string): ProfilesChoice {
  const raw = readProfilesFile(dataDir);
  const known = loadPlayerProfiles(dataDir).some((p) => p.id === raw.dernier);
  return { dernier: known ? (raw.dernier as string) : MAIN_PROFILE_ID, redemander: raw.redemander === true, creationLibre: raw.creationLibre === true };
}

export function saveProfilesChoice(dataDir: string, patch: Partial<ProfilesChoice>): void {
  const next = { ...loadProfilesChoice(dataDir), ...patch };
  // Rien à retenir tant qu'aucun fichier n'existe et que rien ne s'écarte du départ.
  if (!fs.existsSync(profilesListFile(dataDir)) && next.dernier === MAIN_PROFILE_ID && !next.redemander && !next.creationLibre) return;
  writeProfilesFile(dataDir, loadPlayerProfiles(dataDir), next);
}

/** Les profils de la borne, le principal en tête. Fichier absent ou illisible : lui seul. */
export function loadPlayerProfiles(dataDir: string): PlayerProfile[] {
  const list = readProfilesFile(dataDir).profils;
  const seen = new Map<string, PlayerProfile>();
  for (const one of Array.isArray(list) ? list : []) {
    const profile = profileOf(one);
    if (profile && !seen.has(profile.id)) seen.set(profile.id, profile);
  }
  const main = seen.get(MAIN_PROFILE_ID) ?? mainProfile();
  seen.delete(MAIN_PROFILE_ID);
  return [main, ...seen.values()];
}

/** N'écrit rien tant qu'il n'y a que le profil principal, tel quel, et qu'aucun fichier n'existe. */
export function savePlayerProfiles(dataDir: string, profiles: readonly PlayerProfile[]): void {
  const untouched = (p: PlayerProfile) => p.id === MAIN_PROFILE_ID && !p.nom && !p.avatar && !p.initiales && !p.pin;
  if (profiles.every(untouched) && !fs.existsSync(profilesListFile(dataDir))) return;
  const raw = readProfilesFile(dataDir);
  const dernier = profiles.some((p) => p.id === raw.dernier) ? (raw.dernier as string) : MAIN_PROFILE_ID;
  writeProfilesFile(dataDir, profiles, { dernier, redemander: raw.redemander === true, creationLibre: raw.creationLibre === true });
}

/** Le dossier des fichiers d'un profil : le dossier des données pour le principal. */
export function profileDir(dataDir: string, id: string): string {
  if (id === MAIN_PROFILE_ID) return dataDir;
  if (!isProfileId(id)) throw new Error(`Identifiant de profil refusé : ${id}`); // i18n-ignore : erreur de programme
  return path.join(dataDir, PROFILES_DIR, id);
}

/**
 * Le chemin d'un fichier déclaré au registre, selon sa portée et le profil. Un fichier mixte rend
 * celui du profil (loadProfileMediaSettings et saveProfileMediaSettings séparent les clés).
 */
export function profileFile(dataDir: string, id: string, rel: string): string {
  const entry = dataEntryOf(rel);
  if (!entry) throw new Error(`Fichier absent du registre des données : ${rel}`); // i18n-ignore : erreur de programme
  const base = entry.scope === 'machine' ? dataDir : profileDir(dataDir, id);
  // registre-donnees : ignoré — chemin vérifié au registre juste au-dessus
  return path.join(base, ...rel.replace(/\\/g, '/').split('/').filter(Boolean));
}

type Raw = Record<string, unknown>;

function readRaw(dir: string): Raw {
  try {
    const raw = JSON.parse(fs.readFileSync(menuMediaSettingsFile(dir), 'utf8').replace(BOM, '')) as unknown;
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Raw) : {};
  } catch {
    return {};
  }
}

const keep = (raw: object, scope: 'machine' | 'profil'): Raw =>
  Object.fromEntries(Object.entries(raw).filter(([key]) => MENU_MEDIA_SCOPES[key as keyof MenuMediaSettings] === scope));

/**
 * Les réglages de medias.json vus par un profil : ceux de la borne, et par-dessus les clés « profil »
 * du fichier du joueur. Un profil qui n'a encore rien réglé a donc l'apparence de la borne.
 */
export function loadProfileMediaSettings(dataDir: string, playerDir: string): MenuMediaSettings {
  if (playerDir === dataDir) return loadMenuMediaSettings(dataDir);
  return normalizeMenuMediaSettings({ ...readRaw(dataDir), ...keep(readRaw(playerDir), 'profil') });
}

/**
 * Le profil principal écrit tout dans medias.json, comme avant. Un autre profil range les clés
 * « machine » dans le fichier de la borne, sans toucher à celles du principal, et les siennes chez lui.
 */
export function saveProfileMediaSettings(dataDir: string, playerDir: string, settings: MenuMediaSettings): void {
  if (playerDir === dataDir) return saveMenuMediaSettings(dataDir, settings);
  const borne = readRaw(dataDir);
  const merged = normalizeMenuMediaSettings({ ...borne, ...keep(settings, 'machine') });
  // Rien de machine n'a changé : le fichier de la borne reste tel quel.
  if (JSON.stringify(merged) !== JSON.stringify(normalizeMenuMediaSettings(borne))) saveMenuMediaSettings(dataDir, merged);
  fs.mkdirSync(playerDir, { recursive: true });
  writeFileAtomic(menuMediaSettingsFile(playerDir), JSON.stringify(keep(settings, 'profil'), null, 2) + '\n');
}
