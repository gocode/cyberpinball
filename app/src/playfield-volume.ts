// Volume des bruits en partie (packages/core/src/playfield-volume.ts) : le branchement du réglage du menu
// des deux MagnaSave (in-game-menu.ts, ligne « Volume des bruits »).
//
// Chaque pas est écrit tout de suite dans le .ini de la table ([Player] SoundVolume, writeFileAtomic) : la
// même clé que l'écran des réglages de la table, relue au lancement suivant. En direct, le niveau de la
// session audio de VPX sur la sortie du plateau suit (setProcessSessionVolume : le curseur de VPX dans le
// mélangeur de Windows, comme PinVol), sans toucher au volume de Windows. VPX ne relit pas SoundVolume en
// cours de partie (Player::Init seulement) : quand le direct n'est pas possible, le réglage compte à la
// partie suivante et la ligne du menu le dit (planPlayfieldVolume).
//
// Le menu parle en pour cent à l'oreille ; le .ini garde les nombres de VPX (vpxVolume, shownVolume). Ces nombres sont
// entiers : trop grossiers pour un volume bas (1 est déjà à -20 dB pour les bruits), le curseur de la session
// complète alors au lancement (`complete`), dès que VPX joue.
//
// Fin de partie : la session est remise à 1 (Windows retient le curseur d'un programme : sans cela la
// partie suivante jouerait deux fois plus bas) et le .ini est réécrit si VPX l'a touché en quittant.
//
// Sans electron à l'exécution : les tests le chargent tel quel.

import * as fs from 'node:fs';
import {
  findTableIni,
  planBackglassVolume,
  planPlayfieldVolume,
  readPlayfieldVolume,
  readTextIfExists,
  withPlayfieldVolume,
  writeFileAtomic,
  clampPlayfieldVolume,
  PLAYFIELD_VOLUME_DEFAULT,
  shownVolume,
  vpxVolume,
  t,
  type VolumeChannel,
  type CabinetConfiguration,
  type TableEntry,
} from '@cyberpinball/core';

/** Ce que le menu montre et règle : le niveau du lancement, comment un pas prend effet. */
export interface PlayfieldVolumeSession {
  /** Volume courant (0 à 100) : celui du lancement, puis celui du dernier pas ; le menu le relit à chaque ouverture. */
  readonly volume: number;
  /** Comment le réglage prend effet, dit à l'ouverture de la ligne. */
  readonly note: string;
  /** Le dernier niveau voulu s'entend-il dès cette partie. */
  readonly live: boolean;
  /** Un nouveau niveau voulu : écrit dans le .ini de la table, appliqué en direct si possible ; rend la note. */
  set(volume: number): string;
  /** Au lancement : le volume que la table doit vraiment jouer, quand les nombres entiers du .ini ne le rendent pas. */
  complete(volume: number): void;
  /** Fin de la partie : session audio remise à 1, .ini réaffirmé. */
  end(): void;
}

export interface PlayfieldVolumeGame {
  /** Processus de VPX ; undefined : partie simulée (essais hors écran), aucune session audio. */
  pid: number | undefined;
  table: TableEntry;
  cabinet: CabinetConfiguration;
  /** VPinballX.ini de la partie : le volume quand la table n'a pas le sien. */
  configurationIni: string;
}

export interface PlayfieldVolumeHost {
  log(line: string): void;
  /** Règle le volume des sessions du processus sur une sortie (win-displays) ; rend le nombre de sessions réglées. */
  setSession(pid: number, endpointId: string, level: number): number;
  /** Essais tant que VPX ne joue pas encore sur la sortie : délai et nombre (les tests les raccourcissent). */
  retry?: { everyMs: number; times: number };
}

const RETRY = { everyMs: 2000, times: 30 };

/** Volume des bruits (SoundVolume : flippers, bille, bumpers). */
export function startPlayfieldVolume(game: PlayfieldVolumeGame, host: PlayfieldVolumeHost): PlayfieldVolumeSession {
  return startVolume('playfield', game, host);
}

/** Volume de la musique et des voix (MusicVolume : musique et voix) : même mécanique, sur la sortie du backglass. */
export function startBackglassVolume(game: PlayfieldVolumeGame, host: PlayfieldVolumeHost): PlayfieldVolumeSession {
  return startVolume('backglass', game, host);
}

function startVolume(channel: VolumeChannel, game: PlayfieldVolumeGame, host: PlayfieldVolumeHost): PlayfieldVolumeSession {
  const music = channel === 'backglass';
  const name = music ? 'Volume de la musique et des voix' : 'Volume des bruits'; // i18n-ignore : journal
  const plan = music ? planBackglassVolume : planPlayfieldVolume;
  const ini = findTableIni(game.table.file).path;
  /** Le nombre que VPX a lu au lancement ; tout le reste est en pour cent affichés. */
  const launch = readPlayfieldVolume(readTextIfExists(ini) || undefined, readTextIfExists(game.configurationIni) || undefined, channel);
  const endpoints = { playfield: game.cabinet.audio?.roles.playfield, backglass: game.cabinet.audio?.roles.backglass };
  const own = music ? endpoints.backglass : endpoints.playfield;
  /** Le curseur de VPX n'est touché que pour une table réglée autrement qu'à 100 %, ou une fois réglée en partie. */
  let touched = false;
  const launchShown = shownVolume(channel, launch);
  let current = launchShown;
  let changed = false;
  let timer: ReturnType<typeof setInterval> | undefined;
  let note = describe(launchShown);

  function describe(wanted: number): string {
    const p = plan(wanted, launch, endpoints);
    if (p.live && !game.pid) return music ? t('Volume de la musique et des voix enregistré pour cette table (partie simulée : rien à régler en direct).') : t('Volume des bruits enregistré pour cette table (partie simulée : rien à régler en direct).');
    return p.live ? (music ? t('Volume de la musique et des voix : réglé en direct, enregistré pour cette table.') : t('Volume des bruits : réglé en direct, enregistré pour cette table.')) : p.reason;
  }

  function write(volume: number): void {
    const text = readTextIfExists(ini);
    // Revenu au volume du lancement : le nombre d'origine, pas son arrondi (33 s'affiche 57 %, et 57 % donnerait 32).
    const next = withPlayfieldVolume(text, volume === launchShown ? launch : vpxVolume(channel, volume), channel);
    if (next === text && fs.existsSync(ini)) return;
    writeFileAtomic(ini, next);
  }

  function stopRetry(): void {
    if (timer) clearInterval(timer);
    timer = undefined;
  }

  /** Pose le niveau de la session ; faux tant que VPX ne joue pas sur cette sortie (une erreur ne se retente pas). */
  function pose(level: number): boolean {
    try {
      return host.setSession(game.pid!, own!, level) > 0;
    } catch (error) {
      host.log(`${name} (${game.table.id}) : session audio de VPX non réglée (${(error as Error).message}).`); // i18n-ignore : journal
      return true;
    }
  }

  function apply(volume: number): void {
    const level = plan(volume, launch, endpoints).level;
    stopRetry();
    if (level === undefined || !game.pid || !own) return;
    touched = true;
    if (pose(level)) return;
    host.log(`${name} (${game.table.id}) : VPX ne joue pas encore sur la sortie choisie, niveau posé dès qu'il joue.`); // i18n-ignore : journal
    const retry = host.retry ?? RETRY;
    let left = retry.times;
    timer = setInterval(() => {
      if (pose(level) || --left <= 0) stopRetry();
    }, retry.everyMs);
    timer.unref?.();
  }

  // Départ : le curseur de VPX à 1, au cas où Windows aurait gardé celui d'une partie précédente.
  if (game.pid && own && launch !== PLAYFIELD_VOLUME_DEFAULT) {
    try {
      host.setSession(game.pid, own, 1);
    } catch {
      // Pas de session encore : rien à remettre.
    }
  }

  return {
    get volume() {
      return current;
    },
    get note() {
      return note;
    },
    get live() {
      return Boolean(game.pid) && plan(current, launch, endpoints).live;
    },
    complete(volume) {
      const wanted = clampPlayfieldVolume(volume);
      if (wanted === current) return;
      current = wanted;
      note = describe(current);
      const p = plan(current, launch, endpoints);
      if (p.live && p.level < 1) {
        host.log(`${name} (${game.table.id}) : ${current} % au lancement, le .ini de VPX (${launch}) complété par sa session audio.`); // i18n-ignore : journal
        apply(current);
      }
    },
    set(volume) {
      current = clampPlayfieldVolume(volume);
      changed = true;
      try {
        write(current);
      } catch (error) {
        host.log(`${name} (${game.table.id}) : .ini de la table non écrit (${(error as Error).message}).`); // i18n-ignore : journal
        return music ? t('Volume de la musique et des voix : le .ini de la table n’a pas pu être écrit ({raison}).', { raison: (error as Error).message }) : t('Volume des bruits : le .ini de la table n’a pas pu être écrit ({raison}).', { raison: (error as Error).message });
      }
      apply(current);
      note = describe(current);
      host.log(`${name} (${game.table.id}) : ${current} % (lancement ${launchShown} %, ${launch} dans le .ini), ${plan(current, launch, endpoints).live ? 'en direct' : 'à la partie suivante'}.`); // i18n-ignore : journal
      return note;
    },
    end() {
      stopRetry();
      if (game.pid && own && (touched || launch !== PLAYFIELD_VOLUME_DEFAULT)) {
        try {
          host.setSession(game.pid, own, 1);
        } catch {
          // VPX est déjà parti : sa session aussi.
        }
      }
      if (changed) {
        try {
          write(current);
        } catch {
          // Le pas a déjà été écrit ; rien de plus à faire.
        }
      }
    },
  };
}
