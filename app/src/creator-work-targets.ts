// Les tables que complète une création du Catalogue : celles de ce PC, ou n'importe quel jeu de la base VPS
// (recherche à la borne, aux flippers comme au clavier), et au choix la version précise de la table chez VPS
// (auteur et version). La fiche garde l'identifiant VPS : à l'installation, la borne retrouve la table du joueur
// par cet identifiant, ou dit laquelle installer d'abord.

// Index de recherche (18/12/2026) : `opens: false` marque un écran par donnée (une table, un fichier, un téléchargement, un créateur…), de geste ou de confirmation : rien à y chercher (system-index.ts).
import { searchVps, t, tn, vpsLabel, WORK_TABLES_MAX, type FitLevel, type FitSubject, type VpsDb, type VpsGame, type VpsTableFile, type WorkTarget } from '@cyberpinball/core';
import type { Action, Built, PromptOptions, Row } from './library';

export interface InstalledTable {
  file: string;
  title: string;
  vps?: string;
  /** Fichier de table de la base VPS dont elle vient, et son numéro de version (de quoi dire si une création va avec sa version). */
  vpsFile?: string;
  version?: string;
}

/** La table de ce PC vue de creator-fit.ts ; « db » : la base VPS (en cache), qui dit si une autre version de la table est plus récente. */
export function fitSubjectOf(table: InstalledTable, db?: VpsDb): FitSubject {
  const game = table.vps ? db?.games.find((g) => g.id === table.vps) : undefined;
  return { title: table.title, ...(table.vps ? { vps: table.vps } : {}), ...(table.vpsFile ? { vpsFile: table.vpsFile } : {}), ...(table.version ? { version: table.version } : {}), ...(game ? { game } : {}) };
}

/** Ce que dit la pastille d'une proposition (creator-fit.ts) : va avec ta version, une autre version de la table, ou un autre jeu. */
export function fitLabel(level: FitLevel): { label: string; tone: 'ok' | 'info' | 'warning' } {
  return level === 'version' ? { label: t('Va avec ta version'), tone: 'ok' } : level === 'autre-version' ? { label: t('Autre version'), tone: 'info' } : { label: t('Autre jeu'), tone: 'warning' };
}

/** L'avertissement d'une proposition d'un autre jeu : elle s'installe, mais rien ne garantit qu'elle suive la partie. */
export const otherGameWarning = (): string => t('Fait pour un autre jeu : l’écran risque de ne pas suivre la partie');

export interface TargetsHost {
  library: {
    openCustom(build: () => Built, at?: number): void;
    openPrompt(heading: string, label: string, value: string, done: (value: string | undefined) => void, lead?: string, options?: PromptOptions): void;
  };
  tables(): InstalledTable[];
  /** La base VPS, téléchargée au besoin (une fois, environ 8 Mo) ; undefined : hors ligne et jamais reçue. */
  vpsGames(): Promise<VpsDb | undefined>;
}

/** Ce que l'écran lit et écrit : la liste des tables du brouillon. */
export interface TargetsEditor {
  /** La création apporte sa table : la liste ne dit que son jeu VPS (filtres), pas les tables qu'elle complète. */
  own?: boolean;
  get(): WorkTarget[];
  /** Remplace la liste, l'enregistre. */
  put(list: WorkTarget[]): void;
  /** Retour au brouillon. */
  done(): void;
}

/** Les versions de table du jeu chez VPS : VPX et Future Pinball, la plus récente d'abord. */
export function vpsTableVersions(game: VpsGame): VpsTableFile[] {
  return [...(game.tableFiles ?? [])].sort((a, b) => (b.updatedAt ?? b.createdAt ?? 0) - (a.updatedAt ?? a.createdAt ?? 0));
}

/** « Auteur · version 1.2 » : de quoi reconnaître une version de table. */
export function vpsVersionLabel(file: VpsTableFile): string {
  return [file.authors?.join(', ') || t('Auteur inconnu'), file.version ? t('version {version}', { version: file.version }) : '', file.edition ?? '', file.tableFormat && file.tableFormat.toUpperCase() !== 'VPX' ? file.tableFormat : ''].filter(Boolean).join(' · ');
}

/** Une table choisie dans la base VPS : le jeu, et la version si la création ne va qu'avec elle. */
export function vpsTarget(game: VpsGame, file?: VpsTableFile): WorkTarget {
  const authors = file?.authors?.join(', ').slice(0, 80);
  return { titre: game.name, vps: game.id, ...(file ? { vpsVersion: file.id, ...(authors ? { auteur: authors } : {}), ...(file.version ? { version: file.version.slice(0, 40) } : {}) } : {}) };
}

export function targetDetail(x: WorkTarget): string {
  return x.vps ? [t('Base VPS'), x.auteur, x.version ? t('version {version}', { version: x.version }) : ''].filter(Boolean).join(' · ') : t('Table de ce PC');
}

export function createCreatorTargets(host: TargetsHost) {
  const { library } = host;
  const open = (build: () => Built, at = 0) => library.openCustom(build, at);

  /** Cette table de ce PC est-elle déjà dans la liste : par son titre, ou par son jeu VPS. */
  const isChosen = (list: WorkTarget[], x: InstalledTable) => list.some((c) => c.titre === x.title || (x.vps !== undefined && c.vps === x.vps));

  function buildMain(editor: TargetsEditor): Built {
    const own = editor.own ?? false;
    const list = editor.get();
    const installed = [...host.tables()].sort((a, b) => a.title.localeCompare(b.title));
    // Les choix qui ne sont pas des tables de ce PC (jeux de la base VPS) d'abord, puis les tables de ce PC.
    const outside = list.filter((c) => !installed.some((x) => c.titre === x.title || (x.vps !== undefined && c.vps === x.vps)));
    const rows: Row[] = [];
    const actions: Action[] = [
      { label: t('Chercher dans la base VPS…'), detail: t('Toutes les tables, même celles que tu n’as pas sur ce PC'), icon: 'search', run: () => ask(editor) },
    ];
    const reopen = (at: number) => open(() => buildMain(editor), at);
    const add = (text: string, detail: string, chosen: boolean, run: () => void, key: string) => {
      rows.push({ text, detail, icon: chosen ? 'check' : 'tables', action: actions.length, pick: true, ...(chosen ? { badges: [t('Choisie')] } : {}) });
      actions.push({ label: text, key, run });
    };
    for (const [i, c] of outside.entries()) add(c.titre, targetDetail(c), true, () => {
      editor.put(editor.get().filter((x) => x !== c && !(x.titre === c.titre && x.vps === c.vps && x.vpsVersion === c.vpsVersion)));
      reopen(0);
    }, `choisie-${i}`);
    for (const [i, x] of installed.entries()) {
      const chosen = isChosen(list, x);
      add(x.title, chosen ? targetDetail(list.find((c) => c.titre === x.title || c.vps === x.vps)!) : t('Table de ce PC'), chosen, () => {
        const kept = editor.get();
        if (chosen) editor.put(kept.filter((c) => !(c.titre === x.title || (x.vps !== undefined && c.vps === x.vps))));
        else if (kept.length < WORK_TABLES_MAX) editor.put([...kept, { titre: x.title, ...(x.vps ? { vps: x.vps } : {}) }]);
        reopen(actions.findIndex((a) => a.key === `table-${i}`));
      }, `table-${i}`);
    }
    actions.push({ label: t('Terminé'), icon: 'back', run: editor.done });
    return {
      heading: own ? t('Jeu de ta table') : t('Tables compatibles'),
      icon: 'tables',
      subheading: tn(list.length, '{n} table choisie', '{n} tables choisies'),
      lead: own ? t('Le jeu de la base VPS dont ta table est tirée : il sert aux filtres du Catalogue.') : t('Les tables que ta création complète : celles de ce PC, ou n’importe quel jeu de la base VPS. Le joueur retrouve la sienne par son jeu VPS.'),
      sections: [{ rows: rows.length ? rows : [{ text: t('Aucune table sur ce PC'), detail: t('Cherche un jeu dans la base VPS'), tone: 'quiet' }] }],
      actions,
      back: editor.done,
    };
  }

  function ask(editor: TargetsEditor, typed = ''): void {
    library.openPrompt(t('Chercher dans la base VPS'), t('Nom du jeu'), typed, (value) => {
      if (value === undefined || !value.trim()) return open(() => buildMain(editor));
      search(editor, value.trim());
    }, t('Le nom de la table ou du jeu : « Medieval Madness », « tz »…'));
  }

  function search(editor: TargetsEditor, text: string): void {
    open(() => ({ heading: t('Chercher dans la base VPS'), icon: 'search', sections: [{ rows: [{ text: t('Lecture de la base VPS…'), detail: t('Elle se télécharge une fois (environ 8 Mo)'), icon: 'clock' }] }], actions: [{ label: t('Patiente…'), tone: 'quiet', run: () => undefined }], back: () => open(() => buildMain(editor)) }));
    void host.vpsGames().then((db) => open(() => (db ? buildResults(editor, db, text) : buildNoDb(editor))));
  }

  function buildNoDb(editor: TargetsEditor): Built {
    const back = () => open(() => buildMain(editor));
    return { heading: t('Chercher dans la base VPS'), icon: 'search', sections: [{ rows: [{ text: t('Base VPS indisponible'), detail: t('Connecte la borne à Internet pour la recevoir une première fois'), tone: 'error', icon: 'alert' }] }], actions: [{ label: t('Retour'), icon: 'back', run: back }], back };
  }

  function buildResults(editor: TargetsEditor, db: VpsDb, text: string): Built {
    const found = searchVps(db, text, 12);
    const back = () => open(() => buildMain(editor));
    return {
      heading: t('Chercher dans la base VPS'),
      icon: 'search',
      subheading: text,
      sections: [{ rows: found.length ? found.map((c, i) => ({ text: vpsLabel(c.game), detail: tn(vpsTableVersions(c.game).length, '{n} version de table', '{n} versions de table'), icon: 'tables' as const, action: i, pick: true })) : [{ text: t('Aucun jeu ne ressemble à « {text} »', { text }), tone: 'quiet' as const }] }],
      actions: [
        ...found.map((c, i) => ({ label: vpsLabel(c.game), key: `jeu-${i}`, opens: false as const, run: () => open(() => buildGame(editor, db, text, c.game)) })),
        { label: t('Chercher autre chose…'), icon: 'search' as const, run: () => ask(editor, text) },
        { label: t('Retour'), icon: 'back' as const, run: back },
      ],
      back,
    };
  }

  /** Le jeu choisi : toutes ses versions de table, ou une seule (auteur et version). */
  function buildGame(editor: TargetsEditor, db: VpsDb, text: string, game: VpsGame): Built {
    const versions = vpsTableVersions(game).slice(0, 30);
    const back = () => open(() => buildResults(editor, db, text));
    const take = (target: WorkTarget) => {
      const list = editor.get().filter((x) => !(x.vps === target.vps && (x.vpsVersion ?? '') === (target.vpsVersion ?? '')));
      if (list.length < WORK_TABLES_MAX) list.push(target);
      editor.put(list);
      open(() => buildMain(editor));
    };
    return {
      heading: vpsLabel(game),
      icon: 'tables',
      subheading: t('Pour quelle version de la table ?'),
      lead: t('Une création qui va avec le jeu entier se range sous « Toutes les versions ». Choisis une version quand elle ne va qu’avec elle.'),
      sections: [{ rows: [{ text: t('Toutes les versions de ce jeu'), detail: t('Le joueur utilise la table qu’il a'), icon: 'check', action: 0, pick: true }, ...versions.map((v, i) => ({ text: vpsVersionLabel(v), icon: 'tables' as const, action: i + 1, pick: true }))] }],
      actions: [
        { label: t('Toutes les versions de ce jeu'), key: 'toutes', run: () => take(vpsTarget(game)) },
        ...versions.map((v, i) => ({ label: vpsVersionLabel(v), key: `version-${i}`, run: () => take(vpsTarget(game, v)) })),
        { label: t('Retour'), icon: 'back' as const, run: back },
      ],
      back,
    };
  }

  return { build: buildMain };
}

export type CreatorTargets = ReturnType<typeof createCreatorTargets>;
