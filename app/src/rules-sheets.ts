// Fiches de règles côté borne (core/rulesheets.ts) : la fiche publiée d'un jeu dans la langue de
// l'interface (sinon une autre, sa langue dite), placée sur le plateau de la table quand c'est possible ;
// quand il n'y en a aucune, de quoi la demander, et la mémoire de ce qui a déjà été demandé. Montré par
// le livret des règles (table-rules.ts).

import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  buildSheetRequest,
  findSheetFor,
  placeGuide,
  RELAY_ORIGIN,
  t,
  writeFileAtomic,
  type Language,
  type SheetConfidence,
  type SheetRemark,
  type PlacedGuide,
  type SheetRequest,
  type TableGuide,
  type VpsGame,
  type VpxPlayfield,
} from '@cyberpinball/core';

export interface PublishedRuleSheet {
  /** `offline` : ni réseau ni copie gardée, on ne sait pas. */
  status: 'found' | 'none' | 'offline';
  reviewed?: boolean;
  /** Langue de la fiche trouvée : celle de l'interface, sinon une autre. */
  lang?: Language;
  /** Révision lue : ce que le joueur signale en cas d'erreur. */
  rev?: number;
  /** Placée sur le plateau : le guide numéroté. */
  placed?: PlacedGuide;
  /** Sinon, en texte seul. */
  guide?: TableGuide;
}

/** Le nom d'une langue, dit dans la langue de l'interface ; une langue ajoutée à core/i18n.ts l'exige ici. */
const LANGUAGE_LABELS: Record<Language, () => string> = { fr: () => t('en français'), en: () => t('en anglais') };
/** Une ligne discrète sous la fiche : d'où elle tient ses faits ; rien pour une fiche qui ne le dit pas. */
export function confidenceLabel(confiance: SheetConfidence | undefined): string | undefined {
  switch (confiance) {
    case 'table':
      return t('Faits tirés de la table.');
    case 'public':
      return t('Faits recoupés entre sources publiques.');
    case 'aconfirmer':
      return t('À confirmer : d’après la connaissance du jeu, sans source écrite.');
    default:
      return undefined;
  }
}

export function languageLabel(lang: Language): string {
  return LANGUAGE_LABELS[lang]();
}

/**
 * La fiche publiée du jeu dans la langue de l'interface, sinon dans une autre : sa langue est alors
 * écrite sous son titre, comme « pas relue » tant qu'elle ne l'est pas, sur chacune de ses pages.
 */
export async function publishedSheet(dataDir: string, vps: string, wanted: Language, playfield: () => VpxPlayfield | undefined, get?: typeof fetch): Promise<PublishedRuleSheet> {
  const found = await findSheetFor(dataDir, vps, wanted, { fetch: get });
  if (found.status !== 'found') return { status: found.status };
  const { reviewed } = found.sheet;
  const marks = [...(found.lang === wanted ? [] : [languageLabel(found.lang)]), ...(reviewed ? [] : [t('pas relue')])];
  const line = confidenceLabel(found.sheet.confiance);
  const guide = marks.length || line ? { ...found.sheet.guide, ...(marks.length ? { sub: [found.sheet.guide.sub, ...marks].join(' · ') } : {}), ...(line ? { source: `${found.sheet.guide.source} ${line}` } : {}) } : found.sheet.guide;
  let placed: PlacedGuide | undefined;
  if (Object.keys(guide.shots).length) {
    try {
      const pf = playfield();
      placed = pf ? placeGuide(guide, pf) : undefined;
    } catch {
      placed = undefined;
    }
  }
  return { status: 'found', reviewed, lang: found.lang, rev: found.rev, ...(placed ? { placed } : { guide }) };
}

/**
 * La demande que la borne peut faire pour ce jeu, pour toute table sans fiche publiée (6/12/2026) :
 * le texte de règles de la table et celui de la feuille trouvée (même courts ou absents) l'accompagnent ;
 * rien n'est inventé côté borne.
 */
export function sheetRequestFor(input: { game: VpsGame; version?: string; rules?: string; script?: string; auto?: boolean; playfield: () => VpxPlayfield | undefined }): SheetRequest | undefined {
  const { game } = input;
  const maker = [game.manufacturer, game.year].filter(Boolean).join(' ');
  let playfield: VpxPlayfield | undefined;
  try {
    playfield = input.playfield();
  } catch {
    playfield = undefined;
  }
  const request = buildSheetRequest({ vps: game.id, name: maker ? `${game.name} (${maker})` : game.name, version: input.version, text: input.rules, script: input.script, auto: input.auto, playfield });
  return request;
}

export type SheetSendResult = 'sent' | 'busy' | 'full' | 'offline' | 'refused';

export interface SheetRequestsOptions {
  dataDir: string;
  origin?: string;
  /** Essais : rien ne sort sur le réseau, la demande réussit. */
  simulated?: boolean;
  fetch?: typeof fetch;
  log?: (line: string) => void;
}

export function createSheetRequests(opts: SheetRequestsOptions) {
  const file = path.join(opts.dataDir, 'fiches-demandees.json');

  function memory(): Record<string, number> {
    try {
      const json: unknown = JSON.parse(fs.readFileSync(file, 'utf8'));
      return json && typeof json === 'object' && !Array.isArray(json) ? (json as Record<string, number>) : {};
    } catch {
      return {};
    }
  }

  function remember(vps: string): void {
    try {
      fs.mkdirSync(opts.dataDir, { recursive: true });
      writeFileAtomic(file, JSON.stringify({ ...memory(), [vps]: Date.now() }));
    } catch (err) {
      opts.log?.(`fiches : demande non retenue (${(err as Error).message})`); // i18n-ignore : journal
    }
  }

  return {
    requested: (vps: string): boolean => Object.hasOwn(memory(), vps),
    /** `quiet` : relevé automatique, la demande n'est pas retenue comme « demandée par le joueur ». */
    async send(request: SheetRequest, how: { quiet?: boolean } = {}): Promise<SheetSendResult> {
      if (!opts.simulated) {
        let response: Response;
        try {
          response = await (opts.fetch ?? fetch)(`${opts.origin ?? RELAY_ORIGIN}/api/fiches`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(request),
            signal: AbortSignal.timeout(20_000),
          });
        } catch {
          return 'offline';
        }
        if (response.status === 429) {
          const reason = ((await response.json().catch(() => undefined)) as { erreur?: string } | undefined)?.erreur;
          return reason === 'plein' ? 'full' : 'busy';
        }
        if (!response.ok) return response.status >= 500 ? 'offline' : 'refused';
      }
      if (!how.quiet) remember(request.vps);
      return 'sent';
    },
  };
}

export type SheetRequests = ReturnType<typeof createSheetRequests>;

/**
 * Les remarques des joueurs sur une fiche publiée (erreur, oubli) : envoyées au service des fiches, d'où
 * l'atelier les relit pour réécrire la fiche. Une par fiche et par révision : la révision suivante en
 * accepte une nouvelle. Le texte ne porte aucune donnée personnelle (buildSheetRemark).
 */
export function createSheetRemarks(opts: SheetRequestsOptions) {
  const file = path.join(opts.dataDir, 'fiches-remarques.json');
  const key = (r: Pick<SheetRemark, 'vps' | 'lang' | 'rev'>) => `${r.vps}:${r.lang}:${r.rev}`;
  function memory(): Record<string, number> {
    try {
      const json: unknown = JSON.parse(fs.readFileSync(file, 'utf8'));
      return json && typeof json === 'object' && !Array.isArray(json) ? (json as Record<string, number>) : {};
    } catch {
      return {};
    }
  }
  return {
    sent: (r: Pick<SheetRemark, 'vps' | 'lang' | 'rev'>): boolean => Object.hasOwn(memory(), key(r)),
    async send(remark: SheetRemark): Promise<SheetSendResult> {
      if (!opts.simulated) {
        let response: Response;
        try {
          response = await (opts.fetch ?? fetch)(`${opts.origin ?? RELAY_ORIGIN}/api/fiches/remarque`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(remark),
            signal: AbortSignal.timeout(20_000),
          });
        } catch {
          return 'offline';
        }
        if (response.status === 429) return 'busy';
        if (!response.ok) return response.status >= 500 ? 'offline' : 'refused';
      }
      try {
        fs.mkdirSync(opts.dataDir, { recursive: true });
        writeFileAtomic(file, JSON.stringify({ ...memory(), [key(remark)]: Date.now() }));
      } catch (err) {
        opts.log?.(`fiches : remarque non retenue (${(err as Error).message})`); // i18n-ignore : journal
      }
      return 'sent';
    },
  };
}

export type SheetRemarks = ReturnType<typeof createSheetRemarks>;

/** Ce que le joueur lit quand sa demande n'est pas partie. */
export function sheetSendProblem(result: Exclude<SheetSendResult, 'sent'>): string {
  if (result === 'busy') return t('Trop de demandes d’un coup : réessaie dans quelques minutes.');
  if (result === 'full') return t('La liste des demandes est pleine pour le moment : réessaie plus tard.');
  if (result === 'offline') return t('Le service ne répond pas : vérifie ta connexion, puis réessaie.');
  return t('Le service a refusé la demande : elle partira peut-être avec une version plus récente de Cyber Pinball.');
}
