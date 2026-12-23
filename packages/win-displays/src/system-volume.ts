// Volume des sorties audio de Windows, par Core Audio (IMMDeviceEnumerator, IAudioEndpointVolume) :
// le réglage que règle la barre des tâches, pour tout ce qui joue sur la sortie (VPX, PinMAME, PuP,
// B2S, le menu). Les boutons de volume de la borne le lisent et l'écrivent (packages/core/src/
// cabinetvolume.ts, app/src/cabinet-volume.ts).
//
// Les interfaces COM sont appelées par leur table de méthodes (koffi.call), indices de
// mmdeviceapi.h et endpointvolume.h. Chaque appel ouvre et relâche ses objets : un appui de bouton
// de temps en temps, rien à garder ouvert.

import * as koffi from 'koffi';

/** Une sortie audio : identifiant de point de terminaison (IMMDevice::GetId), niveau de 0 à 1, coupée ou non. */
export interface EndpointVolume {
  id: string;
  level: number;
  muted: boolean;
  /** Gain en décibels (GetMasterVolumeLevel, 0 = plein) : lu en plus du niveau, seulement par readEndpointVolumes ; absent si le pilote ne le donne pas. */
  db?: number;
}

/**
 * Quelles sorties lire : `configured` (celles qu'on nomme, sinon la sortie par défaut) ou `all` : celles
 * qu'on nomme, la sortie par défaut de Windows (où jouent Edge, les applications, le système) et toute
 * sortie active où un programme joue en ce moment (une application peut avoir sa sortie propre).
 */
export type EndpointScope = 'configured' | 'all';

const CLSCTX_ALL = 0x17;
const COINIT_APARTMENTTHREADED = 0x2;
const E_RENDER = 0;
const E_CONSOLE = 0;
const CLSID_MMDEVICE_ENUMERATOR = 'BCDE0395-E52F-467C-8E3D-C4579291692E';
const IID_IMMDEVICE_ENUMERATOR = 'A95664D2-9614-4F35-A746-DE8DB63617E6';
const IID_IAUDIO_ENDPOINT_VOLUME = '5CDF2C82-841E-4546-9722-0CF74078229A';
const IID_IAUDIO_SESSION_MANAGER2 = '77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F';
const IID_IAUDIO_SESSION_CONTROL2 = 'BFB7FF88-7239-4FC9-8FA2-07C950BE9C6D';
const IID_ISIMPLE_AUDIO_VOLUME = '87CE5498-68D6-44E5-9215-6DA47EF883D8';
const DEVICE_STATE_ACTIVE = 1;
/** AudioSessionStateActive : le programme joue. */
const SESSION_ACTIVE = 1;

// Indices dans la table de méthodes (IUnknown : 0 QueryInterface, 1 AddRef, 2 Release).
const QUERY_INTERFACE = 0;
const RELEASE = 2;
const SESSION2_GET_PROCESS_ID = 14;
const SIMPLE_VOLUME_SET_MASTER = 3;
const ENUM_ENUM_ENDPOINTS = 3;
const ENUM_GET_DEFAULT = 4;
const COLLECTION_GET_COUNT = 3;
const COLLECTION_ITEM = 4;
const MANAGER2_GET_SESSION_ENUMERATOR = 5;
const SESSION_ENUM_GET_COUNT = 3;
const SESSION_ENUM_GET_SESSION = 4;
const SESSION_GET_STATE = 3;
const ENUM_GET_DEVICE = 5;
const DEVICE_ACTIVATE = 3;
const DEVICE_GET_ID = 5;
const VOLUME_GET_CHANNEL_COUNT = 5;
const VOLUME_SET_SCALAR = 7;
const VOLUME_GET_LEVEL_DB = 8;
const VOLUME_GET_SCALAR = 9;
const VOLUME_SET_CHANNEL_SCALAR = 11;
const VOLUME_GET_CHANNEL_SCALAR = 13;
const VOLUME_SET_MUTE = 14;
const VOLUME_GET_MUTE = 15;

interface Api {
  CoInitializeEx: (reserved: null, flags: number) => number;
  CoCreateInstance: (clsid: unknown, outer: null, ctx: number, iid: unknown, out: unknown[]) => number;
  CoTaskMemFree: (p: unknown) => void;
  proto: {
    release: koffi.TypeObject;
    getDefault: koffi.TypeObject;
    getDevice: koffi.TypeObject;
    enumEndpoints: koffi.TypeObject;
    getCount: koffi.TypeObject;
    item: koffi.TypeObject;
    getSessionEnumerator: koffi.TypeObject;
    getSession: koffi.TypeObject;
    getState: koffi.TypeObject;
    activate: koffi.TypeObject;
    getId: koffi.TypeObject;
    queryInterface: koffi.TypeObject;
    getProcessId: koffi.TypeObject;
    setMaster: koffi.TypeObject;
    getLevelDb: koffi.TypeObject;
    getScalar: koffi.TypeObject;
    channelCount: koffi.TypeObject;
    getChannelScalar: koffi.TypeObject;
    setChannelScalar: koffi.TypeObject;
    setScalar: koffi.TypeObject;
    getMute: koffi.TypeObject;
    setMute: koffi.TypeObject;
  };
}

let api: Api | undefined;

function loadApi(): Api {
  if (api) return api;
  const ole32 = koffi.load('ole32.dll');
  koffi.struct('CP_GUID', { d1: 'uint32_t', d2: 'uint16_t', d3: 'uint16_t', d4: koffi.array('uint8_t', 8) });
  api = {
    CoInitializeEx: ole32.func('int32_t __stdcall CoInitializeEx(void *reserved, uint32_t flags)'),
    CoCreateInstance: ole32.func('int32_t __stdcall CoCreateInstance(CP_GUID *clsid, void *outer, uint32_t ctx, CP_GUID *iid, _Out_ void **out)'),
    CoTaskMemFree: ole32.func('void __stdcall CoTaskMemFree(void *p)'),
    proto: {
      release: koffi.proto('uint32_t __stdcall CP_Release(void *self)'),
      getDefault: koffi.proto('int32_t __stdcall CP_GetDefaultAudioEndpoint(void *self, int flow, int role, _Out_ void **device)'),
      getDevice: koffi.proto('int32_t __stdcall CP_GetDevice(void *self, str16 id, _Out_ void **device)'),
      enumEndpoints: koffi.proto('int32_t __stdcall CP_EnumAudioEndpoints(void *self, int flow, uint32_t mask, _Out_ void **collection)'),
      getCount: koffi.proto('int32_t __stdcall CP_GetCount(void *self, _Out_ uint32_t *count)'),
      item: koffi.proto('int32_t __stdcall CP_Item(void *self, uint32_t index, _Out_ void **device)'),
      getSessionEnumerator: koffi.proto('int32_t __stdcall CP_GetSessionEnumerator(void *self, _Out_ void **sessions)'),
      getSession: koffi.proto('int32_t __stdcall CP_GetSession(void *self, int index, _Out_ void **session)'),
      getState: koffi.proto('int32_t __stdcall CP_GetState(void *self, _Out_ int *state)'),
      activate: koffi.proto('int32_t __stdcall CP_Activate(void *self, CP_GUID *iid, uint32_t ctx, void *params, _Out_ void **out)'),
      getId: koffi.proto('int32_t __stdcall CP_GetId(void *self, _Out_ void **id)'),
      queryInterface: koffi.proto('int32_t __stdcall CP_QueryInterface(void *self, CP_GUID *iid, _Out_ void **out)'),
      getProcessId: koffi.proto('int32_t __stdcall CP_GetProcessId(void *self, _Out_ uint32_t *pid)'),
      setMaster: koffi.proto('int32_t __stdcall CP_SetMasterVolume(void *self, float level, void *context)'),
      getLevelDb: koffi.proto('int32_t __stdcall CP_GetMasterVolumeLevel(void *self, _Out_ float *db)'),
      getScalar: koffi.proto('int32_t __stdcall CP_GetMasterVolumeLevelScalar(void *self, _Out_ float *level)'),
      channelCount: koffi.proto('int32_t __stdcall CP_GetChannelCount(void *self, _Out_ uint32_t *count)'),
      getChannelScalar: koffi.proto('int32_t __stdcall CP_GetChannelVolumeLevelScalar(void *self, uint32_t channel, _Out_ float *level)'),
      setChannelScalar: koffi.proto('int32_t __stdcall CP_SetChannelVolumeLevelScalar(void *self, uint32_t channel, float level, void *context)'),
      setScalar: koffi.proto('int32_t __stdcall CP_SetMasterVolumeLevelScalar(void *self, float level, void *context)'),
      getMute: koffi.proto('int32_t __stdcall CP_GetMute(void *self, _Out_ int *muted)'),
      setMute: koffi.proto('int32_t __stdcall CP_SetMute(void *self, int muted, void *context)'),
    },
  };
  // Déjà initialisé par Electron sur ce fil (S_FALSE, RPC_E_CHANGED_MODE) : rien à refaire.
  api.CoInitializeEx(null, COINIT_APARTMENTTHREADED);
  return api;
}

function guid(text: string) {
  const h = text.replace(/-/g, '');
  return { d1: parseInt(h.slice(0, 8), 16), d2: parseInt(h.slice(8, 12), 16), d3: parseInt(h.slice(12, 16), 16), d4: Array.from({ length: 8 }, (_, i) => parseInt(h.slice(16 + i * 2, 18 + i * 2), 16)) };
}

/** Appelle la méthode `index` de l'objet COM `self`. */
function call(self: unknown, index: number, proto: koffi.TypeObject, ...args: unknown[]): number {
  const table = koffi.decode(self, 'void *');
  const fn = koffi.decode(table, index * koffi.sizeof('void *'), 'void *');
  return koffi.call(fn, proto, self, ...args) as number;
}

function check(hr: number, what: string): void {
  if (hr < 0) throw new Error(`${what} : HRESULT 0x${(hr >>> 0).toString(16)}`); // i18n-ignore : erreur technique
}

/** Ouvre l'énumérateur, et le rend relâché après `use`, même en cas d'erreur. */
function withEnumerator<T>(use: (w: Api, enumerator: unknown) => T): T {
  if (process.platform !== 'win32') throw new Error('Core Audio : Windows seulement'); // i18n-ignore : erreur technique
  const w = loadApi();
  const out: unknown[] = [null];
  check(w.CoCreateInstance(guid(CLSID_MMDEVICE_ENUMERATOR), null, CLSCTX_ALL, guid(IID_IMMDEVICE_ENUMERATOR), out), 'CoCreateInstance(MMDeviceEnumerator)');
  try {
    return use(w, out[0]);
  } finally {
    call(out[0], RELEASE, w.proto.release);
  }
}

/** L'identifiant (IMMDevice::GetId) d'une sortie. */
function deviceId(w: Api, dev: unknown): string {
  const text: unknown[] = [null];
  check(call(dev, DEVICE_GET_ID, w.proto.getId, text), 'IMMDevice::GetId');
  const id = koffi.decode(text[0], 'char16_t', -1) as string;
  w.CoTaskMemFree(text[0]);
  return id;
}

/** La sortie `id` (sans identifiant : la sortie par défaut), son identifiant et son réglage ; undefined si elle n'est pas active. */
function withVolume<T>(w: Api, enumerator: unknown, id: string | undefined, use: (volume: unknown, id: string) => T): T | undefined {
  const dev: unknown[] = [null];
  const hr = id ? call(enumerator, ENUM_GET_DEVICE, w.proto.getDevice, id, dev) : call(enumerator, ENUM_GET_DEFAULT, w.proto.getDefault, E_RENDER, E_CONSOLE, dev);
  if (hr < 0 || !dev[0]) return undefined;
  try {
    const endpoint = id ?? deviceId(w, dev[0]);
    const vol: unknown[] = [null];
    // Sortie débranchée ou désactivée : Activate échoue, elle est passée.
    if (call(dev[0], DEVICE_ACTIVATE, w.proto.activate, guid(IID_IAUDIO_ENDPOINT_VOLUME), CLSCTX_ALL, null, vol) < 0 || !vol[0]) return undefined;
    try {
      return use(vol[0], endpoint);
    } finally {
      call(vol[0], RELEASE, w.proto.release);
    }
  } finally {
    call(dev[0], RELEASE, w.proto.release);
  }
}

/** Un programme joue-t-il sur cette sortie ? Une erreur de lecture des sessions compte pour « non ». */
function isPlaying(w: Api, dev: unknown): boolean {
  const manager: unknown[] = [null];
  if (call(dev, DEVICE_ACTIVATE, w.proto.activate, guid(IID_IAUDIO_SESSION_MANAGER2), CLSCTX_ALL, null, manager) < 0 || !manager[0]) return false;
  try {
    const list: unknown[] = [null];
    if (call(manager[0], MANAGER2_GET_SESSION_ENUMERATOR, w.proto.getSessionEnumerator, list) < 0 || !list[0]) return false;
    try {
      const count = [0];
      if (call(list[0], SESSION_ENUM_GET_COUNT, w.proto.getCount, count) < 0) return false;
      for (let i = 0; i < count[0]!; i++) {
        const session: unknown[] = [null];
        if (call(list[0], SESSION_ENUM_GET_SESSION, w.proto.getSession, i, session) < 0 || !session[0]) continue;
        try {
          const state = [0];
          if (call(session[0], SESSION_GET_STATE, w.proto.getState, state) >= 0 && state[0] === SESSION_ACTIVE) return true;
        } finally {
          call(session[0], RELEASE, w.proto.release);
        }
      }
      return false;
    } finally {
      call(list[0], RELEASE, w.proto.release);
    }
  } finally {
    call(manager[0], RELEASE, w.proto.release);
  }
}

/** Identifiants des sorties actives où un programme joue en ce moment (Edge, une application, le jeu…). */
function playingIds(w: Api, enumerator: unknown): string[] {
  const collection: unknown[] = [null];
  if (call(enumerator, ENUM_ENUM_ENDPOINTS, w.proto.enumEndpoints, E_RENDER, DEVICE_STATE_ACTIVE, collection) < 0 || !collection[0]) return [];
  try {
    const count = [0];
    if (call(collection[0], COLLECTION_GET_COUNT, w.proto.getCount, count) < 0) return [];
    const ids: string[] = [];
    for (let i = 0; i < count[0]!; i++) {
      const dev: unknown[] = [null];
      if (call(collection[0], COLLECTION_ITEM, w.proto.item, i, dev) < 0 || !dev[0]) continue;
      try {
        if (isPlaying(w, dev[0])) ids.push(deviceId(w, dev[0]));
      } finally {
        call(dev[0], RELEASE, w.proto.release);
      }
    }
    return ids;
  } finally {
    call(collection[0], RELEASE, w.proto.release);
  }
}

/** Sorties où un programme joue en ce moment (vide si Windows ne le dit pas). */
export function playingEndpoints(): string[] {
  return withEnumerator((w, enumerator) => playingIds(w, enumerator));
}

/**
 * Réglage des sorties `ids` (identifiants IMMDevice::GetId), dans cet ordre, celles qui sont
 * actives ; sans identifiant (ou aucune active), la sortie par défaut de Windows. Avec `all`, la
 * sortie par défaut et les sorties où un programme joue suivent, sans doublon : ce que règle le
 * volume doit être ce qu'on entend, pas seulement les sorties de la configuration.
 */
export function readEndpointVolumes(ids: readonly string[] = [], scope: EndpointScope = 'configured'): EndpointVolume[] {
  return withEnumerator((w, enumerator) => {
    const read = (id: string | undefined) =>
      withVolume(w, enumerator, id, (vol, endpoint) => {
        const level = [0];
        const muted = [0];
        check(call(vol, VOLUME_GET_SCALAR, w.proto.getScalar, level), 'GetMasterVolumeLevelScalar');
        check(call(vol, VOLUME_GET_MUTE, w.proto.getMute, muted), 'GetMute');
        const out: EndpointVolume = { id: endpoint, level: level[0]!, muted: muted[0] !== 0 };
        // Le gain en dB sert à comparer deux sorties (la courbe niveau -> dB diffère d'un pilote à l'autre) ; un pilote qui ne le donne pas n'empêche pas la lecture.
        const db = [0];
        try {
          if (call(vol, VOLUME_GET_LEVEL_DB, w.proto.getLevelDb, db) >= 0 && Number.isFinite(db[0])) out.db = db[0]!;
        } catch {
          /* niveau seul */
        }
        return out;
      });
    const found = ids.map(read).filter((v): v is EndpointVolume => Boolean(v));
    if (scope === 'configured') {
      if (found.length) return found;
      const fallback = read(undefined);
      return fallback ? [fallback] : [];
    }
    for (const id of [undefined, ...playingIds(w, enumerator)]) {
      const v = read(id);
      if (v && !found.some((f) => f.id === v.id)) found.push(v);
    }
    return found;
  });
}

/** Niveau (0 à 1) de chaque canal de la sortie (IAudioEndpointVolume::GetChannelVolumeLevelScalar) ; undefined si la sortie n'est pas active. */
export function readEndpointChannelVolumes(id: string): number[] | undefined {
  return withEnumerator((w, enumerator) =>
    withVolume(w, enumerator, id, (vol) => {
      const count = [0];
      check(call(vol, VOLUME_GET_CHANNEL_COUNT, w.proto.channelCount, count), 'GetChannelCount');
      const levels: number[] = [];
      for (let i = 0; i < count[0]!; i++) {
        const level = [0];
        check(call(vol, VOLUME_GET_CHANNEL_SCALAR, w.proto.getChannelScalar, i, level), 'GetChannelVolumeLevelScalar');
        levels.push(level[0]!);
      }
      return levels;
    }),
  );
}

/** Règle le niveau (0 à 1) d'un canal de la sortie ; faux si la sortie n'est pas active. */
export function writeEndpointChannelVolume(id: string, channel: number, level: number): boolean {
  return Boolean(
    withEnumerator((w, enumerator) =>
      withVolume(w, enumerator, id, (vol) => {
        check(call(vol, VOLUME_SET_CHANNEL_SCALAR, w.proto.setChannelScalar, channel, Math.min(1, Math.max(0, level)), null), 'SetChannelVolumeLevelScalar');
        return true;
      }),
    ),
  );
}

/** Résultat de la vérification du volume par canal d'une sortie. */
export interface ChannelVolumeProbe {
  works: boolean;
  channels: number;
  /** Pourquoi non (pour le journal). */
  reason?: string;
}

/**
 * Le pilote respecte-t-il le volume par canal ? Écrit un autre niveau sur le premier canal, relit, et vérifie que le
 * premier canal l'a pris sans que le deuxième bouge (certains pilotes ignorent les canaux ou les lient au volume
 * général) ; le niveau d'origine est toujours rétabli.
 */
export function probeEndpointChannelVolume(id: string): ChannelVolumeProbe {
  let before: number[] | undefined;
  try {
    before = readEndpointChannelVolumes(id);
    if (!before) return { works: false, channels: 0, reason: 'sortie inactive' }; // i18n-ignore : journal
    if (before.length < 2) return { works: false, channels: before.length, reason: 'moins de deux canaux' }; // i18n-ignore : journal
    const target = before[0]! > 0.5 ? before[0]! - 0.2 : before[0]! + 0.2;
    writeEndpointChannelVolume(id, 0, target);
    const after = readEndpointChannelVolumes(id);
    const works = Boolean(after && Math.abs(after[0]! - target) < 0.02 && Math.abs(after[1]! - before[1]!) < 0.02);
    return works ? { works, channels: before.length } : { works, channels: before.length, reason: 'le pilote ignore ou lie les canaux' }; // i18n-ignore : journal
  } catch (error) {
    return { works: false, channels: before?.length ?? 0, reason: (error as Error).message };
  } finally {
    if (before) {
      try {
        writeEndpointChannelVolume(id, 0, before[0]!);
      } catch {
        // rien de plus à faire
      }
    }
  }
}

const CLSID_POLICY_CONFIG = '870AF99C-171D-4F9E-AF0D-E63DF40C2BC9';
const IID_POLICY_CONFIG = 'F8679F50-850A-41CF-9C72-430F290290C8';
/** IPolicyConfig (interface non documentée, celle que règle « Définir comme périphérique par défaut ») : SetDefaultEndpoint. */
const POLICY_SET_DEFAULT_ENDPOINT = 13;
const E_MULTIMEDIA = 1;
let setDefaultProto: koffi.TypeObject | undefined;

/**
 * Fait de la sortie `id` (IMMDevice::GetId) la sortie par défaut de Windows, pour la console et le multimédia
 * (les rôles où jouent les jeux), comme le fait le panneau Son. Rend faux si Windows refuse (sortie absente,
 * interface indisponible) : rien n'est alors changé. Pour les jeux qui n'ont aucun choix de sortie
 * (Pinball FX, Future Pinball) : l'appelant remet l'ancienne sortie à la fin de la partie.
 */
export function setDefaultEndpoint(id: string): boolean {
  if (process.platform !== 'win32') return false;
  try {
    const w = loadApi();
    setDefaultProto ??= koffi.proto('int32_t __stdcall CP_SetDefaultEndpoint(void *self, str16 id, int role)');
    const out: unknown[] = [null];
    if (w.CoCreateInstance(guid(CLSID_POLICY_CONFIG), null, CLSCTX_ALL, guid(IID_POLICY_CONFIG), out) < 0 || !out[0]) return false;
    try {
      const results = [E_CONSOLE, E_MULTIMEDIA].map((role) => call(out[0], POLICY_SET_DEFAULT_ENDPOINT, setDefaultProto!, id, role));
      return results.every((hr) => hr >= 0);
    } finally {
      call(out[0], RELEASE, w.proto.release);
    }
  } catch {
    return false;
  }
}

/** Règle chaque sortie (niveau, son coupé) ; rend celles qui l'ont été. */
export function writeEndpointVolumes(volumes: readonly EndpointVolume[]): EndpointVolume[] {
  return withEnumerator((w, enumerator) =>
    volumes
      .map((v) =>
        withVolume(w, enumerator, v.id, (vol) => {
          check(call(vol, VOLUME_SET_SCALAR, w.proto.setScalar, Math.min(1, Math.max(0, v.level)), null), 'SetMasterVolumeLevelScalar');
          check(call(vol, VOLUME_SET_MUTE, w.proto.setMute, v.muted ? 1 : 0, null), 'SetMute');
          return v;
        }),
      )
      .filter((v): v is EndpointVolume => Boolean(v)),
  );
}

/**
 * Appelle `use` pour chaque session audio du processus `pid` sur la sortie `endpointId` (IAudioSessionManager2) ;
 * rend le nombre de sessions visitées : 0 si le processus ne joue pas (encore) sur cette sortie. La session est relâchée après `use`.
 */
function forProcessSessions(pid: number, endpointId: string, use: (w: Api, session: unknown) => void): number {
  return withEnumerator((w, enumerator) => {
    const dev: unknown[] = [null];
    if (call(enumerator, ENUM_GET_DEVICE, w.proto.getDevice, endpointId, dev) < 0 || !dev[0]) return 0;
    try {
      const manager: unknown[] = [null];
      if (call(dev[0], DEVICE_ACTIVATE, w.proto.activate, guid(IID_IAUDIO_SESSION_MANAGER2), CLSCTX_ALL, null, manager) < 0 || !manager[0]) return 0;
      try {
        const list: unknown[] = [null];
        if (call(manager[0], MANAGER2_GET_SESSION_ENUMERATOR, w.proto.getSessionEnumerator, list) < 0 || !list[0]) return 0;
        try {
          const count = [0];
          if (call(list[0], SESSION_ENUM_GET_COUNT, w.proto.getCount, count) < 0) return 0;
          let visited = 0;
          for (let i = 0; i < count[0]!; i++) {
            const session: unknown[] = [null];
            if (call(list[0], SESSION_ENUM_GET_SESSION, w.proto.getSession, i, session) < 0 || !session[0]) continue;
            try {
              const control2: unknown[] = [null];
              if (call(session[0], QUERY_INTERFACE, w.proto.queryInterface, guid(IID_IAUDIO_SESSION_CONTROL2), control2) < 0 || !control2[0]) continue;
              let owner = -1;
              try {
                const id = [0];
                if (call(control2[0], SESSION2_GET_PROCESS_ID, w.proto.getProcessId, id) >= 0) owner = id[0]!;
              } finally {
                call(control2[0], RELEASE, w.proto.release);
              }
              if (owner !== pid) continue;
              use(w, session[0]);
              visited++;
            } finally {
              call(session[0], RELEASE, w.proto.release);
            }
          }
          return visited;
        } finally {
          call(list[0], RELEASE, w.proto.release);
        }
      } finally {
        call(manager[0], RELEASE, w.proto.release);
      }
    } finally {
      call(dev[0], RELEASE, w.proto.release);
    }
  });
}

/**
 * Règle le volume des sessions audio du processus `pid` sur la sortie `endpointId` (IAudioSessionManager2,
 * ISimpleAudioVolume : le curseur de ce programme dans le mélangeur de Windows, comme PinVol), `level` de 0 à 1,
 * sans toucher au volume de la sortie ni des autres programmes. Rend le nombre de sessions réglées : 0 si le
 * processus ne joue pas (encore) sur cette sortie.
 */
export function setProcessSessionVolume(pid: number, endpointId: string, level: number): number {
  let set = 0;
  forProcessSessions(pid, endpointId, (w, session) => {
    const simple: unknown[] = [null];
    if (call(session, QUERY_INTERFACE, w.proto.queryInterface, guid(IID_ISIMPLE_AUDIO_VOLUME), simple) < 0 || !simple[0]) return;
    try {
      check(call(simple[0], SIMPLE_VOLUME_SET_MASTER, w.proto.setMaster, Math.min(1, Math.max(0, level)), null), 'ISimpleAudioVolume::SetMasterVolume');
      set++;
    } finally {
      call(simple[0], RELEASE, w.proto.release);
    }
  });
  return set;
}

const IID_ICHANNEL_AUDIO_VOLUME = '1C158861-B533-4B30-B1CF-E853E51C59B8';
/** IChannelAudioVolume : 3 GetChannelCount, 4 SetChannelVolume, 6 GetChannelVolume (IUnknown 0 à 2). */
const CHANNEL_GET_COUNT = 3;
const CHANNEL_SET_VOLUME = 4;
const CHANNEL_GET_VOLUME = 6;
let channelProtos: { count: koffi.TypeObject; set: koffi.TypeObject; get: koffi.TypeObject } | undefined;

function channelApi() {
  channelProtos ??= {
    count: koffi.proto('int32_t __stdcall CP_GetChannelCount(void *self, _Out_ uint32_t *count)'),
    set: koffi.proto('int32_t __stdcall CP_SetChannelVolume(void *self, uint32_t index, float level, void *context)'),
    get: koffi.proto('int32_t __stdcall CP_GetChannelVolume(void *self, uint32_t index, _Out_ float *level)'),
  };
  return channelProtos;
}

/** Ouvre IChannelAudioVolume sur une session, relâché après `use` ; rien si la session ne l'offre pas. */
function withChannelVolume(w: Api, session: unknown, use: (channel: unknown, count: number) => void): void {
  const channel: unknown[] = [null];
  if (call(session, QUERY_INTERFACE, w.proto.queryInterface, guid(IID_ICHANNEL_AUDIO_VOLUME), channel) < 0 || !channel[0]) return;
  try {
    const count = [0];
    if (call(channel[0], CHANNEL_GET_COUNT, channelApi().count, count) < 0) return;
    use(channel[0], count[0]!);
  } finally {
    call(channel[0], RELEASE, w.proto.release);
  }
}

/**
 * Niveau (0 à 1) de chaque canal de la session audio du processus sur la sortie (IChannelAudioVolume : le volume
 * par canal d'un programme, distinct du curseur général de ISimpleAudioVolume) ; undefined si le processus ne joue
 * pas encore sur cette sortie. Sert à remettre les canaux comme on les a trouvés.
 */
export function readProcessChannelVolumes(pid: number, endpointId: string): number[] | undefined {
  let levels: number[] | undefined;
  forProcessSessions(pid, endpointId, (w, session) => {
    if (levels) return;
    withChannelVolume(w, session, (channel, count) => {
      const read: number[] = [];
      for (let i = 0; i < count; i++) {
        const level = [0];
        read.push(call(channel, CHANNEL_GET_VOLUME, channelApi().get, i, level) >= 0 ? level[0]! : 1);
      }
      levels = read;
    });
  });
  return levels;
}

/**
 * Règle le niveau (0 à 1) de canaux de la session audio du processus sur la sortie : `levels` associe le rang d'un canal
 * dans le flux à son niveau ; un rang que la session n'a pas est passé. Rend le nombre de sessions réglées (0 : le
 * processus ne joue pas encore sur cette sortie). Sans toucher au curseur général, ni au volume de la sortie.
 */
export function setProcessChannelVolumes(pid: number, endpointId: string, levels: ReadonlyMap<number, number>): number {
  let set = 0;
  forProcessSessions(pid, endpointId, (w, session) => {
    withChannelVolume(w, session, (channel, count) => {
      for (const [index, level] of levels) {
        if (index < 0 || index >= count) continue;
        check(call(channel, CHANNEL_SET_VOLUME, channelApi().set, index, Math.min(1, Math.max(0, level)), null), 'IChannelAudioVolume::SetChannelVolume');
      }
      set++;
    });
  });
  return set;
}

const IID_IAUDIO_METER_INFORMATION = 'C02216F6-8C67-4B5B-9D00-D008E73E0064';
/** IAudioMeterInformation : 3 GetPeakValue (IUnknown 0 à 2). */
const METER_GET_PEAK_VALUE = 3;
let peakProto: koffi.TypeObject | undefined;

/** Une session audio (un programme qui joue ou a joué sur la sortie) : son processus, son état, son niveau crête. */
export interface AudioSessionSnapshot {
  /** Processus propriétaire ; 0 pour les sons du système. */
  pid: number;
  /** AudioSessionState : `active` (le programme joue), `inactive`, `expired`. */
  state: 'active' | 'inactive' | 'expired';
  /** Niveau crête de la session, de 0 à 1, à l'instant de la lecture. */
  peak: number;
}

/** Une sortie audio active : son niveau crête mesuré par Windows (ce qui sort vraiment) et ses sessions. */
export interface AudioEndpointSnapshot {
  id: string;
  peak: number;
  sessions: AudioSessionSnapshot[];
}

function readPeak(w: Api, meter: unknown): number {
  peakProto ??= koffi.proto('int32_t __stdcall CP_GetPeakValue(void *self, _Out_ float *peak)');
  const peak = [0];
  return call(meter, METER_GET_PEAK_VALUE, peakProto, peak) >= 0 ? peak[0]! : 0;
}

/**
 * Photo en lecture seule de ce qui joue sur chaque sortie active : niveau crête de la sortie et, par
 * session, processus, état et niveau (IAudioMeterInformation, IAudioSessionManager2). Sert à voir un son
 * resté coincé dans Windows après la fermeture forcée d'un jeu : une session `active` dont le processus
 * n'existe plus. Ne règle rien.
 */
export function audioSnapshot(): AudioEndpointSnapshot[] {
  return withEnumerator((w, enumerator) => {
    const collection: unknown[] = [null];
    if (call(enumerator, ENUM_ENUM_ENDPOINTS, w.proto.enumEndpoints, E_RENDER, DEVICE_STATE_ACTIVE, collection) < 0 || !collection[0]) return [];
    try {
      const count = [0];
      if (call(collection[0], COLLECTION_GET_COUNT, w.proto.getCount, count) < 0) return [];
      const endpoints: AudioEndpointSnapshot[] = [];
      for (let i = 0; i < count[0]!; i++) {
        const dev: unknown[] = [null];
        if (call(collection[0], COLLECTION_ITEM, w.proto.item, i, dev) < 0 || !dev[0]) continue;
        try {
          endpoints.push({ id: deviceId(w, dev[0]), peak: devicePeak(w, dev[0]), sessions: deviceSessions(w, dev[0]) });
        } catch {
          // Une sortie illisible n'empêche pas de lire les autres.
        } finally {
          call(dev[0], RELEASE, w.proto.release);
        }
      }
      return endpoints;
    } finally {
      call(collection[0], RELEASE, w.proto.release);
    }
  });
}

function devicePeak(w: Api, dev: unknown): number {
  const meter: unknown[] = [null];
  if (call(dev, DEVICE_ACTIVATE, w.proto.activate, guid(IID_IAUDIO_METER_INFORMATION), CLSCTX_ALL, null, meter) < 0 || !meter[0]) return 0;
  try {
    return readPeak(w, meter[0]);
  } finally {
    call(meter[0], RELEASE, w.proto.release);
  }
}

function deviceSessions(w: Api, dev: unknown): AudioSessionSnapshot[] {
  const manager: unknown[] = [null];
  if (call(dev, DEVICE_ACTIVATE, w.proto.activate, guid(IID_IAUDIO_SESSION_MANAGER2), CLSCTX_ALL, null, manager) < 0 || !manager[0]) return [];
  try {
    const list: unknown[] = [null];
    if (call(manager[0], MANAGER2_GET_SESSION_ENUMERATOR, w.proto.getSessionEnumerator, list) < 0 || !list[0]) return [];
    try {
      const count = [0];
      if (call(list[0], SESSION_ENUM_GET_COUNT, w.proto.getCount, count) < 0) return [];
      const sessions: AudioSessionSnapshot[] = [];
      for (let i = 0; i < count[0]!; i++) {
        const session: unknown[] = [null];
        if (call(list[0], SESSION_ENUM_GET_SESSION, w.proto.getSession, i, session) < 0 || !session[0]) continue;
        try {
          const state = [0];
          if (call(session[0], SESSION_GET_STATE, w.proto.getState, state) < 0) continue;
          let pid = 0;
          const control2: unknown[] = [null];
          if (call(session[0], QUERY_INTERFACE, w.proto.queryInterface, guid(IID_IAUDIO_SESSION_CONTROL2), control2) >= 0 && control2[0]) {
            try {
              const id = [0];
              if (call(control2[0], SESSION2_GET_PROCESS_ID, w.proto.getProcessId, id) >= 0) pid = id[0]!;
            } finally {
              call(control2[0], RELEASE, w.proto.release);
            }
          }
          let peak = 0;
          const meter: unknown[] = [null];
          if (call(session[0], QUERY_INTERFACE, w.proto.queryInterface, guid(IID_IAUDIO_METER_INFORMATION), meter) >= 0 && meter[0]) {
            try {
              peak = readPeak(w, meter[0]);
            } finally {
              call(meter[0], RELEASE, w.proto.release);
            }
          }
          sessions.push({ pid, state: state[0] === SESSION_ACTIVE ? 'active' : state[0] === 2 ? 'expired' : 'inactive', peak });
        } finally {
          call(session[0], RELEASE, w.proto.release);
        }
      }
      return sessions;
    } finally {
      call(list[0], RELEASE, w.proto.release);
    }
  } finally {
    call(manager[0], RELEASE, w.proto.release);
  }
}

const IID_IAUDIO_CLIENT = '1CB9AD4C-DBFA-4C32-B178-C2F568A703B2';
const CLIENT_INITIALIZE = 3;
const CLIENT_GET_MIX_FORMAT = 8;
const AUDCLNT_SHAREMODE_SHARED = 0;
let clientInitProto: koffi.TypeObject | undefined;
let mixFormatProto: koffi.TypeObject | undefined;

/**
 * Essaie d'ouvrir un flux partagé sur la sortie `id` (IAudioClient::Initialize, sans le démarrer, aussitôt
 * relâché) : 0 quand elle accepte un son, sinon le HRESULT de Windows (0x8889000A : tenue en exclusif par un
 * programme ; 0x88890004 : invalidée, en train de changer). Le son de Chromium se replie sur la sortie par
 * défaut quand sa sortie refuse de s'ouvrir, et y reste : on demande d'abord à Windows. Ne lève jamais :
 * undefined si la sortie est introuvable ou Core Audio illisible.
 */
export function probeSharedOutput(id: string): number | undefined {
  if (process.platform !== 'win32') return undefined;
  try {
    return withEnumerator((w, enumerator) => {
      clientInitProto ??= koffi.proto('int32_t __stdcall CP_Initialize(void *self, int mode, uint32_t flags, int64_t duration, int64_t period, void *format, void *session)');
      mixFormatProto ??= koffi.proto('int32_t __stdcall CP_GetMixFormat(void *self, _Out_ void **format)');
      const dev: unknown[] = [null];
      if (call(enumerator, ENUM_GET_DEVICE, w.proto.getDevice, id, dev) < 0 || !dev[0]) return undefined;
      try {
        const client: unknown[] = [null];
        const activated = call(dev[0], DEVICE_ACTIVATE, w.proto.activate, guid(IID_IAUDIO_CLIENT), CLSCTX_ALL, null, client);
        if (activated < 0 || !client[0]) return activated < 0 ? activated : undefined;
        try {
          const format: unknown[] = [null];
          const mixed = call(client[0], CLIENT_GET_MIX_FORMAT, mixFormatProto, format);
          if (mixed < 0 || !format[0]) return mixed < 0 ? mixed : undefined;
          try {
            // 100 ms de tampon (en centaines de nanosecondes), comme une ouverture ordinaire en mode partagé.
            return call(client[0], CLIENT_INITIALIZE, clientInitProto, AUDCLNT_SHAREMODE_SHARED, 0, 1_000_000, 0, format[0], null);
          } finally {
            w.CoTaskMemFree(format[0]);
          }
        } finally {
          call(client[0], RELEASE, w.proto.release);
        }
      } finally {
        call(dev[0], RELEASE, w.proto.release);
      }
    });
  } catch {
    return undefined;
  }
}
