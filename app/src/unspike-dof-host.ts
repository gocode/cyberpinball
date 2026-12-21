// Un seul DOF par partie d'une table UnSpike : celui de Cyber Pinball. UnSpike 1.2 et plus sait héberger lui-même
// le DOF des jouets de la borne (unspike-dof.exe, option « Cabinet toys (DOF) » de sa Config, `[dof] Enable` de
// config\launcher.ini). Les deux ensemble ouvriraient deux fois le même contrôleur, défairaient la mise en sommeil
// du Cabinet.xml et déclencheraient un faux « partie sans DOF » : Cyber Pinball garde donc cette option éteinte
// avant chaque partie (UnSpike la lit au lancement ; éteinte, `Controller.PadDOFInit` répond Faux et le script
// de la table renvoie ses appels DOF à B2S/VPX, comme avec 1.1).

import * as fs from 'node:fs';
import * as path from 'node:path';

import { writeFileAtomic } from '@cyberpinball/core';

export interface SpikeDofHold {
  /** `deja` : déjà éteint ; `ecrit` : éteint par Cyber Pinball ; `impossible` : fichier illisible ou non écrivable. */
  outcome: 'deja' | 'ecrit' | 'impossible';
  /** La valeur qu'avait l'option (undefined : absente, UnSpike prend alors son réglage d'origine, qu'on ne suppose pas éteint). */
  was?: string;
}

const OFF = /^(0|false|no|off)$/i;

/** Éteint `[dof] Enable` dans <dossier d'UnSpike>\config\launcher.ini, le reste du fichier intact. */
export function holdSpikeDofOff(root: string): SpikeDofHold {
  const file = path.join(root, 'config', 'launcher.ini');
  let text = '';
  let exists = true;
  try {
    text = fs.readFileSync(file, 'utf8'); // lecture entière : config\launcher.ini, quelques réglages de l'interface
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') return { outcome: 'impossible' };
    exists = false;
  }
  const bom = text.startsWith('﻿') ? '﻿' : '';
  const eol = text.includes('\r\n') || !exists ? '\r\n' : '\n';
  const lines = text.slice(bom.length).split(/\r?\n/);
  let section = '';
  let sectionAt = -1;
  let keyAt = -1;
  let was: string | undefined;
  lines.forEach((line, i) => {
    const head = /^\s*\[([^\]]*)\]\s*$/.exec(line);
    if (head) {
      section = head[1]!.trim().toLowerCase();
      if (section === 'dof' && sectionAt < 0) sectionAt = i;
      return;
    }
    const m = /^(\s*Enable\s*=\s*)(.*?)\s*$/i.exec(line);
    if (section === 'dof' && m && keyAt < 0) {
      keyAt = i;
      was = m[2]!;
    }
  });
  if (was !== undefined && OFF.test(was)) return { outcome: 'deja', was };
  if (keyAt >= 0) {
    const m = /^(\s*Enable\s*=\s*)/i.exec(lines[keyAt]!)!;
    lines[keyAt] = `${m[1]}${/^(true|yes|on)$/i.test(was!) ? 'false' : '0'}`;
  } else if (sectionAt >= 0) {
    lines.splice(sectionAt + 1, 0, 'Enable = 0');
  } else {
    while (lines.length && lines[lines.length - 1] === '') lines.pop();
    lines.push('[dof]', 'Enable = 0', '');
  }
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    writeFileAtomic(file, bom + lines.join(eol));
  } catch {
    return { outcome: 'impossible', ...(was !== undefined ? { was } : {}) };
  }
  return { outcome: 'ecrit', ...(was !== undefined ? { was } : {}) };
}

/** Ligne de journal de l'issue, undefined quand rien ne s'est passé (déjà éteint). */
export function spikeDofHoldLine(root: string, hold: SpikeDofHold): string | undefined {
  if (hold.outcome === 'deja') return undefined;
  const ini = path.join(root, 'config', 'launcher.ini');
  return hold.outcome === 'ecrit'
    ? `UnSpike : DOF d'UnSpike éteint dans ${ini} ([dof] Enable ${hold.was === undefined ? 'absent' : `était ${hold.was}`}) : le DOF de la partie est celui de Cyber Pinball, jamais les deux.` // i18n-ignore : journal
    : `[avertissement] UnSpike : DOF d'UnSpike non éteint (${ini} illisible ou non écrivable) : il pourrait doubler celui de Cyber Pinball.`; // i18n-ignore : journal
}
