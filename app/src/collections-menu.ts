// Collections du menu des tables (packages/core/src/collections.ts) : la collection active, la
// table gardée dans chacune, les MagnaSave qui passent à la voisine, la liste montrée quelques
// secondes, et le mode invité qui peut en imposer une.
//
// La table choisie reste une table de toutes les tables (frontend.ts, state.index) ; la roue,
// la liste, le compteur et le mode attente ne montrent que celles de la collection active.

// Index de recherche (18/12/2026) : `opens: false` marque un écran par donnée (une table, un fichier, un téléchargement, un créateur…), de geste ou de confirmation : rien à y chercher (system-index.ts).
import {
  applyPopperCollections,
  arrangeMyCollections,
  AUTO_FAMILIES,
  buildCollections,
  findCollection,
  isAutomaticCollection,
  isCollectionHidden,
  isFavorite,
  loadCollections,
  moveMyCollection,
  saveCollections,
  setAllCollectionsHidden,
  setCollectionHidden,
  shelfView,
  ShelfMemory,
  stepCollection,
  type ArrangedCollection,
  type AutoFamily,
  type Collection,
  type CollectionsSettings,
  type HiddenKey,
  type PopperCollectionPlan,
  type PopperCollectionResult,
  addMyCollection,
  renameMyCollection,
  removeMyCollection,
  setTableInMyCollection,
  t,
  tn,
  type FriendsShelf,
  type ShelfView,
  type TableEntry,
} from '@cyberpinball/core';
import type { Action, Built, ProvidedSystemItem, Row, Section } from './library';
import type { MedallionPosterView } from './community-menu';

/** Collections nommées au plus sur l'affiche du médaillon ; au-delà, « +3 ». */
const POSTER_OTHERS = 4;

/**
 * L'affiche du médaillon Collections (13/11/2026), sur le modèle de celle de la Communauté
 * (app/renderer/community.js) : la marque, le grand titre, le nombre de collections et de tables, la
 * collection montrée par la roue, quelques autres ; « Start · Choisir une collection » au fronton.
 */
export function collectionsPoster(collections: Pick<CollectionsMenu, 'list' | 'current'>): MedallionPosterView {
  const list = collections.list().filter((c) => c.tables.length);
  const current = collections.current();
  const all = list.find((c) => c.id === 'all') ?? current;
  const others = list.filter((c) => c.id !== current.id);
  const named = others.slice(0, POSTER_OTHERS).map((c) => c.label);
  const more = others.length - named.length;
  return {
    edition: t('Toutes tes tables, rangées'),
    label: t('Ta borne. Tes tables.'),
    title: t('COLLECTIONS'),
    stats: [tn(list.length, '{n} collection', '{n} collections'), tn(all.tables.length, '{n} table', '{n} tables')].join(' · '),
    empty: false,
    eyebrow: t('Affichée sur la roue'),
    heading: `${current.label} · ${tn(current.tables.length, '{n} table', '{n} tables')}`,
    ...(named.length ? { detail: t('Aussi : {names}', { names: [...named, ...(more ? [`+${more}`] : [])].join(', ') }) } : {}),
    tagline: t('Favoris, fabricants, décennies, les tiennes.'),
    start: t('Valider'),
    open: t('Choisir une collection'),
  };
}

/**
 * Menu système > Tables > Collections (à la racine, et dans Tables) : la même liste que les MagnaSave, à
 * choisir aux flippers et à Start, pour une borne dont les MagnaSave ne répondent pas (PinCab,
 * 06-10/11/2026). Une collection vide reste dans la liste, grisée avec sa raison ; Start n'y fait
 * rien. En dessous : créer une collection personnelle, gérer les siennes, et choisir les boutons
 * qui changent de collection sur la roue.
 */
export function createCollectionsItem(host: {
  collections: CollectionsMenu;
  library: {
    openCustom(build: () => Built, at?: number): void;
    openSystem(): void;
    leave(): void;
    openPrompt(heading: string, label: string, value: string, done: (value: string | undefined) => void, lead?: string): void;
    /** « Reprendre les listes de Popper » (popper-collections-menu.ts) ; `back` y ramène. */
    openPopperCollections?(back: () => void): void;
  };
  /** Les boutons qui changent de collection, en clair (« MagnaSave gauche / droit », « Bouton 9 / 10 du joystick »), ou undefined : aucun. */
  keysLabel(): string | undefined;
  /** Choisir les boutons des collections : l'écran qui attend les deux appuis ; `back` y ramène. */
  captureKeys(back: () => void): void;
  /** Table surprise : l'exclusion d'une collection du tirage de « Toutes les tables » ; undefined en mode invité. */
  surprise?(): { excluded(id: string): boolean; action(id: string, refresh: () => void): Action } | undefined;
}): ProvidedSystemItem & { openFromWheel(back: () => void, shown: () => void): void } {
  const lib = host.library;
  /**
   * Ouverte par le médaillon Collections de la roue : Exit (Retour) ramène au médaillon, une
   * collection choisie s'affiche sur la roue, sur sa table (`shown`) ; sans lui, le menu système.
   */
  let wheel: { back: () => void; shown: () => void } | undefined;
  const groupTitle = (g: string) => (g === 'mine' ? t('Mes collections') : g === 'engine' ? t('Types de jeu') : g === 'maker' ? t('Fabricants') : g === 'decade' ? t('Décennies') : undefined);

  function open(): void {
    wheel = undefined;
    show();
  }

  function show(): void {
    lib.openCustom(build, Math.max(0, host.collections.list().findIndex((c) => c.id === host.collections.current().id)));
  }

  function build(): Built {
    const from = wheel;
    const back = from ? from.back : () => lib.openSystem();
    const current = host.collections.current().id;
    // Une ligne par collection, sous son intertitre, reliée à son action : la liste se parcourt aux
    // flippers, Start l'affiche sur la roue (comme « Jouer avec un ami »).
    const actions: Action[] = [];
    const sections: Section[] = [];
    let group: string | undefined;
    const surprise = host.surprise?.();
    for (const c of host.collections.list()) {
      if (c.group !== group || !sections.length) {
        group = c.group;
        const title = groupTitle(c.group);
        sections.push({ ...(title ? { title } : {}), rows: [] });
      }
      const count = c.tables.length;
      const index =
        actions.push({
          label: c.label,
          key: `collection:${c.id}`,
          run: () => {
            if (!count && !host.collections.protectedEntry?.(c.id)) return;
            host.collections.choose(c.id, () => { if (from) from.shown(); else lib.leave(); });
          },
        }) - 1;
      const detail = count ? [tn(count, '{n} table', '{n} tables'), c.id === current ? t('affichée sur la roue') : undefined, c.detail, surprise?.excluded(c.id) ? t('hors tirage') : undefined].filter(Boolean).join(' · ') : (c.reason ?? '');
      sections[sections.length - 1]!.rows.push({ text: c.label, detail, icon: c.icon as Row['icon'], tone: !count ? 'quiet' : c.id === current ? 'ok' : undefined, action: index, pick: true });
    }
    const reopen = () => lib.openCustom(build);
    actions.push({
      label: t('Nouvelle collection…'),
      detail: t('Un nom, puis « Favoris et collections… » sur la fiche de chaque table'),
      icon: 'plus',
      run: () =>
        lib.openPrompt(t('Nouvelle collection'), t('Nom de la collection'), '', (name) => {
          if (name?.trim()) host.collections.addMine(name);
          reopen();
        }),
    });
    // Pour qui vient de PinUP Popper : ses listes de lecture deviennent des collections (sans les refaire à la main).
    if (lib.openPopperCollections && !host.collections.locked()) {
      actions.push({ label: t('Reprendre les listes de Popper…'), detail: t('Une collection par liste de lecture de PinUP Popper, avec les tables déjà dans la borne'), icon: 'import', run: () => lib.openPopperCollections!(() => lib.openCustom(build)) });
    }
    if (host.collections.mine().length) actions.push({ label: t('Gérer mes collections…'), detail: t('Renommer, supprimer, ranger en sous-collections'), icon: 'edit', opens: false as const, run: () => openManage(reopen) });
    if (!host.collections.locked()) {
      const hidden = host.collections.all().filter((c) => host.collections.hidden(c.id)).length;
      actions.push({ label: t('Collections automatiques…'), detail: hidden ? tn(hidden, '{n} masquée · Valider pour choisir celles qui s’affichent', '{n} masquées · Valider pour choisir celles qui s’affichent') : t('Favoris, Récentes, fabricants, décennies… : choisir celles qui s’affichent'), icon: 'eye', opens: false as const, run: () => openAutomatic(reopen) });
    }
    if (surprise) actions.push({ label: t('Exclure du tirage…'), detail: t('Table surprise : les collections dont les tables ne sortent pas dans Toutes les tables'), icon: 'shuffle', opens: false as const, run: () => openSurprise(reopen) });
    const keys = host.keysLabel();
    actions.push({
      label: t('Boutons des collections'),
      detail: keys ? t('{keys} sur la roue · Valider pour en choisir d’autres', { keys }) : t('Aucun bouton pour l’instant : Valider pour en choisir deux'),
      tone: keys ? undefined : 'warning',
      icon: 'button',
      run: () => host.captureKeys(reopen),
    });
    actions.push({ label: t('Retour'), icon: 'back', run: back });
    return {
      heading: t('Collections'),
      icon: 'star',
      lead: from ? t('Valider affiche la collection sur la roue ; Retour revient au médaillon.') : t('La roue ne montre que les tables de la collection choisie. Valider l’affiche ; sur la roue, les boutons des collections passent de l’une à l’autre.'),
      sections,
      actions,
      back,
    };
  }

  const familyTitle = (f: AutoFamily) => (f === 'engine' ? t('Tous les types de jeu') : f === 'maker' ? t('Tous les fabricants') : t('Toutes les décennies'));

  /**
   * Collections automatiques (27/12/2026) : celles que Cyber Pinball fait seul, à masquer une à une ou
   * par famille ; Valider bascule. Une famille masquée ne montre que sa ligne. Masquée, une collection
   * quitte la liste, les MagnaSave, le téléphone et l'affiche ; le mode invité et la protection qui
   * la nomment continuent de valoir.
   */
  function openAutomatic(up: () => void): void {
    const build = (): Built => {
      const actions: Action[] = [];
      const all = host.collections.all().filter((c) => isAutomaticCollection(c.id));
      const row = (key: HiddenKey, label: string, icon: string | undefined, count?: number): Row => {
        const out = host.collections.hidden(key);
        const index: number = actions.push({ label, key: `shown:${key}`, run: () => { host.collections.setHidden(key, !out); lib.openCustom(build, index); } }) - 1;
        return { text: label, detail: [out ? t('Masquée') : t('Affichée'), count === undefined ? undefined : tn(count, '{n} table', '{n} tables')].filter(Boolean).join(' · '), icon: (out ? 'eye-off' : icon) as Row['icon'], tone: out ? 'quiet' : undefined, action: index, pick: true };
      };
      const one = (c: Collection<TableEntry>) => row(c.id, c.label, c.icon, c.tables.length);
      const sections: Section[] = [{ rows: all.filter((c) => c.group === 'fixed').map(one) }];
      for (const family of AUTO_FAMILIES) {
        const members = all.filter((c) => c.group === family);
        if (!members.length) continue;
        sections.push({ title: groupTitle(family), rows: [row(`family:${family}`, familyTitle(family), members[0]!.icon), ...(host.collections.hidden(`family:${family}`) ? [] : members.map(one))] });
      }
      const out = all.filter((c) => host.collections.hidden(c.id)).length;
      if (out < all.length) actions.push({ label: t('Tout masquer'), detail: t('Restent Toutes les tables et tes collections'), icon: 'eye-off', run: () => { host.collections.setHidden('*', true); lib.openCustom(build); } });
      if (out) actions.push({ label: t('Tout afficher'), icon: 'eye', run: () => { host.collections.setHidden('*', false); lib.openCustom(build); } });
      actions.push({ label: t('Retour'), icon: 'back', run: up });
      return {
        heading: t('Collections automatiques'),
        icon: 'eye',
        lead: t('Celles que Cyber Pinball fait seul. Une collection masquée quitte la liste et les boutons de la roue ; ses tables restent dans Toutes les tables.'),
        sections,
        actions,
        back: up,
      };
    };
    lib.openCustom(build);
  }

  /**
   * Table surprise (26/11/2026) : toutes les collections, sauf Toutes les tables, sous leurs intertitres,
   * chacune « Oui » si ses tables ne sortent pas d'un tirage dans Toutes les tables ; Start bascule.
   */
  function openSurprise(up: () => void): void {
    const build = (): Built => {
      const surprise = host.surprise?.();
      const actions: Action[] = [];
      const sections: Section[] = [];
      let group: string | undefined;
      for (const c of surprise ? host.collections.all() : []) {
        if (c.id === 'all') continue;
        if (c.group !== group || !sections.length) {
          group = c.group;
          const title = groupTitle(c.group);
          sections.push({ ...(title ? { title } : {}), rows: [] });
        }
        const toggle = surprise!.action(c.id, () => lib.openCustom(build, index));
        const index = actions.push({ ...toggle, label: c.label, key: `surprise:${c.id}` }) - 1;
        const out = surprise!.excluded(c.id);
        sections[sections.length - 1]!.rows.push({ text: c.label, detail: out ? t('Oui') : t('Non'), icon: c.icon as Row['icon'], tone: out ? 'warning' : undefined, action: index, pick: true });
      }
      actions.push({ label: t('Retour'), icon: 'back', run: up });
      return {
        heading: t('Exclure du tirage de Toutes les tables'),
        icon: 'shuffle',
        lead: t('Table surprise : les tables d’une collection marquée Oui ne sortent pas quand on tire dans Toutes les tables. Tirer dans la collection elle-même reste possible.'),
        sections,
        actions,
        back: up,
      };
    };
    lib.openCustom(build);
  }

  const contents = (m: ArrangedCollection) => [tn(m.held.length, '{n} table', '{n} tables'), m.children ? tn(m.children, '{n} sous-collection', '{n} sous-collections') : undefined].filter(Boolean).join(' · ');

  /** Ranger une collection dans une autre (un seul niveau), ou la remettre au premier. */
  function openMove(id: string, up: () => void): void {
    const mine = host.collections.mine();
    const from = mine.find((m) => m.id === id)?.parent;
    const targets = mine.filter((m) => !m.parent && m.id !== id && host.collections.mayEdit(m.id));
    const build = (): Built => {
      const actions: Action[] = [];
      const pick = (label: string, to: string | undefined, detail?: string): Row => {
        const index = actions.push({ label, key: `into:${to ?? ''}`, run: () => { host.collections.moveMine(id, to); up(); } }) - 1;
        return { text: label, detail: to === from ? t('Sa place actuelle') : detail, icon: to ? 'list' : 'star', tone: to === from ? 'ok' : undefined, action: index, pick: true };
      };
      const rows = [pick(t('Au premier niveau'), undefined, t('Dans aucune autre collection')), ...targets.map((m) => pick(m.name, m.id, contents(m)))];
      actions.push({ label: t('Retour'), icon: 'back', run: up });
      return { heading: t('Ranger dans une collection'), icon: 'list', subheading: mine.find((m) => m.id === id)?.name, lead: t('La collection choisie montrera aussi les tables de celle-ci.'), sections: [{ rows }], actions, back: up };
    };
    lib.openCustom(build, Math.max(0, targets.findIndex((m) => m.id === from) + 1));
  }

  /** Mes collections : une ligne chacune ; Start ouvre ce qu'on peut en faire. */
  function openManage(up: () => void): void {
    const build = (): Built => {
      const actions: Action[] = [];
      const rows: Row[] = host.collections.mine().map((m) => {
        const index = actions.push({ label: m.label, key: `mine:${m.id}`, opens: false as const, run: () => openOne(m.id, () => lib.openCustom(build)) }) - 1;
        return { text: m.label, detail: contents(m), icon: 'list', action: index, pick: true };
      });
      actions.push({ label: t('Retour'), icon: 'back', run: up });
      return { heading: t('Mes collections'), icon: 'list', sections: [{ rows }], actions, back: up };
    };
    lib.openCustom(build);
  }

  function openOne(id: string, up: () => void): void {
    const build = (): Built => {
      const m = host.collections.mine().find((x) => x.id === id);
      if (!m) return { heading: t('Mes collections'), sections: [], actions: [{ label: t('Retour'), icon: 'back', run: up }], back: up };
      const surprise = host.surprise?.()?.action(m.id, () => lib.openCustom(build));
      return {
        heading: m.label,
        icon: 'list',
        subheading: contents(m),
        sections: [],
        actions: [
          { label: t('Afficher sur la roue'), icon: 'play', run: () => (host.collections.choose(m.id) ? lib.leave() : undefined), ...(m.held.length ? {} : { tone: 'quiet' as const, detail: t('Vide : sur la fiche d’une table, « Favoris et collections… »') }) },
          {
            label: t('Renommer'),
            icon: 'edit',
            run: () =>
              lib.openPrompt(t('Renommer la collection'), t('Nom de la collection'), m.name, (name) => {
                if (name?.trim()) host.collections.renameMine(m.id, name);
                lib.openCustom(build);
              }),
          },
          ...(m.parent || !host.collections.mayEdit(m.id)
            ? []
            : [
                {
                  label: t('Nouvelle sous-collection…'),
                  detail: t('Rangée dans celle-ci, qui montre aussi ses tables'),
                  icon: 'plus' as const,
                  run: () =>
                    lib.openPrompt(t('Nouvelle sous-collection'), t('Nom de la collection'), '', (name) => {
                      if (name?.trim()) host.collections.addMine(name, undefined, m.id);
                      lib.openCustom(build);
                    }),
                },
              ]),
          // Un seul niveau : celle qui a des sous-collections ne se range pas dans une autre.
          ...(!m.children && host.collections.mayEdit(m.id) && (m.parent || host.collections.mine().some((x) => !x.parent && x.id !== m.id))
            ? [{ label: t('Ranger dans une collection…'), detail: m.parent ? t('Dans : {names}', { names: host.collections.mine().find((x) => x.id === m.parent)?.name ?? '' }) : t('Elle devient une sous-collection'), icon: 'list' as const, opens: false as const, run: () => openMove(m.id, () => lib.openCustom(build)) }]
            : []),
          ...(surprise ? [surprise] : []),
          {
            label: t('Supprimer la collection'),
            detail: t('Les tables restent sur la borne'),
            tone: 'error',
            icon: 'trash',
            run: () =>
              lib.openCustom(() => ({
                heading: t('Supprimer « {name} » ?', { name: m.label }),
                icon: 'trash',
                lead: m.children ? t('La collection disparaît ; ses sous-collections passent au premier niveau, ses tables restent sur la borne.') : t('La collection disparaît ; ses tables restent sur la borne et dans les autres collections.'),
                sections: [],
                actions: [
                  {
                    label: t('Supprimer'),
                    tone: 'error',
                    icon: 'trash',
                    run: () => {
                      host.collections.removeMine(m.id);
                      up();
                    },
                  },
                  { label: t('Annuler'), icon: 'back', opens: false as const, run: () => lib.openCustom(build) },
                ],
                back: () => lib.openCustom(build),
              })),
          },
          { label: t('Retour'), icon: 'back', run: up },
        ],
        back: up,
      };
    };
    lib.openCustom(build);
  }

  return {
    get detail() {
      return t('Affichée : {collection}', { collection: host.collections.current().label });
    },
    run: open,
    openFromWheel(back, shown) {
      wheel = { back, shown };
      show();
    },
  };
}

/**
 * Fiche d'une table : « Favoris et collections… », le favori, ses collections personnelles cochées ou
 * non (Start met la table dedans ou l'en retire), et « Nouvelle collection… » qui la crée avec elle.
 */
export function tableCollectionsAction(host: {
  collections: CollectionsMenu;
  library: { openCustom(build: () => Built, at?: number): void; openPrompt(heading: string, label: string, value: string, done: (value: string | undefined) => void, lead?: string): void };
  redraw(): void;
}): (table: TableEntry, back: () => void, favorite?: () => Action) => Action {
  const lib = host.library;
  return (table, back, favorite) => {
    const inside = host.collections.mine().filter((m) => host.collections.holds(m.id, table));
    return {
      label: t('Favoris et collections…'),
      detail: isFavorite(table.info) || inside.length ? t('Dans : {names}', { names: [...(isFavorite(table.info) ? [t('Favoris')] : []), ...inside.map((m) => m.label)].join(', ') }) : t('Dans aucune pour l’instant'),
      icon: 'star',
      key: 'collections',
      run: () => {
        const build = (): Built => {
          const actions: Action[] = [];
          // Le favori en tête : la collection que la MagnaSave montre sur la roue.
          const star = favorite?.();
          const starRow: Row[] = star ? [{ text: star.label, detail: star.detail, icon: 'star', action: actions.push(star) - 1, pick: true }] : [];
          const rows: Row[] = host.collections.mine().map((m) => {
            const on = host.collections.holds(m.id, table);
            const index =
              actions.push({
                label: m.label,
                key: `mine:${m.id}`,
                run: () => {
                  host.collections.setTable(m.id, table, !on);
                  host.redraw();
                },
              }) - 1;
            const bySub = !on && m.held.some((x) => x.toLowerCase() === table.id.toLowerCase());
            return { text: m.label, detail: on ? t('Dans cette collection · Valider pour l’en retirer') : bySub ? t('Déjà montrée par une sous-collection · Valider pour l’y ajouter aussi') : t('Valider pour l’y ajouter'), icon: on ? 'check' : 'list', tone: on ? 'ok' : undefined, action: index, pick: true };
          });
          actions.push({
            label: t('Nouvelle collection…'),
            detail: t('Créée avec cette table'),
            icon: 'plus',
            run: () =>
              lib.openPrompt(t('Nouvelle collection'), t('Nom de la collection'), '', (name) => {
                if (name?.trim()) host.collections.addMine(name, table);
                lib.openCustom(build);
              }),
          });
          actions.push({ label: t('Retour à la fiche'), icon: 'back', run: back });
          return {
            heading: t('Favoris et collections'),
            icon: 'star',
            subheading: table.title,
            sections: [...(starRow.length ? [{ rows: starRow }] : []), { title: t('Mes collections'), rows: rows.length ? rows : [{ text: t('Aucune collection personnelle'), detail: t('« Nouvelle collection… » en crée une, avec cette table'), tone: 'info' }] }],
            actions,
            back,
          };
        };
        lib.openCustom(build);
      },
    };
  };
}

/** Les amis en ligne et leurs tables ne se recalculent pas à chaque rendu. */
const FRIENDS_CACHE_MS = 2000;

export interface CollectionsHost {
  dataDir: string;
  tables(): readonly TableEntry[];
  /** La table choisie dans le menu. */
  selected(): TableEntry | undefined;
  select(table: TableEntry): void;
  /** Ce que le réseau sait des tables jouables avec un ami en ligne ; absent : réseau coupé. */
  friends?(tables: readonly TableEntry[]): FriendsShelf;
  /** Collection imposée par le mode invité. */
  guestCollection(): string | undefined;
  parental?: { allowed(id: string): boolean; hidden(): boolean; tableVisible(table: TableEntry): boolean; mayEdit(id: string): boolean; restoredMembers(id: string): TableEntry[] | undefined; request(id: string, next: () => void): void; changed(id: string): void; edited?(): void };
  /** Un médaillon par jeu : les versions d'un même jeu qui partagent un dossier ne forment qu'une entrée de la roue. */
  versions?: { collapse(shown: readonly TableEntry[]): TableEntry[]; representative(table: TableEntry, shown: readonly TableEntry[]): TableEntry | undefined };
  /** Rang de la table de départ dans une collection (« Table au démarrage »). */
  startIndex(tables: readonly TableEntry[]): number;
  redraw(): void;
  now?(): number;
}

export interface CollectionsMenu {
  /** Les collections du moment (vides comprises), sans celles que le joueur a masquées. */
  list(): Collection<TableEntry>[];
  /** Les mêmes, masquées comprises : pour les régler, et pour une exclusion du tirage qui vaut toujours. */
  all(): Collection<TableEntry>[];
  /** Cette collection automatique (ou sa famille, ou « family:… ») est masquée. */
  hidden(key: string): boolean;
  /** Masque ou montre une collection automatique, une famille, ou tout (« * »). */
  setHidden(key: HiddenKey | '*', on: boolean): void;
  inventory(): Collection<TableEntry>[];
  parentalInventory(): readonly { id: string; tables: readonly { id: string }[] }[];
  context(): string | undefined;
  protectedEntry(id: string): boolean;
  /** La collection montrée : celle du mode invité s'il en impose une, sinon l'active. */
  current(): Collection<TableEntry>;
  /** Sans repli sur Toutes : un tirage ne contourne jamais une collection vide ou supprimée. */
  exact(): Collection<TableEntry> | undefined;
  /**
   * Ses tables, et la place de la table choisie ; `adjust` (au menu des tables) : une table choisie
   * hors de la collection (retirée des favoris, lancée depuis « Toutes les tables ») y est ramenée.
   */
  shelf(adjust?: boolean): { tables: TableEntry[]; index: number };
  /** Table voisine dans la collection (flippers, roue cliquée). */
  move(offset: number): TableEntry | undefined;
  /** MagnaSave : la collection voisine, en sautant les vides ; false si rien n'a changé. */
  step(direction: -1 | 1): boolean;
  /** Clic sur une ligne de la liste : cette collection, si elle n'est pas vide. */
  choose(id: string, whenOpened?: () => void): boolean;
  /** La collection imposée par le mode invité (aucun changement permis). */
  locked(): boolean;
  /** Au démarrage : la table de départ, dans la collection active. */
  start(): void;
  /** Les tables ou leurs .info ont changé (ajout, favori, partie jouée) : tout se recalcule. */
  invalidate(): void;
  /** Mes collections, dans l'ordre de leur création, chacune suivie de ses sous-collections. */
  mine(): readonly ArrangedCollection[];
  /** La protection parentale laisse modifier cette collection, et celle qui la contient. */
  mayEdit(id: string): boolean;
  /** La table est-elle dans cette collection personnelle ? */
  holds(id: string, table: TableEntry): boolean;
  /** Nouvelle collection personnelle (avec une première table, ou dans une autre) ; undefined : nom vide ou collection protégée. */
  addMine(name: string, table?: TableEntry, parent?: string): string | undefined;
  /** Range la collection dans une autre, ou au premier niveau (`parent` absent). */
  moveMine(id: string, parent: string | undefined): void;
  renameMine(id: string, name: string): void;
  removeMine(id: string): void;
  setTable(id: string, table: TableEntry, on: boolean): void;
  /** Les listes de lecture de Popper : une collection créée, ou complétée si elle existe (jamais écrasée) ; celles que le mode enfant protège sont laissées. */
  importPopper(plans: PopperCollectionPlan[]): PopperCollectionResult[];
  /** Boutons choisis pour changer de collection ; undefined : les MagnaSave. */
  keys(): { previous?: string; next?: string } | undefined;
  setKeys(keys: { previous: string; next: string } | undefined): void;
  /**
   * Ce que le playfield dessine : le repère de la collection affichée. La liste des collections ne
   * paraît plus par-dessus la roue après un MagnaSave (13/11/2026) : le médaillon Collections l'ouvre.
   */
  view(): { shelf: ShelfView };
}

export function createCollectionsMenu(host: CollectionsHost): CollectionsMenu {
  const now = () => host.now?.() ?? Date.now();
  let settings: CollectionsSettings = loadCollections(host.dataDir);
  let active = settings.active as string;
  /** Le réglage changé : gardé, et la liste refaite. */
  function save(next: CollectionsSettings, why: string): void {
    settings = next;
    active = next.active;
    cache = undefined;
    try {
      saveCollections(host.dataDir, settings);
    } catch (error) {
      console.log(`Collections : réglage non enregistré (${(error as Error).message}).`);
    }
    console.log(`Collections (réglage) : ${why}.`); // i18n-ignore : journal
    host.parental?.edited?.();
    host.redraw();
  }
  const memory = new ShelfMemory();
  let cache: { tables: readonly TableEntry[]; list: Collection<TableEntry>[] } | undefined;
  let friendsCache: { at: number; tables: readonly TableEntry[]; value: FriendsShelf } | undefined;

  function friends(tables: readonly TableEntry[]): FriendsShelf | undefined {
    if (!host.friends) return undefined;
    if (friendsCache && friendsCache.tables === tables && now() - friendsCache.at < FRIENDS_CACHE_MS) return friendsCache.value;
    friendsCache = { at: now(), tables, value: host.friends(tables) };
    return friendsCache.value;
  }

  function inventory(): Collection<TableEntry>[] {
    // Les amis en ligne changent sans prévenir : la liste se refait au plus toutes les deux secondes.
    // Les tables relues (ajout, favori, partie jouée) sont un nouveau tableau : tout se refait.
    const tables = host.tables();
    if (cache && friendsCache && now() - friendsCache.at >= FRIENDS_CACHE_MS) cache = undefined;
    if (cache?.tables !== tables) {
      const f = friends(tables);
      cache = { tables, list: buildCollections(tables, { ...(f ? { friends: f } : {}), mine: settings.mine }) };
    }
    return cache.list;
  }

  let policyGroups: { from: Collection<TableEntry>[]; list: { id: string; tables: readonly { id: string }[] }[] } | undefined;
  function parentalInventory() {
    const from = inventory();
    if (policyGroups?.from === from) return policyGroups.list;
    // Une collection protégée garde aussi les tables de ses sous-collections (`held`).
    const mine = new Map<string, ArrangedCollection>(arrangeMyCollections(settings.mine).map((m) => [m.id, m]));
    const list = from.map((group) => ({ id: group.id, tables: mine.get(group.id)?.held.map((id) => ({ id })) ?? group.tables }));
    policyGroups = { from, list };
    return list;
  }

  function protectedEntry(id: string): boolean { return host.parental?.allowed(id) === false; }

  function project(c: Collection<TableEntry>): Collection<TableEntry> {
    return oneMedallion(parentalProject(c));
  }

  function parentalProject(c: Collection<TableEntry>): Collection<TableEntry> {
    if (protectedEntry(c.id)) return { ...c, tables: [], icon: 'lock', reason: t('Collection verrouillée') };
    if (!host.parental) return c;
    const members = host.parental.restoredMembers(c.id) ?? c.tables;
    const tables = members.filter(host.parental.tableVisible);
    return members === c.tables && tables.length === c.tables.length ? c : { ...c, tables };
  }

  /** Un médaillon par jeu : seule la version retenue de chaque jeu reste sur l'étagère. */
  function oneMedallion(c: Collection<TableEntry>): Collection<TableEntry> {
    if (!host.versions || c.tables.length < 2) return c;
    const tables = host.versions.collapse(c.tables);
    return tables.length === c.tables.length ? c : { ...c, tables };
  }

  /** Toucher à une sous-collection change aussi ce que montre celle qui la contient : les deux doivent être permises. */
  function mayEdit(id: string): boolean {
    const parent = settings.mine.find((m) => m.id === id)?.parent;
    return host.parental?.mayEdit(id) !== false && (!parent || host.parental?.mayEdit(parent) !== false);
  }

  function hide(key: HiddenKey | '*', on: boolean): void {
    const before = active;
    save(key === '*' ? setAllCollectionsHidden(settings, on) : setCollectionHidden(settings, key, on), `${key} ${on ? 'masquée' : 'affichée'}`); // i18n-ignore : journal
    if (active !== before) host.parental?.changed(active);
  }

  function list(): Collection<TableEntry>[] {
    return all().filter((c) => !isCollectionHidden(c.id, settings.hidden));
  }

  function all(): Collection<TableEntry>[] {
    return inventory().filter((c) => !protectedEntry(c.id) || !host.parental?.hidden()).map(project);
  }

  function context(): string | undefined { return host.guestCollection() ?? active; }

  function current(): Collection<TableEntry> {
    const all = inventory();
    const forced = host.guestCollection();
    if (forced) {
      const locked = all.find((c) => c.id === forced);
      return locked ? project(locked) : { ...all[0]!, label: t('Collection imposée en mode invité'), tables: [] };
    }
    const wanted = findCollection(all, active);
    const shown = project(wanted);
    // Une collection verrouillée reste affichée (cadenas) tant que le contrôle parental ne la masque pas.
    if (shown.tables.length || (protectedEntry(wanted.id) && !host.parental?.hidden())) return shown;
    // Une collection devenue vide (dernier favori retiré, ami parti) : Toutes (ou la première non protégée), jusqu'à ce qu'on en change.
    return project(all.find((c) => !protectedEntry(c.id)) ?? all[0]!);
  }

  function shelf(adjust = true): { tables: TableEntry[]; index: number } {
    const c = current();
    let selected = host.selected();
    // Une version masquée par la roue (un seul médaillon par jeu) : la roue montre le médaillon du jeu.
    if (selected && !c.tables.includes(selected)) {
      const stand = host.versions?.representative(selected, c.tables);
      if (stand) { selected = stand; if (adjust) host.select(stand); }
    }
    let index = selected ? c.tables.indexOf(selected) : -1;
    if (index < 0 && c.tables.length && !adjust) index = Math.min(memory.indexIn(c.id, c.tables), c.tables.length - 1);
    else if (index < 0 && c.tables.length) {
      index = memory.indexIn(c.id, c.tables);
      host.select(c.tables[index]!);
    }
    return { tables: c.tables, index: Math.max(0, index) };
  }

  function remember(): void {
    const c = current();
    const selected = host.selected();
    const at = selected ? c.tables.indexOf(selected) : -1;
    if (selected && at >= 0) memory.remember(c.id, selected.file, at);
  }

  function open(next: Collection<TableEntry>): boolean {
    if (next.id === active) return false;
    remember();
    active = next.id;
    settings = { ...settings, active: next.id };
    try {
      saveCollections(host.dataDir, settings);
    } catch (error) {
      console.log(`Collections : réglage non enregistré (${(error as Error).message}).`);
    }
    host.parental?.changed(next.id);
    const shown = project(next);
    const index = memory.indexIn(shown.id, shown.tables, host.startIndex(shown.tables));
    if (shown.tables[index]) host.select(shown.tables[index]!);
    console.log(`Collections : ${next.id} (${next.tables.length}).`);
    return true;
  }

  return {
    list,
    all,
    hidden: (key) => Boolean((settings.hidden as readonly string[] | undefined)?.includes(key)) || isCollectionHidden(key, settings.hidden),
    setHidden: hide,
    mayEdit,
    inventory,
    parentalInventory,
    context,
    protectedEntry,
    current,
    exact: () => { const found = inventory().find((c) => c.id === context()); return found ? project(found) : undefined; },
    shelf,
    move(offset) {
      const s = shelf();
      if (!s.tables.length) return undefined;
      const index = (s.index + offset + s.tables.length * 10) % s.tables.length;
      const table = s.tables[index]!;
      memory.remember(current().id, table.file, index);
      return table;
    },
    step(direction) {
      if (host.guestCollection()) return false;
      return open(stepCollection(list(), current().id, direction));
    },
    choose(id, whenOpened) {
      if (host.guestCollection()) return false;
      const c = inventory().find((entry) => entry.id === id);
      if (!c || !(host.parental?.restoredMembers(id) ?? c.tables).length) return false;
      const done = () => { const changed = open(c); whenOpened?.(); return changed; };
      if (protectedEntry(id)) {
        host.parental?.request(id, done);
        return false;
      }
      return done();
    },
    locked: () => Boolean(host.guestCollection()),
    mine: () => arrangeMyCollections(settings.mine),
    holds: (id, table) => Boolean(settings.mine.find((m) => m.id === id)?.tables.some((x) => x.toLowerCase() === table.id.toLowerCase())),
    addMine(name, table, parent) {
      if (parent && !mayEdit(parent)) return undefined;
      const made = addMyCollection(settings, name, table?.id, parent);
      if (made.id) save(made.settings, `nouvelle collection ${made.id}${parent ? ` dans ${parent}` : ''}${table ? ` avec ${table.id}` : ''}`); // i18n-ignore : journal
      return made.id;
    },
    moveMine: (id, parent) => { if (mayEdit(id) && (!parent || mayEdit(parent))) save(moveMyCollection(settings, id, parent), `${id} rangée dans ${parent ?? 'aucune'}`); }, // i18n-ignore : journal
    renameMine: (id, name) => save(renameMyCollection(settings, id, name), `${id} renommée`), // i18n-ignore : journal
    removeMine: (id) => { if (mayEdit(id)) save(removeMyCollection(settings, id), `${id} supprimée`); }, // i18n-ignore : journal
    setTable: (id, table, on) => { if (mayEdit(id)) save(setTableInMyCollection(settings, id, table.id, on), `${table.id} ${on ? 'ajoutée à' : 'retirée de'} ${id}`); }, // i18n-ignore : journal
    importPopper(plans) {
      const allowed = plans.filter((p) => !p.existing || mayEdit(p.existing.id));
      const done = applyPopperCollections(settings, allowed);
      if (done.results.length) save(done.settings, `listes de Popper reprises : ${done.results.map((r) => r.id).join(', ')}`); // i18n-ignore : journal
      return done.results;
    },
    keys: () => settings.keys,
    setKeys(keys) {
      const { keys: _old, ...rest } = settings;
      save(keys ? { ...rest, keys } : rest, keys ? 'boutons choisis' : 'boutons : les MagnaSave'); // i18n-ignore : journal
    },
    start() {
      const c = current();
      const table = c.tables[host.startIndex(c.tables)];
      if (table) host.select(table);
    },
    invalidate() {
      cache = undefined;
      friendsCache = undefined;
    },
    view() {
      return { shelf: shelfView(current(), Boolean(host.guestCollection())) };
    },
  };
}
