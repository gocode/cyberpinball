// Menu système > Ma borne > Émulateurs > VPX > Autres versions de VPX (autres-vpx.ts) : les VPX déjà installés sur le PC (10.7,
// 10.6…) que des tables peuvent choisir ; jamais un de la même série que celui de Cyber Pinball (ownVpxReplaces). Ceux des autres installations (PinUP Popper, PinballX, dossier de VPX)
// sont proposés d'un Start ; un autre se choisit par son exécutable. Tant que la liste est vide, ni la fiche ni
// l'installation d'une table ne proposent de choix.

import * as fs from 'node:fs';
import {
  OTHER_VPX_LIMITS,
  OWN_VPX_CHOICE,
  TRIAL_VPX_CHOICE,
  otherVpxShortVersion,
  addOtherVpx,
  checkOtherVpx,
  formatList,
  matchOtherVpx,
  otherVpxFor,
  otherVpxLabel,
  ownVpxLabel,
  ownVpxReplaces,
  readOtherVpx,
  readVpxFileVersion,
  tableTooNew,
  removeOtherVpx,
  say,
  t,
  tLater,
  tn,
  vpxChoiceOf,
  withVpxChoice,
  writeOtherVpx,
  type IconName,
  type LaterText,
  type OtherVpx,
} from '@cyberpinball/core';
import type { Action, Built, ProvidedSystemItem } from './library';
import type { ManagedVpxPort } from './vpx-gere';

export interface OtherVpxMenuHost {
  library: {
    openCustom(build: () => Built, at?: number): void;
    openSystem(): void;
    openNotice(heading: string, lines: string[], then?: () => void): void;
    pick(request: { title: string; icon?: IconName; purpose: LaterText; filter?: { label: string; extensions: string[] }; mode: 'file'; start?: 'cp' | 'windows' }): Promise<string[] | undefined>;
    task(message: string, work: () => Promise<void> | void): Promise<void>;
  };
  dataDir(): string;
  /** Version du VPX de Cyber Pinball (« 10.8.1-5436 ») ; undefined s'il n'est pas installé. */
  ownVersion(): string | undefined;
  /** Le .info de chaque table (le choix CyberPinball.vpx). */
  tables(): { file?: string; info: { [key: string]: unknown } }[];
  /** Exécutables de VPX des autres installations du PC (InstallationLayout.vpxExes). */
  found(): string[];
  /** La liste a changé : la fiche et l'installation d'une table la relisent. */
  changed(): void;
}

/** Ce que Cyber Pinball ne fait pas pour une table jouée avec un autre VPX, en une phrase. */
export function otherVpxLimitsText(): string {
  return t('Pas de {limits} pour ces tables.', { limits: formatList(OTHER_VPX_LIMITS.map((l) => say(l))) });
}

/** Le VPX d'essai (10.9 bêta) que les tables peuvent choisir, tel que la fiche et le plan d'installation le proposent. */
export interface TrialVpxOffer {
  /** Version d'essai installée (« 10.9.0-7328 »). */
  version: string;
  /** Le mode d'essai de la borne s'applique aux tables sans choix. */
  global: boolean;
}

/** Le VPX que la partie de la table lancera (host.tableVpx) : ce que les textes annoncent. */
export interface LaunchedVpx {
  kind: 'own' | 'trial';
  version: string | undefined;
  bySetting: boolean;
  /** Table UnSpike gardée sur le VPX de Cyber Pinball alors que le choix ou la borne demandait l'essai (decideTableVpx). */
  unspikeKept?: boolean;
}

/** « VPX d'essai 10.9.0 (bêta) ». */
export function trialVpxLabel(version: string): string {
  return t('VPX d’essai {version} (bêta)', { version: otherVpxShortVersion(version.replace(/-/g, '.')) });
}

/**
 * « Jouée avec VPX 10.8.0 » : la ligne de la fiche (Gérer la table) et du plan d'installation. `choice` : le choix de
 * la table (VPX de Cyber Pinball ou d'essai, vpxChoiceOf) quand le VPX d'essai est installé (`trial`) ; sans choix, la
 * table suit le mode de la borne.
 */
export function playedWithText(chosen: OtherVpx | undefined, ownVersion: string | undefined, trial?: TrialVpxOffer, choice?: string, launched?: LaunchedVpx): string {
  if (launched && !chosen && trial) {
    const vpx = launched.kind === 'trial' ? trialVpxLabel(launched.version ?? trial.version) : ownVpxLabel(ownVersion);
    if (launched.unspikeKept) return t('Jouée avec {vpx} (UnSpike ne démarre pas avec le VPX d’essai)', { vpx });
    return launched.bySetting ? t('Jouée avec {vpx} (réglage de la borne)', { vpx }) : t('Jouée avec {vpx}', { vpx });
  }
  if (chosen || !trial) return t('Jouée avec {vpx}', { vpx: chosen ? otherVpxLabel(chosen) : ownVpxLabel(ownVersion) });
  if (choice === TRIAL_VPX_CHOICE) return t('Jouée avec {vpx}', { vpx: trialVpxLabel(trial.version) });
  if (choice === OWN_VPX_CHOICE || !trial.global) return t('Jouée avec {vpx}', { vpx: ownVpxLabel(ownVersion) });
  return t('Jouée avec {vpx} (réglage de la borne)', { vpx: trialVpxLabel(trial.version) });
}

/**
 * Écran du choix du VPX d'une table : depuis sa fiche (`planned` faux) ou depuis le plan d'installation. Le curseur
 * se pose sur le choix actuel (vpxChoiceCursor).
 */
export function buildVpxChoice(o: {
  subheading: string;
  planned: boolean;
  others: OtherVpx[];
  current: string | undefined;
  ownVersion: string | undefined;
  /** Le VPX d'essai installé : la table peut le choisir, ou garder le VPX de Cyber Pinball même en mode d'essai. */
  trial?: TrialVpxOffer;
  /**
   * Table UnSpike que le VPX d'essai ne démarre pas (vpxStartsUnspike) : l'essai ne se choisit pas, il ouvre cette
   * explication ; « Comme la borne » la joue avec le VPX de Cyber Pinball.
   */
  confirmTrial?(): void;
  choose(id: string | undefined): void;
  back(): void;
}): Built {
  const trialLead = o.trial && !o.others.length ? (o.planned ? t('Le VPX qui jouera cette table : celui de Cyber Pinball, ou le VPX d’essai (préversion), qui a ses propres réglages. Les scores comptent avec l’un comme avec l’autre.') : t('Le VPX qui joue cette table : celui de Cyber Pinball, ou le VPX d’essai (préversion), qui a ses propres réglages. Les scores comptent avec l’un comme avec l’autre.')) : undefined;
  const lead = trialLead ? trialLead : o.planned
    ? t('Le VPX qui jouera cette table. Un autre VPX est lancé avec ses propres réglages (écrans, fronton, DMD). {limits}', { limits: otherVpxLimitsText() })
    : t('Le VPX qui joue cette table. Un autre VPX est lancé avec ses propres réglages (écrans, fronton, DMD). {limits}', { limits: otherVpxLimitsText() });
  const warned = o.confirmTrial !== undefined;
  const trial = o.trial;
  const mine: Action[] = trial
    ? [
        {
          label: ownVpxLabel(o.ownVersion),
          detail: o.current === OWN_VPX_CHOICE ? t('Avec toutes les fonctions de Cyber Pinball · choix actuel') : t('Avec toutes les fonctions de Cyber Pinball'),
          icon: 'layers',
          tone: o.current === OWN_VPX_CHOICE ? 'ok' : undefined,
          run: () => o.choose(OWN_VPX_CHOICE),
        },
        {
          label: trialVpxLabel(trial.version),
          detail: warned
            ? t('Table UnSpike : la machine Stern ne démarre pas, jouée avec le VPX de Cyber Pinball')
            : o.current === TRIAL_VPX_CHOICE ? t('Préversion de VPX, ses propres réglages · choix actuel') : t('Préversion de VPX, ses propres réglages'),
          icon: warned ? 'alert' : 'layers',
          tone: warned ? 'warning' : o.current === TRIAL_VPX_CHOICE ? 'ok' : undefined,
          run: () => (o.confirmTrial ? o.confirmTrial() : o.choose(TRIAL_VPX_CHOICE)),
        },
        {
          label: t('Comme la borne'),
          detail: [warned && trial.global ? t('Le VPX de Cyber Pinball : UnSpike ne démarre pas avec le VPX d’essai') : trial.global ? t('Le mode d’essai de la borne s’applique : {vpx}', { vpx: trialVpxLabel(trial.version) }) : t('Le VPX de Cyber Pinball (mode d’essai de la borne éteint)'), ...(o.current ? [] : [t('choix actuel')])].join(' · '),
          icon: 'layers',
          tone: o.current ? undefined : 'ok',
          run: () => o.choose(undefined),
        },
      ]
    : [
        {
          label: ownVpxLabel(o.ownVersion),
          detail: o.current ? t('Avec toutes les fonctions de Cyber Pinball') : t('Avec toutes les fonctions de Cyber Pinball · choix actuel'),
          icon: 'layers',
          tone: o.current ? undefined : 'ok',
          run: () => o.choose(undefined),
        },
      ];
  return {
    heading: t('VPX de cette table'),
    icon: 'layers',
    subheading: o.subheading,
    lead,
    sections: [],
    actions: [
      ...mine,
      ...o.others.map(
        (v): Action => ({
          label: otherVpxLabel(v),
          detail: v.id === o.current ? t('{exe} · choix actuel', { exe: v.exe }) : v.exe,
          // Pas d'icône : la même sur chaque VPX ne dirait rien (garde-fou de mise en page) ; le choix
          // actuel se dit dans le détail et la couleur.
          tone: v.id === o.current ? 'ok' : undefined,
          run: () => o.choose(v.id),
        }),
      ),
      { label: t('Retour'), icon: 'back', run: () => o.back() },
    ],
    back: () => o.back(),
  };
}

/** La place du choix actuel dans buildVpxChoice : 0 pour le VPX de Cyber Pinball. Avec le VPX d'essai : Cyber Pinball, essai, « comme la borne », puis les autres. */
export function vpxChoiceCursor(others: OtherVpx[], current: string | undefined, trial?: TrialVpxOffer): number {
  if (!trial) return current ? others.findIndex((v) => v.id === current) + 1 : 0;
  if (current === OWN_VPX_CHOICE) return 0;
  if (current === TRIAL_VPX_CHOICE) return 1;
  return current ? others.findIndex((v) => v.id === current) + 3 : 2;
}

/**
 * Le VPX des tables d'un plan d'installation. `choiceFor` : le choix fait dans le plan, sinon celui avec lequel
 * l'installation d'origine jouait la table (PinUP Popper : son émulateur et son ALTEXE) s'il est dans la liste,
 * sinon celui de la table déjà installée ; undefined : le VPX de Cyber Pinball. Une table enregistrée par un VPX
 * plus récent que celui-là (vpx-format.ts) prend, faute de choix fait dans le plan, le premier qui sait l'ouvrir.
 */
export function createPlanVpx(managed?: Pick<ManagedVpxPort, 'entryFor' | 'prepare'>) {
  /** Version de l'exécutable d'une autre installation, lue une fois par fichier. */
  const versions = new Map<string, string | undefined>();
  const versionOf = (exe: string) => {
    const key = exe.toLowerCase();
    if (!versions.has(key)) {
      const checked = checkOtherVpx(exe, undefined);
      versions.set(key, checked.ok ? checked.version : undefined);
    }
    return versions.get(key);
  };
  /** Format de la table à installer (readVpxFileVersion), lu une fois par fichier. */
  const formats = new Map<string, number | undefined>();
  const formatOf = (table: { steps: { kind: string; from: string }[] }) => {
    const from = table.steps.find((st) => st.kind === 'table')?.from;
    if (!from || !/\.vpx$/i.test(from)) return undefined;
    const key = from.toLowerCase();
    if (!formats.has(key)) formats.set(key, readVpxFileVersion(from));
    return formats.get(key);
  };
  function baseChoice(
    plan: { vpxHints?: Map<string, string> },
    table: { steps: { kind: string; from: string; to?: string }[]; info: { [key: string]: unknown } },
    others: OtherVpx[],
    ownVersion: string | undefined,
  ): string | undefined {
    const from = table.steps.find((st) => st.kind === 'table')?.from;
    const exe = from && plan.vpxHints?.get(from.toLowerCase());
    // Un VPX de la même série que celui de Cyber Pinball (10.8.0 pour notre 10.8.1) : jamais, le nôtre la joue.
    // Une série que Cyber Pinball gère (10.7, 10.6) : sa copie, installée avec la table (vpx-gere.ts).
    if (exe) return managed?.entryFor(exe, versionOf(exe))?.id ?? matchOtherVpx(others, exe, versionOf(exe), ownVersion)?.id;
    const chosen = otherVpxFor(table.info, others, table.steps.find((st) => st.kind === 'table')?.to);
    return chosen && !ownVpxReplaces(chosen.version, ownVersion) ? chosen.id : undefined;
  }
  return {
    /** Versions et formats déjà lus, que le calcul du plan n'a pas à relire (install-plan.ts). */
    known: () => ({ formats: new Map(formats), versions: new Map(versions) }),
    /** Ceux lus avec le plan : l'écran se construit sans ouvrir ni exécutable ni table. */
    learn(facts: { formats: Map<string, number | undefined>; versions: Map<string, string | undefined> }): void {
      for (const [key, format] of facts.formats) formats.set(key, format);
      for (const [key, version] of facts.versions) versions.set(key, version);
    },
    /**
     * La liste des autres VPX, avec les copies gérées que les tables du plan demandent et qui ne sont pas encore
     * installées : le plan dit « Jouée avec VPX 10.7.4 » et l'installation les installe.
     */
    othersFor(plan: { vpxHints?: Map<string, string>; plan?: { tables: { steps: { kind: string; from: string }[] }[] } }, others: OtherVpx[]): OtherVpx[] {
      if (!managed || !plan.vpxHints?.size) return others;
      const next = [...others];
      for (const t of plan.plan?.tables ?? []) {
        const from = t.steps.find((st) => st.kind === 'table')?.from;
        const exe = from && plan.vpxHints.get(from.toLowerCase());
        const entry = exe ? managed.entryFor(exe, versionOf(exe)) : undefined;
        if (entry && !next.some((v) => v.id === entry.id)) next.push(entry);
      }
      return next;
    },
    /** Installe la copie gérée choisie si elle manque (l'exécutable absent du disque). Rend true si la liste a changé. */
    async ensure(choice: string | undefined, others: OtherVpx[], originExe: string | undefined): Promise<boolean> {
      const chosen = choice ? others.find((v) => v.id === choice) : undefined;
      if (!managed || !chosen?.managed || fs.existsSync(chosen.exe)) return false;
      try {
        await managed.prepare(chosen.id, originExe);
      } catch (error) {
        throw new Error(t('{vpx} n’a pas pu être installé : {reason}', { vpx: otherVpxLabel(chosen), reason: (error as Error).message }));
      }
      return true;
    },
    choiceFor(
      plan: { vpxChoices?: Map<string, string | null>; vpxHints?: Map<string, string> },
      table: { folder: string; steps: { kind: string; from: string; to?: string }[]; info: { [key: string]: unknown } },
      others: OtherVpx[],
      ownVersion?: string,
    ): string | undefined {
      const key = table.folder.toLowerCase();
      if (plan.vpxChoices?.has(key)) return plan.vpxChoices.get(key) ?? undefined;
      const base = baseChoice(plan, table, others, ownVersion);
      const tooNew = tableTooNew(formatOf(table), withVpxChoice(table.info, base), ownVersion, others);
      return tooNew?.able.length ? tooNew.able[0]!.id : base;
    },
    /** La table, avec le VPX choisi dans le plan, est-elle plus récente que lui ? (ligne d'avertissement du plan) */
    tooNew(table: { steps: { kind: string; from: string }[]; info: { [key: string]: unknown } }, choice: string | undefined, others: OtherVpx[], ownVersion: string | undefined) {
      return tableTooNew(formatOf(table), withVpxChoice(table.info, choice), ownVersion, others);
    },
  };
}

export function createOtherVpxMenu(host: OtherVpxMenuHost): { item: ProvidedSystemItem; list(): OtherVpx[]; refresh(): void } {
  /** Exécutables trouvés dans les autres installations et leur version, relus à chaque ouverture. */
  let candidates: { exe: string; version: string }[] = [];

  // La liste, lue une fois puis gardée : la fiche et le plan d'installation se reconstruisent sans lire le disque.
  // Cet écran est seul à l'écrire (add, openRemove) ; il la relit à chaque ouverture.
  let cached: OtherVpx[] | undefined;
  const list = () => (cached ??= readOtherVpx(host.dataDir(), host.ownVersion()));
  const save = (next: OtherVpx[]) => {
    writeOtherVpx(host.dataDir(), next);
    cached = next;
  };
  const usedBy = (v: OtherVpx) => host.tables().filter((e) => vpxChoiceOf(e.info, e.file) === v.id).length;

  function add(exe: string, version: string): void {
    const next = addOtherVpx(list(), exe, version);
    save(next.list);
    console.log(`Autres versions de VPX : ${otherVpxLabel({ version })} ajouté (${exe}).`); // i18n-ignore : journal
    host.changed();
  }

  function build(): Built {
    const own = list();
    const actions: Action[] = own.map((v) => {
      const n = usedBy(v);
      return {
        label: otherVpxLabel(v),
        detail: t('{exe} · {tables} (Valider : retirer)', { exe: v.exe, tables: n ? tn(n, '{n} table', '{n} tables') : t('aucune table') }),
        icon: 'layers',
        tone: 'ok',
        opens: false as const, // une ligne par version installée (donnée) ; confirmation de retrait
        run: () => openRemove(v),
      };
    });
    // Une version déjà dans la liste n'est pas reproposée (le même VPX en GL et en DirectX : une seule entrée).
    for (const c of candidates) {
      if (own.some((v) => v.version === c.version)) continue;
      actions.push({
        label: t('Ajouter {vpx}', { vpx: otherVpxLabel(c) }),
        detail: t('Trouvé sur ce PC : {exe}', { exe: c.exe }),
        icon: 'plus',
        run: () => {
          add(c.exe, c.version);
          open(0);
        },
      });
    }
    actions.push({
      label: t('Ajouter un autre VPX…'),
      detail: t('Choisir son exécutable (VPinballX64.exe…) sur ce PC'),
      icon: 'import',
      run: () => void pickExe(),
    });
    actions.push({ label: t('Retour'), icon: 'back', run: () => host.library.openSystem() });
    return {
      heading: t('Autres versions de VPX'),
      icon: 'layers',
      lead: [
        t('Un VPX déjà installé sur ce PC, pour les tables qui tournent mieux avec lui : il se choisit dans la fiche de chaque table (Gérer la table, « Jouée avec ») et quand une table s’installe.'),
        t('Cyber Pinball le lance avec ses propres réglages (écrans, fronton, DMD). {limits}', { limits: otherVpxLimitsText() }),
      ].join(' '),
      sections: [],
      actions,
      back: () => host.library.openSystem(),
    };
  }

  function open(at = 0): void {
    host.library.openCustom(build, at);
  }

  function openRemove(v: OtherVpx): void {
    const n = usedBy(v);
    const back = Math.max(0, list().findIndex((x) => x.id === v.id));
    host.library.openCustom(() => ({
      heading: t('Retirer {vpx} ?', { vpx: otherVpxLabel(v) }),
      icon: 'layers',
      lead: n
        ? tn(n, 'La table qui l’a choisi sera jouée avec le VPX de Cyber Pinball ; elle le retrouvera s’il est ajouté de nouveau. Rien n’est effacé de ce PC.', 'Les {n} tables qui l’ont choisi seront jouées avec le VPX de Cyber Pinball ; elles le retrouveront s’il est ajouté de nouveau. Rien n’est effacé de ce PC.')
        : t('Aucune table ne l’a choisi. Rien n’est effacé de ce PC.'),
      sections: [],
      actions: [
        {
          label: t('Retirer'),
          icon: 'trash',
          run: () => {
            save(removeOtherVpx(list(), v.id));
            console.log(`Autres versions de VPX : ${otherVpxLabel(v)} retiré (${v.exe}).`); // i18n-ignore : journal
            host.changed();
            open(0);
          },
        },
        { label: t('Annuler'), icon: 'back', opens: false as const /* Annuler : revient à l'écran d'avant */, run: () => open(back) },
      ],
      back: () => open(back),
    }));
  }

  async function pickExe(): Promise<void> {
    const paths = await host.library.pick({
      title: t('Autre VPX : choisir son exécutable'),
      icon: 'layers',
      purpose: tLater('Ajout d’une autre version de VPX'),
      filter: { label: t('Exécutable de VPX'), extensions: ['exe'] },
      mode: 'file',
      start: 'windows',
    });
    const exe = paths?.[0];
    if (!exe) return open(list().length + candidates.length);
    const checked = checkOtherVpx(exe, host.ownVersion());
    if (!checked.ok) return host.library.openNotice(t('Ce VPX ne peut pas être ajouté'), [exe, checked.reason], () => open(list().length + candidates.length));
    add(exe, checked.version);
    open(0);
  }

  return {
    item: {
      screen: build,
      get detail() {
        const own = list();
        if (!own.length) return t('Aucune : toutes les tables sont jouées avec le VPX de Cyber Pinball');
        return formatList(own.map((v) => otherVpxLabel(v)));
      },
      run: () =>
        void host.library.task(t('Recherche des VPX installés sur ce PC…'), () => {
          cached = undefined;
          const seen = new Set<string>();
          candidates = [];
          for (const exe of host.found()) {
            const checked = checkOtherVpx(exe, host.ownVersion());
            if (!checked.ok || seen.has(checked.version)) continue;
            seen.add(checked.version);
            candidates.push({ exe, version: checked.version });
          }
          open(0);
        }),
    },
    /** La liste des autres VPX, sans lire le disque à chaque fois (fiche, plan d'installation). */
    list,
    /** La liste a été écrite ailleurs (installation d'une copie gérée) : relue au prochain appel. */
    refresh: () => {
      cached = undefined;
    },
  };
}

/**
 * Le VPX d'essai demandé pour une table UnSpike qu'il ne démarre pas (vpxStartsUnspike) : la machine Stern ne démarre
 * pas en 10.9 (Guardians, borne, 19 et 21/12/2026 : chargement sans fin, borne bloquée). Plus de « choisir quand
 * même » : la partie jouerait de toute façon avec le VPX de Cyber Pinball (decideTableVpx). L'écran dit pourquoi.
 */
export function buildTrialUnspikeWarning(o: { subheading: string; ownVersion: string | undefined; trialVersion: string; choose(id: string | undefined): void; back(): void }): Built {
  return {
    heading: t('VPX d’essai : table UnSpike'),
    icon: 'alert',
    subheading: o.subheading,
    lead: t('Avec le VPX d’essai {vpx}, la machine Stern de cette table ne démarre pas : la table ne finirait jamais de charger. Elle se joue donc toujours avec le VPX de Cyber Pinball, qui la joue très bien.', { vpx: otherVpxShortVersion(o.trialVersion.replace(/-/g, '.')) }),
    sections: [],
    actions: [
      { label: ownVpxLabel(o.ownVersion), detail: t('Recommandé pour cette table'), icon: 'layers', tone: 'ok', run: () => o.choose(OWN_VPX_CHOICE) },
      { label: t('Retour'), icon: 'back', run: () => o.back() },
    ],
    back: () => o.back(),
  };
}
