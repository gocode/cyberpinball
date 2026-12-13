// Réglages de la ROM des tables (packages/core/src/romadjust.ts), pour « Réglages de cette table » :
// leur état, lu d'après la carte mémoire en cache (<données>\cache\cartes-memoire), téléchargée à
// l'ouverture de l'écran si elle manque ; leur écriture et leur retour à l'origine ou à l'usine, dans
// la mémoire de la ROM (<table>\pinmame\nvram, sinon le dossier PinMAME commun). Rien n'est écrit
// pendant qu'une partie ou une ROM tourne (le double d'une partie entre amis compris) : PinMAME
// réécrirait sa mémoire par-dessus en s'arrêtant.
//
// Sans electron à l'exécution : les tests le chargent tel quel.

import * as path from 'node:path';
import {
  cachedRomMemory,
  isBallsSetting,
  loadedRoms,
  loadRomMemory,
  restoreRomSettings,
  romSettingChoices,
  romSettingsStatus,
  romSettingText,
  setRomSettings,
  t,
  tablePinmameDir,
  tn,
  type IconName,
  type RomSettingsStatus,
  type RomSettingState,
  type RomSettingsWrite,
  type TableEntry,
} from '@cyberpinball/core';

export interface RomAdjustOptions {
  dataDir: string;
  romsOf(table: TableEntry): readonly string[];
  /** Dossier PinMAME commun (<racine>\pinmame). */
  sharedPinmame(): string | undefined;
  /** Pourquoi rien ne s'écrit en ce moment (une partie, un premier démarrage de ROM) ; undefined : on peut. */
  busy?(): string | undefined;
  fetch?: typeof fetch;
  log?(line: string): void;
}

export function createRomAdjust(opts: RomAdjustOptions) {
  const cacheDir = path.join(opts.dataDir, 'cache', 'cartes-memoire');
  const log = opts.log ?? (() => undefined);
  const romsOf = (table: TableEntry): string[] => loadedRoms(table.folder, opts.romsOf(table));

  function view(table: TableEntry): RomSettingsStatus {
    return romSettingsStatus({
      roms: romsOf(table),
      pinmameDir: tablePinmameDir(table.folder, opts.sharedPinmame()),
      memory: (rom) => cachedRomMemory(cacheDir, rom),
    });
  }

  /** Écrit, puis consigne ce qui a changé (valeur avant → après). */
  function write(table: TableEntry, change: (status: RomSettingsStatus) => RomSettingsWrite): RomSettingsWrite {
    const refused = opts.busy?.();
    if (refused) return { ok: false, reason: refused };
    try {
      const was = view(table);
      const out = change(was);
      if (!out.ok || !out.changed || was.kind === 'none') return out;
      const now = view(table);
      if (now.kind === 'none') return out;
      for (const state of now.settings) {
        const before = was.settings.find((s) => s.setting.id === state.setting.id);
        if (!before || before.value === state.value) continue;
        log(`Réglage de la ROM (${table.id}, ${now.rom}) : ${state.setting.label}, ${romSettingText(state.setting, before.value)} → ${romSettingText(state.setting, state.value)}.`); // i18n-ignore : journal
      }
      return out;
    } catch (error) {
      log(`Réglage de la ROM (${table.id}) : rien écrit (${(error as Error).message}).`); // i18n-ignore : journal
      return { ok: false, reason: t('écriture impossible ({error})', { error: (error as Error).message }) };
    }
  }

  return {
    view,

    /** Pourquoi rien ne s'écrit en ce moment ; undefined : on peut. */
    blocked: (): string | undefined => opts.busy?.(),

    /** Télécharge les cartes mémoire qui manquent aux ROM de la table ; vrai quand une est arrivée. */
    async load(table: TableEntry): Promise<boolean> {
      let arrived = false;
      for (const rom of romsOf(table)) {
        if (cachedRomMemory(cacheDir, rom)) continue;
        if (await loadRomMemory(cacheDir, rom, opts.fetch ? { fetch: opts.fetch } : {})) arrived = true;
      }
      return arrived;
    },

    /** Un réglage choisi par le joueur, écrit aussitôt. */
    choose(table: TableEntry, id: string, value: number): RomSettingsWrite {
      return write(table, (status) => setRomSettings(status, [{ id, value }]));
    },

    /** Retour à la valeur d'origine (avant la première modification) ou d'usine : tous, ou ceux nommés. */
    restore(table: TableEntry, to: 'origin' | 'factory', ids?: readonly string[]): RomSettingsWrite {
      return write(table, (status) => restoreRomSettings(status, to, ids));
    },
  };
}

export type RomAdjust = ReturnType<typeof createRomAdjust>;

/** Page d'une machine Stern (unspike-machine.ts) : le même tableau, avec ses mots à elle. */
export interface SternPage {
  help?: Readonly<Record<string, string>>;
  /** Qui a posé les réglages de départ. */
  by?: string | undefined;
  /** Sans réglage : la phrase à la place du tableau, et le détail. */
  empty?: string;
  emptyDetail?: { title: string; help: string };
}

export type MachineStatus = RomSettingsStatus & { stern?: SternPage };

export const sternPage = (status: RomSettingsStatus): SternPage | undefined => (status as MachineStatus).stern;

/** Les réglages de la ROM d'une table, tels que l'écran les pilote. */
export interface RomAdjustControl {
  view(): MachineStatus;
  blocked(): string | undefined;
  load(): Promise<boolean>;
  choose(id: string, value: number): RomSettingsWrite;
  restore(to: 'origin' | 'factory', ids?: readonly string[]): RomSettingsWrite;
}

export function romAdjustControl(table: TableEntry, adjust: RomAdjust): RomAdjustControl {
  // Relu après chaque écriture ou carte arrivée : un dessin de l'écran le demande des dizaines de fois.
  let memo: RomSettingsStatus | undefined;
  const forget = <T>(out: T): T => ((memo = undefined), out);
  return {
    view: () => (memo ??= adjust.view(table)),
    blocked: () => adjust.blocked(),
    load: async () => forget(await adjust.load(table)),
    choose: (id, value) => forget(adjust.choose(table, id, value)),
    restore: (to, ids) => forget(adjust.restore(table, to, ids)),
  };
}

// ---------------------------------------------------------------------------
// Ce que l'écran montre (onglet « Machine » de settings.ts)

/** Le nombre de billes des classements : tout autre retire du classement en direct (29/10/2026). */
const RANKED_BALLS = 3;

export type RomRow =
  | { kind: 'group'; title: string; icon: IconName; columns?: [string, string] }
  | { kind: 'romSetting'; id: string }
  | { kind: 'romRestore'; to: 'origin' | 'factory' };

export interface RomBadge {
  text: string;
  tone: 'modified' | 'warning';
}

const statesOf = (status: RomSettingsStatus): RomSettingState[] => (status.kind === 'none' ? [] : status.settings);

export const romState = (status: RomSettingsStatus, id: string): RomSettingState | undefined => statesOf(status).find((s) => s.setting.id === id);

/** L'onglet existe pour toute table à ROM, même quand Cyber Pinball ne peut pas la régler : il dit pourquoi. */
export function romTabShown(status: RomSettingsStatus): boolean {
  return status.kind !== 'none' || Boolean(status.rom);
}

export function romRows(status: RomSettingsStatus): RomRow[] {
  const states = statesOf(status);
  if (!states.length) return [];
  if (sternPage(status)) {
    return [
      { kind: 'group', title: t('Machine Stern'), icon: 'chip', columns: [t('Réglé'), 'Stern'] },
      ...states.map((s) => ({ kind: 'romSetting' as const, id: s.setting.id })),
      { kind: 'romRestore', to: 'factory' },
    ];
  }
  const columns: [string, string] = [t('Valeur'), t('Usine')];
  // Aucune valeur d'usine connue (places déduites) : pas de retour à l'usine à proposer.
  const factory = states.some((s) => s.setting.factory !== undefined);
  const group = (title: string, icon: IconName, scope: 'standard' | 'game'): RomRow[] => {
    const found = states.filter((s) => s.setting.scope === scope);
    return found.length ? [{ kind: 'group', title, icon, columns }, ...found.map((s) => ({ kind: 'romSetting' as const, id: s.setting.id }))] : [];
  };
  return [
    { kind: 'group', title: t('Retour en arrière'), icon: 'restore' },
    { kind: 'romRestore', to: 'origin' },
    ...(factory ? [{ kind: 'romRestore' as const, to: 'factory' as const }] : []),
    ...group(t('Réglages courants'), 'sliders', 'standard'),
    ...group(t('Propres à ce jeu'), 'playfield', 'game'),
  ];
}

/** La ligne au-dessus du tableau : pourquoi rien ne s'écrit, ou ce que ce tableau a de particulier. */
export function romNote(status: RomSettingsStatus, blocked: string | undefined): string | undefined {
  if (blocked) return blocked;
  if (sternPage(status)) return undefined;
  const deduced = statesOf(status).some((s) => s.setting.deduced);
  if (status.kind === 'absent') return deduced ? t('Pas encore de mémoire : à régler après la première partie.') : t('Pas encore de mémoire : valeurs d’usine, à régler après la première partie.');
  return deduced ? t('Carte incomplète pour cette ROM : seuls quelques réglages courants, sans leur valeur d’usine.') : undefined;
}

/** La valeur visée par un retour ; undefined quand ce réglage n'en a pas. */
const target = (state: RomSettingState, to: 'origin' | 'factory'): number | undefined => (to === 'origin' ? state.origin : state.setting.factory);

/** Les réglages qu'un retour changerait : nom, valeur actuelle, valeur remise. */
export function romRestoreChanges(status: RomSettingsStatus, to: 'origin' | 'factory'): [string, string][] {
  return statesOf(status).flatMap((state) => {
    const value = target(state, to);
    if (value === undefined || value === state.value) return [];
    return [[state.setting.name, t('{from} → {to}', { from: romSettingText(state.setting, state.value), to: romSettingText(state.setting, value) })] as [string, string]];
  });
}

export const romRestoreLabel = (to: 'origin' | 'factory', status?: RomSettingsStatus): string =>
  status && sternPage(status) ? t('Revenir aux réglages de Stern') : to === 'origin' ? t('Revenir à l’origine') : t('Revenir à l’usine');

const factoryText = (state: RomSettingState, stern?: boolean): string => {
  if (state.setting.factory === undefined) return '—';
  // Colonne « Stern » : le nombre seul, « sur 64 » est déjà dit par la valeur.
  return stern && !state.setting.values ? String(state.setting.factory) : romSettingText(state.setting, state.setting.factory);
};

const otherBalls = (state: RomSettingState, value: number | undefined): boolean => isBallsSetting(state.setting) && value !== undefined && value * state.setting.scale + state.setting.offset !== RANKED_BALLS;

export function romRowView(status: RomSettingsStatus, row: Exclude<RomRow, { kind: 'group' }>) {
  if (row.kind === 'romRestore') {
    const n = romRestoreChanges(status, row.to).length;
    return { kind: 'romRestore', label: romRestoreLabel(row.to, status), value: n ? tn(n, '{n} réglage', '{n} réglages') : t('rien à remettre'), idle: !n, badges: [] as RomBadge[] };
  }
  const state = romState(status, row.id)!;
  // Une seule pastille par ligne, qui tient à côté du nom : le classement d'abord, la valeur étant déjà
  // en ambre quand elle n'est pas celle d'usine.
  const badges: RomBadge[] = otherBalls(state, state.value)
    ? [{ text: t('Hors classement en direct'), tone: 'warning' }]
    : state.origin !== undefined && state.origin !== state.value
      ? [{ text: t('Modifié'), tone: 'modified' }]
      : [];
  return {
    kind: 'rom',
    label: state.setting.name,
    value: romSettingText(state.setting, state.value),
    factory: factoryText(state, Boolean(sternPage(status))),
    changed: state.setting.factory !== undefined && state.value !== state.setting.factory,
    badges,
  };
}

export function romDetail(status: RomSettingsStatus, row: RomRow | undefined, loading: boolean): { title: string; help?: string; lines?: string[]; facts?: [string, string][]; warning?: string } {
  const stern = sternPage(status);
  if (stern?.emptyDetail) return stern.emptyDetail;
  if (status.kind === 'none') {
    return {
      title: t('Réglages de la ROM'),
      lines: loading
        ? [t('Recherche de la carte mémoire de la ROM…')]
        : [t('Cyber Pinball ne peut pas les régler : {reason}.', { reason: status.reason }), t('Ils se règlent dans le menu de service de la machine, porte ouverte.')],
    };
  }
  if (row?.kind === 'romRestore') {
    const changes = romRestoreChanges(status, row.to);
    return {
      title: romRestoreLabel(row.to, status),
      help: stern
        ? t('Remet la langue, la partie gratuite et le volume aux valeurs de Stern. Les records et les compteurs restent.')
        : row.to === 'origin'
          ? t('Remet les réglages tels qu’ils étaient avant ta première modification dans Cyber Pinball. Les records et les compteurs gagnés depuis restent.')
          : t('Remet les valeurs d’usine de la ROM. Les records et les compteurs restent.'),
      ...(changes.length ? { facts: changes } : { lines: [row.to === 'origin' && !status.kept ? t('Cyber Pinball n’a encore rien modifié dans cette mémoire.') : t('Rien à remettre.')] }),
    };
  }
  const state = row?.kind === 'romSetting' ? romState(status, row.id) : undefined;
  if (stern) {
    if (!state) return { title: t('Réglages de la machine') };
    const s = state.setting;
    return {
      title: s.name,
      ...(stern.help?.[s.id] ? { help: stern.help[s.id]! } : {}),
      facts: [
        ...(s.values ? [[t('Choix du jeu'), s.values.map((_, i) => romSettingText(s, i)).join(', ')] as [string, string]] : [[t('Plage'), t('{min} à {max}', { min: String(s.min), max: String(s.max) })] as [string, string]]),
        ...(stern.by ? [[t('Réglé par'), stern.by] as [string, string]] : []),
      ],
    };
  }
  const help = t('Réglage de la machine, gardé par sa ROM dans sa mémoire et non par VPX. Il prend effet à la prochaine partie. Le fichier de la ROM n’est jamais modifié : avant ta première modification, Cyber Pinball garde une copie de la mémoire pour revenir en arrière.');
  if (!state) return { title: t('Réglages de la ROM'), help };
  const s = state.setting;
  const facts: [string, string][] = [
    [t('Valeur utilisée'), romSettingText(s, state.value)],
    [t('Valeur d’usine'), factoryText(state)],
    ...(state.origin !== undefined ? [[t('Avant Cyber Pinball'), romSettingText(s, state.origin)] as [string, string]] : []),
    ...(!s.values ? [[t('Plage'), t('{min} à {max}', { min: romSettingText(s, s.min), max: romSettingText(s, s.max) })] as [string, string]] : []),
    ...(s.name !== s.label ? [[t('Dans le menu de service'), s.label] as [string, string]] : []),
    ...(status.kind === 'absent' ? [[t('Mémoire'), t('créée à la première partie')] as [string, string]] : []),
  ];
  return {
    title: s.name,
    help,
    facts,
    ...(isBallsSetting(s) ? { warning: t('Un nombre différent de 3 retire les scores du classement en direct des parties entre amis jouées à 3 billes. Les classements en ligne comptent à part chaque nombre de billes.') } : {}),
  };
}

/** Les valeurs proposées pour un réglage, et celle où poser le curseur. */
export function romChoices(status: RomSettingsStatus, id: string): { choices: { label: string; value: number; note?: string }[]; index: number } {
  const state = romState(status, id)!;
  const s = state.setting;
  const values = romSettingChoices(s, [state.value, state.origin, s.factory]);
  const choices = values.map((value) => {
    const notes = [...(value === s.factory ? [sternPage(status) ? t('de Stern') : t('d’usine')] : []), ...(value === state.origin ? [t('d’origine')] : []), ...(otherBalls(state, value) ? [t('hors classement en direct')] : [])];
    return { label: romSettingText(s, value), value, ...(notes.length ? { note: notes.join(' · ') } : {}) };
  });
  const at = state.value ?? s.factory;
  return { choices, index: Math.max(0, at === undefined ? 0 : values.indexOf(at)) };
}

/** Le message après un choix. */
export function romChoiceNotice(name: string, value: string, out: RomSettingsWrite, stern?: SternPage): { tone: 'ok' | 'error'; text: string } {
  if (!out.ok) return { tone: 'error', text: t('{name} non écrit : {reason}.', { name, reason: out.reason }) };
  if (stern && out.changed) return { tone: 'ok', text: t('{name} : {value}, écrit dans la mémoire de la machine.', { name, value }) };
  return { tone: 'ok', text: out.changed ? t('{name} : {value}, écrit dans la mémoire de la ROM.', { name, value }) : t('{name} : déjà à cette valeur.', { name }) };
}

/** Le message après un retour à l'origine ou à l'usine. */
export function romRestoreNotice(to: 'origin' | 'factory', out: RomSettingsWrite): { tone: 'ok' | 'error'; text: string } {
  if (!out.ok) return { tone: 'error', text: t('Rien remis : {reason}.', { reason: out.reason }) };
  if (!out.changed) return { tone: 'ok', text: t('Rien à remettre.') };
  return {
    tone: 'ok',
    text: to === 'origin' ? tn(out.changed, '{n} réglage remis à l’origine.', '{n} réglages remis à l’origine.') : tn(out.changed, '{n} réglage remis à l’usine.', '{n} réglages remis à l’usine.'),
  };
}
