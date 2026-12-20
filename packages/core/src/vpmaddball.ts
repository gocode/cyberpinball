// L'aide de débogage « ajouter une bille » de core.vbs (Sub vpmAddBall : « Click YES to Add a ball to the Trough »).
// Tous les scripts de système à ROM l'appellent sur keyAddBall, la commande Extra Ball de VPX : sur ces tables, ce
// bouton n'ouvre rien d'autre. Or il se presse sans le vouloir (rapports du 24/11 au 02/12/2026) : VPX le lie à la
// touche B même sans bouton Extra Ball sur la borne, et un bouton voisin des flippers a pu le recevoir (sur la
// MagnaSave droite d'une manette, la boîte s'ouvrait à chaque appui). La fermer par Annuler (vpxwindows.ts) ne
// suffit pas : elle s'ouvre quand même, met la ROM en pause et prend l'appui.
// Cyber Pinball retouche donc core.vbs pour ses parties : avec le canal « addball » ouvert (canal-vbs.ts : un
// repère qui désigne ce fichier, sans variable d'environnement, que VPX 10.9 ne sait pas lire), la Sub
// note l'appui dans ce fichier et sort sans rien ouvrir. Sans canal ouvert (VPX lancé hors de Cyber Pinball), core.vbs
// se comporte comme avant. Les tables qui se servent elles-mêmes de keyAddBall reçoivent toujours la touche.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { canalReadLines } from './canal-vbs';
import { t } from './i18n';

/** Variable d'environnement de la partie (le fichier où core.vbs note les appuis) : plus lue par le script, voir canal-vbs.ts. */
export const ADDBALL_GUARD_ENV = 'CYBERPINBALL_ADDBALL';
/** Copie de core.vbs faite avant la première retouche de Cyber Pinball (la même que dof-evenements-jeu.ts). */
const BACKUP = '.cyberpinball-avant';
const MARK = "' CyberPinball-addball";
const BEGIN = `${MARK} debut v2`;
const END = `${MARK} fin`;
const SUB_RE = /^[ \t]*(?:(?:Public|Private)[ \t]+)?Sub[ \t]+vpmAddBall\b/i;

function guardLines(): string[] {
  return [
    // Pendant une partie de Cyber Pinball, Extra Ball n'ouvre pas la boîte « ajouter une bille ».
    BEGIN,
    'Function CyberPinball_SkipAddBall',
    '\tOn Error Resume Next',
    '\tCyberPinball_SkipAddBall = False',
    '\tDim path',
    ...canalReadLines('addball', 'path', '\t'),
    '\tIf path = "" Then Exit Function',
    '\tCyberPinball_SkipAddBall = True',
    '\tCyberPinball_Fso.OpenTextFile(path, 8, True).WriteLine Replace(CStr(Round(Timer, 1)), ",", ".")',
    'End Function',
    END,
  ];
}

/** Retire la retouche (toutes versions) : le bloc ajouté et la ligne marquée dans la Sub. */
export function removeAddBallGuard(text: string): string {
  const eol = /\r\n/.test(text) ? '\r\n' : '\n';
  let inside = false;
  return text
    .split(/\r?\n/)
    .filter((line) => {
      if (line.startsWith(`${MARK} debut`)) {
        inside = true;
        return false;
      }
      if (inside) {
        if (line.startsWith(END)) inside = false;
        return false;
      }
      return !line.includes(MARK);
    })
    .join(eol);
}

/**
 * core.vbs avec la garde : la fonction ajoutée juste avant `Sub vpmAddBall` (jamais en fin de fichier, que
 * removePinmameTap coupe depuis son repère) et la sortie en première ligne de la Sub. Idempotent. undefined sans
 * cette Sub (un autre core.vbs : on n'y touche pas).
 */
export function addAddBallGuard(text: string): string | undefined {
  const eol = /\r\n/.test(text) ? '\r\n' : '\n';
  const lines = removeAddBallGuard(text).split(/\r?\n/);
  const at = lines.findIndex((l) => SUB_RE.test(l));
  // Une Sub écrite sur une seule ligne n'a pas de première ligne où sortir.
  if (at < 0 || /:\s*End[ \t]+Sub/i.test(lines[at]!)) return undefined;
  lines.splice(at + 1, 0, `\tIf CyberPinball_SkipAddBall Then Exit Sub ${MARK}`);
  lines.splice(at, 0, ...guardLines());
  return lines.join(eol);
}

/** Le core.vbs que VPX lira, dans son ordre de recherche (FileLocator::SearchScript, VPX 10.8.1). */
export function findCoreVbs(tableFile: string, vpxExe: string, vpxPrefDir: string): string | undefined {
  const exeDir = path.dirname(vpxExe);
  const tableDir = path.dirname(tableFile);
  const dirs = [
    ...['', 'user', 'scripts'].map((d) => path.join(tableDir, d)),
    ...['', 'user', 'scripts', 'tables'].map((d) => path.join(exeDir, d)),
    ...['', 'user', 'scripts'].map((d) => path.join(vpxPrefDir, d)),
  ];
  return dirs.map((d) => path.join(d, 'core.vbs')).find((f) => fs.existsSync(f));
}

/**
 * Pose la garde dans ce core.vbs. false s'il n'a pas pu être retouché (droits, disque) ; true sinon, y compris pour
 * un core.vbs sans vpmAddBall. La date du fichier est gardée : une version plus récente de VPX doit toujours pouvoir
 * le remplacer (completeScripts, vpx-gere.ts).
 */
export function installAddBallGuard(file: string): boolean {
  try {
    const text = fs.readFileSync(file, 'latin1');
    const patched = addAddBallGuard(text);
    if (patched === undefined || patched === text) return true;
    const { atime, mtime } = fs.statSync(file);
    if (!fs.existsSync(file + BACKUP)) fs.writeFileSync(file + BACKUP, text, 'latin1');
    fs.writeFileSync(file, patched, 'latin1');
    fs.utimesSync(file, atime, mtime);
    return true;
  } catch {
    return false;
  }
}

/** Moments donnés au plus dans la ligne du journal. */
const MOMENTS_MAX = 8;

/**
 * La ligne du journal d'après le fichier écrit par core.vbs (une ligne par appui : secondes depuis minuit, `Timer`
 * de VBScript) : combien d'appuis, à quels moments de la partie commencée à `since`, et la liaison que VPX a lue.
 * undefined sans appui.
 */
export function addBallNotice(log: string, since: number, mapping: string | undefined): string | undefined {
  const presses = log.split(/\r?\n/).filter((l) => l.trim() !== '').map(Number).filter(Number.isFinite);
  if (!presses.length) return undefined;
  const start = new Date(since);
  const origin = start.getHours() * 3600 + start.getMinutes() * 60 + start.getSeconds();
  const moment = (seconds: number) => {
    let s = Math.floor((seconds - origin + 86_400) % 86_400);
    // Appui pendant le chargement, ou arrondi : au début de la partie, pas « la veille ».
    if (s > 43_200) s = 0;
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  };
  const moments = presses.slice(0, MOMENTS_MAX).map(moment).join(', ') + (presses.length > MOMENTS_MAX ? '…' : '');
  const values = { n: presses.length, moments, mapping: mapping || '-' };
  return presses.length === 1
    ? t("Extra Ball pressé une fois (à {moments}) : la boîte de débogage de VPX « ajouter une bille » n'a pas été ouverte. Liaison lue par VPX : {mapping}.", values)
    : t("Extra Ball pressé {n} fois (à {moments}) : la boîte de débogage de VPX « ajouter une bille » n'a pas été ouverte. Liaison lue par VPX : {mapping}.", values);
}
