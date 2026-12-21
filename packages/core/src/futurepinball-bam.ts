// Fronton de Future Pinball petit sur une borne : réglage « BackBox Mode » de BAM (19/12/2026).
// Par défaut BAM est en mode 0 (« import from FP ») : la fenêtre de fronton est posée sur son écran, mais l'image
// qu'elle dessine reste petite. Le mode 4 (« Full width ») la remplit : démontré sur la borne le 19/12/2026 (cfg de la
// table d'avant la séance, SEUL l'int32 du mode passé de 0 à 4 ; au lancement puis à la fermeture, BAM a recalculé de
// lui-même Translate, Scale et les valeurs dérivées, exactement celles du réglage fait à la main dans son menu).
//
// Format de BAM\cfg\<table>.cfg et de BAM\default.cfg (BAM.dll désassemblée) : 3072 octets = 3 profils de 1024 ;
// dans chaque profil, à +0x110, le mode de BackBox (int32 : 0 import from FP, 1 manual, 2 Backglass, 3 Backglass
// stretch, 4 Full width, 5 Backbox 1, 6 Backbox 2). Le profil de la borne est le 3e (octet 0x910 du fichier) ; les deux
// autres (1 et 2) sont en mode 1 (manual) avec des valeurs de TerryRed. Une table sans cfg lit default.cfg (BAM ne crée
// pas le cfg de la table au lancement : il l'écrit quand le joueur l'enregistre ou à la fermeture si elle en a un).
//
// Règles : on n'écrit que ce seul int32, jamais un mode que le joueur a choisi (≠ 0), jamais deux fois pour une même
// table (le joueur qui remet « import from FP » reste obéi), jamais sans fronton ni quand un PuP-Pack dessine le
// fronton, et toujours avec une sauvegarde à côté du fichier.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { writeFileAtomic } from './atomicwrite';

export const BAM_CFG_SIZE = 3072;
export const BAM_PROFILE_SIZE = 1024;
export const BAM_BACKBOX_MODE_OFFSET = 0x110;
/** Profil d'une borne (3e) : celui que BAM utilise quand le jeu a un fronton sur un autre écran. */
export const BAM_CABINET_PROFILE = 2;
export const BAM_BACKBOX_IMPORT_FROM_FP = 0;
export const BAM_BACKBOX_FULL_WIDTH = 4;
/** Mode « Backglass » : tout le backbox du jeu (translite en haut, panneau en bas) dans une fenêtre 16/9, sans rien couper. */
export const BAM_BACKBOX_BACKGLASS = 2;
/** Suffixe de la sauvegarde posée à côté du cfg (vide : le cfg n'existait pas, il a été créé d'après default.cfg). */
export const BAM_BACKUP_SUFFIX = '.avant-cyberpinball';

/** Place, dans un cfg de 3072 octets, de l'int32 du mode de BackBox du profil donné. */
export function bamBackboxModeOffset(profile: number = BAM_CABINET_PROFILE): number {
  return profile * BAM_PROFILE_SIZE + BAM_BACKBOX_MODE_OFFSET;
}

/** Le mode de BackBox du profil de la borne ; undefined si le contenu n'est pas un cfg de BAM (taille). */
export function readBamBackboxMode(cfg: Buffer, profile: number = BAM_CABINET_PROFILE): number | undefined {
  return cfg.length === BAM_CFG_SIZE ? cfg.readInt32LE(bamBackboxModeOffset(profile)) : undefined;
}

/** Copie du cfg avec le seul int32 du mode changé : aucun autre octet ne bouge. */
export function bamCfgWithBackboxMode(cfg: Buffer, mode: number, profile: number = BAM_CABINET_PROFILE): Buffer {
  if (cfg.length !== BAM_CFG_SIZE) throw new Error(`cfg de BAM de ${cfg.length} octets (3072 attendus)`); // i18n-ignore : journal
  const out = Buffer.from(cfg);
  out.writeInt32LE(mode, bamBackboxModeOffset(profile));
  return out;
}

export interface FuturePinballBackboxModeFacts {
  /** Dossier BAM du jeu (celui de FPLoader.exe). */
  bamDir: string;
  /** Nom du cfg de la table : son fichier .fpt sans l'extension. */
  tableName: string;
  /** La borne a un écran de fronton. */
  backglass: boolean;
  /** Un PuP-Pack de la table dessine le fronton. */
  packDrawsBackglass: boolean;
  /**
   * Le mode voulu. « full-width » (défaut) : le fronton du jeu remplit son écran. « backglass » : tout le backbox,
   * pour le découper en deux écrans (futurepinball-decoupe.ts) ; un cfg que Cyber Pinball avait passé en Full width
   * y est repris (la sauvegarde d'origine reste celle du premier réglage).
   */
  wanted?: 'full-width' | 'backglass';
}

export type FuturePinballBackboxModeResult =
  | { action: 'written' | 'created'; file: string; backup: string; mode?: number }
  | { action: 'skipped'; reason: 'no-backglass' | 'pup-pack' | 'no-bam' | 'already-done' | 'already-set' | 'mode-chosen' | 'bad-cfg' | 'no-default' | 'error'; detail?: string };

/**
 * Passe le mode de BackBox de BAM à « Full width » pour cette table, avant la partie, si rien ne s'y oppose.
 * Ne lève jamais : le résultat dit ce qui a été fait ou pourquoi rien ne l'a été.
 */
export function ensureFuturePinballBackboxMode(facts: FuturePinballBackboxModeFacts): FuturePinballBackboxModeResult {
  if (!facts.backglass) return { action: 'skipped', reason: 'no-backglass' };
  if (facts.packDrawsBackglass) return { action: 'skipped', reason: 'pup-pack' };
  const file = path.join(facts.bamDir, 'cfg', `${facts.tableName}.cfg`);
  const backup = `${file}${BAM_BACKUP_SUFFIX}`;
  try {
    if (!fs.existsSync(facts.bamDir)) return { action: 'skipped', reason: 'no-bam' };
    if (facts.wanted === 'backglass') return ensureBackglassMode(facts, file, backup);
    if (fs.existsSync(backup)) return { action: 'skipped', reason: 'already-done' };
    const exists = fs.existsSync(file);
    // Une table sans cfg lit default.cfg : le cfg créé en est la copie, avec le seul mode changé.
    const source = exists ? file : path.join(facts.bamDir, 'default.cfg');
    if (!exists && !fs.existsSync(source)) return { action: 'skipped', reason: 'no-default' };
    // lecture entière : cfg de BAM de 3072 octets attendus (la taille est contrôlée juste après), jamais un fichier de l'utilisateur.
    const current = fs.readFileSync(source);
    const mode = readBamBackboxMode(current);
    if (mode === undefined) return { action: 'skipped', reason: 'bad-cfg', detail: `${current.length} octets` }; // i18n-ignore : journal
    if (mode !== BAM_BACKBOX_IMPORT_FROM_FP) return { action: 'skipped', reason: 'mode-chosen', detail: String(mode) };
    writeFileAtomic(backup, exists ? current : Buffer.alloc(0));
    writeFileAtomic(file, bamCfgWithBackboxMode(current, BAM_BACKBOX_FULL_WIDTH));
    return { action: exists ? 'written' : 'created', file, backup };
  } catch (error) {
    return { action: 'skipped', reason: 'error', detail: (error as Error).message };
  }
}

/**
 * Mode « Backglass » pour le découpage du backbox : réglé si le cfg est en « import from FP » (sauvegarde à côté) ou si
 * c'est Cyber Pinball qui l'avait passé en Full width (sauvegarde déjà là) ; jamais par-dessus un mode choisi par le joueur.
 */
function ensureBackglassMode(facts: FuturePinballBackboxModeFacts, file: string, backup: string): FuturePinballBackboxModeResult {
  const exists = fs.existsSync(file);
  const source = exists ? file : path.join(facts.bamDir, 'default.cfg');
  if (!exists && !fs.existsSync(source)) return { action: 'skipped', reason: 'no-default' };
  // lecture entière : cfg de BAM de 3072 octets attendus (la taille est contrôlée juste après), jamais un fichier de l'utilisateur.
  const current = fs.readFileSync(source);
  const mode = readBamBackboxMode(current);
  if (mode === undefined) return { action: 'skipped', reason: 'bad-cfg', detail: `${current.length} octets` }; // i18n-ignore : journal
  if (mode === BAM_BACKBOX_BACKGLASS) return { action: 'skipped', reason: 'already-set' };
  const ours = mode === BAM_BACKBOX_FULL_WIDTH && fs.existsSync(backup);
  if (mode !== BAM_BACKBOX_IMPORT_FROM_FP && !ours) return { action: 'skipped', reason: 'mode-chosen', detail: String(mode) };
  if (!ours) writeFileAtomic(backup, exists ? current : Buffer.alloc(0));
  writeFileAtomic(file, bamCfgWithBackboxMode(current, BAM_BACKBOX_BACKGLASS));
  return { action: exists ? 'written' : 'created', file, backup, mode: BAM_BACKBOX_BACKGLASS };
}

/** Le cfg de la table est-il dans un mode qui montre tout le backbox (le découpage s'appuie dessus) ? */
export function backboxModeShowsAll(result: FuturePinballBackboxModeResult): boolean {
  return result.action !== 'skipped' || result.reason === 'already-set';
}

/** La ligne de journal d'un résultat ; undefined quand rien n'est à dire (pas de fronton, pas de BAM). */
export function describeFuturePinballBackboxMode(result: FuturePinballBackboxModeResult): string | undefined {
  if (result.action !== 'skipped') {
    if (result.action === 'written' && result.mode === BAM_BACKBOX_BACKGLASS)
      return `BAM : mode du fronton passé à « Backglass » dans ${path.basename(result.file)} (sauvegarde : ${path.basename(result.backup)}), pour montrer tout le backbox du jeu et le répartir sur le fronton et l'écran du DMD.`; // i18n-ignore : journal
    return result.action === 'written'
      ? `BAM : mode du fronton passé de « import from FP » à « Full width » dans ${path.basename(result.file)} (sauvegarde : ${path.basename(result.backup)}), pour que le fronton du jeu remplisse son écran.` // i18n-ignore : journal
      : `BAM : ${path.basename(result.file)} créé d'après default.cfg avec le mode du fronton « Full width » (la table n'avait pas de cfg), pour que le fronton du jeu remplisse son écran.`; // i18n-ignore : journal
  }
  switch (result.reason) {
    case 'pup-pack':
      return 'BAM : mode du fronton laissé tel quel, un PuP-Pack de la table dessine le fronton.'; // i18n-ignore : journal
    case 'mode-chosen':
      return `BAM : mode du fronton laissé tel quel (mode ${result.detail} choisi dans le cfg de la table).`; // i18n-ignore : journal
    case 'already-set':
      return 'BAM : mode du fronton déjà « Backglass », tout le backbox du jeu est montré.'; // i18n-ignore : journal
    case 'already-done':
      return 'BAM : mode du fronton déjà réglé une fois pour cette table, laissé tel quel.'; // i18n-ignore : journal
    case 'bad-cfg':
      return `BAM : mode du fronton non réglé, le cfg n'a pas la forme attendue (${result.detail}).`; // i18n-ignore : journal
    case 'no-default':
      return 'BAM : mode du fronton non réglé, la table n\'a pas de cfg et BAM n\'a pas encore de default.cfg.'; // i18n-ignore : journal
    case 'error':
      return `BAM : mode du fronton non réglé (${result.detail}).`; // i18n-ignore : journal
    default:
      return undefined;
  }
}

// Logo « Future Pinball » et cadre du DMD de la table sur le playfield : réglages « Hide FP logo » et « Hide overlays » de
// BAM (19/12/2026). Ils se règlent dans le menu avancé de BAM (Config > Addons, section « Other »), et BAM les
// enregistre dans BAM\Reality.dat (928 octets, global : valable pour toutes les tables) : « Hide FP logo » à l'octet
// 0x38C (0 off, 1 on), « Hide overlays » à l'octet 0x390 (0 off, 1 on game start ; les autres valeurs ne sont pas
// relevées). Démontré sur la borne le 19/12/2026 (BAM v1.5-412) : réglés par le menu, le logo et le cadre disparaissent
// et restent cachés après relance ; la comparaison octet à octet n'a vu changer que l'octet du réglage touché (0x1D0
// change à chaque lancement, réglage ou non : sans rapport) ; la contre-preuve, seuls ces deux octets écrits sans
// toucher au menu, donne un plateau propre, sans logo ni cadre. Règles : on n'écrit que ces octets, de 0 à 1, seulement
// si le fichier existe et fait exactement 928 octets (une autre version de BAM a une autre forme : rien n'est écrit),
// un octet qui n'est ni 0 ni 1 est laissé tel quel, avec une sauvegarde posée à côté, et une seule fois (si le joueur
// remet le logo ou le cadre, il reste obéi). Si le fichier manque, on ne le crée pas : BAM l'écrit à son premier
// lancement, les octets sont posés au lancement suivant.

export const BAM_REALITY_SIZE = 928;
export const BAM_HIDE_FP_LOGO_OFFSET = 0x38c;
export const BAM_HIDE_OVERLAYS_OFFSET = 0x390;
/** Les réglages cachés, dans l'ordre du menu de BAM. */
export const BAM_HUD_SETTINGS = [
  { key: 'logo', offset: BAM_HIDE_FP_LOGO_OFFSET },
  { key: 'overlays', offset: BAM_HIDE_OVERLAYS_OFFSET },
] as const;

export type FuturePinballHudSetting = (typeof BAM_HUD_SETTINGS)[number]['key'];

export type FuturePinballHideHudResult =
  | { action: 'written'; file: string; backup: string; set: FuturePinballHudSetting[] }
  | { action: 'skipped'; reason: 'no-bam' | 'no-file' | 'bad-size' | 'already-hidden' | 'value-chosen' | 'already-done' | 'error'; detail?: string };

/** Copie de Reality.dat avec les seuls octets demandés mis à 1 : aucun autre octet ne bouge. */
export function bamRealityWithHiddenHud(reality: Buffer, keys: readonly FuturePinballHudSetting[] = ['logo', 'overlays']): Buffer {
  if (reality.length !== BAM_REALITY_SIZE) throw new Error(`Reality.dat de ${reality.length} octets (${BAM_REALITY_SIZE} attendus)`); // i18n-ignore : journal
  const out = Buffer.from(reality);
  for (const setting of BAM_HUD_SETTINGS) if (keys.includes(setting.key)) out[setting.offset] = 1;
  return out;
}

/** Cache le logo et le cadre du DMD de Future Pinball (globaux à BAM) avant la partie. Ne lève jamais. */
export function ensureFuturePinballHiddenHud(facts: { bamDir: string }): FuturePinballHideHudResult {
  const file = path.join(facts.bamDir, 'Reality.dat');
  const backup = `${file}${BAM_BACKUP_SUFFIX}`;
  try {
    if (!fs.existsSync(facts.bamDir)) return { action: 'skipped', reason: 'no-bam' };
    if (!fs.existsSync(file)) return { action: 'skipped', reason: 'no-file' };
    // lecture entière : Reality.dat de BAM, 928 octets attendus (la taille est contrôlée juste après), jamais un fichier de l'utilisateur.
    const current = fs.readFileSync(file);
    if (current.length !== BAM_REALITY_SIZE) return { action: 'skipped', reason: 'bad-size', detail: `${current.length} octets` }; // i18n-ignore : journal
    const toSet = BAM_HUD_SETTINGS.filter((setting) => current[setting.offset] === 0).map((setting) => setting.key);
    if (toSet.length === 0) {
      const odd = BAM_HUD_SETTINGS.filter((setting) => (current[setting.offset] ?? 0) > 1);
      return odd.length > 0 ? { action: 'skipped', reason: 'value-chosen', detail: odd.map((setting) => `${setting.key} = ${current[setting.offset]}`).join(', ') } : { action: 'skipped', reason: 'already-hidden' };
    }
    if (fs.existsSync(backup)) return { action: 'skipped', reason: 'already-done' };
    writeFileAtomic(backup, current);
    writeFileAtomic(file, bamRealityWithHiddenHud(current, toSet));
    return { action: 'written', file, backup, set: toSet };
  } catch (error) {
    return { action: 'skipped', reason: 'error', detail: (error as Error).message };
  }
}

/** La ligne de journal d'un résultat ; undefined quand rien n'est à dire. */
export function describeFuturePinballHiddenHud(result: FuturePinballHideHudResult): string | undefined {
  if (result.action === 'written') {
    const names = result.set.map((key) => (key === 'logo' ? '« Hide FP logo »' : '« Hide overlays »')).join(' et '); // i18n-ignore : journal
    return `BAM : logo de Future Pinball et cadre du DMD cachés sur le playfield (${names} à 1 dans ${path.basename(result.file)}, sauvegarde : ${path.basename(result.backup)}).`; // i18n-ignore : journal
  }
  switch (result.reason) {
    case 'no-file':
      return 'BAM : logo et cadre du DMD non cachés, BAM n\'a pas encore écrit Reality.dat (il le fera à ce lancement : ils seront cachés au suivant).'; // i18n-ignore : journal
    case 'bad-size':
      return `BAM : logo et cadre du DMD non cachés, Reality.dat n'a pas la forme attendue (${result.detail}) : autre version de BAM.`; // i18n-ignore : journal
    case 'value-chosen':
      return `BAM : logo et cadre du DMD laissés tels quels (${result.detail} dans Reality.dat).`; // i18n-ignore : journal
    case 'already-done':
      return 'BAM : logo et cadre du DMD déjà réglés une fois, laissés tels quels.'; // i18n-ignore : journal
    case 'error':
      return `BAM : logo et cadre du DMD non cachés (${result.detail}).`; // i18n-ignore : journal
    default:
      return undefined;
  }
}

// Table réduite au centre du playfield : caméra du cfg de BAM remise à zéro (20/12/2026).
// Démontré en vraie partie sur la borne (Masters of the Universe - Collector's Edition, écran 3840 x 2160 tourné à 270°,
// écran 1 capturé toutes les 5 s) : la vue est FIXE (aucune caméra qui suit la bille) et vient du 1er profil du cfg
// (octets 0 à 1023), pas du 3e. Avec la caméra X/Y/Z du profil à 0 / 0 / 25 la table n'occupe qu'environ 87 % de la
// fenêtre, bande noire à gauche ; avec -550 / 810 / 25 (celle de default.cfg) elle remplit tout le playfield, un peu rognée
// (essais M et N : seule cette caméra change, le mode du fronton, la distance à +16 et le 3e profil sont sans effet). Les
// 3 autres cfg de la borne (Attack From Mars, Retroflair, Sonic 2) ont encore -550 / 810 / 25 ; celui de Masters a pris
// 0 / 0 / 25 quand BAM l'a réécrit le 19/12/2026 à 22:44 (mécanisme exact non élucidé, après un passage dans son menu).
// Le rapport entre la caméra et la taille ou le rapport d'aspect de l'écran n'est PAS établi avec un seul écran : on ne
// calcule donc rien, on remet la caméra que BAM donne lui-même par défaut.
//
// Règles : seule une caméra dégénérée (X et Y exactement à 0 avec Z > 0, ce qu'un réglage à la main ne produit pas) est
// remplacée, profil par profil, par celle du même profil de default.cfg (jamais par une valeur à nous) ; jamais si
// default.cfg est absent, de mauvaise taille ou a lui-même une caméra à zéro ; sauvegarde à côté du cfg (une seule, la
// plus ancienne est gardée) ; seuls 3 doubles par profil changent, rien d'autre ; une vue réglée par le joueur reste intacte.

/** Places, dans un profil de 1024 octets, de la position X, Y, Z de la caméra (doubles). */
export const BAM_CAMERA_OFFSETS = { x: 120, y: 128, z: 136 } as const;
export const BAM_CAMERA_BACKUP_SUFFIX = '.avant-camera-cyberpinball';

export interface BamCamera {
  x: number;
  y: number;
  z: number;
}

/** La caméra du profil donné d'un cfg de 3072 octets ; undefined si ce n'est pas un cfg de BAM. */
export function readBamCamera(cfg: Buffer, profile: number): BamCamera | undefined {
  if (cfg.length !== BAM_CFG_SIZE || profile < 0 || profile > 2) return undefined;
  const base = profile * BAM_PROFILE_SIZE;
  return {
    x: cfg.readDoubleLE(base + BAM_CAMERA_OFFSETS.x),
    y: cfg.readDoubleLE(base + BAM_CAMERA_OFFSETS.y),
    z: cfg.readDoubleLE(base + BAM_CAMERA_OFFSETS.z),
  };
}

/** Caméra remise à zéro par BAM : X et Y à 0 alors que Z est posé. */
export function isDegenerateBamCamera(camera: BamCamera): boolean {
  return camera.x === 0 && camera.y === 0 && camera.z > 0;
}

/** Copie du cfg avec la caméra du profil donné changée : les 24 octets des trois doubles, aucun autre. */
export function bamCfgWithCamera(cfg: Buffer, profile: number, camera: BamCamera): Buffer {
  if (cfg.length !== BAM_CFG_SIZE) throw new Error(`cfg de BAM de ${cfg.length} octets (3072 attendus)`); // i18n-ignore : journal
  const out = Buffer.from(cfg);
  const base = profile * BAM_PROFILE_SIZE;
  out.writeDoubleLE(camera.x, base + BAM_CAMERA_OFFSETS.x);
  out.writeDoubleLE(camera.y, base + BAM_CAMERA_OFFSETS.y);
  out.writeDoubleLE(camera.z, base + BAM_CAMERA_OFFSETS.z);
  return out;
}

export type FuturePinballCameraResult =
  | { action: 'repaired'; file: string; backup: string; profiles: number[] }
  | { action: 'skipped'; reason: 'no-bam' | 'no-cfg' | 'bad-cfg' | 'ok' | 'no-default' | 'error'; detail?: string };

/**
 * Remet la caméra d'un profil du cfg de la table quand BAM l'a laissée à zéro (la table s'affiche alors réduite au
 * centre du playfield). Ne lève jamais : le résultat dit ce qui a été fait ou pourquoi rien ne l'a été.
 */
export function ensureFuturePinballCamera(facts: { bamDir: string; tableName: string }): FuturePinballCameraResult {
  const file = path.join(facts.bamDir, 'cfg', `${facts.tableName}.cfg`);
  const backup = `${file}${BAM_CAMERA_BACKUP_SUFFIX}`;
  try {
    if (!fs.existsSync(facts.bamDir)) return { action: 'skipped', reason: 'no-bam' };
    if (!fs.existsSync(file)) return { action: 'skipped', reason: 'no-cfg' }; // sans cfg, la table lit default.cfg : rien à réparer
    // lecture entière : cfg de BAM de 3072 octets attendus (la taille est contrôlée juste après), jamais un fichier de l'utilisateur.
    const current = fs.readFileSync(file);
    if (current.length !== BAM_CFG_SIZE) return { action: 'skipped', reason: 'bad-cfg', detail: `${current.length} octets` }; // i18n-ignore : journal
    const broken = [0, 1, 2].filter((profile) => isDegenerateBamCamera(readBamCamera(current, profile) as BamCamera));
    if (broken.length === 0) return { action: 'skipped', reason: 'ok' };
    const defaultFile = path.join(facts.bamDir, 'default.cfg');
    if (!fs.existsSync(defaultFile)) return { action: 'skipped', reason: 'no-default' };
    // lecture entière : default.cfg de BAM, 3072 octets attendus (contrôlés juste après).
    const reference = fs.readFileSync(defaultFile);
    if (reference.length !== BAM_CFG_SIZE) return { action: 'skipped', reason: 'bad-cfg', detail: `default.cfg : ${reference.length} octets` }; // i18n-ignore : journal
    let next: Buffer = current;
    const repaired: number[] = [];
    for (const profile of broken) {
      const camera = readBamCamera(reference, profile) as BamCamera;
      if (camera.x === 0 && camera.y === 0) continue; // default.cfg n'a rien de mieux pour ce profil
      next = bamCfgWithCamera(next, profile, camera);
      repaired.push(profile);
    }
    if (repaired.length === 0) return { action: 'skipped', reason: 'no-default', detail: 'caméra de default.cfg à zéro aussi' }; // i18n-ignore : journal
    if (!fs.existsSync(backup)) writeFileAtomic(backup, current);
    writeFileAtomic(file, next);
    return { action: 'repaired', file, backup, profiles: repaired };
  } catch (error) {
    return { action: 'skipped', reason: 'error', detail: (error as Error).message };
  }
}

/** La ligne de journal d'un résultat ; undefined quand rien n'est à dire. */
export function describeFuturePinballCamera(result: FuturePinballCameraResult): string | undefined {
  if (result.action === 'repaired')
    return `BAM : la caméra du profil ${result.profiles.map((p) => p + 1).join(' et ')} de ${path.basename(result.file)} était à zéro (X 0, Y 0), la table s'affichait réduite au centre du playfield ; remise à celle de default.cfg (sauvegarde : ${path.basename(result.backup)}).`; // i18n-ignore : journal
  switch (result.reason) {
    case 'bad-cfg':
      return `BAM : caméra du cfg non contrôlée, il n'a pas la forme attendue (${result.detail}).`; // i18n-ignore : journal
    case 'no-default':
      return `BAM : la caméra du cfg de la table est à zéro (table réduite au centre du playfield) mais default.cfg n'a pas de caméra de rechange${result.detail ? ` (${result.detail})` : ''} ; laissée telle quelle.`; // i18n-ignore : journal
    case 'error':
      return `BAM : caméra du cfg non contrôlée (${result.detail}).`; // i18n-ignore : journal
    default:
      return undefined;
  }
}
