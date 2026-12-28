// Deux causes d'un fronton (B2S) qui reste éteint sans que rien ne le dise, lues dans des fichiers déjà là :
// 1. un .directb2s dont le nom ne diffère de celui attendu que par une espace (« Table .directb2s ») : VPX
//    compare les noms à la lettre et ne le trouve pas ;
// 2. la vue bureau ([Player] BGSet = 0 ou absent) sur une borne en mode cabine : le script se croit sur un
//    PC de bureau, et beaucoup n'allument alors pas le fronton.

import * as fs from 'node:fs';
import * as path from 'node:path';
import type { Finding } from './doctor';
import { t } from './i18n';
import { IniDocument } from './ini';
import { isCabinetView } from './layout';
import type { PlayfieldOrientation } from './sync';
import { isVpxCabinetView } from './vpx';
import { findTableIni } from './vpx-settings';

const B2S = '.directb2s';
const loose = (name: string) => name.trim().toLowerCase();

/**
 * Backglass présent mais introuvable pour VPX à cause d'une espace au bord de son nom (ou de celui de la
 * table). `files` : les fichiers du dossier ; à appeler seulement quand aucun backglass n'a été trouvé.
 * Dossier partagé entre plusieurs tables : seul le nom de la table compte, jamais celui du dossier.
 */
export function spacedBackglassFinding(folder: string, tableBase: string, ownFolder: boolean, files: string[]): Finding | undefined {
  const wantedBases = ownFolder ? [tableBase, path.basename(folder)] : [tableBase];
  const present = new Set(files.map((f) => f.toLowerCase()));
  for (const base of wantedBases) {
    const found = files.find((f) => f.toLowerCase().endsWith(B2S) && loose(f.slice(0, -B2S.length)) === loose(base));
    if (!found) continue;
    // Le nom que VPX cherchera : celui de la table, à la lettre.
    const wanted = `${tableBase}${B2S}`;
    if (present.has(wanted.toLowerCase())) return undefined;
    return {
      code: 'backglassMisnamed',
      severity: 'warning',
      title: t('Backglass mal nommé'),
      detail: t('Une espace dans le nom empêche VPX de le trouver : « {best} » au lieu de « {wanted} ».', { best: found, wanted }),
      fix: { label: t('Renommer en « {name} »', { name: wanted }), ops: [{ op: 'move', from: path.join(folder, found), to: path.join(folder, wanted) }] },
    };
  }
  return undefined;
}

/**
 * La table a un backglass, la borne un écran de fronton et un playfield vu en portrait par le joueur, mais
 * VPX jouera en vue bureau. Réparable quand c'est le .ini de la table qui le demande ; VPinballX.ini, lui,
 * peut porter un réglage voulu par le joueur : on le dit sans y toucher.
 */
export function desktopViewBackglassFinding(
  tableFile: string,
  backglass: string | undefined,
  orientation: PlayfieldOrientation | undefined,
  hasBackglassScreen: boolean,
): Finding | undefined {
  if (!backglass || !orientation || !hasBackglassScreen || !isCabinetView(orientation.window, orientation.edge)) return undefined;
  const ini = findTableIni(tableFile);
  const doc = IniDocument.parse(ini.exists ? fs.readFileSync(ini.path, 'utf8') : '');
  const global = IniDocument.parse(orientation.globalIni).get('Player', 'BGSet');
  const own = doc.get('Player', 'BGSet')?.trim() || undefined;
  if (isVpxCabinetView(own ?? global)) return undefined;
  const finding: Finding = {
    code: 'backglassDesktopView',
    severity: 'warning',
    title: t('Fronton éteint : vue bureau'),
    detail: own
      ? t('{name} règle la vue bureau ([Player] BGSet = {value}) : le script de la table se croit sur un PC, et beaucoup n’allument alors pas le fronton.', {
          name: path.basename(ini.path),
          value: own,
        })
      : t('VPinballX.ini règle la vue bureau ([Player] BGSet) : les scripts se croient sur un PC, et beaucoup n’allument alors pas le fronton. Relance l’assistant des écrans pour revenir à la vue cabine.'),
  };
  if (own && isVpxCabinetView(global)) {
    doc.remove('Player', 'BGSet');
    finding.fix = {
      label: t('Revenir à la vue cabine de la borne'),
      ops: doc.entries().length ? [{ op: 'write', path: ini.path, content: doc.toString() }] : [{ op: 'trash', path: ini.path }],
    };
  }
  return finding;
}
