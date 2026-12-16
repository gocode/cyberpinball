// Relevé automatique des tables pour les fiches de règles (16/12/2026) : en arrière-plan, la borne envoie
// au service, pour chaque table de sa bibliothèque qui n'a pas de fiche publiée, ce que la table dit de ses
// règles (texte TableRules, extraits du script, nom et place des éléments : core/rulesheets.ts, sheet-script.ts).
// Prudent : une demande par table et par empreinte du contenu (rien ne repart si rien n'a changé), quelques
// envois par session et par jour, jamais pendant une partie ni quand quelqu'un navigue, reprise après coupure
// (le fichier garde où on en est), aucun toast ni fenêtre. Coupable dans le Menu système, Ma borne, Santé et sauvegardes, Statistiques d'usage.
// Aucune donnée personnelle : ni chemin, ni nom de joueur, ni image (la construction est celle de la demande
// manuelle, buildSheetRequest).

import * as fs from 'node:fs';
import * as path from 'node:path';
import { findSheetFor, sheetFingerprint, SHEET_TEXT_MIN, writeFileAtomic, type Language, type SheetRequest, type TableEntry, type VpsGame, type VpxPlayfield } from '@cyberpinball/core';
import { sheetRequestFor, type SheetRequests, type SheetSendResult } from './rules-sheets';

export const SURVEY_FILE = 'fiches-releve.json';
/** Envois au plus par session de Cyber Pinball, et par jour. */
export const SURVEY_PER_SESSION = 10;
export const SURVEY_PER_DAY = 40;
/** Tables examinées par passage ; les passages sont espacés. */
export const SURVEY_LOOKED_PER_STEP = 4;
export const SURVEY_STEP_MS = 45_000;
/** Une table déjà publiée ou sans jeu VPS se revérifie rarement. */
export const SURVEY_RECHECK_MS = 14 * 86_400_000;

type Outcome = 'sent' | 'published' | 'nogame' | 'empty' | 'asked' | 'refused';

interface Seen {
  /** Taille et date du fichier : la table n'a pas changé tant qu'elles non plus. */
  sig: string;
  out: Outcome;
  vps?: string;
  at: number;
  /** Version de Cyber Pinball qui a refusé : une version plus récente retente. */
  app?: string;
}

interface SurveyFile {
  off?: boolean;
  seen: Record<string, Seen>;
  /** Empreinte de la dernière demande envoyée, par jeu VPS. */
  sent: Record<string, { h: string; at: number }>;
  /** Envois du jour. */
  day?: { date: string; n: number };
}

export interface SurveyOptions {
  dataDir: string;
  requests: SheetRequests;
  appVersion?: string;
  tables(): TableEntry[];
  /** Le jeu du catalogue VPS de la table ; une chaîne quand il n'y en a pas (rien n'est téléchargé pour cela). */
  game(table: TableEntry): Promise<VpsGame | string>;
  rules(table: TableEntry): string | undefined;
  script(table: TableEntry): string | undefined;
  playfield(table: TableEntry): VpxPlayfield | undefined;
  language(): Language;
  /** Vrai quand la borne est au repos (ni partie, ni chargement, ni quelqu'un qui navigue). */
  idle(): boolean;
  fetch?: typeof fetch;
  now?: () => number;
  log?: (line: string) => void;
  /** Essais : pas de minuterie. */
  timers?: boolean;
  perSession?: number;
  perDay?: number;
}

const sigOf = (file: string): string | undefined => {
  try {
    const st = fs.statSync(file);
    return `${st.size}:${Math.floor(st.mtimeMs)}`;
  } catch {
    return undefined;
  }
};
const dayOf = (now: number) => new Date(now).toISOString().slice(0, 10);

export function createSheetSurvey(opts: SurveyOptions) {
  const file = path.join(opts.dataDir, SURVEY_FILE);
  const now = () => opts.now?.() ?? Date.now();
  const perSession = opts.perSession ?? SURVEY_PER_SESSION;
  const perDay = opts.perDay ?? SURVEY_PER_DAY;
  let sentThisSession = 0;
  let timer: NodeJS.Timeout | undefined;
  let running = false;
  let cursor = 0;
  /** Après un « occupé », « plein » ou « hors ligne » : pas avant. */
  let pausedUntil = 0;

  function read(): SurveyFile {
    try {
      const json = JSON.parse(fs.readFileSync(file, 'utf8')) as Partial<SurveyFile>;
      return { off: json.off === true, seen: json.seen && typeof json.seen === 'object' ? json.seen : {}, sent: json.sent && typeof json.sent === 'object' ? json.sent : {}, day: json.day };
    } catch {
      return { seen: {}, sent: {} };
    }
  }
  function write(data: SurveyFile): void {
    try {
      fs.mkdirSync(opts.dataDir, { recursive: true });
      writeFileAtomic(file, JSON.stringify(data));
    } catch (err) {
      opts.log?.(`fiches : relevé non retenu (${(err as Error).message})`); // i18n-ignore : journal
    }
  }

  /** Examine une table ; rend ce qui s'est passé, ou 'stop' quand il faut arrêter ce passage. */
  async function look(table: TableEntry, data: SurveyFile): Promise<Outcome | 'skip' | 'stop'> {
    const sig = sigOf(table.file);
    if (!sig) return 'skip';
    const before = data.seen[table.file];
    if (before && before.sig === sig) {
      const age = now() - before.at;
      const settled = before.out === 'sent' || before.out === 'empty' || before.out === 'asked';
      if (settled || age < SURVEY_RECHECK_MS) {
        if (!(before.out === 'refused' && before.app !== opts.appVersion)) return 'skip';
      }
    }
    const mark = (out: Outcome, extra: Partial<Seen> = {}): Outcome => {
      data.seen[table.file] = { sig, out, at: now(), ...extra };
      return out;
    };
    const game = await opts.game(table).catch(() => 'no-game');
    if (typeof game === 'string') return mark('nogame');
    // Le joueur l'a déjà demandée à la main : son envoi est complet, le relevé n'y ajoute rien.
    if (opts.requests.requested(game.id)) return mark('asked', { vps: game.id });
    const found = await findSheetFor(opts.dataDir, game.id, opts.language(), { fetch: opts.fetch });
    if (found.status === 'offline') return 'stop';
    if (found.status === 'found') return mark('published', { vps: game.id });
    let request: SheetRequest | undefined;
    try {
      request = sheetRequestFor({ game, version: table.version, rules: opts.rules(table), script: opts.script(table), auto: true, playfield: () => opts.playfield(table) });
    } catch {
      request = undefined;
    }
    // Rien à dire des règles (ni texte d'au moins SHEET_TEXT_MIN, ni extraits de script) : l'envoi ne servirait à rien.
    if (!request || request.text.length < SHEET_TEXT_MIN) return mark('empty', { vps: game.id });
    const h = sheetFingerprint(request);
    if (data.sent[game.id]?.h === h) return mark('sent', { vps: game.id });
    if (sentThisSession >= perSession) return 'stop';
    const today = dayOf(now());
    const done = data.day?.date === today ? data.day.n : 0;
    if (done >= perDay) return 'stop';
    const result: SheetSendResult = await opts.requests.send(request, { quiet: true });
    if (result === 'busy' || result === 'full' || result === 'offline') {
      pausedUntil = now() + 30 * 60_000;
      return 'stop';
    }
    if (result === 'refused') return mark('refused', { vps: game.id, app: opts.appVersion });
    sentThisSession++;
    data.day = { date: today, n: done + 1 };
    data.sent[game.id] = { h, at: now() };
    opts.log?.(`fiches : relevé de ${game.id} envoyé`); // i18n-ignore : journal
    return mark('sent', { vps: game.id });
  }

  /** Un passage : quelques tables à partir de la dernière examinée. Rend le nombre d'envois faits. */
  async function step(): Promise<number> {
    if (running || now() < pausedUntil) return 0;
    const data = read();
    if (data.off || !opts.idle()) return 0;
    running = true;
    const before = sentThisSession;
    try {
      const tables = opts.tables().filter((t) => t.emulator === 'vpx');
      let looked = 0;
      let visited = 0;
      while (visited < tables.length && looked < SURVEY_LOOKED_PER_STEP) {
        const table = tables[cursor % tables.length];
        cursor = (cursor + 1) % tables.length;
        visited++;
        if (!table) break;
        const out = await look(table, data);
        if (out === 'stop') break;
        if (out !== 'skip') looked++;
      }
    } finally {
      write(data);
      running = false;
    }
    return sentThisSession - before;
  }

  return {
    enabled: (): boolean => !read().off,
    setEnabled(on: boolean): void {
      const data = read();
      write({ ...data, off: !on });
      if (!on) stop();
      else start();
    },
    /** Pour les essais : un passage tout de suite. */
    step,
    /** Nombre d'envois de la session. */
    sentCount: () => sentThisSession,
    start,
    stop,
  };

  function start(): void {
    if (timer || opts.timers === false || read().off) return;
    timer = setInterval(() => void step().catch(() => undefined), SURVEY_STEP_MS);
    timer.unref?.();
  }
  function stop(): void {
    if (timer) clearInterval(timer);
    timer = undefined;
  }
}

export type SheetSurvey = ReturnType<typeof createSheetSurvey>;
