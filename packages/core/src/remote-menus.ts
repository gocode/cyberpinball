// Accès direct aux menus depuis le téléphone (11/11/2026). La page du téléphone montre l'écran
// ouvert à la borne et ses entrées, qu'on touche directement (message « entries »), et tous les
// menus de la borne, rangés comme le menu système, qu'on ouvre d'un toucher (message « menus »).
//
// Rien n'est recopié à la main : l'arbre vient de celui du menu système (systemmenu.ts, l'ordre et
// les rubriques ; les entrées que l'application fournit, avec leur détail et leur indisponibilité),
// les entrées d'un écran viennent de l'écran lui-même (ses actions, déjà filtrées par le mode
// invité). Un menu ajouté plus tard au menu système paraît donc tout seul sur le téléphone.
//
// Le téléphone ne renvoie que des identifiants : un menu de cet arbre (« open », remoteMenuTarget),
// ou le rang d'une entrée et la version de l'écran qu'il a reçu (« pick »). La borne vérifie tout :
// identifiant connu, menu fourni, mode invité (le menu système fermé à l'invité l'est aussi au
// téléphone, qui ne déverrouille rien), écran inchangé.

import { ICON_NAMES, type IconName } from './icons';
import { REMOTE_ENTRIES_MAX } from './remote';
import { isSystemGroup, SYSTEM_GROUPS, SYSTEM_ITEMS, SYSTEM_ROOT_ENTRIES, type SystemEntryId, type SystemItemId } from './systemmenu';

/** Ce que le téléphone montre d'une entrée : jamais de quoi la retrouver sur le disque (chemin, clé). */
export interface RemoteEntry {
  label: string;
  detail?: string;
  icon?: IconName;
  /** Indisponible : grisée, `detail` dit pourquoi. Elle se touche quand même, comme Start à la borne, qui le redit. */
  quiet?: boolean;
  /** Quelque chose attend l'utilisateur ici : la pastille rouge de la borne. */
  attention?: boolean;
  /** Pastille après le libellé (« BÊTA »), déjà dans la langue de l'interface. */
  badge?: string;
  /** L'entrée qui ramène en arrière (Exit à la borne). */
  back?: boolean;
  /**
   * Une table du menu des tables : son médaillon de la roue et l'image de son fronton, sous jeton
   * (« images/<jeton> », remote-images.ts), jamais un chemin. Lus à la demande dans les médias de la
   * borne : une table ajoutée a les siens sans rien faire.
   */
  art?: { wheel?: string; media?: string; thumb?: string };
  /**
   * D'où vient l'entrée sur l'écran de la borne, pour que le téléphone range comme elle : `options`,
   * les réglages et ajouts en tête ; `list`, une ligne d'une liste titrée (`group`) ; `actions`, les
   * actions de l'élément choisi dans la liste (`group` : son nom) ; absent, une action seule.
   */
  zone?: 'options' | 'list' | 'actions';
  group?: string;
  /** L'élément choisi de la liste, celui dont les actions sont dans la zone `actions`. */
  chosen?: boolean;
  /**
   * Comment le téléphone dessine l'entrée : `chips`, un badge parmi ceux de son groupe (phrases
   * préparées, réactions), sur deux lignes qui défilent vers la droite ; absent, une ligne de liste.
   * Tiré du rôle de sa section à la borne (remoteLayout).
   */
  layout?: RemoteLayout;
  /** Un badge (`layout` « chips ») : son nombre, dessiné à côté du libellé (les joueurs d'une réaction). */
  count?: string;
  /**
   * Un badge dessiné par son emoji (une tuile de réaction à la borne) : le téléphone le montre à la
   * place du libellé, qui reste pour le lecteur d'écran. Les sept tiennent ainsi sans défiler.
   */
  emoji?: string;
  /** Une ligne de chronologie (les Nouveautés) : le téléphone la dessine comme la borne, date, fil et bloc. */
  timeline?: RemoteTimeline;
  /** Page web hors de la borne (« Nous suivre ») : le téléphone l'ouvre lui-même, dans un onglet. https seulement. */
  link?: string;
}

/** Dessin d'une entrée au téléphone autre qu'une ligne de liste. */
export type RemoteLayout = 'chips';

/**
 * Une ligne de la chronologie des Nouveautés au téléphone (Row.news à la borne) : la date et la
 * version, montrées sur la première ligne de leur jour ; « Nouveau » et « BÊTA » ; les réactions en
 * bref ; l'aperçu (`image`, un fichier des Nouveautés livré avec l'application, jamais un autre chemin).
 */
export interface RemoteTimeline {
  date: string;
  version?: string;
  first?: boolean;
  last?: boolean;
  unread?: boolean;
  badges?: { text: string; kind: 'new' | 'beta' | 'opening' }[];
  reacts?: { faces: string; total: number; mine?: boolean; label: string };
  image?: string;
}

/** Une page de texte ouverte à la borne (une nouveauté agrandie) : son aperçu, son texte, où la trouver, l'état des réactions. */
export interface RemoteTextPage {
  image?: string;
  lines: string[];
  where?: string;
  note?: string;
}

/** Un aperçu des Nouveautés (app/renderer/nouveautes), servi au téléphone sous le même nom ; rien d'autre. */
export const REMOTE_NEWS_IMAGE = /^nouveautes\/[a-z0-9-]{1,60}-(?:fr|en)\.webp$/;
const newsImage = (src: unknown): string | undefined => (typeof src === 'string' && REMOTE_NEWS_IMAGE.test(src) ? src : undefined);

function remoteTimeline(n: RemoteTimeline): RemoteTimeline {
  const image = newsImage(n.image);
  return {
    date: remoteText(n.date, 40),
    ...(n.version ? { version: remoteText(n.version, 40) } : {}),
    ...(n.first ? { first: true } : {}),
    ...(n.last ? { last: true } : {}),
    ...(n.unread ? { unread: true } : {}),
    ...(n.badges?.length ? { badges: n.badges.slice(0, 4).map((b) => ({ text: remoteText(b.text, 24), kind: b.kind === 'beta' ? ('beta' as const) : ('new' as const) })) } : {}),
    ...(n.reacts ? { reacts: { faces: remoteText(n.reacts.faces, 24), total: Math.max(0, Math.floor(Number(n.reacts.total) || 0)), ...(n.reacts.mine ? { mine: true } : {}), label: remoteText(n.reacts.label, 80) } } : {}),
    ...(image ? { image } : {}),
  };
}

function remoteTextPage(p: RemoteTextPage): RemoteTextPage {
  const image = newsImage(p.image);
  return {
    ...(image ? { image } : {}),
    lines: p.lines.slice(0, 20).map((l) => remoteText(l, 600)),
    ...(p.where ? { where: remoteText(p.where, 200) } : {}),
    ...(p.note ? { note: remoteText(p.note, 200) } : {}),
  };
}

/**
 * Le dessin au téléphone de chaque rôle de section (Section.kind) que la borne dessine ou range à part
 * (app/renderer/library.js) : `chips` en badges, `rows` en lignes de liste. Un rôle nouveau dessiné à
 * part à la borne doit être classé ici (test remote-menus) : sinon le téléphone en ferait des lignes
 * sans que personne l'ait décidé (les phrases préparées en grandes cases, 18/11/2026).
 */
export const REMOTE_SECTION_LAYOUT: Readonly<Record<string, RemoteLayout | 'rows'>> = {
  // Phrases préparées d'un salon : déjà des badges à la borne.
  chips: 'chips',
  // « Répondre » d'un fil (chat-menu.ts, groups-menu.ts) et options d'une ligne d'un salon : des lignes
  // à la borne, des textes courts à choisir d'un appui au téléphone.
  phrases: 'chips',
  reactions: 'chips',
  // Les réactions d'une nouveauté : des tuiles côte à côte à la borne, des badges au téléphone (elles y
  // tombaient l'une sous l'autre, 18/11/2026).
  'news-reactions': 'chips',
  // La chronologie : des lignes, dessinées en chronologie au téléphone aussi (RemoteEntry.timeline).
  news: 'rows',
  players: 'rows',
  // Bilan d'une partie à plusieurs : au téléphone, une ligne par joueur.
  'local-results': 'rows',
};

/** Le dessin au téléphone d'une entrée de cette section ; undefined : une ligne de liste. */
export function remoteLayout(kind: string | undefined): RemoteLayout | undefined {
  const layout = kind ? REMOTE_SECTION_LAYOUT[kind] : undefined;
  return layout === 'rows' ? undefined : layout;
}

/** Les collections de la roue, pour le choix du téléphone : leur nom, leur nombre de tables, l'active ; imposée (mode invité) : pourquoi. */
export interface RemoteCollections {
  items: { label: string; detail?: string }[];
  current: number;
  locked?: string;
}

/**
 * Ce que montre la borne, pour la liste du téléphone :
 * - `screen` : un écran du menu (menu système, fiche, réglages…), ses actions ;
 * - `wheel` : le menu des tables, les tables de la collection (et le médaillon du Juke-box) ;
 * - `choice` : une liste de choix du clavier à l'écran (fabricant…) ;
 * - `ingame` : les réglages en partie, ouverts pendant une partie ;
 * - `busy` : une opération en cours (`note` la dit), rien ne se touche ;
 * - `none` : un écran sans entrée à toucher (le Juke-box, une partie) ; `note` dit quoi faire.
 */
export type RemoteEntriesKind = 'screen' | 'wheel' | 'choice' | 'ingame' | 'busy' | 'none';

export interface RemoteEntries {
  kind: RemoteEntriesKind;
  title: string;
  icon?: IconName;
  items: RemoteEntry[];
  /** Entrée choisie à la borne (-1 : aucune). */
  current: number;
  /** Une phrase sous le titre : ce qui se passe (opération en cours), ou quoi faire (« Touchez une table, puis encore pour… »). */
  note?: string;
  /** Le sous-titre de l'écran à la borne (Built.subheading) : « 17 novembre 2026 · version 0.1.16 ». */
  lead?: string;
  /** Une page de texte (une nouveauté agrandie) : montrée avant les entrées. */
  page?: RemoteTextPage;
  /**
   * Pendant une partie, les boutons du téléphone pilotent le menu ouvert (réglages en partie) ;
   * sans cela, ils ne font rien (VPX a les boutons).
   */
  buttons?: boolean;
  /** Ouvrir les réglages en partie depuis le téléphone (id « in-game ») : vrai, ou pourquoi c'est impossible. */
  inGame?: true | string;
  /** Le menu des tables : ses collections, à choisir au téléphone. */
  collections?: RemoteCollections;
  /** L'écran appartient au Juke-box (sa gestion) : le téléphone le montre dans son onglet Juke-box. */
  area?: 'jukebox';
}

/** Un menu de l'arbre envoyé au téléphone : une rubrique a ses entrées, une entrée s'ouvre à la borne. */
export interface RemoteMenuNode extends RemoteEntry {
  id: string;
  entries?: RemoteMenuNode[];
}

/** L'arbre des menus pour le téléphone ; `locked` : le menu système est fermé (mode invité), et pourquoi. */
export interface RemoteMenus {
  nodes: RemoteMenuNode[];
  locked?: string;
}

/** Ce que l'application dit d'une entrée du menu système qu'elle fournit (library.ts, systemItems). */
export interface RemoteProvidedItem {
  label?: string;
  detail?: string;
  tone?: string;
  attention?: boolean;
  badge?: string;
}

/** Identifiants qui ne sont pas des entrées du menu système : le menu des tables, les réglages en partie. */
export const REMOTE_MENU_SPECIALS = ['wheel', 'in-game'] as const;
export type RemoteMenuSpecial = (typeof REMOTE_MENU_SPECIALS)[number];

const LABEL_MAX = 120;
const DETAIL_MAX = 200;

/** Texte borné, sans caractère de contrôle, pour le téléphone. */
export function remoteText(text: unknown, max: number): string {
  return String(text ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .slice(0, max);
}

const isIcon = (name: unknown): name is IconName => typeof name === 'string' && (ICON_NAMES as readonly string[]).includes(name);

/** Une entrée telle qu'elle part au téléphone : textes bornés, icône du registre, rien d'autre. */
export function toRemoteEntry(a: { label: string; detail?: string; icon?: string; tone?: string; attention?: boolean; badge?: string; back?: boolean }): RemoteEntry {
  const detail = a.detail ? remoteText(a.detail, DETAIL_MAX) : '';
  return {
    label: remoteText(a.label, LABEL_MAX),
    ...(detail ? { detail } : {}),
    ...(isIcon(a.icon) ? { icon: a.icon } : {}),
    ...(a.tone === 'quiet' ? { quiet: true } : {}),
    ...(a.attention ? { attention: true } : {}),
    ...(a.badge ? { badge: remoteText(a.badge, 24) } : {}),
    ...(a.back ? { back: true } : {}),
  };
}

/** Une image pour le téléphone : un jeton de la borne, rien d'autre (ni chemin, ni autre adresse). */
const REMOTE_IMAGE = /^images\/[A-Za-z0-9_-]{22}$/;
const GROUP_MAX = 120;
/** Un lien que le téléphone ouvre : https, sans espace ni guillemet, borné ; tout autre est retiré. */
const REMOTE_LINK = /^https:\/\/[^\s"'<>\\]{1,300}$/;

/** Liste bornée (REMOTE_ENTRIES_MAX) ; `current` ramené dans la liste ; les images, des jetons seulement. */
/**
 * Ce qu'un rang touché au téléphone désigne sur un écran : son genre, son titre, ses entrées (libellé,
 * groupe, grisée ou non) et ses collections, dans leur ordre. Deux versions de même forme ne diffèrent
 * que par un détail (une progression, une note, l'état du nom de la borne) : un rang de l'une désigne
 * la même entrée dans l'autre. 26/11/2026 : la borne ignorait un toucher fait sur la version d'avant un
 * tel détail ; sur un écran qui se met à jour (téléchargement en cours), le toucher ne faisait rien.
 */
export function remoteEntriesShape(e: Pick<RemoteEntries, 'kind' | 'title' | 'items'> & Partial<RemoteEntries>): string {
  return JSON.stringify([e.kind, e.title, e.items.map((i) => [i.label, i.group ?? '', Boolean(i.quiet)]), e.collections?.items.map((c) => c.label) ?? []]);
}

export function remoteEntries(e: RemoteEntries): RemoteEntries {
  const items = e.items.slice(0, REMOTE_ENTRIES_MAX).map(({ art, ...item }) => {
    const wheel = art?.wheel && REMOTE_IMAGE.test(art.wheel) ? art.wheel : undefined;
    const media = art?.media && REMOTE_IMAGE.test(art.media) ? art.media : undefined;
    const thumb = art?.thumb && REMOTE_IMAGE.test(art.thumb) ? art.thumb : undefined;
    const { layout, count, emoji, timeline, link, ...rest } = item;
    const known = layout === 'chips' ? { layout, ...(count ? { count: remoteText(count, 12) } : {}), ...(emoji ? { emoji: remoteText(emoji, 16) } : {}) } : {};
    const line = { ...(timeline ? { timeline: remoteTimeline(timeline) } : {}), ...(link && REMOTE_LINK.test(link) ? { link } : {}) };
    const bounded = rest.group ? { ...rest, ...known, ...line, group: remoteText(rest.group, GROUP_MAX) } : { ...rest, ...known, ...line };
    return wheel || media || thumb ? { ...bounded, art: { ...(wheel ? { wheel } : {}), ...(media ? { media } : {}), ...(thumb ? { thumb } : {}) } } : bounded;
  });
  const { lead, page, ...rest } = e;
  return {
    ...rest,
    title: remoteText(e.title, LABEL_MAX),
    ...(e.note ? { note: remoteText(e.note, 300) } : {}),
    ...(lead ? { lead: remoteText(lead, 200) } : {}),
    ...(page ? { page: remoteTextPage(page) } : {}),
    items,
    current: e.current >= 0 && e.current < items.length ? e.current : -1,
  };
}

/**
 * L'arbre des menus pour le téléphone, d'après celui du menu système : chaque rubrique et chaque
 * entrée que l'application fournit (`provided` : undefined pour une entrée qu'elle ne fournit pas
 * sur cette borne, comme « Bureau Windows » sur une borne dédiée), dans l'ordre de la borne. Chaque
 * rubrique qui a une entrée y est, comme à la borne ; la pastille rouge d'une entrée remonte à sa rubrique.
 */
export function remoteMenuTree(provided: (id: SystemItemId) => RemoteProvidedItem | undefined): RemoteMenuNode[] {
  const node = (id: SystemEntryId): RemoteMenuNode | undefined => {
    if (isSystemGroup(id)) {
      const g = SYSTEM_GROUPS[id];
      // Une rubrique dont il ne reste rien n'est pas montrée, comme à la borne (systemEntries, 20/11/2026).
      const entries = g.entries.map(node).filter((n): n is RemoteMenuNode => Boolean(n));
      if (!entries.length) return undefined;
      return { id, ...toRemoteEntry({ label: g.label, detail: g.detail, icon: g.icon, attention: entries.some((e) => e.attention) }), entries };
    }
    const item = provided(id);
    if (!item) return undefined;
    return { id, ...toRemoteEntry({ label: item.label ?? SYSTEM_ITEMS[id].label, detail: item.detail, icon: SYSTEM_ITEMS[id].icon, tone: item.tone, attention: item.attention, badge: item.badge }) };
  };
  return SYSTEM_ROOT_ENTRIES.map(node).filter((n): n is RemoteMenuNode => Boolean(n));
}

/** Ce que désigne un identifiant reçu du téléphone : une entrée ou une rubrique du menu système, ou un menu à part ; undefined sinon. */
export function remoteMenuTarget(id: string): { kind: 'system'; id: SystemEntryId } | { kind: 'wheel' } | { kind: 'in-game' } | undefined {
  if (id === 'wheel' || id === 'in-game') return { kind: id };
  if (Object.hasOwn(SYSTEM_GROUPS, id) || Object.hasOwn(SYSTEM_ITEMS, id)) return { kind: 'system', id: id as SystemEntryId };
  return undefined;
}
