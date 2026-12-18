// Le Catalogue des créateurs quand une table change de version (chantier 7) : depuis l'écran de mise à jour d'une
// table (pastille « Mise à jour disponible »), « Compléments pour cette version » compare ce que le Catalogue propose
// à la NOUVELLE version de la table :
//   - ce que le joueur a déjà et qui ne va plus avec elle est signalé, avec son remplaçant s'il existe ;
//   - ce qui est fait pour la nouvelle version passe en premier, puis l'ordre du plan d'ajout (trois d'office,
//     « Voir tout » pour le reste).
// Rien ne s'installe tout seul : chaque proposition ouvre la fiche de la création (creator-work-menu.ts), où le joueur
// choisit. Rien ne se lit en partie ou pendant un chargement (`canRead`). Silencieux sans index du Catalogue.
//
// Le plan lui-même est pur (creator-update-fit.ts, core) ; ici : la reconnaissance des fichiers et l'écran.

// Index de recherche (18/12/2026) : `opens: false` marque un écran par donnée (une table, un fichier, un téléchargement, un créateur…), de geste ou de confirmation : rien à y chercher (system-index.ts).
import { planUpdateFit, suggestionsFor, t, tn, workKindLabel, type FitEntry, type FitSubject, type TableEntry, type TableUpdate, type UpdateFitPlan, type WorkSheet } from '@cyberpinball/core';
import type { CreatorCatalog } from './creator-catalog';
import type { CreatorFit } from './creator-fit-menu';
import type { CreatorRecognition } from './creator-recognition';
import type { Action, Built, Row, Section } from './library';
import type { MediaCard } from './library-medias';

export interface CreatorUpdateFitHost {
  library: { openCustom(build: () => Built, at?: number): void };
  catalog: Pick<CreatorCatalog, 'index'>;
  fit: Pick<CreatorFit, 'subjectOfEntry' | 'installedOf' | 'cardOf' | 'actionOf'>;
  recognition: Pick<CreatorRecognition, 'installed'>;
  /** Tous les fichiers de tables de ce PC. */
  tableFiles(): string[];
  /** Faux en partie ou pendant un chargement : aucun fichier n'est lu. */
  canRead(): boolean;
}

/** La table à sa nouvelle version, telle que le Catalogue la voit. */
export function updatedSubject(base: FitSubject, update: Pick<TableUpdate, 'game' | 'latest'>): FitSubject {
  const { latest, game } = update;
  const { version: _old, vpsFile: _oldFile, ...rest } = base;
  return { ...rest, vps: game.id, vpsFile: latest.id, ...(latest.version ? { version: latest.version } : {}), game };
}

export function createCreatorUpdateFit(host: CreatorUpdateFitHost) {
  const { library } = host;

  /** Combien de compléments vont avec la nouvelle version (sans lire un fichier) : la ligne de l'écran de mise à jour n'apparaît que s'il y en a. */
  const count = (table: TableEntry, update: Pick<TableUpdate, 'game' | 'latest'>): number => {
    const subject = updatedSubject(host.fit.subjectOfEntry(table, update.game), update);
    return suggestionsFor(host.catalog.index(), subject).filter((e) => e.fit.level !== 'autre-jeu').length;
  };

  /** Les créations dont le joueur a déjà des fichiers rangés pour cette table (empreintes mémorisées). */
  async function installedIds(subject: FitSubject, table: TableEntry): Promise<Set<string>> {
    const ids = new Set<string>();
    if (!host.canRead()) return ids;
    const files = host.tableFiles();
    for (const e of suggestionsFor(host.catalog.index(), subject)) {
      if (e.fit.level === 'autre-jeu' || !e.work.fiche) continue;
      const found = await host.recognition.installed(e.work.fiche as WorkSheet, files, [table.file]);
      if ([...found.values()].some((f) => f.presence === 'same')) ids.add(e.work.id);
    }
    return ids;
  }

  const here = (table: TableEntry, update: TableUpdate, back: () => void) => (): void => open(table, update, back);

  function open(table: TableEntry, update: TableUpdate, back: () => void): void {
    const subject = updatedSubject(host.fit.subjectOfEntry(table, update.game), update);
    const heading = t('Compléments pour cette version');
    const wait = (): Built => ({ heading, icon: 'tables', subheading: table.title, sections: [{ rows: [{ text: t('Lecture de ce que tu as déjà…'), icon: 'clock' }] }], actions: [{ label: t('Retour'), icon: 'back', run: back }], back });
    library.openCustom(wait);
    void installedIds(subject, table).then(
      (ids) => library.openCustom(() => build(table, update, subject, planUpdateFit(host.catalog.index(), subject, ids), back)),
      () => library.openCustom(() => build(table, update, subject, planUpdateFit(host.catalog.index(), subject, new Set()), back)),
    );
  }

  const kinds = (e: FitEntry): string => e.kinds.map((k) => workKindLabel(k)).join(' · ');

  function build(table: TableEntry, update: TableUpdate, subject: FitSubject, plan: UpdateFitPlan, back: () => void): Built {
    const actions: Action[] = [];
    const sections: Section[] = [];
    const again = here(table, update, back);
    const installed = host.fit.installedOf(table);
    if (plan.stale.length) {
      const rows: Row[] = plan.stale.map(({ entry, replacement }): Row => {
        const row: Row = {
          text: entry.work.titre,
          detail: replacement ? t('Remplaçant : {title}', { title: replacement.work.titre }) : t('Rien de plus récent dans le Catalogue pour l’instant'),
          badges: [t('Ne va plus avec cette version')],
          tone: replacement ? undefined : 'quiet',
          icon: 'alert',
        };
        if (replacement) {
          row.pick = true;
          row.action = actions.push(host.fit.actionOf(replacement, again, installed)) - 1;
        }
        return row;
      });
      sections.push({ title: tn(plan.stale.length, '{n} complément déjà installé à revoir', '{n} compléments déjà installés à revoir'), rows });
    }
    const cards: MediaCard[] = [];
    const group = t('Fait pour cette version');
    for (const e of plan.first) {
      cards.push({ ...host.fit.cardOf(e, group), action: actions.length });
      actions.push(host.fit.actionOf(e, again, installed));
    }
    if (plan.more > 0) {
      const facts = tn(plan.more, '{n} autre création', '{n} autres créations');
      cards.push({ group, title: t('Voir tout'), source: { label: t('Catalogue') }, facts, thumb: { kind: 'fallback', rotation: 0, text: `+${plan.more}` }, action: actions.length });
      actions.push({ label: t('Catalogue : voir tout'), detail: facts, opens: false as const, run: () => openAll(table, update, subject, plan, back) });
    }
    if (!plan.stale.length && !cards.length) sections.push({ rows: [{ text: t('Rien de nouveau dans le Catalogue pour cette version'), tone: 'quiet' }] });
    actions.push({ label: t('Retour'), icon: 'back', run: back });
    return {
      heading: t('Compléments pour cette version'),
      icon: 'tables',
      subheading: table.title,
      lead: t('Rien ne s’installe tout seul : tu choisis. Mets d’abord la table à jour, puis ses compléments.'),
      sections,
      media: cards.length ? { cards, gallery: true, aspect: '4 / 3' } : undefined,
      actions,
      back,
    };
  }

  function openAll(table: TableEntry, update: TableUpdate, subject: FitSubject, plan: UpdateFitPlan, back: () => void): void {
    const installed = host.fit.installedOf(table);
    const again = (): void => openAll(table, update, subject, plan, back);
    const up = here(table, update, back);
    library.openCustom(() => {
      const actions: Action[] = [];
      const cards: MediaCard[] = [];
      for (const e of plan.fresh) {
        cards.push({ ...host.fit.cardOf(e, kinds(e) || t('Catalogue')), action: actions.length });
        actions.push(host.fit.actionOf(e, again, installed));
      }
      actions.push({ label: t('Retour'), icon: 'back', run: up });
      return { heading: t('Compléments pour cette version'), icon: 'tables', subheading: table.title, sections: [], media: { cards, gallery: true, aspect: '4 / 3' }, actions, back: up };
    });
  }

  /** La ligne de l'écran de mise à jour d'une table : seulement s'il y a quelque chose à voir pour la nouvelle version. */
  function row(table: TableEntry, update: TableUpdate, back: () => void): Action | undefined {
    const n = count(table, update);
    if (!n) return undefined;
    return {
      label: t('Compléments pour cette version'),
      detail: tn(n, '{n} création du Catalogue va avec la nouvelle version : tu choisis, rien ne s’installe tout seul', '{n} créations du Catalogue vont avec la nouvelle version : tu choisis, rien ne s’installe tout seul'),
      icon: 'star',
      key: 'complements',
      opens: false as const, run: () => open(table, update, back),
    };
  }

  return { count, open, installedIds, row };
}

export type CreatorUpdateFit = ReturnType<typeof createCreatorUpdateFit>;
