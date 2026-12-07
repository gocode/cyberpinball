// Guide du jeu d'une table : quelques pages qui disent ce qu'il faut viser et comment, les coups
// numérotés à leur place sur le plateau vu de dessus. Rédigés par Claude d'après le script, la
// feuille de règles et la carte de chaque table, rangés dans guides/ et reconnus par
// le jeu VPS de la table. Les coups sont désignés par le nom de leur élément dans le .vpx : leurs
// positions viennent du .vpx du joueur (readVpxPlayfield), jamais d'une saisie à la main, sauf
// `at` quand aucun élément ne marque le coup (ou que la table du joueur n'a pas celui prévu).
// Règle : un numéro que le texte cite est toujours sur le plateau. Un seul coup sans place, et le
// guide se lit en texte, chaque numéro remplacé par le nom du coup (sheetBlocks) : sur Retour vers
// le futur, une autre version de la table sans les deux déclencheurs de rampe affichait « [1] [6] »
// sans rampe 1 ni 6 (07/12/2026). Une autre recréation du jeu (d'autres noms d'éléments) se lit en
// texte aussi : des pastilles mal placées seraient pires que pas de plateau.

import { GUIDES } from './guides';
import type { VpxPlayfield } from './vpxinfo';

/**
 * Un coup : son nom, et l'élément (ou les éléments) qui marque son entrée. `at` : sa position, pour un
 * coup qu'aucun élément ne marque, ou en repli quand la table n'a aucun des éléments nommés.
 */
export interface GuideShot {
  name: string;
  el?: string | string[];
  at?: [number, number];
}

/** D'où part un tir : flipper gauche, flipper droit, lanceur. */
export type GuideFrom = 'l' | 'r' | 'plunger';

export interface GuidePage {
  title: string;
  /** Tous les coups allumés (page « Le but »). */
  all?: boolean;
  /** Coups allumés sur cette page, chacun avec sa précision. */
  shots?: Record<string, string>;
  /** Tirs : [d'où, coup, 2 pour le second temps]. */
  paths?: [GuideFrom, number, 2?][];
  /** Légende des deux temps. */
  phases?: string[];
  intro?: string;
  steps?: string[];
  final?: string;
  tips?: [string, string][];
  warn?: string;
  note?: string | string[];
}

export interface TableGuide {
  /** Identifiant du guide (nom de son fichier). */
  id: string;
  /** Jeux VPS auxquels il s'applique. */
  vps: string[];
  title: string;
  /** « Fabricant · année ». */
  sub: string;
  /** Ligne de source, en bas de chaque page. */
  source: string;
  shots: Record<string, GuideShot>;
  pages: GuidePage[];
  /** Pour la relecture seulement : d'où vient chaque affirmation, ce qui reste à vérifier. */
  sources?: string[];
  doutes?: string[];
}

/** Guide d'un jeu VPS, s'il y en a un. */
export function guideFor(vpsId: string | undefined, guides: readonly TableGuide[] = GUIDES): TableGuide | undefined {
  return vpsId ? guides.find((g) => g.vps.includes(vpsId)) : undefined;
}

/** Plateau du guide, en unités du plateau (origine en haut à gauche, y vers les flippers). */
export interface PlacedGuide {
  guide: TableGuide;
  width: number;
  height: number;
  /** Tous les coups du guide, chacun à sa place. */
  shots: Record<string, { name: string; x: number; y: number }>;
  /** Flippers dessinés : [départ, bout]. */
  bats: [[number, number], [number, number]][];
  /** Bout de chaque flipper, d'où partent les tirs, et le lanceur. */
  from: Record<GuideFrom, [number, number]>;
  /** Plateau dessiné d'après les éléments, quand la table n'a pas d'image à plat. */
  schema: { type: 'wall' | 'ramp' | 'bumper' | 'target' | 'kicker'; pts: [number, number][] }[];
  /** Coups désignés par un élément, et ceux trouvés dans la table. */
  named: number;
  found: number;
}

const mean = (pts: [number, number][]): [number, number] => [pts.reduce((a, p) => a + p[0], 0) / pts.length, pts.reduce((a, p) => a + p[1], 0) / pts.length];

/** Les éléments de la table rangés par nom, sans la casse. */
function itemsByName(pf: VpxPlayfield): Map<string, VpxPlayfield['items']> {
  const byName = new Map<string, VpxPlayfield['items']>();
  for (const item of pf.items) {
    const key = item.name.toLowerCase();
    byName.set(key, [...(byName.get(key) ?? []), item]);
  }
  return byName;
}

/** Où est un coup sur cette table, en coordonnées du .vpx : le milieu de ses éléments, sinon sa position de repli. */
function shotPoint(s: GuideShot, byName: Map<string, VpxPlayfield['items']>): { point?: [number, number]; named: boolean; found: boolean } {
  const names = [s.el ?? []].flat();
  const pts = names.flatMap((name) => (byName.get(name.toLowerCase()) ?? []).map((i) => mean(i.pts)));
  return { point: pts.length ? mean(pts) : s.at, named: names.length > 0, found: pts.length > 0 };
}

/** Les coups qui n'ont pas de place sur cette table (diagnostic : le guide s'y lit en texte). */
export function guideUnplaced(guide: TableGuide, pf: VpxPlayfield): { n: string; name: string; el: string[] }[] {
  const byName = itemsByName(pf);
  return Object.entries(guide.shots).flatMap(([n, s]) => (shotPoint(s, byName).point ? [] : [{ n, name: s.name, el: [s.el ?? []].flat() }]));
}

/**
 * Place le guide sur le plateau de la table : chaque coup au centre de ses éléments, les flippers
 * principaux (les deux plus bas, de part et d'autre du milieu), le lanceur. Indéfini si un coup n'a
 * pas de place (ni élément ni repli), ou si moins des trois quarts des coups désignés par un élément
 * se trouvent dans la table : ce n'est pas la recréation pour laquelle le guide a été écrit.
 */
export function placeGuide(guide: TableGuide, pf: VpxPlayfield): PlacedGuide | undefined {
  const width = pf.right - pf.left;
  const height = pf.bottom - pf.top;
  const local = (p: [number, number]): [number, number] => [p[0] - pf.left, p[1] - pf.top];
  const byName = itemsByName(pf);
  const shots: PlacedGuide['shots'] = {};
  let named = 0;
  let found = 0;
  for (const [n, s] of Object.entries(guide.shots)) {
    const at = shotPoint(s, byName);
    if (!at.point) return undefined;
    if (at.named) named++;
    if (at.found) found++;
    const [x, y] = local(at.point);
    shots[n] = { name: s.name, x, y };
  }
  if (named && found < named * 0.75) return undefined;
  const flips = pf.items.filter((i) => i.type === 'flipper').map((i) => local(i.pts[0]!)).sort((a, b) => b[1] - a[1]);
  const lp = flips.find((p) => p[0] < width / 2) ?? [width * 0.3, height * 0.85];
  const rp = flips.find((p) => p[0] >= width / 2) ?? [width * 0.62, height * 0.85];
  const len = width * 0.11;
  const plunger = pf.items.find((i) => i.type === 'plunger');
  const schema: PlacedGuide['schema'] = [];
  for (const i of pf.items) {
    if (i.type === 'wall' || i.type === 'ramp' || i.type === 'bumper' || i.type === 'target' || i.type === 'kicker') schema.push({ type: i.type, pts: i.pts.map(local) });
  }
  return {
    guide,
    width,
    height,
    shots,
    bats: [
      [lp, [lp[0] + len, lp[1] + len * 0.5]],
      [rp, [rp[0] - len, rp[1] + len * 0.5]],
    ],
    from: { l: [lp[0] + len * 0.95, lp[1] + len * 0.3], r: [rp[0] - len * 0.95, rp[1] + len * 0.3], plunger: plunger ? local(plunger.pts[0]!) : [width * 0.94, height * 0.95] },
    schema,
    named,
    found,
  };
}

/** Tracé d'un tir, en unités du plateau : une courbe du flipper (ou du lanceur) au coup, et l'angle de la flèche. */
export function guidePath(placed: PlacedGuide, from: GuideFrom, to: number): { d: string; end: [number, number]; angle: number } | undefined {
  const shot = placed.shots[String(to)];
  if (!shot) return undefined;
  const { width: w, height: h } = placed;
  const end: [number, number] = [shot.x, shot.y + h * 0.04];
  let d: string;
  let control: [number, number];
  if (from === 'plunger') {
    const [px, py] = placed.from.plunger;
    const turn = Math.min(py - h * 0.1, shot.y + h * 0.12);
    control = [px, end[1]];
    d = `M${px} ${py} L${px} ${turn} Q${px} ${end[1]} ${end[0]} ${end[1]}`;
  } else {
    const [x0, y0] = placed.from[from];
    control = [(x0 + shot.x) / 2 + (from === 'l' ? 0.095 : -0.095) * w, (y0 + shot.y) / 2 + 0.06 * h];
    d = `M${x0} ${y0} Q${control[0]} ${control[1]} ${end[0]} ${end[1]}`;
  }
  return { d, end, angle: (Math.atan2(end[1] - control[1], end[0] - control[0]) * 180) / Math.PI };
}

/** Une page du guide, telle que la dessine le rendu (app/renderer/guide.js), en unités du plateau. */
export interface GuideView {
  kind: 'guide';
  source: string;
  /** Guide en français montré dans une autre langue. */
  french: boolean;
  title: string;
  sub: string;
  index: number;
  count: number;
  page: GuidePage;
  width: number;
  height: number;
  aspect: number;
  /** Adresse de l'image du plateau à plat ; sans elle, le plateau est dessiné (schema). */
  image?: string;
  /** Vue de la table avec ses objets (média « Plateau »), calée sur image par le rendu (guide-calage.js). */
  vue?: { url: string; video: boolean };
  schema?: PlacedGuide['schema'];
  shots: { n: string; name: string; x: number; y: number; lit: boolean; detail?: string; roles: GuideRole[] }[];
  /** Les coups cités par leur [n] dans le texte de la page, avec leur nom : le rendu les légende, où que soit leur pastille. */
  cited: { n: string; name: string }[];
  bats: PlacedGuide['bats'];
  paths: { d: string; end: [number, number]; angle: number; second: boolean; to: string }[];
}

/** Le rôle d'un coup sur une page du guide : le rang de la page, son titre, la précision donnée. */
export interface GuideRole {
  page: number;
  title: string;
  detail: string;
}

/** Pages du guide placé : le plateau, tous ses coups (allumés ceux de la page, avec leur précision), les tirs de la page. */
export function guideViews(placed: PlacedGuide, opts: { image?: string; vue?: GuideView['vue']; french: boolean }): GuideView[] {
  const g = placed.guide;
  return g.pages.map((page, index) => ({
    kind: 'guide' as const,
    source: g.source,
    french: opts.french,
    title: g.title,
    sub: g.sub,
    index,
    count: g.pages.length,
    page,
    width: placed.width,
    height: placed.height,
    aspect: placed.width / placed.height,
    image: opts.image,
    vue: opts.image ? opts.vue : undefined,
    schema: opts.image ? undefined : placed.schema,
    shots: Object.entries(placed.shots).map(([n, s]) => ({ n, name: s.name, x: s.x, y: s.y, lit: page.shots?.[n] !== undefined, detail: page.shots?.[n], roles: guideRoles(g, n) })),
    cited: guideCited(page, placed),
    bats: placed.bats,
    paths: (page.paths ?? []).flatMap(([from, to, second]) => {
      const path = guidePath(placed, from, to);
      return path ? [{ ...path, second: second === 2, to: String(to) }] : [];
    }),
  }));
}

/** Les numéros que les textes d'une page citent par [n], dans l'ordre, sans doublon. */
export function guideRefs(page: GuidePage): string[] {
  const texts = [page.title, page.intro, ...(page.steps ?? []), page.final, ...(page.tips ?? []).flat(), page.warn, ...[page.note].flat(), ...(page.phases ?? []), ...Object.values(page.shots ?? {})];
  return [...new Set(texts.flatMap((text) => [...String(text ?? '').matchAll(/\[(\d+)\]/g)].map((m) => m[1]!)))];
}

/** Les coups que le texte de la page cite par [n], dans l'ordre où il les cite, avec leur nom. */
export function guideCited(page: GuidePage, placed: Pick<PlacedGuide, 'shots'>): { n: string; name: string }[] {
  return guideRefs(page).flatMap((n) => (placed.shots[n] ? [{ n, name: placed.shots[n]!.name }] : []));
}

/** Ce que fait un coup sur chaque page du guide qui le précise, dans l'ordre des pages. */
function guideRoles(guide: TableGuide, n: string): GuideRole[] {
  return guide.pages.flatMap((p, page) => (p.shots?.[n] === undefined ? [] : [{ page, title: p.title, detail: p.shots[n]! }]));
}

/**
 * Les coups qu'on parcourt tir par tir sur une page : ceux qu'elle précise, dans l'ordre où on les joue (les
 * tirs de la page), puis les autres par numéro. Une page sans coup précisé n'en a aucun.
 */
export function guideFocusOrder(view: Pick<GuideView, 'shots' | 'paths'>): string[] {
  const lit = view.shots.filter((s) => s.detail !== undefined).map((s) => s.n);
  const played = [...new Set(view.paths.map((p) => p.to))].filter((n) => lit.includes(n));
  return [...played, ...lit.filter((n) => !played.includes(n)).sort((a, b) => Number(a) - Number(b))];
}
