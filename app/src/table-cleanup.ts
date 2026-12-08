// « Supprimer plusieurs tables » (30/11/2026, rapport d'un joueur) : cocher, vérifier la liste, puis tout
// mettre à la corbeille d'un coup. Rien ne bouge avant la confirmation, et une table refusée (fichier tenu
// par un autre programme) n'arrête pas les autres : le bilan la nomme et elle reste cochée.

import * as path from 'node:path';
import { applyOps, fileErrorText, formatSize, isFileLocked, isZenEmulator, removalPlan, removalTargets, sizeOf, t, TABLE_ENGINES, tn, trashDirFor, type Removal, type TableEntry, readInfo } from '@cyberpinball/core';
import type { Action, Built, Row } from './library';

export interface TableCleanupHost {
  tables(): TableEntry[];
  tablesDir(): string;
  trashRoot(): string;
  openCustom(build: () => Built, at?: number): void;
  cursor(): number;
  /** Opération longue : l'écran montre le message et ignore les touches. */
  task(message: string, work: () => Promise<void>): Promise<void>;
  /** Remplace le message de l'opération en cours. */
  progress(message: string): void;
  /** Les tables relues après le retrait. */
  reload(): void;
  notice(heading: string, lines: string[], then: () => void): void;
  /** Les programmes qui tiennent un fichier, quand Windows sait le dire. */
  holders(file: string): string[];
  back(): void;
}

export function createTableCleanup(host: TableCleanupHost) {
  const checked = new Set<string>();
  let bySize = false;
  /** Taille de chaque fichier ou dossier déjà mesuré. */
  const sizes = new Map<string, number>();
  const tableSizes = new Map<string, number>();
  /** Ce que les tables cochées mettraient à la corbeille, relevé à chaque coche : l'écran ne lit pas le disque en se construisant. */
  let selection: Removal[] = [];
  /** Ce qui partira, relevé à l'ouverture de la confirmation : exactement la liste montrée. */
  let confirmed: Removal[] = [];

  const pathSize = (target: string) => {
    let size = sizes.get(target);
    if (size === undefined) sizes.set(target, (size = sizeOf(target)));
    return size;
  };
  const removalSize = (removal: Removal) => removal.paths.reduce((sum, p) => sum + pathSize(p), 0);
  const planSize = (plan: Removal[]) => plan.reduce((sum, removal) => sum + removalSize(removal), 0);

  const sizeFor = (table: TableEntry) => {
    let size = tableSizes.get(table.file);
    if (size === undefined) {
      try {
        size = removalTargets(table, host.tablesDir()).paths.reduce((sum, p) => sum + pathSize(p), 0);
      } catch {
        size = 0; // Dossier parti pendant qu'on regarde.
      }
      tableSizes.set(table.file, size);
    }
    return size;
  };
  const playsLabel = (table: TableEntry) => {
    // Les parties de la borne, au disque : en mémoire, ce sont celles du joueur actif.
    const plays = readInfo(table.infoFile).User?.StartCount ?? 0;
    return plays ? tn(plays, 'Jouée {n} fois', 'Jouée {n} fois') : t('Jamais jouée');
  };
  const chosen = () => host.tables().filter((table) => checked.has(table.file));
  const byTitle = (a: TableEntry, b: TableEntry) => a.title.localeCompare(b.title, 'fr');

  /** Mesure d'abord la place prise par chaque table. */
  async function open(): Promise<void> {
    checked.clear();
    selection = [];
    sizes.clear();
    tableSizes.clear();
    await host.task(t('Mesure de la place prise par tes tables…'), async () => {
      await measure();
      host.openCustom(build, 0);
    });
  }

  /** Relève ce que les tables cochées emportent, tailles comprises. */
  function select(): void {
    selection = removalPlan(chosen(), host.tablesDir());
    planSize(selection);
  }

  const redraw = () => {
    select();
    host.openCustom(build, host.cursor());
  };

  /** La place prise par chaque table, en laissant l'écran respirer entre deux. */
  async function measure(): Promise<void> {
    const list = host.tables();
    let shown = Date.now();
    for (const [i, table] of list.entries()) {
      if (Date.now() - shown > 150) {
        host.progress(t('Mesure de la place prise par tes tables… ({i}/{count})', { i: i + 1, count: list.length }));
        await new Promise((resolve) => setTimeout(resolve, 0));
        shown = Date.now();
      }
      sizeFor(table);
    }
  }

  function build(): Built {
    const list = [...host.tables()].sort((a, b) => (bySize ? sizeFor(b) - sizeFor(a) : byTitle(a, b)));
    const actions: Action[] = [];
    const rows: Row[] = list.map((table) => {
      const on = checked.has(table.file);
      const action =
        actions.push({
          label: table.title,
          key: `table:${table.file}`,
          run: () => {
            if (on) checked.delete(table.file);
            else checked.add(table.file);
            redraw();
          },
        }) - 1;
      return {
        text: table.title,
        detail: [table.manufacturer, table.year, table.version, formatSize(sizeFor(table))].filter(Boolean).join(' · '),
        badges: [on ? t('Cochée') : playsLabel(table)],
        tone: on ? 'error' : undefined,
        icon: on ? 'check' : 'tables',
        action,
        pick: true,
      };
    });
    const picked = chosen();
    const size = picked.length ? formatSize(planSize(selection)) : '';
    actions.push({
      label: picked.length ? tn(picked.length, 'Mettre la table cochée à la corbeille', 'Mettre les {n} tables cochées à la corbeille') : t('Aucune table cochée'),
      detail: picked.length ? t('{size} · la liste est montrée avant', { size }) : t('Valider sur une table la coche ou la décoche'),
      icon: 'trash',
      tone: picked.length ? 'error' : undefined,
      key: 'trash',
      run: () => {
        if (!picked.length) return redraw();
        select();
        confirmed = selection;
        host.openCustom(buildConfirm, 0);
      },
    });
    if (picked.length) actions.push({ label: t('Tout décocher'), icon: 'broom', key: 'none', run: () => (checked.clear(), redraw()) });
    actions.push({
      label: bySize ? t('Trier par titre') : t('Trier par place prise'),
      detail: bySize ? t('Maintenant : les plus lourdes d’abord') : t('Maintenant : par titre'),
      icon: 'filter',
      key: 'sort',
      run: () => ((bySize = !bySize), redraw()),
    });
    actions.push({ label: t('Retour'), icon: 'back', key: 'back', run: () => host.back() });
    return {
      heading: t('Supprimer plusieurs tables'),
      icon: 'trash',
      subheading: [tn(list.length, '{n} table', '{n} tables'), picked.length ? tn(picked.length, '{n} cochée · {size}', '{n} cochées · {size}', { size }) : undefined].filter(Boolean).join(' · '),
      lead: t('Coche les tables à retirer. Rien ne part avant la confirmation.'),
      sections: [{ title: t('Tes tables'), rows }],
      actions,
      back: () => host.back(),
      listStart: t('cocher ou décocher la table'),
    };
  }

  const titles = (removal: Removal) => removal.entries.map((e) => (e.version ? `${e.title} (${e.version})` : e.title)).join(', ');
  const count = (plan: Removal[]) => plan.reduce((sum, removal) => sum + removal.entries.length, 0);

  function buildConfirm(): Built {
    const plan = [...confirmed].sort((a, b) => byTitle(a.entries[0]!, b.entries[0]!));
    const n = count(plan);
    const cancel = () => redrawList('trash');
    const games = [...new Set(plan.flatMap((removal) => removal.entries.flatMap((e) => (isZenEmulator(e.emulator) ? [TABLE_ENGINES[e.emulator].short] : []))))];
    const lead = [t('Rien n’est effacé : tout part dans la corbeille ({trash}), d’où l’on peut le récupérer. La place n’est vraiment libérée que lorsque tu vides ce dossier.', { trash: host.trashRoot() })];
    if (games.length) lead.push(t('Les tables de {games} quittent seulement le front-end : elles restent dans leur jeu.', { games: games.join(', ') }));
    return {
      heading: tn(n, 'Mettre cette table à la corbeille ?', 'Mettre ces {n} tables à la corbeille ?'),
      icon: 'trash',
      lead: lead.join(' '),
      sections: [
        {
          title: t('Ce qui part'),
          rows: plan.map((removal) => ({
            text: titles(removal),
            detail: removal.whole
              ? t('Dossier {folder} · {size}', { folder: path.relative(host.tablesDir(), removal.paths[0]!), size: formatSize(removalSize(removal)) })
              : tn(removal.paths.length, 'Un fichier, les autres versions restent · {size}', '{n} fichiers, les autres versions restent · {size}', { size: formatSize(removalSize(removal)) }),
            badges: removal.entries.length === 1 ? [playsLabel(removal.entries[0]!)] : [],
          })),
        },
        { rows: [{ text: t('Total : {size}', { size: formatSize(planSize(plan)) }), tone: 'quiet' }] },
      ],
      actions: [
        { label: t('Annuler'), run: cancel },
        { label: tn(n, 'Mettre à la corbeille', 'Mettre les {n} tables à la corbeille'), tone: 'error', run: () => remove(plan) },
      ],
      back: cancel,
    };
  }

  /** La liste, le curseur sur l'action `key`. */
  function redrawList(key: string): void {
    host.openCustom(build, Math.max(0, build().actions.findIndex((a) => a.key === key)));
  }

  async function remove(plan: Removal[]): Promise<void> {
    const n = count(plan);
    await host.task(tn(n, 'Mise à la corbeille…', 'Mise à la corbeille de {n} tables…'), async () => {
      const failed: string[] = [];
      let moved = 0;
      for (const [i, removal] of plan.entries()) {
        if (plan.length > 1) host.progress(t('Mise à la corbeille… ({i}/{count}) {title}', { i: i + 1, count: plan.length, title: removal.entries[0]!.title }));
        await new Promise((resolve) => setTimeout(resolve, 0));
        try {
          const trashDir = trashDirFor(host.trashRoot(), `Table ${removal.entries[0]!.title}`); // i18n-ignore : nom de dossier
          applyOps(removal.paths.map((p) => ({ op: 'trash', path: p })), { trashDir });
          moved += removal.entries.length;
          for (const entry of removal.entries) checked.delete(entry.file);
        } catch (error) {
          const file = (error as { path?: string }).path;
          console.warn(`Mise à la corbeille refusée : ${(error as Error).message}`); // i18n-ignore : journal
          failed.push(t('« {title} » est restée : {reason}', { title: titles(removal), reason: fileErrorText(error, file && isFileLocked(error) ? host.holders(file) : []) }));
        }
      }
      sizes.clear();
      tableSizes.clear();
      host.reload();
      await measure();
      select();
      const heading = moved ? tn(moved, 'Une table est dans la corbeille', '{n} tables sont dans la corbeille') : t('Aucune table n’a pu être retirée');
      const lines = [...(moved ? [host.trashRoot()] : []), ...failed, ...(failed.length && chosen().length ? [t('Les tables restées sont encore cochées : tu peux réessayer.')] : [])];
      host.notice(heading, lines, () => (host.tables().length ? redrawList(failed.length ? 'trash' : 'sort') : host.back()));
    });
  }

  return { open };
}
