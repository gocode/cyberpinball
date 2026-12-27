// garde-depot : relit les sources de tout le dépôt ; passée à chaque vérification de branche, où qu'elle soit rangée (scripts/verifier.mjs)
// PowerShell sans les signes d'un logiciel malveillant (powershell.ts). Le 19/11/2026, un antivirus
// (détection comportementale, « Trojan.Win32.Generic ») a mis l'exécutable de Cyber Pinball en
// quarantaine au démarrage : il lançait sans fenêtre PowerShell avec un script encodé
// (-EncodedCommand), la politique d'exécution contournée (-ExecutionPolicy Bypass), et listait les
// antivirus du poste (SecurityCenter2, AntiVirusProduct) ; sa tâche de réparation du pare-feu, aux
// droits d'administrateur, suivait le même modèle.
//
// Invariant : aucun code livré (application, cœur, paquets, pages, installeur) ne contient ces
// gestes, ni rien qui décode et exécute un script à la volée. Les commentaires, qui racontent
// l'histoire, ne comptent pas.

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { DEDICATED_PROBE_SCRIPT } from '../dedicated';
import { POWERSHELL_POLICY, powershellExe, powershellFileArgs, powershellFileText, UAC_REFUSED_TEST, writeTempPowershellScript } from '../powershell';
import { REPO_ROOT } from './i18n-scan';

/** Les gestes interdits, et pourquoi. */
const FORBIDDEN: { pattern: RegExp; why: string }[] = [
  { pattern: /EncodedCommand/i, why: 'script encodé en base 64 : passer par un fichier .ps1 lisible (writeTempPowershellScript)' },
  { pattern: /\bBypass\b/, why: `politique d'exécution contournée : ${POWERSHELL_POLICY} (POWERSHELL_POLICY)` },
  { pattern: /AntiVirusProduct|SecurityCenter2/i, why: 'relevé des antivirus du poste' },
  { pattern: /'-WindowStyle',\s*'Hidden'/, why: 'fenêtre cachée par argument : windowsHide suffit' },
  { pattern: /FromBase64String|Invoke-Expression/i, why: 'script décodé ou évalué à la volée' },
];

/** Les dossiers du code livré, et les extensions lues. */
const SHIPPED: { dir: string; ext: RegExp }[] = [
  { dir: 'app/src', ext: /\.ts$/ },
  { dir: 'app/renderer', ext: /\.(js|html)$/ },
  { dir: 'packages/core/src', ext: /\.ts$/ },
  { dir: 'packages/win-displays/src', ext: /\.ts$/ },
  { dir: 'packages/installer/src', ext: /\.ts$/ },
  { dir: 'scripts/installeur', ext: /\.(nsi|nsh)$/ },
];

function filesIn(dir: string, ext: RegExp): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === 'test' || e.name === 'node_modules' || e.name === 'dist' ? [] : filesIn(full, ext);
    return ext.test(e.name) ? [full] : [];
  });
}

/** Le texte sans ses commentaires de ligne (// en JavaScript, ; en NSIS, # en PowerShell en tête de ligne). */
function withoutComments(text: string, nsis: boolean): string {
  return text
    .split(/\r?\n/)
    .map((line) => {
      if (nsis) return /^\s*;/.test(line) ? '' : line.replace(/\s;\s.*$/, '');
      if (/^\s*(\/\/|\*|\/\*|#)/.test(line)) return '';
      return line.replace(/(^|[^:'"`])\/\/.*$/, '$1');
    })
    .join('\n');
}

test('le code livré ne lance jamais PowerShell comme un logiciel malveillant', () => {
  const found: string[] = [];
  let read = 0;
  for (const { dir, ext } of SHIPPED) {
    for (const file of filesIn(path.join(REPO_ROOT, dir), ext)) {
      read++;
      const text = withoutComments(fs.readFileSync(file, 'utf8'), /\.ns[ih]$/.test(file));
      text.split('\n').forEach((line, i) => {
        for (const { pattern, why } of FORBIDDEN) if (pattern.test(line)) found.push(`${path.relative(REPO_ROOT, file)}:${i + 1} : ${why}\n    ${line.trim().slice(0, 160)}`);
      });
    }
  }
  assert.ok(read > 100, `trop peu de fichiers lus (${read}) : les dossiers ont changé de place ?`);
  assert.deepEqual(found, []);
});

test('le test reconnaît bien chaque geste interdit, et laisse passer les commentaires', () => {
  const samples = [
    "spawn(ps, ['-NoProfile', '-EncodedCommand', encoded])",
    "['-ExecutionPolicy', 'Bypass', '-File', f]",
    'Get-CimInstance -Namespace root/SecurityCenter2 -ClassName AntiVirusProduct',
    "spawn(ps, ['-WindowStyle', 'Hidden', '-File', f])",
    '[Text.Encoding]::Unicode.GetString([Convert]::FromBase64String($s))',
  ];
  for (const line of samples) assert.ok(FORBIDDEN.some(({ pattern }) => pattern.test(withoutComments(line, false))), line);
  assert.equal(withoutComments('// avant : -EncodedCommand et Bypass', false).trim(), '');
  assert.equal(withoutComments('const x = 1; // -EncodedCommand', false).trim(), 'const x = 1;');
  assert.equal(withoutComments("const url = 'https://exemple.test/Bypass';", false), "const url = 'https://exemple.test/Bypass';", 'une adresse n’est pas un commentaire');
  assert.equal(withoutComments('; Bypass dans un commentaire NSIS', true).trim(), '');
});

test('un script PowerShell passe par un fichier lisible : BOM, CRLF, RemoteSigned', () => {
  assert.deepEqual(powershellFileArgs('C:\\Temp\\a.ps1'), ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'RemoteSigned', '-File', 'C:\\Temp\\a.ps1']);
  const text = powershellFileText('$a = 1\n$b = 2');
  assert.equal(text.charCodeAt(0), 0xfeff, 'BOM : Windows PowerShell 5.1 lirait sinon en ANSI');
  assert.equal(text.slice(1), '$a = 1\r\n$b = 2\r\n');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-ps-'));
  try {
    const file = writeTempPowershellScript('essai', 'Write-Output "é"', dir);
    assert.equal(path.basename(file), 'cyberpinball-essai.ps1', 'un nom fixe : relancé, il remplace le précédent');
    assert.equal(fs.readFileSync(file, 'utf8'), powershellFileText('Write-Output "é"'));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------------------
// Rien de ce que Windows traduit n'est comparé à un mot. Le 12/12/2026, un joueur sous Windows en français ne
// pouvait pas remplacer son bureau : ObjectClass y vaut « Utilisateur », et le relevé cherchait « User ».

/** Comparaisons à un mot que Windows traduit : la classe d'un compte, le message d'une erreur. */
const TRANSLATED: { pattern: RegExp; why: string }[] = [
  { pattern: /ObjectClass\s+-i?c?(eq|ne|like|match|in)\s+['"(@]/i, why: 'ObjectClass est traduit par Windows : reconnaître le compte à son SID (DEDICATED_PROBE_SCRIPT)' },
  { pattern: /Exception\.Message\s+-i?c?(not)?(eq|ne|like|match)\b/i, why: 'message traduit par Windows : comparer au message du code d’erreur (UAC_REFUSED_TEST)' },
];

test('le code livré ne compare jamais un mot que Windows traduit', () => {
  const found: string[] = [];
  for (const { dir, ext } of SHIPPED) {
    for (const file of filesIn(path.join(REPO_ROOT, dir), ext)) {
      withoutComments(fs.readFileSync(file, 'utf8'), /\.ns[ih]$/.test(file))
        .split('\n')
        .forEach((line, i) => {
          for (const { pattern, why } of TRANSLATED) if (pattern.test(line)) found.push(path.relative(REPO_ROOT, file) + ':' + (i + 1) + ' : ' + why);
        });
    }
  }
  assert.deepEqual(found, []);
  for (const line of ["$_.ObjectClass -eq 'User'", "$_.Exception.Message -match 'cancel|annul'"]) assert.ok(TRANSLATED.some(({ pattern }) => pattern.test(line)), line);
  assert.ok(!TRANSLATED.some(({ pattern }) => pattern.test('$_.ObjectClass -eq $userClass')), 'la classe relevée sur ce Windows est permise');
});

const powershell = (script: string) => execFileSync(powershellExe(), ['-NoProfile', '-NonInteractive', '-Command', script], { encoding: 'utf8', windowsHide: true }).trim();

/** Le relevé réel, sur des comptes inventés : les deux commandes de Windows sont remplacées, rien n'est lu du poste. */
function otherAdmins(userClass: string, groupClass: string, others: string): unknown {
  const fake = [
    'function Member($name, $sid, $class) { [pscustomobject]@{ Name = $name; SID = $sid; ObjectClass = $class } }',
    'function Get-LocalGroupMember { [CmdletBinding()] param($SID)',
    "  Member 'PC\\Integre' 'S-1-5-21-1-2-3-500' '" + userClass + "'",
    "  Member 'PC\\Borne' ([System.Security.Principal.WindowsIdentity]::GetCurrent().User.Value) '" + userClass + "'",
    "  Member 'DOMAINE\\Admins' 'S-1-5-21-7-8-9-512' '" + groupClass + "'",
    others,
    '}',
    'function Get-LocalUser { [CmdletBinding()] param($SID)',
    "  if ($SID -eq 'S-1-5-21-1-2-3-500' -or $SID -eq 'S-1-5-21-1-2-3-1003') { [pscustomobject]@{ Enabled = $false } }",
    "  elseif ($SID -like 'S-1-5-21-1-2-3-*') { [pscustomobject]@{ Enabled = $true } }",
    '}',
  ].join('\n');
  return (JSON.parse(powershell(fake + '\n' + DEDICATED_PROBE_SCRIPT)) as { otherAdmins?: unknown }).otherAdmins;
}

test('borne dédiée : l’administrateur de secours est reconnu quelle que soit la langue de Windows', { skip: process.platform !== 'win32' }, () => {
  for (const [user, group] of [['User', 'Group'], ['Utilisateur', 'Groupe'], ['Benutzer', 'Gruppe']] as const) {
    const others = [
      "  Member 'PC\\maintenance' 'S-1-5-21-1-2-3-1002' '" + user + "'",
      "  Member 'PC\\eteint' 'S-1-5-21-1-2-3-1003' '" + user + "'",
      "  Member 'DOMAINE\\technicien' 'S-1-5-21-7-8-9-1100' '" + user + "'",
    ].join('\n');
    assert.deepEqual(otherAdmins(user, group, others), ['maintenance', 'technicien'], user + ' : ni compte désactivé, ni groupe');
    assert.deepEqual(otherAdmins(user, group, ''), [], user + ' : aucun autre administrateur');
  }
  assert.equal(otherAdmins('User', 'Group', "  throw 'illisible'"), undefined, 'liste illisible : à vérifier, pas bloquant');
});

test('autorisation de Windows refusée : reconnue par son code, pas par un mot', { skip: process.platform !== 'win32' }, () => {
  const check = (code: number) => powershell('try { throw (New-Object InvalidOperationException ("Essai : " + ([ComponentModel.Win32Exception]' + code + ').Message)) } catch { ' + UAC_REFUSED_TEST + ' }');
  assert.equal(check(1223), 'True');
  assert.equal(check(2), 'False', 'fichier introuvable : une erreur, pas un refus');
});

// ---------------------------------------------------------------------------
// Windows PowerShell 5.1 ne doit jamais hériter du PSModulePath de PowerShell 7. Le 27/12/2026, la suite lancée
// depuis pwsh échouait sur « Get-FileHash n'est pas reconnu » : 5.1 chargeait les modules de la 7. Chaque point
// d'entrée Node qui lance PowerShell retire la variable (5.1 reprend alors la sienne, lue dans le Registre).

/** Un lancement de PowerShell sur ce poste (pas un ordre envoyé par ssh, ni le texte d'un script). */
const LAUNCH = /\b(?:spawn|spawnSync|exec|execFile|execFileSync|execSync)\(\s*['"`](?:powershell|pwsh)\b|^const \w+ = ['"`].*powershell\.exe['"`];/m;
const FORGETS = /^delete process\.env\.PSModulePath;/m;

/** Sans la ligne, et pourquoi. */
const EXEMPT: Record<string, string> = {
  'scripts/vpx-corrige.mjs': 'le fichier entre dans l’empreinte de VPX corrigé (le toucher recompile tout) ; fabriquer.mjs, qui le charge, retire la variable',
};

test('chaque point d’entrée qui lance Windows PowerShell oublie le PSModulePath hérité', () => {
  // L'application : une fois pour tous ses lancements (application et cœur), à son point d'entrée.
  assert.match(fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'main.ts'), 'utf8'), FORGETS);
  const found: string[] = [];
  let launchers = 0;
  for (const dir of ['scripts', 'interne']) {
    for (const file of filesIn(path.join(REPO_ROOT, dir), /(?<!\.test)\.[cm]js$/)) {
      const text = fs.readFileSync(file, 'utf8');
      const name = path.relative(REPO_ROOT, file).replace(/\\/g, '/');
      if (!LAUNCH.test(text)) continue;
      launchers++;
      if (!FORGETS.test(text) && !(name in EXEMPT)) found.push(`${name} : ajouter « delete process.env.PSModulePath; » après les imports`);
    }
  }
  assert.ok(launchers >= 8, `trop peu de lanceurs reconnus (${launchers})`);
  assert.deepEqual(found, []);
  assert.ok(LAUNCH.test("execFile(\n      'powershell.exe',"), 'appel sur plusieurs lignes reconnu');
  assert.ok(!LAUNCH.test("spawnSync('ssh', ['pincab', 'powershell'])"), 'la borne a son propre environnement');
});
