// Canal entre Cyber Pinball et les scripts VBS qu'il retouche dans VPX (controller.vbs, core.vbs, scripts de table).
//
// Constat du 19/12/2026 (The Matrix, VPX 10.9.0-7328 sur la borne) : VPX 10.9 remplace l'interpréteur VBScript de
// Windows par libwinevbs, dont l'objet Environment du shell Windows n'est pas implémenté (journal : « Environment.Item
// get(L"CYBERPINBALL_DOF_TAP") is not implemented »). Les retouches qui lisaient leur fichier d'écoute dans une
// variable d'environnement restaient muettes : aucune LED, et la boîte « ajouter une bille » ouverte. Scripting.
// FileSystemObject, lui, est le vrai (scrrun de Wine) : FileExists, OpenTextFile (lecture, ajout) y fonctionnent.
//
// Le canal est donc un fichier repère, à un chemin que la retouche porte en clair (le même sous VPX 10.8 et 10.9) :
// - Cyber Pinball l'écrit au lancement d'une partie (il contient le chemin du fichier de la partie) et le retire à la
//   fin (closeCanal) ;
// - la retouche le lit, puis vérifie que le fichier de la partie existe : un repère resté après un arrêt brutal ne
//   fait rien, VPX lancé à la main non plus (rien n'est créé ni écrit hors d'une partie de Cyber Pinball) ;
// - aucune erreur n'est jamais levée (les Sub qui l'emploient sont sous On Error Resume Next).
// Nulle part ailleurs qu'ici un script injecté ne doit lire une variable d'environnement ni appeler le shell Windows (WScript, Shell)
// (test canal-vbs.test.ts). Ni garder un fichier ouvert entre deux événements : voir canalAppendLines.

import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

export type CanalName = 'dof' | 'addball';

/** Dossier des repères. CYBERPINBALL_CANAL_DIR : les essais, pour ne pas toucher aux repères d'une vraie partie. */
export function canalDir(): string {
  return process.env.CYBERPINBALL_CANAL_DIR || path.join(os.tmpdir(), 'cyberpinball-canal');
}

/** Chemin du repère d'un canal : celui que les retouches portent. */
export function canalPointer(name: CanalName): string {
  return path.join(canalDir(), `${name}.ptr`);
}

/** Une chaîne VBS : guillemets doublés, caractères hors ASCII écrits en ChrW (le script est lu en ANSI par VPX). */
export function vbsString(value: string): string {
  const parts: string[] = [];
  let text = '';
  for (const ch of value) {
    const code = ch.codePointAt(0)!;
    if (code >= 0x20 && code < 0x7f) text += ch === '"' ? '""' : ch;
    else {
      if (text) parts.push(`"${text}"`);
      text = '';
      // Un caractère hors du plan de base se découpe en deux unités UTF-16, comme ChrW l'attend.
      for (let i = 0; i < ch.length; i++) parts.push(`ChrW(${ch.charCodeAt(i)})`);
    }
  }
  if (text || !parts.length) parts.push(`"${text}"`);
  return parts.join(' & ');
}

/**
 * Lignes VBS (dans une Sub sous On Error Resume Next) qui rangent dans `variable` le fichier de la partie en cours, ou
 * "" hors d'une partie de Cyber Pinball. Réserve les noms CyberPinball_Fso et CyberPinball_Ptr dans la procédure.
 */
export function canalReadLines(name: CanalName, variable: string, indent: string): string[] {
  const ptr = vbsString(canalPointer(name));
  return [
    `${indent}Dim CyberPinball_Fso, CyberPinball_Ptr : ${variable} = ""`,
    `${indent}Set CyberPinball_Fso = CreateObject("Scripting.FileSystemObject")`,
    `${indent}If CyberPinball_Fso.FileExists(${ptr}) Then Set CyberPinball_Ptr = CyberPinball_Fso.OpenTextFile(${ptr}, 1, False) : ${variable} = CyberPinball_Ptr.ReadLine : CyberPinball_Ptr.Close`,
    `${indent}Err.Clear`,
    `${indent}If ${variable} <> "" Then If Not CyberPinball_Fso.FileExists(${variable}) Then ${variable} = ""`,
  ];
}

/**
 * Lignes VBS (dans une Sub sous On Error Resume Next, une seule fois par Sub) qui ajoutent au fichier de la partie les
 * lignes en attente (`pending`, chacune finie par vbCrLf), puis le referment aussitôt.
 *
 * Constat du 19/12/2026 (The Matrix et Medieval Madness, VPX 10.9.0-7328) : le scrrun de libwinevbs ouvre ses
 * fichiers SANS PARTAGE (CreateFileW, dwShareMode 0, wine/dlls/scrrun/filesystem.c). Une écoute qui gardait son
 * fichier ouvert toute la partie y écrivait bien, mais Cyber Pinball ne pouvait plus le lire : 0 octet vu pendant la
 * partie, aucune LED, et les cinq événements de Matrix arrivés d'un coup à la fermeture de VPX. Sous VPX 10.8
 * (scrrun de Windows, fichier partagé) tout passait. Donc jamais de fichier tenu ouvert entre deux événements :
 * ouvrir, ajouter, fermer. Si Cyber Pinball lit le fichier à cet instant (ouverture refusée), les lignes restent en
 * attente et partent avec l'événement suivant. Ouvert sans le créer (`8, False`) : Cyber Pinball crée le fichier,
 * et un fichier retiré en fin de partie n'est jamais recréé.
 */
export function canalAppendLines(fso: string, file: string, pending: string, indent: string): string[] {
  return [
    `${indent}Err.Clear`,
    `${indent}Dim CyberPinball_Out : Set CyberPinball_Out = ${fso}.OpenTextFile(${file}, 8, False)`,
    `${indent}If Err.Number = 0 Then CyberPinball_Out.Write ${pending} : If Err.Number = 0 Then ${pending} = ""`,
    `${indent}CyberPinball_Out.Close : Set CyberPinball_Out = Nothing`,
    // Fichier refusé longtemps (lecteur figé) : l'attente ne grossit pas sans fin.
    `${indent}If Len(${pending}) > 20000 Then ${pending} = ""`,
    `${indent}Err.Clear`,
  ];
}

/**
 * Ce que la retouche porte en clair : à rechercher dans un script pour savoir s'il est au canal actuel. « v2 » :
 * l'écriture ouverte et refermée à chaque événement (canalAppendLines) ; une retouche plus ancienne est refaite.
 */
export function canalTag(name: CanalName): string {
  return `canal v2 ${canalPointer(name)}`;
}

/** Ouvre le canal : le repère désigne `target`, que Cyber Pinball a déjà créé. */
export function openCanal(name: CanalName, target: string): void {
  fs.mkdirSync(canalDir(), { recursive: true });
  fs.writeFileSync(canalPointer(name), `${target}\r\n`, 'latin1');
}

/** Ferme le canal si le repère désigne encore `target` (une partie lancée entre-temps garde le sien). */
export function closeCanal(name: CanalName, target: string): void {
  try {
    const pointer = canalPointer(name);
    if (fs.readFileSync(pointer, 'latin1').trim() === target) fs.rmSync(pointer, { force: true });
  } catch {
    // Pas de repère : rien à fermer.
  }
}
