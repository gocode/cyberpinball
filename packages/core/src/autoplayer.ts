// i18n-ignore-file : outil interne des essais de la borne, jamais montré dans l'interface ; lignes du journal des essais et code VBScript.
// Joueur automatique des essais sur la borne (outil interne `partie --joueur`, jamais hors autopilote).
// Il sait où est la bille : un .vbs nommé comme la table, que VPX joue à la place du script de la table
// (scriptpatch.ts), reprend le script en vigueur et lui ajoute un bloc. Ce bloc, appelé par les minuteurs
// de la table, relève la bille et les flippers (échantillon, délai commande -> mouvement du flipper, plongeur)
// dans un fichier du dossier des journaux, et joue : il appuie sur la touche du flipper comme le joueur, par le
// KeyDown de la table, quand une bille descend dans sa zone, et plonge la bille du couloir. À la fin de la partie
// le .vbs est retiré (celui qui était là est remis) et le relevé est résumé en chiffres (summarizePlayer).
// Rien n'en reste : removePlayer le défait aussi au démarrage de l'application et à l'arrêt de la partie.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { renameWithRetry } from './atomicwrite';
import { commentStart } from './vbscript';
import { readVpxScript } from './vpxinfo';

/** Début de la dernière ligne d'un .vbs du joueur automatique. */
export const PLAYER_MARK = "' CyberPinball-joueur ";
/** Fin du nom du .vbs d'origine, gardé à côté le temps de la partie. */
export const PLAYER_BACKUP_SUFFIX = '.avant-joueur';

export interface PlayerPlan {
  /** Nom de l'objet table (Table1) : celui de son KeyDown. */
  table: string;
  left?: string;
  right?: string;
  /** Minuteurs de la table où brancher le relevé. */
  timers: string[];
  /** Tous les objets que le script traite en flipper : le joueur choisit les deux du bas à l'exécution, par leur place sur la table (un nom ne dit pas lequel est le flipper du bas). */
  candidates: string[];
}

function codeLines(script: string): string[] {
  return script.split(/\r?\n/).map((line) => {
    const at = commentStart(line);
    return at < 0 ? line : line.slice(0, at);
  });
}

/** Ce que le script laisse au joueur : le KeyDown de la table, les flippers qu'il lève, les minuteurs. undefined s'il manque son KeyDown, son KeyUp ou un minuteur. */
export function playerPlan(script: string): PlayerPlan | undefined {
  const rows = codeLines(script);
  let table: string | undefined;
  const flippers = new Set<string>();
  const seen = new Set<string>();
  const timers: string[] = [];
  for (const row of rows) {
    const key = /^\s*(?:(?:public|private)\s+)?sub\s+(\w+)_KeyDown\b/i.exec(row);
    if (key && !table) table = key[1];
    const timer = /^\s*(?:(?:public|private)\s+)?sub\s+(\w+)_Timer\b/i.exec(row);
    if (timer && !timers.includes(timer[1]!)) timers.push(timer[1]!);
    for (const m of row.matchAll(/\b(\w+)\.(?:RotateToEnd|RotateToStart|CurrentAngle|EndAngle|StartAngle)\b/gi)) if (!seen.has(m[1]!.toLowerCase())) { seen.add(m[1]!.toLowerCase()); flippers.add(m[1]!); }
  }
  if (!table || !timers.length) return undefined;
  const upRe = new RegExp(`^\\s*(?:(?:public|private)\\s+)?sub\\s+${table}_KeyUp\\b`, 'i');
  if (!rows.some((row) => upRe.test(row))) return undefined;
  // Ordre de repli : les noms sans « top », « upper », « mini » ni chiffre d'abord.
  const names = [...flippers].sort((a, b) => Number(/top|upper|mini|\d$/i.test(a)) - Number(/top|upper|mini|\d$/i.test(b)));
  const left = names.find((n) => /left/i.test(n)) ?? names.find((n) => /^l/i.test(n));
  const right = names.find((n) => /right/i.test(n)) ?? names.find((n) => /^r/i.test(n));
  return { table, ...(left ? { left } : {}), ...(right ? { right } : {}), timers, candidates: names.slice(0, 40) };
}

/** Le bloc ajouté au script (VBScript), pour ce plan et ce fichier de relevé. */
export function playerBlock(plan: PlayerPlan, outFile: string): string[] {
  const key = (code: string) => `${plan.table}_KeyDown ${code}`;
  const up = (code: string) => `${plan.table}_KeyUp ${code}`;
  const sides: { i: number; flipper?: string; code: string; sign: string }[] = [
    { i: 0, flipper: plan.left, code: 'LeftFlipperKey', sign: '1' },
    { i: 1, flipper: plan.right, code: 'RightFlipperKey', sign: '-1' },
  ];
  const out: string[] = [];
  const add = (...lines: string[]) => out.push(...lines);
  // Géométrie des flippers au relevé (début du fichier) : de quoi vérifier la zone où le joueur les lève.
  const geometry = ' & CPJ_Geo(CPJ_fo(0)) & CPJ_Geo(CPJ_fo(1)) & "," & CPJ_nm(0) & "," & CPJ_nm(1)';
  add(
    `${PLAYER_MARK}${JSON.stringify({ table: plan.table, left: plan.left, right: plan.right })}`,
    'Dim CPJ_fso, CPJ_buf, CPJ_lastS, CPJ_lastFlush, CPJ_ready, CPJ_still, CPJ_plungeAt, CPJ_plungeDown, CPJ_lx, CPJ_ly',
    'Dim CPJ_zT(1), CPJ_fo(1), CPJ_nm(1), CPJ_by(1)',
    'Dim CPJ_down(1), CPJ_cmdT(1), CPJ_cmdG(1), CPJ_ang0(1), CPJ_pend(1), CPJ_waitT(1)',
    // Longueur du flipper : la propriété du script VPX est Length (FlipperRadius n'existe pas : l'ancienne lecture échouait en silence).
    'Function CPJ_FL(f)',
    '  On Error Resume Next',
    '  CPJ_FL = 0 : Dim v : v = 0',
    '  v = f.Length : If Err.Number = 0 Then CPJ_FL = v : Exit Function',
    '  Err.Clear : v = f.FlipperRadius : If Err.Number = 0 Then CPJ_FL = v',
    '  Err.Clear',
    'End Function',
    // Géométrie d'un flipper pour l'en-tête du relevé : une valeur illisible s'écrit « ? » au lieu d'effacer la ligne.
    'Function CPJ_Geo(f)',
    '  On Error Resume Next',
    '  Dim v, g : g = ""',
    '  v = "?" : v = f.X : Err.Clear : g = g & "," & v',
    '  v = "?" : v = f.Y : Err.Clear : g = g & "," & v',
    '  v = "?" : v = CPJ_FL(f) : Err.Clear : g = g & "," & v',
    '  v = "?" : v = f.StartAngle : Err.Clear : g = g & "," & v',
    '  v = "?" : v = f.EndAngle : Err.Clear : g = g & "," & v',
    '  CPJ_Geo = g',
    'End Function',
    // Choix des flippers du jeu : parmi les objets que le script traite en flipper, les plus bas de la table, un à gauche et un à droite.
    'Sub CPJ_Cand(o, nm)',
    '  On Error Resume Next',
    '  Dim cx, cy, cv, sd : cv = "?" : cv = o.EndAngle : If Err.Number <> 0 Then Err.Clear : Exit Sub',
    '  cx = o.X : cy = o.Y : If Err.Number <> 0 Then Err.Clear : Exit Sub',
    `  sd = 0 : If cx >= ${plan.table}.Width / 2 Then sd = 1`,
    '  If cy > CPJ_by(sd) Then CPJ_by(sd) = cy : Set CPJ_fo(sd) = o : CPJ_nm(sd) = nm',
    'End Sub',
    'Sub CPJ_Pick',
    '  On Error Resume Next',
    '  CPJ_by(0) = -1E+30 : CPJ_by(1) = -1E+30 : CPJ_nm(0) = "?" : CPJ_nm(1) = "?"',
    ...plan.candidates.map((c) => `  CPJ_Cand ${c}, "${c}"`),
    ...(plan.left ? [`  If CPJ_nm(0) = "?" Then Set CPJ_fo(0) = ${plan.left} : CPJ_nm(0) = "${plan.left}"`] : []),
    ...(plan.right ? [`  If CPJ_nm(1) = "?" Then Set CPJ_fo(1) = ${plan.right} : CPJ_nm(1) = "${plan.right}"`] : []),
    'End Sub',
    'Sub CPJ_Flush',
    '  On Error Resume Next',
    '  If Len(CPJ_buf) = 0 Then Exit Sub',
    '  If IsEmpty(CPJ_fso) Then Set CPJ_fso = CreateObject("Scripting.FileSystemObject")',
    `  Dim f : Set f = CPJ_fso.OpenTextFile("${outFile.replace(/"/g, '')}", 8, True)`,
    '  f.Write CPJ_buf : f.Close',
    '  CPJ_buf = ""',
    'End Sub',
    'Sub CPJ_Press(s, code, nowMs)',
    '  On Error Resume Next',
    '  CPJ_down(s) = True : CPJ_cmdT(s) = nowMs : CPJ_cmdG(s) = GameTime : CPJ_pend(s) = True',
    '  If s = 0 Then',
    '    CPJ_ang0(0) = CPJ_fo(0).CurrentAngle',
    '    ' + key('LeftFlipperKey'),
    '  Else',
    '    CPJ_ang0(1) = CPJ_fo(1).CurrentAngle',
    '    ' + key('RightFlipperKey'),
    '  End If',
    'End Sub',
    'Sub CPJ_Release(s)',
    '  On Error Resume Next',
    '  CPJ_down(s) = False',
    '  If s = 0 Then',
    '    ' + up('LeftFlipperKey'),
    '  Else',
    '    ' + up('RightFlipperKey'),
    '  End If',
    'End Sub',
    'Sub CPJ_Tick',
    '  On Error Resume Next',
    '  Dim nowMs, balls, n, i, s, bx, by, vx, vy, sp, best, bestSp, la, ra, fx, fy, fr, a0, tx, ty, x0, x1, y0, y1, hit, ang, inLane, bestD, d',
    '  nowMs = CLng(Timer * 1000)',
    '  If Not CPJ_ready Then',
    '    CPJ_ready = True : CPJ_lastS = nowMs - 100 : CPJ_lastFlush = nowMs : CPJ_Pick',
    '    CPJ_buf = CPJ_buf & "H," & nowMs & "," & GameTime & "," & ' + plan.table + '.Width & "," & ' + plan.table + '.Height' + geometry + ' & vbLf',
    '  End If',
    '  If nowMs >= CPJ_lastS And nowMs - CPJ_lastS < 4 Then Exit Sub',
    '  CPJ_lastS = nowMs',
    '  n = 0 : best = -1 : bestSp = -1',
    '  balls = GetBalls',
    '  n = UBound(balls) + 1',
    '  If Err.Number <> 0 Then n = 0 : Err.Clear',
    '  For i = 0 To n - 1',
    '    vx = balls(i).VelX : vy = balls(i).VelY',
    '    sp = Sqr(vx * vx + vy * vy)',
    '    If sp > bestSp Then bestSp = sp : best = i',
    '  Next',
    // Toutes les billes lentes (bille au repos, billes du couloir) : celle qui est la plus proche de la précédente, pour ne pas sauter de l'une à l'autre.
    '  If n > 1 And bestSp < 1.5 Then',
    '    bestD = 1E+30',
    '    For i = 0 To n - 1',
    '      d = (balls(i).X - CPJ_lx) ^ 2 + (balls(i).Y - CPJ_ly) ^ 2',
    '      If d < bestD Then bestD = d : best = i',
    '    Next',
    '  End If',
    '  If best >= 0 Then CPJ_lx = balls(best).X : CPJ_ly = balls(best).Y',
    '  la = 0 : ra = 0',
    '  la = CPJ_fo(0).CurrentAngle : ra = CPJ_fo(1).CurrentAngle',
    '  If best >= 0 Then',
    '    bx = balls(best).X : by = balls(best).Y : vx = balls(best).VelX : vy = balls(best).VelY',
    '    CPJ_buf = CPJ_buf & "S," & nowMs & "," & GameTime & "," & n & "," & Round(bx, 1) & "," & Round(by, 1) & "," & Round(vx, 2) & "," & Round(vy, 2) & "," & Round(la, 1) & "," & Round(ra, 1) & vbLf',
    '  Else',
    '    CPJ_buf = CPJ_buf & "S," & nowMs & "," & GameTime & ",0,0,0,0,0," & Round(la, 1) & "," & Round(ra, 1) & vbLf',
    '  End If',
  );
  // Flippers : relâchés après 140 ms, délai de la commande au mouvement, puis levés quand une bille descend dans leur zone.
  for (const side of sides) {
    const f = `CPJ_fo(${side.i})`;
    add(
      `  If CPJ_down(${side.i}) Then`,
      `    If nowMs - CPJ_cmdT(${side.i}) >= 140 Or nowMs < CPJ_cmdT(${side.i}) Then CPJ_Release ${side.i} : CPJ_waitT(${side.i}) = nowMs + 250`,
      '  Else',
      `    If nowMs >= CPJ_waitT(${side.i}) Or nowMs < CPJ_waitT(${side.i}) - 5000 Then`,
    );
    if (f) {
      add(
        `      If IsObject(${f}) Then`,
        `      fx = ${f}.X : fy = ${f}.Y : fr = CPJ_FL(${f})`,
        '      If Err.Number <> 0 Or fr <= 0 Then fr = 130 : Err.Clear',
        // Zone = la boîte autour du flipper au repos (du pivot à la pointe : x + R sin(a), y - R cos(a), a en degrés), marges comprises.
        `      a0 = ${f}.StartAngle`,
        `      If Err.Number <> 0 Then a0 = ${f}.CurrentAngle : Err.Clear`,
        '      a0 = a0 * 3.14159265 / 180',
        '      tx = fx + fr * Sin(a0) : ty = fy - fr * Cos(a0)',
        '      x0 = fx : x1 = tx : If tx < fx Then x0 = tx : x1 = fx',
        '      y0 = fy : y1 = ty : If ty < fy Then y0 = ty : y1 = fy',
        '      hit = False',
        '      For i = 0 To n - 1',
        '        vy = balls(i).VelY',
        '        If vy > 0.5 Then',
        '          bx = balls(i).X : by = balls(i).Y',
        '          If bx > x0 - 35 And bx < x1 + 35 And by > y0 - 90 And by < y1 + 25 Then hit = True',
        // Ligne Z : bille qui descend près de ce flipper (au plus une par 200 ms) avec la boîte testée, pour juger la zone sur le relevé.
        `          If by > fy - 300 And by < fy + 250 And nowMs - CPJ_zT(${side.i}) > 200 Then CPJ_zT(${side.i}) = nowMs : CPJ_buf = CPJ_buf & "Z," & nowMs & ",${side.i}," & Int(bx) & "," & Int(by) & "," & Int(x0) & "," & Int(x1) & "," & Int(y0) & "," & Int(y1) & "," & hit & vbLf`,
        '        End If',
        '      Next',
        `      If hit Then CPJ_Press ${side.i}, ${side.code}, nowMs`,
        '      End If',
      );
    }
    add('    End If', '  End If');
    if (f) {
      add(
        `  If CPJ_pend(${side.i}) Then`,
        `    ang = ${f}.CurrentAngle`,
        `    If Abs(ang - CPJ_ang0(${side.i})) > 0.7 Then`,
        `      CPJ_buf = CPJ_buf & "F,${side.i}," & CPJ_cmdT(${side.i}) & "," & (nowMs - CPJ_cmdT(${side.i})) & "," & (GameTime - CPJ_cmdG(${side.i})) & vbLf`,
        `      CPJ_pend(${side.i}) = False`,
        `    ElseIf nowMs - CPJ_cmdT(${side.i}) > 600 Then`,
        `      CPJ_pend(${side.i}) = False`,
        '    End If',
        '  End If',
      );
    }
  }
  // Plongeur : bille presque immobile en bas à droite de la table pendant plus d'1,2 s.
  add(
    '  If CPJ_plungeDown Then',
    '    If nowMs - CPJ_plungeAt >= 600 Or nowMs < CPJ_plungeAt Then',
    `      ${up('PlungerKey')} : CPJ_plungeDown = False`,
    '    End If',
    '  ElseIf n > 0 Then',
    '    inLane = False',
    '    For i = 0 To n - 1',
    `      If balls(i).X > ${plan.table}.Width * 0.85 And balls(i).Y > ${plan.table}.Height * 0.5 Then`,
    '        If Sqr(balls(i).VelX ^ 2 + balls(i).VelY ^ 2) < 0.6 Then inLane = True',
    '      End If',
    '    Next',
    '    If inLane Then',
    '      If CPJ_still = 0 Then CPJ_still = nowMs',
    '      If nowMs - CPJ_still > 1200 And (nowMs - CPJ_plungeAt > 4000 Or nowMs < CPJ_plungeAt) Then',
    `        ${key('PlungerKey')} : CPJ_plungeDown = True : CPJ_plungeAt = nowMs : CPJ_still = 0`,
    '        CPJ_buf = CPJ_buf & "P," & nowMs & vbLf',
    '      End If',
    '    Else',
    '      CPJ_still = 0',
    '    End If',
    '  End If',
    '  If nowMs - CPJ_lastFlush > 2000 Or nowMs < CPJ_lastFlush Then CPJ_Flush : CPJ_lastFlush = nowMs',
    'End Sub',
  );
  return out;
}

/** Le script de la table avec le joueur ; undefined si le script n'a pas de KeyDown ou de minuteur à qui s'y brancher. */
export function buildPlayerScript(script: string, outFile: string): string | undefined {
  const plan = playerPlan(script);
  if (!plan) return undefined;
  const eol = /\r\n/.test(script) ? '\r\n' : '\n';
  const rows = script.split(eol === '\r\n' ? /\r?\n/ : /\n/);
  const heads = plan.timers.map((name) => ({ name, re: new RegExp(`^(\\s*(?:(?:public|private)\\s+)?sub\\s+${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}_Timer\\b(?:\\s*\\(\\s*\\))?)`, 'i') }));
  let hooked = 0;
  for (let i = 0; i < rows.length; i++) {
    const line = rows[i]!;
    const at = commentStart(line);
    const code = at < 0 ? line : line.slice(0, at);
    for (const h of heads) {
      if (!h.re.test(code) || /:\s*CPJ_Tick\b/i.test(code)) continue;
      rows[i] = line.replace(h.re, '$1 : CPJ_Tick');
      hooked++;
      break;
    }
  }
  if (!hooked) return undefined;
  let text = rows.join(eol);
  if (text && !/\r?\n$/.test(text)) text += eol;
  return text + playerBlock(plan, outFile).join(eol) + eol;
}

export function playerBackupFile(vbs: string): string {
  return vbs + PLAYER_BACKUP_SUFFIX;
}

function vbsOfTable(tableFile: string): string {
  return tableFile.replace(/\.vpx$/i, '.vbs');
}

/** Le .vbs est celui du joueur (dernière ligne marquée). */
export function isPlayerScript(text: string): boolean {
  const rows = text.split(/\r?\n/).filter((l) => l.trim());
  return rows.some((l) => l.startsWith(PLAYER_MARK));
}

/**
 * Pose le joueur : le .vbs voisin de la table (le script que VPX joue : celui de Cyber Pinball s'il y en a un, sinon
 * le script de la table) reçoit le bloc. L'ancien .vbs est mis de côté (« .avant-joueur ») le temps de la partie.
 */
export function installPlayer(tableFile: string, outFile: string): { ok: boolean; reason?: string } {
  const vbs = vbsOfTable(tableFile);
  if (vbs === tableFile) return { ok: false, reason: 'pas une table VPX' };
  removePlayer(tableFile);
  let base: string | undefined;
  const hadVbs = fs.existsSync(vbs);
  try {
    base = hadVbs ? fs.readFileSync(vbs, 'latin1') : readVpxScript(tableFile);
  } catch (error) {
    return { ok: false, reason: `script illisible (${(error as Error).message})` };
  }
  if (!base) return { ok: false, reason: 'script de la table illisible ou protégé' };
  const built = buildPlayerScript(base, outFile);
  if (!built) return { ok: false, reason: 'le script de la table n\u2019a ni KeyDown ni minuteur où brancher le joueur' };
  try {
    fs.mkdirSync(path.dirname(outFile), { recursive: true });
    fs.rmSync(outFile, { force: true });
    if (hadVbs) renameWithRetry(vbs, playerBackupFile(vbs));
    fs.writeFileSync(vbs, built, 'latin1');
  } catch (error) {
    removePlayer(tableFile);
    return { ok: false, reason: `écriture impossible (${(error as Error).message})` };
  }
  return { ok: true };
}

/** Retire le joueur : le .vbs du joueur part, l'ancien revient. Renvoie vrai si quelque chose a été défait. */
export function removePlayer(tableFile: string): boolean {
  const vbs = vbsOfTable(tableFile);
  if (vbs === tableFile) return false;
  const backup = playerBackupFile(vbs);
  let done = false;
  try {
    if (fs.existsSync(vbs) && isPlayerScript(fs.readFileSync(vbs, 'latin1'))) {
      fs.rmSync(vbs, { force: true });
      done = true;
    }
    if (fs.existsSync(backup)) {
      if (fs.existsSync(vbs)) fs.rmSync(backup, { force: true });
      else renameWithRetry(backup, vbs);
      done = true;
    }
  } catch {
    // laissé tel quel : le démarrage suivant le défera
  }
  return done;
}

/** Au démarrage : le joueur resté dans un dossier de tables (crash, arrêt brutal) est retiré. Renvoie les tables remises en état. */
export function sweepPlayerLeftovers(tableFiles: readonly string[]): string[] {
  const seen = new Set<string>();
  const fixed: string[] = [];
  for (const file of tableFiles) {
    if (!/\.vpx$/i.test(file) || seen.has(file)) continue;
    seen.add(file);
    if (removePlayer(file)) fixed.push(file);
  }
  return fixed;
}

export interface PlayerSummary {
  samples: number;
  seconds: number;
  /** Échantillons par seconde de temps réel. */
  rate: number;
  /** Écart entre deux échantillons (ms, temps réel). */
  gapMedian: number;
  gapP99: number;
  gapMax: number;
  /** Écarts de plus de 100 ms. */
  stalls: number;
  /** Écarts de plus de 50 ms. */
  hitches: number;
  /** Temps de table écoulé / temps réel écoulé (1 : la table suit l'horloge). */
  tableRatio: number;
  /** Déplacements de la bille d'un échantillon à l'autre de plus de 40 unités en moins de 40 ms. */
  jumps: number;
  maxStep: number;
  /** Bille rapide (> 3) puis immobile à l'échantillon suivant. */
  sudden: number;
  flips: number;
  flipRealMedian: number;
  flipRealMax: number;
  flipTableMedian: number;
  /** Flips lancés sur une bille qui descendait, et suivis d'une bille qui remonte dans les 400 ms. */
  sent: number;
  flipsOnDescending: number;
  plunges: number;
  /** Échantillons avec une bille. */
  withBall: number;
}

function quantile(values: number[], q: number): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]!;
}

/** Le relevé du joueur (lignes S, F, P du .vbs) en chiffres. */
export function summarizePlayer(csv: string): PlayerSummary {
  const rows = csv.split(/\r?\n/).filter(Boolean).map((l) => l.split(','));
  const samples = rows.filter((r) => r[0] === 'S').map((r) => ({ t: Number(r[1]), g: Number(r[2]), n: Number(r[3]), x: Number(r[4]), y: Number(r[5]), vx: Number(r[6]), vy: Number(r[7]) }));
  const gaps: number[] = [];
  let tableMs = 0;
  let realMs = 0;
  let jumps = 0;
  let maxStep = 0;
  let sudden = 0;
  let withBall = 0;
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i]!;
    if (s.n > 0) withBall++;
    const p = samples[i - 1];
    if (!p) continue;
    const dt = s.t - p.t;
    if (dt <= 0 || dt > 5000) continue;
    gaps.push(dt);
    const dg = s.g - p.g;
    if (dg >= 0 && dg < 5000) {
      tableMs += dg;
      realMs += dt;
    }
    if (s.n > 0 && p.n > 0) {
      const step = Math.hypot(s.x - p.x, s.y - p.y);
      if (step > maxStep && step < 2000) maxStep = step;
      if (step > 40 && dt < 40) jumps++;
      if (Math.hypot(p.vx, p.vy) > 3 && Math.hypot(s.vx, s.vy) < 0.05) sudden++;
    }
  }
  const flipRows = rows.filter((r) => r[0] === 'F').map((r) => ({ at: Number(r[2]), real: Number(r[3]), table: Number(r[4]) }));
  let sent = 0;
  let onDescending = 0;
  for (const f of flipRows) {
    const before = [...samples].reverse().find((s) => s.t <= f.at && f.at - s.t < 300);
    if (!before || before.n === 0 || before.vy <= 0) continue;
    onDescending++;
    if (samples.some((s) => s.t > f.at && s.t - f.at <= 400 && s.n > 0 && s.vy < -0.5)) sent++;
  }
  const seconds = samples.length > 1 ? (samples[samples.length - 1]!.t - samples[0]!.t) / 1000 : 0;
  return {
    samples: samples.length,
    seconds: Math.round(seconds * 10) / 10,
    rate: seconds > 0 ? Math.round((samples.length / seconds) * 10) / 10 : 0,
    gapMedian: quantile(gaps, 0.5),
    gapP99: quantile(gaps, 0.99),
    gapMax: gaps.length ? Math.max(...gaps) : 0,
    stalls: gaps.filter((g) => g > 100).length,
    hitches: gaps.filter((g) => g > 50).length,
    tableRatio: realMs > 0 ? Math.round((tableMs / realMs) * 1000) / 1000 : 0,
    jumps,
    maxStep: Math.round(maxStep * 10) / 10,
    sudden,
    flips: flipRows.length,
    flipRealMedian: quantile(flipRows.map((f) => f.real), 0.5),
    flipRealMax: flipRows.length ? Math.max(...flipRows.map((f) => f.real)) : 0,
    flipTableMedian: quantile(flipRows.map((f) => f.table), 0.5),
    sent,
    flipsOnDescending: onDescending,
    plunges: rows.filter((r) => r[0] === 'P').length,
    withBall,
  };
}

/** Les lignes du journal pour ce relevé. */
export function playerSummaryLines(tableId: string, s: PlayerSummary): string[] {
  if (s.samples < 2) return [`Joueur automatique (${tableId}) : aucun relevé (le script de la table n'a pas appelé le joueur).`];
  return [
    `Joueur automatique (${tableId}) : ${s.seconds} s relevées, ${s.samples} échantillons (${s.rate}/s), bille vue sur ${s.withBall}.`,
    `Joueur automatique (${tableId}) : écart entre échantillons médian ${s.gapMedian} ms, p99 ${s.gapP99} ms, max ${s.gapMax} ms, ${s.hitches} de plus de 50 ms, ${s.stalls} de plus de 100 ms ; temps de table / temps réel ${s.tableRatio}.`,
    `Joueur automatique (${tableId}) : bille : saut max ${s.maxStep} unités, ${s.jumps} saut(s) de plus de 40 unités en moins de 40 ms, ${s.sudden} arrêt(s) net(s) à grande vitesse.`,
    `Joueur automatique (${tableId}) : flippers : ${s.flips} levée(s), délai commande -> mouvement ${s.flipRealMedian} ms médian, ${s.flipRealMax} ms max (temps de table ${s.flipTableMedian} ms) ; bille renvoyée ${s.sent} fois sur ${s.flipsOnDescending} descente(s) ; ${s.plunges} plongée(s).`,
  ];
}
