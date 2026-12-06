// Vue de borne enregistrée dans la table avec un champ de vision démesuré (Stargate, 06/12/2026).
//
// En cadrage manuel, VPX 10.8.1 dessine la table avec la vue de borne que son .ini donne, à défaut celle que l'auteur a
// enregistrée dans le .vpx. Certaines tables portent une vue de borne héritée d'un autre écran, avec un champ de vision
// de 90 ° (une vue de borne en a 15 à 50) : VPX 10.8.0 (PinUP Popper) l'affichait grande, VPX 10.8.1 l'applique et la
// table se retrouve toute petite au milieu de l'écran. Le cadrage automatique recalcule toute la vue et la montre
// correctement : c'est celui de la borne.
//
// Le constat se fonde sur la vue elle-même (jamais sur le nom d'une table) : cadrage manuel, aucune vue de borne dans le
// .ini de la table, et un champ de vision enregistré dans le .vpx au-delà de ce qu'une vue de borne a jamais eu.

import fs from 'node:fs';
import type { Finding } from './doctor';
import { t } from './i18n';
import { IniDocument } from './ini';
import { originFramingOf, withOriginFraming, withoutOriginFraming, type OriginFramingNote } from './origin-framing';
import type { PlayfieldOrientation } from './sync';
import type { FileOp } from './fileops';
import type { TableEntry } from './tables';
import { isVpxAutofit, isVpxCabinetView } from './vpx';
import { readVpxCabinetFov } from './vpxinfo';
import { findTableIni } from './vpx-settings';

/** Au-delà, ce n'est plus une vue de borne (elles vont de 15 à 50 °, 60 ° étant déjà un très grand angle). */
export const CABINET_FOV_MAX = 60;

/**
 * Le champ de vision que VPX appliquerait à cette table en cadrage manuel d'après sa vue enregistrée, s'il dépasse
 * CABINET_FOV_MAX ; undefined : le .ini fixe sa propre vue (champ de vision, ou un autre mode de vue que celle de borne
 * classique), ou le champ de vision est celui d'une vraie vue de borne.
 */
export function wideCabinetFov(ini: IniDocument, embedded: number | undefined): number | undefined {
  if (embedded === undefined || !(embedded > CABINET_FOV_MAX)) return undefined;
  const own = (key: string) => ini.get('TableOverride', key)?.trim() ?? '';
  if (own('ViewCabFOV') !== '') return undefined;
  const mode = own('ViewCabMode');
  if (mode !== '' && Number(mode) !== 0) return undefined;
  return embedded;
}

/**
 * La table est jouée en cadrage manuel avec une vue de borne enregistrée dans le .vpx à champ de vision démesuré :
 * réparée avant chaque partie par le cadrage de la borne (PUP_PLAY_REPAIRS), le cadrage d'origine noté retiré avec elle.
 * undefined : rien à réparer, ou sens de la partie inconnu.
 */
export function wideCabinetViewFinding(entry: TableEntry, orientation: PlayfieldOrientation | undefined): Finding | undefined {
  if (!orientation) return undefined;
  const ini = findTableIni(entry.file);
  if (!ini.exists) return undefined;
  const text = fs.readFileSync(ini.path, 'utf8');
  const doc = IniDocument.parse(text);
  const raw = doc.get('Player', 'CabinetAutofitMode')?.trim() ?? '';
  // Une valeur absente est le mode manuel de VPX, mais c'est aussi « pas de choix » : seule une valeur écrite compte.
  if (raw === '' || isVpxAutofit(raw)) return undefined;
  const global = IniDocument.parse(orientation.globalIni);
  if (!isVpxCabinetView(doc.get('Player', 'BGSet')?.trim() || global.get('Player', 'BGSet'))) return undefined;
  const fov = wideCabinetFov(doc, readVpxCabinetFov(entry.file));
  if (fov === undefined) return undefined;

  const found = originFramingOf(entry.info);
  const note: OriginFramingNote = found ?? { from: '', mode: 'manual', shape: 'landscape', keys: [] };
  const ops: FileOp[] = [{ op: 'write', path: ini.path, content: withoutOriginFraming(text, note, orientation.globalIni) }];
  if (found) ops.push({ op: 'write', path: entry.infoFile, content: JSON.stringify(withOriginFraming(entry.info, undefined), null, 2) + '\n' });
  return {
    code: 'cabinetViewWide',
    severity: 'warning',
    title: t('Vue de borne démesurée'),
    detail: t(
      'La vue de borne enregistrée dans cette table a un champ de vision de {fov} ° (une vue de borne en a 15 à 50) : VPX 10.8.1 la dessine toute petite au milieu de l’écran. Elle passe au cadrage de la borne, qui la montre à la bonne taille. « Régler l’affichage en partie » dans la fiche permet de la retoucher.',
      { fov: String(Math.round(fov)) },
    ),
    fix: { label: t('Passer cette table au cadrage de la borne'), ops },
  };
}
