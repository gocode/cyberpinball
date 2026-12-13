// Onglet « Machine » d'une table UnSpike : les réglages de la machine Stern (langue, Free Play, volume),
// lus et écrits dans sa mémoire (packages/core/src/unspike-memory.ts) et montrés par le même écran que les
// réglages de la ROM (rom-adjust.ts). Rien ne s'écrit pendant qu'un jeu tourne.
//
// Sans electron à l'exécution : les tests le chargent tel quel.

import * as fs from 'node:fs';
import * as path from 'node:path';

import { readSpikeMemory, SPIKE_ORIGINAL_DIR, SPIKE_SETTING_NAMES, t, writeSpikeMemory, type RomSetting, type RomSettingsWrite, type RomSettingState, type SpikeSettingName } from '@cyberpinball/core';

import type { MachineStatus, RomAdjustControl, SternPage } from './rom-adjust';
import { spikeGameMachine } from './unspike-prepare';

export interface SpikeMachineOptions {
  dataDir: string;
  /** Dossier d'UnSpike. */
  root: string;
  /** Jeu de la table (dossier du jeu sur la carte). */
  game: string;
  /** Pourquoi rien ne s'écrit en ce moment ; undefined : on peut. */
  busy(): string | undefined;
  log?(line: string): void;
}

const LANGUAGE_NAMES = ['English', 'Deutsch', 'Français', 'Español', 'Italiano']; // i18n-ignore : chaque langue dans son nom

const names = (): Record<SpikeSettingName, string> => ({ language: t('Langue'), freePlay: t('Partie gratuite (Free Play)'), volume: t('Volume de la machine') });

const helps = (): Record<SpikeSettingName, string> => ({
  language: t('La langue des textes du jeu Stern. Le changement se fait hors partie et vaut dès la suivante.'),
  freePlay: t('Aucun crédit à mettre pour jouer. Le changement se fait hors partie et vaut dès la suivante.'),
  volume: t('Le volume que la machine Stern garde dans sa mémoire. Les boutons de service le changent aussi en partie.'),
});

function sternSetting(name: SpikeSettingName, min: number, max: number, stern: number): RomSetting {
  const values = name === 'language' ? LANGUAGE_NAMES.slice(0, max + 1) : name === 'freePlay' ? ['No', 'Yes'] : undefined;
  return {
    id: name,
    label: names()[name],
    name: names()[name],
    scope: 'standard',
    encoding: values ? 'enum' : 'int',
    at: 0,
    length: 1,
    little: true,
    min,
    max,
    step: 1,
    special: {},
    ...(values ? { values } : {}),
    factory: stern,
    scale: 1,
    offset: 0,
    prefix: '',
    suffix: values ? '' : ` ${t('sur {max}', { max })}`,
  } as RomSetting;
}

/** Une page sans réglage : la phrase à la place du tableau, et ce que dit le détail. */
function empty(rom: string, line: string, title: string, help: string): MachineStatus {
  return { kind: 'none', rom, reason: line, stern: { empty: line, emptyDetail: { title, help } } };
}

export function spikeMachineStatus(o: Pick<SpikeMachineOptions, 'dataDir' | 'root' | 'game'>): MachineStatus {
  const found = spikeGameMachine(o.dataDir, o.root, o.game);
  const memory = found && readSpikeMemory(found.upper);
  if (memory?.kind === 'unknown' || (!memory && found) || (memory?.kind === 'absent' && found?.record?.result === 'tried')) {
    return empty(
      o.game,
      t('Réglages non reconnus sur ce jeu : il garde ceux de Stern.'),
      t('Ce qui reste automatique'),
      t('La mise en route de Stern est validée par Cyber Pinball. La langue, la partie gratuite et le volume gardent les valeurs de Stern : rien n’est écrit dans une mémoire que Cyber Pinball ne reconnaît pas.'),
    );
  }
  // Mise en route jamais passée : la préparation reste à faire, un choix fait ici serait repris par elle.
  if (!found || !memory || memory.kind !== 'read' || memory.saved === false) {
    return empty(
      o.game,
      t('La machine Stern sera préparée à la première partie de cette table.'),
      t('Rien à régler avant'),
      t('Cyber Pinball passe la mise en route de Stern et pose la langue, la partie gratuite et le volume. Ils se changent ici ensuite.'),
    );
  }
  const settings: RomSettingState[] = SPIKE_SETTING_NAMES.flatMap((name) => {
    const s = memory.settings[name];
    return s ? [{ setting: sternSetting(name, s.min, s.max, s.stern), value: s.value }] : [];
  });
  const page: SternPage = {
    help: helps(),
    by: found.record?.result === 'ready' ? 'Cyber Pinball' : undefined,
  };
  return {
    kind: 'ready',
    rom: o.game,
    file: t('Mémoire de la machine Stern'),
    memory: undefined as never,
    settings,
    kept: fs.existsSync(path.join(found.upper, SPIKE_ORIGINAL_DIR)),
    stern: page,
  };
}

export function spikeMachineControl(o: SpikeMachineOptions): RomAdjustControl {
  let memo: MachineStatus | undefined;
  const view = () => (memo ??= spikeMachineStatus(o));
  function write(values: Partial<Record<SpikeSettingName, number>>): RomSettingsWrite {
    const refused = o.busy();
    if (refused) return { ok: false, reason: refused };
    const found = spikeGameMachine(o.dataDir, o.root, o.game);
    if (!found) return { ok: false, reason: t('machine Stern introuvable') };
    try {
      const out = writeSpikeMemory(found.upper, values);
      if (out.ok && out.changed) o.log?.(`Réglage de la machine Stern (${found.machine}) : ${JSON.stringify(values)}.`); // i18n-ignore : journal
      return out.ok ? { ok: true, changed: out.changed.length } : out;
    } catch (error) {
      return { ok: false, reason: t('écriture impossible ({error})', { error: (error as Error).message }) };
    } finally {
      memo = undefined;
    }
  }
  return {
    view,
    blocked: () => o.busy(),
    load: async () => false,
    choose: (id, value) => write({ [id]: value }),
    restore: () => {
      const status = view();
      if (status.kind === 'none') return { ok: false, reason: status.reason };
      return write(Object.fromEntries(status.settings.map((s) => [s.setting.id, s.setting.factory!])));
    },
  };
}
