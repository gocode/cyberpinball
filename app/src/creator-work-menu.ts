// Les créations du Catalogue des créateurs, à la borne. Côté créateur : décrire une création (textes,
// fichiers choisis sur ce PC, adresse et permission de chacun, aperçus), l'envoyer au contrôle, suivre son
// état, la retirer. Côté invité : la fiche d'une création publiée, et son installation après vérification de
// chaque fichier. Aucun fichier n'est envoyé : seules son empreinte et sa taille, calculées ici.
// Vocabulaire : publier, installer, jamais « partager ».
//
// Sans electron à l'exécution : les tests du cœur chargent ce module avec un service en mémoire.

import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  catalogUrl,
  formatSize,
  guessWorkKind,
  inspectWorkFile,
  needsBrowser,
  PREVIEWED_KINDS,
  readWorkSheet,
  t,
  tLater,
  tn,
  WORK_KINDS,
  WORK_LINKS_MAX,
  WORK_PARTS_MAX,
  WORK_PREVIEWS_MAX,
  WORK_TABLES_MAX,
  writeFileAtomic,
  type CatalogWork,
  type OwnWork,
  type Unpack,
  type WorkKind,
  type WorkPart,
  type WorkProblem,
  type WorkSheet,
  type WorkTarget,
} from '@cyberpinball/core';
import type { CreatorReviews } from './creator-reviews-menu';
import type { CatalogRefusal, CreatorCatalog } from './creator-catalog';
import type { CreatorInstall, PartResult } from './creator-install';
import type { CreatorPreviews } from './creator-previews';
import type { MediaCard, MediaThumb } from './library-medias';
import type { PickRequest } from './file-picker';
import type { Action, Built, PromptOptions, Row, Section } from './library';

export interface InstalledTable {
  file: string;
  title: string;
  vps?: string;
}

export interface CreatorWorkMenuHost {
  library: {
    openCustom(build: () => Built, at?: number): void;
    showing(build: () => Built): boolean;
    openPrompt(heading: string, label: string, value: string, done: (value: string | undefined) => void, lead?: string, options?: PromptOptions): void;
    pick(request: Omit<PickRequest, 'done' | 'cancel'>): Promise<string[] | undefined>;
  };
  catalog: Pick<CreatorCatalog, 'myWorks' | 'deposit' | 'withdraw'>;
  /** Votes et commentaires (creator-reviews-menu.ts). */
  reviews?: CreatorReviews;
  installer: CreatorInstall;
  /** Images des aperçus (creator-previews.ts). */
  previews: Pick<CreatorPreviews, 'thumb'>;
  /** Les tables de ce PC : celle que vise une partie seule. */
  tables(): InstalledTable[];
  /** Le plan d'ajout habituel, les fichiers vérifiés déplacés ; `table` : celle qu'ils complètent. */
  install(files: string[], table: string | undefined, back: () => void): void;
  unpack: Unpack;
  dataDir: string;
  /** Une page dans le navigateur : source à ne pas automatiser, aperçus. */
  openExternal(url: string): void;
  redraw(): void;
}

export const DRAFT_FILE = 'catalogue-brouillon.json';

/** Une partie en cours de description : son fichier est lu, son adresse pas forcément donnée. */
interface DraftPart {
  sorte: WorkKind;
  nom: string;
  taille: number;
  sha256: string;
  url: string;
  permission: WorkPart['permission'];
  apercus: string[];
  /** Lignes du script à regarder : le créateur sait qu'elles seront lues. */
  script?: number;
}

interface Draft {
  titre: string;
  texte: string;
  version: string;
  tables?: WorkTarget[];
  liens?: string[];
  parties: DraftPart[];
}

const empty = (): Draft => ({ titre: '', texte: '', version: '1.0', parties: [] });

type Flash = { text: string; detail?: string; tone: 'ok' | 'error' };

const KIND: Record<WorkKind, () => string> = {
  table: () => t('Table'),
  b2s: () => t('Fronton'),
  pup: () => t('PuP-Pack'),
  altsound: () => t('Son alternatif (AltSound)'),
  altcolor: () => t('Couleurs du DMD'),
  music: () => t('Musiques'),
  topper: () => t('Topper'),
  pov: () => t('Point de vue (POV)'),
  media: () => t('Médias'),
};

const PROBLEM: Record<WorkProblem, () => string> = {
  titre: () => t('Donne un titre à ta création'),
  texte: () => t('Description trop longue'),
  version: () => t('Donne un numéro de version'),
  table: () => t('Choisis les tables compatibles'),
  lien: () => t('Un lien ne convient pas : il doit commencer par https://'),
  parties: () => t('Ajoute au moins un fichier'),
  fichier: () => t('Deux fichiers portent le même nom, ou un nom ne convient pas'),
  adresse: () => t('Chaque fichier a besoin de son adresse de téléchargement, en https'),
  apercu: () => t('Chaque élément visible a besoin d’au moins un aperçu'),
  taille: () => t('Fiche trop longue : raccourcis la description ou les adresses'),
};

const REFUSED_FILE: Record<'executable' | 'rom' | 'illisible', () => string> = {
  executable: () => t('Un programme ou un script Windows n’entre jamais au Catalogue'),
  rom: () => t('Une ROM n’entre jamais au Catalogue'),
  illisible: () => t('Archive illisible : vide, abîmée ou protégée par un mot de passe'),
};

function refusedService(why: CatalogRefusal): string {
  if (why === 'offline') return t('Service du Catalogue injoignable : réessaie dans un moment');
  if (why === 'device') return t('Publie depuis le PC où ton compte a été créé ou retrouvé');
  if (why === 'full') return t('Trop de créations en attente de contrôle : attends la réponse de l’équipe');
  if (why === 'gone') return t('Cette création n’existe plus');
  if (why === 'revoked') return t('Cette clé a été retirée : écris à l’équipe pour en recevoir une autre');
  return t('Demande refusée par le service : recommence dans un moment');
}

const stateBadge = (etat: OwnWork['etat']): string => (etat === 'publiee' ? t('Publiée') : etat === 'refusee' ? t('Refusée') : etat === 'retiree' ? t('Retirée') : t('À contrôler'));

const hostOf = (url: string): string => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
};

export function createCreatorWorkMenu(host: CreatorWorkMenuHost) {
  const { library, catalog, installer } = host;
  const draftFile = path.join(host.dataDir, DRAFT_FILE);
  let flash: Flash | undefined;
  /** Retour à l'accueil de l'invité (creator-catalog-menu.ts). */
  let home: () => void = () => undefined;

  const flashSection = (): Section[] => (flash ? [{ rows: [{ text: flash.text, detail: flash.detail, tone: flash.tone, icon: flash.tone === 'ok' ? 'check' : 'alert' }] }] : []);
  const open = (build: () => Built, at = 0) => library.openCustom(build, at);
  const say = (text: string, tone: Flash['tone'] = 'error', detail?: string) => (flash = { text, tone, detail });

  /** Une attente : rien à y choisir, sauf abandonner quand c'est possible. */
  function waiting(heading: string, text: () => string, cancel?: () => void): () => Built {
    const build = (): Built => ({ heading, icon: 'star', sections: [{ rows: [{ text: text(), icon: 'clock' }] }], actions: [cancel ? { label: t('Abandonner'), icon: 'back', run: cancel } : { label: t('Patiente…'), tone: 'quiet', run: () => undefined }], back: cancel ?? (() => undefined) });
    open(build);
    return build;
  }

  function ask(heading: string, label: string, value: string, done: (typed: string) => void, back: () => void, lead?: string): void {
    library.openPrompt(heading, label, value, (typed) => (typed === undefined ? back() : done(typed.trim())), lead);
  }

  // ---------- Le brouillon ----------

  function loadDraft(): Draft {
    try {
      const d = JSON.parse(fs.readFileSync(draftFile, 'utf8')) as Draft;
      return d && Array.isArray(d.parties) && typeof d.titre === 'string' ? d : empty();
    } catch {
      return empty();
    }
  }

  let draft: Draft = loadDraft();

  function keepDraft(): void {
    try {
      writeFileAtomic(draftFile, `${JSON.stringify(draft, null, 2)}\n`);
    } catch {
      say(t('Brouillon pas enregistré : ne quitte pas Cyber Pinball avant l’envoi'));
    }
  }

  function dropDraft(): void {
    draft = empty();
    fs.rmSync(draftFile, { force: true });
  }

  const sheetOfDraft = () => readWorkSheet({ ...draft, parties: draft.parties.map(({ script, ...p }) => p) });

  const showDraft = (at = 0) => open(buildDraft, at);

  function edit(change: () => void, after: () => void = showDraft): void {
    change();
    flash = undefined;
    keepDraft();
    after();
  }

  const needsTarget = () => draft.parties.length > 0 && !draft.parties.some((p) => p.sorte === 'table');

  function partDetail(p: DraftPart): string {
    const missing = !p.url ? t('Adresse à donner') : !p.apercus.length && PREVIEWED_KINDS.has(p.sorte) ? t('Aperçu à ajouter') : hostOf(p.url);
    return `${KIND[p.sorte]()} · ${formatSize(p.taille)} · ${missing}`;
  }

  function buildDraft(): Built {
    const actions: Action[] = [];
    const parts: Row[] = draft.parties.map((p, i) => {
      actions.push({ label: p.nom, key: `partie-${i}`, run: () => open(() => buildPart(i)) });
      return { text: p.nom, detail: partDetail(p), icon: 'folder' as const, action: i, pick: true, ...(p.script ? { note: { text: t('Script : des lignes seront relues par l’équipe'), sign: '!', tone: 'quiet' as const } } : {}) };
    });
    actions.push(
      ...(draft.parties.length < WORK_PARTS_MAX ? [{ label: t('Ajouter un fichier…'), detail: t('Il reste sur ton PC : seules son empreinte et sa taille partent'), icon: 'plus' as const, run: () => void addFiles() }] : []),
      { label: t('Titre…'), detail: draft.titre || t('À donner'), icon: 'edit', run: () => ask(t('Publier une création'), t('Titre'), draft.titre, (v) => edit(() => (draft.titre = v)), () => showDraft()) },
      { label: t('Description…'), detail: draft.texte || t('Facultative'), icon: 'info', run: () => ask(t('Publier une création'), t('Description'), draft.texte, (v) => edit(() => (draft.texte = v)), () => showDraft()) },
      { label: t('Version…'), detail: draft.version || t('À donner'), icon: 'history', run: () => ask(t('Publier une création'), t('Version'), draft.version, (v) => edit(() => (draft.version = v)), () => showDraft()) },
      ...(needsTarget() ? [{ label: t('Tables compatibles…'), detail: draft.tables?.map((x) => x.titre).join(' · ') || t('À choisir parmi tes tables'), icon: 'tables' as const, run: () => open(() => buildTargets()) }] : []),
      ...((draft.liens?.length ?? 0) < WORK_LINKS_MAX ? [{ label: t('Ajouter un lien…'), detail: t('Vidéo, sujet de forum, ta page'), icon: 'link' as const, run: () => addLink() }] : []),
      ...(draft.liens?.length ? [{ label: t('Retirer le dernier lien'), icon: 'eye-off' as const, run: () => edit(() => draft.liens!.pop()) }] : []),
      { label: t('Envoyer au contrôle'), detail: t('L’équipe vérifie tes fichiers avant de publier'), icon: 'upload', tone: 'ok', sends: true, run: () => send() },
      { label: t('Effacer ce brouillon…'), icon: 'close', run: () => open(buildDrop) },
      { label: t('Retour'), icon: 'back', run: () => home() },
    );
    return {
      heading: t('Publier une création'),
      icon: 'upload',
      subheading: draft.titre || t('Nouvelle création'),
      lead: t('Tes fichiers restent où tu les publies : le Catalogue garde leur adresse et de quoi vérifier qu’ils n’ont pas changé.'),
      sections: [
        ...flashSection(),
        { title: tn(draft.parties.length, '{n} fichier', '{n} fichiers'), rows: parts.length ? parts : [{ text: t('Aucun fichier pour l’instant'), tone: 'quiet' }] },
        ...(draft.liens?.length ? [{ title: t('Liens'), rows: draft.liens.map((url) => ({ text: hostOf(url), detail: url, icon: 'link' as const })) }] : []),
      ],
      actions,
      back: () => home(),
    };
  }

  function buildDrop(): Built {
    return {
      heading: t('Effacer ce brouillon ?'),
      icon: 'close',
      sections: [{ rows: [{ text: t('Ce que tu as saisi est perdu'), detail: t('Tes fichiers ne sont pas touchés'), icon: 'info' }] }],
      actions: [
        { label: t('Garder le brouillon'), icon: 'back', run: () => showDraft() },
        { label: t('Effacer le brouillon'), icon: 'close', run: () => edit(dropDraft, () => home()) },
      ],
      back: () => showDraft(),
    };
  }

  /** Lit les fichiers choisis : empreinte et taille, et ce qui les interdit. */
  async function addFiles(): Promise<void> {
    const picked = await library.pick({ title: t('Publier une création : choisir les fichiers'), icon: 'upload', purpose: tLater('Publier une création'), mode: 'files' });
    if (!picked?.length) return showDraft();
    let name = '';
    const screen = waiting(t('Publier une création'), () => t('Lecture de {file}…', { file: name }));
    const refused: string[] = [];
    let why = '';
    for (const file of picked) {
      if (draft.parties.length >= WORK_PARTS_MAX) break;
      name = path.basename(file);
      host.redraw();
      try {
        const found = await inspectWorkFile(file, host.unpack, path.join(host.dataDir, 'catalogue-recu', 'controle'));
        if (found.refus) {
          refused.push(found.refus.file);
          why = REFUSED_FILE[found.refus.why]();
          continue;
        }
        const part: DraftPart = { sorte: guessWorkKind(name), nom: name, taille: found.taille, sha256: found.sha256, url: '', permission: 'telechargement', apercus: [], ...(found.script.length ? { script: found.script.length } : {}) };
        const at = draft.parties.findIndex((p) => p.nom.toLowerCase() === name.toLowerCase());
        // Le même nom choisi à nouveau : le fichier neuf, l'adresse et les aperçus gardés.
        if (at < 0) draft.parties.push(part);
        else draft.parties[at] = { ...draft.parties[at]!, taille: part.taille, sha256: part.sha256, script: part.script };
        if (!draft.titre && part.sorte === 'table') draft.titre = name.replace(/\.[^.]+$/, '');
      } catch (error) {
        refused.push(name);
        why = (error as Error).message;
      }
    }
    flash = refused.length ? { text: why, detail: refused.join(' · '), tone: 'error' } : undefined;
    keepDraft();
    // Parti ailleurs entre-temps : le brouillon est à jour, l'écran ne revient pas de force.
    if (library.showing(screen)) showDraft();
  }

  function addLink(): void {
    ask(t('Publier une création'), t('Adresse de la page'), '', (typed) => {
      const url = catalogUrl(typed);
      if (url) return edit(() => (draft.liens = [...new Set([...(draft.liens ?? []), url])]));
      say(t('Adresse refusée : elle doit commencer par https://'));
      showDraft();
    }, () => showDraft(), t('Tu peux coller l’adresse copiée.'));
  }

  /** Les tables compatibles : chaque choix s'ajoute ou se retire, plusieurs sont possibles. */
  function buildTargets(): Built {
    const tables = [...host.tables()].sort((a, b) => a.title.localeCompare(b.title));
    const chosen = (title: string) => draft.tables?.some((x) => x.titre === title) ?? false;
    const toggle = (x: InstalledTable, i: number) => {
      const kept = draft.tables ?? [];
      if (chosen(x.title)) draft.tables = kept.filter((c) => c.titre !== x.title);
      else if (kept.length < WORK_TABLES_MAX) draft.tables = [...kept, { titre: x.title, ...(x.vps ? { vps: x.vps } : {}) }];
      flash = undefined;
      keepDraft();
      open(() => buildTargets(), i);
    };
    const count = draft.tables?.length ?? 0;
    return {
      heading: t('Tables compatibles'),
      icon: 'tables',
      subheading: tn(count, '{n} table choisie', '{n} tables choisies'),
      lead: t('Les tables que ta création complète, parmi celles de ce PC.'),
      sections: [{ rows: tables.length ? tables.map((x, i) => ({ text: x.title, icon: chosen(x.title) ? ('check' as const) : ('tables' as const), action: i, pick: true, ...(chosen(x.title) ? { badges: [t('Choisie')] } : {}) })) : [{ text: t('Aucune table sur ce PC'), tone: 'quiet' as const }] }],
      actions: [...tables.map((x, i) => ({ label: x.title, key: `table-${i}`, run: () => toggle(x, i) })), { label: t('Terminé'), icon: 'back' as const, run: () => showDraft() }],
      back: () => showDraft(),
    };
  }

  // ---------- Une partie du brouillon ----------

  function buildPart(i: number): Built {
    const part = draft.parties[i];
    if (!part) return buildDraft();
    const here = () => open(() => buildPart(i));
    const address = (heading: string, label: string, value: string, done: (url: string) => void) =>
      ask(heading, label, value, (typed) => {
        const url = catalogUrl(typed);
        if (url) return edit(() => done(url), here);
        say(t('Adresse refusée : elle doit commencer par https://'));
        here();
      }, here, t('Tu peux coller l’adresse copiée.'));
    return {
      heading: part.nom,
      icon: 'folder',
      subheading: `${KIND[part.sorte]()} · ${formatSize(part.taille)}`,
      sections: [
        ...flashSection(),
        {
          rows: [
            { text: part.url || t('Adresse à donner'), detail: t('Là où tu publies ce fichier'), icon: 'link' },
            { text: part.permission === 'telechargement' ? t('Téléchargement autorisé') : t('Ma page seulement'), detail: part.permission === 'telechargement' ? t('Cyber Pinball peut le télécharger pour le joueur') : t('Le joueur passe par ta page et choisit le fichier reçu'), icon: 'check' },
          ],
        },
      ],
      ...(part.apercus.length ? { media: { cards: part.apercus.map((url, n) => ({ title: t('Aperçu {n}', { n: n + 1 }), thumb: host.previews.thumb(url), facts: hostOf(url) })) } } : {}),
      actions: [
        { label: t('Adresse du fichier…'), icon: 'link', run: () => address(part.nom, t('Adresse du fichier'), part.url, (url) => (part.url = url)) },
        { label: t('Changer de type'), detail: KIND[part.sorte](), icon: 'layers', run: () => edit(() => (part.sorte = WORK_KINDS[(WORK_KINDS.indexOf(part.sorte) + 1) % WORK_KINDS.length]!), here) },
        { label: part.permission === 'telechargement' ? t('Réserver à ma page') : t('Autoriser le téléchargement'), icon: 'lock', run: () => edit(() => (part.permission = part.permission === 'telechargement' ? 'reference' : 'telechargement'), here) },
        ...(part.apercus.length < WORK_PREVIEWS_MAX ? [{ label: t('Ajouter un aperçu…'), detail: t('L’adresse d’une image'), icon: 'image' as const, run: () => address(part.nom, t('Adresse d’une image'), '', (url) => part.apercus.push(url)) }] : []),
        ...(part.apercus.length ? [{ label: t('Retirer le dernier aperçu'), icon: 'eye-off' as const, run: () => edit(() => part.apercus.pop(), here) }] : []),
        { label: t('Retirer ce fichier'), icon: 'close', run: () => edit(() => draft.parties.splice(i, 1)) },
        { label: t('Retour'), icon: 'back', run: () => edit(() => undefined) },
      ],
      back: () => edit(() => undefined),
    };
  }

  function send(): void {
    const read = sheetOfDraft();
    if ('problem' in read) {
      say(PROBLEM[read.problem]());
      return showDraft();
    }
    const screen = waiting(t('Publier une création'), () => t('Envoi de la fiche…'));
    void catalog.deposit(read.sheet).then((r) => {
      if (!r.ok) say(refusedService(r.why));
      else {
        dropDraft();
        say(t('Envoyée : l’équipe la contrôle avant de la publier'), 'ok');
      }
      if (!library.showing(screen)) return;
      if (r.ok) showMine(r.works);
      else showDraft();
    });
  }

  // ---------- Mes créations ----------

  const showMine = (works: OwnWork[], at = 0) => open(() => buildMine(works), at);

  function openMine(): void {
    flash = undefined;
    const screen = waiting(t('Mes créations'), () => t('Lecture de tes créations…'), () => home());
    void catalog.myWorks().then((r) => {
      if (!library.showing(screen)) return;
      if (r.ok) return showMine(r.works);
      say(refusedService(r.why));
      open(() => buildMine([]));
    });
  }

  function buildMine(works: OwnWork[]): Built {
    const listed = works.filter((w) => w.etat !== 'retiree');
    const back = () => home();
    return {
      heading: t('Mes créations'),
      icon: 'star',
      sections: [
        ...flashSection(),
        {
          rows: listed.length
            ? listed.map((w, i) => ({ text: w.titre, detail: w.etat === 'refusee' && w.motif ? t('Motif : {reason}', { reason: w.motif }) : t('Version {version}', { version: w.version }), badges: [stateBadge(w.etat)], icon: 'folder' as const, action: i, pick: true }))
            : flash?.tone === 'error'
              ? []
              : [{ text: t('Aucune création pour l’instant'), tone: 'quiet' as const }],
        },
      ],
      actions: [...listed.map((w, i) => ({ label: w.titre, key: w.id, run: () => open(() => buildWithdraw(w, works, i)) })), { label: t('Retour'), icon: 'back' as const, run: back }],
      back,
    };
  }

  function buildWithdraw(work: OwnWork, works: OwnWork[], at: number): Built {
    const back = () => showMine(works, at);
    return {
      heading: work.titre,
      icon: 'folder',
      subheading: stateBadge(work.etat),
      sections: [{ rows: [{ text: t('La retirer du Catalogue'), detail: t('Les copies déjà installées restent chez les joueurs'), icon: 'info' }, ...(work.motif ? [{ text: t('Motif : {reason}', { reason: work.motif }), icon: 'alert' as const }] : [])] }],
      actions: [
        { label: t('Retour'), icon: 'back', run: back },
        {
          label: t('Retirer cette création'),
          icon: 'close',
          sends: 'confirmation',
          run: () => {
            const screen = waiting(work.titre, () => t('Retrait…'));
            void catalog.withdraw(work.id).then((r) => {
              if (r.ok) say(t('Création retirée'), 'ok');
              else say(refusedService(r.why));
              if (library.showing(screen)) showMine(r.ok ? r.works : works);
            });
          },
        },
      ],
      back,
    };
  }

  // ---------- Une création publiée, et son installation ----------

  /** La table de ce PC qui répond à une table compatible ; son jeu de la VPS d'abord, sinon son titre. */
  function targetTable(target: WorkTarget): InstalledTable | undefined {
    const tables = host.tables();
    const title = target.titre.toLowerCase();
    return (target.vps ? tables.find((x) => x.vps === target.vps) : undefined) ?? tables.find((x) => x.title.toLowerCase() === title);
  }

  function openWork(work: CatalogWork, creator: string, back: () => void): void {
    flash = undefined;
    const sheet = work.fiche;
    const ready = new Map<number, string>();
    const view = (at = 0) => open(build, at);
    const build = (): Built => (sheet ? buildSheet(sheet) : { heading: work.titre, icon: 'folder', subheading: creator, sections: [{ rows: [{ text: t('Cette création n’a pas encore de fichiers'), tone: 'quiet' }] }], actions: [{ label: t('Retour'), icon: 'back', run: back }], back });

    function outcome(r: PartResult, name: string): boolean {
      if (r.ok) return true;
      if (r.why === 'cancelled') return false;
      say(r.why === 'network' ? t('Téléchargement interrompu : relance, il reprendra là') : r.why === 'hash' ? t('Ce n’est pas le fichier publié : il a changé, ou il est incomplet') : REFUSED_FILE[r.why](), 'error', name);
      return false;
    }

    /** Les parties à adresse directe, une à une ; puis celles du navigateur, ou le plan d'ajout. */
    async function fetchAll(s: WorkSheet): Promise<void> {
      flash = undefined;
      const stop = new AbortController();
      let text = '';
      const screen = waiting(work.titre, () => text, () => {
        stop.abort();
        view();
      });
      for (const [i, part] of s.parties.entries()) {
        if (ready.has(i) || needsBrowser(part)) continue;
        let shown = -1;
        const progress = (got: number) => {
          const percent = Math.floor((got / part.taille) * 100);
          if (percent === shown) return;
          shown = percent;
          text = t('Téléchargement de {file} : {percent} %', { file: part.nom, percent });
          host.redraw();
        };
        progress(0);
        const r = await installer.download(work.id, part, progress, stop.signal);
        if (stop.signal.aborted) return;
        if (outcome(r, part.nom) && r.ok) ready.set(i, r.file);
        else break;
      }
      if (!library.showing(screen)) return;
      if (ready.size === s.parties.length) return finish(s);
      view();
    }

    async function chooseFile(s: WorkSheet, i: number): Promise<void> {
      const part = s.parties[i]!;
      const picked = await library.pick({ title: t('Installer : choisir {file}', { file: part.nom }), icon: 'import', purpose: tLater('Installer une création du Catalogue'), mode: 'file' });
      if (!picked?.[0]) return view();
      const screen = waiting(work.titre, () => t('Vérification de {file}…', { file: part.nom }));
      flash = undefined;
      const r = await installer.take(work.id, part, picked[0]);
      if (outcome(r, part.nom) && r.ok) ready.set(i, r.file);
      if (library.showing(screen)) view();
    }

    /** Les tables de ce PC compatibles avec la création ; vide pour une création qui apporte sa table. */
    const matches = (s: WorkSheet): InstalledTable[] => [...new Map((s.tables ?? []).flatMap((x) => targetTable(x) ?? []).map((x) => [x.file, x])).values()];

    function finish(s: WorkSheet): void {
      const found = matches(s);
      if (found.length > 1) return chooseTable(s, found);
      install(s, found[0]?.file);
    }

    function chooseTable(s: WorkSheet, found: InstalledTable[]): void {
      open(() => ({
        heading: t('Pour quelle table ?'),
        icon: 'tables',
        subheading: work.titre,
        sections: [{ rows: found.map((x, i) => ({ text: x.title, icon: 'tables' as const, action: i, pick: true })) }],
        actions: [...found.map((x, i) => ({ label: x.title, key: `pour-${i}`, run: () => install(s, x.file) })), { label: t('Retour'), icon: 'back' as const, run: () => view() }],
        back: () => view(),
      }));
    }

    function install(s: WorkSheet, table: string | undefined): void {
      const files = s.parties.map((_, i) => ready.get(i)!);
      // Le plan d'ajout déplace les fichiers reçus : une nouvelle installation les redemande.
      ready.clear();
      flash = undefined;
      host.install(files, table, () => view());
    }

    function buildSheet(s: WorkSheet): Built {
      const missingTable = Boolean(s.tables?.length) && !matches(s).length;
      const toOpen = s.parties.map((part, i) => ({ part, i })).filter(({ part, i }) => needsBrowser(part) && !ready.has(i));
      const direct = s.parties.some((p, i) => !needsBrowser(p) && !ready.has(i));
      const reviews = host.reviews?.sheetPart(work.id, work.titre, () => view(actions.findIndex((a) => a.label === reviews!.actions[0]!.label)));
      const actions: Action[] = [
        ...(direct || ready.size === s.parties.length ? [missingTable
          ? { label: t('Installer'), detail: t('Installe d’abord une table compatible'), icon: 'import' as const, tone: 'quiet' as const, run: (): void => undefined }
          : { label: t('Installer'), detail: t('Chaque fichier est vérifié avant d’être rangé'), icon: 'import' as const, tone: 'ok' as const, run: () => fetchAll(s) }] : []),
        ...toOpen.flatMap(({ part, i }) => [
          { label: t('Ouvrir la page de {file}', { file: part.nom }), detail: hostOf(part.url), ...(toOpen.length === 1 ? { icon: 'globe' as const } : {}), key: `page-${i}`, link: part.url, run: (): void => host.openExternal(part.url) },
          { label: t('Choisir {file} téléchargé…', { file: part.nom }), ...(toOpen.length === 1 ? { icon: 'folder' as const } : {}), key: `choix-${i}`, run: (): void => void chooseFile(s, i) },
        ]),
        ...(s.liens ?? []).map((url, i) => ({ label: t('Ouvrir {site}', { site: hostOf(url) }), detail: url, ...(i === 0 ? { icon: 'link' as const } : {}), key: `lien-${i}`, link: url, run: (): void => host.openExternal(url) })),
        ...(reviews?.actions ?? []),
        { label: t('Retour'), icon: 'back', run: back },
      ];
      const cards: MediaCard[] = s.parties.map((p, i) => {
        const card: MediaCard = {
          title: p.nom,
          code: KIND[p.sorte](),
          thumb: p.apercus.length ? host.previews.thumb(p.apercus[0]!) : noPreview(p),
          facts: `${formatSize(p.taille)} · ${hostOf(p.url)}`,
          ...(ready.has(i) ? { state: { label: t('Vérifié'), tone: 'ok' as const } } : needsBrowser(p) ? { state: { label: t('À prendre sur sa page'), tone: 'info' as const } } : {}),
        };
        if (p.apercus.length) card.action = actions.push({ label: p.nom, key: `apercu-${i}`, run: () => showPreviews(p, 0, () => view(card.action)) }) - 1;
        return card;
      });
      return {
        heading: work.titre,
        icon: 'tables',
        subheading: `${creator} · ${t('Version {version}', { version: s.version })}`,
        ...(s.texte ? { lead: s.texte } : {}),
        sections: [
          ...flashSection(),
          ...(reviews ? [reviews.section] : []),
          ...(s.tables?.length
            ? [{ title: t('Tables compatibles'), rows: s.tables.map((x) => (targetTable(x) ? { text: x.titre, detail: t('Présente sur ce PC'), tone: 'ok' as const, icon: 'tables' as const } : { text: x.titre, detail: t('Absente de ce PC'), tone: 'quiet' as const, icon: 'tables' as const })) }]
            : []),
        ],
        media: { cards },
        actions,
        back,
      };
    }

    // Une installation impossible reste grisée : le curseur part sur ce qui se choisit.
    view(Math.max(0, build().actions.findIndex((a) => a.tone !== 'quiet')));
    void host.reviews?.load(work.id);
  }

  const noPreview = (part: WorkPart): MediaThumb => ({ kind: 'fallback', rotation: 0, text: KIND[part.sorte]() });

  /** La vignette d'une création dans la liste : son premier aperçu. */
  function cover(work: CatalogWork): MediaThumb {
    const parts = work.fiche?.parties ?? [];
    const url = parts.flatMap((p) => p.apercus)[0];
    return url ? host.previews.thumb(url) : parts[0] ? noPreview(parts[0]) : { kind: 'fallback', rotation: 0, text: work.titre };
  }

  /** Les images d'un fichier, une à une, en grand. */
  function showPreviews(part: WorkPart, at: number, back: () => void): void {
    const count = part.apercus.length;
    open(() => ({
      heading: part.nom,
      icon: 'image',
      subheading: t('Aperçu {n} sur {count}', { n: at + 1, count }),
      sections: [],
      media: { cards: [{ title: part.nom, code: KIND[part.sorte](), thumb: host.previews.thumb(part.apercus[at]!) }], large: true },
      actions: [
        ...(count > 1 ? [{ label: t('Aperçu suivant'), icon: 'image' as const, run: () => showPreviews(part, (at + 1) % count, back) }] : []),
        { label: t('Retour'), icon: 'back', run: back },
      ],
      back,
    }));
  }

  /** Les entrées de l'accueil d'un créateur, sur le PC de son compte. */
  function entries(back: () => void): Action[] {
    const enter = (next: () => void) => () => {
      home = back;
      flash = undefined;
      next();
    };
    return [
      { label: t('Publier une création…'), detail: draft.parties.length || draft.titre ? t('Ton brouillon t’attend') : t('Tes fichiers restent chez toi'), icon: 'upload', tone: 'ok', sends: true, run: enter(() => showDraft()) },
      { label: t('Mes créations'), detail: t('À contrôler, publiées, refusées'), icon: 'star', run: enter(openMine) },
    ];
  }

  /** Les avis à montrer sur la liste, relus à son ouverture. */
  const rating = (id: string) => host.reviews?.summary(id);
  const refreshRatings = () => void host.reviews?.load();

  return { entries, openWork, cover, rating, refreshRatings };
}

export type CreatorWorkMenu = ReturnType<typeof createCreatorWorkMenu>;
