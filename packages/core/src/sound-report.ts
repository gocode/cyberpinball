// Le son de la dernière table jouée, joint au rapport de la borne (library.ts, reportAttachments).
//
// Rapports du 09/12/2026 (tables trop fortes, réglages du son sans effet) : le rapport joignait
// VPinballX.ini, mais Cyber Pinball écrit les volumes de VPX dans le .ini de chaque table, qui
// l'emporte sur le réglage commun, et garde ailleurs les volumes au-delà de 100 et ceux des sorties.
// Sans ces fichiers, on ne savait pas quel volume la table jouait vraiment.

import { t } from './i18n';
import { parseOutputVolumes, type OutputVolumeLevels } from './output-volumes';
import { parseRelativeVolumes } from './table-mix';

export interface PlayedTableSound {
  /** Identifiant de la table dans la bibliothèque (clé des fichiers de volumes). */
  id: string;
  title: string;
  /** Texte du .ini de la table (vide ou absent : la table n'en a pas). */
  tableIni?: string;
  /** Texte de volumes-relatifs.json. */
  relativeVolumes?: string;
  /** Texte de volumes-sorties.json. */
  outputVolumes?: string;
}

export interface SoundAttachment {
  name: string;
  text: string;
  about: string;
}

/** Les volumes que Cyber Pinball garde pour une table : volumes voulus au-delà de 100, et volume de chaque sortie par configuration. */
export function tableVolumesText(played: Omit<PlayedTableSound, 'tableIni'>): string {
  const stored = parseRelativeVolumes(played.relativeVolumes);
  const relative = stored.tables[played.id];
  const outputs: Record<string, OutputVolumeLevels> = {};
  for (const [cabinet, tables] of Object.entries(parseOutputVolumes(played.outputVolumes).configurations)) {
    const levels = tables[played.id];
    if (levels) outputs[cabinet] = levels;
  }
  return `${JSON.stringify(
    {
      table: played.title,
      id: played.id,
      // Absents : la table joue à 100 % partout et ses volumes voulus sont ceux de son .ini.
      volumesRelatifs: relative ?? null,
      // Le PuP-Pack et la ROM au-dessus de 141 %, que le gain du .ini (2 au plus) ne dit pas.
      gainsVoulus: stored.gains?.[played.id] ?? null,
      volumesSorties: outputs,
    },
    null,
    1,
  )}\n`;
}

/** Pièces jointes du rapport pour la dernière table jouée : son .ini, s'il existe, et ses volumes gardés par Cyber Pinball. */
export function tableSoundAttachments(played: PlayedTableSound): SoundAttachment[] {
  const out: SoundAttachment[] = [];
  if (played.tableIni?.trim()) out.push({ name: 'table.ini', text: played.tableIni, about: t('les réglages de VPX propres à la dernière table jouée ({title}), dont ses volumes', { title: played.title }) }); // i18n-ignore : nom de fichier
  out.push({ name: 'volumes-table.json', text: tableVolumesText(played), about: t('les volumes gardés par Cyber Pinball pour la dernière table jouée ({title})', { title: played.title }) }); // i18n-ignore : nom de fichier
  return out;
}
