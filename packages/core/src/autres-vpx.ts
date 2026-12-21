// Autres versions de VPX : un VPX déjà installé sur le PC (10.7, 10.6…), choisi table par table.
// Cyber Pinball ne l'installe jamais : VPinMAME et B2S Server, dont ces versions ont besoin,
// s'inscrivent dans le registre de Windows ; c'est l'installation du joueur, avec ses propres réglages.
//
// Jamais un VPX de la même série que celui de Cyber Pinball (10.8.0 quand le nôtre est 10.8.1, ownVpxReplaces) :
// le nôtre lit les mêmes tables, avec ses correctifs, plugins et réglages. Décision du 29/11/2026, après des
// parties de 10 à 25 s avec le VPX 10.8.0 d'une installation PinUP Popper reprise.
//
// Pour une table jouée ainsi, Cyber Pinball n'est qu'un lanceur : l'exécutable avec la table (-Play), son
// VPinballX.ini à lui (écrans, fronton, DMD réglés pour lui), puis le retour à la roue. Rien de ce que
// Cyber Pinball fait pour son VPX 10.8.1 en mode plugins (OTHER_VPX_LIMITS) ; jamais une écriture dans le
// dossier de cet autre VPX.
//
// La liste est dans <données>\autres-vpx.json ; le choix d'une table dans son .info (CyberPinball.vpx), où
// il suit la table. Un choix dont le VPX n'est plus dans la liste ne compte plus : la table revient au VPX
// de Cyber Pinball.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { writeFileAtomic } from './atomicwrite';
import { readWholeFile } from './boundedread';
import { samePath } from './fileops';
import { t, tLater, type LaterText } from './i18n';
import { peFileVersion } from './vc-runtime';
import { readInfo } from './tables';
import { vpxExitName } from './vpxfailure';
import { vpxFormatName, vpxReadableFormat, vpxVersionName } from './vpx-format';

/** Un autre VPX, déjà installé sur le PC. */
export interface OtherVpx {
  /** Identifiant stable, gardé dans le .info des tables (« vpx-10.8.0-2051 »). */
  id: string;
  /** Chemin de l'exécutable (VPinballX64.exe, VPinballX_GL64.exe…). */
  exe: string;
  /** Version du fichier, « 10.8.0.2051 ». */
  version: string;
  /** Copie installée et gérée par Cyber Pinball (vpx-gere.ts), pas le VPX d'une autre installation. */
  managed?: boolean;
  /** Copie gérée : dossiers des VPX d'origine dont elle reprend scripts et musiques (complétés avant chaque partie). */
  origins?: string[];
}

/** Fichier de la liste, dans le dossier des données. */
export const OTHER_VPX_FILE = 'autres-vpx.json';

/** Ce que Cyber Pinball ne fait pas pour une table jouée avec un autre VPX (fiche, Menu système > Ma borne). */
export const OTHER_VPX_LIMITS: LaterText[] = [
  tLater('réalité virtuelle'),
  tLater('réglage de l’affichage en partie'),
  tLater('partie entre amis'),
  tLater('Vision 3D'),
  tLater('réglages de VPX de Cyber Pinball (écrans, DMD réel, boutons)'),
  tLater('préparation des PuP-Packs'),
];

/** « 10.8.0 » : les trois premiers nombres de la version. */
export function otherVpxShortVersion(version: string): string {
  return version.split('.').slice(0, 3).join('.');
}

/**
 * « VPX 10.8.0 » : ce que montrent la fiche, l'installation d'une table et le menu système. Une préversion qui lit
 * un format plus récent que son numéro garde sa révision (« VPX 10.8.1.6012 », vpxVersionName).
 */
export function otherVpxLabel(v: Pick<OtherVpx, 'version'>): string {
  return `VPX ${vpxVersionName(v.version)}`; // i18n-ignore : nom de logiciel et numéro de version
}

/** Le VPX de Cyber Pinball, tel que la fiche et l'installation d'une table le nomment (`version` : « 10.8.1-5436 »). */
export function ownVpxLabel(version: string | undefined): string {
  return version ? t('VPX {version} de Cyber Pinball', { version: otherVpxShortVersion(version.replace(/-/g, '.')) }) : t('VPX de Cyber Pinball');
}

/** Le même en bref (« VPX 10.8.1 ») : le détail de « Jouer » sur la fiche. */
export function ownVpxShortLabel(version: string): string {
  return `VPX ${otherVpxShortVersion(version.replace(/-/g, '.'))}`; // i18n-ignore : nom de logiciel et numéro de version
}

/**
 * La liste. `ownVersion` (version du VPX de Cyber Pinball, « 10.8.1-5436 ») : sans les VPX qu'il remplace
 * (ownVpxReplaces), qu'aucune table ne joue plus ; sans elle, la liste telle qu'écrite.
 */
export function readOtherVpx(dataDir: string, ownVersion?: string): OtherVpx[] {
  try {
    const parsed = JSON.parse(fs.readFileSync(path.join(dataDir, OTHER_VPX_FILE), 'utf8')) as { versions?: unknown };
    if (!Array.isArray(parsed.versions)) return [];
    return parsed.versions.filter(
      (v): v is OtherVpx =>
        !!v &&
        typeof v === 'object' &&
        ['id', 'exe', 'version'].every((k) => typeof (v as Record<string, unknown>)[k] === 'string' && (v as Record<string, string>)[k]!.length > 0) &&
        !ownVpxReplaces((v as OtherVpx).version, ownVersion),
    );
  } catch {
    return [];
  }
}

/**
 * Le VPX de Cyber Pinball (`own`, « 10.8.1-5436 ») remplace-t-il cet autre VPX (« 10.8.0.2058 ») ? Oui pour la même
 * série (10.8.x) quand il ouvre tout ce que l'autre ouvre : la table se joue avec le nôtre, sans rien proposer. Une
 * préversion 10.9 numérotée « 10.8.1.6012 » ouvre des tables que le nôtre n'ouvre pas : pas remplacée. `own` inconnu
 * (VPX de Cyber Pinball absent) : non.
 */
export function ownVpxReplaces(other: string, own: string | undefined): boolean {
  if (!own) return false;
  const series = (v: string) => v.split(/[.\-]/).slice(0, 2).join('.');
  if (!/^\d+\.\d+$/.test(series(other)) || series(other) !== series(own)) return false;
  const theirs = vpxReadableFormat(other);
  const ours = vpxReadableFormat(own);
  return theirs !== undefined && ours !== undefined && theirs <= ours;
}

export function writeOtherVpx(dataDir: string, list: OtherVpx[]): void {
  writeFileAtomic(path.join(dataDir, OTHER_VPX_FILE), JSON.stringify({ versions: list }, null, 2) + '\n');
}

/** Ce que dit un exécutable proposé comme autre VPX : sa version, ou pourquoi il ne convient pas. */
export type OtherVpxCheck = { ok: true; version: string } | { ok: false; reason: string };

/**
 * Un exécutable convient-il comme autre VPX ? Un VPinballX*.exe dont la version est celle de VPX 10, autre que
 * celle de Cyber Pinball (`ownVersion`, « 10.8.1-5436 ») : la même version n'apporterait rien et ferait perdre
 * à la table tout ce que Cyber Pinball fait pour elle. `read` : le contenu du fichier (les essais le simulent).
 */
export function checkOtherVpx(exe: string, ownVersion: string | undefined, read: (file: string) => Buffer = (f) => readWholeFile(f, 512 * 1024 ** 2)): OtherVpxCheck {
  if (!/^vpinballx.*\.exe$/i.test(path.basename(exe))) return { ok: false, reason: t('Ce n’est pas l’exécutable de VPX (VPinballX64.exe, VPinballX.exe…).') };
  let version: string | undefined;
  try {
    version = peFileVersion(read(exe));
  } catch {
    return { ok: false, reason: t('Fichier illisible.') };
  }
  if (!version || !/^10\.\d+\.\d+/.test(version)) return { ok: false, reason: t('Version de VPX introuvable dans ce fichier : seul VPX 10 se lance depuis Cyber Pinball.') };
  if (ownVersion && sameVpxVersion(version, ownVersion)) {
    return { ok: false, reason: t('C’est la version que Cyber Pinball utilise déjà : ses tables n’y perdraient que les fonctions de Cyber Pinball.') };
  }
  if (ownVpxReplaces(version, ownVersion)) {
    return { ok: false, reason: t('{own} lit les mêmes tables : elles se jouent avec lui, avec toutes ses fonctions.', { own: ownVpxLabel(ownVersion) }) };
  }
  return { ok: true, version };
}

/** « 10.8.1.5436 » et « 10.8.1-5436 » sont la même version (fichier, manifeste de Cyber Pinball). */
export function sameVpxVersion(a: string, b: string): boolean {
  const parts = (v: string) => v.split(/[.\-]/).filter((p) => /^\d+$/.test(p)).map(Number);
  const pa = parts(a);
  const pb = parts(b);
  const n = Math.min(pa.length, pb.length, 4);
  return n >= 3 && pa.slice(0, n).every((x, i) => x === pb[i]);
}

/** La liste avec ce VPX ajouté (un exécutable déjà présent est mis à jour, pas doublé), et son identifiant. */
export function addOtherVpx(list: OtherVpx[], exe: string, version: string): { list: OtherVpx[]; id: string } {
  const known = list.find((v) => samePath(v.exe, exe));
  if (known) return { list: list.map((v) => (v === known ? { ...v, version } : v)), id: known.id };
  const base = `vpx-${version.replace(/\./g, '-').replace(/^(\d+)-(\d+)-(\d+)-?/, '$1.$2.$3-').replace(/-$/, '')}`;
  let id = base;
  for (let n = 2; list.some((v) => v.id === id); n++) id = `${base}-${n}`;
  return { list: [...list, { id, exe: path.resolve(exe), version }], id };
}

export function removeOtherVpx(list: OtherVpx[], id: string): OtherVpx[] {
  return list.filter((v) => v.id !== id);
}

// ---------------------------------------------------------------------------
// Choix d'une table (.info, CyberPinball.vpx)

// Un dossier de table n'a qu'un .info, partagé par toutes ses versions (plusieurs .vpx) : chacune a son propre
// choix, dans CyberPinball.vpxByTable (nom du fichier en minuscules ; chaîne vide : le VPX de Cyber Pinball).
// CyberPinball.vpx vaut pour une table seule dans son dossier, et pour les versions qui n'ont rien choisi.

interface OwnVpxInfo {
  vpx?: unknown;
  vpxByTable?: Record<string, unknown>;
}

const tableKey = (file: string) => path.basename(file).toLowerCase();

/** Identifiant de l'autre VPX choisi pour la table `file`, tel qu'écrit ; undefined : le VPX de Cyber Pinball. */
export function vpxChoiceOf(info: { [key: string]: unknown }, file?: string): string | undefined {
  const own = info.CyberPinball as OwnVpxInfo | undefined;
  const mine = file ? own?.vpxByTable?.[tableKey(file)] : undefined;
  const id = typeof mine === 'string' ? mine : own?.vpx;
  return typeof id === 'string' && id ? id : undefined;
}

/**
 * Deux valeurs réservées de CyberPinball.vpx, qui ne désignent pas un autre VPX de la liste : le VPX de Cyber Pinball
 * (10.8.1), choisi pour cette table même quand la borne est en mode d'essai, et le VPX d'essai (10.9 bêta). Une table sans
 * choix suit le mode de la borne (vpx-essai.ts).
 */
export const OWN_VPX_CHOICE = 'cyberpinball';
export const TRIAL_VPX_CHOICE = 'essai';

/** Le VPX de Cyber Pinball ou le VPX d'essai que la table a choisi ; undefined : pas de choix de ce genre. */
export function engineChoiceOf(info: { [key: string]: unknown }, file?: string): 'own' | 'trial' | undefined {
  const id = vpxChoiceOf(info, file);
  return id === OWN_VPX_CHOICE ? 'own' : id === TRIAL_VPX_CHOICE ? 'trial' : undefined;
}

/** Le choix à montrer : une valeur réservée, ou un autre VPX encore dans la liste ; undefined sinon. */
export function shownVpxChoice(info: { [key: string]: unknown }, list: OtherVpx[], file?: string): string | undefined {
  const id = vpxChoiceOf(info, file);
  return id === OWN_VPX_CHOICE || id === TRIAL_VPX_CHOICE || list.some((v) => v.id === id) ? id : undefined;
}

function withOwn<T extends { [key: string]: unknown }>(info: T, own: Record<string, unknown>): T {
  const next: Record<string, unknown> = { ...info };
  if (Object.keys(own).length) next.CyberPinball = own;
  else delete next.CyberPinball;
  return next as T;
}

/**
 * Le .info avec ce choix (undefined : le VPX de Cyber Pinball), les autres champs conservés. `table` : la table qui
 * choisit et les tables qui partagent ce .info (vpxSharedInfo) ; quand il y en a d'autres, leur VPX ne change pas.
 */
export function withVpxChoice<T extends { [key: string]: unknown }>(info: T, id: string | undefined, table?: { file: string; versions: string[] }): T {
  const own: Record<string, unknown> = { ...(info.CyberPinball as Record<string, unknown> | undefined) };
  const byTable: Record<string, unknown> = { ...(own.vpxByTable as Record<string, unknown> | undefined) };
  const mine = table ? tableKey(table.file) : undefined;
  if (mine && table!.versions.some((v) => tableKey(v) !== mine)) {
    byTable[mine] = id ?? '';
  } else {
    if (mine) delete byTable[mine];
    if (id) own.vpx = id;
    else delete own.vpx;
  }
  if (Object.keys(byTable).length) own.vpxByTable = byTable;
  else delete own.vpxByTable;
  return withOwn(info, own);
}

/** La table `file` et les autres .vpx de son dossier (qui partagent son .info) ; `more` : ceux qui vont s'y installer. */
export function vpxSharedInfo(file: string, more: string[] = []): { file: string; versions: string[] } {
  let names: string[] = [];
  try {
    names = fs.readdirSync(path.dirname(file)).filter((n) => /\.vpx$/i.test(n));
  } catch {
    // Dossier pas encore là : une table qui s'installe.
  }
  return { file, versions: [...names, ...more.map((m) => path.basename(m))] };
}

/** Le .info où l'identifiant `from` devient `to` (undefined : le VPX de Cyber Pinball), pour toutes les versions. */
export function replaceVpxChoice<T extends { [key: string]: unknown }>(info: T, from: string, to: string | undefined): T {
  const own: Record<string, unknown> = { ...(info.CyberPinball as Record<string, unknown> | undefined) };
  if (own.vpx === from) {
    if (to) own.vpx = to;
    else delete own.vpx;
  }
  if (own.vpxByTable) own.vpxByTable = Object.fromEntries(Object.entries(own.vpxByTable as Record<string, unknown>).map(([k, v]) => [k, v === from ? (to ?? '') : v]));
  return withOwn(info, own);
}

/** L'autre VPX avec lequel jouer la table `file` : celui qu'elle a choisi, s'il est encore dans la liste. */
export function otherVpxFor(info: { [key: string]: unknown }, list: OtherVpx[], file?: string): OtherVpx | undefined {
  const id = vpxChoiceOf(info, file);
  return id ? list.find((v) => v.id === id) : undefined;
}

/**
 * L'autre VPX de la liste qui correspond à l'exécutable avec lequel une autre installation jouait la table
 * (PinUP Popper : émulateur et ALTEXE de la table) : le même fichier, sinon la même version. undefined : le
 * VPX de Cyber Pinball (même série que lui, `ownVersion`, ou version absente de la liste : rien n'est proposé).
 */
export function matchOtherVpx(list: OtherVpx[], exe: string, version: string | undefined, ownVersion?: string): OtherVpx | undefined {
  if (version && ownVpxReplaces(version, ownVersion)) return undefined;
  const usable = list.filter((v) => !ownVpxReplaces(v.version, ownVersion));
  return usable.find((v) => samePath(v.exe, exe)) ?? (version ? usable.find((v) => v.version === version) : undefined);
}

/** La version d'un identifiant de la liste (« vpx-10.8.0-2058 » → « 10.8.0.2058 »), pour un choix dont le VPX n'y est plus. */
function versionOfId(id: string): string | undefined {
  const m = /^vpx-(\d+\.\d+\.\d+)(?:-(\d+))?/.exec(id);
  return m ? (m[2] ? `${m[1]}.${m[2]}` : m[1]) : undefined;
}

/**
 * Réparation au démarrage : les VPX de la liste que celui de Cyber Pinball remplace (ownVpxReplaces) en sortent, et
 * les tables qui les avaient choisis (dans la liste ou déjà retirés : leur identifiant porte la version) repassent
 * sur le VPX de Cyber Pinball, une ligne au journal pour chacun. Rend le nombre de .info réécrits.
 */
export function repairReplacedOtherVpx(dataDir: string, ownVersion: string | undefined, tables: { file: string; infoFile: string; info: { [key: string]: unknown } }[], log: (line: string) => void): number {
  if (!ownVersion) return 0;
  const list = readOtherVpx(dataDir);
  const replaced = list.filter((v) => ownVpxReplaces(v.version, ownVersion));
  const own = ownVpxLabel(ownVersion);
  if (replaced.length) {
    writeOtherVpx(dataDir, list.filter((v) => !replaced.includes(v)));
    for (const v of replaced) log(`Autres versions de VPX : ${otherVpxLabel(v)} (${v.exe}) retiré, ${own} lit les mêmes tables.`); // i18n-ignore : journal
  }
  let changed = 0;
  for (const table of tables) {
    const id = vpxChoiceOf(table.info, table.file);
    if (!id) continue;
    const was = replaced.find((v) => v.id === id) ?? (list.some((v) => v.id === id) ? undefined : { version: versionOfId(id) });
    if (!was?.version || !ownVpxReplaces(was.version, ownVersion)) continue;
    try {
      writeFileAtomic(table.infoFile, JSON.stringify(replaceVpxChoice(readInfo(table.infoFile), id, undefined), null, 2) + '\n');
      changed++;
      log(`Table ${path.basename(table.file)} : jouée avec ${own} au lieu de ${otherVpxLabel({ version: was.version })}, de la même série.`); // i18n-ignore : journal
    } catch (error) {
      log(`Table ${path.basename(table.file)} : choix de ${otherVpxLabel({ version: was.version })} pas réparé (${(error as Error).message}).`); // i18n-ignore : journal
    }
  }
  // Le total : un rapport de joueur montre que la réparation a eu lieu, et sur combien de tables.
  if (changed) log(`Autres versions de VPX : ${changed} table${changed > 1 ? 's' : ''} de la même série repassée${changed > 1 ? 's' : ''} sur ${own}.`); // i18n-ignore : journal
  return changed;
}

/**
 * Ligne du journal à la fin d'une partie jouée avec un autre VPX : sa durée et ce qui l'a finie (Exit de la borne,
 * arrêt par Cyber Pinball, échec, code de sortie de VPX). Sans elle, une partie de quelques secondes ne laissait que
 * « aucun score relevé » (rapport du 28/11/2026).
 */
export function otherVpxEndLine(
  v: Pick<OtherVpx, 'version' | 'exe'>,
  r: { ok: boolean; failure?: string; message?: string; exitCode: number | null; seconds: number; loadSeconds?: number; logWritten?: boolean; stopAsked: boolean; exitButton: boolean },
): string {
  const code = r.exitCode === null ? 'sans code' : `code ${r.exitCode}${vpxExitName(r.exitCode) ? ` (${vpxExitName(r.exitCode)})` : ''}`; // i18n-ignore : journal
  const cause = r.exitButton
    ? 'Exit de la borne' // i18n-ignore : journal
    : r.stopAsked
      ? 'arrêt demandé par Cyber Pinball' // i18n-ignore : journal
      : r.failure
        ? `échec « ${r.failure} »${r.message ? ` : ${r.message}` : ''}` // i18n-ignore : journal
        : r.exitCode === 0
          ? 'VPX s’est fermé de lui-même' // i18n-ignore : journal
          : 'VPX s’est arrêté'; // i18n-ignore : journal
  const load = r.loadSeconds !== undefined ? `, chargement ${Math.round(r.loadSeconds)} s` : ''; // i18n-ignore : journal
  const log = r.logWritten === false ? ', aucun journal écrit par VPX' : ''; // i18n-ignore : journal
  return `Partie avec ${otherVpxLabel(v)} (${v.exe}) : fin après ${Math.round(r.seconds)} s de jeu${load} ; cause : ${cause}, ${code}${log}.`; // i18n-ignore : journal
}

/**
 * Pourquoi une partie de cette table ne se lance pas avec son autre VPX, ou undefined. `exists` : l'exécutable est
 * encore là ; `display` : réglage de l'affichage en partie ; `friends` : partie entre amis.
 */
export function otherVpxRefusal(v: OtherVpx, game: { exists: boolean; display?: boolean; friends?: boolean }): { title: string; lines: string[] } | undefined {
  const vpx = otherVpxLabel(v);
  const back = t('Valider ou Retour : revenir au front-end.');
  if (!game.exists) {
    return {
      title: t('{vpx} introuvable', { vpx }),
      lines: [v.exe, t('Il a été déplacé ou désinstallé. Pour jouer cette table avec le VPX de Cyber Pinball : Gérer la table, puis « Jouée avec {vpx} ».', { vpx }), back],
    };
  }
  if (game.display) {
    return {
      title: t('Réglage de l’affichage impossible avec {vpx}', { vpx }),
      lines: [t('Cette table est jouée avec {vpx}, réglé hors de Cyber Pinball : son affichage se règle dans ce VPX.', { vpx }), back],
    };
  }
  if (game.friends) {
    return {
      title: t('Partie entre amis impossible avec {vpx}', { vpx }),
      lines: [t('Une partie entre amis se joue avec le VPX de Cyber Pinball : Gérer la table, puis « Jouée avec {vpx} », pour le choisir.', { vpx }), back],
    };
  }
  return undefined;
}

// ---------------------------------------------------------------------------
// Table enregistrée par un VPX plus récent (vpx-format.ts)

/** Une table que le VPX qui la joue ne sait pas ouvrir : elle a été enregistrée par un VPX plus récent. */
export interface TooNewTable {
  /** « 10.9 » : le VPX qui l'a enregistrée (vpxFormatName). */
  table: string;
  /** Le VPX qui la joue, nommé (« VPX 10.8.1 de Cyber Pinball », « VPX 10.8.0 »). */
  player: string;
  /**
   * Ceux qui savent l'ouvrir : le VPX de Cyber Pinball d'abord (id undefined, toutes ses fonctions), puis les
   * autres VPX de la liste, le plus récent d'abord.
   */
  able: { id: string | undefined; label: string }[];
}

/**
 * La table (son format, readVpxFileVersion ; son .info pour le VPX choisi) est-elle plus récente que le VPX qui la
 * joue ? `own` : version du VPX de Cyber Pinball (« 10.8.1-5436 ») ; `others` : autres-vpx.json. undefined : il
 * sait l'ouvrir, ou rien ne permet de le dire (format ou version inconnus, VPX de Cyber Pinball absent).
 */
export function tableTooNew(format: number | undefined, info: { [key: string]: unknown }, own: string | undefined, others: OtherVpx[], file?: string): TooNewTable | undefined {
  if (format === undefined) return undefined;
  const reads = (version: string | undefined) => {
    const readable = version === undefined ? undefined : vpxReadableFormat(version);
    return readable !== undefined && format <= readable;
  };
  const chosen = otherVpxFor(info, others, file);
  const version = chosen ? chosen.version : own;
  const readable = version === undefined ? undefined : vpxReadableFormat(version);
  if (readable === undefined || format <= readable) return undefined;
  const able: TooNewTable['able'] = [];
  if (chosen && reads(own)) able.push({ id: undefined, label: ownVpxLabel(own) });
  const newest = others.filter((v) => v !== chosen && reads(v.version)).sort((a, b) => (vpxReadableFormat(b.version) ?? 0) - (vpxReadableFormat(a.version) ?? 0));
  for (const v of newest) able.push({ id: v.id, label: otherVpxLabel(v) });
  return { table: vpxFormatName(format), player: chosen ? otherVpxLabel(chosen) : ownVpxLabel(own), able };
}

/** Pourquoi la partie échouerait : « VPX 10.8.1 de Cyber Pinball ne sait pas ouvrir une table enregistrée par VPX 10.9… ». */
export function tooNewReason(c: TooNewTable): string {
  return t('{vpx} ne sait pas ouvrir une table enregistrée par VPX {table} : la partie échouerait.', { vpx: c.player, table: c.table });
}

/** Ce qu'il faut faire : choisir le VPX qui sait l'ouvrir dans la fiche, ou en ajouter un. */
export function tooNewAdvice(c: TooNewTable): string {
  const first = c.able[0];
  if (first) return t('{vpx} sait la jouer : Gérer la table, puis « Jouée avec », pour le choisir.', { vpx: first.label });
  return t('Ajoute un VPX {table} ou plus récent (Menu système > Ma borne > Émulateurs > VPX > Autres versions de VPX), puis choisis-le dans Gérer la table, « Jouée avec ».', { table: c.table });
}

/** Message qui remplace la partie, avant de lancer VPX (même forme qu'otherVpxRefusal). */
export function tooNewRefusal(c: TooNewTable): { title: string; lines: string[] } {
  return {
    title: t('{vpx} ne peut pas ouvrir cette table', { vpx: c.player }),
    lines: [t('Elle a été enregistrée par VPX {table}, plus récent.', { table: c.table }), tooNewAdvice(c), t('Valider ou Retour : revenir au front-end.')],
  };
}

// ---------------------------------------------------------------------------
// Exécutables d'une installation

/** Noms de l'exécutable de VPX, dans l'ordre où un lanceur les prend quand rien d'autre n'est dit. */
const DEFAULT_EXE_NAMES = ['VPinballX64.exe', 'VPinballX.exe', 'VPinballX_GL64.exe', 'VPinballX_GL.exe'];

/** Exécutables de VPX d'un dossier (VPinballX*.exe), le plus courant en premier. */
export function vpxExesIn(dir: string): string[] {
  let names: string[];
  try {
    names = fs
      .readdirSync(dir, { withFileTypes: true })
      .filter((d) => d.isFile() && /^vpinballx.*\.exe$/i.test(d.name))
      .map((d) => d.name);
  } catch {
    return [];
  }
  const rank = (n: string) => {
    const i = DEFAULT_EXE_NAMES.findIndex((d) => d.toLowerCase() === n.toLowerCase());
    return i < 0 ? DEFAULT_EXE_NAMES.length : i;
  };
  return names.sort((a, b) => rank(a) - rank(b) || a.localeCompare(b)).map((n) => path.join(dir, n));
}

/**
 * L'exécutable avec lequel PinUP Popper lance une table : son ALTEXE (un nom de fichier du dossier de
 * l'émulateur, avec ou sans .exe), sinon celui que nomme le script de lancement de l'émulateur (`scriptExe`),
 * sinon l'exécutable habituel de ce dossier. Un ALTEXE qui ne nomme aucun fichier du dossier est propre au script
 * de lancement de cette installation : undefined, rien n'est deviné.
 */
export function popperGameExe(emulatorDir: string | null | undefined, altExe: string | null | undefined, scriptExe?: string): string | undefined {
  const dir = emulatorDir?.trim();
  if (!dir || !path.isAbsolute(dir)) return undefined;
  const alt = altExe?.trim();
  if (alt) {
    for (const name of [alt, `${alt}.exe`]) {
      if (path.basename(name) !== name || !/\.exe$/i.test(name)) continue;
      const file = path.join(dir, name);
      try {
        if (fs.statSync(file).isFile()) return file;
      } catch {
        // Pas ce nom.
      }
    }
    return undefined;
  }
  if (scriptExe && path.basename(scriptExe) === scriptExe) {
    const file = path.join(dir, scriptExe);
    try {
      if (fs.statSync(file).isFile()) return file;
    } catch {
      // Le script nomme un fichier absent : l'exécutable habituel du dossier.
    }
  }
  return vpxExesIn(dir)[0];
}
