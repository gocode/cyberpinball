// Publier un pack au Catalogue des créateurs : une création qui réunit beaucoup de fichiers du même genre (300 roues,
// un fichier par table). Le créateur choisit le dossier ou l'archive sur son PC ; la borne lit chaque fichier (nom,
// taille, SHA-256) sans rien envoyer, cherche dans la base VPS les tables qui peuvent correspondre d'après le nom
// (creator-pack.ts), et ne montre que les cas douteux. Un seul lien pour tout le pack : l'adresse en ligne du dossier ;
// à défaut, une liste « nom ; lien ». Quelques liens sont contrôlés avant l'envoi. Seuls le détail du pack (nom, taille,
// empreinte, jeux de chaque fichier) et la fiche partent : les fichiers restent chez le créateur.
// Vocabulaire : publier, installer, jamais « partager ».
//
// Sans electron à l'exécution : les tests du cœur chargent ce module avec un service en mémoire.

// Index de recherche (18/12/2026) : `opens: false` marque un écran par donnée (une table, un fichier, un téléchargement, un créateur…), de geste ou de confirmation : rien à y chercher (system-index.ts).
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  buildPackFiles,
  checkPackLinks,
  formatSize,
  matchPackFiles,
  packLink,
  packSummary,
  packTooWide,
  PACK_FILES_MAX,
  parsePackList,
  readPackSource,
  readWorkSheet,
  searchVps,
  suggestWorkKind,
  t,
  tLater,
  tn,
  vpsLabel,
  workKindLabel,
  type LinkProbe,
  type OwnWork,
  type PackDecision,
  type PackMatch,
  type PackProposal,
  type PackSourceRead,
  type Unpack,
  type VpsDb,
  type WorkKind,
} from '@cyberpinball/core';
import { buildKindGroups } from './creator-work-props-menu';
import type { CatalogRefusal, CreatorCatalog } from './creator-catalog';
import type { PickRequest } from './file-picker';
import type { Action, Built, PromptOptions, Row, Section } from './library';

export interface CreatorPackHost {
  library: {
    openCustom(build: () => Built, at?: number): void;
    showing(build: () => Built): boolean;
    openPrompt(heading: string, label: string, value: string, done: (value: string | undefined) => void, lead?: string, options?: PromptOptions): void;
    pick(request: Omit<PickRequest, 'done' | 'cancel'>): Promise<string[] | undefined>;
  };
  catalog: Pick<CreatorCatalog, 'deposit' | 'sendPack'>;
  /** La base VPS, téléchargée au besoin ; undefined : hors ligne et jamais reçue. */
  vpsGames(): Promise<VpsDb | undefined>;
  /** Pour une archive qui n'est pas un zip (7z, rar). */
  unpack: Unpack;
  dataDir: string;
  redraw(): void;
  /** Contrôle d'un lien (HEAD, sinon plage d'un octet) ; essais : un faux. */
  probe?: (url: string) => Promise<LinkProbe>;
}

/** Ce que l'écran attend de celui qui l'ouvre : où revenir, ce qui suit un envoi réussi, comment dire un refus du service. */
export interface PackPublishOptions {
  back: () => void;
  sent: (works: OwnWork[]) => void;
  refused: (why: CatalogRefusal) => string;
}

/** Cas douteux montrés par page. */
const PAGE = 25;
/** Taille d'une liste « nom ; lien » : au-delà ce n'est pas une liste. */
const LIST_MAX = 4 * 1024 * 1024;
const PACK_EXTENSIONS = ['zip', '7z', 'rar'];

interface Flash {
  text: string;
  detail?: string;
  tone: 'ok' | 'error';
}

interface Session {
  source: string;
  read: PackSourceRead;
  matches: PackMatch[];
  decisions: Map<string, PackDecision>;
  db: VpsDb;
  sorte: WorkKind;
  base?: string;
  liens?: Map<string, string>;
  /** Lignes de la liste importée que la borne n'a pas pu lire. */
  refusees: number;
  titre: string;
  texte: string;
  version: string;
  flash?: Flash;
}

/** Le contrôle d'un lien : HEAD, et une plage d'un octet quand le serveur refuse HEAD. */
export async function probeLink(url: string): Promise<LinkProbe> {
  const sizeOf = (r: Response): number | undefined => {
    const range = /\/(\d+)\s*$/.exec(r.headers.get('content-range') ?? '');
    const length = range ? Number(range[1]) : Number(r.headers.get('content-length') ?? '');
    return Number.isSafeInteger(length) && length >= 0 && (range || r.headers.has('content-length')) ? length : undefined;
  };
  try {
    const head = await fetch(url, { method: 'HEAD', redirect: 'follow', signal: AbortSignal.timeout(8000) });
    if (![400, 403, 405, 501].includes(head.status)) {
      const taille = sizeOf(head);
      return { status: head.status, ...(taille === undefined ? {} : { taille }) };
    }
  } catch {
    // HEAD refusé net : la plage d'un octet dit la même chose.
  }
  const range = await fetch(url, { method: 'GET', headers: { Range: 'bytes=0-0' }, redirect: 'follow', signal: AbortSignal.timeout(8000) });
  void range.body?.cancel();
  const taille = sizeOf(range);
  return { status: range.status, ...(taille === undefined ? {} : { taille }) };
}

export function createCreatorPackMenu(host: CreatorPackHost) {
  const { library, catalog } = host;
  const open = (build: () => Built, at = 0) => library.openCustom(build, at);

  const flashSection = (s?: Session): Section[] => (s?.flash ? [{ rows: [{ text: s.flash.text, detail: s.flash.detail, tone: s.flash.tone, icon: s.flash.tone === 'ok' ? ('check' as const) : ('alert' as const) }] }] : []);

  /** Une attente : rien à y choisir, sauf abandonner quand c'est possible. */
  function waiting(heading: string, text: () => string, cancel?: () => void): () => Built {
    const build = (): Built => ({
      heading,
      icon: 'upload',
      sections: [{ rows: [{ text: text(), icon: 'clock' }] }],
      actions: [cancel ? { label: t('Abandonner'), icon: 'back', run: cancel } : { label: t('Patiente…'), tone: 'quiet', run: () => undefined }],
      back: cancel ?? (() => undefined),
    });
    open(build);
    return build;
  }

  // ---------- Le début : choisir le pack ----------

  function publish(opts: PackPublishOptions): void {
    const choose = async (): Promise<void> => {
      const picked = await library.pick({
        title: t('Publier un pack : choisir le dossier ou l’archive'),
        icon: 'folder',
        purpose: tLater('Publier un pack au Catalogue'),
        mode: 'files-or-folder',
        filter: { label: t('Archive zip, 7z ou rar'), extensions: PACK_EXTENSIONS },
      });
      if (!picked?.[0]) return intro(opts);
      void readSource(picked[0], opts);
    };
    intro(opts, () => void choose());
  }

  function intro(opts: PackPublishOptions, choose?: () => void): void {
    const go = choose ?? (() => publish(opts));
    open(() => ({
      heading: t('Publier un pack'),
      icon: 'upload',
      lead: t('Un pack réunit beaucoup de fichiers du même genre : des roues, des logos, des fonds, un fichier par table. Choisis le dossier ou l’archive sur ton PC : la borne lit chaque fichier et trouve seule les tables auxquelles il va. Les fichiers restent chez toi.'),
      sections: [
        {
          rows: [
            { text: tn(PACK_FILES_MAX, '{n} fichier au plus par pack', '{n} fichiers au plus par pack'), detail: t('Au-delà, fais-en plusieurs packs'), icon: 'info' },
            { text: t('Les programmes et les ROM n’entrent jamais au Catalogue'), tone: 'quiet', icon: 'alert' },
          ],
        },
      ],
      actions: [
        { label: t('Choisir le dossier ou l’archive…'), detail: t('Rien n’est envoyé avant ton accord'), icon: 'folder', run: go },
        { label: t('Retour'), icon: 'back', run: opts.back },
      ],
      back: opts.back,
    }));
  }

  async function readSource(source: string, opts: PackPublishOptions): Promise<void> {
    let text = t('Lecture des fichiers…');
    let cancelled = false;
    const screen = waiting(t('Publier un pack'), () => text, () => {
      cancelled = true;
      intro(opts, () => publish(opts));
    });
    let read: PackSourceRead;
    try {
      read = await readPackSource(source, {
        unpack: host.unpack,
        tmp: path.join(host.dataDir, 'catalogue-recu', 'pack-lecture'),
        cancelled: () => cancelled,
        progress: (done, total) => {
          text = t('Lecture des fichiers : {done} sur {total}', { done, total });
          host.redraw();
        },
      });
    } catch {
      if (cancelled || !library.showing(screen)) return;
      return failed(opts, t('Archive illisible : vide, abîmée ou protégée par un mot de passe'));
    }
    if (cancelled || !library.showing(screen)) return;
    if (!read.fichiers.length) return failed(opts, t('Aucun fichier utilisable dans ce pack : choisis un autre dossier ou une autre archive'));
    text = t('Recherche des tables qui vont avec chaque fichier…');
    host.redraw();
    const db = await host.vpsGames();
    if (cancelled || !library.showing(screen)) return;
    if (!db) return failed(opts, t('Base des tables indisponible : connecte-toi à Internet, la borne la télécharge'));
    const matches = await matchPackFiles(db, read.fichiers.map((f) => f.nom), (done, total) => {
      text = t('Recherche des tables : {done} sur {total}', { done, total });
      host.redraw();
    });
    if (cancelled || !library.showing(screen)) return;
    const name = path.basename(source).replace(/\.(zip|7z|rar)$/i, '');
    const session: Session = { source, read, matches, decisions: new Map(), db, sorte: kindOf(read, name), refusees: 0, titre: name.slice(0, 80), texte: '', version: '1.0' };
    hub(session, opts);
  }

  function failed(opts: PackPublishOptions, message: string): void {
    open(() => ({
      heading: t('Publier un pack'),
      icon: 'upload',
      sections: [{ rows: [{ text: message, tone: 'error', icon: 'alert' }] }],
      actions: [{ label: t('Choisir un autre pack…'), icon: 'folder', run: () => publish(opts) }, { label: t('Retour'), icon: 'back', run: opts.back }],
      back: opts.back,
    }));
  }

  /** La catégorie la plus probable : la plus fréquente parmi les noms (« Wheel », « Backglass »…), sinon celle du dossier. */
  function kindOf(read: PackSourceRead, name: string): WorkKind {
    const votes = new Map<WorkKind, number>();
    for (const nom of [name, ...read.fichiers.slice(0, 60).map((f) => f.nom)]) {
      const kind = suggestWorkKind(nom);
      if (kind !== 'media-other') votes.set(kind, (votes.get(kind) ?? 0) + 1);
    }
    return [...votes.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'media-other';
  }

  // ---------- L'écran du pack : ce qui est prêt, ce qui manque ----------

  const links = (s: Session) => ({ ...(s.base ? { base: s.base } : {}), ...(s.liens ? { liens: s.liens } : {}) });
  const doubtful = (s: Session): PackMatch[] => s.matches.filter((m) => m.etat !== 'sur');

  function hub(s: Session, opts: PackPublishOptions, at = 0): void {
    open(() => buildHub(s, opts), at);
  }

  function buildHub(s: Session, opts: PackPublishOptions): Built {
    const built = buildPackFiles(s.read.fichiers, s.matches, s.decisions, links(s));
    const sure = s.matches.filter((m) => m.etat === 'sur').length;
    const open_ = doubtful(s).filter((m) => !s.decisions.has(m.nom)).length;
    const kept = doubtful(s).filter((m) => { const d = s.decisions.get(m.nom); return d && d !== 'ecarter'; }).length;
    const dropped = doubtful(s).filter((m) => s.decisions.get(m.nom) === 'ecarter').length;
    const total = s.read.fichiers.reduce((sum, f) => sum + f.taille, 0);
    const aside = s.read.refuses.length + s.read.doublons.length + s.read.trop;
    const rows: Row[] = [
      { text: tn(s.read.fichiers.length, '{n} fichier lu', '{n} fichiers lus'), detail: `${formatSize(total)} · ${path.basename(s.source)}`, icon: 'folder' },
      { text: tn(sure, '{n} fichier va avec ses tables, sans question', '{n} fichiers vont avec leurs tables, sans question'), tone: 'ok', icon: 'check' },
      ...(open_ ? [{ text: tn(open_, '{n} fichier à regarder', '{n} fichiers à regarder'), detail: t('Plusieurs tables possibles, ou aucune trouvée d’après le nom : ils ne partent pas tant que tu ne les as pas regardés'), tone: 'warning' as const, icon: 'alert' as const }] : []),
      ...(kept ? [{ text: tn(kept, '{n} fichier rattaché à tes tables', '{n} fichiers rattachés à tes tables'), icon: 'tables' as const }] : []),
      ...(dropped ? [{ text: tn(dropped, '{n} fichier écarté', '{n} fichiers écartés'), tone: 'quiet' as const, icon: 'close' as const }] : []),
      ...(aside ? [{ text: tn(aside, '{n} fichier mis de côté', '{n} fichiers mis de côté'), detail: asideDetail(s.read), tone: 'quiet' as const, icon: 'eye-off' as const }] : []),
      s.base
        ? { text: s.base, detail: t('Adresse du dossier : le lien de chaque fichier s’en déduit'), icon: 'link' }
        : s.liens
          ? { text: tn(s.liens.size, '{n} lien dans ta liste', '{n} liens dans ta liste'), detail: s.refusees ? tn(s.refusees, '{n} ligne illisible laissée de côté', '{n} lignes illisibles laissées de côté') : t('Un lien par fichier'), icon: 'link' as const }
          : { text: t('Pas encore de lien pour les fichiers'), detail: t('Donne l’adresse en ligne de ton dossier, ou importe une liste « nom ; lien »'), tone: 'warning', icon: 'link' },
      { text: t('Catégorie : {kind}', { kind: workKindLabel(s.sorte) }), icon: 'layers' },
      { text: s.titre || t('Il manque le titre'), detail: s.titre ? t('Titre') : t('Appuie sur « Titre… »'), tone: s.titre ? undefined : 'warning', icon: 'star' },
    ];
    const actions: Action[] = [
      ...(doubtful(s).length
        ? [{ label: t('Regarder les cas douteux…'), detail: open_ ? tn(open_, '{n} fichier attend', '{n} fichiers attendent') : t('Tout est regardé : tu peux encore changer d’avis'), icon: 'filter' as const, opens: false as const, run: () => showDoubts(s, opts, 0) }]
        : []),
      { label: t('Adresse du dossier en ligne…'), detail: t('Le lien de chaque fichier est cette adresse suivie de son nom'), icon: 'link', run: () => askBase(s, opts) },
      { label: t('Importer une liste de liens…'), detail: t('Un fichier texte ou CSV : un nom, un point-virgule, un lien par ligne (Google Drive…)'), icon: 'import', run: () => void importList(s, opts) },
      { label: t('Catégorie…'), detail: workKindLabel(s.sorte), icon: 'layers', run: () => chooseKind(s, opts) },
      { label: t('Titre…'), run: () => askText(s, opts, t('Titre du pack'), t('Titre'), s.titre, (v) => (s.titre = v.slice(0, 80))) },
      { label: t('Description…'), detail: s.texte ? undefined : t('Facultative'), run: () => askText(s, opts, t('Description du pack'), t('Description'), s.texte, (v) => (s.texte = v)) },
      { label: t('Version…'), detail: s.version, run: () => askText(s, opts, t('Version du pack'), t('Numéro de version'), s.version, (v) => (s.version = v.slice(0, 20))) },
      { label: t('Envoyer au contrôle'), detail: tn(built.fichiers.length, '{n} fichier : seule leur liste part, pas les fichiers', '{n} fichiers : seule leur liste part, pas les fichiers'), icon: 'upload', tone: 'ok', sends: true, run: () => void send(s, opts) },
      { label: t('Retour'), icon: 'back', run: opts.back },
    ];
    return { heading: t('Publier un pack'), icon: 'upload', subheading: s.titre || path.basename(s.source), sections: [...flashSection(s), { rows }], actions, back: opts.back };
  }

  const asideDetail = (read: PackSourceRead): string =>
    [
      read.refuses.length ? tn(read.refuses.length, '{n} programme, ROM, fichier vide ou nom inutilisable', '{n} programmes, ROM, fichiers vides ou noms inutilisables') : '',
      read.doublons.length ? tn(read.doublons.length, '{n} nom en double', '{n} noms en double') : '',
      read.trop ? t('{n} au-delà de {max} : fais-en un autre pack', { n: read.trop, max: PACK_FILES_MAX }) : '',
    ]
      .filter(Boolean)
      .join(' · ');

  function askText(s: Session, opts: PackPublishOptions, heading: string, label: string, value: string, set: (value: string) => void): void {
    library.openPrompt(heading, label, value, (typed) => {
      if (typed !== undefined) set(typed.trim());
      s.flash = undefined;
      hub(s, opts);
    });
  }

  function askBase(s: Session, opts: PackPublishOptions): void {
    library.openPrompt(
      t('Adresse du dossier en ligne'),
      t('Adresse https'),
      s.base ?? 'https://',
      (typed) => {
        if (typed === undefined) return hub(s, opts);
        const value = typed.trim();
        if (!value || value === 'https://') {
          delete s.base;
          s.flash = undefined;
          return hub(s, opts);
        }
        const probe = s.read.fichiers[0] ? packLink(value, s.read.fichiers[0].nom) : undefined;
        if (!probe) s.flash = { text: t('Adresse refusée : une adresse https complète, sans identifiant, qui mène au dossier où tes fichiers sont en ligne'), tone: 'error' };
        else {
          s.base = value.endsWith('/') ? value : `${value}/`;
          s.flash = { text: t('Lien du premier fichier : {link}', { link: probe }), detail: t('Vérifié sur quelques fichiers à l’envoi'), tone: 'ok' };
        }
        hub(s, opts);
      },
      t('Le dossier où se trouvent tes fichiers, en ligne : le lien de chaque fichier est cette adresse suivie de son nom, accents et espaces compris.'),
    );
  }

  async function importList(s: Session, opts: PackPublishOptions): Promise<void> {
    const picked = await library.pick({
      title: t('Importer une liste de liens'),
      icon: 'import',
      purpose: tLater('Publier un pack au Catalogue'),
      mode: 'file',
      filter: { label: t('Liste texte ou CSV'), extensions: ['csv', 'txt', 'tsv'] },
    });
    if (!picked?.[0]) return hub(s, opts);
    try {
      if (fs.statSync(picked[0]).size > LIST_MAX) throw new Error('taille'); // i18n-ignore : erreur interne
      const list = parsePackList(fs.readFileSync(picked[0], 'utf8'));
      if (!list.liens.size) throw new Error('vide'); // i18n-ignore : erreur interne
      s.liens = list.liens;
      s.refusees = list.refusees.length;
      const missing = s.read.fichiers.filter((f) => !s.liens!.has(f.nom) && ![...s.liens!.keys()].some((k) => k.normalize('NFC').toLowerCase() === f.nom.normalize('NFC').toLowerCase()));
      s.flash = missing.length && !s.base
        ? { text: tn(missing.length, '{n} fichier n’est pas dans ta liste', '{n} fichiers ne sont pas dans ta liste'), detail: missing.slice(0, 3).map((f) => f.nom).join(' · '), tone: 'error' }
        : { text: tn(list.liens.size, '{n} lien lu', '{n} liens lus'), tone: 'ok' };
    } catch {
      s.flash = { text: t('Liste illisible : un fichier texte ou CSV, un nom, un point-virgule et un lien https par ligne'), tone: 'error' };
    }
    hub(s, opts);
  }

  function chooseKind(s: Session, opts: PackPublishOptions): void {
    const back = (): void => hub(s, opts);
    const choose = (kind: WorkKind): void => {
      s.sorte = kind;
      s.flash = undefined;
      hub(s, opts);
    };
    open(() => buildKindGroups(s.sorte, s.titre || path.basename(s.source), choose, back, open));
  }

  // ---------- Les cas douteux ----------

  function showDoubts(s: Session, opts: PackPublishOptions, page: number): void {
    const list = doubtful(s);
    const last = Math.max(0, Math.ceil(list.length / PAGE) - 1);
    const at = Math.min(page, last);
    const shown = list.slice(at * PAGE, at * PAGE + PAGE);
    const back = (): void => hub(s, opts);
    open(() => {
      const actions: Action[] = shown.map((m) => ({ label: m.nom, key: `fichier-${m.nom}`, run: () => decide(s, opts, m.nom, at) }));
      const rows: Row[] = shown.map((m, i) => {
        const d = s.decisions.get(m.nom);
        const top = m.propositions[0];
        return {
          text: m.nom,
          detail: d === 'ecarter' ? t('Écarté : il ne part pas') : d ? t('Va avec {n} de tes tables', { n: d.jeux.length }) : top ? t('Peut-être : {title}', { title: top.titre }) : t('Aucune table trouvée d’après le nom'),
          badges: d === 'ecarter' ? [t('Écarté')] : d ? [tn(d.jeux.length, '{n} table', '{n} tables')] : undefined,
          tone: d ? ('ok' as const) : ('warning' as const),
          icon: 'image' as const,
          action: i,
          pick: true,
        };
      });
      const none = list.filter((m) => m.etat === 'aucun' && !s.decisions.has(m.nom));
      if (at > 0) actions.push({ label: t('Page précédente'), opens: false as const, run: () => showDoubts(s, opts, at - 1) });
      if (at < last) actions.push({ label: t('Page suivante'), detail: t('Page {n} sur {total}', { n: at + 2, total: last + 1 }), opens: false as const, run: () => showDoubts(s, opts, at + 1) });
      if (none.length)
        actions.push({
          label: t('Écarter les fichiers sans correspondance'),
          detail: tn(none.length, '{n} fichier : aucune table trouvée d’après son nom', '{n} fichiers : aucune table trouvée d’après leur nom'),
          icon: 'close',
          run: () => {
            for (const m of none) s.decisions.set(m.nom, 'ecarter');
            showDoubts(s, opts, at);
          },
        });
      actions.push({ label: t('Retour'), icon: 'back', run: back });
      return {
        heading: t('Cas douteux'),
        icon: 'filter',
        subheading: tn(list.length, '{n} fichier', '{n} fichiers'),
        lead: t('Pour chacun, choisis la ou les tables auxquelles il va, ou écarte-le. Les autres fichiers sont déjà rattachés.'),
        sections: [{ rows }],
        actions,
        back,
      };
    });
  }

  /** Un fichier douteux : les tables proposées (plusieurs au choix), une autre à chercher, ou l'écarter. */
  function decide(s: Session, opts: PackPublishOptions, nom: string, page: number, extra: PackProposal[] = []): void {
    const match = s.matches.find((m) => m.nom === nom)!;
    const before = s.decisions.get(nom);
    const chosen = new Set(before && before !== 'ecarter' ? before.jeux : []);
    const proposals = [...match.propositions, ...extra.filter((e) => !match.propositions.some((p) => p.id === e.id))];
    // Une table choisie plus tôt et qui n'est plus proposée reste visible : elle porte son titre.
    const back = (): void => showDoubts(s, opts, page);
    const view = (): Built => {
      const actions: Action[] = proposals.map((p) => ({
        label: p.titre,
        key: `table-${p.id}`,
        run: () => {
          if (!chosen.delete(p.id)) chosen.add(p.id);
          open(view, proposals.findIndex((x) => x.id === p.id));
        },
      }));
      const keep = (): void => {
        s.decisions.set(nom, { jeux: [...chosen] });
        s.flash = undefined;
        back();
      };
      if (chosen.size) actions.push({ label: t('Garder pour les tables choisies'), detail: tn(chosen.size, '{n} table', '{n} tables'), icon: 'check', tone: 'ok', run: keep });
      actions.push(
        { label: t('Chercher une autre table…'), detail: t('Tape le nom du jeu'), icon: 'filter', run: () => search() },
        { label: t('Écarter ce fichier'), detail: t('Il ne part pas avec le pack'), icon: 'close', run: () => (s.decisions.set(nom, 'ecarter'), back()) },
        { label: t('Retour'), icon: 'back', run: back },
      );
      return {
        heading: nom,
        icon: 'image',
        subheading: t('Va avec quelle table ?'),
        lead: proposals.length ? t('Choisis une ou plusieurs tables : le fichier sera proposé avec chacune.') : t('Aucune table trouvée d’après le nom : cherche le jeu, ou écarte le fichier.'),
        sections: [
          {
            rows: proposals.length
              ? proposals.map((p, i) => ({ text: p.titre, icon: 'tables' as const, action: i, pick: true, ...(chosen.has(p.id) ? { badges: [t('Choisie')], tone: 'ok' as const } : {}) }))
              : [{ text: t('Aucune proposition'), tone: 'quiet' as const }],
          },
        ],
        actions,
        back,
      };
    };
    const search = (): void => {
      library.openPrompt(t('Chercher une table'), t('Nom du jeu'), '', (typed) => {
        const found = typed?.trim() ? searchVps(s.db, typed.trim(), 8).map((c): PackProposal => ({ id: c.game.id, titre: vpsLabel(c.game), score: c.score })) : [];
        // Ce qui était choisi reste choisi : on repart de la décision enregistrée, en gardant les propositions.
        if (chosen.size) s.decisions.set(nom, { jeux: [...chosen] });
        decide(s, opts, nom, page, [...extra, ...found]);
      });
    };
    open(view);
  }

  // ---------- L'envoi ----------

  const say = (s: Session, text: string, tone: Flash['tone'] = 'error', detail?: string): void => {
    s.flash = { text, tone, detail };
  };

  async function send(s: Session, opts: PackPublishOptions): Promise<void> {
    const built = buildPackFiles(s.read.fichiers, s.matches, s.decisions, links(s));
    const retry = (): void => hub(s, opts);
    const open_ = doubtful(s).filter((m) => !s.decisions.has(m.nom)).length;
    if (!built.fichiers.length) {
      say(s, t('Aucun fichier à publier : regarde les cas douteux, ou choisis un autre pack'));
      return retry();
    }
    if (built.sansLien.length) {
      say(s, tn(built.sansLien.length, 'Il manque le lien de {n} fichier : donne l’adresse de ton dossier, ou importe une liste', 'Il manque le lien de {n} fichiers : donne l’adresse de ton dossier, ou importe une liste'), 'error', built.sansLien.slice(0, 3).join(' · '));
      return retry();
    }
    if (open_) {
      say(s, tn(open_, '{n} fichier attend ta décision', '{n} fichiers attendent ta décision'), 'error', t('Appuie sur « Regarder les cas douteux… » : choisis ses tables, ou écarte-le'));
      return retry();
    }
    if (packTooWide(built.fichiers)) {
      say(s, t('Ce pack touche trop de jeux différents pour une seule fiche : coupe-le en deux packs'));
      return retry();
    }
    const heading = t('Publier un pack');
    let text = t('Contrôle de quelques liens…');
    const screen = waiting(heading, () => text);
    const check = await checkPackLinks(built.fichiers, s.base, host.probe ?? probeLink);
    if (!library.showing(screen)) return;
    if (check.ecarts.length) {
      const first = check.ecarts[0]!;
      say(
        s,
        first.why === 'taille'
          ? t('Un fichier en ligne n’a pas la taille de celui lu sur ton PC : {file}', { file: first.nom })
          : first.why === 'absent'
            ? t('Un lien ne mène à aucun fichier : {file}', { file: first.nom })
            : t('Un lien ne répond pas : {file}', { file: first.nom }),
        'error',
        t('Contrôlé : {n} lien sur {total}. Vérifie l’adresse du dossier, les noms et les accents.', { n: check.ecarts.length, total: check.controles }),
      );
      return retry();
    }
    text = t('Envoi de la liste des fichiers…');
    host.redraw();
    const { pack, texte } = packSummary(built.fichiers, s.sorte, s.base);
    const sentPack = await catalog.sendPack(texte, pack.empreinte, pack.nombre);
    if (!library.showing(screen)) return;
    if (!sentPack.ok) {
      say(s, opts.refused(sentPack.why));
      return retry();
    }
    const sheet = readWorkSheet({ titre: s.titre, texte: s.texte, version: s.version, parties: [], pack });
    if ('problem' in sheet) {
      say(s, sheet.problem === 'titre' ? t('Il manque le titre : appuie sur « Titre… »') : sheet.problem === 'version' ? t('Il manque le numéro de version : appuie sur « Version… »') : sheet.problem === 'texte' || sheet.problem === 'taille' ? t('Description trop longue : raccourcis-la avec « Description… »') : t('La fiche du pack ne convient pas : refais le pack'));
      return retry();
    }
    text = t('Envoi de la fiche…');
    host.redraw();
    const r = await catalog.deposit(sheet.sheet);
    if (!library.showing(screen)) return;
    if (!r.ok) {
      say(s, opts.refused(r.why));
      return retry();
    }
    opts.sent(r.works);
  }

  return { publish };
}

export type CreatorPackMenu = ReturnType<typeof createCreatorPackMenu>;
