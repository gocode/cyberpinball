// Écriture de VPinballX.ini depuis le modèle de borne, partagée par le menu,
// l'assistant et la commande sync. Garde en mémoire les valeurs écrites pour
// reconnaître ensuite une clé gérée changée à la main (jamais écrasée en silence).
// Les sorties audio et les périphériques USB (DMD réels) sont relus à chaque fois,
// comme les écrans. Chaque configuration de borne a son VPinballX.ini : celle qui
// correspond aux écrans branchés est reconnue avant chaque synchronisation.

import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  cabinetJoystickHids,
  mirrorRenamedVpxActions,
  writeFileAtomic,
  configIniPath,
  FRONT_REAR_VPX_PATCH,
  findGlobalDmdFolders,
  loadCabinet,
  prepareScoreViewLayouts,
  readJsonFile,
  selectConfiguration,
  writeVpxSync,
  type Cabinet,
  type ConfigurationSelection,
  type Locations,
  type ObservedAudioOutput,
  type ObservedDisplay,
  type ObservedUsbDevice,
  type VpxProfile,
  type VpxSyncWrite,
  vpxDrivesPin2dmd,
} from '@cyberpinball/core';
import { probeAudioOutputs, probeUsbDevices } from '@cyberpinball/win-displays';
import { readDof } from './dof-files';
import { readVpxLogTail, vpxLogPath } from './dmd-hints';
import { dmdServerForVpx } from './dmd-server';
import { dmdHolderNames, withPin2dmdProbe } from './pin2dmd-probe';
import { backglassFacts, backupDir, locations, vpxInstall } from './paths';
import { vpxCorrigeInPlace } from './vpx-corrige';
import { vpxInUse } from './vpx-essai';
import { playerLightLog, playerVpxSettings } from './vpx-lumiere';

export type VpxIniSync = VpxSyncWrite;

export function syncVpxIni(
  dataDir: string,
  iniPath: string,
  cabinet: Cabinet,
  displays: ObservedDisplay[],
  profile: VpxProfile,
  /** Reprendre la main sur les clés changées à la main : toutes, ou celles pour lesquelles la fonction répond oui. */
  overwriteManual: boolean | ((id: string) => boolean) = false,
  audio: ObservedAudioOutput[] | undefined = cabinet.audio ? audioOutputs() : undefined,
  /** Étape de l'assistant refaite seule : seulement ces clés écrites (SyncOptions.only). */
  only?: (id: string) => boolean,
): VpxIniSync {
  const loc = locations();
  const root = loc.root;
  const scoreview = scoreViewLayouts(loc, dataDir);
  const backglass = backglassFacts(loc);
  const folders = { ...(root ? findGlobalDmdFolders(root) : {}), ...(scoreview && { scoreview }) };
  const result = writeVpxSync(
    dataDir,
    iniPath,
    cabinet,
    displays,
    profile,
    {
      overwriteManual,
      audio,
      frontRearSound: vpxFrontRearSound(loc),
      usb: usbDevices(),
      dmdServer: dmdServerForVpx(),
      vpxPin2dmd: vpxDrivesPin2dmd(vpxInstall(loc)?.version),
      dmdHolders: dmdHolderNames(),
      vpxLog: readVpxLogTail(vpxLogPath(loc)),
      folders,
      dof: readDof(loc),
      hidNames: cabinetJoystickHids(cabinet),
      only,
      installedPlugins: backglass.installed,
      ...(backglass.defaultIni && { defaultIni: backglass.defaultIni }),
      // La lumière que le joueur imposait dans son VPX habituel, reprise une fois (vpx-lumiere.ts).
      playerVpx: () => playerVpxSettings([...(root ? [root] : []), path.dirname(iniPath)]),
    },
    backupDir(dataDir),
  );
  if (result.plan.playerLight && !result.plan.findings.some((f) => f.severity === 'blocking')) console.log(playerLightLog(result.plan.playerLight));
  mirrorTrialActions(loc, iniPath);
  return result;
}

/** VPX d'essai 10.9.0 : les actions qu'il a renommées reçoivent les mêmes boutons sous leur nouveau nom. */
function mirrorTrialActions(loc: Locations, iniPath: string): void {
  const used = vpxInUse(loc);
  if (!used?.trial || !used.version.startsWith('10.9.') || !fs.existsSync(iniPath)) return;
  const text = mirrorRenamedVpxActions(fs.readFileSync(iniPath, 'utf8'));
  if (text !== undefined) writeFileAtomic(iniPath, text);
}

/**
 * Le VPX installé sait-il jouer le plateau en avant-arrière (Sound3D 6 et 7) ? Seulement le VPX corrigé
 * en place, à partir de la série FRONT_REAR_VPX_PATCH : le VPX officiel rendrait le plateau muet (audio.ts).
 */
export function vpxFrontRearSound(loc: Locations = locations()): boolean {
  const install = vpxInstall(loc);
  if (!install) return false;
  return (vpxCorrigeInPlace(path.dirname(install.exe), install.version, path.join(__dirname, '..')) ?? 0) >= FRONT_REAR_VPX_PATCH;
}

/**
 * Mises en page de ScoreView qui remplissent la fenêtre du DMD (scoreviewlayouts.ts), tirées de
 * celles de la version de VPX installée ; undefined sans VPX ou en cas d'échec (ScoreView garde les siennes).
 * VPX 10.9.0 : ScoreView devenu Nixie, mises en page .nix dans plugins\nixie\layouts, d'un autre format ;
 * plugins\scoreview\layouts n'existe plus, rien n'est préparé et Nixie garde les siennes.
 */
function scoreViewLayouts(loc: ReturnType<typeof locations>, dataDir: string): string | undefined {
  const exe = vpxInstall(loc)?.exe;
  if (!exe) return undefined;
  try {
    return prepareScoreViewLayouts(path.join(path.dirname(exe), 'plugins', 'scoreview', 'layouts'), dataDir);
  } catch (error) {
    console.log(`ScoreView : mises en page non préparées (${(error as Error).message}).`); // i18n-ignore : journal
    return undefined;
  }
}

/** VPinballX.ini de la configuration active : celui que lisent VPX, les réglages et l'assistant. */
export function activeVpxIni(loc: Locations = locations()): string {
  return configIniPath(loc.vpxIni, loadCabinet(loc.dataDir));
}

export interface ConfigurationSync {
  /** undefined : aucune borne configurée. */
  selection?: ConfigurationSelection;
  /** VPinballX.ini de la configuration retenue. */
  iniPath?: string;
  /** Absente quand l'utilisateur doit choisir la configuration. */
  sync?: VpxIniSync;
}

/**
 * Démarrage, avant chaque partie, commande sync : reconnaît la configuration
 * branchée, en fait la configuration active, puis remet son VPinballX.ini d'accord
 * avec les écrans. Ambiguïté ou aucune correspondance : rien n'est écrit.
 */
export function syncConfiguration(displays: ObservedDisplay[], profile: VpxProfile, overwriteManual: boolean | ((id: string) => boolean) = false): ConfigurationSync {
  const loc = locations();
  const selection = selectConfiguration(loc.dataDir, displays);
  if (selection?.repaired) console.log(`Écrans : taille remise à l’endroit dans le modèle de borne (écran tourné d’un quart de tour) : ${selection.repaired.join(' ; ')}.`); // i18n-ignore : journal
  const cabinet = selection?.configuration;
  if (!cabinet) return { selection };
  const iniPath = configIniPath(loc.vpxIni, cabinet);
  return { selection, iniPath, sync: syncVpxIni(loc.dataDir, iniPath, cabinet, displays, profile, overwriteManual) };
}

/**
 * Sorties audio actives ; undefined si le registre est illisible : les clés audio restent alors
 * telles quelles. CYBERPINBALL_AUDIO_OUTPUTS (fichier JSON) les remplace pour les tests sans
 * opérateur, ici comme dans l'assistant : la synchronisation suit les mêmes sorties que lui.
 */
export function audioOutputs(): ObservedAudioOutput[] | undefined {
  const fixture = process.env.CYBERPINBALL_AUDIO_OUTPUTS;
  if (fixture) return readJsonFile(fixture) as ObservedAudioOutput[];
  try {
    return probeAudioOutputs();
  } catch {
    return undefined;
  }
}

/**
 * Périphériques USB présents ; undefined si la liste est illisible : [Plugin.DMDUtil]
 * reste alors tel quel. CYBERPINBALL_USB_DEVICES (fichier JSON) les remplace pour les
 * tests sans opérateur, par exemple pour simuler un ZeDMD absent du PC.
 */
export function usbDevices(): ObservedUsbDevice[] | undefined {
  const fixture = process.env.CYBERPINBALL_USB_DEVICES;
  if (fixture) return readJsonFile(fixture) as ObservedUsbDevice[];
  try {
    // Le PIN2DMD porte le résultat de la dernière sonde (pin2dmd-probe.ts) : ce que VPX verra en l'ouvrant.
    return withPin2dmdProbe(probeUsbDevices());
  } catch {
    return undefined;
  }
}
