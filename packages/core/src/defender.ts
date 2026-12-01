// L'antivirus de Windows ralentit la table : le constat, la proposition d'exclure VPX de son analyse, et ce que Cyber Pinball
// note de l'exclusion posée.
//
// Rapport du 29/11/2026 : sur un PC où Microsoft Defender est actif, des tables ramaient parce que leur script compile du
// code pendant la partie (ExecuteGlobal, Execute, Eval) : Windows envoie chaque texte à l'antivirus (AMSI) et le fil des
// images de VPX attend dans MPCLIENT.DLL. Un joueur a tout réglé avec `Add-MpPreference -ExclusionProcess` sur VPX.
//
// Principes :
//  - la MESURE prouve que Defender est actif (vpxcadence.ts : le module où était le fil des images à chaque à-coup) ;
//    jamais d'interrogation de Windows sur les antivirus installés (techsheet.ts, powershell.ts : cela a déjà fait prendre
//    Cyber Pinball pour un logiciel malveillant) ;
//  - JAMAIS pendant la partie : la proposition se prépare quand la partie finit (noteDefenderGame, qui n'écrit que
//    l'état) et ne s'ouvre qu'au retour sur la roue (defenderOffer) ;
//  - l'exclusion se pose avec l'autorisation de Windows (UAC), une seule fois, pour les chemins COMPLETS de VPX (jamais
//    son nom seul : il exclurait n'importe quel programme de ce nom) ;
//  - Windows cache les exclusions aux programmes sans droits d'administrateur : Cyber Pinball note lui-même ce qu'il a
//    posé (<données>\logs\defender.json), et la partie mesurée suivante confirme ou non.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { writeFileAtomic } from './atomicwrite';
import type { Finding } from './doctor';
import { psQuote, vpxFirewallPrograms } from './firewall';
import { t, tn } from './i18n';
import { tableCadence, type TableCadenceEntry } from './vpxcadence';

/** À-coups (arrêts de l'image d'au moins 100 ms) à partir desquels une partie est dite touchée. */
export const DEFENDER_MIN_STALLS = 3;
/** Part des relevés des à-coups qui doit être dans l'antivirus (strictement plus de la moitié). */
export const DEFENDER_MIN_SHARE = 0.5;
/** « Plus tard » : la proposition revient au plus tôt après autant de parties touchées. */
export const DEFENDER_LATER_GAMES = 3;
export const DEFENDER_FILE = 'defender.json';

/** Une partie touchée par un antivirus : défaut de cadence ou à-coups, et la moitié des relevés dans l'antivirus. */
export function antivirusHit(entry: TableCadenceEntry): 'defender' | 'other' | undefined {
  const av = entry.av;
  if (!av || entry.stalls < DEFENDER_MIN_STALLS || !(entry.slow || entry.stutters) || av.share <= DEFENDER_MIN_SHARE) return undefined;
  return av.kind;
}

// ---------- Ce que Cyber Pinball a posé ----------

export interface DefenderExclusion {
  /** Les programmes exclus : chemins complets (le dossier réel de la version de VPX, et la jonction par où il est lancé). */
  programs: string[];
  /** Date ISO de la pose. */
  at: string;
  /** La table (fichier) dont la partie a fait proposer l'exclusion : la partie suivante de cette table confirme. */
  table?: string;
  /** Après la pose, la partie mesurée suivante : « ok » (plus d'à-coups dans l'antivirus) ou « failed » (toujours là). */
  check?: 'ok' | 'failed';
}

export interface DefenderPending {
  table: string;
  file: string;
  /** Les à-coups de la partie touchée. */
  stalls: number;
  at: string;
}

export interface DefenderState {
  version: 1;
  exclusion?: DefenderExclusion;
  /** La réponse du joueur à la proposition : « plus tard » ou « ne plus proposer ». */
  answer?: 'later' | 'never';
  /** Parties touchées par Defender depuis « Plus tard ». */
  hitsSince: number;
  /** La proposition à faire au prochain retour sur la roue. */
  pending?: DefenderPending;
  /** Dernière partie touchée par Defender (pour le constat de Santé, même sans table à nommer). */
  lastHit?: { table: string; file: string; stalls: number; at: string };
}

const emptyState = (): DefenderState => ({ version: 1, hitsSince: 0 });

export function readDefenderState(logsDir: string | undefined): DefenderState {
  if (!logsDir) return emptyState();
  try {
    const s = JSON.parse(fs.readFileSync(path.join(logsDir, DEFENDER_FILE), 'utf8')) as DefenderState;
    return s && s.version === 1 ? { ...emptyState(), ...s, hitsSince: Number(s.hitsSince) || 0 } : emptyState();
  } catch {
    return emptyState();
  }
}

export function writeDefenderState(logsDir: string, state: DefenderState): void {
  fs.mkdirSync(logsDir, { recursive: true });
  writeFileAtomic(path.join(logsDir, DEFENDER_FILE), JSON.stringify(state, null, 1) + '\n');
}

const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((p) => b.some((q) => q.toLowerCase() === p.toLowerCase()));

/** L'exclusion posée vise-t-elle la version de VPX d'aujourd'hui ? */
export function exclusionCurrent(state: DefenderState, programs: readonly string[] | undefined): boolean {
  return Boolean(state.exclusion && programs?.length && same(state.exclusion.programs, programs));
}

/** Les programmes à exclure pour cette version de VPX : chemins complets, le dossier réel puis la jonction. */
export function defenderPrograms(real: string, current: string): string[] {
  return vpxFirewallPrograms(real, current).filter((p) => path.win32.isAbsolute(p));
}

// ---------- Après chaque partie ----------

/**
 * Note l'état d'après une partie mesurée (jamais d'écran, jamais de commande : la partie vient de finir, la
 * proposition attend le retour sur la roue). Rend l'état écrit.
 *  - exclusion posée pour cette version de VPX : la partie la confirme (la table qui a fait proposer l'exclusion,
 *    sans antivirus en cause) ou la dément (Defender encore en cause) ;
 *  - sinon, une partie touchée par Defender prépare la proposition, sauf après « Ne plus proposer », ou « Plus tard »
 *    tant que moins de DEFENDER_LATER_GAMES parties touchées n'ont pas suivi.
 */
export function noteDefenderGame(logsDir: string, entry: TableCadenceEntry, title: string, programs: readonly string[] | undefined): DefenderState {
  const state = readDefenderState(logsDir);
  const hit = antivirusHit(entry);
  const next: DefenderState = { ...state };
  if (exclusionCurrent(state, programs)) {
    const ex = state.exclusion!;
    if (hit === 'defender') next.exclusion = { ...ex, check: 'failed' };
    else if (!hit && ex.check !== 'failed' && ex.table && ex.table.toLowerCase() === entry.file.toLowerCase()) next.exclusion = { ...ex, check: 'ok' };
  }
  if (hit === 'defender') {
    next.lastHit = { table: title, file: entry.file, stalls: entry.stalls, at: entry.at };
    if (!exclusionCurrent(state, programs) && state.answer !== 'never') {
      next.hitsSince = state.answer === 'later' ? state.hitsSince + 1 : 0;
      if (state.answer !== 'later' || next.hitsSince >= DEFENDER_LATER_GAMES) next.pending = { table: title, file: entry.file, stalls: entry.stalls, at: entry.at };
    }
  }
  writeDefenderState(logsDir, next);
  return next;
}

/**
 * La proposition à ouvrir maintenant : undefined pendant une partie (jamais), après « Ne plus proposer », quand
 * l'exclusion de cette version de VPX est posée, ou quand rien n'est en attente.
 */
export function defenderOffer(state: DefenderState, opts: { inGame: boolean; programs: readonly string[] | undefined }): DefenderPending | undefined {
  if (opts.inGame || !state.pending || state.answer === 'never' || exclusionCurrent(state, opts.programs)) return undefined;
  return state.pending;
}

export type DefenderAnswer = 'later' | 'never';

/** « Plus tard » : le compteur repart de zéro ; « Ne plus proposer » : seul le constat de Santé reste. Efface la proposition. */
export function answerDefender(logsDir: string, answer: DefenderAnswer): DefenderState {
  const state = readDefenderState(logsDir);
  const { pending: _pending, ...rest } = state;
  const next: DefenderState = { ...rest, answer, hitsSince: 0 };
  writeDefenderState(logsDir, next);
  return next;
}

/** L'exclusion vient d'être posée pour ces programmes : notée, la proposition et les réponses oubliées. */
export function noteExclusionPosed(logsDir: string, programs: readonly string[], table: string | undefined, at = new Date()): DefenderState {
  const state = readDefenderState(logsDir);
  const { pending, answer: _answer, ...rest } = state;
  const next: DefenderState = { ...rest, hitsSince: 0, exclusion: { programs: [...programs], at: at.toISOString(), ...((table ?? pending?.file) ? { table: table ?? pending!.file } : {}) } };
  writeDefenderState(logsDir, next);
  return next;
}

/** L'exclusion vient d'être retirée : oubliée, et Cyber Pinball ne la reproposera qu'après de nouvelles parties touchées. */
export function noteExclusionRemoved(logsDir: string): DefenderState {
  const state = readDefenderState(logsDir);
  const { exclusion: _exclusion, pending: _pending, ...rest } = state;
  const next: DefenderState = { ...rest, hitsSince: 0, answer: 'later' };
  writeDefenderState(logsDir, next);
  return next;
}

// ---------- Les commandes (avec l'autorisation de Windows) ----------

/**
 * Le script lancé avec l'autorisation de Windows : retire d'abord les anciens chemins (VPX a changé de version : une
 * seule autorisation pour retirer et poser), pose les nouveaux, relit la liste de Defender (visible seulement avec les
 * droits d'administrateur) et sort avec un code : 0 fait, 3 Defender n'a pas gardé l'exclusion, 4 commande refusée
 * (Defender absent ou géré ailleurs : un autre antivirus, une stratégie d'entreprise).
 */
export function defenderExclusionScript(opts: { add: readonly string[]; remove?: readonly string[] }): string {
  const list = (paths: readonly string[]) => paths.map(psQuote).join(', ');
  const lines = ['$ErrorActionPreference = \'Stop\'', 'try {'];
  if (opts.remove?.length) lines.push(`  Remove-MpPreference -ExclusionProcess ${list(opts.remove)}`);
  if (opts.add.length) {
    lines.push(`  Add-MpPreference -ExclusionProcess ${list(opts.add)}`);
    lines.push('  $now = @((Get-MpPreference).ExclusionProcess)');
    lines.push(`  foreach ($p in @(${list(opts.add)})) { if ($now -notcontains $p) { exit 3 } }`);
  } else if (opts.remove?.length) {
    lines.push('  $now = @((Get-MpPreference).ExclusionProcess)');
    lines.push(`  foreach ($p in @(${list(opts.remove)})) { if ($now -contains $p) { exit 3 } }`);
  }
  lines.push('  exit 0', '} catch {', '  [Console]::Error.WriteLine($_.Exception.Message)', '  exit 4', '}');
  return lines.join('\n');
}

// ---------- Ce que le joueur lit ----------

/** La phrase d'avant le « Oui » : ce que l'exclusion change, honnêtement. */
export function defenderRisk(): string {
  return t('Defender n’analysera plus ce que fait VPX, dont les scripts des tables. N’installe que des tables de sources sûres. Tu pourras retirer l’exclusion dans Santé.');
}

/** La marche à suivre pour la demande de Windows (borne sans souris). */
export function defenderUacHint(): string {
  return t('La demande de Windows se valide au clavier de la borne (Alt+O pour Oui) : la télécommande du téléphone montre cet écran, mais ne peut pas répondre à la place du clavier.');
}

export function defenderQuestion(p: Pick<DefenderPending, 'table' | 'stalls'>): string {
  return t('Defender a ralenti {table} ({n} à-coups). Exclure VPX de son analyse ?', { table: p.table, n: p.stalls });
}

/** Ce que dit Santé de l'exclusion posée, une fois la partie suivante mesurée. */
export function exclusionStatus(state: DefenderState, programs: readonly string[] | undefined): { kind: 'none' | 'stale' | 'unchecked' | 'ok' | 'failed'; text: string } {
  const ex = state.exclusion;
  if (!ex) return { kind: 'none', text: t('VPX n’est pas exclu de l’analyse de Defender') };
  if (!exclusionCurrent(state, programs)) return { kind: 'stale', text: t('L’exclusion posée vise une autre version de VPX') };
  if (ex.check === 'ok') return { kind: 'ok', text: t('VPX est exclu de l’analyse de Defender : la partie suivante a confirmé que ça marche') };
  if (ex.check === 'failed') return { kind: 'failed', text: t('VPX est exclu, mais Defender a encore ralenti une partie : l’exclusion ne sert à rien ici') };
  return { kind: 'unchecked', text: t('VPX est exclu de l’analyse de Defender : la prochaine partie mesurée le confirmera') };
}

/**
 * Le constat de la table : sa dernière partie jugée a été ralentie par un antivirus. Pour Defender, la fiche porte le
 * bouton « Exclure VPX de l'analyse de Defender » (ou « Retirer l'exclusion » quand elle ne sert à rien). Pour un autre
 * antivirus, l'explication seule : Cyber Pinball n'a rien à y poser.
 */
export function antivirusFinding(logsDir: string | undefined, tableFile: string): Finding | undefined {
  if (!logsDir) return undefined;
  const last = tableCadence(logsDir, tableFile)[0];
  if (!last) return undefined;
  const hit = antivirusHit(last);
  if (!hit) return undefined;
  const state = readDefenderState(logsDir);
  const share = Math.round(last.av!.share * 100);
  const stalls = tn(last.stalls, '{n} arrêt de l’image d’au moins un dixième de seconde (le plus long : {max} ms).', '{n} arrêts de l’image d’au moins un dixième de seconde (le plus long : {max} ms).', { n: last.stalls, max: last.max });
  if (hit === 'other') {
    const name = last.av!.name;
    return {
      code: 'antivirusSlow',
      severity: 'warning',
      title: name ? t('L’antivirus {name} ralentit cette table', { name }) : t('Un antivirus ralentit cette table'),
      detail: [
        stalls,
        t('Pendant ces arrêts, VPX attendait dans {module} ({share} % des relevés) : l’antivirus analyse le code que le script de la table compile pendant la partie.', { module: last.av!.module, share }),
        name
          ? t('Cyber Pinball ne change pas les réglages de {name} : exclus VPX de son analyse dans ses réglages, ou réponds-lui que tu fais confiance à ce dossier.', { name })
          : t('Cyber Pinball ne change pas les réglages d’un autre antivirus : exclus VPX de son analyse dans ses réglages.'),
      ].join(' '),
    };
  }
  const parts = [
    stalls,
    t('Pendant ces arrêts, VPX attendait dans {module} ({share} % des relevés) : Defender analyse le code que le script de la table compile pendant la partie.', { module: last.av!.module, share }),
  ];
  const failed = state.exclusion?.check === 'failed';
  if (state.exclusion && failed) parts.push(t('L’exclusion posée n’a rien changé à cette partie : retire-la.'));
  else if (!state.exclusion) parts.push(defenderRisk());
  return {
    code: 'antivirusSlow',
    severity: 'warning',
    title: t('L’antivirus de Windows ralentit cette table'),
    detail: parts.join(' '),
    command: failed ? { id: 'defenderRemove', label: t('Retirer l’exclusion de VPX') } : state.exclusion ? undefined : { id: 'defenderExclude', label: t('Exclure VPX de l’analyse de Defender') },
  };
}

// ---------- Santé ----------

/** Ce que la page Santé sait de Defender (relevé par app/src/defender-menu.ts). */
export interface DefenderHealthFacts {
  /** La dernière partie touchée par Defender (titre de la table, à-coups). */
  lastHit?: { table: string; stalls: number };
  status: ReturnType<typeof exclusionStatus>['kind'];
}

/**
 * Le point de Santé : toujours là dès que VPX est installé (`programs` connu), pour que l'exclusion se pose à la main
 * AVANT toute mesure (un joueur dont Defender ralentit les tables sans que la mesure l'ait encore désigné, ou qui veut
 * l'exclusion d'avance). Sans VPX (`programs` inconnu), rien à exclure : seul le constat d'une partie touchée reste.
 */
export function defenderHealthFacts(state: DefenderState, programs: readonly string[] | undefined): DefenderHealthFacts | undefined {
  const status = exclusionStatus(state, programs).kind;
  if (!state.lastHit && status === 'none' && !programs?.length) return undefined;
  return { ...(state.lastHit ? { lastHit: { table: state.lastHit.table, stalls: state.lastHit.stalls } } : {}), status };
}
