// Table UnSpike (SPIKE 2) : pendant son démarrage, le jeu Stern configure chaque bobine, et le connecteur
// d'UnSpike 1.1.0 prend ces commandes pour des tirs (une bille éjectée puis lancée vers 30 s, relevé du
// 13/12/2026). Les tables lisent leurs bobines par core.vbs, soit depuis UnSpike.vbs, soit depuis leur
// propre script : on pose à côté de la table un core.vbs refait avant chaque partie depuis celui que VPX
// aurait lu, avec une retenue sur sa lecture des bobines. La même retouche ignore Start tant que le jeu ne lit pas
// ses boutons : la machine garderait l'appui et lancerait une partie à la fin de son démarrage.

import * as fs from 'node:fs';
import * as path from 'node:path';

import type { CabinetButtons } from './model';
import { findCoreVbs } from './vpmaddball';
import { readVpxScript } from './vpxinfo';

export const SPIKE_CORE_MARK = "' CyberPinball-spike-core";

// ---------------------------------------------------------------------------
// Bouton d'action Stern. La table préparée ferme son contact sur la touche « Lockbar » de VPX. Une borne
// sans ce bouton le reçoit sur le MagnaSave gauche : LockBarKey prend sa touche et LeftMagnaSave n'en a
// plus, pour que le script d'origine ne le voie pas en même temps. Jamais si le jeu joue avec ce MagnaSave.

/**
 * lockbar : la borne a son bouton ; magna : le MagnaSave gauche le remplace ; magna-pris : le jeu s'en sert,
 * l'action reste sur la touche Lockbar de VPX (Alt gauche d'origine) ; autre : ce jeu l'a sur une autre touche.
 */
export type SpikeAction = 'lockbar' | 'magna' | 'magna-pris' | 'autre';

/** Lignes du script sans leurs commentaires. */
function codeLines(script: string): string[] {
  return script.split(/\r?\n/).map((line) => line.replace(/^((?:[^'"]|"[^"]*")*)'.*$/, '$1').trim());
}

/** Le contact d'action se ferme-t-il sur LockBarKey (même ligne que le test, ou l'une des deux suivantes) ? */
function actionOnLockbar(lines: readonly string[]): boolean {
  return lines.some((line, i) => /^(If|ElseIf|Case)\b.*\bLockBarKey\b/i.test(line) && /Controller\.Switch\s*\(\s*(1034|swLaunch)\s*\)/i.test(lines.slice(i, i + 3).join('\n')));
}

/** Le MagnaSave gauche ferme un contact, aimante ou actionne quelque chose : le jeu joue avec. */
function leftMagnaPlays(lines: readonly string[]): boolean {
  const acts = /Controller\.Switch|PulseSw|MagnetOn|RotateToEnd|\.Fire\b|\.Kick\b/i;
  return lines.some((line, i) => {
    if (!/\bLeftMagnaSave\b/i.test(line)) return false;
    if (acts.test(line)) return true;
    if (!/^(If|ElseIf)\b.*\bThen$|^Case\b[^:]*$/i.test(line)) return false;
    for (const next of lines.slice(i + 1, i + 12)) {
      if (/^(End If|Else|ElseIf\b|Case\b|End Select|End Sub)/i.test(next)) return false;
      if (acts.test(next)) return true;
    }
    return false;
  });
}

/**
 * Où est le bouton d'action de ce jeu sur cette borne. `vpxMapping` : [Input] Mapping.Lockbar de VPX, pour un
 * bouton réglé dans VPX même (vide ou « Key;226 » : la valeur d'origine, donc pas réglé).
 */
export function spikeAction(script: string, buttons: CabinetButtons | undefined, vpxMapping?: string): SpikeAction {
  const lines = codeLines(script);
  if (!actionOnLockbar(lines)) return 'autre';
  if (buttons?.lockbar || (vpxMapping?.trim() && vpxMapping.trim() !== 'Key;226')) return 'lockbar';
  return leftMagnaPlays(lines) ? 'magna-pris' : 'magna';
}

/** Script de la table : le .vbs de même nom, sinon celui du .vpx. */
export function spikeTableScript(tableFile: string): string | undefined {
  const beside = tableFile.replace(/\.vpx$/i, '.vbs');
  return fs.existsSync(beside) ? fs.readFileSync(beside, 'latin1') : readVpxScript(tableFile); // lecture entière : script .vbs d'une table
}

const MAGNA_ACTION = `' The cabinet has no Lockbar button: the left MagnaSave is the action button.
Dim PadActionKey
If IsEmpty(PadActionKey) Then PadActionKey = LeftMagnaSave
On Error Resume Next
ExecuteGlobal "Dim LockBarKey"
LockBarKey = PadActionKey
ExecuteGlobal "Dim LeftMagnaSave"
LeftMagnaSave = -2
Err.Clear
On Error Goto 0
`;

/** Ligne écrite dans %TEMP%\\unspike-vpx.log quand la retenue rend les bobines et Start. */
export const SPIKE_GATE_OPEN = 'boot coil gate open';

/** Le core.vbs à côté de cette table porte-t-il la retenue ? */
export function spikeGated(tableFile: string): boolean {
  const beside = path.join(path.dirname(tableFile), 'core.vbs');
  return fs.existsSync(beside) && fs.readFileSync(beside, 'latin1').startsWith(SPIKE_CORE_MARK);
}

export const SPIKE_BOOT_GATE = `' ---- Cyber Pinball: the boot configuration of the coils is not a fire.
' While it starts, a SPIKE 2 game sends each coil board one command per coil
' that only configures it. UnSpike 1.1.0's controller reports them as solenoid
' fires: the trough ejected a ball and the auto plunger shot it, about 30 s
' after Run, before the game had read a single switch. core.vbs's solenoid
' changes are dropped until that burst has passed (GameOnSolenoid excepted:
' the controller says it once, and dropping it would leave the flippers dead).
' Any other controller (no PadStatus) passes through at once.
Dim PadBootOpen : PadBootOpen = False
Dim PadBootLast : PadBootLast = -1      ' GameTime of the last dropped coil change
Dim PadBootReady : PadBootReady = -1    ' GameTime the switches were first read
Dim PadBootLooked : PadBootLooked = -1000

' Start is ignored while the coils are dropped: the machine keeps an earlier
' press and would start a game at the end of its boot, or one whose first ball
' is never ejected. StartGameKey is
' VPX's, so a variable of the same name hides it from the table meanwhile.
Dim PadStartKey
If IsEmpty(PadStartKey) Then PadStartKey = StartGameKey
On Error Resume Next
ExecuteGlobal "Dim StartGameKey"
StartGameKey = -1
Err.Clear
On Error Goto 0

Private Sub PadStartBack
	If StartGameKey <> PadStartKey Then
		StartGameKey = PadStartKey
		PadBootLog "Start accepted at " & GameTime & " ms"
	End If
End Sub

Private Sub PadBootLog(msg)
	On Error Resume Next
	Dim fso, f
	Set fso = CreateObject("Scripting.FileSystemObject")
	Set f = fso.OpenTextFile(fso.GetSpecialFolder(2) & "\\unspike-vpx.log", 8, True)
	f.WriteLine Now & " " & msg
	f.Close
	Err.Clear
End Sub

' Never before the switches are read: a lone coil may move long before the burst.
' Then 2 s without a coil change; 5 s after the reading if the controller absorbed
' the burst or the coils never rest; 2 minutes at most.
Private Sub PadBootCheck
	Dim t : t = GameTime
	If PadBootReady < 0 And t - PadBootLooked >= 500 Then
		PadBootLooked = t
		Dim status, missing : status = ""
		On Error Resume Next
		status = Controller.PadStatus
		missing = Err.Number <> 0
		Err.Clear
		On Error Goto 0
		If missing Then PadBootOpen = True : PadBootLog "boot coil gate open at " & t & " ms" : PadStartBack : Exit Sub
		If status <> "" And InStr(status, """switch_ids"":0,") = 0 Then PadBootReady = t
	End If
	If PadBootReady >= 0 Then
		If t - PadBootReady >= 5000 Then PadBootOpen = True
		If PadBootLast >= 0 And t - PadBootReady >= 2000 And t - PadBootLast >= 2000 Then PadBootOpen = True
	End If
	If t >= 120000 Then PadBootOpen = True
	If PadBootOpen Then PadStartBack : PadBootLog "boot coil gate open at " & t & " ms"
End Sub

Function PadBootSolenoids(changed)
	If Not PadBootOpen Then PadBootCheck
	If PadBootOpen Or Not IsArray(changed) Then PadBootSolenoids = changed : Exit Function
	Dim i, gameOn : gameOn = Empty
	For i = 0 To UBound(changed)
		If changed(i, 0) = GameOnSolenoid Then
			gameOn = changed(i, 1)
		Else
			PadBootLast = GameTime
		End If
	Next
	If IsEmpty(gameOn) Then PadBootSolenoids = Empty : Exit Function
	Dim only(0, 1)
	only(0, 0) = GameOnSolenoid
	only(0, 1) = gameOn
	PadBootSolenoids = only
End Function
`;

const READ_RE = /(ChgSol\s*=\s*)((?:Controller)?\.ChangedSolenoids)/gi;

/** core.vbs avec la retenue ; undefined s'il ne lit pas ses bobines comme attendu (on n'y touche pas). */
export function gateSpikeCore(text: string, magnaAction = false): string | undefined {
  const gated = text.replace(READ_RE, '$1PadBootSolenoids($2)');
  if (gated === text) return undefined;
  const eol = /\r\n/.test(text) ? '\r\n' : '\n';
  const gate = (SPIKE_BOOT_GATE + (magnaAction ? `\n${MAGNA_ACTION}` : '')).split(/\r?\n/).join(eol);
  return `${SPIKE_CORE_MARK}${eol}${gated}${/\n$/.test(gated) ? '' : eol}${eol}${gate}`;
}

export type SpikeCoreResult =
  /** Table sans UnSpike.vbs à côté : rien à faire. */
  | 'absent'
  | 'refait'
  /** Un core.vbs à côté de la table qui n'est pas le nôtre : il reste tel quel. */
  | 'garde-joueur'
  | 'core-inconnu';

/** Avant une partie, après les autres retouches de core.vbs (écoute DOF) pour les reprendre. */
export function installSpikeCore(tableFile: string, vpxExe: string, vpxPrefDir: string, magnaAction = false): SpikeCoreResult {
  const dir = path.dirname(tableFile);
  if (!fs.existsSync(path.join(dir, 'UnSpike.vbs'))) return 'absent';
  const beside = path.join(dir, 'core.vbs');
  if (fs.existsSync(beside)) {
    if (!fs.readFileSync(beside, 'latin1').startsWith(SPIKE_CORE_MARK)) return 'garde-joueur';
    fs.rmSync(beside);
  }
  const source = findCoreVbs(tableFile, vpxExe, vpxPrefDir);
  const gated = source ? gateSpikeCore(fs.readFileSync(source, 'latin1'), magnaAction) : undefined;
  if (gated === undefined) return 'core-inconnu';
  fs.writeFileSync(beside, gated, 'latin1');
  return 'refait';
}
