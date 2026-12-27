// DMD réel pendant un jeu de Zen : ce qui le laisse noir alors que VPX l'allume.
//
// Quatre rapports de joueurs (décembre 2026) : PIN2DMD noir sur Pinball FX et Pinball FX3. Cyber Pinball lâche
// la carte avant la partie (dmd-server.ts), mais c'est le jeu, ou dmdext, qui doit l'allumer ensuite :
// - Pinball FX parle à la carte par DmdDevice64.dll, si « External DMD Device » est activé dans le jeu
//   ([DotMatrixWindow] ExternalDevice de son Mods\Cabinet\Settings.ini ; nom de clé lu dans l'exécutable du jeu).
//   La DLL de DMD Extensions lit DMDDEVICE_CONFIG, sinon le DmdDevice.ini à côté d'elle ; une section
//   matérielle sans « enabled = true » reste éteinte (source de dmd-extensions, Configuration.cs).
// - Pinball FX3 n'envoie rien à une carte : « dmdext mirror --source=pinballfx3 » le recopie (README de
//   dmd-extensions), et Cyber Pinball ne le lance pas.
//
// Lecture seule. Un constat n'est affirmé que sur une valeur lue : fichier absent, illisible, clé du jeu
// absente (son défaut n'est pas établi) ou DLL dont on ne sait pas laquelle le jeu charge = rien à l'écran.
// Le journal d'avant partie dit ce qui a été lu, pour que les rapports le montrent.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { readWholeFile } from './boundedread';
import { detectHardwareDmds, hardwareDmdChoice, zedmdDoubt, type DmdPortHints, type HardwareDmdModel, type HardwareDmdSetup } from './dmd';
import { t } from './i18n';
import { IniDocument } from './ini';
import type { ObservedUsbDevice } from './model';
import { PINBALLFX_CABINET_SETTINGS } from './pinballfx-cabinet';

export type ZenDmdGame = 'pinballfx' | 'pinballfx3';

/** Sections de DmdDevice.ini qui allument chaque carte. */
const SECTIONS: Record<HardwareDmdModel, readonly string[]> = {
  PIN2DMD: ['pin2dmd'],
  ZeDMD: ['zedmd', 'zedmdhd', 'zedmdwifi', 'zedmdhdwifi'],
  Pixelcade: ['pixelcade'],
  PinDMD3: ['pindmd3'],
};

export interface ZenDmdFacts {
  /** DMD réels de la borne : reconnus (et pas réglés sur « non ») ou réglés sur « oui ». */
  models: HardwareDmdModel[];
  /** Pinball FX installé ; settings : texte de son Settings.ini, undefined s'il est absent ou illisible. */
  pinballFx?: { settings?: string };
  /** Le DmdDevice.ini que DmdDevice64.dll lira, quand on sait lequel et qu'il se lit. */
  dmdIni?: { file: string; text: string };
  pinballFx3: boolean;
}

export interface ZenDmdFault {
  game: 'pinballfx';
  cause: 'external-device' | 'ini-disabled';
  /** La conséquence et la marche à suivre, en clair. */
  message: string;
}

/** Les DMD réels que la borne a : aucun, rien n'est à signaler. */
export function zenDmdModels(devices: ObservedUsbDevice[], setup: HardwareDmdSetup | undefined, hints?: DmdPortHints): HardwareDmdModel[] {
  const models = new Set<HardwareDmdModel>();
  for (const d of detectHardwareDmds(devices)) {
    if (hardwareDmdChoice(setup, d.model) !== 'off' && !zedmdDoubt(d, hints, setup)) models.add(d.model);
  }
  for (const [model, choice] of Object.entries(setup?.models ?? {})) if (choice === 'on') models.add(model as HardwareDmdModel);
  return [...models];
}

/** [DotMatrixWindow] ExternalDevice tel qu'écrit ; undefined : absent. */
export function pinballFxExternalDevice(settings: string): string | undefined {
  return IniDocument.parse(settings).get('DotMatrixWindow', 'ExternalDevice')?.trim() || undefined;
}

/** DMD Extensions lit un booléen « true » ou « false » ; tout le reste vaut éteint. */
function enabled(doc: IniDocument, section: string): boolean {
  return /^true\b/i.test(doc.get(section, 'enabled')?.trim() ?? '');
}

export function zenDmdFaults(facts: ZenDmdFacts): ZenDmdFault[] {
  if (!facts.models.length) return [];
  const faults: ZenDmdFault[] = [];
  const model = facts.models.join(' / ');
  if (facts.pinballFx) {
    const value = facts.pinballFx.settings === undefined ? undefined : pinballFxExternalDevice(facts.pinballFx.settings);
    if (value !== undefined && /^false$/i.test(value)) {
      faults.push({
        game: 'pinballfx',
        cause: 'external-device',
        message: t('Pinball FX : « External DMD Device » est désactivé dans le jeu, qui n’envoie donc rien au {model} : il reste noir. Dans Pinball FX : Réglages > Cabinet Support > Dotmatrix Window, choisis « External DMD Device ».', { model }),
      });
    }
    if (facts.dmdIni) {
      const doc = IniDocument.parse(facts.dmdIni.text);
      const lit = facts.models.some((m) => SECTIONS[m].some((s) => enabled(doc, s)));
      if (!lit) {
        const sections = facts.models.map((m) => `[${SECTIONS[m][0]}]`).join(', ');
        faults.push({
          game: 'pinballfx',
          cause: 'ini-disabled',
          message: t('Pinball FX : {file} n’allume pas le {model}, qui reste noir avec DMD Extensions. Dans ce fichier, mets « enabled = true » sous {sections}, puis relance la table.', { file: facts.dmdIni.file, model, sections }),
        });
      }
    }
  }
  return faults;
}

/**
 * Pinball FX3 : ce qu'il faut pour que la carte s'allume. Une information, jamais un défaut : rien ne dit si
 * le joueur lance déjà dmdext, la Santé resterait en alerte pour toujours.
 */
export function zenDmdFx3Note(facts: ZenDmdFacts): string | undefined {
  if (!facts.models.length || !facts.pinballFx3) return undefined;
  const model = facts.models.join(' / ');
  return t('Pinball FX3 n’allume pas lui-même le {model} : il faut DMD Extensions à côté du jeu ({command}), et Cyber Pinball ne le lance pas. Si tu le lances déjà, rien à faire.', { model, command: 'dmdext mirror --source=pinballfx3 --no-virtual' });
}

/** Ce qui a été lu avant une partie, pour le journal ; undefined : aucun DMD réel. */
export function zenDmdJournal(game: ZenDmdGame, facts: ZenDmdFacts): string | undefined {
  if (!facts.models.length) return undefined;
  const parts = [`DMD réel : ${facts.models.join(', ')}`]; // i18n-ignore : journal
  if (game === 'pinballfx') {
    const settings = facts.pinballFx?.settings;
    parts.push(
      settings === undefined
        ? `${PINBALLFX_CABINET_SETTINGS} du jeu absent ou illisible` // i18n-ignore : journal
        : `ExternalDevice = ${pinballFxExternalDevice(settings) ?? 'absent'}`, // i18n-ignore : journal
    );
    if (facts.dmdIni) {
      const doc = IniDocument.parse(facts.dmdIni.text);
      const values = facts.models.map((m) => `[${SECTIONS[m][0]}] enabled = ${doc.get(SECTIONS[m][0]!, 'enabled')?.trim() || 'absent'}`);
      parts.push(`${facts.dmdIni.file} : ${values.join(', ')}`);
    } else {
      parts.push('DmdDevice.ini lu par le jeu : pas déterminé'); // i18n-ignore : journal
    }
  }
  const said = game === 'pinballfx' ? zenDmdFaults(facts).map((f) => f.message) : [zenDmdFx3Note(facts)].filter(Boolean);
  return `DMD externe : ${[...parts, ...said].join(' ; ')}`; // i18n-ignore : journal
}

/** Le texte d'un .ini de Windows : UTF-16 (marque FF FE, ce qu'écrit un jeu Unreal) ou UTF-8. */
function readIniText(file: string): string | undefined {
  try {
    // Un .ini de quelques ko : au-delà d'1 Mo, ce n'en est pas un, et il n'est pas lu.
    const bytes = readWholeFile(file, 1 << 20);
    if (bytes[0] === 0xff && bytes[1] === 0xfe) return bytes.subarray(2).toString('utf16le');
    return bytes.toString('utf8').replace(/^\uFEFF/, '');
  } catch {
    return undefined;
  }
}

/**
 * Le DmdDevice.ini que DmdDevice64.dll lira : DMDDEVICE_CONFIG d'abord, sinon celui posé à côté de la DLL.
 * Pinball FX la cherche dans le dossier de VPinMAME et son sous-dossier DMDext ; l'ordre entre les deux n'est
 * pas établi : avec une DLL aux deux endroits, ou aucune, on ne conclut pas.
 */
export function zenDmdIniFile(vpinmameDir: string | undefined, env: Record<string, string | undefined>): string | undefined {
  if (env.DMDDEVICE_CONFIG) return env.DMDDEVICE_CONFIG;
  if (!vpinmameDir) return undefined;
  const dirs = [vpinmameDir, path.join(vpinmameDir, 'DMDext')].filter((dir) => fs.existsSync(path.join(dir, 'DmdDevice64.dll')));
  return dirs.length === 1 ? path.join(dirs[0]!, 'DmdDevice.ini') : undefined;
}

export function readZenDmdFacts(options: {
  models: HardwareDmdModel[];
  /** Dossier du mode borne de Pinball FX ; undefined : jeu pas installé. */
  pinballFxCabinetDir?: string;
  pinballFx3: boolean;
  /** Dossier de VPinMAME d'après le registre. */
  vpinmameDir?: string;
  env: Record<string, string | undefined>;
}): ZenDmdFacts {
  const facts: ZenDmdFacts = { models: options.models, pinballFx3: options.pinballFx3 };
  if (options.pinballFxCabinetDir) {
    const settings = readIniText(path.join(options.pinballFxCabinetDir, PINBALLFX_CABINET_SETTINGS));
    facts.pinballFx = settings === undefined ? {} : { settings };
    const file = zenDmdIniFile(options.vpinmameDir, options.env);
    const text = file ? readIniText(file) : undefined;
    if (file && text !== undefined) facts.dmdIni = { file, text };
  }
  return facts;
}
