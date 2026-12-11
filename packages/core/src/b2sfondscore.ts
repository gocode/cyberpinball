// Score en double, deuxième cas (brentgl, issue 21, 10/12/2026) : le .directb2s dessine le score sur son
// FOND (<Score Parent="Backglass">, afficheurs à segments des jeux alphanumériques ou rouleaux des
// électromécaniques) et le DMD de VPX l'affiche une deuxième fois, en points.
//
// Pour ces tables, le DMD est masqué par défaut dans la configuration de la borne, une fois : la place
// « masquée » de la table (positions-dmd.json, la même que celle du menu en partie) est posée à la
// zone générale du DMD. Le joueur garde la main : une place déjà enregistrée n'est jamais remplacée, et
// ce qu'il change ensuite (DMD affiché en partie, retour à la place générale) n'est jamais refait.
// Ce que le .info retient (CyberPinball.b2sDmdHide, par configuration) sert à défaire notre choix si le
// .directb2s ne montre plus le score, tant que le joueur n'a pas touché à la place.

import type { B2sScore } from './b2simage';
import type { DmdPlace, DmdPlacesFile } from './dmdplace';
import { dmdPlaceOf, withDmdPlace } from './dmdplace';
import type { ScreenZone } from './model';
import type { TableInfoFile } from './tables';

/** En dessous, les afficheurs montrés sont un compteur de crédits ou de billes, pas le score. */
const SCORE_DIGITS = 12;

/**
 * Le fond du .directb2s affiche lui-même le score : assez de chiffres visibles posés sur « Backglass »,
 * à segments (LED) ou en rouleaux (EM). Un seul joueur à 6 chiffres + crédits ne passe pas : le seuil
 * (4 joueurs de 5 à 7 chiffres) écarte les compteurs de crédits et de billes.
 */
export function backglassShowsScore(scores: B2sScore[]): boolean {
  const shown = scores.filter((s) => s.visible && s.parent.toLowerCase() === 'backglass');
  return shown.reduce((sum, s) => sum + s.digits, 0) >= SCORE_DIGITS;
}

/**
 * Le DMD de VPX répète-t-il le score du fond ? Oui seulement quand le .directb2s n'a pas de FullDMD
 * à lui : avec une image DMD (jeu à vrai DMD ou FullDMD), le DMD porte autre chose que le score
 * (animations, messages) et reste affiché.
 */
export function dmdRepeatsBackglassScore(images: { backglassScore?: boolean; dmd?: unknown }): boolean {
  return Boolean(images.backglassScore) && !images.dmd;
}

/** Ce que le .info retient : la date de la place masquée posée par Cyber Pinball, par configuration. */
function hideRecord(info: TableInfoFile): Record<string, string> {
  const raw = (info.CyberPinball as { b2sDmdHide?: unknown } | undefined)?.b2sDmdHide;
  if (!raw || typeof raw !== 'object') return {};
  return Object.fromEntries(Object.entries(raw as Record<string, unknown>).filter(([, v]) => typeof v === 'string')) as Record<string, string>;
}

export function withHideRecord(info: TableInfoFile, configuration: string, at: string | undefined): TableInfoFile {
  const own = { ...((info.CyberPinball as Record<string, unknown> | undefined) ?? {}) };
  const record = { ...hideRecord(info) };
  if (at) record[configuration] = at;
  else delete record[configuration];
  if (Object.keys(record).length) own.b2sDmdHide = record;
  else delete own.b2sDmdHide;
  const next: TableInfoFile = { ...info };
  if (Object.keys(own).length) next.CyberPinball = own;
  else delete next.CyberPinball;
  return next;
}

export interface DmdAutoHide {
  /** Places à enregistrer ; undefined : inchangées. */
  places?: DmdPlacesFile;
  /** Nouveau .info ; undefined : inchangé. */
  info?: TableInfoFile;
  /** 'hidden' : DMD masqué maintenant ; 'restored' : notre masquage défait ; undefined : rien. */
  state?: 'hidden' | 'restored';
}

/**
 * Décision pure, avant la partie. `spot` : screen = empreinte de l'écran du DMD de la configuration et
 * sa zone générale ; undefined : la configuration n'a pas de DMD, rien à masquer.
 * - jamais de place déjà enregistrée remplacée ;
 * - un choix déjà fait (le .info a une date pour cette configuration) n'est pas refait ;
 * - notre place, toujours intacte, est retirée quand le fond ne montre plus le score.
 */
export function dmdAutoHide(args: {
  repeats: boolean;
  places: DmdPlacesFile;
  info: TableInfoFile;
  configuration: string;
  table: string;
  spot: { screen: string; zone: ScreenZone } | undefined;
  now: string;
}): DmdAutoHide {
  const { places, info, configuration, table } = args;
  const place = dmdPlaceOf(places, configuration, table);
  const ours = hideRecord(info)[configuration];
  if (!args.repeats) {
    if (ours && place?.hidden && place.at === ours) return { places: withDmdPlace(places, configuration, table, undefined), info: withHideRecord(info, configuration, undefined), state: 'restored' };
    if (ours && !(place?.hidden && place.at === ours)) return { info: withHideRecord(info, configuration, undefined) };
    return {};
  }
  if (place || ours || !args.spot) return {};
  const hidden: DmdPlace = { screen: args.spot.screen, zone: args.spot.zone, hidden: true, at: args.now };
  return { places: withDmdPlace(places, configuration, table, hidden), info: withHideRecord(info, configuration, args.now), state: 'hidden' };
}
