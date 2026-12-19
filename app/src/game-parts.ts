// « Parties du jeu », depuis la fiche d'une table installée : la table, son fronton, sa ROM,
// son PuP-Pack, ses couleurs de DMD, ses sons, sa musique, son point de vue, ses réglages
// propres et ses médias, chacun présent, reçu (à installer), attendu ou absent. En ouvrant
// une partie, ses propositions arrivent d'office de toutes les sources (gameparts.ts,
// partSources) : fichiers de la base VPS, fichiers déjà téléchargés, VPForums et VPUniverse
// (recherche par titre dans les catégories de la partie), en galerie ; « Chercher sur le
// web… » est toujours là (navigateur intégré, recherche libre préremplie). Chaque partie se
// réaffecte aussi à une autre table ou se retire. Tout ajout passe par le plan d'ajout,
// ciblé sur cette table (PlanOptions.target) : rien n'est écrit avant « Installer ». Le jeu
// VPS est celui que la table désigne (tableGame), même si son .info ne le dit pas ; s'il
// n'est pas sûr, il se choisit ici, et tout marche aussi sans lui (recherche par titre).
// Cœur : packages/core/src/gameparts.ts, acquisition.ts (liste d'attente).

// Index de recherche (18/12/2026) : `opens: false` marque un écran par donnée (une table, un fichier, un téléchargement, un créateur…), de geste ou de confirmation : rien à y chercher (system-index.ts).
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  applyOps,
  CONTENT_LABELS,
  contentSummaryText,
  emptySources,
  expectedPackNames,
  formatDay,
  formatSize,
  fpPackState,
  fpPackText,
  GAME_PARTS,
  installedParts,
  isScriptPatchFile,
  linkHost,
  liveLinks,
  mediaSite,
  mediaUrl,
  MEDIA_SITES,
  NEED_LABELS,
  partFits,
  partFolderPick,
  partLabel,
  partOffers,
  partSources,
  fpTablePages,
  partWebFiles,
  partWebQuery,
  readFpPackFacts,
  PUP_DISABLED_FOLDER,
  PUP_FOLDER,
  searchVps,
  siteFileOf,
  t,
  tLater,
  tableContents,
  tn,
  trashDirFor,
  versionLabel,
  vpsLabel,
  type FileOp,
  type GamePart,
  type InstalledPart,
  type Layout,
  type MediaSiteId,
  type SiteHit,
  formatTransfer,
  type NeedKind,
  type PartOffer,
  type PartWanted,
  type TableEntry,
  type TablePupSwitch,
  type TableGame,
  type VpsDb,
  type VpsGame,
  type VpsTableFile,
  type WaitItem,
} from '@cyberpinball/core';
import { pinupPupVideos } from './fp-pack-launch';
import type { Catalog, WebTarget } from './catalog';
import type { CreatorFit } from './creator-fit-menu';
import type { PickRequest } from './file-picker';
import type { Action, Built, Row, Section, Tone } from './library';
import type { MediaCard, MediaThumb } from './library-medias';
import { allowPreview } from './media-protocol';
import type { MediaSites } from './media-sites';
import type { ScriptResult } from './vbs';
import { onGesture } from './gesture-flash';

export interface GamePartsContext {
  layout(): Layout | undefined;
  tablesDir(): string;
  find(file: string): TableEntry | undefined;
  tables(): TableEntry[];
  /** Script de la table, s'il a déjà été lu (s'il utilise une ROM). */
  script(table: TableEntry): ScriptResult | undefined;
  show(build: () => Built, at?: number, table?: string): void;
  /** Cet écran est-il celui affiché ? */
  isShowing(build: () => Built): boolean;
  /** Lecture du disque d'un écran : faite à son ouverture, gardée pour les touches qui suivent (kept de library.ts). */
  kept<T>(key: string, read: () => T): T;
  cursor(): number;
  sheet(table: TableEntry): void;
  leave(): void;
  task(message: string, work: () => Promise<void> | void): Promise<void>;
  vps(): Promise<VpsDb | undefined>;
  /** Jeu VPS de la table : connu, ou trouvé d'après ce qu'elle dit d'elle-même (tableGame). */
  identify(table: TableEntry): Promise<TableGame>;
  /** Retient le jeu VPS de la table dans son .info (choisi ici). */
  setGame(table: TableEntry, gameId: string): void;
  prompt(heading: string, label: string, value: string, done: (value: string | undefined) => void, lead?: string): void;
  catalog: Catalog;
  /** Les créations du Catalogue des créateurs (creator-fit-menu.ts) : proposées en tête de chaque partie ; absent ou sans index : rien. */
  creations?(): CreatorFit | undefined;
  /** Recherche des sites (VPForums, VPUniverse), dans la session de « Récupérer ». */
  sites?: MediaSites;
  /** Plan d'ajout de ces fichiers, tout destiné à cette table ; `back` : là où revient « Annuler ». */
  install(paths: string[], table: TableEntry, back?: () => void): void;
  pick?(request: Omit<PickRequest, 'done' | 'cancel'>): Promise<string[] | undefined>;
  pupOptions(table: TableEntry): void;
  /** PuP-Pack de la table : actif, désactivé, ce que le changement touche (pupdisabled.ts). */
  pupSwitch(table: TableEntry): PupSwitchView;
  /** Désactive ou réactive le PuP-Pack de la table ; ce qui a été fait, en une phrase. */
  setPup(table: TableEntry, enable: boolean): { ok: boolean; text: string };
  medias(table: TableEntry): void;
  reload(file?: string): void;
}

/** Le PuP-Pack d'une table vu de « Parties du jeu » : le désactiver, le réactiver, et ce que ça touche. */
export interface PupSwitchView {
  sw: TablePupSwitch;
  /** La table ne charge plus aucun pack : elle se joue comme sans pack (tableDisabledPacks). */
  off: boolean;
  /** Pourquoi rien ne peut changer (table sans dossier à elle) ; absent : possible. */
  blocked?: string;
  /** Copies du pack dans le dossier PinUP Player réglé dans VPX ([Plugin.PUP] PUPFolder), que le plugin chargerait encore. */
  global: string[];
  /** .vbs que Cyber Pinball avait adapté pour le pack (interrupteur, lancement, reconnaissance) : remis comme le script de la table. */
  script?: string;
}

type Flash = { text: string; tone: Tone };
type Candidate = Awaited<ReturnType<Catalog['candidates']>>[number];

/** Résultat d'une source pour une partie : en cours, trouvé, ou ce qui l'empêche. */
type SiteFound = { state: 'searching' } | { state: 'waiting'; seconds: number } | { state: 'done'; offers: PartOffer[] } | { state: 'login' } | { state: 'failed'; reason: string };

/** Propositions d'une partie, toutes sources : lancées à l'ouverture, elles arrivent l'une après l'autre. */
interface Proposals {
  key: string;
  downloads?: Candidate[];
  sites: Partial<Record<MediaSiteId, SiteFound>>;
}

/** Extension que VPX attend nommée comme la table : fronton, point de vue, réglages propres. */
const NAMED_LIKE_TABLE: Partial<Record<GamePart, string>> = { b2s: '.directb2s', pov: '.pov', ini: '.ini' };

/** Parties qui sont d'ordinaire un dossier, pas un fichier : le choix d'un dossier y est dit en premier. */
const PART_FOLDERS = new Set<GamePart>(['pup', 'altcolor', 'altsound', 'music']);

/** Propositions montrées au plus par partie (les plus sûres d'abord). */
const MAX_PROPOSALS = 24;

export function createGameParts(ctx: GamePartsContext) {
  let flash: Flash | undefined;
  // Montré à chaque dessin jusqu'au geste suivant, jamais effacé par build() (gesture-flash.ts).
  onGesture(() => (flash = undefined));
  /** Jeu VPS de la table ouverte (connu, trouvé, ou à choisir), lu à l'ouverture. */
  let identified: TableGame = { leads: [] };
  let vpsDb: VpsDb | undefined;
  /** Propositions de la partie ouverte ; l'écran ne se redessine que s'il les montre encore. */
  let proposals: Proposals | undefined;
  /** Écran de la partie affiché : la pré-recherche ne redessine que lui, jamais un autre écran ouvert depuis. */
  let showing: { key: string; build: () => Built } | undefined;
  /** Écran d'où une partie a été ouverte hors de « Parties du jeu » (Point de vue : chercher un POV) ; son retour y mène. */
  let elsewhere: (() => void) | undefined;

  const game =(): VpsGame | undefined => identified.game;
  /**
   * Parties que montre la table : toutes, sauf pour Future Pinball, dont la table tient dans son .fpt : seul le PuP-Pack
   * de PinEvent V2 s'ajoute à côté (fp-pupack.ts).
   */
  const partsFor = (table: TableEntry): readonly GamePart[] => (table.emulator === 'futurepinball' ? GAME_PARTS.filter((p) => p === 'pup') : GAME_PARTS);
  const indexOfPart = (table: TableEntry, part: GamePart): number => partsFor(table).indexOf(part);
  const ownFolder = (table: TableEntry) => !samePathText(table.folder, ctx.tablesDir());
  // Le dossier de la table, parcouru à l'ouverture de l'écran (des milliers de fichiers pour un PuP-Pack), gardé pour les touches qui suivent.
  const partsOf = (table: TableEntry) => ctx.kept(`parties:${table.file}`, () => installedParts(tableContents(table.file, { ownFolder: ownFolder(table), romLibrary: ctx.layout()?.roms })));
  /** Jeu de la liste d'attente pour cette table : celui de la base VPS, sinon son dossier. */
  const gameIdOf = (table: TableEntry) => game()?.id ?? ctx.catalog.localGameId(table.file);
  const target = (table: TableEntry, kind?: NeedKind): WebTarget => ({ gameId: game()?.id, gameLabel: game() ? vpsLabel(game()!) : table.title, kind, table: table.file });
  /** Titre cherché sur les sites et sur le web : celui du jeu VPS, sinon celui de la table. */
  const titleOf = (table: TableEntry) => game()?.name ?? table.title;

  /** Éléments de la liste d'attente pour cette table : récupérés pour elle, ou pour son jeu. */
  function itemsOf(table: TableEntry): WaitItem[] {
    const ids = new Set([gameIdOf(table), ctx.catalog.localGameId(table.file)]);
    return ctx.catalog.waitList().items.filter((i) => i.state !== 'installed' && ((i.table && samePathText(i.table, table.file)) || ids.has(i.gameId)));
  }

  /** Table de Future Pinball : nom de son fichier, d'où se lit la version de la fiche qui porte son PuP-Pack. */
  const fpName = (table: TableEntry): string | undefined => (table.emulator === 'futurepinball' ? path.basename(table.file, path.extname(table.file)) : undefined);
  const webFiles = (part: GamePart, table: TableEntry): VpsTableFile[] => partWebFiles(game(), part, fpName(table));

  const flashSections = (): Section[] => {
    const theirs = ctx.catalog.currentNotice();
    return [flash, theirs].filter((n): n is Flash => Boolean(n)).map((n) => ({ rows: [{ text: n.text, tone: n.tone }] }));
  };

  /** Parties du jeu ; `at` : la partie sur laquelle revenir. */
  function open(table: TableEntry, at = 0, notice?: Flash): void {
    if (notice) flash = notice;
    elsewhere = undefined;
    void ctx.task(t('Parties du jeu…'), async () => {
      vpsDb = await ctx.vps();
      identified = await ctx.identify(table);
      // Un fichier qui arrive (fenêtre « Récupérer ») redessine l'écran, s'il est toujours affiché.
      const view = () => build(table.file);
      ctx.catalog.setRefresh(() => {
        if (ctx.isShowing(view)) ctx.show(view, ctx.cursor(), table.file);
      });
      ctx.show(view, at, table.file);
    });
  }

  function build(file: string): Built {
    const table = ctx.find(file);
    if (!table) return { heading: t('Table introuvable'), sections: [], actions: [{ label: t('Retour au front-end'), run: ctx.leave }], back: ctx.leave };
    const back = () => {
      ctx.catalog.setRefresh(undefined);
      ctx.sheet(table);
    };
    const parts = partsOf(table);
    const items = itemsOf(table);
    const script = ctx.script(table);
    const usesRom = script && !('error' in script) ? script.usesPinmame : undefined;
    const pupOff = ctx.pupSwitch(table).off;
    const actions: Action[] = [];
    const rows: Row[] = partsFor(table).map((part, index) => {
      actions.push({ label: partLabel(part), opens: false as const, run: () => openPart(table, part, index) });
      return { ...partRow(part, parts.get(part), items.find((i) => i.kind === part), usesRom, part === 'pup' && pupOff, table), action: index, pick: true };
    });
    // Table de Future Pinball : ce que son script demande comme PuP-Pack, mis en face de ce qui est rangé.
    const fpPack = table.emulator === 'futurepinball' ? fpPackText(fpPackState(table.folder, ctx.kept(`fp-script:${table.file}`, () => readFpPackFacts(table.file)), { pupVideos: pinupPupVideos() })) : undefined;
    if (fpPack) rows.push({ text: t('Ce que la table demande'), detail: fpPack.text, tone: fpPack.tone });
    const received = items.filter((i) => i.state === 'received');
    if (received.length) {
      actions.push({ label: t('Installer ce qui est reçu'), detail: t('{parts} · voir le plan', { parts: received.map((i) => NEED_LABELS[i.kind]).join(', ') }), tone: 'ok', run: () => ctx.catalog.installGame(received[0]!.gameId) });
    }
    actions.push(ctx.catalog.webAction('parts', { query: partWebQuery(titleOf(table)), target: target(table) }, () => open(table, ctx.cursor())));
    actions.push(gameAction(table));
    actions.push({ label: t('Retour à la fiche'), run: back });
    const present = partsFor(table).filter((p) => parts.has(p)).length;
    return {
      heading: t('Parties du jeu'),
      subheading: [table.title, tn(present, '{n} présente', '{n} présentes'), received.length ? tn(received.length, '{n} reçue, à installer', '{n} reçues, à installer') : undefined].filter(Boolean).join(' · '),
      lead: table.emulator === 'futurepinball'
        ? t('Une table de Future Pinball tient dans son fichier .fpt ; seul son PuP-Pack (PinEvent V2) s’ajoute à côté. Il ne joue ses vidéos que si PinUP Player est installé, facultatif : sans lui la table se joue, sans elles. Rien n’est installé avant le plan.')
        : t('Tout ce qui fait le jeu, partie par partie. Valider sur une partie : ses propositions arrivent de toutes les sources (base des tables, Téléchargements, VPForums, VPUniverse) ; « Chercher sur le web… » reste toujours possible. Rien n’est installé avant le plan.'),
      sections: [...flashSections(), { rows }],
      actions,
      back,
    };
  }

  /** « Jeu : … » : celui que la table désigne, ou à choisir ; Start pour le changer. « VPS » n'est jamais nommé à l'écran (17/11/2026). */
  function gameAction(table: TableEntry): Action {
    const g = game();
    const how = identified.how === 'search' ? t('reconnu d’après la table') : identified.how === 'medias' ? t('celui de ses médias') : t('noté dans la table');
    return {
      label: g ? t('Jeu : {game}', { game: vpsLabel(g) }) : t('Jeu : à choisir'),
      detail: g ? t('{how} · Valider pour le changer', { how }) : identified.leads.length ? tn(identified.leads.length, '{n} jeu possible ; sans lui, la recherche se fait par le titre', '{n} jeux possibles ; sans lui, la recherche se fait par le titre') : t('Aucun jeu trouvé ; la recherche se fait par le titre'),
      tone: g ? undefined : 'warning',
      opens: false as const, run: () => openGame(table),
    };
  }

  /** Ligne d'une partie : présente, désactivée (PuP-Pack), reçue, attendue, inutile ou absente. */
  function partRow(part: GamePart, here: InstalledPart | undefined, item: WaitItem | undefined, usesRom: boolean | undefined, off = false, table?: TableEntry): Row {
    const text = partLabel(part);
    if (here && off) {
      const names = here.entries.filter((e) => e.disabled).map((e) => path.basename(e.rel));
      return { text, detail: [names.join(', '), formatSize(here.size), t('la table se joue sans lui')].filter(Boolean).join(' · '), badges: [t('Désactivé')], tone: 'quiet' };
    }
    if (here) {
      const names = here.entries.map((e) => e.rel);
      const shown = names.length > 2 ? t('{names} et {n} autres', { names: names.slice(0, 2).join(', '), n: names.length - 2 }) : names.join(', ');
      const extra = item?.state === 'received' ? t('nouveau fichier reçu, à installer : {file}', { file: path.basename(item.received!.file) }) : undefined;
      return { text, detail: [shown, formatSize(here.size), extra].filter(Boolean).join(' · '), badges: [t('Présent')], tone: 'ok' };
    }
    if (item?.state === 'received') return { text, detail: t('{file} · reçu le {date}', { file: path.basename(item.received!.file), date: formatDay(Date.parse(item.received!.at)) }), badges: [t('Reçu, à installer')], tone: 'info' };
    const moving = item ? ctx.catalog.transferOf(item.id) : undefined;
    if (moving) return { text, detail: formatTransfer(moving, true), badges: [t('Téléchargement en cours')], tone: 'ok', progress: ctx.catalog.transferBar(moving) };
    if (item) return { text, detail: t('{label} · {site}', { label: item.label, site: linkHost(item.page).label }), badges: [t('Attendu')], tone: 'warning' };
    if (part === 'rom' && usesRom === false) return { text, detail: t('cette table n’utilise pas de ROM'), badges: [t('Inutile')], tone: 'quiet' };
    const web = table ? webFiles(part, table).length : 0;
    return { text, detail: web ? tn(web, 'absent · {n} fichier connu', 'absent · {n} fichiers connus') : t('absent'), tone: 'quiet' };
  }

  // ---------- Le jeu VPS de la table ----------

  function openGame(table: TableEntry): void {
    const back = () => open(table);
    ctx.catalog.setRefresh(undefined);
    ctx.show(
      () => {
        const leads = identified.leads.slice(0, 8);
        const actions: Action[] = leads.map((l) => ({ label: vpsLabel(l.game), detail: l.reasons[0], tone: l.game.id === game()?.id ? 'ok' : undefined, run: () => choose(table, l.game.id) }));
        actions.push({
          label: t('Chercher un titre…'),
          detail: t('Titre cherché : « {query} » · titre en anglais, initiales ou nom de ROM', { query: table.title }),
          run: () =>
            ctx.prompt(t('Quel jeu est-ce ?'), t('Titre du jeu'), table.title, (text) => {
              const found = text && vpsDb ? vpsDb.games.find((g) => g.name.toLowerCase() === text.trim().toLowerCase()) : undefined;
              if (found) return choose(table, found.id);
              if (text?.trim() && vpsDb) identified = { ...identified, leads: searchVps(vpsDb, text, 8).map((c) => ({ game: c.game, score: c.score, reasons: [t('recherche « {query} »', { query: text.trim() })] })) };
              openGame(table);
            }),
        });
        actions.push({ label: t('Retour : parties du jeu'), run: back });
        return {
          heading: t('Quel jeu est-ce ?'),
          subheading: table.title,
          lead: t('Le jeu reconnu donne les fichiers connus de chaque partie et le titre cherché sur les sites. Il est retenu avec la table.'),
          sections: leads.length ? [] : [{ rows: [{ text: t('Aucun jeu connu ne correspond'), detail: t('« Chercher un titre… », ou cherche les parties par le titre de la table.'), tone: 'quiet' }] }],
          actions,
          back,
        };
      },
      Math.max(0, identified.leads.findIndex((l) => l.game.id === game()?.id)),
      table.file,
    );
  }

  function choose(table: TableEntry, gameId: string): void {
    ctx.setGame(table, gameId);
    const fresh = ctx.find(table.file) ?? table;
    open(fresh, 0, { text: t('Jeu retenu : {game}.', { game: vpsLabel(vpsDb!.games.find((g) => g.id === gameId)!) }), tone: 'ok' });
  }

  // ---------- Une partie : ses propositions, de toutes les sources ----------

  function openPart(table: TableEntry, part: GamePart, from: number, at = 0): void {
    const key = `${table.file}|${part}`;
    // PuP-Pack désactivé : rien à chercher ni à retélécharger tant qu'il l'est.
    const off = part === 'pup' && ctx.pupSwitch(table).off;
    if (proposals?.key !== key || off) {
      proposals = off ? { key, sites: {}, downloads: [] } : { key, sites: {} };
      if (!off) void presearch(table, part, proposals);
    }
    ctx.catalog.setRefresh(() => redraw(table, part, from));
    const build = () => buildPart(table.file, part, from);
    showing = { key, build };
    ctx.show(build, at, table.file);
  }

  /** Retour d'une partie ouverte d'ailleurs (Point de vue) : à l'écran d'où l'on est venu. */
  function leaveElsewhere(): void {
    const to = elsewhere;
    elsewhere = undefined;
    ctx.catalog.setRefresh(undefined);
    to?.();
  }

  /**
   * Une partie ouverte depuis un autre écran que « Parties du jeu » (Point de vue : « Chercher un POV en ligne… ») :
   * le jeu est reconnu d'abord, comme à l'ouverture de « Parties du jeu », puis les propositions de toutes les sources ;
   * « Retour » revient à `back`.
   */
  function openPartFrom(table: TableEntry, part: GamePart, back: () => void): void {
    void ctx.task(t('Parties du jeu…'), async () => {
      vpsDb = await ctx.vps();
      identified = await ctx.identify(table);
      elsewhere = back;
      openPart(table, part, indexOfPart(table, part));
    });
  }

  /** Redessine la partie si elle est toujours l'écran affiché (le curseur reste où il est). */
  function redraw(table: TableEntry, part: GamePart, from: number): void {
    if (showing?.key === `${table.file}|${part}` && ctx.isShowing(showing.build)) ctx.show(showing.build, ctx.cursor(), table.file);
  }

  /**
   * Pré-recherche d'une partie, lancée à l'ouverture : les fichiers déjà téléchargés, puis
   * VPForums et VPUniverse (connexion demandée si le site l'exige), chacun redessinant
   * l'écran à son arrivée. Les fichiers de VPS sont déjà là (base en cache).
   */
  async function presearch(table: TableEntry, part: GamePart, p: Proposals): Promise<void> {
    const sources = partSources(part);
    const from = () => indexOfPart(table, part);
    const done = () => {
      if (proposals === p) redraw(table, part, from());
    };
    if (sources.includes('downloads') && part !== 'ini') {
      void ctx.catalog.candidates(part).then((all) => {
        p.downloads = all.filter((c) => partFits(part, c.seen) === 'yes');
        done();
      });
    } else p.downloads = [];
    if (part === 'ini' || !ctx.sites) return;
    // Les aperçus de la base VPS : la tuile d'un fichier qu'elle seule connaît, ou d'une fiche que le site montre sans vignette.
    const images: SiteHit[] = webFiles(part, table).flatMap((f) => (f.imgUrl ? [{ site: 'vpuniverse' as const, id: f.id, url: f.imgUrl, title: f.id, thumb: f.imgUrl }] : []));
    if (images.length) void ctx.sites.stageThumbs(images).then(done);
    for (const site of MEDIA_SITES) {
      if (!sources.includes(site.id)) continue;
      p.sites[site.id] = { state: 'searching' };
      void (async () => {
        if (site.searchNeedsLogin && !(await ctx.sites!.state(site.id)).connected) {
          p.sites[site.id] = { state: 'login' };
          return done();
        }
        const r = await ctx.sites!.searchPart(site.id, titleOf(table), part, (seconds) => {
          p.sites[site.id] = { state: 'waiting', seconds };
          done();
        });
        if (r.kind === 'hits') {
          const offers = partOffers(r.hits.map((h) => ({ ...h, site: site.id })), part, titleOf(table), game(), vpsDb);
          await ctx.sites!.stageThumbs(offers.map((o) => o.hit));
          p.sites[site.id] = { state: 'done', offers };
        } else p.sites[site.id] = r.kind === 'login' ? { state: 'login' } : { state: 'failed', reason: r.reason === 'flood' ? t('attente imposée par le site') : r.reason };
        done();
      })();
    }
  }

  function buildPart(file: string, part: GamePart, from: number): Built {
    const table = ctx.find(file);
    if (!table) return { heading: t('Table introuvable'), sections: [], actions: [{ label: t('Retour au front-end'), run: ctx.leave }], back: ctx.leave };
    const back = elsewhere ? leaveElsewhere : () => open(table, from);
    const here = partsOf(table).get(part);
    const item = itemsOf(table).find((i) => i.kind === part);
    const p = proposals?.key === `${table.file}|${part}` ? proposals : undefined;
    const after = () => openPart(table, part, from, ctx.cursor());
    if (part === 'pup' && here && ctx.pupSwitch(table).off) return buildPupOff(table, here, from);
    const actions: Action[] = [];
    const cards: MediaCard[] = [];
    // D'abord les créations du Catalogue des créateurs qui vont avec cette table (creator-fit.ts), puis ce que trouvent les sources.
    const creations = ctx.creations?.();
    if (creations) {
      for (const c of creations.proposals(creations.subjectOfEntry(table, game()), part, after, creations.installedOf(table))) {
        cards.push({ ...c.card, action: actions.length });
        actions.push(c.action);
      }
    }

    /*
     * Les propositions, une tuile par fichier, toutes dans la même liste : ce que trouvent les
     * sites, puis les fichiers que seule la base VPS connaît, puis ceux d'un autre jeu, puis ce
     * qui est déjà téléchargé. Une fiche que la base VPS connaît aussi (même page du site) ne fait
     * qu'une tuile, avec l'aperçu de la base quand le site n'en donne pas. Avant le 17/11/2026,
     * les fichiers de la base étaient rangés derrière une action à part (« Fichiers de VPS »),
     * et une fiche sans vignette dans les résultats du site restait sans aperçu.
     */
    const g = game();
    const kind = part === 'ini' ? undefined : (part as NeedKind);
    const vpsFiles = kind ? webFiles(part, table) : [];
    // Table de Future Pinball : ces fiches sont celles de la table, dont le PuP-Pack est l'un des fichiers.
    const tablePages = new Set(part === 'pup' && fpName(table) !== undefined ? fpTablePages(g, fpName(table)!) : []);
    const vpsOf = new Map<string, VpsTableFile>();
    for (const f of vpsFiles) {
      for (const link of liveLinks(f)) {
        const where = siteFileOf(link.url);
        if (where && !vpsOf.has(`${where.site}:${where.id}`)) vpsOf.set(`${where.site}:${where.id}`, f);
      }
    }
    const listed = new Set<VpsTableFile>();
    if (kind) {
      const offers = (['vpforums', 'vpuniverse'] as MediaSiteId[]).flatMap((s) => (p?.sites[s]?.state === 'done' ? p.sites[s].offers : []));
      const vpsOnly = () => {
        for (const f of vpsFiles) {
          if (listed.has(f) || cards.length >= MAX_PROPOSALS) continue;
          listed.add(f);
          const link = liveLinks(f)[0]!;
          const where = siteFileOf(link.url);
          const title = tablePages.has(f) ? t('Fiche de la table {version}', { version: versionLabel(f) }) : versionLabel(f) || partLabel(part);
          cards.push({
            action: actions.length,
            title,
            code: where ? mediaSite(where.site).name : linkHost(link.url).label,
            // Le format d'une colorisation (Serum, Pin2DMD) distingue deux fichiers du même jeu.
            tags: fileTags(f),
            facts: [tablePages.has(f) ? t('le PuP-Pack est l’un des fichiers de la fiche : choisis-le à son ouverture') : f.comment?.trim(), f.updatedAt ? formatDay(f.updatedAt) : undefined].filter(Boolean).join(' · '),
            thumb: siteThumb(undefined, partLabel(part), f.imgUrl),
          });
          actions.push({ label: title, key: `vps:${f.id}`, run: () => ctx.catalog.fetchPart({ ...target(table, kind), kind }, { url: link.url, label: title }, after) });
        }
      };
      for (const [i, o] of [...offers.filter((x) => !x.other), ...offers.filter((x) => x.other)].entries()) {
        // Les fichiers que seule la base connaît, juste avant ceux d'un autre jeu.
        if (o.other && !offers[i - 1]?.other) vpsOnly();
        if (cards.length >= MAX_PROPOSALS) break;
        const known = vpsOf.get(`${o.hit.site}:${o.hit.id}`);
        if (known) listed.add(known);
        cards.push({
          action: actions.length,
          title: o.hit.title,
          code: mediaSite(o.hit.site).name,
          flag: o.other ? { label: t('Autre jeu'), tone: 'warning' } : undefined,
          downloads: o.hit.downloads || undefined,
          facts: [o.hit.category?.label, o.hit.author ? t('par {author}', { author: o.hit.author }) : undefined, o.hit.date ? formatDay(Date.parse(o.hit.date)) : undefined].filter(Boolean).join(' · '),
          extra: mediaSite(o.hit.site).wait ? [t('≈ {n} s d’attente imposée par le site', { n: mediaSite(o.hit.site).wait })] : undefined,
          tags: known && fileTags(known),
          thumb: siteThumb(o.hit, partLabel(part), known?.imgUrl),
        });
        actions.push({ label: o.hit.title, key: `${o.hit.site}:${o.hit.id}`, run: () => ctx.catalog.fetchPart({ ...target(table, kind), kind }, { url: o.hit.url, label: o.hit.title }, after) });
      }
      vpsOnly();
    }
    for (const c of p?.downloads ?? []) {
      if (cards.length >= MAX_PROPOSALS) break;
      cards.push({
        action: actions.length,
        title: path.basename(c.file),
        code: t('Téléchargé'),
        state: { label: t('Convient'), tone: 'ok' },
        facts: [c.origin, contentSummaryText(c.seen.summary) ?? (c.seen.content ? CONTENT_LABELS[c.seen.content] : undefined), formatSize(fileSize(c.file))].filter(Boolean).join(' · '),
        thumb: { kind: 'fallback', rotation: 0, text: partLabel(part) },
      });
      actions.push({ label: path.basename(c.file), key: `file:${c.file}`, run: () => ctx.install([c.file], table, after) });
    }

    // Toujours : chercher soi-même sur le web, puis le reste.
    actions.push(ctx.catalog.webAction('parts.part', { query: partWebQuery(titleOf(table), part), target: target(table, kind) }, after));
    for (const site of MEDIA_SITES) {
      if (p?.sites[site.id]?.state === 'login' && ctx.sites) actions.push({ label: t('Se connecter à {site}…', { site: site.name }), detail: t('Le site réserve sa recherche aux membres ; ton mot de passe reste au site'), run: () => void ctx.sites!.signIn(site.id) });
    }
    if (kind) actions.push({ label: t('Tous les fichiers téléchargés…'), detail: t('Ceux qui ne conviennent pas compris'), opens: false as const, run: () => openCandidates(table, kind, from) });
    if (ctx.pick) actions.push({ label: t('Chercher un fichier ou un dossier…'), detail: PART_FOLDERS.has(part) ? t('Un fichier, ou tout un dossier (« Prendre ce dossier entier ») : Téléchargements, clé USB, disques, une autre installation') : t('Téléchargements de Cyber Pinball, clé USB, disques ; un dossier aussi'), run: () => void pickFile(table, part, from) });
    if (item?.state === 'received') actions.push({ label: t('Installer ce qui est reçu'), detail: t('Voir le plan'), tone: 'ok', run: () => ctx.catalog.installGame(item.gameId) });
    if (part === 'pup' && here) actions.push({ label: t('Options du PuP-Pack'), detail: t('Disposition des écrans'), run: () => ctx.pupOptions(table) });
    if (part === 'pup' && here) actions.push(pupSwitchAction(table, from));
    if (part === 'media') actions.push({ label: t('Médias du jeu'), detail: t('Logo, fronton, vidéos, règles : ce que le front-end montre'), run: () => ctx.medias(table) });
    if (here && part !== 'table' && part !== 'media') actions.push({ label: t('Réaffecter à une autre table'), detail: t('Elle quitte cette table pour une autre'), opens: false as const, run: () => openMove(table, part, from) });
    if (here && part !== 'table') actions.push({ label: t('Retirer de la table'), detail: t('Corbeille de Cyber Pinball'), tone: 'error', run: () => confirmRemove(table, part, from) });
    actions.push({ label: elsewhere ? t('Retour') : t('Retour : parties du jeu'), run: back });

    // Avant les tuiles : ce qui concerne cette partie de la table (présente, reçue, attendue), puis
    // une source seulement quand il y a quelque chose à en dire (17/11/2026 : avant, une ligne par
    // source, « VPS », Téléchargements, VPForums, VPUniverse, Web, passait avant le premier résultat).
    const rows: Row[] = [];
    if (here) rows.push({ text: t('Dans la table'), detail: [here.entries.map((e) => (e.dir ? `${e.rel}${path.sep}` : e.rel)).join(' · '), formatSize(here.size)].join(' · '), tone: 'ok' });
    if (item?.received) rows.push({ text: t('Reçu, à installer'), detail: t('{file} · le {date}', { file: path.basename(item.received.file), date: formatDay(Date.parse(item.received.at)) }), tone: 'info' });
    else if (item && ctx.catalog.transferOf(item.id)) {
      const moving = ctx.catalog.transferOf(item.id)!;
      rows.push({ text: t('Téléchargement en cours'), detail: formatTransfer(moving, true), tone: 'ok', progress: ctx.catalog.transferBar(moving) });
    } else if (item) rows.push({ text: t('Attendu'), detail: t('{label} · {site}', { label: item.label, site: linkHost(item.page).label }), tone: 'warning' });
    rows.push(...sourceRows(part, p, table));
    const lead = cards.length
      ? `${tn(cards.length, '{n} proposition', '{n} propositions')} · ${t('Valider ouvre sa page dans « Récupérer » ; le fichier reçu est rangé pour cette table.')}`
      : searchingSites(part, p)
        ? t('Recherche en cours…')
        : t('Aucune proposition pour l’instant : « Chercher sur le web… » pour la trouver toi-même.');
    return {
      heading: partLabel(part),
      subheading: [table.title, here ? t('présent') : item?.received ? t('reçu, à installer') : item ? t('attendu') : t('absent')].join(' · '),
      lead: `${table.emulator === 'futurepinball' && part === 'pup' ? t('Vidéos du PuP-Pack de la table. Un nouveau remplace l’ancien en entier (l’ancien part à la corbeille) ; la version doit être celle que la table demande.') : PART_LEADS[part]()} ${lead}`,
      sections: [...flashSections(), { rows }],
      actions,
      back,
      media: cards.length ? { cards, gallery: true, files: true, aspect: '4 / 3' } : undefined,
    };
  }

  /** Une source encore en recherche : le chapeau le dit plutôt que « aucune proposition ». */
  function searchingSites(part: GamePart, p: Proposals | undefined): boolean {
    const sources = partSources(part);
    if (sources.includes('downloads') && p?.downloads === undefined) return true;
    return Boolean(ctx.sites) && MEDIA_SITES.some((site) => sources.includes(site.id) && (!p?.sites[site.id] || p.sites[site.id]!.state === 'searching' || p.sites[site.id]!.state === 'waiting'));
  }

  /**
   * Les sources, seulement quand il y a quelque chose à en dire : un site qui cherche encore,
   * qui fait attendre ou n'a pas répondu, ou le jeu à choisir. Ce qu'elles ont trouvé se voit
   * aux tuiles ; une connexion à faire est une ligne « Se connecter à … ».
   */
  function sourceRows(part: GamePart, p: Proposals | undefined, table: TableEntry): Row[] {
    const rows: Row[] = [];
    const sources = partSources(part);
    if (sources.includes('vps') && !game()) rows.push({ text: t('Jeu à choisir'), detail: t('Sur l’écran des parties ; d’ici là, les sites cherchent par le titre.'), tone: 'quiet' });
    if (!ctx.sites) return rows;
    for (const site of MEDIA_SITES) {
      if (!sources.includes(site.id)) continue;
      const s = p?.sites[site.id];
      if (!s || s.state === 'searching') rows.push({ text: t('{site} : recherche…', { site: site.name }), tone: 'info' });
      else if (s.state === 'waiting') rows.push({ text: t('{site} : nouvelle recherche dans {n} s', { site: site.name, n: s.seconds }), tone: 'info' });
      else if (s.state === 'failed') rows.push({ text: t('{site} n’a pas répondu ({reason})', { site: site.name, reason: s.reason }), tone: 'warning' });
    }
    // Une source qui a répondu « rien » le dit : elle a été interrogée, ce n'est pas un oubli.
    const sites: Partial<Record<MediaSiteId, number>> = {};
    for (const site of MEDIA_SITES) {
      const s = p?.sites[site.id];
      if (s?.state === 'done') sites[site.id] = s.offers.filter((o) => !o.other).length;
    }
    const none = emptySources(part, { game: Boolean(game()), vpsFiles: webFiles(part, table).length, sites });
    for (const source of none) {
      rows.push({ text: source === 'vps' ? t('Base des tables : aucun fichier connu pour {part}', { part: partLabel(part) }) : t('{site} : rien trouvé pour {part}', { site: mediaSite(source).name, part: partLabel(part) }), tone: 'quiet' });
    }
    return rows;
  }

  /**
   * Vignette d'une proposition : celle du résultat, sinon la capture de sa fiche (VPForums,
   * fiches de la base VPS), sinon l'aperçu de la base VPS (`also`), dès que l'une est reçue.
   * Un fichier que seule la base connaît n'a que ce dernier (pas de résultat de site).
   * Présence et adresse du fichier : lues à l'ouverture de l'écran, gardées pour les touches qui suivent.
   */
  function siteThumb(hit: SiteHit | undefined, text: string, also?: string): MediaThumb {
    const got = hit ? ctx.sites?.hitThumb(hit) : undefined;
    const local = [got?.file, ctx.sites?.thumb(also)].find((f): f is string => Boolean(f) && ctx.kept(`existe:${f}`, () => fs.existsSync(f!)));
    if (!local) return got?.pending ? { kind: 'fallback', rotation: 0, text: t('Aperçu en route…'), pending: true } : { kind: 'fallback', rotation: 0, text };
    const shown = ctx.kept(`adresse:${local}`, () => {
      allowPreview(local);
      return mediaUrl(local);
    });
    return { kind: 'image', url: shown, rotation: 0 };
  }

  /**
   * Un fichier ou un dossier pour cette partie : toutes les parties s'acceptent en dossier (un
   * PuP-Pack, des sons, des couleurs, une musique ne sont pas un fichier). Un dossier qui en
   * contient plusieurs (PUPVideos entier, VPinMAME\altsound) est réduit à celle de la table,
   * d'après ses noms ; sans nom qui convienne, on choisit dans la liste de ses sous-dossiers.
   */
  async function pickFile(table: TableEntry, part: GamePart, from: number): Promise<void> {
    const back = () => openPart(table, part, from);
    const paths = await ctx.pick!({ title: t('{part} : {title}', { part: partLabel(part), title: table.title }), icon: 'inbox', purpose: tLater('Parties du jeu : {part}', { part: { ref: 'part', id: part } }), mode: 'files-or-folder', start: 'cp' });
    if (!paths?.length) return back();
    const dir = paths.length === 1 && isDirectory(paths[0]!) ? paths[0]! : undefined;
    const pick = dir ? partFolderPick(dir, part, wantedOf(table)) : { use: paths };
    if ('choose' in pick) return chooseFolder(table, part, dir!, pick.choose, from);
    ctx.catalog.setRefresh(undefined);
    ctx.install(pick.use, table, back);
  }

  /** Noms sous lesquels la table cherche ses parties : PuP-Packs que chargera le plugin, ROM, titre. */
  function wantedOf(table: TableEntry): PartWanted {
    if (table.emulator === 'futurepinball') {
      const name = readFpPackFacts(table.file)?.folder;
      return { packs: name ? [name] : [], roms: [], title: game()?.name ?? table.title };
    }
    const script = ctx.script(table);
    const facts = script && !('error' in script) ? script : undefined;
    return { packs: expectedPackNames(facts), roms: facts?.roms ?? [], title: game()?.name ?? table.title };
  }

  /** Plusieurs PuP-Packs (ou dossiers) dans celui choisi, aucun au nom de la table : on choisit le sien. */
  function chooseFolder(table: TableEntry, part: GamePart, dir: string, choices: string[], from: number): void {
    const back = () => openPart(table, part, from);
    ctx.catalog.setRefresh(undefined);
    ctx.show(
      () => ({
        heading: t('{part} : lequel ?', { part: partLabel(part) }),
        subheading: [table.title, dir].join(' · '),
        lead: t('Ce dossier en contient plusieurs, et aucun ne porte un nom que la table attend. Valider sur le sien : seul celui-là passe par le plan d’ajout.'),
        sections: [],
        actions: [
          ...choices.map((c): Action => ({ label: path.basename(c), key: `dir:${c}`, run: () => ctx.install([c], table, back) })),
          ctx.catalog.webAction('parts.folder', { query: partWebQuery(titleOf(table), part), target: target(table, part === 'ini' ? undefined : (part as NeedKind)) }, () => chooseFolder(table, part, dir, choices, from)),
          { label: t('Retour : {part}', { part: partLabel(part) }), run: back },
        ],
        back,
      }),
      0,
      table.file,
    );
  }

  /** Fichiers déjà téléchargés pour cette partie : ceux qui conviennent d'abord ; Start ouvre le plan d'ajout à cette table. */
  function openCandidates(table: TableEntry, part: NeedKind, from: number): void {
    void ctx.task(t('Fichiers déjà téléchargés…'), async () => {
      const candidates = await ctx.catalog.candidates(part);
      const back = () => openPart(table, part, from);
      ctx.catalog.setRefresh(undefined);
      ctx.show(
        () => {
          const actions: Action[] = [];
          const row = (c: (typeof candidates)[number]): Row => {
            const action = actions.length;
            actions.push({ label: path.basename(c.file), detail: c.origin, run: () => ctx.install([c.file], table, back) });
            const fit = partFits(part, c.seen);
            return {
              text: path.basename(c.file),
              detail: [c.origin, c.seen.content ? CONTENT_LABELS[c.seen.content] : undefined, formatSize(fileSize(c.file)), t('le {date}', { date: formatDay(c.mtimeMs) })].filter(Boolean).join(' · '),
              badges: [fit === 'yes' ? t('Convient') : fit === 'unknown' ? t('Non vérifié') : t('Ne convient pas')],
              tone: fit === 'yes' ? 'ok' : fit === 'unknown' ? 'info' : 'quiet',
              action,
              pick: true,
            };
          };
          const good = candidates.filter((c) => partFits(part, c.seen) !== 'no');
          const bad = candidates.filter((c) => partFits(part, c.seen) === 'no');
          const sections: Section[] = [];
          if (good.length) sections.push({ title: t('Conviennent'), rows: good.map(row) });
          if (bad.length) sections.push({ title: t('Autres fichiers'), rows: bad.map(row) });
          if (!candidates.length) sections.push({ rows: [{ text: t('Aucun fichier déjà téléchargé'), detail: t('Ni gardé de côté, ni dans downloads\\acquisition, ni dans Téléchargements depuis un mois.'), tone: 'quiet' }] });
          actions.push(ctx.catalog.webAction('parts.candidates', { query: partWebQuery(titleOf(table), part), target: target(table, part) }, back));
          actions.push({ label: t('Retour'), run: back });
          return {
            heading: t('{part} : {title}', { part: partLabel(part), title: table.title }),
            subheading: t('Depuis Téléchargements'),
            lead: t('Ceux qui conviennent d’abord. Valider ouvre le plan d’ajout à cette table : il montre ce qui sera rangé et remplacé, rien n’est écrit avant « Installer ».'),
            sections,
            actions,
            back,
            drop: (paths) => (paths.length ? ctx.install(paths, table, back) : undefined),
          };
        },
        0,
        table.file,
      );
    });
  }

  // ---------- PuP-Pack : le désactiver, le réactiver (pupdisabled.ts) ----------

  /** « Désactiver le PuP-Pack », ou grisée avec sa raison. */
  function pupSwitchAction(table: TableEntry, from: number): Action {
    const view = ctx.pupSwitch(table);
    const label = t('Désactiver le PuP-Pack');
    if (view.blocked || !view.sw.active.length) return { label, detail: view.blocked ?? t('Aucun pack de cette table dans pupvideos'), tone: 'quiet', run: () => undefined };
    return { label, detail: t('La table se joue sans ses vidéos ; réactivable à tout moment'), run: () => confirmPup(table, false, from) };
  }

  /** La partie PuP-Pack d'une table au pack désactivé : l'état et « Réactiver » ; rien n'est cherché. */
  function buildPupOff(table: TableEntry, here: InstalledPart, from: number): Built {
    const view = ctx.pupSwitch(table);
    const back = () => open(table, from);
    const actions: Action[] = [
      view.blocked || !view.sw.disabled.length
        ? { label: t('Réactiver le PuP-Pack'), detail: view.blocked ?? t('Aucun pack désactivé à ce nom'), tone: 'quiet', run: () => undefined }
        : { label: t('Réactiver le PuP-Pack'), detail: t('Ses vidéos reviennent dès la prochaine partie, telles qu’avant'), tone: 'ok', run: () => confirmPup(table, true, from) },
      { label: t('Options du PuP-Pack'), detail: t('PuP-Pack désactivé : réactive-le d’abord'), tone: 'quiet', run: () => undefined },
      { label: t('Retirer de la table'), detail: t('Corbeille de Cyber Pinball'), tone: 'error', run: () => confirmRemove(table, 'pup', from) },
      { label: t('Retour : parties du jeu'), run: back },
    ];
    const rows: Row[] = [
      { text: t('Désactivé'), detail: t('La table se joue sans ses vidéos, comme si le pack n’était pas installé. Rien n’est effacé : « Réactiver le PuP-Pack » le remet tel quel, avec son option.'), tone: 'info' },
      { text: t('Dans la table'), detail: [here.entries.map((e) => `${e.rel}${path.sep}`).join(' · '), formatSize(here.size)].join(' · '), tone: 'quiet' },
      ...view.sw.shared.map((o): Row => ({ text: o.title, detail: t('même dossier : se joue aussi sans ce pack'), tone: 'quiet' })),
    ];
    return {
      heading: partLabel('pup'),
      subheading: [table.title, t('désactivé')].join(' · '),
      lead: t('Le pack est rangé à part, dans « {folder} » : VPX ne le trouve plus, et rien ne le réclame ni ne le retélécharge.', { folder: PUP_DISABLED_FOLDER }),
      sections: [...flashSections(), { rows }],
      actions,
      back,
    };
  }

  /** Avant de désactiver ou de réactiver : les packs, les autres tables du dossier, ce qui resterait chargé. */
  function confirmPup(table: TableEntry, enable: boolean, from: number): void {
    const back = () => openPart(table, 'pup', from);
    ctx.catalog.setRefresh(undefined);
    ctx.show(
      () => {
        const view = ctx.pupSwitch(table);
        const packs = enable ? view.sw.disabled : view.sw.active;
        const here = partsOf(table).get('pup');
        const sizeOf = (pack: string) => here?.entries.find((e) => path.basename(e.rel).toLowerCase() === pack.toLowerCase())?.size;
        const folder = enable ? PUP_DISABLED_FOLDER : PUP_FOLDER;
        const rows: Row[] = packs.map((p) => {
          const size = sizeOf(p);
          return { text: p, detail: [`${folder}${path.sep}${p}`, size !== undefined ? formatSize(size) : undefined].filter(Boolean).join(' · ') };
        });
        if (view.sw.shared.length) {
          const tables = view.sw.shared.map((o) => `« ${o.title} »`).join(', ');
          rows.push({
            text: tn(view.sw.shared.length, 'Une autre table touchée', '{n} autres tables touchées'),
            detail: enable ? t('{tables} : même dossier, même pack ; elles retrouveront aussi ses vidéos.', { tables }) : t('{tables} : même dossier, même pack ; elles se joueront aussi sans lui.', { tables }),
            tone: 'warning',
          });
        }
        if (!enable && view.global.length) {
          rows.push({
            text: t('Copie dans PinUP Player'),
            detail: t('VPX chargera encore {list} (réglage « Dossier PinUP Player » de VPX) : ce pack-là continuera de s’afficher.', { list: view.global.join(', ') }),
            tone: 'warning',
          });
        }
        if (!enable && view.script) rows.push({ text: view.script, detail: t('adapté par Cyber Pinball pour le pack : remis comme le script de la table, sans interrupteur allumé ni lancement du pack'), tone: 'info' });
        const go = enable ? t('Réactiver le PuP-Pack') : t('Désactiver le PuP-Pack');
        return {
          heading: enable ? t('Réactiver le PuP-Pack ?') : t('Désactiver le PuP-Pack ?'),
          subheading: table.title,
          lead: enable
            ? t('Le pack revient dans pupvideos tel qu’il était : mêmes fichiers, même option. Ce que Cyber Pinball avait adapté dans le script pour le lancer est refait, et ses vidéos reviennent dès la prochaine partie.')
            : t('Le pack passe dans « {folder} », à côté, sans rien effacer ni modifier : VPX ne le trouve plus et la table se joue comme s’il n’était pas installé. Rien ne le réclame ni ne le retélécharge ; « Réactiver le PuP-Pack » le remet tel quel.', { folder: PUP_DISABLED_FOLDER }),
          sections: [{ rows }],
          actions: [
            { label: t('Annuler'), tone: 'ok', run: back },
            packs.length && !view.blocked
              ? { label: go, detail: packs.join(', '), tone: enable ? 'ok' : 'warning', run: () => switchPup(table, enable, from) }
              : { label: go, detail: view.blocked ?? t('Plus rien à changer'), tone: 'quiet', run: () => undefined },
          ],
          back,
          variant: 'facts',
        };
      },
      0,
      table.file,
    );
  }

  function switchPup(table: TableEntry, enable: boolean, from: number): void {
    const result = ctx.setPup(table, enable);
    ctx.reload(table.file);
    flash = { text: result.text, tone: result.ok ? 'ok' : 'error' };
    proposals = undefined;
    openPart(ctx.find(table.file) ?? table, 'pup', from);
  }

  // ---------- Réaffecter, retirer ----------

  /** Où ira chaque fichier de la partie dans le dossier d'une autre table (nommé comme elle, s'il le faut). */
  function moveOps(here: InstalledPart, to: TableEntry): FileOp[] {
    const ops: FileOp[] = [];
    const named = NAMED_LIKE_TABLE[here.part];
    for (const e of here.entries) {
      const dest = named && !e.dir ? path.join(to.folder, `${path.basename(to.file).replace(/\.vpx$/i, '')}${named}`) : path.join(to.folder, e.rel);
      if (fs.existsSync(dest)) ops.push({ op: 'trash', path: dest });
      ops.push({ op: 'move', from: e.path, to: dest });
    }
    return ops;
  }

  function openMove(table: TableEntry, part: GamePart, from: number): void {
    const back = () => openPart(table, part, from);
    ctx.catalog.setRefresh(undefined);
    const others = ctx
      .tables()
      .filter((x) => !samePathText(x.folder, table.folder) && ownFolder(x))
      .filter((x, i, all) => all.findIndex((o) => samePathText(o.folder, x.folder)) === i)
      .sort((a, b) => a.title.localeCompare(b.title, 'fr'));
    ctx.show(
      () => {
        const actions: Action[] = others.map((x) => ({ label: x.title, run: () => move(table, part, x, from) }));
        actions.push({ label: t('Annuler'), run: back });
        return {
          heading: t('Réaffecter : {part}', { part: partLabel(part) }),
          subheading: table.title,
          lead: t('La table qui la reçoit : ses fichiers y sont déplacés, ce qu’elle avait à la place part à la corbeille de Cyber Pinball.'),
          sections: [
            {
              rows: others.length
                ? others.map((x, i) => {
                    const has = partsOf(x).get(part);
                    return { text: x.title, detail: has ? t('a déjà : {files} (remplacé)', { files: has.entries.map((e) => e.rel).join(', ') }) : t('n’en a pas'), tone: has ? ('warning' as const) : undefined, action: i, pick: true };
                  })
                : [{ text: t('Aucune autre table dans son propre dossier'), tone: 'quiet' as const }],
            },
          ],
          actions,
          back,
        };
      },
      0,
      table.file,
    );
  }

  function move(table: TableEntry, part: GamePart, to: TableEntry, from: number): void {
    const here = partsOf(table).get(part);
    if (!here) return open(table, from);
    applyOps(moveOps(here, to), { trashDir: trashDirFor(ctx.layout()!.trash, 'Parties du jeu') }); // i18n-ignore : nom de dossier de la corbeille
    ctx.reload(table.file);
    open(table, from, { text: t('{part} réaffecté à {title}.', { part: partLabel(part), title: to.title }), tone: 'ok' });
  }

  function confirmRemove(table: TableEntry, part: GamePart, from: number): void {
    const here = partsOf(table).get(part);
    if (!here) return open(table, from);
    const back = () => openPart(table, part, from);
    ctx.catalog.setRefresh(undefined);
    ctx.show(
      () => ({
        heading: t('Retirer : {part} ?', { part: partLabel(part) }),
        subheading: table.title,
        lead: t('Les fichiers partent à la corbeille de Cyber Pinball : rien n’est effacé. Une ROM de la bibliothèque y reste ; seule la table ne la voit plus.'),
        sections: [{ rows: here.entries.map((e) => ({ text: e.rel, detail: formatSize(e.size) })) }],
        actions: [
          { label: t('Annuler'), tone: 'ok', run: back },
          { label: t('Retirer de la table'), detail: formatSize(here.size), tone: 'error', run: () => remove(table, part, from) },
        ],
        back,
        variant: 'facts',
      }),
      0,
      table.file,
    );
  }

  function remove(table: TableEntry, part: GamePart, from: number): void {
    const here = partsOf(table).get(part);
    if (!here) return open(table, from);
    const ops: FileOp[] = here.entries.map((e) => ({ op: 'trash', path: e.path }));
    // Sans PuP-Pack, le script que Cyber Pinball avait adapté pour l'allumer n'a plus lieu d'être.
    const patch = table.file.replace(/\.vpx$/i, '.vbs');
    if (part === 'pup' && isScriptPatchFile(patch)) ops.push({ op: 'trash', path: patch });
    applyOps(ops, { trashDir: trashDirFor(ctx.layout()!.trash, 'Parties du jeu') }); // i18n-ignore : nom de dossier de la corbeille
    ctx.reload(table.file);
    open(table, from, { text: t('{part} retiré : dans la corbeille de Cyber Pinball.', { part: partLabel(part) }), tone: 'ok' });
  }

  return {
    open,
    /** Une partie de la table, ouverte directement (la fiche, pour le PuP-Pack). */
    openPart: (table: TableEntry, part: GamePart) => openPart(table, part, indexOfPart(table, part)),
    /** Une partie ouverte depuis un autre écran, dont « Retour » revient à `back` (le Point de vue, pour un POV). */
    openPartFrom,
  };
}

/** Ce qu'est chaque partie, en une phrase (tête de son écran). */
const PART_LEADS: Record<GamePart, () => string> = {
  table: () => t('Le fichier .vpx que VPX lance. Une nouvelle version s’ajoute dans le dossier de la table.'),
  b2s: () => t('Le fronton animé (.directb2s), nommé comme la table pour que VPX le charge.'),
  rom: () => t('La ROM que joue PinMAME : rangée dans la bibliothèque, liée dans la table.'),
  pup: () => t('Vidéos sur le fronton et l’afficheur pendant la partie. Un nouveau PuP-Pack remplace l’ancien en entier (l’ancien part à la corbeille).'),
  altcolor: () => t('Le DMD en couleurs : un fichier Serum (.cRZ) ou PIN2DMD (.pal et .vni, ou .pac), propre à une ROM.'),
  altsound: () => t('Sons du jeu remasterisés.'),
  music: () => t('Musique que la table joue pendant la partie.'),
  pov: () => t('Point de vue de la caméra (.pov), nommé comme la table.'),
  topper: () => t('Animation du topper.'),
  ini: () => t('Réglages propres à cette table (.ini nommé comme elle) ; sans eux, ceux de VPX servent.'),
  media: () => t('Logo, fronton, vidéos, règles : ce que montre le front-end. Ils se choisissent dans « Médias du jeu ».'),
};

/** Étiquettes d'un fichier de la base : son format, puis ses particularités. */
function fileTags(f: VpsTableFile): string[] | undefined {
  const tags = [f.type, ...(f.features ?? [])].filter((x): x is string => Boolean(x));
  return tags.length ? tags : undefined;
}

const samePathText = (a: string, b: string) => path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();

function isDirectory(p: string): boolean {
  try {
    return fs.statSync(p).isDirectory();
  } catch {
    return false;
  }
}

function fileSize(file: string): number {
  try {
    return fs.statSync(file).size;
  } catch {
    return 0;
  }
}

export type GameParts = ReturnType<typeof createGameParts>;
