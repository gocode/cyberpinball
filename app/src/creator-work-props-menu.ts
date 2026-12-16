// Les écrans qui décrivent une partie d'une création du Catalogue : sa catégorie (le groupe d'abord, puis la
// catégorie dans le groupe, jamais une liste de vingt-cinq lignes) et les propriétés que le créateur coche
// (simulateur, usage, écrans, format des médias, nature), que les filtres de l'avant-première reprennent.
// Vocabulaire : front-end, jamais « le menu ».

import {
  kindsOfGroup,
  mediaTypeOfKind,
  t,
  VPX_MINS,
  WORK_DEFINITIONS,
  WORK_GROUPS,
  WORK_KIND_GROUP,
  WORK_NATURES,
  WORK_ORIENTATIONS,
  WORK_SIMULATORS,
  WORK_SUPPORTS,
  WORK_LANGUES,
  WORK_USAGES,
  workGroupLabel,
  workKindLabel,
  type WorkGroup,
  type WorkKind,
  type WorkProps,
} from '@cyberpinball/core';
import type { Action, Built, Row } from './library';

/** Les libellés des valeurs de propriété, partagés avec les filtres (creator-filters-menu.ts). */
export const PROP_LABEL = {
  simulateur: { vpx: () => t('Visual Pinball X'), fp: () => t('Future Pinball') },
  vpxMin: { '10.7': () => t('VPX 10.7 ou plus'), '10.8': () => t('VPX 10.8 ou plus') },
  usage: { borne: () => t('Borne (pincab)'), bureau: () => t('Bureau'), vr: () => t('Réalité virtuelle'), fss: () => t('Écran seul (FSS)') },
  langue: { fr: () => t('Français'), en: () => t('Anglais'), de: () => t('Allemand'), es: () => t('Espagnol'), it: () => t('Italien'), pt: () => t('Portugais'), nl: () => t('Néerlandais') },
  ecrans: { 2: () => t('2 écrans'), 3: () => t('3 écrans') },
  dmd: { true: () => t('Avec DMD'), false: () => t('Sans DMD') },
  orientation: { portrait: () => t('Portrait'), paysage: () => t('Paysage') },
  definition: { hd: () => t('HD'), '4k': () => t('4K') },
  support: { image: () => t('Image'), video: () => t('Vidéo') },
  nature: { originale: () => t('Table originale'), recreation: () => t('Recréation d’une machine réelle'), mod: () => t('Mod d’une autre table') },
} as const;

const NOT_SAID = () => t('Non précisé');

/** La valeur suivante d'une liste, puis « non précisé » : un appui fait le tour des choix. */
export function nextOf<T>(list: readonly T[], current: T | undefined): T | undefined {
  if (current === undefined) return list[0];
  const at = list.indexOf(current);
  return at + 1 < list.length ? list[at + 1] : undefined;
}

// ---------- La catégorie ----------

/** Le groupe d'abord (quatre lignes), puis la catégorie dans le groupe. */
export function buildKindGroups(current: WorkKind, name: string, choose: (kind: WorkKind) => void, back: () => void, openScreen: (build: () => Built, at?: number) => void): Built {
  const currentGroup = WORK_KIND_GROUP[current];
  const rows: Row[] = WORK_GROUPS.map((group, i) => ({ text: workGroupLabel(group), detail: kindsOfGroup(group).length > 4 ? t('{n} catégories', { n: kindsOfGroup(group).length }) : kindsOfGroup(group).map((k) => workKindLabel(k)).join(' · '), icon: 'layers', action: i, pick: true, ...(group === currentGroup ? { badges: [workKindLabel(current)] } : {}) }));
  return {
    heading: name,
    icon: 'layers',
    subheading: t('Quelle sorte de fichier ?'),
    lead: t('Choisis le groupe, puis la catégorie : c’est là que la création se range au Catalogue.'),
    sections: [{ rows }],
    actions: [...WORK_GROUPS.map((group, i) => ({ label: workGroupLabel(group), key: `groupe-${i}`, run: () => openScreen(() => buildKindsOf(group, current, name, choose, () => openScreen(() => buildKindGroups(current, name, choose, back, openScreen), i)), 0) })), { label: t('Retour'), icon: 'back' as const, run: back }],
    back,
  };
}

function buildKindsOf(group: WorkGroup, current: WorkKind, name: string, choose: (kind: WorkKind) => void, back: () => void): Built {
  const kinds = kindsOfGroup(group);
  return {
    heading: name,
    icon: 'layers',
    subheading: workGroupLabel(group),
    sections: [{ rows: kinds.map((k, i) => ({ text: workKindLabel(k), icon: 'folder' as const, action: i, pick: true, ...(k === current ? { badges: [t('Choisie')] } : {}) })) }],
    actions: [...kinds.map((k, i) => ({ label: workKindLabel(k), key: `categorie-${i}`, run: () => choose(k) })), { label: t('Retour'), icon: 'back' as const, run: back }],
    back,
  };
}

// ---------- Les propriétés ----------

interface PropRow {
  label: string;
  value: string | undefined;
  /** Appui : la valeur suivante. */
  next: () => void;
}

export interface PropsEditor {
  props: WorkProps;
  /** Les catégories de la création : elles disent quelles propriétés ont un sens. */
  kinds: WorkKind[];
  /** Applique un changement, l'enregistre et redessine à `at`. */
  change(apply: (props: WorkProps) => void, at: number): void;
  /** Saisie de l'auteur d'origine d'un mod. */
  askOrigin(): void;
  back(): void;
}

const clean = (props: WorkProps): void => {
  for (const key of Object.keys(props) as (keyof WorkProps)[]) if (props[key] === undefined) delete props[key];
  if (props.simulateur === 'fp') delete props.vpxMin;
  if (props.nature !== 'mod') delete props.origine;
  if (!props.usages?.length) delete props.usages;
  if (!props.langues?.length) delete props.langues;
};

/** Les propriétés que la création peut porter, selon ce qu'elle contient. */
export function buildProps(e: PropsEditor): Built {
  const { props } = e;
  const hasTable = e.kinds.some((k) => WORK_KIND_GROUP[k] === 'tables');
  const hasMedia = e.kinds.some((k) => mediaTypeOfKind(k) !== undefined);
  const rows: PropRow[] = [];
  const set = (apply: (p: WorkProps) => void) => (at: number) => e.change((p) => {
    apply(p);
    clean(p);
  }, at);
  const add = (label: string, value: string | undefined, next: (p: WorkProps) => void) => {
    const i = rows.length;
    rows.push({ label, value, next: () => set(next)(i) });
  };
  const label = <K extends keyof typeof PROP_LABEL>(group: K, value: string | number | boolean | undefined): string | undefined => (value === undefined ? undefined : (PROP_LABEL[group] as Record<string, () => string>)[String(value)]?.());

  if (hasTable) {
    add(t('Simulateur'), label('simulateur', props.simulateur), (p) => (p.simulateur = nextOf(WORK_SIMULATORS, p.simulateur)));
    if (props.simulateur !== 'fp') add(t('Version de VPX'), label('vpxMin', props.vpxMin), (p) => (p.vpxMin = nextOf(VPX_MINS, p.vpxMin)));
  }
  for (const usage of WORK_USAGES) add(PROP_LABEL.usage[usage](), props.usages?.includes(usage) ? t('Oui') : undefined, (p) => (p.usages = p.usages?.includes(usage) ? p.usages.filter((u) => u !== usage) : WORK_USAGES.filter((u) => u === usage || p.usages?.includes(u))));
  for (const langue of WORK_LANGUES) add(t('Langue : {name}', { name: PROP_LABEL.langue[langue]() }), props.langues?.includes(langue) ? t('Oui') : undefined, (p) => (p.langues = p.langues?.includes(langue) ? p.langues.filter((l) => l !== langue) : WORK_LANGUES.filter((l) => l === langue || p.langues?.includes(l))));
  add(t('Écrans'), label('ecrans', props.ecrans), (p) => (p.ecrans = nextOf([2, 3] as const, p.ecrans)));
  add(t('DMD'), props.dmd === undefined ? undefined : PROP_LABEL.dmd[String(props.dmd) as 'true' | 'false'](), (p) => (p.dmd = p.dmd === undefined ? true : p.dmd ? false : undefined));
  if (hasMedia) {
    add(t('Format'), label('orientation', props.orientation), (p) => (p.orientation = nextOf(WORK_ORIENTATIONS, p.orientation)));
    add(t('Définition'), label('definition', props.definition), (p) => (p.definition = nextOf(WORK_DEFINITIONS, p.definition)));
    add(t('Support'), label('support', props.support), (p) => (p.support = nextOf(WORK_SUPPORTS, p.support)));
  }
  if (hasTable) add(t('Nature'), label('nature', props.nature), (p) => (p.nature = nextOf(WORK_NATURES, p.nature)));

  const lines: Row[] = rows.map((r, i) => ({ text: r.label, detail: r.value ?? NOT_SAID(), icon: r.value ? ('check' as const) : ('info' as const), action: i, pick: true, ...(r.value ? {} : { tone: 'quiet' as const }) }));
  const actions: Action[] = rows.map((r, i) => ({ label: r.label, key: `propriete-${i}`, run: r.next }));
  if (hasTable && props.nature === 'mod') {
    lines.push({ text: t('Auteur d’origine'), detail: props.origine ?? NOT_SAID(), icon: 'account', action: actions.length, pick: true, ...(props.origine ? {} : { tone: 'quiet' as const }) });
    actions.push({ label: t('Auteur d’origine'), key: 'origine', run: () => e.askOrigin() });
  }
  actions.push({ label: t('Terminé'), icon: 'back', run: e.back });
  return {
    heading: t('Propriétés de la création'),
    icon: 'info',
    subheading: t('Elles servent de filtres dans le Catalogue'),
    lead: t('Chaque appui passe à la valeur suivante. Ce que Cyber Pinball lit dans tes fichiers (version de VPX, format des médias) est déjà rempli.'),
    sections: [{ rows: lines }],
    actions,
    back: e.back,
  };
}

/** Les propriétés cochées, en quelques mots : « VPX 10.8 ou plus · Borne (pincab) · 3 écrans ». */
export function propLabels(props: WorkProps | undefined): string[] {
  if (!props) return [];
  const pick = <K extends keyof typeof PROP_LABEL>(group: K, value: string | number | boolean | undefined): string[] => {
    const text = value === undefined ? undefined : (PROP_LABEL[group] as Record<string, () => string>)[String(value)]?.();
    return text ? [text] : [];
  };
  return [
    ...pick('simulateur', props.simulateur),
    ...pick('vpxMin', props.vpxMin),
    ...(props.usages ?? []).flatMap((u) => pick('usage', u)),
    ...(props.langues ?? []).flatMap((l) => pick('langue', l)),
    ...pick('ecrans', props.ecrans),
    ...pick('dmd', props.dmd === undefined ? undefined : String(props.dmd)),
    ...pick('orientation', props.orientation),
    ...pick('definition', props.definition),
    ...pick('support', props.support),
    ...pick('nature', props.nature),
    ...(props.origine ? [t('d’après {author}', { author: props.origine })] : []),
  ];
}
