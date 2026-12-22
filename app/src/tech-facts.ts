// Relevé de la fiche technique (packages/core/src/techsheet.ts) : un script PowerShell sans fenêtre, en lecture seule,
// pour le PC et Windows (processeur, mémoire, carte graphique et son pilote, disques, réseau,
// redémarrage en attente, mode d'alimentation, mode Jeu, notifications, langue),
// DisplayConfig pour la connexion et les fréquences des écrans (probeDisplayLinks), la
// configuration de la borne pour les rôles, les boutons et le lanceur, VPinballX.ini et le dossier
// des plugins de VPX pour les logiciels, l'hôte pour Cyber Pinball lui-même.
//
// Le relevé ne lance rien de visible, ne demande aucune autorisation (UAC) et ne bloque pas le
// menu : le script tourne à part, jusqu'à TECH_PROBE_MS. Une partie qui échoue reste absente.
// Le script passe par un fichier .ps1 lisible, jamais encodé, et ne liste pas les antivirus du
// poste : les deux ensemble ont fait prendre Cyber Pinball pour un cheval de Troie (powershell.ts).
// Les surcouches et logiciels de capture (RivaTuner, NVIDIA, Discord, Steam, OBS…) se reconnaissent à leurs
// processus et aux bibliothèques qu'ils ont chargées dans les processus de Cyber Pinball (leurs seuls modules
// sont lus) ; un antivirus ne se voit que par la bibliothèque qu'il y a injectée (paint-probe.ts, 11/12/2026).
// Hors Windows ou dans les essais (CYBERPINBALL_FICHE : un fichier JSON de TechFacts), rien n'est lu
// du système.

import { execFile } from 'node:child_process';
import { app, screen } from 'electron';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  edidPlaceholder,
  IniDocument,
  journalErrors,
  language,
  matchScreens,
  overlayModulePattern,
  overlayProcessPattern,
  parseTechProbe,
  powershellExe,
  powershellFileArgs,
  readJsonFile,
  readTextIfExists,
  writeFileAtomic,
  writeTempPowershellScript,
  type Cabinet,
  type ObservedDisplay,
  type RoleId,
  type TechDisplay,
  type TechFacts,
} from '@cyberpinball/core';
import { desktopDisplays } from './offscreen';

/** Le script ne dure jamais plus de 45 s (modules Storage et NetAdapter compris). */
export const TECH_PROBE_MS = 45_000;

/**
 * Le script de relevé (Windows PowerShell 5.1, sans profil) : un objet JSON, chaque partie dans son
 * propre try. Les dates sont écrites en ISO ; la sortie passe en UTF-8. Rien n'est modifié : ni registre
 * écrit, ni powercfg (coexistence.ts, FORBIDDEN_WINDOWS_CALLS).
 */
export function techProbeScript(own: { pids?: number[]; appDir?: string; exe?: string } = {}): string {
  const quote = (v: string) => v.replace(/'/g, "''");
  const pids = (own.pids ?? []).filter((n) => Number.isInteger(n) && n > 0).join(',');
  return String.raw`# i18n-ignore : script PowerShell
$ErrorActionPreference = 'SilentlyContinue'
$ProgressPreference = 'SilentlyContinue'
$r = @{}
$cpPids = @(${pids})
$appDir = '${quote(own.appDir ?? '')}'
$exeName = '${quote(own.exe ?? 'CyberPinball.exe')}'
function D($v) { if ($v -is [datetime]) { $v.ToString('o') } else { $null } }
try { $r.cpu = @(Get-CimInstance Win32_Processor | ForEach-Object { @{ name = $_.Name; cores = $_.NumberOfCores; threads = $_.NumberOfLogicalProcessors; mhz = $_.MaxClockSpeed } }) } catch {}
try {
  $os = Get-CimInstance Win32_OperatingSystem
  $mods = @(Get-CimInstance Win32_PhysicalMemory | ForEach-Object { @{ capacity = [double]$_.Capacity; speed = $_.ConfiguredClockSpeed } })
  $installed = ($mods | Measure-Object -Property capacity -Sum).Sum
  $total = if ($installed -gt 0) { $installed } else { [double]$os.TotalVisibleMemorySize * 1024 }
  $r.mem = @{ total = $total; free = [double]$os.FreePhysicalMemory * 1024; modules = $mods }
  $cv = Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion'
  $r.os = @{ name = $os.Caption; build = $os.BuildNumber; release = $cv.DisplayVersion; ubr = $cv.UBR; boot = (D $os.LastBootUpTime) }
} catch {}
try {
  $vram = @{}
  Get-ChildItem 'HKLM:\SYSTEM\CurrentControlSet\Control\Class\{4d36e968-e325-11ce-bfc1-08002be10318}' | ForEach-Object {
    $p = Get-ItemProperty $_.PSPath
    if ($p.DriverDesc -and $p.'HardwareInformation.qwMemorySize') { $vram[$p.DriverDesc] = [double]$p.'HardwareInformation.qwMemorySize' }
  }
  $r.gpu = @(Get-CimInstance Win32_VideoController | ForEach-Object { @{ name = $_.Name; driver = $_.DriverVersion; driverDate = (D $_.DriverDate); memory = $vram[$_.Name] } })
} catch {}
try { $b = Get-CimInstance Win32_BaseBoard; $bios = Get-CimInstance Win32_BIOS; $r.board = @{ maker = $b.Manufacturer; model = $b.Product; bios = $bios.SMBIOSBIOSVersion; biosDate = (D $bios.ReleaseDate) } } catch {}
try {
  $pds = @(Get-PhysicalDisk)
  $r.disks = @(Get-CimInstance Win32_LogicalDisk -Filter 'DriveType=3' | ForEach-Object {
    $model = $null; $bus = $null; $media = $null
    try {
      $d = Get-Partition -DriveLetter $_.DeviceID.TrimEnd(':') | Get-Disk
      $model = $d.FriendlyName; $bus = [string]$d.BusType
      $pd = $pds | Where-Object { [string]$_.DeviceId -eq [string]$d.Number } | Select-Object -First 1
      if ($pd) { $media = [string]$pd.MediaType }
    } catch {}
    @{ root = $_.DeviceID + '\'; label = $_.VolumeName; size = [double]$_.Size; free = [double]$_.FreeSpace; model = $model; bus = $bus; media = $media }
  })
} catch {}
try { $r.net = @(Get-NetAdapter -Physical | Where-Object { $_.Status -eq 'Up' } | ForEach-Object { @{ name = $_.Name; desc = $_.InterfaceDescription; bps = [double]$_.ReceiveLinkSpeed; media = [string]$_.PhysicalMediaType } }) } catch {}
$r.reboot = (Test-Path 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\WindowsUpdate\Auto Update\RebootRequired') -or (Test-Path 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Component Based Servicing\RebootPending')
try {
  # Lecture seule : le mode actif dans le registre, ses délais dans CIM (powercfg n'est jamais lancé).
  $g = (Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\Power\User\PowerSchemes').ActivePowerScheme
  $n = [string](Get-ItemProperty "HKLM:\SYSTEM\CurrentControlSet\Control\Power\User\PowerSchemes\$g").FriendlyName
  if ($n -like '@*') { $n = ($n -split ',')[-1] }
  $idx = @(Get-CimInstance -Namespace root\cimv2\power -ClassName Win32_PowerSettingDataIndex | Where-Object { $_.InstanceID -like "*$g*\AC\*" })
  function Get-AcIndex($setting) { $i = $idx | Where-Object { $_.InstanceID -like "*$setting*" } | Select-Object -First 1; if ($i) { [double]$i.SettingIndexValue } else { $null } }
  $r.power = @{ guid = $g; name = $n; sleep = (Get-AcIndex '29f6c1db-86da-48c5-9fdb-f2b67b1f44da'); screen = (Get-AcIndex '3c0bc021-c8a8-4e07-a973-6b14cbcb2b7e') }
} catch {}
$r.gameMode = (Get-ItemProperty 'HKCU:\Software\Microsoft\GameBar').AutoGameModeEnabled
$r.hags = (Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\GraphicsDrivers').HwSchMode
$r.toast = (Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\PushNotifications').ToastEnabled
try { $r.culture = (Get-Culture).Name } catch {}
# Ce qui change la présentation des fenêtres plein écran (lecture seule du registre).
try {
  $u = Get-ItemProperty 'HKCU:\Software\Microsoft\DirectX\UserGpuPreferences'
  $r.dxGlobal = [string]$u.DirectXUserGlobalSettings
  $r.gpuPref = @($u.PSObject.Properties | Where-Object { $_.Name -like "*$exeName" } | ForEach-Object { [string]$_.Value })
} catch {}
try {
  $r.compat = @(foreach ($hive in 'HKCU:', 'HKLM:') {
    $l = Get-ItemProperty "$hive\Software\Microsoft\Windows NT\CurrentVersion\AppCompatFlags\Layers"
    $l.PSObject.Properties | Where-Object { $_.Name -like "*$exeName" } | ForEach-Object { [string]$_.Value }
  })
} catch {}
try { $r.exploit = $null -ne (Get-ItemProperty "HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Image File Execution Options\$exeName").MitigationOptions } catch {}
# Surcouches et logiciels de capture : leurs processus, et les bibliothèques qu'ils ont chargées dans les
# processus de Cyber Pinball (les siens seulement ; aucun antivirus n'est interrogé, powershell.ts).
try {
  $names = @{}
  Get-Process | ForEach-Object { $names[$_.ProcessName] = 1 }
  $r.procs = @($names.Keys | Where-Object { $_ -match '^(${overlayProcessPattern()})$' })
} catch {}
try {
  $win = $env:SystemRoot
  $mods = @{}
  foreach ($id in $cpPids) {
    try {
      foreach ($m in (Get-Process -Id $id).Modules) {
        $f = [string]$m.FileName; $n = [string]$m.ModuleName
        if ($n -match '^(${overlayModulePattern()})') { $mods[$n] = 1 }
        elseif ($f -and -not $f.StartsWith($win, [StringComparison]::OrdinalIgnoreCase) -and -not ($appDir -and $f.StartsWith($appDir, [StringComparison]::OrdinalIgnoreCase))) { $mods[$n] = 1 }
      }
    } catch {}
  }
  $r.modules = @($mods.Keys | Select-Object -First 60)
} catch {}
try { $r.keyboard = @((Get-WinUserLanguageList)[0].InputMethodTips)[0] } catch {}
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$r | ConvertTo-Json -Depth 5 -Compress
`;
}

export const TECH_PROBE_SCRIPT = techProbeScript();

/** Lance le script ; sa sortie JSON brute, ou undefined (PowerShell absent, délai dépassé, sortie illisible). */
export function runTechProbe(own: { pids?: number[]; appDir?: string; exe?: string } = {}): Promise<unknown> {
  if (process.platform !== 'win32') return Promise.resolve(undefined);
  let file: string;
  try {
    file = writeTempPowershellScript(`releve-${process.pid}`, techProbeScript(own));
  } catch {
    return Promise.resolve(undefined);
  }
  return new Promise((resolve) => {
    execFile(
      powershellExe(),
      powershellFileArgs(file),
      { windowsHide: true, timeout: TECH_PROBE_MS, maxBuffer: 4 * 1024 * 1024, encoding: 'utf8' },
      (error, stdout) => {
        fs.rmSync(file, { force: true });
        try {
          const text = stdout.trim().replace(/^﻿/, '');
          resolve(text ? JSON.parse(text.slice(text.indexOf('{'))) : undefined);
        } catch {
          if (error) console.warn(`Fiche technique : relevé de Windows impossible (${error.message}).`); // i18n-ignore : journal
          resolve(undefined);
        }
      },
    );
  });
}

/** Lien d'un écran (win-displays, probeDisplayLinks). */
export interface DisplayLinkFacts {
  gdiName: string;
  connection?: TechDisplay['connection'];
  hz?: number;
  offeredMaxHz?: number;
  edidMaxHz?: number;
}

/**
 * Écrans de la fiche : ceux que Windows voit, avec leur rôle dans la configuration retenue
 * (par l'empreinte, comme la santé), leur lien et leurs fréquences.
 */
export function techDisplays(observed: ObservedDisplay[], links: DisplayLinkFacts[], cabinet: Cabinet | undefined, hdr?: TechCollectContext['hdr']): TechDisplay[] {
  const roleOf = new Map<ObservedDisplay, RoleId>();
  if (cabinet) {
    const { matched } = matchScreens(cabinet.screens, observed);
    for (const [role, fingerprint] of Object.entries(cabinet.roles) as [RoleId, string][]) {
      const hit = matched.get(fingerprint);
      if (hit && !roleOf.has(hit)) roleOf.set(hit, role);
    }
  }
  return observed.map((d) => {
    const link = links.find((l) => l.gdiName === d.gdiName);
    const cm = d.edid && d.edid.widthCm && d.edid.heightCm ? Math.hypot(d.edid.widthCm, d.edid.heightCm) : undefined;
    const mm = d.edid?.imageMm ? Math.hypot(d.edid.imageMm.width, d.edid.imageMm.height) / 10 : undefined;
    // Taille de remplissage (160 × 90 cm des téléviseurs LG) : la fiche ne l'affiche pas comme la sienne.
    const inches = (mm ?? cm) && !edidPlaceholder(d.edid) ? Math.round(((mm ?? cm)! / 2.54) * 10) / 10 : undefined;
    return {
      ...(roleOf.get(d) && { role: roleOf.get(d) }),
      name: d.edid?.monitorName || d.friendlyName || d.monitorDescription || d.gdiName,
      ...(inches && { inches }),
      width: d.bounds.width,
      height: d.bounds.height,
      ...(link?.hz && { hz: link.hz }),
      ...(link?.offeredMaxHz && { offeredMaxHz: link.offeredMaxHz }),
      ...(link?.edidMaxHz && { edidMaxHz: link.edidMaxHz }),
      ...(link?.connection && { connection: link.connection }),
      ...(d.edid?.manufacturer && /^[A-Z]{3}$/.test(d.edid.manufacturer) && { mfr: d.edid.manufacturer }),
      ...(d.scale && { scale: d.scale }),
      ...(hdr?.(d.bounds) && { hdr: true }),
      rotation: d.rotation,
      primary: d.primary,
    };
  });
}

/** Plugins de VPX : chaque dossier de plugins\ qui a un plugin.cfg, et son état dans VPinballX.ini. */
export function vpxPlugins(vpxDir: string | undefined, iniText: string): { id: string; name: string; enabled: boolean }[] {
  if (!vpxDir) return [];
  const dir = path.join(vpxDir, 'plugins');
  let names: string[];
  try {
    names = fs.readdirSync(dir);
  } catch {
    return [];
  }
  const ini = IniDocument.parse(iniText);
  const out: { id: string; name: string; enabled: boolean }[] = [];
  for (const name of names) {
    const cfg = readTextIfExists(path.join(dir, name, 'plugin.cfg'));
    const id = /^\s*id\s*=\s*"([^"]+)"/m.exec(cfg)?.[1];
    if (!id) continue;
    const label = /^\s*name\s*=\s*"([^"]+)"/m.exec(cfg)?.[1] ?? id;
    out.push({ id, name: label, enabled: ini.get(`Plugin.${id}`, 'Enable') === '1' });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

/** Erreurs du journal de Cyber Pinball depuis 24 heures. */
export function recentErrors(dataDir: string, now = Date.now()): number {
  return journalErrors(readTextIfExists(path.join(dataDir, 'logs', 'journal.txt')), now - 24 * 3600_000);
}

/** Relevé gardé d'un lancement à l'autre : la fiche s'ouvre aussitôt sur le dernier. */
export function techCacheFile(dataDir: string): string {
  return path.join(dataDir, 'cache', 'fiche.json');
}

export function loadTechFacts(dataDir: string): TechFacts | undefined {
  try {
    const raw = readJsonFile(techCacheFile(dataDir)) as TechFacts | undefined;
    // Relevé dans une autre langue (ou d'avant que la langue y soit notée) : ses textes la garderaient ; le suivant le refait.
    return raw && typeof raw.at === 'string' && raw.language === language() ? raw : undefined;
  } catch {
    return undefined;
  }
}

export function saveTechFacts(dataDir: string, facts: TechFacts): void {
  fs.mkdirSync(path.dirname(techCacheFile(dataDir)), { recursive: true });
  writeFileAtomic(techCacheFile(dataDir), JSON.stringify({ ...facts, language: language() }));
}

/** Essais : un relevé tout fait (CYBERPINBALL_FICHE, fichier JSON de TechFacts) remplace celui du système. */
export function simulatedTechFacts(): TechFacts | undefined {
  const file = process.env.CYBERPINBALL_FICHE;
  if (!file) return undefined;
  try {
    return readJsonFile(file) as TechFacts;
  } catch {
    return undefined;
  }
}


/** Ce que le relevé demande à l'application. */
export interface TechCollectContext {
  /** Écrans vus par Windows (frontend.ts, probeDisplays). */
  displays?(): ObservedDisplay[];
  /** Connexion et fréquences de chaque écran (win-displays, probeDisplayLinks). */
  links?(): DisplayLinkFacts[];
  /** Configuration retenue de la borne (écrans, boutons, lanceur). */
  cabinet(): Cabinet | undefined;
  /** Son nom et ses écrans trouvés (santé : screens.active). */
  configuration(): TechFacts['configuration'];
  vpxDir(): string | undefined;
  vpxIniText(): string;
  vpxVersion(): string | undefined;
  vpxKnown(): string | undefined;
  /** Numéro de la série de correctifs du VPX corrigé en place (vpx-corrige.ts) ; undefined : exécutable officiel. */
  vpxPatch?(): number | undefined;
  /** Fichiers de VPX modifiés hors de Cyber Pinball (vpx-integrity.ts), décrits ; vide : d'origine. */
  vpxChangedFiles?(): string[];
  vcRuntime(): { ok: boolean; detail?: string } | undefined;
  /** Périphériques USB branchés (Pinscape, contrôleurs DOF). */
  usbPinscape(): boolean;
  /** Contrôleurs DOF reconnus (santé : dof.controllers). */
  dof(): string[];
  pupPacks(): number | undefined;
  app(): TechFacts['app'];
  /** Relevé de Windows (runTechProbe) ; remplaçable dans les essais. */
  probe?(): Promise<unknown>;
  /** Haute dynamique d'un écran (espace colorimétrique que Chromium lui voit), d'après ses bornes en pixels de Windows. */
  hdr?(bounds: { x: number; y: number; width: number; height: number }): boolean | undefined;
}

/** Le relevé complet de la fiche ; un relevé simulé (CYBERPINBALL_FICHE) le remplace dans les essais. */
export async function collectTechFacts(ctx: TechCollectContext): Promise<TechFacts> {
  const simulated = simulatedTechFacts();
  if (simulated) return { ...simulated, at: new Date().toISOString() };
  const probed = parseTechProbe((await (ctx.probe ?? (() => runTechProbe(ownProcesses())))()) ?? {});
  const vc = ctx.vcRuntime();
  const windows = { ...probed.windows, ...(vc && { vcRuntime: vc }) };
  let displays: TechDisplay[] | undefined;
  try {
    const observed = ctx.displays?.();
    if (observed) displays = techDisplays(observed, safe(() => ctx.links?.()) ?? [], ctx.cabinet(), ctx.hdr ?? hdrOfDisplay);
  } catch (error) {
    console.warn(`Fiche technique : écrans non relevés (${(error as Error).message}).`); // i18n-ignore : journal
  }
  const cabinet = ctx.cabinet();
  // Un Pinscape branché (USB), ou nommé par le lanceur relevé à l'étape « Lanceur ».
  const pinscape = ctx.usbPinscape() || /pinscape/i.test(JSON.stringify(cabinet?.analog ?? {}));
  const controllers: TechFacts['controllers'] = {
    pinscape,
    buttons: Object.keys(cabinet?.buttons ?? {}).length,
    ...(cabinet?.analog?.plunger && { plunger: cabinet.analog.plunger.name ?? cabinet.analog.plunger.device.replace(/_[0-9a-f]{32}/i, '') }),
    ...(cabinet?.analog?.nudge && { nudge: cabinet.analog.nudge.name ?? cabinet.analog.nudge.device.replace(/_[0-9a-f]{32}/i, '') }),
    dof: ctx.dof(),
  };
  const iniText = ctx.vpxIniText();
  const software: TechFacts['software'] = {
    vpx: { version: ctx.vpxVersion(), known: ctx.vpxKnown(), ...(ctx.vpxPatch?.() && { patch: ctx.vpxPatch!() }), ...(ctx.vpxChangedFiles?.().length && { changedFiles: ctx.vpxChangedFiles!() }) },
    plugins: vpxPlugins(ctx.vpxDir(), iniText),
    ...(ctx.pupPacks() !== undefined && { pupPacks: ctx.pupPacks() }),
  };
  return {
    at: new Date().toISOString(),
    pc: probed.pc,
    windows,
    ...(displays && { displays }),
    ...(ctx.configuration() && { configuration: ctx.configuration() }),
    controllers,
    software,
    app: appWithEngine(ctx.app()),
  };
}

function appWithEngine(app: TechFacts['app']): TechFacts['app'] {
  return app && { ...app, engine: { electron: process.versions.electron ?? '', chromium: process.versions.chrome ?? '' } };
}

/** Espaces colorimétriques d'un écran en haute dynamique (PQ, HLG, scRGB, BT.2020) dans la description que Chromium en donne. */
export const HDR_COLOR_SPACE = /pq|hlg|scrgb|linear-?hdr|smpte2084|bt2020/i;

/** Haute dynamique de l'écran qui a ces bornes (pixels de Windows) ; undefined si Chromium ne le dit pas. */
export function hdrOfDisplay(bounds: { x: number; y: number; width: number; height: number }): boolean | undefined {
  try {
    const hit = desktopDisplays().find((d) => {
      const p = screen.dipToScreenRect(null, d.bounds);
      return Math.abs(p.x - bounds.x) <= 1 && Math.abs(p.y - bounds.y) <= 1 && Math.abs(p.width - bounds.width) <= 1 && Math.abs(p.height - bounds.height) <= 1;
    });
    return hit?.colorSpace ? HDR_COLOR_SPACE.test(hit.colorSpace) : undefined;
  } catch {
    return undefined;
  }
}

/** Processus de Cyber Pinball (principal, GPU, rendu…) : ceux dont le relevé lit les bibliothèques chargées. */
function ownProcesses(): { pids: number[]; appDir: string; exe: string } {
  let pids: number[] = [];
  try {
    pids = app.getAppMetrics().map((m) => m.pid);
  } catch {
    pids = [process.pid];
  }
  return { pids, appDir: path.dirname(process.execPath), exe: path.basename(process.execPath) };
}

function safe<T>(read: () => T): T | undefined {
  try {
    return read();
  } catch {
    return undefined;
  }
}
