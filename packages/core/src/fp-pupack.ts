import * as fs from 'node:fs';
import * as path from 'node:path';
import type { FpPackFacts } from './fp-script';
import { renameWithRetry } from './atomicwrite';
import { t } from './i18n';
import { activePacks, disabledPacks, pupVideosDir, PUP_FOLDER } from './pupdisabled';

/**
 * PuP-Pack d'une table Future Pinball (PinEvent V2 et autres). Le script de la table (fp-script.ts) donne
 * le dossier du pack (PuPPack_folder) et, pour PinEvent V2, la version exigée (PupPack_required) : la table
 * charge `<PUPVideos de PinUP Player>\<dossier>` et ne joue le pack que si son version.txt dit exactement
 * cette version ; sinon elle l'abandonne sans rien dire (« PuP-Pack not installed, or is the wrong version »).
 *
 * Le pack se range comme celui d'une table VPX, dans le dossier de la table (`<table>\pupvideos\<dossier>`) :
 * « Parties du jeu », les options, la désactivation et la corbeille y travaillent de la même façon. Au lancement,
 * il est publié à PinUP Player par une jonction de répertoire (sans droits d'administrateur) ; un dossier du même
 * nom déjà dans PinUP (autre version) est mis de côté, jamais effacé. PinUP Player reste facultatif : sans lui, la
 * table se joue, sans les vidéos du pack.
 */

/** Ce que le disque dit du pack d'une table, mis en face de ce que son script demande. */
export type FpPackState =
  /** Le script ne lance aucun PuP-Pack. */
  | { kind: 'none' }
  /** Script illisible : le nom du pack est inconnu. */
  | { kind: 'unknown' }
  /** Le script lance un pack sans qu'on lise son nom. */
  | { kind: 'unnamed' }
  /** Attendu par la table, absent du dossier de la table. */
  | { kind: 'absent'; name: string; required?: string }
  /** Rangé dans pupvideos (off) : la table se joue sans lui. */
  | { kind: 'disabled'; name: string; required?: string }
  /** Un dossier de pack est rangé, mais sous un autre nom que celui du script. */
  | { kind: 'misnamed'; name: string; found: string[]; required?: string }
  /** Au bon nom, mais son version.txt ne dit pas la version exigée. */
  | { kind: 'wrong-version'; name: string; required: string; found?: string }
  /** En place : le bon nom, la bonne version (ou aucune version exigée). */
  | { kind: 'ready'; name: string; required?: string; version?: string }
  /** En place, mais son pilote (usePuPDriver.ini) manque à PinUP Player : le pack ne peut pas tourner, ses écrans ne s'affichent pas. */
  | { kind: 'driver-missing'; name: string; driver: string };

const same = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();

/** Version qu'un pack annonce dans son version.txt (PupPack_version = "…") ; undefined : pas de fichier ou pas de version. */
export function packVersionOf(dir: string): string | undefined {
  try {
    const text = fs.readFileSync(path.join(dir, 'version.txt'), 'latin1');
    return /PupPack_version[ \t]*=[ \t]*"([^"\r\n]*)"/i.exec(text)?.[1]?.trim() || undefined;
  } catch {
    return undefined;
  }
}

/** Le pack convient à la table : aucune version exigée, ou exactement celle-là (VBScript compare sans rien assouplir). */
export function packFits(required: string | undefined, version: string | undefined): boolean {
  return !required || version === required;
}

/** Dossier d'un pack rangé dans <table>\pupvideos sous ce nom (casse libre, comme Windows). */
function ownPackDir(folder: string, name: string): string | undefined {
  const dir = pupVideosDir(folder);
  const found = activePacks(folder).find((n) => same(n, name));
  return dir && found ? path.join(dir, found) : undefined;
}

/** Pilote qu'exige PinUP Player 2.0 : le moteur de PuP-Packs de la génération 2.0 (PinUP Player 1.5 n'en a pas). */
export const PINUP_PLAYER_2_DRIVER = 'PinUPDisplayX2.exe';

/**
 * Pilote que le pack demande dans son usePuPDriver.ini (section [PINUP], clé Driver), tel qu'écrit ; undefined :
 * pas de fichier ou pas de clé (un pack de PinUP Player 1.5 n'en a pas). Même lecture que le plugin PuP de VPX
 * (correctif 07 de vpx-corrige) : nom de fichier et de section sans casse.
 */
export function packDriverOf(packDir: string): string | undefined {
  let name: string | undefined;
  try {
    name = fs.readdirSync(packDir).find((n) => n.toLowerCase() === 'usepupdriver.ini');
  } catch {
    return undefined;
  }
  if (!name) return undefined;
  let text: string;
  try {
    const file = path.join(packDir, name);
    if (fs.statSync(file).size > 64 * 1024) return undefined;
    // lecture entière : usePuPDriver.ini du pack, quelques lignes (la taille vient d'être bornée à 64 Ko).
    text = fs.readFileSync(file, 'latin1');
  } catch {
    return undefined;
  }
  let inSection = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (line.startsWith('[')) inSection = line.toLowerCase() === '[pinup]';
    else if (inSection) {
      const eq = line.indexOf('=');
      if (eq > 0 && line.slice(0, eq).trim().toLowerCase() === 'driver') return line.slice(eq + 1).trim() || undefined;
    }
  }
  return undefined;
}

/**
 * Le pack exige PinUP Player 2.0 et le PinUP Player de la machine (celui dont le dossier PUPVideos est donné en paramètre) n'a pas son
 * pilote : le pack est inutilisable, ses écrans ne s'affichent pas (la table le dit : "Pinup Player version is incorrect",
 * PinCab, 19/12/2026). Rend le pilote manquant ; undefined : le pack peut tourner, ou PinUP Player est absent (voir packRuns).
 */
export function packDriverMissing(packDir: string, pupVideos: string | undefined, exists: (p: string) => boolean = fs.existsSync): string | undefined {
  const driver = packDriverOf(packDir);
  if (!driver || driver.toLowerCase() !== PINUP_PLAYER_2_DRIVER.toLowerCase() || !pupVideos) return undefined;
  return exists(path.join(path.dirname(pupVideos), driver)) ? undefined : driver;
}

/** PinUP Player de la machine : son dossier PUPVideos (undefined : PinUP Player n'est pas installé). */
export interface PinupInstall {
  pupVideos: string | undefined;
}

/**
 * État du pack de la table : ce que dit son script, et ce que le dossier de la table en a. `pinup` donné : un pack en place
 * dont le pilote manque à PinUP Player est dit « driver-missing » (sans lui, le pack rangé passe pour « en place »).
 */
export function fpPackState(folder: string, facts: FpPackFacts | undefined, pinup?: PinupInstall): FpPackState {
  if (!facts) return { kind: 'unknown' };
  if (!facts.usesPup) return { kind: 'none' };
  const name = facts.folder;
  if (!name) return { kind: 'unnamed' };
  const required = facts.required;
  const own = ownPackDir(folder, name);
  if (own) {
    const version = packVersionOf(own);
    if (!packFits(required, version)) return { kind: 'wrong-version', name, required: required!, found: version };
    const driver = pinup ? packDriverMissing(own, pinup.pupVideos) : undefined;
    return driver ? { kind: 'driver-missing', name, driver } : { kind: 'ready', name, required, version };
  }
  if (disabledPacks(folder).some((n) => same(n, name))) return { kind: 'disabled', name, required };
  const found = activePacks(folder);
  return found.length ? { kind: 'misnamed', name, found, required } : { kind: 'absent', name, required };
}

/** Une phrase pour la fiche et pour « Parties du jeu » ; `warning` quand la table jouera sans son pack. */
export function fpPackText(state: FpPackState): { text: string; tone: 'ok' | 'warning' | 'quiet' } {
  switch (state.kind) {
    case 'none':
      return { text: t('Cette table n’utilise pas de PuP-Pack.'), tone: 'quiet' };
    case 'unknown':
      return { text: t('Le script de la table n’a pas pu être lu : le PuP-Pack attendu est inconnu.'), tone: 'quiet' };
    case 'unnamed':
      return { text: t('Le script de la table lance un PuP-Pack sans donner son nom : rien n’est rangé pour lui.'), tone: 'quiet' };
    case 'absent':
      return { text: state.required ? t('PuP-Pack attendu : « {name} », version « {required} » · absent', { name: state.name, required: state.required }) : t('PuP-Pack attendu : « {name} » · absent', { name: state.name }), tone: 'warning' };
    case 'disabled':
      return { text: t('PuP-Pack « {name} » désactivé : la table se joue sans ses vidéos', { name: state.name }), tone: 'quiet' };
    case 'misnamed':
      return { text: t('La table cherche le PuP-Pack « {name} » ; le dossier rangé s’appelle « {found} »', { name: state.name, found: state.found.join(', ') }), tone: 'warning' };
    case 'wrong-version':
      return {
        text: state.found
          ? t('PuP-Pack « {name} » : la version « {found} » ne convient pas, la table veut « {required} »', { name: state.name, found: state.found, required: state.required })
          : t('PuP-Pack « {name} » sans version lisible : la table veut « {required} »', { name: state.name, required: state.required }),
        tone: 'warning',
      };
    case 'driver-missing':
      return { text: t('PuP-Pack « {name} » : il demande PinUP Player 2.0 ({driver}), absent de PinUP Player ; ses écrans ne s’afficheront pas, la table se joue comme sans PuP-Pack', { name: state.name, driver: state.driver }), tone: 'warning' };
    case 'ready':
      return { text: state.version ? t('PuP-Pack « {name} » en place, version « {version} »', { name: state.name, version: state.version }) : t('PuP-Pack « {name} » en place', { name: state.name }), tone: 'ok' };
  }
}

// ---------- Publication à PinUP Player ----------

/** Nom que PinUP Player donne à son dossier de packs (Windows ne distingue pas la casse). */
const PINUP_PUP_FOLDER = ['PUP', 'Videos'].join('');

/**
 * Dossier PUPVideos de PinUP Player, d'après la commande de son serveur COM (LocalServer32 de PinUpPlayer.PinDisplay,
 * enregistrée par son installateur) : c'est là que le script de la table le cherche (puplayer.getroot = dossier de
 * PinUpPlayer.exe + \PUPVideos). undefined : PinUP Player n'est pas installé (il est facultatif).
 */
export function pupVideosOfServer(command: string | undefined, exists: (p: string) => boolean = fs.existsSync): string | undefined {
  const m = /^\s*"([^"]+)"|^\s*(\S.*?\.exe)\b/i.exec(command ?? '');
  const exe = m?.[1] ?? m?.[2];
  if (!exe || !/pinupplayer\.exe$/i.test(exe) || !exists(exe)) return undefined;
  return path.join(path.dirname(exe), PINUP_PUP_FOLDER);
}

/** Ce que PinUP Player a sous le nom du pack, dans son dossier PUPVideos. */
export type PinupSlot =
  | { kind: 'absent' }
  /** Une jonction (la nôtre, ou celle d'une autre table de Cyber Pinball). */
  | { kind: 'junction'; target: string }
  /** Un vrai dossier : celui du joueur. */
  | { kind: 'folder'; version?: string }
  /** Un fichier ou autre chose : jamais touché. */
  | { kind: 'other' };

/** Ce qui doit être fait pour que PinUP Player trouve le pack de la table. */
export type PublishOp =
  | { op: 'link'; link: string; target: string }
  | { op: 'unlink'; link: string }
  | { op: 'aside'; from: string; to: string };

export interface PublishPlan {
  ops: PublishOp[];
  /** Pourquoi rien ne se fait (journal), ou ce qui va se faire. */
  notes: string[];
}

/** Chemins comparés comme Windows : sans casse, sans préfixe \\?\, sans barre finale. */
function samePathText(a: string, b: string): boolean {
  const clean = (p: string) => path.resolve(p.replace(/^\\\\\?\\/, '')).replace(/[\\/]+$/, '').toLowerCase();
  return clean(a) === clean(b);
}

/** Une jonction de Cyber Pinball : elle pointe dans le dossier pupvideos d'une table. */
function isOurLink(target: string): boolean {
  return same(path.basename(path.dirname(target.replace(/^\\\\\?\\/, ''))), PUP_FOLDER);
}

/** Ce que PinUP Player a sous <PUPVideos>\<nom>. */
export function readPinupSlot(root: string, name: string): PinupSlot {
  const at = path.join(root, name);
  let st: fs.Stats;
  try {
    st = fs.lstatSync(at);
  } catch {
    return { kind: 'absent' };
  }
  if (st.isSymbolicLink()) {
    try {
      return { kind: 'junction', target: fs.readlinkSync(at) };
    } catch {
      return { kind: 'other' };
    }
  }
  return st.isDirectory() ? { kind: 'folder', version: packVersionOf(at) } : { kind: 'other' };
}

/** Nom libre pour un dossier mis de côté : « <nom>.avant-cyberpinball », puis « -2 », « -3 »… */
export function asideName(root: string, name: string, exists: (p: string) => boolean = fs.existsSync): string {
  const base = `${name}.avant-cyberpinball`; // i18n-ignore : nom de dossier
  for (let n = 1; ; n++) {
    const candidate = path.join(root, n === 1 ? base : `${base}-${n}`);
    if (!exists(candidate)) return candidate;
  }
}

export interface PublishInput {
  state: FpPackState;
  /** <table>\pupvideos\<nom>, quand le pack est actif. */
  own?: string;
  /** Dossier PUPVideos de PinUP Player ; absent : PinUP Player est introuvable. */
  root?: string;
  slot?: PinupSlot;
  exists?: (p: string) => boolean;
}

/**
 * Ce qu'il faut faire au lancement : une jonction PUPVideos\<nom> vers le pack de la table, quand il convient à son
 * script ; un dossier du joueur qui convient déjà reste en place ; un dossier qui ne convient pas est mis de côté
 * (jamais effacé) ; une jonction à nous qui ne sert plus (pack retiré, désactivé, d'une autre table) est enlevée.
 */
export function planPublication(input: PublishInput): PublishPlan {
  const { state, own, root, slot } = input;
  if (state.kind === 'none' || state.kind === 'unknown' || state.kind === 'unnamed') return { ops: [], notes: [] };
  if (!root) return { ops: [], notes: ['PinUP Player introuvable : la table se joue sans les vidéos de son pack (PinUP Player est facultatif)'] }; // i18n-ignore : journal
  const name = state.name;
  const link = path.join(root, name);
  const current = slot ?? readPinupSlot(root, name);
  if (state.kind !== 'ready' || !own) {
    // Pas de pack utilisable pour cette table : on ne laisse pas derrière nous une jonction qui en montrerait un autre.
    if (current.kind === 'junction' && isOurLink(current.target)) return { ops: [{ op: 'unlink', link }], notes: [`jonction ${name} enlevée : le pack n'est plus actif dans le dossier de la table`] }; // i18n-ignore : journal
    return { ops: [], notes: [`${name} : rien à publier (${state.kind})`] }; // i18n-ignore : journal
  }
  switch (current.kind) {
    case 'other':
      return { ops: [], notes: [`${name} : PinUP Player y a autre chose qu'un dossier, laissé tel quel`] }; // i18n-ignore : journal
    case 'absent':
      return { ops: [{ op: 'link', link, target: own }], notes: [`${name} : publié à PinUP Player`] }; // i18n-ignore : journal
    case 'junction':
      // Une jonction que le joueur a faite lui-même (vers un autre dossier que le pupvideos d'une table) n'est jamais reprise.
      if (!isOurLink(current.target)) return { ops: [], notes: [`${name} : jonction du joueur laissée telle quelle (${current.target})`] }; // i18n-ignore : journal
      if (samePathText(current.target, own)) return { ops: [], notes: [`${name} : déjà publié à PinUP Player`] }; // i18n-ignore : journal
      return {
        ops: [
          { op: 'unlink', link },
          { op: 'link', link, target: own },
        ],
        notes: [`${name} : jonction reprise pour cette table (elle pointait ${current.target})`], // i18n-ignore : journal
      };
    case 'folder': {
      // Le dossier du joueur reste : aucune version exigée, ou déjà celle que la table exige.
      if (!state.required) return { ops: [], notes: [`${name} : dossier de PinUP Player gardé (aucune version exigée)`] }; // i18n-ignore : journal
      if (current.version === state.required) return { ops: [], notes: [`${name} : le dossier de PinUP Player a déjà la bonne version (${current.version})`] }; // i18n-ignore : journal
      const to = asideName(root, name, input.exists);
      return {
        ops: [
          { op: 'aside', from: link, to },
          { op: 'link', link, target: own },
        ],
        notes: [`${name} : le dossier de PinUP Player (version ${current.version ?? 'inconnue'}) est mis de côté sous ${path.basename(to)} ; le pack de la table est publié`], // i18n-ignore : journal
      };
    }
  }
}

/** Exécute le plan ; chaque geste est noté, une erreur n'arrête pas la partie (la table se jouera sans pack). */
export function applyPublication(plan: PublishPlan): { lines: string[]; failed: boolean } {
  const lines = [...plan.notes];
  let failed = false;
  for (const op of plan.ops) {
    try {
      if (op.op === 'unlink') fs.rmdirSync(op.link);
      else if (op.op === 'aside') renameWithRetry(op.from, op.to);
      else {
        fs.mkdirSync(path.dirname(op.link), { recursive: true });
        fs.symlinkSync(op.target, op.link, 'junction');
      }
    } catch (error) {
      failed = true;
      lines.push(`échec (${op.op} ${op.op === 'aside' ? op.from : op.link}) : ${(error as Error).message}`); // i18n-ignore : journal
      break;
    }
  }
  return { lines, failed };
}

/** Plan puis exécution, pour la table de ce dossier ; `root` : le PUPVideos de PinUP Player, s'il est installé. */
export function publishFpPack(folder: string, facts: FpPackFacts | undefined, root: string | undefined): { state: FpPackState; lines: string[]; failed: boolean } {
  const state = fpPackState(folder, facts);
  const own = state.kind === 'ready' ? ownPackDir(folder, state.name) : undefined;
  const plan = planPublication({ state, own, root });
  const done = applyPublication(plan);
  return { state, ...done };
}
