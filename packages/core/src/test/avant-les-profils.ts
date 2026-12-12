// Une borne d'avant les profils, pour prouver qu'une mise à jour ne perd rien (profils-mise-a-jour*.test.ts) : compte en
// ligne et amis, niveau, scores, favoris, collections, réglages, contrôle parental, mode invité, téléphones. Tout est
// inventé. Les fichiers sont écrits par les fonctions de l'application là où leur forme compte.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { loadCollections, saveCollections } from '../collections';
import { loadGuestCollection, loadGuestMode, saveGuestMode } from '../guestmode';
import { loadLevels, saveLevels, emptyLevels } from '../levels';
import { DEFAULT_MENU_MEDIA_SETTINGS, loadMenuMediaSettings, saveMenuMediaSettings } from '../mediaview';
import { ParentalControl } from '../parental';
import { MAIN_PROFILE_ID, profileDir } from '../profiles';
import { createPlayerKey } from '../sharing';
import { loadSocial, newSocialState, saveSocial } from '../social';
import { loadScoreJournal, saveScoreJournal, scoreJournalFile, type PlayedScore } from '../scoreboard';
import { scanTables } from '../tables';

/** Le PIN du contrôle parental posé avant la mise à jour. */
export const OLD_PIN = '2468';
export const FAVORITE_TABLE = 'Neon Abyss/Neon Abyss.fpt';
const OTHER_TABLE = 'Comet Bay/Comet Bay.fpt';

/** Écrit les données d'un joueur installé avant les profils dans `dataDir`, et ses deux tables (Future Pinball, dont le lecteur se simule) sous `tablesDir`. */
export async function oldCabinet(dataDir: string, tablesDir: string, opts: { pin?: boolean; guest?: boolean } = {}): Promise<void> {
  const since = '2030-01-05T18:00:00.000Z';
  fs.mkdirSync(path.join(dataDir, 'amis'), { recursive: true });
  saveSocial(dataDir, {
    ...newSocialState(new Date(since)),
    name: 'Capitaine Tilt',
    country: 'FR',
    shareScores: false,
    friends: [{ key: createPlayerKey().publicKey, name: 'Roue Libre', since, events: [] }, { key: createPlayerKey().publicKey, name: 'Bille Agile', since, events: [] }],
    badges: [{ id: 'premiere-partie', at: since }] as never,
    badgesChecked: true,
  });
  saveLevels(path.join(dataDir, 'amis'), { ...emptyLevels(), xp: 4321, days: { '2030-01-06': { xp: 300, seconds: 5400, games: 12 } }, bests: { 'neon-abyss': 12_345_678 }, started: since });
  const played = (at: string, score: number, initials: string): PlayedScore => ({ at, score, initials, how: 'record' });
  saveScoreJournal(scoreJournalFile(dataDir), {
    v: 1,
    tables: {
      // Trois personnes ont joué sur cette borne, sans profils : leurs initiales restent au tableau.
      [FAVORITE_TABLE]: [played('2030-01-08T20:00:00.000Z', 12_345_678, 'CTI'), played('2030-01-07T20:00:00.000Z', 9_000_000, 'LOU'), played('2030-01-06T20:00:00.000Z', 4_200_000, 'ZED')],
      [OTHER_TABLE]: [played('2030-01-06T21:00:00.000Z', 500_000, 'CTI')],
    },
  });
  saveCollections(dataDir, { active: 'favorites', mine: [{ id: 'mine:soiree', name: 'Soirée', tables: [FAVORITE_TABLE, OTHER_TABLE] }] });
  saveMenuMediaSettings(dataDir, { ...DEFAULT_MENU_MEDIA_SETTINGS, tableOrder: DEFAULT_MENU_MEDIA_SETTINGS.tableOrder === 'year' ? 'title' : 'year' });
  saveGuestMode(dataDir, Boolean(opts.guest), opts.guest ? 'favorites' : undefined);
  if (opts.pin) {
    const parental = new ParentalControl({ dataDir, groups: () => [] });
    if ((await parental.setPin(OLD_PIN, OLD_PIN)) !== 'ok') throw new Error('PIN refusé');
    if (!parental.configure({ ...parental.settings, enabled: true, tables: [OTHER_TABLE] })) throw new Error('contrôle parental refusé');
  }
  for (const [id, user] of [[FAVORITE_TABLE, { Favorite: 1, StartCount: 17, LastRun: '2030-01-08T20:00:00.000Z', RunTime: 7200 }], [OTHER_TABLE, { StartCount: 3, RunTime: 400 }]] as const) {
    const folder = path.join(tablesDir, path.dirname(id));
    fs.mkdirSync(folder, { recursive: true });
    fs.writeFileSync(path.join(tablesDir, id), 'table inventée');
    fs.writeFileSync(path.join(folder, `${path.basename(id, '.fpt')}.info`), JSON.stringify({ Info: { Title: path.basename(id, '.fpt') }, User: user }, null, 2));
  }
}

/** Ce qui appartient au joueur, relu par les fonctions de l'application : à comparer avant et après. */
export function ownedBy(dataDir: string, tablesDir: string, playerId = MAIN_PROFILE_ID) {
  const own = profileDir(dataDir, playerId);
  const social = loadSocial(own);
  const { state: level } = loadLevels(path.join(own, 'amis'));
  const parental = new ParentalControl({ dataDir, groups: () => [] });
  return {
    account: { key: social.key, name: social.name, country: social.country, shareScores: social.shareScores, friends: social.friends.map((f) => [f.key, f.name, f.since]) },
    level: { xp: level.xp, days: level.days['2030-01-06'], best: level.bests['neon-abyss'] },
    scores: loadScoreJournal(scoreJournalFile(own)).journal.tables,
    collections: loadCollections(own),
    tableOrder: loadMenuMediaSettings(own).tableOrder,
    parental: { pin: parental.hasPin, settings: parental.settings },
    guest: [loadGuestMode(dataDir), loadGuestCollection(dataDir)],
    tables: scanTables(tablesDir).map((t) => [t.id, t.info.User]),
  };
}
