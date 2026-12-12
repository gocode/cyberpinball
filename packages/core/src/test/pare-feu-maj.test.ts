// Règles du pare-feu après une mise à jour (retour du 01/11/2026 : le réseau des bornes bloqué
// après la mise à jour en 0.1.5, alors que l'autorisation avait été donnée avant). La cause, lue
// dans le journal des évènements du pare-feu de la borne : seules existaient les règles « Query
// User » que Windows pose lui-même à l'affichage de son invite, bloquantes tant que personne ne
// clique, et nommées « Cyber Pinball » comme la nôtre ; la lecture par nom les prenait pour une
// autorisation. Et la règle de VPX, nouvelle, n'est posée par aucune mise à jour.
//
// Invariants fixés ici, toutes les commandes simulées (PowerShell, netsh, schtasks : jamais le vrai
// pare-feu du poste) : la lecture par programme voit une règle bloquante et une autorisation
// partielle ; la vérification au démarrage qui suit une mise à jour écrit l'état de chaque règle
// au journal et repose ce qui manque par la tâche de réparation, sans invite ; sans tâche, l'état
// reste visible avec sa raison (« Partage et réseau », la présence des amis « bloqué par le
// pare-feu », l'écran ouvert après la mise à jour) jusqu'à l'autorisation, qui pose la tâche.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { REPO_ROOT } from './i18n-scan';
import { createDownloadManager } from '../downloadmanager';
import {
  FIREWALL_COPIES_FILE,
  FIREWALL_REPAIR_DIR,
  FIREWALL_REPAIR_FILE,
  FIREWALL_REPAIR_TASK,
  FIREWALL_RULE,
  VPX_FIREWALL_RULE,
  appFirewallState,
  firewallBlocksNetwork,
  firewallCommandLine,
  firewallProblems,
  firewallReadScript,
  firewallRepairScript,
  firewallRepairScriptPath,
  firewallSetupScript,
  readFirewallRules,
  repairScriptCovers,
  vpxFirewallState,
  type FirewallRuleInfo,
} from '../firewall';
import { appFirewallDetail, firewallStateText } from '../firewall-profile';
import { newSocialState } from '../social';
import { frontendSource } from './frontend-source';
import { fakeFriendDownloads, fakeLiveGames, fakeMenuLibrary } from './doublures';

const APP_DIST = path.join(REPO_ROOT, 'app', 'dist');

interface Row {
  text: string;
  detail?: string;
  tone?: string;
  badges?: string[];
}
interface Built {
  heading: string;
  lead?: string;
  sections: { title?: string; rows: Row[] }[];
  actions: { label: string; run: () => void | Promise<void> }[];
}
type Build = () => Built;
type RunResult = { status: number | null; stdout: string; stderr: string };
interface Rule {
  state(): string | undefined;
  vpxState(): string | undefined;
  taskState(): boolean | undefined;
  check(): Promise<string>;
  allow(): Promise<object>;
  repair(): Promise<boolean>;
}

/* eslint-disable @typescript-eslint/no-require-imports */
const { createFirewallRule } = require(path.join(APP_DIST, 'firewall-rule.js')) as { createFirewallRule(o: object): Rule };
const { guardFirewall, firewallScreenAtStart } = require(path.join(APP_DIST, 'firewall-guard.js')) as {
  firewallScreenAtStart(report: { problems: { rule: string; reason: string }[] }, update: boolean): 'update' | 'start' | undefined;
  guardFirewall(rule: Rule, o: { update?: { from: string; to: string }; log: (l: string) => void }): Promise<{ app: string; vpx?: string; task?: boolean; repaired?: boolean; problems: { rule: string; reason: string }[] }>;
};
const { createFriendsMenu } = require(path.join(APP_DIST, 'friends-menu.js')) as {
  createFriendsMenu(host: object): { items: Record<string, { run(): void }>; openFirewall(back?: () => void, why?: 'update' | 'start' | 'asked'): void };
};
const { createSocialNet } = require(path.join(APP_DIST, 'social-net.js')) as { createSocialNet(o: object): { status(): object } & Record<string, unknown> };
const { createFriendContent } = require(path.join(APP_DIST, 'friend-content.js')) as { createFriendContent(o: object): object };
/* eslint-enable @typescript-eslint/no-require-imports */

const EXE = 'D:\\CyberPinball\\app\\CyberPinball.exe';
const VPX_REAL = 'D:\\CyberPinball\\emulators\\vpx\\10.8.1-5436\\VPinballX_BGFX64.exe';
const VPX_CURRENT = 'D:\\CyberPinball\\emulators\\vpx\\current\\VPinballX_BGFX64.exe';

const rule = (o: Partial<FirewallRuleInfo> & { program: string }): FirewallRuleInfo => ({ name: FIREWALL_RULE, inbound: true, allow: true, block: false, enabled: true, profiles: 7, ...o });
/** Les règles que Windows pose à l'affichage de son invite : TCP et UDP, un profil, bloquantes tant que personne ne clique. */
const queryUser = (profiles: number, block: boolean) => [rule({ program: EXE.toLowerCase(), profiles, allow: !block, block }), rule({ program: EXE.toLowerCase(), profiles, allow: !block, block })];


/** L'autorisation de Windows est prévenue d'abord (uac-confirm.ts) : « Plus tard » choisi d'office, on confirme. */
async function confirmUac(last: () => { build(): { actions: { label: string; run(): unknown }[] }; at?: number }): Promise<void> {
  const warning = last().build();
  assert.equal(warning.actions[0]!.label, 'Plus tard, au bureau', '« Plus tard » en premier');
  assert.equal(last().at, 0, '« Plus tard » choisi d’office');
  await warning.actions.find((a) => a.label === 'Continuer : Windows demande l’autorisation')!.run();
}

test('lecture par programme : une règle bloquante de l’invite de Windows n’est jamais une autorisation', () => {
  const read = (rules: FirewallRuleInfo[], vpxRules = 0) => ({ rules, vpxRules });
  // Le cas de la borne : rien que des règles « Query User », nommées comme la nôtre.
  assert.equal(appFirewallState(read([...queryUser(4, true), ...queryUser(2, false)]), EXE), 'blocked', 'invite restée sans réponse sur le réseau public');
  assert.equal(appFirewallState(read(queryUser(2, false)), EXE), 'partial', 'autorisé sur le réseau privé seulement');
  assert.equal(appFirewallState(read([...queryUser(2, false), ...queryUser(4, false), ...queryUser(1, false)]), EXE), 'allowed', 'les trois profils couverts');
  assert.equal(appFirewallState(read([rule({ program: EXE })]), EXE), 'allowed', 'notre règle, tous profils');
  assert.equal(appFirewallState(read([rule({ program: EXE, enabled: false })]), EXE), 'missing', 'désactivée : comme absente');
  assert.equal(appFirewallState(read([rule({ program: EXE, inbound: false })]), EXE), 'missing', 'sortante : ne compte pas');
  assert.equal(appFirewallState(read([rule({ program: 'C:\\Ailleurs\\CyberPinball.exe' })]), EXE), 'missing');
  // VPX : bloqué en entrée pour chacun de ses programmes, tous profils.
  const vpxBlock = (program: string, profiles = 7) => rule({ program, name: VPX_FIREWALL_RULE, allow: false, block: true, profiles });
  assert.equal(vpxFirewallState(read([vpxBlock(VPX_REAL), vpxBlock(VPX_CURRENT)], 2), [VPX_REAL, VPX_CURRENT]), 'closed');
  assert.equal(vpxFirewallState(read([vpxBlock(VPX_CURRENT)], 1), [VPX_REAL, VPX_CURRENT]), 'other-version');
  assert.equal(vpxFirewallState(read([vpxBlock(VPX_REAL, 2), vpxBlock(VPX_CURRENT)], 2), [VPX_REAL, VPX_CURRENT]), 'other-version', 'un seul profil : à reposer');
  assert.equal(vpxFirewallState(read([]), [VPX_REAL, VPX_CURRENT]), 'missing');
  // La sortie de PowerShell : valeurs numériques de NetSecurity, une règle seule ou un tableau.
  const json = JSON.stringify({ rules: [{ p: EXE, n: 'Cyber Pinball', d: 1, a: 4, e: 1, f: 4 }], vpx: 0 });
  assert.deepEqual(readFirewallRules(json, 0)!.rules[0], { program: EXE, name: 'Cyber Pinball', inbound: true, allow: false, block: true, enabled: true, profiles: 4 });
  assert.equal(readFirewallRules(JSON.stringify({ rules: { p: EXE, n: 'x', d: 1, a: 2, e: 1, f: 0 }, vpx: 1 }), 0)!.rules[0]!.profiles, 7, 'Profile 0 : tous');
  assert.equal(readFirewallRules('', 1), undefined, 'PowerShell en échec : illisible');
  assert.equal(readFirewallRules('pas du JSON', 0), undefined);
  // Le réseau est dit bloqué par le pare-feu dès que l'autorisation n'est pas complète.
  for (const s of ['blocked', 'missing', 'partial', 'other-program'] as const) assert.ok(firewallBlocksNetwork(s), s);
  assert.ok(!firewallBlocksNetwork('allowed') && !firewallBlocksNetwork('unknown') && !firewallBlocksNetwork(undefined));
  assert.deepEqual(firewallProblems('allowed', 'closed'), []);
  assert.deepEqual(firewallProblems('unknown', undefined), [], 'illisible : rien à réparer à l’aveugle');
  assert.match(firewallProblems('blocked', undefined)[0]!.reason, /invite « Autoriser l’accès » est restée sans réponse/);
});

test('profil du réseau actif : l’autorisation du réseau en cours suffit, « partiel » veut dire « autorisé ailleurs »', () => {
  const read = (rules: FirewallRuleInfo[], activeProfile?: number) => ({ rules, vpxRules: 0, ...(activeProfile ? { activeProfile } : {}) });
  // Issue 20 : les règles de l'invite de Windows sur le seul profil Public, réseau public.
  assert.equal(appFirewallState(read(queryUser(4, false), 4), EXE), 'allowed', 'public autorisé, réseau public');
  assert.equal(appFirewallState(read(queryUser(4, false), 2), EXE), 'partial', 'public autorisé, réseau privé : ailleurs seulement');
  assert.equal(appFirewallState(read(queryUser(2, false), 2), EXE), 'allowed', 'privé autorisé, réseau privé : le domaine n’est pas exigé');
  assert.equal(appFirewallState(read([], 2), EXE), 'missing');
  // Une règle bloquante ne compte que sur les profils qu'elle couvre.
  assert.equal(appFirewallState(read([...queryUser(4, true), ...queryUser(2, false)], 2), EXE), 'allowed', 'blocage sur public, réseau privé autorisé');
  assert.equal(appFirewallState(read([...queryUser(4, true), ...queryUser(2, false)], 4), EXE), 'blocked', 'blocage sur le réseau actif');
  assert.equal(appFirewallState(read([rule({ program: EXE, profiles: 7, allow: false, block: true }), rule({ program: EXE })], 4), EXE), 'blocked', 'le blocage l’emporte sur l’autorisation du même profil');
  // Profil illisible : privé et public exigés, pas le domaine ; un blocage compte partout.
  assert.equal(appFirewallState(read(queryUser(6, false)), EXE), 'allowed', 'privé + public, sans domaine');
  assert.equal(appFirewallState(read(queryUser(4, false)), EXE), 'partial');
  assert.equal(appFirewallState(read([...queryUser(1, true), ...queryUser(6, false)]), EXE), 'blocked');
  // Le profil lu par PowerShell : NetworkCategory 0 public, 1 privé, 2 domaine ; illisible (null) : rien.
  const json = (net: unknown) => JSON.stringify({ rules: [], vpx: 0, net });
  assert.deepEqual([0, 1, 2].map((n) => readFirewallRules(json(n), 0)!.activeProfile), [4, 2, 1]);
  assert.equal(readFirewallRules(json(null), 0)!.activeProfile, undefined);
  // Le script lit le profil de la carte qui porte l'adresse du QR, sans rien changer.
  const script = firewallReadScript([EXE], '192.168.1.20');
  assert.match(script, /Get-NetIPAddress -IPAddress '192\.168\.1\.20'/);
  assert.match(script, /Get-NetConnectionProfile -InterfaceIndex/);
  assert.match(script, /net = \$n/);
  assert.doesNotMatch(script, /Remove-|New-|Set-|netsh/);
  assert.doesNotMatch(firewallReadScript([EXE]), /Get-NetIPAddress/, 'sans adresse : pas de profil à chercher');
  // La phrase dit l'état réel et le profil.
  const d = appFirewallDetail(read(queryUser(4, false), 2), EXE);
  assert.match(firewallStateText(d), /autorisé que sur le réseau public, ton réseau est privé/);
  assert.equal(firewallStateText(appFirewallDetail(read(queryUser(4, false), 4), EXE)), '');
  assert.match(firewallStateText(appFirewallDetail(read(queryUser(4, true), 4), EXE)), /bloque Cyber Pinball sur ton réseau \(public\)/);
});

/** Le script d'un `-File` (lu pendant que la commande tourne : retiré ensuite). */
const scriptOf = (args: readonly string[]) => fs.readFileSync(args[args.indexOf('-File') + 1]!, 'utf8');

test('la pose retire toute règle d’entrée sur l’exécutable, et la tâche de réparation ne lance qu’un script figé et protégé', () => {
  const repair = firewallRepairScript({ exe: EXE, vpxDir: 'D:\\CyberPinball\\emulators\\vpx' });
  assert.match(repair, /Where-Object \{ \$_\.Program -ieq \$c\.exe \} \| Get-NetFirewallRule \| Where-Object \{ \$_\.Direction -eq 'Inbound' \} \| Remove-NetFirewallRule/, 'les règles de l’invite de Windows, quel que soit leur nom');
  assert.ok(repair.indexOf('Remove-NetFirewallRule') < repair.indexOf('New-NetFirewallRule'), 'retirées avant la pose');
  assert.match(repair, new RegExp(`New-NetFirewallRule -DisplayName '${FIREWALL_RULE}' -Direction Inbound -Action Allow -Program \\$c\\.exe -Profile Any -Enabled True`));
  // 11/12/2026 : jamais toutes les règles à notre nom d'un coup (celle d'une autre copie en faisait partie).
  assert.doesNotMatch(repair, new RegExp(`Get-NetFirewallRule -DisplayName '${FIREWALL_RULE}'[^|\\n]*\\| Remove-NetFirewallRule`));
  assert.match(repair, new RegExp(`\\$liste = Join-Path \\$env:ProgramData '${FIREWALL_REPAIR_DIR}\\\\${FIREWALL_COPIES_FILE.replace('.', '\\.')}'`), 'la liste des copies, lue dans le dossier protégé');
  assert.match(repair, new RegExp(`New-NetFirewallRule -DisplayName '${VPX_FIREWALL_RULE}' -Direction Inbound -Action Block -Program \\$f\\.FullName -Profile Any`), 'chaque version de VPX et la jonction current');
  assert.match(firewallRepairScript({ exe: "D:\\L'arcade\\app\\CyberPinball.exe" }), /\$exe = 'D:\\L''arcade\\app\\CyberPinball\.exe'/, 'apostrophe doublée');
  assert.match(firewallRepairScript({ exe: 'D:\\L’arcade\\app\\CyberPinball.exe' }), /\$exe = 'D:\\L’’arcade/, 'l’apostrophe typographique aussi : PowerShell la lit comme une apostrophe');
  const setup = firewallSetupScript({ exe: EXE, vpxDir: 'D:\\CyberPinball\\emulators\\vpx' });
  assert.ok(setup.startsWith(repair), 'la pose d’abord, sous la même autorisation');
  assert.match(setup, new RegExp(`Register-ScheduledTask -TaskName '${FIREWALL_REPAIR_TASK}'`));
  assert.match(setup, /-LogonType S4U -RunLevel Highest/, 'hors de la session, sans fenêtre, droits d’administrateur');
  assert.doesNotMatch(setup, /New-ScheduledTaskTrigger/, 'aucun déclencheur : seule l’application la lance');
  // La tâche lance PowerShell de Windows sur un fichier lisible de ProgramData (19/11/2026 : un script
  // encodé dans ses arguments, sans fenêtre, politique contournée, l'a fait prendre pour un cheval de Troie).
  assert.match(setup, /\$a = New-ScheduledTaskAction -Execute \$ps -Argument \('-NoProfile -NonInteractive -ExecutionPolicy RemoteSigned -File "' \+ \$f \+ '"'\)/);
  assert.doesNotMatch(setup, /EncodedCommand|Bypass|WindowStyle/);
  assert.match(setup, new RegExp(`\\$dir = Join-Path \\$env:ProgramData '${FIREWALL_REPAIR_DIR}'`));
  assert.match(setup, new RegExp(`\\$f = Join-Path \\$dir '${FIREWALL_REPAIR_FILE.replace('.', '\\.')}'`));
  assert.equal(firewallRepairScriptPath('C:\\ProgramData'), `C:\\ProgramData\\${FIREWALL_REPAIR_DIR}\\${FIREWALL_REPAIR_FILE}`);
  // Le script figé est la pose elle-même, mot pour mot (apostrophes doublées dans la chaîne PowerShell).
  const written = /\[IO\.File\]::WriteAllText\(\$f, '((?:[^']|'')*)', \(New-Object Text\.UTF8Encoding \$true\)\)/.exec(setup)![1]!.replace(/''/g, "'");
  assert.equal(written, repair.replace(/\r?\n/g, '\r\n'));
  // Le dossier protégé AVANT l'écriture : seuls le système et les administrateurs y écrivent, sinon
  // l'utilisateur changerait ce que la tâche lance avec les droits d'administrateur.
  const protect = setup.indexOf('Set-Acl -LiteralPath $dir -AclObject $acl');
  assert.ok(protect > 0 && protect < setup.indexOf('WriteAllText') && setup.indexOf('WriteAllText') < setup.indexOf('Register-ScheduledTask'));
  assert.ok(protect < setup.indexOf('WriteAllLines($l'), 'la liste des copies aussi, écrite dans le dossier protégé');
  assert.match(setup, /\$acl\.SetOwner\(\(New-Object Security\.Principal\.SecurityIdentifier 'S-1-5-32-544'\)\)/, 'propriétaire : Administrateurs');
  assert.match(setup, /\$acl\.SetAccessRuleProtection\(\$true, \$false\)/, 'héritage coupé');
  assert.match(setup, /SecurityIdentifier 'S-1-5-32-545'\), 'ReadAndExecute'/, 'les utilisateurs en lecture seule');
  assert.doesNotMatch(setup, /S-1-5-32-545'\), '(FullControl|Modify|Write)/);
  assert.ok(setup.indexOf("$ErrorActionPreference = 'Stop'") < setup.indexOf('New-Item'), 'une étape en échec arrête tout, tâche comprise');
  assert.ok(setup.indexOf('Remove-Item -LiteralPath $f') < setup.indexOf('WriteAllText'), 'un fichier déjà là est retiré (il garderait son propriétaire)');
  // La lecture : par programme, sans élévation, aucun changement.
  const read = firewallReadScript([EXE, VPX_REAL]);
  assert.match(read, /Get-NetFirewallApplicationFilter -PolicyStore ActiveStore/);
  assert.doesNotMatch(read, /Remove-|New-|Set-|netsh/);
});

test('les scripts PowerShell sont syntaxiquement valides (analysés, jamais exécutés)', { skip: process.platform !== 'win32' }, () => {
  const scripts = [firewallReadScript([EXE, VPX_REAL]), firewallReadScript([EXE, VPX_REAL], '192.168.1.20'), firewallSetupScript({ exe: EXE, vpxDir: 'D:\\CyberPinball\\emulators\\vpx' })];
  for (const script of scripts) {
    const check = `$e = $null; [void][System.Management.Automation.Language.Parser]::ParseInput([Text.Encoding]::Unicode.GetString([Convert]::FromBase64String('${Buffer.from(script, 'utf16le').toString('base64')}')), [ref]$null, [ref]$e); if ($e.Count) { $e | ForEach-Object { $_.Message }; exit 1 }`;
    const r = spawnSync(path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'), ['-NoProfile', '-NonInteractive', '-Command', check], { encoding: 'utf8', windowsHide: true });
    assert.equal(r.status, 0, `${r.stdout}${r.stderr}`);
  }
});

/**
 * Le pare-feu simulé par des fonctions du même nom que ses cmdlets (une fonction l'emporte sur un
 * cmdlet) : le script de réparation joué pour de vrai par PowerShell, sans rien toucher du poste.
 * Ses variables ont des noms que le script n'emploie pas : lancé par -File, il tourne dans la portée
 * globale, et PowerShell ignore la casse ($r du script = $global:R).
 */
const FAKE_FIREWALL = String.raw`
function Get-NetFirewallRule { [CmdletBinding()] param([string]$DisplayName, [Parameter(ValueFromPipeline = $true)]$InputObject) begin { $n = 0 } process { if ($InputObject) { $n++; $InputObject } } end { if (-not $n -and $DisplayName) { @($global:FauxPareFeu | Where-Object { $_.DisplayName -eq $DisplayName }) } } }
function Get-NetFirewallApplicationFilter { [CmdletBinding()] param([Parameter(ValueFromPipeline = $true)]$InputObject) begin { $n = 0 } process { if ($InputObject) { $n++; $InputObject } } end { if (-not $n) { @($global:FauxPareFeu) } } }
function Remove-NetFirewallRule { [CmdletBinding()] param([Parameter(ValueFromPipeline = $true)]$InputObject) process { if ($InputObject) { $id = $InputObject.Id; $global:FauxPareFeu = @($global:FauxPareFeu | Where-Object { $_.Id -ne $id }) } } }
function New-NetFirewallRule { [CmdletBinding()] param($DisplayName, $Direction, $Action, $Program, $Profile, $Enabled) $global:FauxNumero++; $r = [pscustomobject]@{ Id = $global:FauxNumero; DisplayName = $DisplayName; Direction = $Direction; Action = $Action; Program = $Program }; $global:FauxPareFeu += $r; $r }
`;

test('deux copies de Cyber Pinball sur un poste : chacune garde sa règle, celle d’une copie effacée part (script joué)', { skip: process.platform !== 'win32' }, () => {
  // 11/12/2026 : une copie d'essai lancée à côté de la version installée, sans règle à elle ; l'autoriser
  // retirait celle de l'autre (toutes les règles « Cyber Pinball » supprimées par leur nom), et Windows
  // redemandait l'accès au réseau à chaque démarrage de l'une ou de l'autre.
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-pare-feu-copies-'));
  const file = (...p: string[]) => {
    const f = path.join(root, ...p);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, '');
    return f;
  };
  const installed = file('installee', 'app', 'CyberPinball.exe');
  const installedVpx = path.join(root, 'installee', 'emulators', 'vpx');
  const installedVpxExe = file('installee', 'emulators', 'vpx', '10.8.1', 'VPinballX64.exe');
  const trial = file('essai', 'electron.exe');
  const trialVpx = path.join(root, 'essai', 'emulators', 'vpx');
  const trialVpxExe = file('essai', 'emulators', 'vpx', '10.8.1', 'VPinballX64.exe');
  const erased = path.join(root, 'effacee', 'app', 'CyberPinball.exe');
  const programData = path.join(root, 'ProgramData');
  const list = path.join(programData, FIREWALL_REPAIR_DIR, FIREWALL_COPIES_FILE);
  fs.mkdirSync(path.dirname(list), { recursive: true });
  fs.writeFileSync(list, `\ufeff${installed}\t${installedVpx}\r\n${erased}\t\r\n`);
  const q = (s: string) => `'${s.replace(/'/g, "''")}'`;
  const start = [
    [FIREWALL_RULE, 'Allow', installed],
    [FIREWALL_RULE, 'Allow', erased],
    ['Electron', 'Block', trial], // l'invite de Windows restée sans réponse
    [VPX_FIREWALL_RULE, 'Block', installedVpxExe],
    [VPX_FIREWALL_RULE, 'Block', path.join(root, 'effacee', 'emulators', 'vpx', '10.7.3', 'VPinballX64.exe')],
    ['Autre programme', 'Allow', path.join(root, 'autre.exe')],
  ];
  let rules = start.map(([n, a, p], i) => `[pscustomobject]@{ Id = ${i + 1}; DisplayName = ${q(n!)}; Direction = 'Inbound'; Action = ${q(a!)}; Program = ${q(p!)} }`).join(', ');
  let plays = 0; // chaque passage numérote ses règles au-delà des précédentes
  const play = (body: string): { DisplayName: string; Action: string; Program: string }[] => {
    const script = path.join(root, `essai-${Date.now()}.ps1`);
    const out = `ConvertTo-Json -Compress -InputObject @($global:FauxPareFeu | Select-Object Id, DisplayName, Action, Program)`;
    fs.writeFileSync(script, `\ufeff$ErrorActionPreference = 'Stop'\r\n${FAKE_FIREWALL}\r\n$global:FauxNumero = ${(plays += 1) * 1000}\r\n$global:FauxPareFeu = @(${rules})\r\n${body.replace(/\r?\n/g, '\r\n')}\r\n${out}\r\n`);
    const r = spawnSync(path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'), ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'RemoteSigned', '-File', script], { encoding: 'utf8', windowsHide: true, env: { ...process.env, ProgramData: programData } });
    assert.equal(r.status, 0, `${r.stdout}${r.stderr}`);
    const after = JSON.parse(r.stdout.trim()) as { Id: number; DisplayName: string; Action: string; Program: string }[];
    rules = after.map((x) => `[pscustomobject]@{ Id = ${x.Id}; DisplayName = ${q(x.DisplayName)}; Direction = 'Inbound'; Action = ${q(x.Action)}; Program = ${q(x.Program)} }`).join(', ');
    return after;
  };
  const named = (rs: { DisplayName: string; Program: string }[], name: string) => rs.filter((x) => x.DisplayName === name).map((x) => x.Program).sort();
  // La copie d'essai autorise : la pose (sa réparation, puis sa place dans la liste des copies).
  const setup = firewallSetupScript({ exe: trial, vpxDir: trialVpx });
  const listLines = setup.slice(setup.indexOf('$l = Join-Path $dir'), setup.indexOf('\n', setup.indexOf('WriteAllLines($l')));
  let after = play(`${firewallRepairScript({ exe: trial, vpxDir: trialVpx })}\n$dir = ${q(path.dirname(list))}\n$exe = ${q(trial)}\n$vpx = ${q(trialVpx)}\n${listLines}`);
  assert.deepEqual(named(after, FIREWALL_RULE), [installed, trial].sort(), 'la version installée garde sa règle ; celle de la copie effacée part');
  assert.equal(after.filter((x) => x.Program === trial).length, 1, 'l’invite restée sans réponse retirée, une seule règle pour la copie');
  assert.deepEqual(named(after, VPX_FIREWALL_RULE), [installedVpxExe, trialVpxExe].sort(), 'VPX fermé pour chaque copie ; la règle d’un VPX effacé part');
  assert.deepEqual(named(after, 'Autre programme'), [path.join(root, 'autre.exe')], 'les règles d’un autre programme ne sont jamais touchées');
  assert.deepEqual(fs.readFileSync(list, 'utf8').replace(/^\ufeff/, '').trim().split(/\r?\n/), [`${installed}\t${installedVpx}`, `${trial}\t${trialVpx}`], 'la copie effacée sort de la liste, la nouvelle y entre');
  // La version installée relancée, sa tâche jouée : la copie d'essai garde sa règle.
  after = play(firewallRepairScript({ exe: installed, vpxDir: installedVpx }));
  assert.deepEqual(named(after, FIREWALL_RULE), [installed, trial].sort());
  assert.deepEqual(named(after, VPX_FIREWALL_RULE), [installedVpxExe, trialVpxExe].sort());
  fs.rmSync(root, { recursive: true, force: true });
});

test('l’écran « Pare-feu de Windows » s’ouvre de lui-même quand la règle de Cyber Pinball manque, pas pour VPX seul', () => {
  const app = { rule: 'app', reason: 'x' };
  const vpx = { rule: 'vpx', reason: 'y' };
  assert.equal(firewallScreenAtStart({ problems: [] }, true), undefined, 'tout en ordre');
  assert.equal(firewallScreenAtStart({ problems: [vpx] }, true), 'update');
  assert.equal(firewallScreenAtStart({ problems: [app, vpx] }, false), 'start', 'à chaque démarrage tant que la règle manque');
  assert.equal(firewallScreenAtStart({ problems: [vpx] }, false), undefined, 'VPX seul : le bandeau suffit');
});

test('l’installeur ne retire que la règle de son exécutable, jamais celle d’une autre copie', () => {
  assert.doesNotMatch(firewallCommandLine({ app: EXE }), new RegExp(`delete rule name="${FIREWALL_RULE}"`));
  const nsi = fs.readFileSync(path.join(REPO_ROOT, 'scripts', 'installeur', 'cyberpinball.nsi'), 'utf8');
  for (const m of nsi.matchAll(new RegExp(`delete rule name="${FIREWALL_RULE}"([^']*)`, 'g'))) assert.match(m[1]!, /^ program="/, `retrait par nom seul : ${m[0]}`);
});

/**
 * Un poste simulé : ses règles, sa tâche de réparation, et les commandes que l'application lance.
 * Aucune commande ne part vers le vrai système ; toute commande qui modifierait le pare-feu sans
 * élévation fait échouer le test.
 */
function fakeMachine(start: { net?: number; rules: FirewallRuleInfo[]; task: boolean; cancel?: boolean; oldTask?: boolean; taskScript?: string }) {
  const machine = { net: start.net, rules: [...start.rules], task: start.task || Boolean(start.oldTask), commands: [] as string[], elevations: 0 };
  // Le script de la tâche dans ProgramData (ici un dossier d'essai) : là pour une tâche du modèle
  // actuel, absent pour une tâche d'avant le 19/11/2026 (script encodé dans ses arguments).
  const repairScript = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'cp-pare-feu-programdata-')), FIREWALL_REPAIR_FILE);
  const pose = '\ufeff' + firewallRepairScript({ exe: EXE });
  if (start.task) fs.writeFileSync(repairScript, start.taskScript ?? pose);
  const good = () => {
    machine.rules = [rule({ program: EXE }), ...[VPX_REAL, VPX_CURRENT].map((program) => rule({ program, name: VPX_FIREWALL_RULE, allow: false, block: true }))];
  };
  const run = async (file: string, args: string[]): Promise<RunResult> => {
    const base = path.basename(file).toLowerCase();
    machine.commands.push(`${base} ${args.filter((a) => a.length < 200).join(' ')}`);
    assert.doesNotMatch(args.join(' '), /EncodedCommand|Bypass|WindowStyle', 'Hidden/, 'jamais les signes d’un logiciel malveillant');
    if (base === 'powershell.exe' && args.includes('-File')) {
      assert.deepEqual(args.slice(0, 5), ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'RemoteSigned', '-File']);
      const script = scriptOf(args);
      assert.equal(script.charCodeAt(0), 0xfeff, 'UTF-8 avec BOM, lu par PowerShell 5');
      assert.match(script.slice(1), /^\$t = @\(/, 'seule la lecture passe sans élévation');
      const wanted = [...script.matchAll(/'([^']+\.exe)'/gi)].map((m) => m[1]!.toLowerCase());
      const rules = machine.rules.filter((r) => wanted.includes(r.program.toLowerCase()));
      return { status: 0, stdout: JSON.stringify({ rules: rules.map((r) => ({ p: r.program, n: r.name, d: r.inbound ? 1 : 2, a: r.block ? 4 : 2, e: r.enabled ? 1 : 2, f: r.profiles === 7 ? 0 : r.profiles })), vpx: machine.rules.filter((r) => r.name === VPX_FIREWALL_RULE).length, net: machine.net ?? null }), stderr: '' };
    }
    if (base === 'powershell.exe' && args.includes('-Command')) {
      // L'élévation : Start-Process -Verb RunAs sur le script de pose écrit à côté.
      const command = args[args.indexOf('-Command') + 1]!;
      assert.match(command, /Start-Process -FilePath '[^']+powershell\.exe' -Verb RunAs/);
      assert.match(command, /'-ExecutionPolicy', 'RemoteSigned', '-File'/);
      const file = /'-File', '"([^"]+)"'/.exec(command)![1]!.replace(/''/g, "'");
      const script = fs.readFileSync(file, 'utf8');
      assert.ok(script.startsWith('\ufeff'), 'UTF-8 avec BOM, lu par PowerShell 5');
      assert.match(script, /Register-ScheduledTask/);
      machine.elevations++;
      if (start.cancel) return { status: 1223, stdout: '', stderr: 'L’opération a été annulée par l’utilisateur.' };
      good();
      machine.task = true;
      fs.writeFileSync(repairScript, pose);
      return { status: 0, stdout: '', stderr: '' };
    }
    if (base === 'schtasks.exe') {
      assert.equal(args[2], FIREWALL_REPAIR_TASK);
      if (args[0] === '/query') return { status: machine.task ? 0 : 1, stdout: '', stderr: '' };
      if (args[0] === '/run' && machine.task) {
        good();
        return { status: 0, stdout: '', stderr: '' };
      }
      return { status: 1, stdout: '', stderr: 'ERREUR' };
    }
    if (base === 'netsh.exe') {
      assert.equal(args[3], 'show', 'netsh ne sert qu’à lire, sans élévation');
      return { status: 1, stdout: 'Aucune règle ne correspond aux critères spécifiés.\r\n', stderr: '' };
    }
    throw new Error(`commande inattendue : ${file}`);
  };
  return { machine, run, repairScript };
}

const firewallOn = ({ run, repairScript }: { run: (file: string, args: string[]) => Promise<RunResult>; repairScript: string }) =>
  createFirewallRule({ exe: EXE, simulated: false, vpx: () => [VPX_REAL, VPX_CURRENT], run, wait: async () => undefined, repairScript });

test('après une mise à jour : chaque règle au journal, reposée d’elle-même par la tâche de réparation, sans invite', async () => {
  // Le poste du 01/11/2026 : les règles bloquantes de l'invite de Windows, rien pour VPX ; la tâche posée.
  const { machine, run, repairScript } = fakeMachine({ rules: [...queryUser(4, true), ...queryUser(2, false)], task: true });
  const firewall = firewallOn({ run, repairScript });
  const log: string[] = [];
  const report = await guardFirewall(firewall, { update: { from: '0.1.5', to: '0.1.6' }, log: (l) => log.push(l) });
  assert.equal(log[0], 'Pare-feu (après la mise à jour 0.1.5 → 0.1.6) : Cyber Pinball blocked, VPX missing, réparation automatique prête.');
  assert.ok(log.some((l) => /^Pare-feu : à reposer \(Cyber Pinball, blocked\) : Une règle de Windows bloque Cyber Pinball/.test(l)));
  assert.ok(log.some((l) => /^Pare-feu : à reposer \(VPX, missing\)/.test(l)));
  assert.ok(log.includes('Pare-feu : réparation automatique lancée (sans invite).'));
  assert.equal(log.at(-1), 'Pare-feu (après la mise à jour 0.1.5 → 0.1.6, après la réparation) : Cyber Pinball allowed, VPX closed, réparation automatique prête.');
  assert.deepEqual([report.app, report.vpx, report.repaired, report.problems], ['allowed', 'closed', true, []]);
  assert.equal(machine.elevations, 0, 'aucune demande de Windows');
  assert.ok(machine.commands.some((c) => c === `schtasks.exe /run /tn ${FIREWALL_REPAIR_TASK}`));
  // Au démarrage suivant, tout est en ordre : une ligne au journal, rien d'autre.
  const next: string[] = [];
  const again = await guardFirewall(firewall, { log: (l) => next.push(l) });
  assert.deepEqual(next, ['Pare-feu (démarrage) : Cyber Pinball allowed, VPX closed, réparation automatique prête.']);
  assert.equal(again.repaired, undefined);
});

/** « Mes amis » et « Partage et réseau » sur ce poste simulé, le réseau des bornes ouvert (jamais démarré). */
function friendsOn(firewall: Rule) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-pare-feu-maj-'));
  const friend = newSocialState().key.publicKey;
  fs.writeFileSync(path.join(dir, 'social.json'), JSON.stringify({ ...newSocialState(), friends: [{ key: friend, name: 'Bruno', since: new Date().toISOString(), events: [] }] }));
  const off = createSocialNet({ dataDir: dir, mode: 'off' });
  const net = { ...off, status: () => ({ ...(off.status() as object), mode: 'public' }) };
  const opened: { build: Build; at?: number }[] = [];
  const games = fakeLiveGames({ });
  const menu = createFriendsMenu({
    library: fakeMenuLibrary({ openCustom: (build: Build, at?: number) => opened.push({ build, at }), task: async (_m: string, work: () => unknown) => work() }),
    net,
    firewall,
    downloads: fakeFriendDownloads({ manager: createDownloadManager({ dataDir: dir, transports: {} }) }),
    content: createFriendContent({ net, dataDir: dir, tables: () => [], root: () => undefined, contents: () => undefined }),
    games,
    tables: () => [],
    root: () => undefined,
    redraw: () => undefined,
  });
  const last = () => opened.at(-1)!;
  const rows = () => last().build().sections.flatMap((s) => s.rows);
  return { menu, last, rows };
}

test('sans tâche de réparation : la raison reste visible, la présence dit « injoignable » sans trancher, l’autorisation pose tout', async () => {
  const { machine, run, repairScript } = fakeMachine({ rules: queryUser(4, true), task: false });
  const firewall = firewallOn({ run, repairScript });
  const log: string[] = [];
  const report = await guardFirewall(firewall, { update: { from: '0.1.5', to: '0.1.6' }, log: (l) => log.push(l) });
  assert.deepEqual(report.problems.map((p) => p.rule), ['app', 'vpx']);
  assert.match(log[0]!, /Cyber Pinball blocked, VPX missing, réparation automatique pas encore autorisée\.$/);
  assert.ok(log.some((l) => l.startsWith('Pare-feu : pas de réparation automatique sur ce poste')));
  assert.equal(machine.elevations, 0, 'jamais d’invite sans un geste de l’utilisateur');
  const { menu, last, rows } = friendsOn(firewall);
  // « Mes amis » : le réseau bloqué, avec sa raison, et l'ami « injoignable » plutôt que hors ligne (éteint ou bloqué, rien ne le dit).
  menu.items.friends!.run();
  const blocked = rows().find((r) => r.text === 'Réseau des bornes bloqué par le pare-feu de Windows')!;
  assert.ok(blocked, 'en tête de « Mes amis »');
  assert.equal(blocked.tone, 'error');
  assert.match(blocked.detail!, /^Une règle de Windows bloque Cyber Pinball .* · Partage et réseau : « Autoriser dans le pare-feu de Windows »$/);
  const bruno = rows().find((r) => r.text.startsWith('Bruno'))!;
  assert.deepEqual(bruno.badges, ['Injoignable']);
  assert.match(bruno.detail!, /^Borne éteinte, ou le pare-feu de Windows l’empêche de te joindre$/);
  assert.ok(last().build().actions.some((a) => a.label === 'Autoriser dans le pare-feu de Windows'), 'l’autorisation sur l’écran même qui dit le blocage');
  assert.ok(last().build().sections.some((s) => s.title === 'Injoignables (1)'));
  // « Partage et réseau » : chaque règle avec sa raison, la réparation automatique à autoriser.
  menu.items.sharing!.run();
  assert.equal(rows().find((r) => r.text === 'Pare-feu de Windows : Cyber Pinball bloqué')!.tone, 'error');
  assert.equal(rows().find((r) => r.text === 'Réparation automatique du pare-feu : pas encore autorisée')!.tone, 'warning');
  // L'écran ouvert d'office après la mise à jour : la raison de chaque règle, l'autorisation sélectionnée d'office.
  menu.openFirewall(undefined, 'start');
  assert.match(last().build().lead!, /^Aucune règle du pare-feu de Windows ne couvre cette copie de Cyber Pinball/, 'hors mise à jour : pourquoi Windows redemande à chaque démarrage');
  menu.openFirewall();
  assert.match(last().build().lead!, /^Le pare-feu de Windows laisse-t-il/, 'ouvert depuis Santé ou la télécommande : aucune mise à jour citée');
  menu.openFirewall(undefined, 'update');
  assert.equal(last().at, 0);
  const screen = last().build();
  assert.match(screen.lead!, /^Vérifié après la mise à jour/);
  assert.equal(screen.heading, 'Pare-feu de Windows');
  assert.equal(screen.actions[0]!.label, 'Autoriser dans le pare-feu de Windows');
  assert.deepEqual(screen.sections.flatMap((s) => s.rows).filter((r) => r.badges?.includes('À reposer')).map((r) => r.text), ['Réseau des bornes', 'État en direct des tables Stern SAM']);
  await screen.actions[0]!.run();
  await confirmUac(last);
  assert.equal(machine.elevations, 1, 'une seule demande de Windows, pour les règles et la tâche');
  const after = last().build();
  assert.deepEqual(after.actions.map((a) => a.label), ['Retour'], 'tout en ordre : plus rien à autoriser');
  assert.ok(after.sections.flatMap((s) => s.rows).some((r) => r.text === 'Règles du pare-feu en place'));
  assert.ok(after.sections.flatMap((s) => s.rows).some((r) => r.text === 'Réparation automatique du pare-feu : prête'));
  // La présence redevient celle du réseau : hors ligne, sans mention du pare-feu.
  menu.items.friends!.run();
  assert.ok(!rows().some((r) => r.text === 'Réseau des bornes bloqué par le pare-feu de Windows'));
  assert.deepEqual(rows().find((r) => r.text.startsWith('Bruno'))!.badges, ['Hors ligne']);
  // La prochaine fois qu'une règle manque, la réparation suffit : plus d'invite.
  machine.rules = queryUser(4, true);
  const next = await guardFirewall(firewall, { log: () => undefined });
  assert.deepEqual([next.repaired, next.problems.length, machine.elevations], [true, 0, 1]);
});

test('autorisation refusée : rien de posé, l’état reste à reposer', async () => {
  const { machine, run, repairScript } = fakeMachine({ rules: [], task: false, cancel: true });
  const firewall = firewallOn({ run, repairScript });
  await firewall.check();
  assert.deepEqual(await firewall.allow(), { cancelled: true });
  assert.deepEqual([firewall.state(), firewall.taskState(), machine.elevations], ['missing', false, 1]);
  // Le script de pose écrit pour l'élévation est retiré, accepté ou non ; ceux de la lecture aussi.
  assert.deepEqual(fs.readdirSync(os.tmpdir()).filter((f) => f.startsWith(`cyberpinball-pare-feu-${process.pid}-`) || f.startsWith(`cyberpinball-pare-feu-lecture-${process.pid}-`)), []);
});

test('une tâche de réparation d’avant le 19/11/2026 (script encodé, sans fichier dans ProgramData) n’est jamais lancée', async () => {
  const { machine, run, repairScript } = fakeMachine({ rules: queryUser(4, true), task: false, oldTask: true });
  const firewall = firewallOn({ run, repairScript });
  await firewall.check();
  assert.equal(firewall.taskState(), false, 'comptée comme absente : la prochaine autorisation la remplace');
  assert.equal(await firewall.repair(), false);
  assert.ok(!machine.commands.some((c) => c.startsWith('schtasks.exe /run')), 'jamais lancée');
  // L'autorisation pose la tâche du modèle actuel, avec son script : la réparation marche ensuite.
  await firewall.allow();
  assert.equal(firewall.taskState(), true);
  machine.rules = queryUser(4, true);
  assert.equal(await firewall.repair(), true);
});

/** Le script figé d'avant le 11/12/2026 : il retire toutes les règles « Cyber Pinball » par leur nom, puis repose la sienne. */
const oldRepairScript = (exe: string) => `\ufeff$exe = '${exe}'\r\n$vpx = ''\r\nGet-NetFirewallRule -DisplayName 'Cyber Pinball' | Remove-NetFirewallRule`;
const TRIAL = 'D:\\CyberPinball-essai\\electron.exe';

test('la tâche de réparation couvre la copie de son script, et celles de la liste pour un script qui la lit', () => {
  const list = `\ufeff${TRIAL}\t\r\n${EXE.toLowerCase()}\tD:\\x\r\n`;
  const now = firewallRepairScript({ exe: TRIAL }).replace(/\n/g, '\r\n');
  assert.equal(repairScriptCovers('\ufeff' + now, '', TRIAL), true);
  assert.equal(repairScriptCovers('\ufeff' + now, '', EXE), false);
  assert.equal(repairScriptCovers('\ufeff' + now, list, EXE), true, 'copie ajoutée à la liste, casse indifférente');
  assert.equal(repairScriptCovers(oldRepairScript(TRIAL), list, EXE), false, 'l’ancien script ne lit pas la liste');
  assert.equal(repairScriptCovers(oldRepairScript(EXE), '', EXE), true);
  assert.equal(repairScriptCovers('', '', EXE), false, 'script illisible : jamais lancé à l’aveugle');
});

test('une tâche autorisée depuis une autre copie n’est jamais lancée : elle effaçait à chaque démarrage l’accès accordé à l’invite (PinCab, 12/12/2026)', async () => {
  const { machine, run, repairScript } = fakeMachine({ rules: queryUser(7, true), task: true, taskScript: oldRepairScript(TRIAL) });
  const log: string[] = [];
  const firewall = createFirewallRule({ exe: EXE, simulated: false, vpx: () => [VPX_REAL, VPX_CURRENT], run, wait: async () => undefined, repairScript, log: (l: string) => log.push(l) });
  const report = await guardFirewall(firewall, { log: (l) => log.push(l) });
  assert.ok(!machine.commands.some((c) => c.startsWith('schtasks.exe /run')), 'jamais lancée');
  assert.equal(await firewall.repair(), false);
  assert.ok(!machine.commands.some((c) => c.startsWith('schtasks.exe /run')), 'pas davantage à la demande');
  assert.equal(log.filter((l) => /autre copie de Cyber Pinball/.test(l)).length, 1, 'dit une fois au journal');
  assert.equal(report.task, false);
  assert.equal(firewallScreenAtStart(report, false), 'start', 'l’écran propose l’autorisation');
  // Le joueur répond « Autoriser » à l'invite de Windows : sa règle reste au démarrage suivant.
  machine.rules = queryUser(7, false);
  const next = await guardFirewall(firewall, { log: () => undefined });
  assert.equal(next.app, 'allowed');
  assert.equal(machine.rules.filter((r) => r.program === EXE.toLowerCase()).length, 2, 'règles de l’invite intactes');
  // « Autoriser » dans Cyber Pinball : la tâche couvre cette copie, la réparation remarche sans invite.
  await firewall.allow();
  assert.equal(firewall.taskState(), true);
  machine.rules = queryUser(7, true);
  assert.equal(await firewall.repair(), true);
});

test('l’application vérifie les règles à chaque démarrage et juste après une mise à jour, jamais au milieu d’une partie', () => {
  const front = frontendSource();
  assert.match(front, /if \(socialMode !== 'off'\) void checkFirewallAtStart\(\)/, 'à chaque démarrage, réseau des bornes en marche');
  const check = front.slice(front.indexOf('async function checkFirewallAtStart'), front.indexOf('function showBanner'));
  assert.match(check, /const update = updates\.justInstalled\(\);/, 'la mise à jour constatée au démarrage');
  assert.match(check, /guardFirewall\(socialFirewall, /);
  assert.match(check, /const screen = firewallScreenAtStart\(report, Boolean\(update\)\);/, 'après une mise à jour, ou la règle de Cyber Pinball manquante');
  assert.match(check, /if \(screen && announcementsAllowed\(\) && attract\.idleFor\(\) >= ANNOUNCE_QUIET_MS && state\.phase === 'menu' && !guest\.active && !closing\) friendsMenu\.openFirewall\(\(\) => library\.leave\(\), screen\)/, 'l’écran seulement sur l’écran des tables, roue au repos, par la porte des annonces (annonces.ts)');
  assert.match(check, /showBanner\(/, 'sinon, un constat en haut du menu');
  const updates = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'updates-menu.ts'), 'utf8');
  assert.match(updates, /if \(outcome\.kind === 'installed'\) installed = \{ from: outcome\.from, to: outcome\.to \};/, 'mise à jour complète ou légère : le même constat au démarrage');
  // L'installeur retire aussi les règles de l'invite de Windows avant de poser la sienne, et la désinstallation la tâche.
  const nsi = fs.readFileSync(path.join(REPO_ROOT, 'scripts', 'installeur', 'cyberpinball.nsi'), 'utf8');
  assert.match(nsi, /netsh advfirewall firewall delete rule name="all" dir=in program="\$Racine\\app\\\$\{EXE\}" >nul 2>&1 & netsh advfirewall firewall add rule name="Cyber Pinball"/);
  const uninstall = nsi.slice(nsi.indexOf('Section "Uninstall"'), nsi.indexOf('SectionEnd', nsi.indexOf('Section "Uninstall"')));
  assert.match(uninstall, new RegExp(`schtasks /delete /tn "${FIREWALL_REPAIR_TASK}" /f & rmdir /s /q "%ProgramData%\\\\${FIREWALL_REPAIR_DIR}"`), 'la tâche et son script');
});

test('règles de l’invite sur le seul profil Public : autorisé sur un réseau public, partiel (et dit) sur un réseau privé, relu sans relance', async () => {
  const ruleOn = (net: number) => {
    const { machine, run, repairScript } = fakeMachine({ rules: queryUser(4, false), task: false, net });
    const asked: string[] = [];
    const wrapped = async (file: string, args: string[]) => {
      const r = await run(file, args);
      if (args.includes('-File')) asked.push(fs.readFileSync(args[args.indexOf('-File') + 1]!, 'utf8'));
      return r;
    };
    const firewall = createFirewallRule({ exe: EXE, simulated: false, lan: () => '192.168.68.54', run: wrapped, wait: async () => undefined, repairScript }) as Rule & { detail(): object | undefined };
    return { machine, firewall, asked };
  };
  const pub = ruleOn(0);
  assert.equal(await pub.firewall.check(), 'allowed', 'réseau public, règle sur Public');
  assert.match(pub.asked[0]!, /Get-NetIPAddress -IPAddress '192\.168\.68\.54'/, 'le profil est lu pour la carte du QR');
  const priv = ruleOn(1);
  assert.equal(await priv.firewall.check(), 'partial', 'réseau privé, règle sur Public seulement');
  assert.match(firewallStateText(priv.firewall.detail() as never), /autorisé que sur le réseau public, ton réseau est privé/);
  // Une règle posée à la main dans Windows : l'état change à la relecture, sans nouvelle instance.
  priv.machine.rules = [...priv.machine.rules, ...queryUser(2, false)];
  assert.equal(await priv.firewall.check(), 'allowed');
});

test('« Autoriser » : l’état de VPX et celui de l’application sont jugés à part, la vraie cause est dite', async () => {
  const { machine, run, repairScript } = fakeMachine({ rules: queryUser(4, true), task: false });
  // VPX est ailleurs que là où la règle est posée : sa règle ne sera jamais « closed ».
  const firewall = createFirewallRule({ exe: EXE, simulated: false, vpx: () => [VPX_REAL, 'D:\\Autre\\VPinballX.exe'], run, wait: async () => undefined, repairScript }) as Rule;
  const r = (await firewall.allow()) as { error?: string };
  assert.equal(machine.elevations, 1);
  assert.equal(firewall.state(), 'allowed', 'l’application est bien autorisée');
  assert.match(r.error ?? '', /Cyber Pinball est autorisé, mais la règle qui ferme VPX/, 'la cause : VPX, pas l’application');
  // Application encore bloquée après l'autorisation (règle de groupe, par exemple) : la raison réelle.
  const stuck = fakeMachine({ rules: queryUser(4, true), task: false });
  const wrapped = async (file: string, args: string[]) => {
    const out = await stuck.run(file, args);
    if (args.includes('-Command')) stuck.machine.rules = queryUser(4, true);
    return out;
  };
  const f2 = createFirewallRule({ exe: EXE, simulated: false, lan: () => '192.168.68.54', run: wrapped, wait: async () => undefined, repairScript: stuck.repairScript }) as Rule;
  const r2 = (await f2.allow()) as { error?: string };
  assert.match(r2.error ?? '', /bloque Cyber Pinball/, 'la raison réelle du refus');
});
