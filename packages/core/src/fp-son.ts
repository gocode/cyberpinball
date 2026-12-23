// Future Pinball : la musique sur la sortie du fronton, les bruits mécaniques sur celle du plateau, comme sous VPX.
// Le jeu n'a qu'une sortie (fmod 3.7, une par processus) : le mandataire de packages/fp-son prend la place de
// fmod.dll dans le dossier du jeu et pilote deux copies du vrai fmod, une par sortie. Ici, seulement les décisions
// (sans toucher au disque ni à Windows) : faut-il séparer, que mettre dans le fichier de réglages, que faire des
// fichiers du dossier du jeu. app/src/futurepinball-son.ts les applique.
// Lignes de journal : en français seulement, comme celles du reste du journal.

import type { CabinetAudio, ObservedAudioOutput } from './model';
import { audioWithCurrentEndpoints } from './audio';
import { gameOutputChoice } from './game-audio-route';
import { realVolumes, type RelativeVolumes } from './table-mix';

/** SHA-256 (minuscules) du fmod.dll d'origine de Future Pinball : fmod 3.74, 32 bits, 162 816 octets. */
export const FMOD_ORIGINAL_SHA256 = '36d5fa62765629e35754dc0a1d4ef44dd470c11a0072b354f621b8d3558d0597';

export const FMOD_ORIGINAL_FILE = 'fmod.dll';
/** Les deux copies du vrai fmod, que le mandataire charge : une par sortie. */
export const FMOD_PLAYFIELD_FILE = 'fmod-plateau.dll';
export const FMOD_BACKGLASS_FILE = 'fmod-fronton.dll';
export const FMOD_SETTINGS_FILE = 'cyberpinball-fmod.ini';
export const FMOD_LOG_FILE = 'cyberpinball-fmod.log';

const same = (a: string | undefined, b: string | undefined) => !!a && !!b && a.toLowerCase() === b.toLowerCase();

export interface FuturePinballSoundSplit {
  /** Vrai : le mandataire est mis en place, avec ces deux sorties (noms Windows, ceux des pilotes DirectSound de fmod). */
  split: boolean;
  playfield?: string;
  backglass?: string;
  /** Pourquoi, pour le journal. */
  line: string;
}

/**
 * Faut-il séparer le son de Future Pinball ? Oui seulement quand les deux rôles de l'étape « Son » sont deux sorties
 * différentes, toutes deux là, que fmod sait distinguer (deux sorties qui portent le même nom Windows ne se
 * distinguent pas), et que le joueur n'a pas choisi une sortie unique pour les jeux sans choix de sortie. En SSF,
 * un jeu stéréo ne sort que sur l'avant de la carte du plateau : rien à séparer, la règle d'avant reste (la sortie
 * du fronton, game-audio-route.ts). Sinon : une seule sortie, comme avant.
 */
export function futurePinballSoundSplit(input: { audio: CabinetAudio | undefined; outputs: readonly ObservedAudioOutput[] }): FuturePinballSoundSplit {
  const { outputs } = input;
  // Sortie recréée par Windows sous un autre identifiant : retrouvée par son ContainerId, comme pour VPX.
  const audio = audioWithCurrentEndpoints(input.audio, outputs);
  const no = (line: string): FuturePinballSoundSplit => ({ split: false, line });
  const playfield = audio?.roles.playfield;
  const backglass = audio?.roles.backglass;
  if (!playfield || !backglass) return no('une seule sortie à l’étape « Son » : rien à séparer.'); // i18n-ignore : journal
  if (same(playfield, backglass)) return no('plateau et fronton sont sur la même sortie : rien à séparer.'); // i18n-ignore : journal
  if (audio && gameOutputChoice(audio) !== 'auto') return no('ton choix de sortie unique pour ces jeux (étape « Son ») est respecté : rien n’est séparé.'); // i18n-ignore : journal
  if (audio?.playfieldMode === 'ssf') return no('SSF : le plateau est une carte multivoies, un jeu stéréo ne sort que sur son avant ; rien n’est séparé, le son part sur le fronton.'); // i18n-ignore : journal
  const p = outputs.find((o) => same(o.endpointId, playfield));
  const b = outputs.find((o) => same(o.endpointId, backglass));
  if (!p || !b) return no(`la sortie du ${!p ? 'plateau' : 'fronton'} est absente (écran éteint, carte débranchée ?) : rien n’est séparé.`); // i18n-ignore : journal
  const twins = (name: string) => outputs.filter((o) => o.friendlyName.toLowerCase() === name.toLowerCase()).length > 1;
  if (twins(p.friendlyName) || twins(b.friendlyName)) return no(`deux sorties portent le même nom Windows (« ${twins(p.friendlyName) ? p.friendlyName : b.friendlyName} ») : fmod ne sait pas les distinguer, rien n’est séparé.`); // i18n-ignore : journal
  if (p.friendlyName.toLowerCase() === b.friendlyName.toLowerCase()) return no('plateau et fronton portent le même nom Windows : rien n’est séparé.'); // i18n-ignore : journal
  return { split: true, playfield: p.friendlyName, backglass: b.friendlyName, line: `musique et voix du jeu sur le fronton (« ${b.friendlyName} »), bruits mécaniques sur le plateau (« ${p.friendlyName} »).` }; // i18n-ignore : journal
}

// ---------------------------------------------------------------------------
// Équilibre : les bruits mécaniques (échantillons) sont mixés bien plus fort que la musique par les auteurs de tables
// (constaté en partie sur la borne, 21/12/2026). Le volume de la sortie de Windows n'y fait rien (il baisse tout, et
// c'est celui du joueur) : le mandataire règle donc le volume DANS le jeu, par famille de sons. Les réglages que Future
// Pinball a déjà (son et musique, dans ses options) restent maîtres : ils passent par le mandataire, qui n'en prend
// qu'une part. Le choix du joueur, quand il existe, prime sur le défaut : les « volumes relatifs » de la table
// (bruits = playfield, musique = backglass, 0 à 200, volumes-relatifs.json), les mêmes que sous VPX et même sens
// (au-dessus de 100, le plus fort reste à 100 % réel et l'autre baisse : fmod 3.7 ne monte pas au-delà de 255).

/** Part des bruits mécaniques, en % du volume que le jeu demande, tant que le joueur n'a rien réglé pour la table. */
export const FP_NOISE_LEVEL_DEFAULT = 70;
/** Part de la musique et des voix (100 : le jeu garde son volume). */
export const FP_MUSIC_LEVEL_DEFAULT = 100;

export interface FuturePinballSoundMix {
  /** Bruits mécaniques, 0 à 100. */
  noise: number;
  /** Musique et voix, 0 à 100. */
  music: number;
  /** Vrai : le joueur l'a réglé pour cette table (volumes relatifs) ; faux : le défaut. */
  fromPlayer: boolean;
}

/** L'équilibre d'une partie : les volumes relatifs voulus de la table s'ils existent, sinon le défaut. */
export function futurePinballSoundMix(relative?: RelativeVolumes): FuturePinballSoundMix {
  if (!relative) return { noise: FP_NOISE_LEVEL_DEFAULT, music: FP_MUSIC_LEVEL_DEFAULT, fromPlayer: false };
  const real = realVolumes(relative);
  return { noise: real.playfield, music: real.backglass, fromPlayer: true };
}

/** Réglage Windows d'une sortie (IAudioEndpointVolume) : niveau de 0 à 1, coupée ou non, gain en dB s'il est connu. */
export interface OutputGainReading {
  level: number;
  muted: boolean;
  db?: number;
}

export interface FuturePinballGainMatch {
  noise: number;
  music: number;
  /** Phrase du journal : ce qui a été lu et ce qui en a été fait. */
  line: string;
}

/** Plus petite part gardée pour les bruits après compensation : sous ce seuil ils ne s'entendraient plus. */
const NOISE_FLOOR = 5;

/** Amplitude relative d'une sortie : 10^(dB/20) ; faute de dB, le niveau tel quel. Rend undefined si la sortie est coupée ou inaudible (rien à comparer). */
function outputAmplitude(r: OutputGainReading | undefined): number | undefined {
  if (!r || r.muted) return undefined;
  const gain = typeof r.db === 'number' && Number.isFinite(r.db) ? Math.pow(10, r.db / 20) : r.level;
  return Number.isFinite(gain) && gain >= 0.005 ? gain : undefined;
}

/**
 * Compense l'écart de gain entre les deux sorties de Windows. Avant la séparation, tout le son passait par une seule
 * sortie : musique et bruits subissaient le même volume Windows. Séparés, chacun passe par une sortie dont le volume
 * (et le gain du pilote) diffère : la plus forte déséquilibre le mixage de l'auteur de la table. On rend donc à chaque
 * famille la part qui garde, à l'oreille, le rapport bruits/musique de la table : si le plateau est plus fort que le
 * fronton, les bruits baissent d'autant ; s'il est plus doux, c'est la musique qui baisse (fmod 3.7 ne monte pas
 * au-delà de 255). Le volume Windows lui-même n'est jamais touché. Sortie coupée ou illisible : rien n'est changé.
 * Appelée pour l'équilibre par défaut seulement : les volumes relatifs voulus par le joueur sont déjà un choix à l'oreille.
 */
export function matchOutputGains(mix: Pick<FuturePinballSoundMix, 'noise' | 'music'>, readings: { playfield?: OutputGainReading; backglass?: OutputGainReading }): FuturePinballGainMatch {
  const unchanged = (why: string): FuturePinballGainMatch => ({ noise: mix.noise, music: mix.music, line: why });
  const gp = outputAmplitude(readings.playfield);
  const gb = outputAmplitude(readings.backglass);
  const pct = (r?: OutputGainReading) => (r ? `${Math.round(r.level * 100)} %${typeof r.db === 'number' ? ` (${r.db.toFixed(1)} dB)` : ''}${r.muted ? ', coupée' : ''}` : 'illisible'); // i18n-ignore : journal
  const seen = `volume de Windows : plateau ${pct(readings.playfield)}, fronton ${pct(readings.backglass)}`; // i18n-ignore : journal
  if (gp === undefined || gb === undefined) return unchanged(`${seen} ; pas de compensation entre les deux sorties`); // i18n-ignore : journal
  const ratio = gb / gp; // fronton / plateau : au-dessus de 1, le plateau est le plus doux
  if (Math.abs(ratio - 1) < 0.03) return unchanged(`${seen} ; sorties de même force, rien à compenser`); // i18n-ignore : journal
  if (ratio < 1) {
    const noise = Math.max(NOISE_FLOOR, Math.round(mix.noise * ratio));
    return { noise, music: mix.music, line: `${seen} ; le plateau est plus fort que le fronton : bruits ramenés de ${mix.noise} % à ${noise} %` }; // i18n-ignore : journal
  }
  const music = Math.max(NOISE_FLOOR, Math.round(mix.music / ratio));
  return { noise: mix.noise, music, line: `${seen} ; le fronton est plus fort que le plateau : musique ramenée de ${mix.music} % à ${music} %` }; // i18n-ignore : journal
}

/** Contenu de cyberpinball-fmod.ini (UTF-8 : les noms des sorties portent des accents). Avec `mix` : les clés bruits= et musique=. */
export function fmodSettingsText(split: { playfield: string; backglass: string }, mix?: Pick<FuturePinballSoundMix, 'noise' | 'music'>): string {
  const clean = (s: string) => s.replace(/[\r\n]+/g, ' ');
  const balance = mix ? `bruits=${Math.round(mix.noise)}\r\nmusique=${Math.round(mix.music)}\r\n` : ''; // i18n-ignore : fichier lu par le mandataire, pas un texte affiché
  return `[son]\r\nplateau=${clean(split.playfield)}\r\nfronton=${clean(split.backglass)}\r\n${balance}`; // i18n-ignore : fichier lu par le mandataire, pas un texte affiché
}

/** SHA-256 des trois fichiers du dossier du jeu (undefined : absent), et du mandataire livré. */
export interface FmodFilesState {
  fmod?: string;
  playfield?: string;
  backglass?: string;
}

export type FmodDeployAction =
  /** Tout est en place. */
  | 'ready'
  /** Le vrai fmod est là : ses deux copies, puis le mandataire à sa place. */
  | 'install'
  /** Les copies sont là, fmod.dll est autre chose (ancien mandataire) : seul le mandataire est remplacé. */
  | 'update'
  /** fmod.dll n'est ni le vrai ni notre mandataire (autre version, autre outil) : rien n'est touché. */
  | 'foreign';

/** Que faire des fichiers du dossier du jeu pour avoir le mandataire en place. Jamais de déploiement partiel. */
export function fmodDeployAction(state: FmodFilesState, proxySha: string, original = FMOD_ORIGINAL_SHA256): FmodDeployAction {
  const copies = state.playfield === original && state.backglass === original;
  if (state.fmod === proxySha && copies) return 'ready';
  if (state.fmod === original) return 'install';
  if (copies) return 'update';
  return 'foreign';
}

export type FmodRestoreAction = 'none' | 'restore' | 'foreign';

/**
 * Rendre le fmod.dll d'origine (la séparation n'a pas lieu d'être cette fois). Seulement quand notre copie intacte du
 * vrai fmod est là : c'est elle qui prouve que le fmod.dll d'aujourd'hui est notre mandataire (d'une version ou d'une autre).
 */
export function fmodRestoreAction(state: FmodFilesState, original = FMOD_ORIGINAL_SHA256): FmodRestoreAction {
  if (state.fmod === original) return 'none';
  return state.playfield === original ? 'restore' : 'foreign';
}

/** Lignes du journal du mandataire (cyberpinball-fmod.log) à recopier dans le journal de Cyber Pinball : le détail des échantillons et des flux reste dans son fichier. */
export function fmodLogLines(raw: string, max = 40): string[] {
  const lines: string[] = [];
  for (const line of raw.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const at = line.indexOf('Son : '); // i18n-ignore : préfixe des lignes du journal du mandataire
    if (at < 0) continue;
    const text = line.slice(at);
    if (/^Son : (flux|échantillon) #/.test(text) || /^Son : pilote DirectSound \[/.test(text)) continue;
    lines.push(text);
  }
  if (lines.length <= max) return lines;
  return [...lines.slice(0, max - 6), `Son : … ${lines.length - (max - 3)} lignes de plus dans ${FMOD_LOG_FILE}`, ...lines.slice(-5)]; // i18n-ignore : journal
}
