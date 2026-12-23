// Sorties audio de la borne : lecture des propriétés MMDevices, rattachement
// d'une sortie HDMI à son écran, correspondance au démarrage et clés de VPX.
// VPX 10.8.1 n'a que deux sorties ([Player] SoundDeviceBG et SoundDevice),
// désignées par le nom Windows de la sortie (PKEY_Device_FriendlyName) comparé
// au caractère près ; un nom introuvable l'envoie sans bruit sur la sortie par
// défaut. Cyber Pinball garde donc sa propre empreinte (endpointId, ContainerId)
// et réécrit le nom courant à chaque synchronisation, comme pour les écrans.

import { fingerprintOf } from './fingerprint';
import { t } from './i18n';
import { AUDIO_ROLES } from './model';
import type {
  AudioOutput,
  AudioRole,
  CabinetAudio,
  ObservedAudioOutput,
  ObservedDisplay,
  PlayfieldAudioMode,
} from './model';
import type { SyncFinding } from './sync';
import type { VpxSetting } from './vpx';
import type { VpxSettingsSchema } from './vpx-settings';

// ---------------------------------------------------------------------------
// Propriétés lues dans le registre (HKLM\…\MMDevices\Audio\Render\{guid}\Properties)

/** Noms des valeurs du registre : « {fmtid},pid » des PROPERTYKEY Windows. */
export const AUDIO_PROPERTIES = {
  deviceDesc: '{a45c254e-df1c-4efd-8020-67d146a850e0},2',
  bus: '{a45c254e-df1c-4efd-8020-67d146a850e0},24',
  interfaceName: '{b3f8fa53-0004-438e-9003-51a46e139bfc},6',
  containerId: '{8c7ed206-3f8a-4827-b3ab-ae9e1faefc6c},2',
  formFactor: '{1da5d803-d492-4edd-8c23-e0c0ffee7f0e},0',
  deviceFormat: '{f19f064d-082c-4e27-bc73-6882a1bb8e4c},0',
} as const;

/** DeviceState d'un point de terminaison actif (DEVICE_STATE_ACTIVE). */
export const AUDIO_DEVICE_ACTIVE = 1;

/** Les propriétés binaires sont précédées d'un en-tête de 8 octets (type PROPVARIANT, puis 1). */
const PROPERTY_HEADER = 8;

/** Nom que Windows, SDL (donc VPX) et Chromium donnent à la sortie. */
export function audioFriendlyName(deviceDesc: string, interfaceName: string): string {
  return interfaceName ? `${deviceDesc} (${interfaceName})` : deviceDesc;
}

/** GUID au format texte (« {XXXXXXXX-XXXX-…} ») depuis une propriété binaire VT_CLSID. */
export function guidFromProperty(bytes: Uint8Array): string | undefined {
  if (bytes.length < PROPERTY_HEADER + 16) return undefined;
  const b = bytes.subarray(PROPERTY_HEADER, PROPERTY_HEADER + 16);
  const hex = (from: number, to: number, reverse: boolean) => {
    const part = [...b.subarray(from, to)];
    return (reverse ? part.reverse() : part).map((x) => x.toString(16).padStart(2, '0')).join('');
  };
  return `{${hex(0, 4, true)}-${hex(4, 6, true)}-${hex(6, 8, true)}-${hex(8, 10, false)}-${hex(10, 16, false)}}`.toUpperCase();
}

/**
 * Canaux et masque des haut-parleurs du format réglé dans Windows : en-tête,
 * puis WAVEFORMATEX (nChannels à l'octet 2) et, pour WAVE_FORMAT_EXTENSIBLE,
 * dwChannelMask à l'octet 20.
 */
export function audioFormatFromProperty(bytes: Uint8Array): { channels: number; channelMask: number } | undefined {
  if (bytes.length < PROPERTY_HEADER + 18) return undefined;
  const view = new DataView(bytes.buffer, bytes.byteOffset + PROPERTY_HEADER, bytes.length - PROPERTY_HEADER);
  const tag = view.getUint16(0, true);
  const channels = view.getUint16(2, true);
  const extensible = tag === 0xfffe && view.byteLength >= 24;
  return { channels, channelMask: extensible ? view.getUint32(20, true) : defaultChannelMask(channels) };
}

/** Masque implicite d'un format sans WAVEFORMATEXTENSIBLE (mono, stéréo). */
function defaultChannelMask(channels: number): number {
  return channels === 1 ? SPEAKER.FC : channels === 2 ? SPEAKER.FL | SPEAKER.FR : 0;
}

/**
 * ContainerId commun à tout ce qui est intégré à l'ordinateur (écran et
 * haut-parleurs d'un portable) : il ne rattache pas une sortie à un écran.
 */
const ROOT_CONTAINERS = new Set(['{00000000-0000-0000-FFFF-FFFFFFFFFFFF}', '{00000000-0000-0000-0000-000000000000}']);

export function normalizeContainerId(id: string | undefined): string | undefined {
  if (!id) return undefined;
  const upper = id.trim().toUpperCase();
  return ROOT_CONTAINERS.has(upper) ? undefined : upper;
}

// ---------------------------------------------------------------------------
// Haut-parleurs d'une sortie

/** Bits de dwChannelMask (ksmedia.h). Leur ordre est celui des canaux pour Windows, SDL et Chromium. */
export const SPEAKER = {
  FL: 0x1,
  FR: 0x2,
  FC: 0x4,
  LFE: 0x8,
  BL: 0x10,
  BR: 0x20,
  SL: 0x200,
  SR: 0x400,
} as const;

/** Paires de haut-parleurs que VPX alimente ; il n'écrit jamais le centre ni le caisson. */
export type SpeakerPair = 'front' | 'rear' | 'side';

export const SPEAKER_PAIRS: readonly { id: SpeakerPair; label: string; left: number; right: number }[] = [
  { id: 'front', get label() { return t('Avant'); }, left: SPEAKER.FL, right: SPEAKER.FR },
  { id: 'rear', get label() { return t('Arrière'); }, left: SPEAKER.BL, right: SPEAKER.BR },
  { id: 'side', get label() { return t('Côté'); }, left: SPEAKER.SL, right: SPEAKER.SR },
];

/** Rang d'un haut-parleur dans le flux : le nombre de bits du masque placés avant le sien. */
export function channelIndex(mask: number, speaker: number): number | undefined {
  if (!(mask & speaker)) return undefined;
  let index = 0;
  for (let bit = 1; bit < speaker; bit <<= 1) if (mask & bit) index++;
  return index;
}

/** Paires présentes sur la sortie, avec le rang de leurs deux canaux. */
export function speakerPairsOf(output: Pick<ObservedAudioOutput, 'channelMask'>): { pair: SpeakerPair; label: string; left: number; right: number }[] {
  const pairs = [];
  for (const p of SPEAKER_PAIRS) {
    const left = channelIndex(output.channelMask, p.left);
    const right = channelIndex(output.channelMask, p.right);
    if (left !== undefined && right !== undefined) pairs.push({ pair: p.id, label: p.label, left, right });
  }
  return pairs;
}

/** À partir de six canaux annoncés, l'assistant teste chaque haut-parleur pour choisir le mixage du plateau. */
export function needsChannelTest(output: Pick<ObservedAudioOutput, 'channels' | 'channelMask'>): boolean {
  return output.channels >= 6 && speakerPairsOf(output).length >= 2;
}

/** EndpointFormFactor des prises analogiques d'une carte son (Speakers, LineLevel) : celles qu'on règle en 5.1 ou 7.1. */
const ANALOG_FORM_FACTORS = new Set([1, 2]);
/** EndpointFormFactor d'une sortie HDMI ou DisplayPort (DigitalAudioDisplayDevice). */
const DISPLAY_FORM_FACTOR = 9;

/** Prises analogiques d'une carte son, qu'on peut passer en 5.1 ou 7.1. */
export function isAnalogOutput(output: Pick<ObservedAudioOutput, 'formFactor'>): boolean {
  return ANALOG_FORM_FACTORS.has(output.formFactor);
}

/**
 * Sortie HDMI qui n'appartient à aucun écran branché : un ampli audio-vidéo (celui qui alimente
 * souvent les exciters), qui se règle en 7.1 comme une carte son.
 */
export function isHdmiAmplifier(output: Pick<ObservedAudioOutput, 'formFactor' | 'containerId'>, displays: readonly ObservedDisplay[]): boolean {
  return output.formFactor === DISPLAY_FORM_FACTOR && Boolean(normalizeContainerId(output.containerId)) && !audioScreen(output, [...displays]);
}

/**
 * Carte son (ou ampli HDMI) réglée en stéréo dans Windows, quand aucune sortie n'annonce 6 canaux
 * ou plus : sans ce réglage, le test des haut-parleurs (donc le SSF et le surround) n'est jamais
 * proposé, alors que la plupart des cartes intégrées savent faire du 7.1 (rapport du 20/11/2026 :
 * exciters branchés, Realtek laissée en stéréo, rien pour les régler). D'abord la sortie qui a un
 * rôle (plateau, puis fronton), puis une carte de la carte mère (HDAUDIO), puis les autres cartes,
 * puis un ampli HDMI. Le haut-parleur d'un écran de la borne n'est jamais proposé.
 */
export function stereoSurroundCandidate(
  outputs: readonly ObservedAudioOutput[],
  roles: Partial<Record<AudioRole, string>>,
  displays: readonly ObservedDisplay[] = [],
): ObservedAudioOutput | undefined {
  if (outputs.some((o) => o.channels >= 6)) return undefined;
  const stereo = outputs.filter((o) => o.channels > 0 && o.channels < 6);
  const cards = stereo.filter(isAnalogOutput);
  const able = [...cards, ...stereo.filter((o) => isHdmiAmplifier(o, displays))];
  return (
    able.find((o) => o.endpointId === roles.playfield) ??
    able.find((o) => o.endpointId === roles.backglass) ??
    cards.find((o) => o.bus.toUpperCase() === 'HDAUDIO') ??
    able[0]
  );
}

/**
 * Paire arrière ou latérale muette au test, sur la carte de la carte mère : le cas des cartes à
 * trois prises (verte, bleue, rose), où le 7.1 passe par une prise réaffectée dans la console du
 * fabricant ou par la prise casque en façade. Windows annonce bien le 7.1, rien ne sort.
 */
export function silentPairNotices(output: Pick<ObservedAudioOutput, 'formFactor' | 'bus'>, places: Partial<Record<SpeakerPair, SpeakerPlace>>): string[] {
  if (!isAnalogOutput(output) || output.bus.toUpperCase() !== 'HDAUDIO') return [];
  // Une seule paire muette : souvent deux exciters seulement (playfieldModeFromTest le dit).
  if (places.rear !== 'none' || (places.side !== undefined && places.side !== 'none')) return [];
  return [t('Rien entendu sur l’arrière ou les côtés : sur une carte mère à trois prises, réaffecte la prise bleue ou rose dans la console audio du fabricant (Realtek Audio Console), ou branche sur la prise casque en façade ; vérifie aussi les câbles des prises noire et grise.')];
}

// ---------------------------------------------------------------------------
// Sorties proposées dans l'assistant

/** Sorties virtuelles (Steam, Oculus…) et Bluetooth : écartées de l'assistant, sauf si elles avaient un rôle. */
export function isCabinetCandidate(output: ObservedAudioOutput): boolean {
  const bus = output.bus.toUpperCase();
  return bus !== 'ROOT' && !bus.startsWith('BTH');
}

/**
 * Où jouer le test d'une sortie : Chromium ne la désigne que par son nom, que deux écrans identiques
 * partagent. « rank » : sa place parmi les sorties de même nom (ordre de la liste), « same » : combien
 * portent ce nom. Chaque sortie de la liste a ainsi sa propre cible, jamais celle d'une autre.
 */
export function soundTarget(all: readonly Pick<ObservedAudioOutput, 'endpointId' | 'friendlyName'>[], output: Pick<ObservedAudioOutput, 'endpointId' | 'friendlyName'>): { rank: number; same: number } {
  const same = all.filter((o) => o.friendlyName === output.friendlyName);
  return { rank: Math.max(0, same.findIndex((o) => o.endpointId === output.endpointId)), same: same.length };
}

/** Écran dont la sortie est le haut-parleur (même ContainerId), s'il est branché. */
export function audioScreen(output: Pick<ObservedAudioOutput, 'containerId'>, displays: ObservedDisplay[]): ObservedDisplay | undefined {
  const container = normalizeContainerId(output.containerId);
  if (!container) return undefined;
  return displays.find((d) => normalizeContainerId(d.containerId) === container);
}

export function toAudioOutput(output: ObservedAudioOutput, displays: ObservedDisplay[]): AudioOutput {
  const screen = audioScreen(output, displays);
  const containerId = normalizeContainerId(output.containerId);
  return {
    endpointId: output.endpointId,
    ...(containerId && { containerId }),
    ...(screen && { screen: fingerprintOf(screen).key }),
    label: output.friendlyName,
    lastSeen: output,
  };
}

/** Libellé court : nom de la sortie et nombre de canaux. */
export function describeAudioOutput(output: ObservedAudioOutput): string {
  return output.channels ? `${output.friendlyName}, ${channelsLabel(output.channels)}` : output.friendlyName;
}

export function channelsLabel(channels: number): string {
  return channels === 8 ? '7.1' : channels === 6 ? '5.1' : channels === 2 ? t('stéréo') : channels === 1 ? 'mono' : t('{n} canaux', { n: channels });
}

// ---------------------------------------------------------------------------
// Correspondance au démarrage

export interface AudioMatch {
  /** endpointId enregistré -> sortie observée. */
  matched: Map<string, ObservedAudioOutput>;
  missing: string[];
  /** Sorties retrouvées par leur ContainerId seulement (pilote réinstallé, HDMI recréé). */
  approximate: string[];
}

/** Retrouve les sorties enregistrées parmi les sorties actives, sans jamais se fier au nom. */
export function matchAudioOutputs(saved: AudioOutput[], observed: ObservedAudioOutput[]): AudioMatch {
  const matched = new Map<string, ObservedAudioOutput>();
  const approximate: string[] = [];
  const free = new Set(observed);
  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

  for (const output of saved) {
    const hit = [...free].find((o) => same(o.endpointId, output.endpointId));
    if (hit) {
      matched.set(output.endpointId, hit);
      free.delete(hit);
    }
  }

  // Repli par ContainerId, seulement sans ambiguïté des deux côtés.
  for (const output of saved) {
    const container = normalizeContainerId(output.containerId);
    if (matched.has(output.endpointId) || !container) continue;
    const candidates = [...free].filter((o) => normalizeContainerId(o.containerId) === container);
    const sameContainer = saved.filter((s) => !matched.has(s.endpointId) && normalizeContainerId(s.containerId) === container);
    if (candidates.length === 1 && sameContainer.length === 1) {
      matched.set(output.endpointId, candidates[0]!);
      free.delete(candidates[0]!);
      approximate.push(output.endpointId);
    }
  }

  const missing = saved.filter((s) => !matched.has(s.endpointId)).map((s) => s.endpointId);
  return { matched, missing, approximate };
}

/**
 * L'étape « Son » sur les sorties d'aujourd'hui : une sortie enregistrée que Windows a recréée sous un autre
 * identifiant (HDMI rebranché, pilote réinstallé) et retrouvée sans ambiguïté par son ContainerId prend son
 * identifiant actuel dans les rôles. Toute décision de partie passe par là (VPX le faisait déjà par
 * matchAudioOutputs) : sur la borne, le 22/12/2026, l'écran PL4380UH recréé laissait Future Pinball sans sortie du
 * plateau (« absente ») alors qu'il était branché.
 */
export function audioWithCurrentEndpoints<T extends CabinetAudio | undefined>(audio: T, observed: readonly ObservedAudioOutput[]): T {
  if (!audio?.outputs?.length) return audio;
  const match = matchAudioOutputs(audio.outputs, [...observed]);
  if (!match.approximate.length) return audio;
  const now = (id: string | undefined) => {
    const old = id ? match.approximate.find((a) => a.toLowerCase() === id.toLowerCase()) : undefined;
    return old ? match.matched.get(old)!.endpointId : id;
  };
  const roles = Object.fromEntries(Object.entries(audio.roles).map(([role, id]) => [role, now(id)])) as CabinetAudio['roles'];
  return { ...audio, roles };
}

// ---------------------------------------------------------------------------
// Mixage du plateau

/**
 * [Player] Sound3D (SoundPlayer.cpp de VPX 10.8.1) :
 * - stéréo : 0 « 2 Front channels », mais 1 sur une sortie 7.1, où le mode 0 annule tous les gains ;
 * - surround : 3 « Front at lockbar » ou 2 « Rear at lockbar » selon le câblage ;
 * - SSF : 5 (4 et 5 sont identiques dans cette version) ;
 * - avant-arrière : 6 « gauche côté lockbar » ou 7 « droite côté lockbar », seulement dans le VPX
 *   corrigé à partir de la série 17 (vpx-corrige.ts). Le VPX officiel ne connaît pas ces valeurs :
 *   son Play() s'arrête sur `default: assert(false); return;` et le plateau resterait muet. Sans la
 *   série 17 (`frontRear` faux), le plateau reste donc en stéréo.
 */
export function vpxSound3D(audio: Pick<CabinetAudio, 'playfieldMode' | 'lockbarPair' | 'lockbarChannel'>, channels: number, frontRear = false): number {
  switch (audio.playfieldMode) {
    case 'ssf':
      return 5;
    case 'surround':
      return audio.lockbarPair === 'rear' ? 2 : 3;
    case 'frontrear':
      if (frontRear) return audio.lockbarChannel === 'right' ? 7 : 6;
      return channels >= 8 ? 1 : 0;
    case 'stereo':
      return channels >= 8 ? 1 : 0;
  }
}

/**
 * Première série du VPX corrigé qui connaît Sound3D 6 et 7 (17-plateau-avant-arriere.patch). Ces
 * numéros ne valent que pour ce VPX 10.8.1 corrigé : le 10.9.0 officiel a son propre 6 (« Front right
 * channel only »), d'où le contrôle de la version et de la série (vpxCorrigeInPlace) avant de les écrire.
 */
export const FRONT_REAR_VPX_PATCH = 17;

/**
 * Le schéma des réglages vient des sources officielles de VPX (Sound3D de 0 à 5 en 10.8.1). Avec le
 * VPX corrigé à partir de la série 17, Sound3D gagne les deux valeurs de l'avant-arrière, aux mêmes
 * libellés que son menu en jeu (Settings_properties.inl corrigé).
 */
export function schemaWithFrontRear(schema: VpxSettingsSchema): VpxSettingsSchema {
  return {
    ...schema,
    settings: schema.settings.map((s) =>
      s.section === 'Player' && s.key === 'Sound3D' && s.type === 'enum' && s.max === 5 && s.values?.length === 6
        ? { ...s, max: 7, values: [...s.values, '2 speakers front/rear. Left at lockbar', '2 speakers front/rear. Right at lockbar'] }
        : s,
    ),
  };
}

/**
 * Gain de chaque canal de la sortie plateau pour un son de table au centre gauche-droite, tel que
 * VPX 10.8.1 le mixe (SoundPlayer.cpp : Play, puis vpx_node_process_pcm_frames). `fade` est la place
 * avant-arrière que la table donne au son, de -1 à 1 : 0 pour un son joué sans place (`PlaySound`
 * sans son dernier argument), le cas de beaucoup de bumpers, cibles et slingshots.
 *
 * Le piège que ce modèle rend visible : en 7.1, les modes 0 à 3 passent par le mixage « 6 voies »,
 * où l'avant reçoit max(0, f), la paire BL/BR |f| et la paire SL/SR max(0, -f). Un son sans place
 * (f = 0) n'y reçoit rien sur aucun canal : il est muet (rapport du 18/12/2026, surround en 7.1).
 */
export function vpxPlayfieldGains(sound3D: number, channels: number, fade: number): number[] {
  const out = new Array<number>(Math.max(channels, 0)).fill(0);
  if (channels <= 0) return out;
  // Avant-arrière du VPX corrigé (Sound3D 6 et 7) : les deux canaux avant, le fondu les partage.
  if (sound3D >= 6) {
    out[0] = 0.5;
    if (channels > 1) out[1] = 0.5;
    return out;
  }
  const clamped = Math.max(-1, Math.min(1, fade));
  let f = clamped < 0 ? -Math.pow(-clamped, 0.1) : Math.pow(clamped, 0.1);
  if (sound3D === 0) f = 0;
  else if (sound3D === 1) f = 1;
  else if (sound3D === 3) f = -f;
  const noFront = sound3D === 4 || sound3D === 5;
  // Son au centre : volume × 0,5 × (1 ∓ pan) de chaque côté.
  const side = 0.5;
  if (channels === 1) {
    out[0] = 1;
  } else if (channels < 4 || (noFront && channels < 8)) {
    const l = channels < 4 ? 0 : channels - 2;
    out[l] = side;
    out[l + 1] = side;
  } else if (channels < 8 || (noFront && channels === 8)) {
    const front = 0.5 * (1 + f);
    const rear = 1 - front;
    const fl = channels === 8 ? 4 : 0;
    const rl = channels === 8 ? 6 : channels - 2;
    // Sous 8 canaux, fl et rl sont 0 et channels - 2 : distincts dès 4 canaux.
    out[fl] = front * side;
    out[fl + 1] = front * side;
    out[rl] = rear * side;
    out[rl + 1] = rear * side;
  } else if (channels === 8) {
    const front = Math.max(0, f);
    const center = Math.abs(f);
    const rear = Math.max(0, -f);
    out[0] = front * side;
    out[1] = front * side;
    out[4] = center * side;
    out[5] = center * side;
    out[6] = rear * side;
    out[7] = rear * side;
  }
  // Plus de 8 canaux : VPX n'écrit rien (aucune branche ne les prend).
  return out;
}

/** Un son que la table joue sans place sur le plateau sort-il quelque part avec ce Sound3D ? */
export function unplacedSoundsMuted(sound3D: number, channels: number): boolean {
  return channels > 0 && vpxPlayfieldGains(sound3D, channels, 0).every((g) => g === 0);
}

/**
 * Sound3D et sortie qui coupent les sons sans place : le constat à montrer (synchronisation de
 * VPinballX.ini, santé de la borne). Le surround en 7.1 est le cas courant ; le message dit aussi la
 * sortie d'un SSF pris pour du surround au test des canaux (paire avant répondue « côté fronton »).
 */
export function unplacedSoundsProblem(audio: Pick<CabinetAudio, 'playfieldMode' | 'lockbarPair' | 'lockbarChannel'>, channels: number, name: string, frontRear = false): string | undefined {
  const sound3D = vpxSound3D(audio, channels, frontRear);
  if (!unplacedSoundsMuted(sound3D, channels)) return undefined;
  if (audio.playfieldMode === 'surround') {
    return t('Son du plateau : en surround, « {name} » réglée en 7.1 coupe les sons que beaucoup de tables jouent sans place (bumpers, cibles, slingshots). Quatre haut-parleurs sur l’avant et l’arrière : règle la carte en 5.1 dans Windows. Des exciters sur l’arrière et les côtés (SSF) : refais l’étape Son et réponds « fronton » pour la paire avant.', { name });
  }
  return t('Son du plateau : avec ce mixage, « {name} » réglée en {channels} coupe les sons que beaucoup de tables jouent sans place (bumpers, cibles, slingshots). Refais l’étape Son de l’assistant.', { name, channels: channelsLabel(channels) });
}

/** Canaux que Windows doit annoncer pour qu'un Sound3D ne retombe pas en stéréo. */
export function channelsNeeded(sound3D: number): number {
  // 6 et 7 : les deux canaux avant, comme la stéréo.
  return sound3D >= 6 ? 2 : sound3D >= 4 ? 8 : sound3D >= 2 ? 4 : 2;
}

export const PLAYFIELD_MODE_LABELS: Record<PlayfieldAudioMode, string> = {
  get stereo() { return t('stéréo'); },
  surround: 'surround',
  ssf: 'SSF',
  get frontrear() { return t('avant-arrière'); },
};

/** Où le joueur a entendu une paire de haut-parleurs pendant le test des canaux. */
export type SpeakerPlace = 'lockbar' | 'top' | 'backglass' | 'none';

export const SPEAKER_PLACE_LABELS: Record<SpeakerPlace, string> = {
  get lockbar() { return t('plateau, côté joueur'); },
  get top() { return t('plateau, côté fronton'); },
  get backglass() { return t('fronton'); },
  get none() { return t('rien entendu'); },
};

export interface ChannelTestResult {
  playfieldMode: PlayfieldAudioMode;
  lockbarPair?: 'front' | 'rear';
  /** Câblage que VPX ne saura pas exploiter tel quel. */
  notices: string[];
}

/**
 * Mixage déduit des réponses au test des canaux :
 * - l'avant au fronton (ou muet) et une autre paire sur le plateau : SSF ;
 * - l'avant et une autre paire sur le plateau : surround, dans le sens entendu ;
 * - sinon : stéréo.
 *
 * En 7.1 (`channels` 8), le surround de VPX coupe les sons joués sans place (vpxPlayfieldGains) :
 * - les trois paires sur le plateau : SSF, qui répartit le plateau sur l'arrière et les côtés sans
 *   rien couper. C'est la borne SSF dont la paire avant (le fronton) a été répondue « côté fronton »
 *   (rapport du 18/12/2026) ; l'avant garde alors le fronton ;
 * - l'avant et une seule autre paire : surround, avec la consigne de passer la carte en 5.1.
 */
export function playfieldModeFromTest(places: Partial<Record<SpeakerPair, SpeakerPlace>>, channels = 0): ChannelTestResult {
  const onPlayfield = (p: SpeakerPair) => places[p] === 'lockbar' || places[p] === 'top';
  const notices: string[] = [];
  const back = onPlayfield('rear') || onPlayfield('side');

  if (channels >= 8 && onPlayfield('front') && onPlayfield('rear') && onPlayfield('side')) {
    notices.push(t('Trois paires entendues sur le plateau : VPX en pilote deux en 7.1, l’arrière et les côtés (SSF). La paire avant joue le fronton ; si c’étaient des haut-parleurs du fronton, tout est en ordre.'));
    if (places.rear === 'top' && places.side === 'lockbar') {
      notices.push(t('Haut-parleurs arrière près du fronton et latéraux côté joueur : en SSF, VPX les attend dans l’autre sens. Échange les prises « arrière » et « côté » de la carte son.'));
    }
    return { playfieldMode: 'ssf', notices };
  }

  if (!onPlayfield('front') && back) {
    // Guide Pinscape : exciters côté joueur sur la prise arrière, côté fronton sur la prise latérale.
    if (places.rear === 'top' && places.side === 'lockbar') {
      notices.push(t('Haut-parleurs arrière près du fronton et latéraux côté joueur : en SSF, VPX les attend dans l’autre sens. Échange les prises « arrière » et « côté » de la carte son.'));
    }
    if (places.front === 'none') notices.push(t('Rien entendu sur l’avant : en SSF, VPX y envoie seulement le son du fronton si la même carte le joue.'));
    // SoundPlayer.cpp de VPX 10.8.1 : en 7.1, le SSF partage chaque son entre la paire arrière et
    // celle des côtés selon sa place sur le plateau ; en 5.1, il l'envoie entier, en stéréo, sur la
    // seule paire arrière. Deux exciters seulement : le 5.1 leur donne tout le son.
    if (places.side === 'none' && onPlayfield('rear')) {
      notices.push(t('Deux exciters seulement, sur la prise arrière : règle la carte en 5.1 dans Windows. En 7.1, VPX garde une part de chaque son pour la prise des côtés, muette ici.'));
    } else if (places.rear === 'none' && onPlayfield('side')) {
      notices.push(t('Deux exciters seulement, sur la prise des côtés : branche-les sur la prise arrière et règle la carte en 5.1 dans Windows. En 7.1, VPX garde une part de chaque son pour la prise arrière, muette ici.'));
    }
    return { playfieldMode: 'ssf', notices };
  }
  if (onPlayfield('front') && back) {
    const lockbarPair = places.front === 'lockbar' ? 'front' : 'rear';
    if (channels >= 8) {
      notices.push(
        onPlayfield('rear')
          ? t('En 7.1, le surround de VPX coupe les sons que beaucoup de tables jouent sans place (bumpers, cibles) : règle la carte en 5.1 dans Windows, tes prises restent les mêmes. Si la paire avant est celle du fronton, réponds « fronton » pour elle.')
          : t('En 7.1, le surround de VPX coupe les sons que beaucoup de tables jouent sans place (bumpers, cibles) : branche la paire des côtés sur la prise arrière et règle la carte en 5.1 dans Windows. Si la paire avant est celle du fronton, réponds « fronton » pour elle.'),
      );
    }
    return { playfieldMode: 'surround', lockbarPair, notices };
  }
  return { playfieldMode: 'stereo', notices };
}

// ---------------------------------------------------------------------------
// Clés de VPinballX.ini

export const VPX_AUDIO_KEYS: Record<AudioRole, string> = {
  backglass: 'SoundDeviceBG',
  playfield: 'SoundDevice',
};

/** Toutes les clés audio gérées, dans [Player]. */
export const VPX_AUDIO_OWNED_KEYS = [VPX_AUDIO_KEYS.backglass, VPX_AUDIO_KEYS.playfield, 'Sound3D'];

export interface VpxAudioPlan {
  /** Sortie observée pour chaque rôle retrouvé. */
  assignments: Partial<Record<AudioRole, ObservedAudioOutput>>;
  settings: VpxSetting[];
  /** Clés gérées laissées telles quelles faute de sortie retrouvée (« Section.Clé »). */
  untouched: string[];
  findings: SyncFinding[];
}

/**
 * Clés audio pour les sorties réellement actives : le nom courant de chaque
 * sortie, et Sound3D selon le mixage choisi. Un rôle sans sortie laisse la clé
 * vide (VPX prend alors la sortie par défaut) ; une sortie introuvable laisse la
 * clé telle quelle et le signale.
 */
export function vpxAudioSettings(audio: CabinetAudio, observed: ObservedAudioOutput[], frontRear = false): VpxAudioPlan {
  const match = matchAudioOutputs(audio.outputs, observed);
  const assignments: VpxAudioPlan['assignments'] = {};
  const settings: VpxSetting[] = [];
  const untouched: string[] = [];
  const findings: SyncFinding[] = [];
  const put = (key: string, value: string) => settings.push({ section: 'Player', key, value });

  for (const role of AUDIO_ROLES) {
    const key = VPX_AUDIO_KEYS[role.id];
    const id = audio.roles[role.id];
    if (!id) {
      put(key, '');
      continue;
    }
    const output = match.matched.get(id);
    const saved = audio.outputs.find((o) => o.endpointId === id);
    if (!output) {
      untouched.push(`Player.${key}`);
      findings.push({
        severity: 'warning',
        message: saved?.screen
          ? t('{role} : la sortie « {name} » est introuvable. Son écran est-il allumé, sur la bonne entrée ? VPX jouera ce son sur la sortie par défaut de Windows.', { role: role.label, name: saved.label })
          : t('{role} : la sortie « {name} » est introuvable. Est-elle branchée ? VPX jouera ce son sur la sortie par défaut de Windows.', { role: role.label, name: saved?.label ?? id }),
      });
      continue;
    }
    assignments[role.id] = output;
    put(key, output.friendlyName);
    if (match.approximate.includes(id)) {
      findings.push({
        severity: 'info',
        message: t('{role} : sortie « {name} » retrouvée par son écran (le pilote l’a recréée).', { role: role.label, name: output.friendlyName }),
      });
    }
    // VPX garde la dernière sortie qui porte ce nom : deux homonymes sont indiscernables pour lui.
    const sameName = observed.filter((o) => o.friendlyName === output.friendlyName);
    if (sameName.length > 1) {
      findings.push({
        severity: 'warning',
        message: t('{role} : {n} sorties s’appellent « {name} ». VPX prendra la dernière de sa liste, peut-être pas la bonne : renomme l’une d’elles dans le panneau Son de Windows (Propriétés), puis relance l’assistant.', { role: role.label, n: sameName.length, name: output.friendlyName }),
      });
    }
  }

  const playfield = assignments.playfield;
  if (playfield || !audio.roles.playfield) {
    const channels = playfield?.channels ?? 0;
    const sound3D = vpxSound3D(audio, channels, frontRear);
    put('Sound3D', String(sound3D));
    const needed = channelsNeeded(sound3D);
    const muted = playfield ? unplacedSoundsProblem(audio, channels, playfield.friendlyName, frontRear) : undefined;
    if (muted) {
      findings.push({ severity: 'warning', message: muted });
    } else if (audio.playfieldMode === 'frontrear' && !frontRear) {
      // VPX officiel ou autre VPX : Sound3D 6 et 7 y rendraient le plateau muet (vpxSound3D).
      findings.push({
        severity: 'info',
        message: t('Son du plateau : l’avant-arrière demande le VPX de Cyber Pinball. Avec ce VPX, les bruits du plateau restent en stéréo.'),
      });
    } else if (playfield && audio.playfieldMode === 'ssf' && channels >= 6 && channels < 8) {
      // SoundPlayer.cpp de VPX 10.8.1 : le SSF en 5.1 joue le plateau en stéréo sur la paire arrière.
      findings.push({
        severity: 'info',
        message: t('Son du plateau : SSF en 5.1 sur « {name} ». VPX joue le plateau en stéréo sur la paire arrière : parfait pour deux exciters ; pour quatre, règle la carte en 7.1 (Panneau de configuration > Son > Configurer).', { name: playfield.friendlyName }),
      });
    } else if (playfield && channels > 0 && channels < needed) {
      findings.push({
        severity: 'warning',
        message: t('Son du plateau : mixage {mode}, mais « {name} » est réglée en {channels} dans Windows. VPX retombera en stéréo : règle-la en {needed} (Panneau de configuration > Son > Configurer).', {
          mode: PLAYFIELD_MODE_LABELS[audio.playfieldMode],
          name: playfield.friendlyName,
          channels: channelsLabel(channels),
          needed: needed === 8 ? '7.1' : t('5.1 ou 7.1'),
        }),
      });
    }
  } else {
    untouched.push('Player.Sound3D');
  }

  return { assignments, settings, untouched, findings };
}
