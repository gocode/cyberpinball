// Écran « Tables à confirmer » : les questions de l'import en masse gardées pour plus tard
// (a-confirmer.ts du cœur : la liste, ses règles, ses corrections). Chaque table garde le choix qui a été
// installé ; on l'accepte, on en prend un autre (le .info, le PuP-Pack ou l'ancienne version sont
// corrigés sur place, rien n'est réimporté), ou on accepte tout un lot. La liste se relit contre les
// tables à chaque ouverture : une table supprimée, ou déjà réglée ailleurs, en sort d'elle-même.
// Aucun import d'electron ni de library.ts : l'appelant donne ce dont l'écran a besoin.

// Index de recherche (18/12/2026) : `opens: false` marque un écran par donnée (une table, un fichier, un téléchargement, un créateur…), de geste ou de confirmation : rien à y chercher (system-index.ts).
import * as path from 'node:path';
import {
  addConfirm,
  applyOps,
  checkConfirm,
  confirmKindLabel,
  loadConfirm,
  pupSettleOps,
  removeConfirm,
  saveConfirm,
  samePath,
  t,
  tn,
  versionSettleOps,
  vpsSettleOps,
  type ConfirmChoice,
  type ConfirmEntry,
  type FileOp,
  type PupCabinet,
  type TableEntry,
} from '@cyberpinball/core';
import type { Action, Built, Row, Section } from './library-types';

/** Lignes montrées par page : 1 500 tables ne se montrent pas d'un bloc. */
export const CONFIRM_PAGE = 40;

export interface ToConfirmHost {
  dataDir: string;
  tables(): TableEntry[];
  cabinet(): PupCabinet | undefined;
  /** Dossier de la corbeille pour ce que le réglage remplace. */
  trashDir(label: string): string;
  reload(): void;
  /** Ouvre un écran fourni (library.openCustom) ; `at` : le rang du curseur. */
  show(build: () => Built, at?: number): void;
  /** Rend la main à l'écran qui a ouvert la liste. */
  leave(): void;
  broadcast(): void;
  /** Une ligne de plus sous la liste (les tables à vérifier avant leur première partie). */
  also?(): { row: Omit<Row, 'action'>; action: Action } | undefined;
}

export interface ToConfirm {
  /** Combien de tables attendent (sans relire les tables : le fichier seulement). */
  count(): number;
  /** Après un import : les questions restées ouvertes du plan, gardées. Rend leur nombre. */
  record(entries: ConfirmEntry[]): number;
  /** L'écran de la liste. */
  open(back: () => void): void;
  /** Lignes pour un entonnoir : « Tables à confirmer (N) ». */
  entry(back: () => void): { row: Omit<Row, 'action'>; action: Action } | undefined;
}

export function createToConfirm(host: ToConfirmHost): ToConfirm {
  let page = 0;
  let notice: Row | undefined;

  const store = () => loadConfirm(host.dataDir);

  /** La liste relue contre les tables : ce qui n'a plus d'objet s'en va, et le dit. */
  function checked(): { entries: ConfirmEntry[]; dropped: number } {
    const before = store();
    const result = checkConfirm(before);
    const dropped = result.gone.length + result.settled.length;
    if (dropped) saveConfirm(host.dataDir, result.store);
    return { entries: result.store.entries, dropped };
  }

  function entryOf(e: ConfirmEntry): TableEntry | undefined {
    const tables = host.tables();
    return (e.file ? tables.find((x) => samePath(x.file, e.file!)) : undefined) ?? tables.find((x) => samePath(x.folder, e.folder));
  }

  /** Les corrections d'un choix. Vide : rien à faire (accepter, ou le choix n'a plus de quoi s'appliquer). */
  function opsFor(e: ConfirmEntry, choice: ConfirmChoice): FileOp[] {
    if (choice.id === e.proposed.id) return [];
    if (e.kind === 'vps') return vpsSettleOps(e, choice);
    if (e.kind === 'version') return versionSettleOps(e, choice);
    const table = entryOf(e);
    return table ? pupSettleOps(e, table, choice.id, host.cabinet()) : [];
  }

  function settle(e: ConfirmEntry, choice: ConfirmChoice): void {
    const ops = opsFor(e, choice);
    if (choice.id !== e.proposed.id && !ops.length) {
      notice = { text: t('« {title} » : ce choix n’a pas pu être appliqué', { title: e.title }), detail: t('Les fichiers de la table ont changé depuis l’import. La question reste à régler.'), tone: 'warning' };
      return;
    }
    if (ops.length) applyOps(ops, { trashDir: host.trashDir(`À confirmer ${e.title}`) }); // i18n-ignore : nom de dossier
    saveConfirm(host.dataDir, removeConfirm(store(), [e.id]));
    notice = { text: t('« {title} » est réglée', { title: e.title }), detail: choice.label, tone: 'ok' };
    if (ops.length) host.reload();
  }

  function acceptAll(ids: string[]): void {
    saveConfirm(host.dataDir, removeConfirm(store(), ids));
    notice = { text: tn(ids.length, '{n} table acceptée comme installée', '{n} tables acceptées comme installées'), tone: 'ok' };
  }

  function detail(id: string, back: () => void): Built {
    const e = store().entries.find((x) => x.id === id);
    const home = () => host.show(() => list(back));
    if (!e) return { heading: t('Table introuvable'), sections: [], actions: [{ label: t('Retour'), run: home }], back: home };
    const done = () => {
      host.show(() => list(back));
    };
    const actions: Action[] = [
      { label: t('Garder le choix installé'), detail: e.proposed.label, tone: 'ok', icon: 'check', run: () => { settle(e, e.proposed); done(); } },
      ...e.alternatives.map((alt): Action => ({ label: alt.label, detail: alt.detail, run: () => { settle(e, alt); done(); } })),
    ];
    const rows: Row[] = [{ text: path.basename(e.folder), detail: e.folder, badges: [confirmKindLabel(e.kind)] }];
    return {
      heading: e.title,
      subheading: confirmKindLabel(e.kind),
      lead:
        e.kind === 'vps'
          ? t('La base VPS propose plusieurs jeux pour ces fichiers ; la table a été installée avec le nom déduit des fichiers. Le jeu choisi corrige son nom et ses informations, ses fichiers ne bougent pas.')
          : e.kind === 'pup'
            ? t('Le pack propose plusieurs dispositions des écrans. Le choix installé vient de la borne ; une autre option recopie ses fichiers dans le pack, comme sur la fiche de la table.')
            : t('Cette table est une autre version d’un jeu déjà installé : les deux sont gardées. Tu peux mettre l’ancienne à la corbeille.'),
      sections: [{ title: t('Table'), rows }],
      actions,
      back: home,
    };
  }

  function list(back: () => void): Built {
    const { entries, dropped } = checked();
    const lastPage = Math.max(0, Math.ceil(entries.length / CONFIRM_PAGE) - 1);
    page = Math.min(page, lastPage);
    const shown = entries.slice(page * CONFIRM_PAGE, (page + 1) * CONFIRM_PAGE);
    const actions: Action[] = [];
    const rows: Row[] = [];
    if (entries.length) {
      actions.push({ label: t('Tout accepter'), detail: tn(entries.length, '{n} table garde le choix installé', '{n} tables gardent le choix installé'), tone: 'ok', icon: 'check', run: () => { acceptAll(entries.map((e) => e.id)); host.show(() => list(back), 0); } });
      if (entries.length > shown.length) actions.push({ label: t('Accepter cette page'), detail: tn(shown.length, '{n} table', '{n} tables'), run: () => { acceptAll(shown.map((e) => e.id)); host.show(() => list(back), 0); } });
    }
    for (const e of shown) {
      rows.push({ text: e.title, detail: `${confirmKindLabel(e.kind)} · ${e.proposed.label}`, badges: [t('à confirmer')], tone: 'warning', pick: true, action: actions.length });
      actions.push({ label: e.title, detail: `${confirmKindLabel(e.kind)} · ${e.proposed.label}`, key: e.id, opens: false as const, run: () => host.show(() => detail(e.id, back)) });
    }
    if (page > 0) actions.push({ label: t('Page précédente'), run: () => { page--; host.show(() => list(back), 0); } });
    if (page < lastPage) actions.push({ label: t('Page suivante'), detail: t('Page {n} sur {total}', { n: page + 2, total: lastPage + 1 }), run: () => { page++; host.show(() => list(back), 0); } });
    const also = host.also?.();
    const alsoRow: Row | undefined = also ? { ...also.row, action: actions.length } : undefined;
    if (also) actions.push(also.action);
    actions.push({ label: t('Retour'), run: back });
    const sections: Section[] = [];
    if (notice) sections.push({ rows: [notice] });
    if (dropped) sections.push({ rows: [{ text: tn(dropped, '{n} table sortie de la liste', '{n} tables sorties de la liste'), detail: t('Supprimée, ou déjà réglée ailleurs.'), tone: 'quiet' }] });
    sections.push({ title: entries.length ? tn(entries.length, '{n} table à confirmer', '{n} tables à confirmer') : undefined, rows: entries.length ? rows : [{ text: t('Aucune table à confirmer'), tone: 'quiet' }], ...(entries.length > shown.length ? { more: entries.length - shown.length } : {}) });
    if (alsoRow) sections.push({ rows: [alsoRow] });
    notice = undefined;
    return {
      heading: t('Tables à confirmer'),
      lead: t('Ces tables sont installées avec le choix le plus probable. Accepte-le, choisis-en un autre, ou accepte tout : rien n’est réimporté.'),
      sections,
      actions,
      back,
    };
  }

  return {
    count: () => checkedCount(),
    record(entries) {
      if (!entries.length) return 0;
      saveConfirm(host.dataDir, addConfirm(store(), entries));
      return entries.length;
    },
    open(back) {
      page = 0;
      host.show(() => list(back));
    },
    entry(back) {
      const n = checkedCount();
      if (!n) return undefined;
      return {
        row: { text: t('Tables à confirmer'), detail: tn(n, '{n} table attend un choix', '{n} tables attendent un choix'), tone: 'warning', badges: [String(n)] },
        action: { label: t('Tables à confirmer'), detail: tn(n, '{n} table', '{n} tables'), icon: 'check', attention: true, run: () => { page = 0; host.show(() => list(back)); } },
      };
    },
  };

  /** Le nombre de la liste relue contre les tables : une table supprimée ne compte plus. */
  function checkedCount(): number {
    return checked().entries.length;
  }
}
