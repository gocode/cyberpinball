// Rubrique « Règles » du livret de la fiche (Prospectus, règles et crédits) : ce que Cyber Pinball trouve
// seul pour expliquer le jeu, dans cet ordre :
//   0. le guide du jeu ou la fiche publiée, dans la langue de l'interface si elle existe (rules-sheets.ts) ;
//      sans aucune fiche, de quoi la demander ;
//   1. les cartes de règles de la table (ses médias GameHelp ; sinon la carte rangée dans le .vpx) ;
//   2. le texte de règles que l'auteur a rangé dans le .vpx ;
//   3. une feuille de règles publique (The Pinball Primer, Pinball Rule Sheets), lue sur la
//      machine du joueur au moment où il en a besoin et gardée en cache (core/tablerules.ts) ;
//   4. une vidéo d'explication que VPS connaît (YouTube, à regarder sur le téléphone) ;
//   5. les commandes de la partie, toujours en dernier, avec ce que chaque source a donné.
// Rien ne bloque la fiche : la recherche part en arrière-plan, le livret se complète à son retour.

import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  authorRuleBlocks,
  b2sCacheDir,
  findRuleSheet,
  guideFor,
  guideUnplaced,
  guideViews,
  looksEnglish,
  mediaUrl,
  resolveMedia,
  paginateRules,
  placeGuide,
  RULE_SITES,
  ruleVideo,
  t,
  type GuideView,
  type Language,
  type PlacedGuide,
  type RuleBlock,
  type RuleSheet,
  type RuleVideo,
  type RulesCredit,
  type SheetPage,
  type SheetRequest,
  sheetBlocks,
  type TableEntry,
  type TableGuide,
  type VpsGame,
  type VpxPlayfield,
} from '@cyberpinball/core';
import { qrRows } from './remote-qr';
import { publishedSheet, sheetRequestFor, type PublishedRuleSheet, type SheetRequests } from './rules-sheets';

/** Où en est une source de règles, pour la dernière page. */
export type RuleSourceState = 'found' | 'none' | 'offline' | 'searching' | 'no-game' | 'no-catalog';

export interface RuleSourceLine {
  label: string;
  detail: string;
  state: RuleSourceState;
}

export type HelpPage =
  | { kind: 'media'; page: SheetPage; source: string }
  | GuideView
  | {
      kind: 'text';
      /** D'où vient le texte, affiché sous la page. */
      source: string;
      url?: string;
      title: string;
      /** Texte en anglais montré dans l'interface française. */
      english: boolean;
      blocks: (RuleBlock & { more?: boolean })[];
      part: number;
      parts: number;
    }
  | { kind: 'video'; source: string; title?: string; authors?: string; url: string; thumb?: string; qr: string[] }
  | { kind: 'request'; title: string; requested: boolean }
  | { kind: 'controls'; keys: [string, string][]; sources: RuleSourceLine[] };

interface Found {
  /** Fichier, taille, date : une table remplacée est recherchée de nouveau. */
  key: string;
  /** Début de la recherche : une recherche faite sans réseau se refait à la fiche suivante, une minute après. */
  at: number;
  running: boolean;
  vpxCard?: string;
  vpxCardDone: boolean;
  author: RuleBlock[];
  authorDone: boolean;
  game: { state: 'searching' | 'found' | 'no-game' | 'no-catalog'; game?: VpsGame };
  sheet: { state: RuleSourceState; sheet?: RuleSheet };
  video: { state: RuleSourceState; video?: RuleVideo; thumb?: string };
  /** Guide du jeu rédigé, placé sur le plateau de cette table, et l'image du plateau. */
  guide?: PlacedGuide;
  guideImage?: string;
  /** Guide du jeu qui ne se place pas sur cette table (un coup sans place, autre recréation) : lu en texte. */
  guideText?: TableGuide;
  /** Fiche publiée (jeu sans guide livré), dans la langue de l'interface ou, à défaut, une autre. */
  fiche?: PublishedRuleSheet;
  /** Pas de fiche, et de quoi en demander une. */
  request?: SheetRequest;
}

export interface TableRulesContext {
  dataDir: string;
  /** Langue de l'interface : un texte anglais est signalé ailleurs qu'en anglais. */
  english: () => boolean;
  /** Langue de l'interface, pour choisir la fiche publiée ; absente : celle que dit `english`. */
  language?: () => Language;
  /** Jeu VPS de la table, sans rien télécharger ; `no-catalog` : la base n'est pas encore là. */
  game(table: TableEntry): Promise<VpsGame | 'no-game' | 'no-catalog'>;
  /** Carte de règles rangée dans le .vpx (fichier du cache des médias). */
  vpxCard(table: TableEntry): string | undefined;
  /** Texte TableRules du .vpx. */
  vpxRules(table: TableEntry): string | undefined;
  /** Plateau de la table : bords et éléments placés (guide du jeu). */
  playfield(table: TableEntry): VpxPlayfield | undefined;
  /** Image du plateau à plat rangée dans le .vpx (fichier du cache des médias). */
  playfieldImage(table: TableEntry): string | undefined;
  /** Vue de la table avec ses objets : le média « Plateau » propre au jeu (vidéo ou image). */
  playfieldView(table: TableEntry): { file: string; video: boolean } | undefined;
  /** Fichier du cache montré pour cette table (contrôle parental, parental-media.ts). */
  ownMedia(table: TableEntry, file: string): void;
  broadcast(): void;
  /** Demandes de fiches ; absent : rien n'est proposé. */
  requests?: SheetRequests;
  fetch?: typeof fetch;
}

/** Pages de texte, au plus : au-delà, la feuille se lit sur son site (adresse sous chaque page). */
const MAX_TEXT_PAGES = 80;

/** Vue de la table pour le guide : son propre média « Plateau », jamais celui par défaut de la borne. */
export function ownPlayfieldView(table: TableEntry, root: string | undefined): { file: string; video: boolean } | undefined {
  const found = resolveMedia(table, root ?? '', 'Playfield');
  if (!found.file || !['vpx-name', 'folder-name', 'vpinfe'].includes(found.source)) return undefined;
  return found.kind === 'video' || found.kind === 'image' ? { file: found.file, video: found.kind === 'video' } : undefined;
}

export function createTableRules(ctx: TableRulesContext) {
  const found = new Map<string, Found>();

  function keyOf(table: TableEntry): string {
    try {
      const st = fs.statSync(table.file);
      return `${table.file.toLowerCase()}|${st.size}|${st.mtimeMs}`;
    } catch {
      return table.file.toLowerCase();
    }
  }

  function stateOf(table: TableEntry): Found | undefined {
    const f = found.get(table.file.toLowerCase());
    return f && f.key === keyOf(table) ? f : undefined;
  }

  /**
   * Lance la recherche des règles de la table, une fois (et de nouveau si la table change) :
   * le .vpx d'abord (carte, texte de l'auteur), puis VPS et la feuille de règles au réseau.
   * `ownCards` : la table a déjà ses cartes, la carte du .vpx n'est pas relue.
   */
  function ensure(table: TableEntry, ownCards: boolean): void {
    const known = stateOf(table);
    if (known && !(known.sheet.state === 'offline' && !known.running && Date.now() - known.at > 60_000)) return;
    const f: Found = {
      key: keyOf(table),
      at: Date.now(),
      running: true,
      vpxCardDone: ownCards,
      author: [],
      authorDone: false,
      game: { state: 'searching' },
      sheet: { state: 'searching' },
      video: { state: 'searching' },
    };
    found.set(table.file.toLowerCase(), f);
    // Après l'affichage de la fiche : la lecture du .vpx prend un instant.
    setTimeout(() => void run(table, f), 60);
  }

  async function run(table: TableEntry, f: Found): Promise<void> {
    try {
      try {
        f.author = authorRuleBlocks(ctx.vpxRules(table));
      } catch {
        f.author = [];
      }
      f.authorDone = true;
      if (!f.vpxCardDone) {
        try {
          f.vpxCard = ctx.vpxCard(table);
        } catch {
          f.vpxCard = undefined;
        }
        f.vpxCardDone = true;
      }
      ctx.broadcast();
      const game = await ctx.game(table).catch(() => 'no-game' as const);
      if (typeof game === 'string') {
        f.game = { state: game };
        f.sheet = { state: game };
        f.video = { state: game };
        return;
      }
      f.game = { state: 'found', game };
      const guide = guideFor(game.id);
      if (guide) {
        let pf: VpxPlayfield | undefined;
        try {
          pf = ctx.playfield(table);
          f.guide = pf ? placeGuide(guide, pf) : undefined;
          if (f.guide) f.guideImage = ctx.playfieldImage(table);
        } catch {
          f.guide = undefined;
        }
        if (!f.guide) {
          f.guideText = guide;
          textOnly(table, guide, pf);
        }
      }
      // La fiche publiée sert aux jeux sans guide livré ; un jeu qui a son guide la consulte aussi, pour
      // savoir s'il reste à demander la fiche (la traduction d'une feuille anglaise qui complète le guide).
      const wanted: Language = ctx.language?.() ?? (ctx.english() ? 'en' : 'fr');
      const published: PublishedRuleSheet = await publishedSheet(ctx.dataDir, game.id, wanted, () => ctx.playfield(table), ctx.fetch).catch(() => ({ status: 'offline' as const }));
      if (!guide) {
        f.fiche = published;
        if (published.placed) {
          f.guide = published.placed;
          f.guideImage = ctx.playfieldImage(table);
        } else if (published.guide && Object.keys(published.guide.shots).length) {
          try {
            textOnly(table, published.guide, ctx.playfield(table));
          } catch {
            // Plateau illisible : la fiche reste montrée en texte, sans la ligne du journal.
          }
        }
      }
      const video = ruleVideo(game);
      f.video = video ? { state: 'found', video } : { state: 'none' };
      ctx.broadcast();
      const sheet = await findRuleSheet(ctx.dataDir, game, { fetch: ctx.fetch });
      f.sheet = sheet.sheet ? { state: 'found', sheet: sheet.sheet } : { state: sheet.status === 'offline' ? 'offline' : 'none' };
      if (ctx.requests && published.status === 'none') {
        // Matière : les règles de l'auteur, puis la feuille trouvée (Pinball Primer comme les autres) ; rien n'est exigé.
        const found = sheet.sheet?.blocks.flatMap((b) => [...(b.heading ? [b.heading] : []), ...b.lines]).join('\n');
        const rules = [ctx.vpxRules(table), found].filter(Boolean).join('\n\n');
        f.request = sheetRequestFor({ game, version: table.version, rules, playfield: () => ctx.playfield(table) });
      }
      if (video) {
        f.video.thumb = await thumbnail(video.youtubeId);
        if (f.video.thumb) ctx.ownMedia(table, f.video.thumb);
      }
    } finally {
      f.running = false;
      ctx.broadcast();
    }
  }

  /** Au journal : pourquoi les numéros de ce guide ne sont pas montrés sur le plateau de cette table. */
  function textOnly(table: TableEntry, guide: TableGuide, pf: VpxPlayfield | undefined): void {
    const missing = pf ? guideUnplaced(guide, pf) : [];
    const why = !pf ? 'plateau illisible' : missing.length ? `sans place : ${missing.map((s) => `${s.n} ${s.name} (${s.el.join(', ')})`).join(' ; ')}` : 'autre recréation de la table'; // i18n-ignore : journal
    console.log(`Guide du jeu « ${guide.id} » en texte seul sur ${path.basename(table.file)} : ${why}.`); // i18n-ignore : journal
  }

  /** Vignette de la vidéo, gardée dans le cache des médias (que le protocole cyber-media sert). */
  async function thumbnail(id: string): Promise<string | undefined> {
    const file = path.join(b2sCacheDir(ctx.dataDir), `regles-video-${id}.jpg`);
    if (fs.existsSync(file)) return file;
    try {
      const response = await (ctx.fetch ?? fetch)(`https://i.ytimg.com/vi/${id}/hqdefault.jpg`, { signal: AbortSignal.timeout(15_000) });
      if (!response.ok) return undefined;
      const data = Buffer.from(await response.arrayBuffer());
      if (data.length < 1000) return undefined;
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, data);
      return file;
    } catch {
      return undefined;
    }
  }

  const siteLabel = (sheet: RuleSheet) => RULE_SITES[sheet.site].name;

  /** Ce que chaque source a donné, pour la page des commandes. */
  function sourceLines(table: TableEntry, ownCards: number): RuleSourceLine[] {
    const f = stateOf(table);
    const wait = (s: RuleSourceState | undefined) => s === 'searching' || s === undefined;
    const reason = (s: RuleSourceState) =>
      s === 'searching'
        ? t('recherche en cours…')
        : s === 'offline'
          ? t('pas de réseau : nouvel essai à la prochaine ouverture')
          : s === 'no-game'
            ? t('jeu non reconnu dans le catalogue VPS')
            : s === 'no-catalog'
              ? t('catalogue VPS pas encore téléchargé')
              : t('aucune pour ce jeu');
    const card: RuleSourceLine = ownCards
      ? { label: t('Cartes de règles'), detail: t('{n} dans les médias du jeu', { n: ownCards }), state: 'found' }
      : !f?.vpxCardDone
        ? { label: t('Cartes de règles'), detail: reason('searching'), state: 'searching' }
        : f.vpxCard
          ? { label: t('Cartes de règles'), detail: t('rangée dans la table'), state: 'found' }
          : { label: t('Cartes de règles'), detail: t('aucune dans la table ni dans ses médias'), state: 'none' };
    const author: RuleSourceLine = !f?.authorDone
      ? { label: t('Texte de l’auteur'), detail: reason('searching'), state: 'searching' }
      : f.author.length
        ? { label: t('Texte de l’auteur'), detail: t('rangé dans la table'), state: 'found' }
        : { label: t('Texte de l’auteur'), detail: t('aucun dans la table'), state: 'none' };
    const sheetState = f?.sheet.state ?? 'searching';
    const sheet: RuleSourceLine = f?.sheet.sheet
      ? { label: t('Feuille de règles'), detail: siteLabel(f.sheet.sheet), state: 'found' }
      : { label: t('Feuille de règles'), detail: reason(sheetState), state: wait(sheetState) ? 'searching' : sheetState };
    const videoState = f?.video.state ?? 'searching';
    const video: RuleSourceLine = f?.video.video
      ? { label: t('Vidéo d’explication'), detail: 'YouTube', state: 'found' } // i18n-ignore : nom propre
      : { label: t('Vidéo d’explication'), detail: reason(videoState), state: wait(videoState) ? 'searching' : videoState };
    // Le guide rédigé n'existe que pour quelques jeux : dit quand il est là, jamais grisé.
    const guide: RuleSourceLine[] =
      f?.fiche?.status === 'found'
        ? [{ label: t('Fiche de règles'), detail: f.fiche.reviewed ? t('rédigée pour Cyber Pinball, relue') : t('rédigée pour Cyber Pinball, pas relue'), state: 'found' }]
        : f?.guide || f?.guideText
          ? [{ label: t('Guide du jeu'), detail: t('rédigé pour Cyber Pinball'), state: 'found' }]
          : [];
    return [...guide, card, author, sheet, video];
  }

  /** Pages de la rubrique Règles, la dernière toujours celle des commandes. */
  function pages(table: TableEntry, own: readonly SheetPage[], keys: [string, string][]): HelpPage[] {
    const f = stateOf(table);
    const image = f?.guideImage && fs.existsSync(f.guideImage) ? mediaUrl(f.guideImage) : undefined;
    const shot = image && f?.guide ? ctx.playfieldView(table) : undefined;
    const vue = shot && { url: mediaUrl(shot.file), video: shot.video };
    // « en français » marque un guide livré lu dans une autre langue ; la fiche publiée dit sa langue sous son titre.
    const out: HelpPage[] = f?.guide ? guideViews(f.guide, { image, vue, french: !f.fiche && ctx.english() }) : [];
    const text = (blocks: RuleBlock[], title: string, source: string, english: boolean, url?: string) => {
      const chunks = paginateRules(blocks).slice(0, MAX_TEXT_PAGES);
      chunks.forEach((chunk, i) => out.push({ kind: 'text', title, source, english, url, blocks: chunk, part: i + 1, parts: chunks.length }));
    };
    if (f?.guideText) text(sheetBlocks(f.guideText), t('Guide du jeu'), f.guideText.source, false);
    const request = f?.request;
    if (request) out.push({ kind: 'request', title: request.name, requested: !!ctx.requests?.requested(request.vps) });
    const fiche = f?.fiche?.guide;
    if (fiche) text(sheetBlocks(fiche), t('Fiche de règles'), fiche.source, false);
    out.push(...own.map((page) => ({ kind: 'media' as const, page, source: t('Carte de règles du jeu') })));
    if (!own.length && f?.vpxCard && fs.existsSync(f.vpxCard)) {
      out.push({ kind: 'media', page: { url: mediaUrl(f.vpxCard), kind: 'image' }, source: t('Carte de règles rangée dans la table par son auteur') });
    }
    if (f?.author.length) text(f.author, t('Règles de l’auteur de la table'), t('Texte rangé dans la table par son auteur'), !ctx.english() && looksEnglish(f.author));
    const sheet = f?.sheet.sheet;
    if (sheet) text(sheet.blocks, sheet.title, siteLabel(sheet), !ctx.english(), sheet.url);
    const video = f?.video.video;
    if (video) {
      out.push({
        kind: 'video',
        source: t('Vidéo d’explication connue du catalogue VPS'),
        title: video.title,
        authors: video.authors?.join(', '),
        url: video.url,
        thumb: f.video.thumb && fs.existsSync(f.video.thumb) ? mediaUrl(f.video.thumb) : undefined,
        qr: qrRows(video.url),
      });
    }
    out.push({ kind: 'controls', keys, sources: sourceLines(table, own.length) });
    return out;
  }

  /** « carte, texte de l'auteur, feuille de règles, vidéo · commandes » : ce que le livret montre. */
  function summary(table: TableEntry, ownCards: number): string {
    const f = stateOf(table);
    const parts: string[] = [];
    if (f?.fiche?.status === 'found') parts.push(t('fiche de règles'));
    else if (f?.guide || f?.guideText) parts.push(t('guide du jeu'));
    if (ownCards || f?.vpxCard) parts.push(t('carte'));
    if (f?.author.length) parts.push(t('texte de l’auteur'));
    if (f?.sheet.sheet) parts.push(siteLabel(f.sheet.sheet));
    if (f?.video.video) parts.push(t('vidéo'));
    if (f?.running) parts.push(t('recherche en cours…'));
    parts.push(t('commandes'));
    return parts.join(', ');
  }

  /**
   * Crédits des règles (page « Crédits » de la table) : d'où vient chaque page déjà trouvée. Le
   * livret n'est pas cherché ici : sans « Prospectus, règles et crédits » ouvert, seul le connu est dit.
   */
  function credits(table: TableEntry, ownCards: number): RulesCredit[] {
    const f = stateOf(table);
    const out: RulesCredit[] = [];
    const fiche = f?.fiche?.placed?.guide ?? f?.fiche?.guide;
    if (fiche) out.push({ kind: 'rules', label: t('Fiche de règles'), text: 'Cyber Pinball', detail: fiche.source });
    else if (f?.guide || f?.guideText) out.push({ kind: 'rules', label: t('Guide du jeu'), text: 'Cyber Pinball', detail: t('rédigé pour la borne, d’après les règles de la machine') });
    if (ownCards) out.push({ kind: 'rules', label: t('Carte des règles'), text: t('Rangée avec les médias de la table') });
    else if (f?.vpxCard) out.push({ kind: 'rules', label: t('Carte des règles'), text: t('L’auteur de la table'), detail: t('rangée dans la table') });
    if (f?.author.length) out.push({ kind: 'rules', label: t('Texte des règles'), text: t('L’auteur de la table'), detail: t('rangé dans la table') });
    const sheet = f?.sheet.sheet;
    if (sheet) out.push({ kind: 'rules', label: t('Feuille de règles'), text: siteLabel(sheet), url: sheet.url });
    const video = f?.video.video;
    if (video) out.push({ kind: 'video', label: t('Vidéo d’explication'), authors: video.authors, text: video.title, detail: video.authors?.length ? video.title : 'YouTube', url: video.url });
    return out;
  }

  /** La demande de fiche proposée pour cette table, pas encore faite. */
  function request(table: TableEntry): SheetRequest | undefined {
    const asked = ctx.english() ? undefined : stateOf(table)?.request;
    return asked && !ctx.requests?.requested(asked.vps) ? asked : undefined;
  }

  /** La fiche publiée de cette table que le joueur peut signaler ou compléter : jeu, langue et révision lues. */
  function remarkTarget(table: TableEntry): { vps: string; lang: Language; rev: number } | undefined {
    const fiche = stateOf(table)?.fiche;
    const vps = fiche?.status === 'found' ? fiche.guide?.vps?.[0] ?? fiche.placed?.guide.vps?.[0] : undefined;
    return vps && fiche?.lang && fiche.rev ? { vps, lang: fiche.lang, rev: fiche.rev } : undefined;
  }

  /** La recherche lancée par `ensure` court encore. */
  const searching = (table: TableEntry) => stateOf(table)?.running ?? false;

  return { ensure, pages, searching, summary, sourceLines, credits, request, remarkTarget };
}

export type TableRules = ReturnType<typeof createTableRules>;
