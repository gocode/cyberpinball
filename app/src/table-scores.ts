// Tableau des scores de chaque table (packages/core/src/scoreboard.ts) : ce que la borne garde de
// chaque partie, et ce que la fiche en montre.
//
// Avant la partie, la mémoire de la ROM est relue (le .nv à côté de la table, sinon dans le dossier
// PinMAME commun) ; après, les scores de la dernière partie y sont lus d'après la carte de la ROM
// (Pinball Memory Maps, en cache dans <données>\cache\cartes-memoire, téléchargée au besoin). Une
// table originale dit les scores relevés dans les variables de son script (script-score-watch.ts,
// VPX corrigé 27), sinon ceux entrés à son tableau d'honneur (VPReg.stg) ; une partie entre amis,
// le score relevé en direct. Le tout part dans <données>\scores.json.
//
// Rien ici n'écrit dans les fichiers de la table : la ROM et VPReg.stg ne sont que lus.
//
// Sans electron à l'exécution : les tests du cœur le chargent avec une borne d'essai.

import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  addPlayed,
  cachedRomMemory,
  gamesInPeriod,
  isScore,
  loadedRoms,
  loadRomMemory,
  loadScoreJournal,
  newGameRecords,
  newRecords,
  readRomLastGame,
  readsEveryGame,
  romBlankScores,
  readRomRecords,
  readTableRecords,
  recordsSilence,
  romMapMissing,
  romPlayedScores,
  readVpxScript,
  saveScoreJournal,
  scriptScoreNames,
  scriptScoreRecipe,
  type ScriptScoreRecipe,
  soloInspectPlan,
  type SoloInspectPlan,
  scoreBoard,
  scoreJournalFile,
  vpRegStamp,
  type BoardLine,
  type HighScore,
  type MemoryMapOptions,
  type PlayedScore,
  type RomMemory,
  type ScoreJournal,
  type ScorePeriod,
  type TableEntry,
  type TableRecords,
  type TrackedGame,
} from '@cyberpinball/core';
import type { SpikeRecordsSource } from './unspike-records';

export interface TableScoresOptions {
  dataDir: string;
  /** Le dossier du joueur (journal des scores) quand il n'est pas dataDir. */
  playerDir?: string;
  /** Le profil qui joue, quand la borne a des profils : ses scores le disent. */
  profile?: string;
  /** ROM que joue le script de la table (cachedScript). */
  romsOf(table: TableEntry): readonly string[];
  /** Dossiers PinMAME communs (avec nvram\), après celui de la table. */
  pinmameDirs(): readonly string[];
  /** Table UnSpike (unspike-records.ts) : les records de sa machine Stern ; undefined pour les autres. */
  spikeRecords?(table: TableEntry): SpikeRecordsSource | undefined;
  /** Une carte de ROM vient d'arriver : la fiche peut se redessiner. */
  changed?(): void;
  log?(line: string): void;
  fetch?: MemoryMapOptions['fetch'];
  now?(): Date;
}

/**
 * La mémoire des ROM d'une table au départ de la partie (`bytes`) et, une fois figée par `settle`, à la
 * fermeture de VPX (`after`). Les deux se lisent dans les fichiers que VPX a lus et écrits : avec le VPX
 * d'essai, ceux qu'il emprunte (vpx-essai-memoire.ts), rendus ensuite au VPX de Cyber Pinball.
 */
export interface ScoresSnapshot {
  roms: { rom: string; file?: string; bytes?: Buffer; after?: Buffer }[];
  /** `settle` est passé : `after` est la mémoire à la fermeture, absente si le fichier manquait. */
  settled?: boolean;
}

export interface GameScores {
  /** Records de la table avant et après la partie (VPReg.stg, highscores.ts). */
  recordsBefore?: TableRecords;
  recordsAfter?: TableRecords;
  /** Partie entre amis : le score de cette borne, relevé en direct. */
  live?: { score?: number };
  /** Les parties relevées en direct pendant la session (gametracker.ts), horloge Date.now. */
  tracked?: readonly TrackedGame[];
  /** D'où viennent les parties relevées, pour le journal seulement (le score garde la source « rom ») : les afficheurs à segments. */
  trackedVia?: 'afficheurs';
}

/**
 * Les parties relevées en direct, un score par joueur ; `fromRom` (la dernière partie lue dans la
 * mémoire de la ROM à la fermeture) leur donne leurs initiales, et ajoute ce que le relevé a manqué.
 */
export function mergeTracked(tracked: readonly TrackedGame[], fromRom: readonly PlayedScore[], fallbackAt: string): PlayedScore[] {
  const out: PlayedScore[] = [];
  for (const g of tracked) {
    const at = new Date(g.endedAt ?? g.startedAt).toISOString();
    // Le dernier joueur qui a marqué, ou ce que la ROM compte : un joueur 1 resté à zéro ne change pas la place du 2.
    const playing = Math.max(g.players ?? 0, g.scores.reduce((n, s, i) => (s > 0 ? i + 1 : n), 0));
    g.scores.forEach((score, i) => {
      if (score <= 0) return;
      const rom = fromRom.find((p) => p.score === score && p.initials);
      out.push({ at, score, ...(rom?.initials ? { initials: rom.initials } : {}), ...(playing > 1 ? { player: i + 1, of: playing } : {}), how: 'rom' });
    });
  }
  // Une partie que le relevé n'a pas vue (VPX chargé sans inspector un instant…) : la mémoire de la ROM la donne.
  for (const p of fromRom) if (!out.some((o) => o.score === p.score)) out.push({ ...p, at: fallbackAt });
  return out;
}

export interface TableBoard {
  lines: BoardLine[];
  /** Parties gardées pendant la période. */
  games: number;
  /** La table tient un tableau d'honneur que la borne sait lire. */
  tableBoard: boolean;
  /** Table à ROM : les scores de chaque partie se lisent (sa carte est connue). */
  everyGame: boolean;
  /** Table à ROM dont la carte n'est pas (encore) là. */
  romWithoutMap: boolean;
  /** Aucun relevé n'a pu lire le score de cette table (ni carte, ni script, ni afficheurs à segments) et aucune partie n'en a gardé. */
  unreadable?: boolean;
}

export interface TableScores {
  /** Le journal a été réécrit à côté (scores d'une partie à plusieurs rangés) : relu au prochain accès. */
  reload(): void;
  /** Au Start : la mémoire des ROM, pour savoir au retour si une partie a été jouée. */
  snapshot(table: TableEntry): ScoresSnapshot;
  /**
   * À la fermeture de VPX, avant que rien ne touche à la mémoire des ROM (remise en place après le VPX
   * d'essai) : cette mémoire, figée pour `finish`, qui la lit plus tard.
   */
  settle(table: TableEntry, snapshot: ScoresSnapshot): ScoresSnapshot;
  /** Garde des scores lus ailleurs que dans une ROM (Future Pinball) : refusés les non-scores, profil, journal ; ce qui a été gardé. */
  keep(table: TableEntry, scores: PlayedScore[]): PlayedScore[];
  /** Au retour : les scores de la partie, gardés ; ce qui a été gardé. */
  finish(table: TableEntry, snapshot: ScoresSnapshot, game: GameScores): Promise<PlayedScore[]>;
  /** Le tableau d'une période. */
  board(table: TableEntry, period: ScorePeriod): TableBoard;
  /** Toutes mes parties gardées sur cette table (scores.json). */
  played(table: TableEntry): readonly PlayedScore[];
  /** Le relevé en direct de cette table (solo-score-watch.ts) : jeux qu'elle charge et valeurs à lire ; undefined sans carte lisible. */
  solo(table: TableEntry): { games: string[]; plan: SoloInspectPlan } | undefined;
  /**
   * Table à ROM dont ni la mémoire ni le script ne donne le score : il se lit sur les afficheurs à segments de PinMAME
   * (segment-score-watch.ts). Jamais pour une table que la mémoire de sa ROM relève déjà, ni tant qu'une carte pas encore
   * téléchargée peut la relever.
   */
  segments(table: TableEntry): boolean;
  /** Le lancement a montré qu'aucun relevé ne lira le score de cette table (VPX sans le correctif des segments, aucun afficheur de score) : dit à la fiche. */
  noteUnread(table: TableEntry): void;
  /** Un relevé lit cette table de nouveau : le message tombe. */
  clearUnread(table: TableEntry): void;
  /** Table sans ROM : les variables de son script qui tiennent le score (script-score-watch.ts) ; undefined pour une table à ROM, UnSpike ou VPinSPA. */
  script(table: TableEntry): ScriptScoreRecipe | undefined;
}

export function createTableScores(opts: TableScoresOptions): TableScores {
  const cacheDir = path.join(opts.dataDir, 'cache', 'cartes-memoire');
  const file = scoreJournalFile(opts.playerDir ?? opts.dataDir);
  const now = () => opts.now?.() ?? new Date();
  const log = (line: string) => opts.log?.(line);
  let journal: ScoreJournal | undefined;
  let readOnly = false;
  /** Tableau d'honneur de chaque table, relu quand son fichier change. */
  const recordsCache = new Map<string, { stamp: string; scores?: HighScore[] }>();
  /** Cartes déjà demandées au réseau (une fois par ROM et par lancement). */
  const asked = new Set<string>();
  /** Tables dont le score ne peut pas être relevé, vues pendant cette session. */
  const unread = new Set<string>();

  function load(): ScoreJournal {
    if (journal) return journal;
    const read = loadScoreJournal(file, now());
    if (read.setAside) log(`Tableau des scores : ${file} illisible, mis de côté (${read.setAside}).`); // i18n-ignore : journal
    readOnly = Boolean(read.newer);
    journal = read.journal;
    return journal;
  }

  function save(): void {
    if (readOnly || !journal) return;
    try {
      saveScoreJournal(file, journal);
    } catch (error) {
      log(`Tableau des scores : ${file} pas écrit (${(error as Error).message}).`); // i18n-ignore : journal
    }
  }

  // Une table UnSpike n'a pas de ROM PinMAME : celle du dossier est à la table d'origine.
  const roms = (table: TableEntry) => (opts.spikeRecords?.(table) ? [] : loadedRoms(table.folder, opts.romsOf(table)));
  const dirs = (table: TableEntry) => [path.join(table.folder, 'pinmame'), ...opts.pinmameDirs()];

  /** Le .nv de cette ROM : à côté de la table, sinon dans le dossier PinMAME commun. */
  function nvFile(table: TableEntry, rom: string): string | undefined {
    for (const dir of dirs(table)) {
      const nv = path.join(dir, 'nvram', `${rom.toLowerCase()}.nv`);
      if (fs.existsSync(nv)) return nv;
    }
    return undefined;
  }

  const readBytes = (nv: string | undefined) => {
    if (!nv) return undefined;
    try {
      // lecture entière : mémoire d'une ROM (.nv), quelques ko
      return fs.readFileSync(nv);
    } catch {
      return undefined;
    }
  };

  /** Carte en cache, sinon demandée une fois au réseau ; la fiche se redessine à son arrivée. */
  function memoryOf(rom: string): RomMemory | undefined {
    const memory = cachedRomMemory(cacheDir, rom);
    if (memory || asked.has(rom)) return memory;
    asked.add(rom);
    void loadRomMemory(cacheDir, rom, opts.fetch ? { fetch: opts.fetch } : {}).then((m) => m && opts.changed?.());
    return undefined;
  }

  const stampOf = (f: string) => {
    try {
      const st = fs.statSync(f);
      return `${f}:${st.size}:${st.mtimeMs}`;
    } catch {
      return `${f}:absent`;
    }
  };

  /** Tableau d'honneur de la table : VPReg.stg, sinon la mémoire de sa ROM. */
  function tableRecords(table: TableEntry, romList: readonly string[]): { scores?: HighScore[]; romWithoutMap: boolean; everyGame: boolean } {
    let romWithoutMap = false;
    let everyGame = false;
    const spike = opts.spikeRecords?.(table);
    // Table UnSpike : sa mémoire Stern seule ; le VPReg.stg du dossier est celui de la table d'origine.
    const sources: { stamp: string; read: () => HighScore[] | undefined }[] = [
      spike ? { stamp: `stern:${spike.stamp()}`, read: () => spike.read()?.scores } : { stamp: `reg:${vpRegStamp(table)}`, read: () => readTableRecords(table)?.scores },
    ];
    for (const rom of romList) {
      const memory = memoryOf(rom);
      if (!memory) {
        romWithoutMap = true;
        continue;
      }
      everyGame ||= Boolean((memory.map as { game_state?: { scores?: unknown } }).game_state?.scores);
      const nv = nvFile(table, rom);
      // lecture entière : mémoire d'une ROM (.nv), quelques ko
      if (nv) sources.push({ stamp: `${stampOf(nv)}:${rom}`, read: () => readRomRecords(memory, fs.readFileSync(nv)) });
    }
    const stamp = sources.map((s) => s.stamp).join('|');
    const known = recordsCache.get(table.id);
    if (known?.stamp === stamp) return { scores: known.scores, romWithoutMap, everyGame };
    let scores: HighScore[] | undefined;
    for (const s of sources) {
      try {
        scores = s.read();
      } catch {
        scores = undefined;
      }
      if (scores?.length) break;
    }
    recordsCache.set(table.id, { stamp, scores });
    return { scores, romWithoutMap, everyGame };
  }

  /**
   * Les parties lues par un autre relevé que la mémoire d'une ROM (Future Pinball, futurepinball-scores.ts) : mêmes
   * règles, gardées au journal des scores de la table. Rendu : ce qui a été gardé.
   */
  function keep(table: TableEntry, scores: PlayedScore[], via?: string): PlayedScore[] {
    let played = scores;
    // Rendu à l'appelant, qui publie et compte les niveaux : rien qui ne soit un score (score.ts).
    const refused = played.filter((p) => !isScore(p.score));
    if (refused.length) log(`Tableau des scores (${table.id}) : écarté, pas un score : ${refused.map((p) => p.score).join(', ')} (${refused[0]!.how}).`); // i18n-ignore : journal
    played = played.filter((p) => isScore(p.score));
    if (!played.length) return [];
    if (opts.profile) played = played.map((p) => ({ ...p, profile: opts.profile }));
    if (addPlayed(load(), table.id, played, now())) save();
    log(`Tableau des scores (${table.id}) : ${played.map((p) => `${p.score}${p.initials ? ` ${p.initials}` : ''}`).join(', ')} (${via ?? played[0]!.how}).`); // i18n-ignore : journal
    return played;
  }

  return {
    keep,

    reload() {
      journal = undefined;
    },

    snapshot(table) {
      const list = roms(table).map((rom) => {
        const nv = nvFile(table, rom);
        const bytes = readBytes(nv);
        // La carte, demandée dès le départ : elle sera là au retour.
        memoryOf(rom);
        return { rom, ...(nv ? { file: nv } : {}), ...(bytes ? { bytes } : {}) };
      });
      return { roms: list };
    },

    settle(table, snapshot) {
      return {
        settled: true,
        roms: snapshot.roms.map((r) => {
          const after = readBytes(r.file ?? nvFile(table, r.rom));
          return { ...r, ...(after ? { after } : {}) };
        }),
      };
    },

    async finish(table, snapshot, game) {
      const at = now().toISOString();
      let played: PlayedScore[] = [];
      // Chaque source qui ne donne rien dit pourquoi : une partie sans score laisse toujours sa raison au journal
      // (20/12/2026 : une partie VPMU hors du top 5 passait avec un seul « aucun score relevé »).
      const silent: string[] = [];
      if (game.live) {
        if (game.live.score && game.live.score > 0) played = [{ at, score: game.live.score, how: 'live' }];
        else silent.push('partie en ligne : aucun score reçu'); // i18n-ignore : journal
      } else {
        for (const r of snapshot.roms) {
          const memory = cachedRomMemory(cacheDir, r.rom) ?? (await loadRomMemory(cacheDir, r.rom, opts.fetch ? { fetch: opts.fetch } : {}));
          // Figée à la fermeture (settle) : les fichiers ont pu changer depuis (VPX d'essai, 18/12/2026).
          const after = snapshot.settled ? r.after : readBytes(r.file ?? nvFile(table, r.rom));
          if (!memory || !after) {
            silent.push(`${r.rom} : ${!memory ? 'pas de carte mémoire' : 'mémoire (.nv) introuvable à la fermeture'}`); // i18n-ignore : journal
            continue;
          }
          const last = readRomLastGame(memory, after);
          if (!last) {
            silent.push(`${r.rom} : pas de dernière partie lisible dans sa mémoire`); // i18n-ignore : journal
            continue;
          }
          const blank = romBlankScores(memory, after);
          if (blank) log(`Tableau des scores (${table.id}) : mémoire de ${r.rom} sans nombre à la place de ${blank} score(s) (jamais écrite ou effacée), rien de relevé là.`); // i18n-ignore : journal
          const before = r.bytes ? readRomLastGame(memory, r.bytes) : undefined;
          const entered = newRecords(
            r.bytes ? { file: '', storage: r.rom, scores: readRomRecords(memory, r.bytes) ?? [] } : undefined,
            { file: '', storage: r.rom, scores: readRomRecords(memory, after) ?? [] },
          );
          played = romPlayedScores(before, last, entered, at);
          if (!played.length) silent.push(`${r.rom} : dernière partie inchangée dans sa mémoire`); // i18n-ignore : journal
          break;
        }
        // Table originale (ou Stern, UnSpike et VPMU) : les scores entrés à son tableau d'honneur, avec leurs initiales.
        if (!played.length && !snapshot.roms.length) {
          played = newGameRecords(game.recordsBefore, game.recordsAfter, log).map((s) => ({ at, score: s.score, ...(s.initials ? { initials: s.initials } : {}), how: 'record' as const }));
          const why = played.length ? undefined : recordsSilence(game.recordsBefore, game.recordsAfter);
          if (why) silent.push(why);
        }
      }
      // Relevé en direct (solo-score-watch.ts, lecture de l'image du jeu Stern) : chaque partie de la session, la
      // partie quittée en cours comprise. Les initiales viennent de la mémoire de la ROM quand son score y est entré.
      if (game.tracked?.length) played = mergeTracked(game.tracked, played, at);
      else if (!game.live) silent.push(game.tracked ? 'relevé en direct : aucune partie lue' : 'pas de relevé en direct'); // i18n-ignore : journal
      const refused = played.some((p) => !isScore(p.score));
      const kept = keep(table, played, game.trackedVia === 'afficheurs' && played.every((p) => p.how === 'rom') ? 'afficheurs' : undefined);
      // Toute partie sans score dit pourquoi.
      if (!kept.length) log(`Tableau des scores (${table.id}) : aucun score relevé${silent.length ? ` : ${silent.join(' ; ')}` : refused ? ' (valeurs écartées)' : ''}.`); // i18n-ignore : journal
      return kept;
    },

    solo(table) {
      const list = roms(table);
      // Chaque raison de ne pas relever est dite (26/11/2026 : une table originale passait sans un mot).
      if (opts.spikeRecords?.(table)) log(`Relevé en direct (${table.id}) : table Stern (UnSpike, VPMU), records lus dans la mémoire de la machine à la fermeture.`); // i18n-ignore : journal
      else if (!list.length) log(`Relevé en direct (${table.id}) : aucune ROM, score cherché dans les variables du script (script-score-watch.ts).`); // i18n-ignore : journal
      const missing: string[] = [];
      for (const rom of list) {
        const memory = memoryOf(rom);
        if (!memory) {
          const why = romMapMissing(cacheDir, rom);
          missing.push(`${rom} : ${why === 'unknown' ? 'pas de carte mémoire publiée (table originale ou ROM inconnue)' : why === 'no-index' ? 'index des cartes pas encore téléchargé' : 'carte pas encore téléchargée'}`); // i18n-ignore : journal
          continue;
        }
        const plan = soloInspectPlan(memory);
        if (plan.ok) return { games: [...new Set([...opts.romsOf(table), ...list])], plan: plan.plan };
        log(`Relevé en direct (${table.id}) : ${rom} pas relevable (${plan.reason}), mémoire de la ROM à la fermeture seulement.`); // i18n-ignore : journal
      }
      if (missing.length) log(`Relevé en direct (${table.id}) : ${missing.join(' ; ')}. Score lu à la fermeture seulement.`); // i18n-ignore : journal
      return undefined;
    },

    noteUnread(table) {
      unread.add(table.id);
    },

    clearUnread(table) {
      unread.delete(table.id);
    },

    segments(table) {
      if (table.emulator !== 'vpx' || opts.spikeRecords?.(table)) return false;
      const list = roms(table);
      if (!list.length) return false;
      for (const rom of list) {
        const memory = memoryOf(rom);
        // Carte pas encore là (index ou fichier à télécharger) : la mémoire peut encore la relever, pas de secours.
        if (!memory) {
          if (romMapMissing(cacheDir, rom) !== 'unknown') return false;
        } else if (soloInspectPlan(memory).ok) return false;
      }
      log(`Relevé en direct (${table.id}) : ni carte relevable ni script pour ${list.join(', ')}, score lu sur les afficheurs à segments (segment-score-watch.ts).`); // i18n-ignore : journal
      return true;
    },

    script(table) {
      // Une table dont le script charge une ROM, même absente, n'a pas son score dans le script.
      if (table.emulator !== 'vpx' || opts.romsOf(table).length || roms(table).length || opts.spikeRecords?.(table)) return undefined;
      // Le .vbs posé à côté de la table remplace celui du .vpx : c'est lui que VPX joue.
      const beside = table.file.replace(/\.vpx$/i, '.vbs');
      let vbs: string | undefined;
      try {
        vbs = beside !== table.file && fs.statSync(beside).isFile() ? fs.readFileSync(beside, 'latin1') : undefined;
      } catch {
        vbs = undefined;
      }
      vbs ??= readVpxScript(table.file);
      const recipe = scriptScoreRecipe(vbs);
      if (!recipe) log(`Relevé en direct (${table.id}) : ${vbs && /vpinspa/i.test(vbs) ? 'table VPinSPA' : 'aucune variable de score reconnue dans le script'}, score lu à la fermeture seulement (tableau d'honneur de la table).`); // i18n-ignore : journal
      else log(`Relevé en direct (${table.id}) : variables du script ${scriptScoreNames(recipe).join(', ')}${recipe.guessed ? ' (script illisible, noms les plus courants)' : ''}.`); // i18n-ignore : journal
      return recipe;
    },

    played: (table) => load().tables[table.id] ?? [],

    board(table, period) {
      const romList = roms(table);
      const records = tableRecords(table, romList);
      const played = load().tables[table.id] ?? [];
      const at = now();
      return {
        lines: scoreBoard(played, records.scores, period, at),
        games: gamesInPeriod(played, period, at),
        tableBoard: Boolean(records.scores?.length),
        // Future Pinball : chaque partie se relit dans la mémoire du jeu (scores-source.ts), sans ROM ni carte.
        everyGame: records.everyGame || readsEveryGame(table.emulator),
        romWithoutMap: records.romWithoutMap && !records.everyGame,
        ...(unread.has(table.id) && !played.length ? { unreadable: true } : {}),
      };
    },
  };
}
