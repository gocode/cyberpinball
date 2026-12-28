// Future Pinball : la musique sur le fronton, les bruits mécaniques sur le plateau (packages/fp-son, packages/core/src/fp-son.ts).
// Avant la partie : le mandataire de fmod prend la place de fmod.dll dans le dossier du jeu (le vrai fmod devient
// fmod-plateau.dll et fmod-fronton.dll) et cyberpinball-fmod.ini dit quelle sortie est quoi, d'après les rôles de l'étape
// « Son ». Après : le journal du mandataire est recopié dans celui de Cyber Pinball. Quand la séparation n'a pas lieu
// d'être (une seule sortie, SSF, choix du joueur…), le fmod.dll d'origine est remis : Future Pinball garde alors
// exactement son comportement d'avant. Rien ne lève : un souci est dit au journal, la partie se lance quand même.

import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  FMOD_BACKGLASS_FILE,
  FMOD_LOG_FILE,
  FMOD_ORIGINAL_FILE,
  FMOD_ORIGINAL_SHA256,
  FMOD_PLAYFIELD_FILE,
  FMOD_SETTINGS_FILE,
  fmodDeployAction,
  fmodLogLines,
  fmodRestoreAction,
  renameWithRetry,
  fmodSettingsText,
  futurePinballSoundMix,
  futurePinballSoundSplit,
  matchOutputGains,
  type CabinetAudio,
  type FmodFilesState,
  type ObservedAudioOutput,
} from '@cyberpinball/core';

import { readEndpointVolumes } from '@cyberpinball/win-displays';
import { readStoredRelative } from './table-mix';

/** Réglage Windows d'une sortie, tel que le rend readEndpointVolumes (niveau, coupée, gain en dB). */
export interface FuturePinballOutputLevel {
  id: string;
  level: number;
  muted: boolean;
  db?: number;
}

/** Lit le réglage Windows des sorties `ids` (lecture seule : le volume de Windows n'est jamais changé). Lève si Windows ne répond pas. */
export function readFuturePinballOutputLevels(ids: readonly string[]): FuturePinballOutputLevel[] {
  return readEndpointVolumes(ids);
}

const PROXY_DIR = 'fp-son';
const PROXY_FILE = 'fmod.dll';

/** Le mandataire, s'il est là : fabriqué avec l'application (natif\fp-son), ou construit en développement (npm run fp-son). */
export function futurePinballSoundProxy(appDir: string): string | undefined {
  const candidates = [
    path.join(appDir, 'natif', PROXY_DIR, PROXY_FILE),
    path.join(appDir, '..', 'build', PROXY_DIR, 'Release', PROXY_FILE),
    path.join(appDir, '..', '..', 'build', PROXY_DIR, 'Release', PROXY_FILE),
  ];
  return candidates.find((f) => fs.existsSync(f));
}

function sha(file: string): string | undefined {
  try {
    // lecture entière : fmod.dll fait 160 Ko
    return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  } catch {
    return undefined;
  }
}

/** Copie sous un nom provisoire puis remplace : jamais un fichier à moitié écrit à la place d'un bon. */
function replaceWith(from: string, to: string): void {
  const tmp = `${to}.cyberpinball-tmp`;
  try {
    fs.copyFileSync(from, tmp);
    renameWithRetry(tmp, to);
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}

export interface FuturePinballSoundOptions {
  /** Dossier de Future Pinball (celui de « Future Pinball.exe » et de son fmod.dll). */
  gameDir: string;
  appDir: string;
  audio: CabinetAudio | undefined;
  outputs: readonly ObservedAudioOutput[];
  /** Début des lignes du journal, par exemple « Future Pinball (table-id) : ». */
  prefix: string;
  log: (line: string) => void;
  /** Empreinte du fmod d'origine ; celle de Future Pinball 1.9 sauf dans les essais. */
  original?: string;
  /** Dossier des données et table : leurs volumes relatifs voulus (bruits = playfield, musique = backglass), s'ils existent, priment sur l'équilibre par défaut. */
  dataDir?: string;
  tableId?: string;
  /** Lecture du réglage Windows des deux sorties, pour compenser leur écart de gain (équilibre par défaut seulement). Absent : pas de compensation. */
  readOutputLevels?: (ids: readonly string[]) => readonly FuturePinballOutputLevel[];
}

export interface FuturePinballSound {
  /** Le cyberpinball-fmod.ini écrit pour la partie (son séparé), que Cyber Pup lit aussi (--son-reglages) ; undefined : son non séparé. */
  settingsFile?: string;
  /** À la fin de la partie : recopie le journal du mandataire dans celui de Cyber Pinball, retire le fichier de réglages. Ne lève jamais. */
  finish(): void;
}

const NOTHING: FuturePinballSound = { finish() {} };

function state(dir: string): FmodFilesState {
  const out: FmodFilesState = {};
  const fmod = sha(path.join(dir, FMOD_ORIGINAL_FILE));
  const playfield = sha(path.join(dir, FMOD_PLAYFIELD_FILE));
  const backglass = sha(path.join(dir, FMOD_BACKGLASS_FILE));
  if (fmod) out.fmod = fmod;
  if (playfield) out.playfield = playfield;
  if (backglass) out.backglass = backglass;
  return out;
}

/** Remet le fmod.dll d'origine si c'est notre mandataire qui est là ; efface le fichier de réglages. Ne lève jamais. */
export function restoreFuturePinballSound(gameDir: string, log: (line: string) => void, prefix: string, original = FMOD_ORIGINAL_SHA256): void {
  try {
    fs.rmSync(path.join(gameDir, FMOD_SETTINGS_FILE), { force: true });
    if (fmodRestoreAction(state(gameDir), original) !== 'restore') return;
    replaceWith(path.join(gameDir, FMOD_PLAYFIELD_FILE), path.join(gameDir, FMOD_ORIGINAL_FILE));
    const back = sha(path.join(gameDir, FMOD_ORIGINAL_FILE)) === original;
    log(`${prefix}son : ${back ? 'fmod.dll d’origine remis (le mandataire de Cyber Pinball n’est pas utilisé cette fois)' : 'fmod.dll d’origine PAS remis, contrôle des fichiers impossible'}.`); // i18n-ignore : journal
  } catch (error) {
    log(`${prefix}son : fmod.dll d’origine pas remis (${(error as Error).message}) ; le mandataire reste, sans réglage il joue sur une seule sortie.`); // i18n-ignore : journal
  }
}

/** Met en place la séparation du son pour cette partie. Ne lève jamais : au moindre souci, le jeu garde sa sortie unique. */
export function prepareFuturePinballSound(o: FuturePinballSoundOptions): FuturePinballSound {
  const { gameDir, prefix, log } = o;
  const original = o.original ?? FMOD_ORIGINAL_SHA256;
  try {
    const split = futurePinballSoundSplit({ audio: o.audio, outputs: o.outputs });
    if (!split.split || !split.playfield || !split.backglass) {
      log(`${prefix}son : sortie unique, ${split.line}`); // i18n-ignore : journal
      restoreFuturePinballSound(gameDir, log, prefix, original);
      return NOTHING;
    }
    const proxy = futurePinballSoundProxy(o.appDir);
    if (!proxy) {
      log(`${prefix}son : mandataire de fmod absent (npm run fp-son, ou l’application fabriquée sans les outils C++) : sortie unique, comme avant.`); // i18n-ignore : journal
      restoreFuturePinballSound(gameDir, log, prefix, original);
      return NOTHING;
    }
    const proxySha = sha(proxy);
    const before = state(gameDir);
    const action = proxySha ? fmodDeployAction(before, proxySha, original) : 'foreign';
    if (action === 'foreign') {
      log(`${prefix}son : le fmod.dll de ${gameDir} n’est pas celui de Future Pinball 1.9 (empreinte ${before.fmod?.slice(0, 12) ?? 'absent'}) : rien n’est séparé, sortie unique, comme avant.`); // i18n-ignore : journal
      return NOTHING;
    }
    if (action === 'install') {
      replaceWith(path.join(gameDir, FMOD_ORIGINAL_FILE), path.join(gameDir, FMOD_PLAYFIELD_FILE));
      replaceWith(path.join(gameDir, FMOD_ORIGINAL_FILE), path.join(gameDir, FMOD_BACKGLASS_FILE));
      const copies = [FMOD_PLAYFIELD_FILE, FMOD_BACKGLASS_FILE].every((f) => sha(path.join(gameDir, f)) === original);
      if (!copies) throw new Error('les copies du vrai fmod ne correspondent pas à l’original'); // i18n-ignore : journal
    }
    if (action === 'install' || action === 'update') {
      try {
        replaceWith(proxy, path.join(gameDir, FMOD_ORIGINAL_FILE));
        if (sha(path.join(gameDir, FMOD_ORIGINAL_FILE)) !== proxySha) throw new Error('mandataire mal copié'); // i18n-ignore : journal
      } catch (error) {
        restoreFuturePinballSound(gameDir, () => undefined, prefix, original);
        throw error;
      }
      log(`${prefix}son : mandataire de fmod ${action === 'install' ? 'posé' : 'mis à jour'} dans ${gameDir} (le vrai fmod en copies ${FMOD_PLAYFIELD_FILE} et ${FMOD_BACKGLASS_FILE}).`); // i18n-ignore : journal
    }
    fs.rmSync(path.join(gameDir, FMOD_LOG_FILE), { force: true });
    let mix = futurePinballSoundMix(o.dataDir && o.tableId ? readStoredRelative(o.dataDir, o.tableId) : undefined);
    let gainLine = '';
    if (!mix.fromPlayer && o.readOutputLevels && o.audio?.roles.playfield && o.audio.roles.backglass) {
      // Les deux sorties n'ont pas le même volume dans Windows : avant la séparation, bruits et musique passaient par le même.
      try {
        const roles = o.audio.roles;
        const levels = o.readOutputLevels([roles.playfield!, roles.backglass!]);
        const of = (id: string | undefined) => levels.find((l) => !!id && l.id.toLowerCase() === id.toLowerCase());
        const matched = matchOutputGains(mix, { ...(of(roles.playfield) ? { playfield: of(roles.playfield)! } : {}), ...(of(roles.backglass) ? { backglass: of(roles.backglass)! } : {}) });
        mix = { ...mix, noise: matched.noise, music: matched.music };
        gainLine = matched.line;
      } catch (error) {
        gainLine = `volume de Windows illisible (${(error as Error).message}) ; pas de compensation entre les deux sorties`; // i18n-ignore : journal
      }
    }
    const settingsFile = path.join(gameDir, FMOD_SETTINGS_FILE);
    // registre-donnees : ignoré — dans le dossier de Future Pinball, pas dans celui des données
    fs.writeFileSync(settingsFile, fmodSettingsText({ playfield: split.playfield, backglass: split.backglass }, mix), 'utf8');
    log(`${prefix}son séparé : ${split.line} Ce qui ne passe pas par le son du jeu (PinMAME, PinUP Player) suit la sortie par défaut de Windows.`); // i18n-ignore : journal
    if (gainLine) log(`${prefix}son : ${gainLine}.`); // i18n-ignore : journal
    log(`${prefix}son : équilibre, bruits mécaniques à ${mix.noise} % du volume du jeu, musique et voix à ${mix.music} % (${mix.fromPlayer ? 'volumes relatifs de la table' : 'par défaut : les bruits des tables sont mixés bien plus fort que la musique ; le volume de la sortie de Windows n’est jamais touché'}).`); // i18n-ignore : journal
    return {
      settingsFile,
      finish() {
        try {
          fs.rmSync(settingsFile, { force: true });
          let raw: string | undefined;
          try {
            // lecture entière : journal du mandataire, quelques dizaines de Ko au plus
            raw = fs.readFileSync(path.join(gameDir, FMOD_LOG_FILE), 'utf8');
          } catch {
            raw = undefined;
          }
          if (raw === undefined) {
            log(`${prefix}son : le jeu n’a pas chargé le mandataire (aucun ${FMOD_LOG_FILE}) : tout le son est resté sur une seule sortie.`); // i18n-ignore : journal
            return;
          }
          for (const line of fmodLogLines(raw)) log(`${prefix}${line}`);
          if (!/Son : musique \(flux\) ->/.test(raw)) log(`${prefix}son : la séparation n’a pas eu lieu (voir plus haut), tout le son est resté sur une seule sortie.`); // i18n-ignore : journal
        } catch (error) {
          log(`${prefix}son : journal du mandataire illisible (${(error as Error).message}).`); // i18n-ignore : journal
        }
      },
    };
  } catch (error) {
    log(`${prefix}son : séparation impossible (${(error as Error).message}) : sortie unique, comme avant.`); // i18n-ignore : journal
    restoreFuturePinballSound(gameDir, log, prefix, original);
    return NOTHING;
  }
}
