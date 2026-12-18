// Le Catalogue des créateurs là où le joueur en a besoin : le plan d'ajout d'une table (« Ce qu'il faut »), les
// Parties du jeu d'une table installée, et « Va avec » depuis sa fiche. Une création qui complète une table (fronton,
// PuP-Pack, couleurs, sons, POV, médias…) y est proposée avec une pastille : « Va avec ta version », « Autre version »
// ou « Autre jeu ». Ordre décidé le 16/12/2026 (creator-fit.ts) : même jeu et même version d'abord, puis les versions
// plus récentes, puis les plus anciennes ; trois propositions d'office et « Voir tout » pour le reste ; « Autre jeu »
// en dernier, seulement dans « Voir tout ».
//
// Silencieux sans index du Catalogue (seuls les PC invités à l'avant-première le lisent) : rien ne change ailleurs.
// L'installation est celle de la fiche d'une création (creator-work-menu.ts) : téléchargement chez le créateur,
// empreinte, reconnaissance des fichiers déjà reçus ou installés.
//
// Vocabulaire : installer, jamais « partager ».

// Index de recherche (18/12/2026) : `opens: false` marque un écran par donnée (une table, un fichier, un téléchargement, un créateur…), de geste ou de confirmation : rien à y chercher (system-index.ts).
import { fitIdentityOf, firstSuggestions, pagePartsOf, suggestionsFor, t, tn, workKindLabel, type FitEntry, type FitSubject, type GamePart, type TableInfoFile, type VpsDb, type VpsGame, type VpsTableFile } from '@cyberpinball/core';
import type { CreatorCatalog } from './creator-catalog';
import type { CreatorWorkMenu } from './creator-work-menu';
import { fitLabel, fitSubjectOf, otherGameWarning, type InstalledTable } from './creator-work-targets';
import type { Action, Built, Section } from './library';
import type { MediaCard } from './library-medias';

export interface CreatorFitHost {
  library: { openCustom(build: () => Built, at?: number): void };
  catalog: Pick<CreatorCatalog, 'index'>;
  works: Pick<CreatorWorkMenu, 'openWork' | 'cover'>;
  /** La base VPS déjà reçue, sans rien télécharger. */
  vpsCached(): VpsDb | undefined;
}

/** Une proposition : sa carte, et l'action qu'elle ouvre (à ranger à l'index de `card.action`). */
export interface FitProposal {
  card: MediaCard;
  action: Action;
}

/** Une table de ce PC vue par ses fichiers .info (TableEntry de la bibliothèque). */
export interface FitTableEntry {
  file: string;
  title: string;
  info: TableInfoFile;
}

export function createCreatorFit(host: CreatorFitHost) {
  const group = (): string => t('Catalogue');

  const installedOf = (entry: FitTableEntry): InstalledTable => ({ file: entry.file, title: entry.title, ...fitIdentityOf(entry.info) });
  /** La table de ce PC, avec son jeu de la base VPS quand elle est déjà reçue ; `game` : le jeu trouvé d'après la table, quand son .info ne le dit pas. */
  const subjectOfEntry = (entry: FitTableEntry, game?: VpsGame): FitSubject => {
    const subject = fitSubjectOf(installedOf(entry), host.vpsCached());
    return !subject.vps && game ? { ...subject, vps: game.id, game } : subject;
  };
  /** Une version de table de la base VPS : le plan d'ajout d'une table pas encore là. */
  const subjectOfGame = (game: VpsGame, file?: VpsTableFile): FitSubject => ({ title: game.name, vps: game.id, ...(file ? { vpsFile: file.id, ...(file.version ? { version: file.version } : {}) } : {}), game });

  const entries = (subject: FitSubject, part?: GamePart): FitEntry[] => suggestionsFor(host.catalog.index(), subject, part);
  /** Combien de créations vont avec la table (son jeu) : « Autre jeu » ne compte pas, il n'est proposé qu'à qui le demande. */
  const count = (subject: FitSubject, part?: GamePart): number => entries(subject, part).filter((e) => e.fit.level !== 'autre-jeu').length;

  /** Les fichiers que le créateur donne par sa page seulement : pas d'installation en un geste, rien n'est installé d'office. */
  const pageNote = (e: FitEntry): string => {
    const n = pagePartsOf(e.work.fiche?.parties ?? []).length;
    if (!n) return '';
    return n === e.work.fiche!.parties.length ? t('Par la page du créateur') : tn(n, '{n} fichier par la page du créateur', '{n} fichiers par la page du créateur');
  };
  const kindsText = (e: FitEntry): string => [e.kinds.map((k) => workKindLabel(k)).join(' · '), pageNote(e)].filter(Boolean).join(' · ');

  function cardOf(e: FitEntry, groupLabel?: string): MediaCard {
    const label = fitLabel(e.fit.level);
    const other = e.fit.level === 'autre-jeu';
    return {
      ...(groupLabel ? { group: groupLabel } : {}),
      title: e.work.titre,
      source: { label: e.creator ? t('Catalogue · {creator}', { creator: e.creator }) : t('Catalogue') },
      ...(other ? { flag: { label: label.label, tone: label.tone } } : { state: { label: label.label, tone: label.tone } }),
      facts: kindsText(e),
      ...(other ? { extra: [otherGameWarning()] } : {}),
      thumb: host.works.cover(e.work),
    };
  }

  const actionOf = (e: FitEntry, back: () => void, table?: InstalledTable): Action => ({
    label: t('Catalogue : {title}', { title: e.work.titre }),
    detail: [e.creator, fitLabel(e.fit.level).label, pageNote(e)].filter(Boolean).join(' · '),
    opens: false as const, run: () => host.works.openWork(e.work, e.creator, back, table ? { table } : {}),
  });

  /**
   * Les propositions d'une table (ou d'une partie de la table), à ranger avec les autres cartes de l'écran : trois au plus,
   * puis « Voir tout » quand il y a plus. `back` réaffiche l'écran d'où l'on vient ; `table` : la table de ce PC visée.
   */
  function proposals(subject: FitSubject, part: GamePart | undefined, back: () => void, table?: InstalledTable): FitProposal[] {
    const { first, more } = firstSuggestions(entries(subject, part));
    const out: FitProposal[] = first.map((e) => ({ card: cardOf(e, group()), action: actionOf(e, back, table) }));
    if (more > 0) {
      const facts = tn(more, '{n} autre création', '{n} autres créations');
      out.push({
        card: { group: group(), title: t('Voir tout'), source: { label: t('Catalogue') }, facts, thumb: { kind: 'fallback', rotation: 0, text: `+${more}` } },
        action: { label: t('Catalogue : voir tout'), detail: facts, opens: false as const, run: () => openAll(subject, part, back, table) },
      });
    }
    return out;
  }

  /** Toutes les créations qui vont avec la table, par niveau : sa version, les autres versions, les autres jeux. */
  function openAll(subject: FitSubject, part: GamePart | undefined, back: () => void, table?: InstalledTable): void {
    const found = entries(subject, part);
    const here = (): void => openAll(subject, part, back, table);
    host.library.openCustom(() => {
      const actions: Action[] = [];
      const cards: MediaCard[] = [];
      const levels = [
        { level: 'version', title: t('Va avec ta version') },
        { level: 'autre-version', title: t('Autres versions de la table') },
        { level: 'autre-jeu', title: t('Autres jeux') },
      ] as const;
      for (const { level, title } of levels) {
        for (const e of found.filter((x) => x.fit.level === level)) {
          cards.push({ ...cardOf(e, title), action: actions.length });
          actions.push(actionOf(e, here, table));
        }
      }
      actions.push({ label: t('Retour'), icon: 'back', run: back });
      const sections: Section[] = found.length ? [] : [{ rows: [{ text: t('Rien dans le Catalogue pour cette table'), tone: 'quiet' }] }];
      return {
        heading: t('Catalogue : va avec cette table'),
        icon: 'tables',
        subheading: subject.title,
        lead: found.some((e) => e.fit.level === 'autre-jeu') ? t('Les créations d’un autre jeu sont en dernier : l’écran risque de ne pas suivre la partie.') : undefined,
        sections,
        media: found.length ? { cards, gallery: true, aspect: '4 / 3' } : undefined,
        actions,
        back,
      };
    });
  }

  return { subjectOfEntry, subjectOfGame, installedOf, count, proposals, openAll, cardOf, actionOf };
}

export type CreatorFit = ReturnType<typeof createCreatorFit>;
