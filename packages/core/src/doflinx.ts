// DOFLinx avec les jeux de Zen (11/12/2026) : Pinball FX, Pinball FX Midnight et Pinball FX3 n'allument
// les jouets de la borne (LED, solénoïdes, contacteurs) que par DOFLinx, un programme à part qui lit le
// jeu en cours. Le tuto PinUP de PincabPassion le lance avant la partie et le ferme après ; Cyber Pinball
// fait pareil (doflinx-run.ts dans l'app), et dit ce qui manque à sa configuration.
//
// Ici, la lecture : rien n'est écrit. Le DOFLinx que Cyber Pinball installe lui-même, sa configuration et
// la copie de DOFLinxTrigger.dll à la demande du joueur sont dans doflinx-install.ts. Un DOFLinx installé
// par le joueur n'est jamais modifié. La lecture suit la documentation de DOFLinx (doflinx.github.io) :
//   - Pinball FX : DOFLinxTrigger.dll à côté de PinballFX-Win64-Shipping.exe, et ce processus dans PROCESSES= ;
//   - Pinball M (Midnight) : la DLL à côté de PinballM-Win64-Shipping.exe, et ce processus dans PROCESSES_LINX= ;
//   - Pinball FX3 : sa page n'est pas écrite. Son processus va dans PROCESSES=, sous le nom de l'exécutable
//     installé : « Pinball FX Classic » depuis avril 2026, « Pinball FX3 » avant (notes de DOFLinx 9.15).
// Pinball FX et Midnight activent aussi DOFLinx dans leurs réglages (onglet Cabinet). Pinball FX l'écrit dans
// PinballFX\Mods\Cabinet\DOFLinxSettings.ini (IsEnabled) ; coupé, DOFLinx est lancé mais rien ne s'allume (relevé
// sur une borne le 13/12/2026). Midnight n'a pas ce fichier : rien n'en est dit.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileDigest } from './boundedread';
import type { DofDll } from './doflinx-dof';
import { t } from './i18n';
import { IniDocument } from './ini';
import { rewriteCabinetIni } from './pinballfx-cabinet';
import { pinballFx3ExeIn } from './pinballfx3-folder';

export const DOFLINX_EXE = 'DOFLinx.exe';
/** Envoie une commande à DOFLinx qui tourne : « QUIT » le ferme proprement. */
export const DOFLINX_MSG_EXE = 'DOFLinxMsg.exe';
export const DOFLINX_INI = 'DOFLinx.INI';
export const DOFLINX_TRIGGER_DLL = 'DOFLinxTrigger.dll';

/** Les jeux de Zen que DOFLinx accompagne. */
export type DofLinxGame = 'pinballfx' | 'pinballfxmidnight' | 'pinballfx3';

interface DofLinxGameRule {
  /** Processus que DOFLinx doit surveiller, sans « .exe » ; undefined : pas trouvé dans ce dossier. */
  process(gameDir: string | undefined): string | undefined;
  /** La clé de DOFLinx.INI qui doit le nommer. */
  key: 'PROCESSES' | 'PROCESSES_LINX';
  /** Où DOFLinxTrigger.dll doit être, depuis le dossier du jeu ; undefined : ce jeu n'en veut pas. */
  triggerDir?: string[];
  /** Le réglage DOFLinx du jeu lui-même, depuis son dossier. */
  settings?: string[];
}

const SETTINGS = ['Mods', 'Cabinet', 'DOFLinxSettings.ini'];

/** Ce que DOFLinx demande pour chaque jeu. */
const RULES: Record<DofLinxGame, DofLinxGameRule> = {
  pinballfx: { process: () => 'PinballFX-Win64-Shipping', key: 'PROCESSES', triggerDir: ['PinballFX', 'Binaries', 'Win64'], settings: ['PinballFX', ...SETTINGS] },
  pinballfxmidnight: { process: () => 'PinballM-Win64-Shipping', key: 'PROCESSES_LINX', triggerDir: ['PinballM', 'Binaries', 'Win64'], settings: ['PinballM', ...SETTINGS] },
  pinballfx3: {
    process: (gameDir) => {
      const exe = gameDir ? pinballFx3ExeIn(gameDir) : undefined;
      return exe ? path.basename(exe).replace(/\.exe$/i, '') : undefined;
    },
    key: 'PROCESSES',
  },
};

const settingsFile = (game: DofLinxGame, gameDir: string): string | undefined => {
  const rel = RULES[game].settings;
  return rel ? path.join(gameDir, ...rel) : undefined;
};

/** DOFLinx dans les réglages du jeu : allumé, coupé ; undefined si le jeu n'a pas écrit ce réglage. */
export function dofLinxGameSetting(game: DofLinxGame, gameDir: string): 'on' | 'off' | undefined {
  const file = settingsFile(game, gameDir);
  let value: string | undefined;
  if (file)
    rewriteCabinetIni(file, (text) => {
      value = IniDocument.parse(text).get('DOFLinx', 'IsEnabled')?.trim().toLowerCase();
      return undefined;
    });
  return value === 'true' ? 'on' : value === 'false' ? 'off' : undefined;
}

/** Change ce réglage du jeu, s'il l'a écrit ; jamais sans l'appui du joueur. Dit s'il a changé. */
export function setDofLinxGameSetting(game: DofLinxGame, gameDir: string, on: boolean): boolean {
  const file = settingsFile(game, gameDir);
  if (!file || dofLinxGameSetting(game, gameDir) !== (on ? 'off' : 'on')) return false;
  return Boolean(
    rewriteCabinetIni(file, (text) => {
      const doc = IniDocument.parse(text);
      doc.set('DOFLinx', 'IsEnabled', on ? 'True' : 'False');
      return doc.toString();
    }),
  );
}

/** Le jeu a-t-il une DLL de déclenchement à recevoir (Pinball FX et Midnight ; pas FX3) ? Son chemin dans le jeu. */
export function dofLinxTriggerFile(game: DofLinxGame, gameDir: string): string | undefined {
  const { triggerDir } = RULES[game];
  return triggerDir ? path.join(gameDir, ...triggerDir, DOFLINX_TRIGGER_DLL) : undefined;
}

/**
 * DOFLinx.INI de ce dossier : à côté de DOFLinx.exe, ou dans config\ (là où l'archive officielle le met
 * depuis la V10) ; DOFLinx cherche aux deux endroits. undefined : aucun.
 */
export function dofLinxIniFile(dir: string): string | undefined {
  return [path.join(dir, DOFLINX_INI), path.join(dir, 'config', DOFLINX_INI)].find((f) => fs.existsSync(f));
}

const sameContent = (a: string, b: string): boolean => {
  try {
    return fs.statSync(a).size === fs.statSync(b).size && fileDigest(a, 'sha256') === fileDigest(b, 'sha256');
  } catch {
    return false;
  }
};

/**
 * DOFLinxTrigger.dll dans le jeu : 'same', celle de ce DOFLinx ; 'other', une autre version (ou celle d'un
 * autre DOFLinx) ; 'present', là mais sans rien pour comparer ; 'absent'. undefined : ce jeu n'en veut pas.
 */
export function dofLinxTriggerState(dir: string, game: DofLinxGame, gameDir: string): 'same' | 'other' | 'present' | 'absent' | undefined {
  const target = dofLinxTriggerFile(game, gameDir);
  if (!target) return undefined;
  if (!fs.existsSync(target)) return 'absent';
  const source = path.join(dir, DOFLINX_TRIGGER_DLL);
  if (!fs.existsSync(source)) return 'present';
  return sameContent(source, target) ? 'same' : 'other';
}

/** Dossiers où DOFLinx s'installe d'habitude (sa documentation : C:\DOFLinx). */
export function dofLinxCandidates(drives: string[] = ['C', 'D', 'E']): string[] {
  return drives.flatMap((d) => [path.win32.join(`${d}:\\`, 'DOFLinx'), path.win32.join(`${d}:\\`, 'DirectOutput', 'DOFLinx')]);
}

/** Le dossier de DOFLinx : celui d'un DOFLinx qui tourne, sinon le premier dossier habituel qui l'a. */
export function findDofLinxDir(running?: string, candidates = dofLinxCandidates()): string | undefined {
  if (running && fs.existsSync(running)) return path.dirname(running);
  return candidates.find((dir) => fs.existsSync(path.join(dir, DOFLINX_EXE)));
}

/**
 * DOFLinx.INI lu en clés et valeurs : « CLÉ=a,b » donne la clé en majuscules et ses valeurs, une même clé
 * répétée les ajoute. Les lignes commençant par « # » ou « ; » sont des commentaires.
 */
export function parseDofLinxIni(text: string): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#') || line.startsWith(';')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim().toUpperCase();
    const values = line
      .slice(eq + 1)
      .split(',')
      .map((v) => v.trim())
      .filter(Boolean);
    out.set(key, [...(out.get(key) ?? []), ...values]);
  }
  return out;
}

/** Un manque de la configuration, pour un jeu. */
export type DofLinxProblem = 'no-ini' | 'no-process' | 'no-trigger' | 'other-trigger' | 'game-off' | 'wrong-bits';

export interface DofLinxCheck {
  dir: string;
  exe: string;
  /** DOFLinxMsg.exe, s'il est là : il ferme DOFLinx proprement. */
  msg?: string;
  /** Les manques relevés ; vide : tout ce qui se lit d'ici est en place. */
  problems: DofLinxProblem[];
  /** Ce que la règle attend (pour les textes). */
  process?: string;
  key?: string;
  triggerDir?: string;
  /** La DirectOutput.dll qui ferait tomber DOFLinx, et ce qu'il lui faudrait ('wrong-bits', doflinx-dof.ts). */
  wrongDll?: DofDll & { bits: 32 | 64 };
}

const hasValue = (values: string[] | undefined, wanted: string) => (values ?? []).some((v) => v.replace(/\.exe$/i, '').toLowerCase() === wanted.toLowerCase());

/** Ce qui manque à DOFLinx (dans `dir`) pour le jeu installé dans `gameDir`, sans rien écrire. */
export function checkDofLinx(dir: string, game: DofLinxGame, gameDir: string | undefined): DofLinxCheck {
  const exe = path.join(dir, DOFLINX_EXE);
  const msgPath = path.join(dir, DOFLINX_MSG_EXE);
  const base = { dir, exe, ...(fs.existsSync(msgPath) ? { msg: msgPath } : {}) };
  const rule = RULES[game];
  const problems: DofLinxProblem[] = [];
  let text: string | undefined;
  try {
    text = fs.readFileSync(dofLinxIniFile(dir) ?? path.join(dir, DOFLINX_INI), 'utf8');
  } catch {
    problems.push('no-ini');
  }
  const watched = rule.process(gameDir);
  if (text !== undefined && watched && !hasValue(parseDofLinxIni(text).get(rule.key), watched)) problems.push('no-process');
  const triggerDir = gameDir && rule.triggerDir ? path.join(gameDir, ...rule.triggerDir) : undefined;
  const trigger = gameDir ? dofLinxTriggerState(dir, game, gameDir) : undefined;
  if (trigger === 'absent') problems.push('no-trigger');
  if (trigger === 'other') problems.push('other-trigger');
  if (gameDir && dofLinxGameSetting(game, gameDir) === 'off') problems.push('game-off');
  return { ...base, problems, ...(watched ? { process: watched } : {}), key: rule.key, ...(triggerDir ? { triggerDir } : {}) };
}

/** Le manque dit au joueur : quoi faire, et où. */
export function dofLinxProblemText(problem: DofLinxProblem, check: DofLinxCheck): string {
  switch (problem) {
    case 'no-ini':
      return t('{file} introuvable dans {dir} : DOFLinx ne saura pas quel jeu suivre.', { file: DOFLINX_INI, dir: check.dir });
    case 'no-process':
      return t('Dans {file}, ajoute « {process} » à la ligne {key}=, puis relance DOFLinx.', { file: DOFLINX_INI, process: check.process ?? '', key: check.key ?? '' });
    case 'no-trigger':
      return t('{dll} manque dans {dir} : « Activer », sur l’écran DOFLinx, l’y copie.', { dll: DOFLINX_TRIGGER_DLL, dir: check.triggerDir ?? '' });
    case 'other-trigger':
      return t('{dll} de {dir} n’est pas celle de ce DOFLinx : « Activer », sur l’écran DOFLinx, la remplace.', { dll: DOFLINX_TRIGGER_DLL, dir: check.triggerDir ?? '' });
    case 'game-off':
      return t('DOFLinx est coupé dans les réglages du jeu : « Activer », sur l’écran DOFLinx, le rallume.');
    case 'wrong-bits':
      return t('DOFLinx n’est pas lancé, il afficherait une erreur : {dll} est en {found} bits et il lui en faut {needed}. Installe la dernière version de DOF (DirectOutput), qui contient les deux.', {
        dll: check.wrongDll?.path ?? '',
        found: check.wrongDll?.bits === 32 ? 64 : 32,
        needed: check.wrongDll?.bits ?? 64,
      });
  }
}
