// Fiches de règles en français côté borne (core/rulesheets.ts) : la fiche publiée d'un jeu, placée sur
// le plateau de la table quand c'est possible ; quand il n'y en a pas, de quoi la demander, et la mémoire
// de ce qui a déjà été demandé. Montré par le livret des règles (table-rules.ts).

import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  buildSheetRequest,
  findPublishedSheet,
  placeGuide,
  RELAY_ORIGIN,
  SHEET_TEXT_MIN,
  t,
  writeFileAtomic,
  type PlacedGuide,
  type SheetRequest,
  type TableGuide,
  type VpsGame,
  type VpxPlayfield,
} from '@cyberpinball/core';

export interface FrenchSheet {
  /** `offline` : ni réseau ni copie gardée, on ne sait pas. */
  status: 'found' | 'none' | 'offline';
  reviewed?: boolean;
  /** Placée sur le plateau : le guide numéroté. */
  placed?: PlacedGuide;
  /** Sinon, en texte seul. */
  guide?: TableGuide;
}

/** La fiche publiée du jeu ; « pas relue » est écrit sous son titre, sur chacune de ses pages. */
export async function frenchSheet(dataDir: string, vps: string, playfield: () => VpxPlayfield | undefined, get?: typeof fetch): Promise<FrenchSheet> {
  const found = await findPublishedSheet(dataDir, vps, { fetch: get });
  if (found.status !== 'found') return { status: found.status };
  const { reviewed } = found.sheet;
  const guide = reviewed ? found.sheet.guide : { ...found.sheet.guide, sub: t('{sub} · pas relue', { sub: found.sheet.guide.sub }) };
  let placed: PlacedGuide | undefined;
  if (Object.keys(guide.shots).length) {
    try {
      const pf = playfield();
      placed = pf ? placeGuide(guide, pf) : undefined;
    } catch {
      placed = undefined;
    }
  }
  return { status: 'found', reviewed, ...(placed ? { placed } : { guide }) };
}

/**
 * La demande que la borne peut faire pour ce jeu : il faut de la matière pour rédiger (le texte de
 * règles de la table, ou à défaut la feuille libre de Pinball Rule Sheets), rien n'étant inventé.
 */
export function sheetRequestFor(input: { game: VpsGame; version?: string; rules?: string; freeSheet: boolean; playfield: () => VpxPlayfield | undefined }): SheetRequest | undefined {
  const { game } = input;
  const maker = [game.manufacturer, game.year].filter(Boolean).join(' ');
  let playfield: VpxPlayfield | undefined;
  try {
    playfield = input.playfield();
  } catch {
    playfield = undefined;
  }
  const request = buildSheetRequest({ vps: game.id, name: maker ? `${game.name} (${maker})` : game.name, version: input.version, text: input.rules, playfield });
  return request && (request.text.length >= SHEET_TEXT_MIN || input.freeSheet) ? request : undefined;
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
    async send(request: SheetRequest): Promise<SheetSendResult> {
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
      remember(request.vps);
      return 'sent';
    },
  };
}

export type SheetRequests = ReturnType<typeof createSheetRequests>;

/** Ce que le joueur lit quand sa demande n'est pas partie. */
export function sheetSendProblem(result: Exclude<SheetSendResult, 'sent'>): string {
  if (result === 'busy') return t('Trop de demandes d’un coup : réessaie dans quelques minutes.');
  if (result === 'full') return t('La liste des demandes est pleine pour le moment : réessaie plus tard.');
  if (result === 'offline') return t('Le service ne répond pas : vérifie ta connexion, puis réessaie.');
  return t('Le service a refusé la demande : elle partira peut-être avec une version plus récente de Cyber Pinball.');
}
