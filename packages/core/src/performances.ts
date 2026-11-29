// Onglet « Performances » de la Santé de la borne : tout ce qui ralentit la borne, avec la cause mesurée et le remède
// de chaque point. Rien n'est mesuré ici : les faits viennent de ce que Cyber Pinball relève déjà.
//  - Les tables qui ont ramé ou saccadé à leur dernière partie (relevé des parties, vpxcadence.ts), avec la cause notée
//    pendant la partie : un antivirus (le module où le fil des images attendait, STALL_PLACES), le script de la table,
//    le décodage d'une vidéo, le pilote de la carte graphique, ou un écran annexe plus lent qui cale la partie.
//  - Defender : l'état de l'exclusion de VPX (defender.ts), repris tel quel.
//  - Windows, les écrans, la carte graphique : le relevé de la fiche technique (techsheet.ts, pcLines).
//
// Un autre antivirus que Defender n'apparaît que quand la mesure le désigne : jamais Windows n'est interrogé sur les
// antivirus installés (techsheet.ts, powershell.ts). Cyber Pinball n'y pose rien : la marche à suivre de cet antivirus,
// et le chemin de VPX à coller dans ses exclusions. performances.test.ts fixe ces règles.

import { antivirusHit, type DefenderHealthFacts } from './defender';
import { defenderLines, type HealthState } from './health';
import { formatList, t, tn } from './i18n';
import type { IconName } from './icons';
import { pcLines, type PcHealthFacts } from './techsheet';
import type { StallCauseKind, TableCadenceEntry } from './vpxcadence';

// ---------- Antivirus ----------

/** Les antivirus dont Cyber Pinball reconnaît le module (STALL_PLACES), plus « un autre » (fournisseur AMSI inconnu). */
export const ANTIVIRUS_GUIDES = ['mcafee', 'avast', 'bitdefender', 'kaspersky', 'eset', 'malwarebytes', 'sophos', 'other'] as const;
export type AntivirusGuideId = (typeof ANTIVIRUS_GUIDES)[number];

/** Le nom relevé dans STALL_PLACES (« l'antivirus McAfee, … ») vers sa marche à suivre. */
const GUIDE_OF_NAME: Record<string, AntivirusGuideId> = {
  McAfee: 'mcafee',
  'Avast ou AVG': 'avast', // i18n-ignore : nom relevé dans STALL_PLACES, comparé
  Bitdefender: 'bitdefender',
  Kaspersky: 'kaspersky',
  ESET: 'eset',
  Malwarebytes: 'malwarebytes',
  Sophos: 'sophos',
};

export function antivirusGuideOf(name: string | undefined): AntivirusGuideId {
  return (name && GUIDE_OF_NAME[name]) || 'other';
}

export interface AntivirusGuide {
  id: AntivirusGuideId;
  /** Le nom affiché (« McAfee », « un antivirus tiers »). */
  name: string;
  /** Les étapes, dans l'ordre ; le chemin de VPX se colle à l'étape qui le dit. */
  steps: string[];
}

/**
 * Comment exclure VPX de l'analyse de cet antivirus, d'après la documentation de chaque éditeur. Les noms des menus
 * changent d'une version à l'autre : l'écran rappelle de chercher « exclusion » ou « exception » (antivirusGuideNote).
 */
export function antivirusGuide(id: AntivirusGuideId): AntivirusGuide {
  const paste = t('Colle le chemin de VPX (bouton « Copier le chemin de VPX » ci-dessous), puis valide.');
  const replay = t('Relance une partie de la table : Cyber Pinball mesurera si les à-coups ont disparu.');
  switch (id) {
    case 'mcafee':
      return { id, name: 'McAfee', steps: [t('Ouvre McAfee, puis « Ma protection ».'), t('Choisis « Analyse en temps réel », puis « Fichiers exclus ».'), t('Choisis « Ajouter un fichier ».'), paste, replay] };
    case 'avast':
      return { id, name: t('Avast ou AVG'), steps: [t('Ouvre Avast (ou AVG), puis le bouton ☰ en haut à droite et « Paramètres ».'), t('Dans « Général », choisis « Exceptions ».'), t('Choisis « Ajouter une exception ».'), paste, replay] };
    case 'bitdefender':
      return { id, name: 'Bitdefender', steps: [t('Ouvre Bitdefender, puis « Protection ».'), t('Sous « Antivirus », choisis « Ouvrir », puis l’onglet « Paramètres ».'), t('Choisis « Gérer les exceptions », puis « Ajouter une exception ».'), paste, replay] };
    case 'kaspersky':
      return { id, name: 'Kaspersky', steps: [t('Ouvre Kaspersky, puis les paramètres (roue dentée).'), t('Choisis « Paramètres de sécurité », puis « Menaces et exclusions ».'), t('Choisis « Gérer les exclusions », puis « Ajouter ».'), paste, replay] };
    case 'eset':
      return { id, name: 'ESET', steps: [t('Ouvre ESET, puis « Configuration » et « Configuration avancée » (touche F5).'), t('Choisis « Détection », puis « Exclusions de performance » et « Modifier ».'), t('Choisis « Ajouter ».'), paste, replay] };
    case 'malwarebytes':
      return { id, name: 'Malwarebytes', steps: [t('Ouvre Malwarebytes, puis « Paramètres ».'), t('Choisis « Liste d’autorisation », puis « Ajouter ».'), t('Choisis « Autoriser un fichier ou un dossier ».'), paste, replay] };
    case 'sophos':
      return { id, name: 'Sophos', steps: [t('Ouvre le tableau de bord de Sophos (en ligne pour Sophos Home), puis cette borne.'), t('Choisis « Exceptions », puis « Ajouter une exception » pour un fichier.'), paste, replay] };
    case 'other':
      return { id, name: t('un antivirus tiers'), steps: [t('Ouvre ton antivirus et cherche « Exclusions » ou « Exceptions » dans ses réglages.'), t('Ajoute un fichier à exclure de l’analyse en temps réel.'), paste, replay] };
  }
}

/** La phrase de l'assistant de premier lancement : rien n'est posé à l'installation, la mesure vient d'abord. */
export function antivirusFirstLaunchNotice(): string {
  return t('Certaines tables peuvent ramer à cause de l’antivirus : Cyber Pinball le mesurera pendant tes parties et te proposera la solution dans Santé de la borne > Performances.');
}

/** Sous les étapes : pourquoi elles peuvent différer, et ce que Cyber Pinball ne fait pas. */
export function antivirusGuideNote(name: string): string {
  return t('Les écrans de {name} changent d’une version à l’autre : cherche « exclusion » ou « exception ». Cyber Pinball ne change jamais les réglages d’un autre antivirus que celui de Windows.', { name });
}

// ---------- Faits ----------

/** Pourquoi une table a ramé, d'après sa dernière partie mesurée. */
export type PerfCause =
  | { kind: 'defender'; module: string }
  | { kind: 'antivirus'; guide: AntivirusGuideId; name?: string; module: string }
  | { kind: StallCauseKind; module: string }
  | { kind: 'screen'; display: string; hz: number }
  | { kind: 'unknown' };

export interface PerfTable {
  file: string;
  title: string;
  fps: number;
  targetFps?: number;
  stalls: number;
  max: number;
  slow: boolean;
  stutters: boolean;
  cause: PerfCause;
}

/** Ce que montre l'onglet : relevé à chaque ouverture, rien n'est gardé à part. */
export interface PerfFacts {
  /** Tables qui ont au moins une partie mesurée. */
  measured: number;
  /** Celles dont la dernière partie a ramé ou saccadé, la plus récente d'abord. */
  tables: PerfTable[];
  defender?: DefenderHealthFacts;
  pc?: PcHealthFacts;
}

/** Tables montrées au plus. */
export const PERF_TABLES = 8;
/** Part des relevés au-delà de laquelle une cause hors antivirus est nommée (même règle que pour l'antivirus). */
export const PERF_CAUSE_SHARE = 0.5;

/** La cause d'une partie qui a ramé : antivirus (antivirusHit), puis ce que le relevé a reconnu, puis l'écran annexe. */
export function perfCause(entry: TableCadenceEntry): PerfCause {
  const hit = antivirusHit(entry);
  if (hit === 'defender') return { kind: 'defender', module: entry.av!.module };
  if (hit === 'other') return { kind: 'antivirus', guide: antivirusGuideOf(entry.av!.name), ...(entry.av!.name ? { name: entry.av!.name } : {}), module: entry.av!.module };
  if (entry.cause && entry.cause.share > PERF_CAUSE_SHARE) return { kind: entry.cause.kind, module: entry.cause.module };
  if (entry.cap) return { kind: 'screen', display: entry.cap.display, hz: entry.cap.hz };
  return { kind: 'unknown' };
}

/** Les tables à montrer, d'après le relevé des parties (readCadenceLog) ; `titleOf` donne le titre d'un fichier. */
export function perfFacts(games: readonly TableCadenceEntry[], titleOf: (file: string) => string | undefined, extra: Pick<PerfFacts, 'defender' | 'pc'> = {}): PerfFacts {
  const last = new Map<string, TableCadenceEntry>();
  for (const g of games) {
    const key = g.file.toLowerCase();
    const seen = last.get(key);
    if (!seen || g.at > seen.at) last.set(key, g);
  }
  const tables = [...last.values()]
    .filter((g) => g.slow || g.stutters)
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, PERF_TABLES)
    .map((g): PerfTable => ({
      file: g.file,
      title: titleOf(g.file) ?? fileTitle(g.file),
      fps: g.fps,
      ...(g.targetFps ? { targetFps: g.targetFps } : {}),
      stalls: g.stalls,
      max: g.max,
      slow: g.slow,
      stutters: g.stutters,
      cause: perfCause(g),
    }));
  return { measured: last.size, tables, ...extra };
}

const fileTitle = (file: string) => file.split(/[\\/]/).at(-1)!.replace(/\.vpx$/i, '');

// ---------- Lignes ----------

export const PERF_GROUPS = ['tables', 'windows', 'screens', 'pc'] as const;
export type PerfGroup = (typeof PERF_GROUPS)[number];

/** Où mène une ligne de l'onglet. */
export type PerfTarget =
  /** L'écran de Defender (defender-menu.ts) : Cyber Pinball pose ou retire l'exclusion. */
  | { kind: 'defender' }
  /** La marche à suivre d'un autre antivirus, avec le chemin de VPX à copier. */
  | { kind: 'guide'; guide: AntivirusGuideId; name?: string; table: string }
  /** Le diagnostic de la table. */
  | { kind: 'doctor'; file: string }
  /** Le mode d'alimentation : le réglage de Windows et les étapes (Cyber Pinball ne le change pas, coexistence.ts). */
  | { kind: 'power' }
  /** Les réglages d'affichage de Windows et les étapes. */
  | { kind: 'display' }
  /** Un bloc de la fiche technique. */
  | { kind: 'sheet'; block: 'pc' | 'windows' | 'displays' };

/** Chaque sorte de cible : l'application en ouvre une pour chacune (app/src/performances.ts). */
export const PERF_TARGET_KINDS = ['defender', 'guide', 'doctor', 'power', 'display', 'sheet'] as const satisfies readonly PerfTarget['kind'][];

export interface PerfLine {
  group: PerfGroup;
  state: HealthState;
  title: string;
  detail?: string;
  /** Ce que la ligne ouvre. */
  go: string;
  target: PerfTarget;
}

const fr = (n: number) => String(Math.round(n * 10) / 10);

/** Ce que la mesure dit de la partie : « 41 images/s pour 60 · 12 à-coups ». */
export function perfMeasure(table: Pick<PerfTable, 'fps' | 'targetFps' | 'stalls'>): string {
  const fps = table.targetFps ? t('{fps} images/s pour {target}', { fps: fr(table.fps), target: fr(table.targetFps) }) : t('{fps} images/s', { fps: fr(table.fps) });
  return table.stalls ? `${fps} · ${tn(table.stalls, '{n} à-coup', '{n} à-coups')}` : fps;
}

function tableLine(table: PerfTable): PerfLine {
  const measure = perfMeasure(table);
  const base = { group: 'tables', state: 'check', title: table.title } as const;
  const c = table.cause;
  switch (c.kind) {
    case 'defender':
      return { ...base, detail: t('{measure} · l’antivirus de Windows analyse ce que compile son script', { measure }), go: t('Exclure VPX de l’analyse de Defender'), target: { kind: 'defender' } };
    case 'antivirus': {
      const name = c.name ? antivirusGuide(c.guide).name : undefined;
      return {
        ...base,
        detail: name ? t('{measure} · l’antivirus {name} analyse ce que compile son script', { measure, name }) : t('{measure} · un antivirus analyse ce que compile son script', { measure }),
        go: name ? t('Marche à suivre pour {name}', { name }) : t('Marche à suivre pour ton antivirus'),
        target: { kind: 'guide', guide: c.guide, ...(name ? { name } : {}), table: table.title },
      };
    }
    case 'script':
      return { ...base, detail: t('{measure} · son script occupe VPX pendant les à-coups', { measure }), go: t('Ouvrir le diagnostic de la table'), target: { kind: 'doctor', file: table.file } };
    case 'video':
      return { ...base, detail: t('{measure} · le décodage d’une vidéo (PuP-Pack, DMD) bloque l’image', { measure }), go: t('Ouvrir le diagnostic de la table'), target: { kind: 'doctor', file: table.file } };
    case 'gpu':
      return { ...base, detail: t('{measure} · le pilote de la carte graphique bloque l’image', { measure }), go: t('Fiche technique : carte graphique'), target: { kind: 'sheet', block: 'pc' } };
    case 'screen':
      return { ...base, detail: t('{measure} · calée sur l’écran {display} à {hz} Hz', { measure, display: c.display, hz: fr(c.hz) }), go: t('Régler la fréquence de cet écran'), target: { kind: 'display' } };
    case 'unknown':
      return { ...base, detail: t('{measure} · cause non relevée pendant la partie', { measure }), go: t('Ouvrir le diagnostic de la table'), target: { kind: 'doctor', file: table.file } };
  }
}

/**
 * Les lignes de l'onglet, groupe par groupe. Seul ce qui est mesuré : pas de relevé de la fiche technique, pas de groupe
 * Windows ni Écrans ; pas de partie mesurée, pas de table.
 */
export function perfLines(facts: PerfFacts): PerfLine[] {
  const lines: PerfLine[] = facts.tables.map(tableLine);
  if (facts.defender) for (const l of defenderLines(facts.defender)) lines.push({ group: 'windows', state: l.state, title: l.title, ...(l.detail ? { detail: l.detail } : {}), go: l.go, target: { kind: 'defender' } });
  const pc = facts.pc;
  if (pc) {
    if (pc.power) {
      const saver = pc.power.scheme === 'saver';
      lines.push(
        saver
          ? { group: 'windows', state: 'check', title: t('Mode d’alimentation économique'), detail: t('Processeur et carte graphique bridés pendant les parties'), go: t('Passer en « Performances élevées »'), target: { kind: 'power' } }
          : { group: 'windows', state: 'ok', title: t('Mode d’alimentation sans bridage'), go: t('Voir le mode d’alimentation'), target: { kind: 'power' } },
      );
    }
    for (const l of pcLines(pc)) {
      if (l.target.kind !== 'sheet') continue;
      const block = l.target.block;
      if (block === 'displays') lines.push({ group: 'screens', state: l.state, title: l.title, ...(l.detail ? { detail: l.detail } : {}), go: l.state === 'ok' ? t('Voir les réglages d’affichage') : t('Régler la fréquence de cet écran'), target: { kind: 'display' } });
      else if (block === 'pc') lines.push({ group: 'pc', state: l.state, title: l.title, ...(l.detail ? { detail: l.detail } : {}), go: l.go, target: { kind: 'sheet', block: 'pc' } });
      // Le mode d'alimentation a sa ligne ci-dessus ; le redémarrage en attente ne ralentit pas les parties.
    }
  }
  return lines;
}

/** Intertitre et icône de chaque groupe. */
export function perfGroupInfo(group: PerfGroup): { title: string; icon: IconName } {
  switch (group) {
    case 'tables':
      return { title: t('Tables qui ont ramé'), icon: 'tables' };
    case 'windows':
      return { title: t('Windows'), icon: 'chip' };
    case 'screens':
      return { title: t('Écrans'), icon: 'screens' };
    case 'pc':
      return { title: t('Carte graphique et mémoire'), icon: 'gauge' };
  }
}

/** Le texte de tête de l'onglet. */
export function perfLead(facts: PerfFacts): string {
  if (!facts.measured) return t('Aucune partie mesurée pour l’instant : après chaque partie, Cyber Pinball note si la table a ramé et pourquoi.');
  if (!facts.tables.length) return tn(facts.measured, 'Aucune table n’a ramé à sa dernière partie ({n} table mesurée).', 'Aucune table n’a ramé à sa dernière partie ({n} tables mesurées).');
  const causes = [...new Set(facts.tables.map((tb) => causeWord(tb.cause)).filter((w): w is string => Boolean(w)))];
  const head = tn(facts.tables.length, '{n} table a ramé à sa dernière partie.', '{n} tables ont ramé à leur dernière partie.');
  return causes.length ? `${head} ${t('En cause : {causes}.', { causes: formatList(causes) })}` : head;
}

function causeWord(c: PerfCause): string | undefined {
  switch (c.kind) {
    case 'defender':
      return t('l’antivirus de Windows');
    case 'antivirus':
      return c.name ? antivirusGuide(c.guide).name : t('un antivirus');
    case 'script':
      return t('le script de la table');
    case 'video':
      return t('une vidéo');
    case 'gpu':
      return t('le pilote de la carte graphique');
    case 'screen':
      return t('un écran plus lent');
    case 'unknown':
      return undefined;
  }
}

/** Le décompte sous l'onglet : les points à voir. */
export function perfCount(lines: readonly PerfLine[]): number {
  return lines.filter((l) => l.state !== 'ok').length;
}

// ---------- Réglages de Windows ----------

/** Les étapes du mode d'alimentation, ouvert dans les réglages de Windows (ms-settings:powersleep). */
export function powerSteps(): string[] {
  return [
    t('Dans les réglages de Windows qui s’ouvrent, va dans « Alimentation » (« Alimentation et batterie » sur un portable).'),
    t('À « Mode d’alimentation », choisis « Performances optimales ».'),
    t('Sur certains PC, le choix est dans « Paramètres d’alimentation supplémentaires » : coche « Performances élevées ».'),
    t('Reviens dans Cyber Pinball : la Santé relira le mode au prochain relevé de la fiche technique.'),
  ];
}

/** Les étapes de la fréquence d'un écran, ouvert dans les réglages d'affichage de Windows (ms-settings:display-advanced). */
export function displaySteps(): string[] {
  return [
    t('Dans les réglages de Windows qui s’ouvrent, choisis l’écran en haut de la page.'),
    t('À « Choisir une fréquence d’actualisation », prends la plus haute proposée.'),
    t('Garde les modifications quand Windows le demande.'),
    t('Relance une partie : Cyber Pinball mesurera la nouvelle cadence.'),
  ];
}

/** Adresses des réglages de Windows ouverts par l'onglet. */
export const WINDOWS_SETTINGS = {
  power: 'ms-settings:powersleep', // i18n-ignore : adresse de Windows
  display: 'ms-settings:display-advanced', // i18n-ignore : adresse de Windows
} as const;
