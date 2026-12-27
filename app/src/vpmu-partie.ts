// Une partie d'une table VPMU (packages/core/src/vpmu.ts) avec le VPX d'essai 10.9 :
// - refusée par un message si quelque chose manque (plugin, scripts, ROM, machine jamais mise en route), plutôt
//   qu'une MsgBox de VPX derrière les écrans ;
// - VPinballX.ini de l'essai : [Plugin.VPMU] activé sur le dossier pinmame, [Plugin.PinMAME] coupé, le temps de la
//   partie (vpmuIniSettings, posé et remis par partie-ini.ts) ;
// - la machine réglée une fois d'avance (langue de Cyber Pinball, Free Play, volume des ROM) dans sa mémoire .nv,
//   après le prêt de la mémoire d'essai (vpx-essai-memoire.ts) : c'est la mémoire que VPMU lira.

import * as fs from 'node:fs';
import * as path from 'node:path';

import { IniDocument, nixNeedsVpmu, readSpikeSwitches, readVpmuMemory, readVpxScript, vpmuHighSwitches, vpmuSwitchRepair, SPIKE_VOLUME_TOP, t, vpmuNvFile, vpmuProblems, vpmuProblemText, vpmuVolumeMigration, vpmuVolumeTarget, writeFileAtomic, writeVpmuMemory, type SpikeFacts, type SpikeMemory, type TableEntry } from '@cyberpinball/core';

import { spikeFactsOf } from './unspike';
import { spikeStartValues } from './unspike-prepare';
import { trialMemoryFile, trialMemoryLent, trialMemoryStore } from './vpx-essai-memoire';

/**
 * Les faits VPMU d'une table VPX ; undefined : pas une table VPMU. Son script le dit (unspike.ts), ou à défaut son
 * layout Nixie `<table>.nix` qui dessine l'écran de VPMU.
 */
export function vpmuFactsOf(table: TableEntry, dataDir: string): SpikeFacts | undefined {
  if (table.emulator !== 'vpx') return undefined;
  const facts = spikeFactsOf(table, dataDir);
  if (facts) return facts.engine === 'vpmu' ? facts : undefined;
  const nix = path.join(path.dirname(table.file), `${path.basename(table.file, path.extname(table.file))}.nix`);
  try {
    // Un layout fait quelques Ko : lu borné, jamais un gros fichier par erreur.
    if (fs.statSync(nix).size <= 256 * 1024 && nixNeedsVpmu(fs.readFileSync(nix, 'utf8'))) return { engine: 'vpmu' };
  } catch {
    // pas de layout : pas une table VPMU
  }
  return undefined;
}

/** Le dossier que VPMU reçoit : celui de PinMAME dans ce VPinballX.ini, sinon le dossier pinmame de Cyber Pinball. */
export function vpmuPinmamePath(iniText: string, root: string | undefined): string | undefined {
  const configured = IniDocument.parse(iniText).get('Plugin.PinMAME', 'PinMAMEPath')?.trim();
  return configured || (root ? path.join(root, 'pinmame') : undefined);
}

/**
 * Message qui remplace la partie (même forme que spikeRefusal) ; undefined : rien ne manque, et la partie activera
 * le plugin (frontend.ts pose vpmuIniSettings exactement dans ce cas : VPX d'essai, pas d'autre VPX, dossier PinMAME).
 */
export function vpmuRefusal(o: { facts: SpikeFacts; vpxExe: string | undefined; trialVersion: string | undefined; otherVpx?: string; pinmamePath: string | undefined; dataDir: string; tableFile?: string }): { title: string; lines: string[] } | undefined {
  const store = o.trialVersion ? trialMemoryStore(o.dataDir, o.trialVersion) : undefined;
  const pinmamePath = o.pinmamePath;
  const problems = vpmuProblems(o.facts, {
    vpxExe: o.vpxExe,
    ...(o.tableFile && { tableFile: o.tableFile }),
    ...(o.trialVersion && { vpxVersion: o.trialVersion }),
    ...(o.otherVpx && { otherVpx: o.otherVpx }),
    pinmamePath,
    ...(store && pinmamePath && { keptNv: (rom: string) => trialMemoryFile(store, pinmamePath, path.relative(pinmamePath, vpmuNvFile(pinmamePath, rom))) }),
  });
  if (!problems.length) return undefined;
  const texts = problems.map(vpmuProblemText);
  return { title: texts[0]!.title, lines: [...texts.map((p) => p.detail), t('Valider ou Retour : revenir au front-end.')] };
}

/**
 * Où est maintenant la mémoire de cette machine : dans le dossier pinmame pendant un prêt de la mémoire d'essai,
 * sinon gardée avec la mémoire d'essai (VPMU n'existe qu'au VPX d'essai) ; jamais gardée : dans le dossier pinmame.
 */
export function vpmuCurrentNv(o: { store: string | undefined; pinmamePath: string; rom: string }): string {
  const live = vpmuNvFile(o.pinmamePath, o.rom);
  if (!o.store || trialMemoryLent(o.store)) return live;
  const kept = trialMemoryFile(o.store, o.pinmamePath, path.relative(o.pinmamePath, live));
  return fs.existsSync(kept) ? kept : live;
}

function readJson<T>(file: string): T | undefined {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8')) as T;
  } catch {
    return undefined;
  }
}

const doneFile = (dataDir: string) => path.join(dataDir, 'vpmu', 'machines.json');

/**
 * Une machine déjà réglée : la date (une simple chaîne avant vpmuVolumeTarget, quand le volume pouvait être baissé
 * sous sa valeur d'usine), ou la date et la règle du volume appliquée (2 : vpmuVolumeTarget jusqu'à 64 ; 3 : plafonnée
 * à 63, SPIKE_VOLUME_TOP).
 */
type VpmuDone = string | { at: string; volume: number };
const VOLUME_RULE = 3;

/** Ce que Cyber Pinball pose d'avance sur une machine VPMU : la règle d'UnSpike, le volume jamais sous l'usine. */
export function vpmuStartValues(memory: SpikeMemory, language: string): { language?: number; freePlay?: number; volume?: number } {
  const values = spikeStartValues(memory, language);
  if (memory.kind === 'read' && memory.settings.volume) values.volume = vpmuVolumeTarget(memory.settings.volume);
  return values;
}

const volumeText = (v: number, max: number) => `${v} sur ${max}`; // i18n-ignore : journal

/**
 * Règle d'avance la machine de ce jeu (langue, Free Play, volume), une fois : le joueur la règle ensuite à son goût.
 * Une machine réglée par une règle d'avant voit seulement son volume mis à la cible, s'il est encore un ancien
 * préréglage (vpmuVolumeMigration).
 * Le fichier d'avant la première écriture est gardé sous <données>\vpmu\origine. Ne lève jamais.
 */
export function prepareVpmuMachine(o: { dataDir: string; pinmamePath: string; rom: string; language: string; log?(line: string): void }): void {
  const log = (line: string) => o.log?.(line);
  const nv = vpmuNvFile(o.pinmamePath, o.rom);
  try {
    const done = readJson<Record<string, VpmuDone>>(doneFile(o.dataDir)) ?? {};
    const before = done[o.rom];
    if (before && typeof before !== 'string' && before.volume >= VOLUME_RULE) return;
    if (!fs.existsSync(nv)) return void log(`VPMU (${o.rom}) : pas de mémoire de la machine, rien à régler.`); // i18n-ignore : journal
    const memory = readVpmuMemory(nv);
    if (memory.kind !== 'read') return void log(`VPMU (${o.rom}) : mémoire de la machine pas comprise (${memory.kind === 'unknown' ? memory.reason : 'absente'}), rien n'est réglé.`); // i18n-ignore : journal
    if (memory.saved === false) log(`VPMU (${o.rom}) : mise en route de la machine pas enregistrée, le jeu peut la redemander.`); // i18n-ignore : journal
    const volume = memory.settings.volume;
    let line: string;
    if (before) {
      // Déjà réglée : seul le volume de l'ancien préréglage change, le reste est au joueur.
      const raised = volume ? vpmuVolumeMigration(volume) : undefined;
      if (volume && raised !== undefined) {
        const written = writeVpmuMemory(nv, { volume: raised }, path.join(o.dataDir, 'vpmu', 'origine', `${o.rom}.nv`));
        if (!written.ok) return void log(`VPMU (${o.rom}) : volume pas changé (${written.reason}).`); // i18n-ignore : journal
        line = `VPMU (${o.rom}) : volume ${raised > volume.value ? 'relevé' : 'ramené'} de ${volumeText(volume.value, volume.max)} à ${volumeText(raised, volume.max)} (préréglage d'avant ; jamais sous la valeur d'usine ${volume.stern}, jamais au-dessus de ${SPIKE_VOLUME_TOP}).`; // i18n-ignore : journal
      } else {
        line = `VPMU (${o.rom}) : volume gardé à ${volume ? volumeText(volume.value, volume.max) : '?'} (choix du joueur ou déjà à la valeur d'usine).`; // i18n-ignore : journal
      }
    } else {
      const values = vpmuStartValues(memory, o.language);
      const written = writeVpmuMemory(nv, values, path.join(o.dataDir, 'vpmu', 'origine', `${o.rom}.nv`));
      if (!written.ok) return void log(`VPMU (${o.rom}) : machine pas réglée (${written.reason}).`); // i18n-ignore : journal
      const volumeNote = volume && values.volume !== undefined ? `, volume ${volumeText(volume.value, volume.max)} → ${volumeText(values.volume, volume.max)}` : '';
      line = `VPMU (${o.rom}) : machine réglée d'avance (${written.changed.length ? written.changed.join(', ') : 'déjà à ces valeurs'}${volumeNote}).`; // i18n-ignore : journal
    }
    done[o.rom] = { at: typeof before === 'string' ? before : before ? before.at : new Date().toISOString(), volume: VOLUME_RULE };
    fs.mkdirSync(path.dirname(doneFile(o.dataDir)), { recursive: true });
    writeFileAtomic(doneFile(o.dataDir), JSON.stringify(done, null, 2) + '\n');
    log(line);
  } catch (error) {
    log(`VPMU (${o.rom}) : machine pas réglée (${(error as Error).message}).`); // i18n-ignore : journal
  }
}

/** Le script que VPX lira pour cette table : le .vbs posé à côté, qui passe devant celui du .vpx. */
function besideScript(table: TableEntry): string {
  return table.file.replace(/\.vpx$/i, '.vbs');
}

/**
 * Avant chaque partie d'une table VPMU : les numéros de contact « 1000 + id » que vpmu-patcher a laissés dans le script
 * (vpmu-switches.ts ; Guardians : `PadGrootStack.InitSw 0, 1071…1074`, bille jamais rendue par Groot) remplacés par
 * ceux de la machine, lus dans sa ROM. Répare aussi les tables converties avant cette règle. Seul le .vbs posé à côté de
 * la table est réécrit (l'original gardé une fois sous <données>\vpmu\origine) ; un script dans le .vpx est seulement
 * signalé. Ce qui reste au-dessus de 1000 sans être un contact de la machine est dit au journal. Ne lève jamais.
 */
export function repairVpmuSwitches(o: { table: TableEntry; dataDir: string; pinmamePath: string; rom: string | undefined; log?(line: string): void }): void {
  const log = (line: string) => o.log?.(line);
  const who = `VPMU (${o.table.id})`;
  try {
    const file = besideScript(o.table);
    const beside = fs.existsSync(file);
    const text = beside ? fs.readFileSync(file, 'latin1') : readVpxScript(o.table.file); // lecture entière : script .vbs d'une table
    if (text === undefined) return;
    const high = vpmuHighSwitches(text);
    if (!high.length) return;
    const romZip = o.rom ? path.join(o.pinmamePath, 'roms', `${o.rom}.zip`) : undefined;
    const switches = romZip && fs.existsSync(romZip) ? readSpikeSwitches(romZip) : undefined;
    if (!switches) return void log(`${who} : contacts ${high.join(', ')} au-dessus de 1000 dans le script, que VPMU ignore s'ils ne sont pas à la machine ; table des contacts de la ROM ${romZip ? 'illisible' : 'absente'}, rien n'est corrigé.`); // i18n-ignore : journal
    const repair = vpmuSwitchRepair(text, switches);
    if (repair.unknown.length) log(`${who} : contacts ${repair.unknown.join(', ')} dans le script, inconnus de la machine ${o.rom} : VPMU les ignore, le jeu ne les verra jamais (carte du patcheur à corriger).`); // i18n-ignore : journal
    if (!repair.changed.length) return;
    const list = repair.changed.map((c) => `${c.from} → ${c.to} (${c.name})`).join(', ');
    if (!beside) return void log(`${who} : numérotation du patcheur restée dans le script du .vpx (${list}) : non corrigée, le script n'est pas à côté de la table.`); // i18n-ignore : journal
    const kept = path.join(o.dataDir, 'vpmu', 'origine', path.basename(file));
    if (!fs.existsSync(kept)) {
      fs.mkdirSync(path.dirname(kept), { recursive: true });
      fs.copyFileSync(file, kept);
    }
    writeFileAtomic(file, Buffer.from(repair.text, 'latin1'));
    log(`${who} : contacts du patcheur renumérotés pour VPMU dans ${path.basename(file)} : ${list} (original gardé : ${kept}).`); // i18n-ignore : journal
  } catch (error) {
    log(`${who} : contacts du script pas vérifiés (${(error as Error).message}).`); // i18n-ignore : journal
  }
}
