// Liste des sorties DirectSound (DirectSoundEnumerateW, dsound.dll), dans l'ordre où Windows les donne. VPX 10.7 et
// 10.6 désignent leurs sorties du son par leur numéro dans cette liste (0 : le périphérique audio principal), et ce
// numéro change quand Windows réordonne ses sorties. Lecture seule.

import * as koffi from 'koffi';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type NativeFn = (...args: any[]) => any;

let enumerate: NativeFn | undefined;

/**
 * Les descriptions des sorties DirectSound, dans l'ordre de l'énumération (la première est le périphérique audio
 * principal). Undefined hors Windows ou si dsound.dll ne répond pas. Ne lève jamais.
 */
export function directSoundDevices(): string[] | undefined {
  if (process.platform !== 'win32') return undefined;
  try {
    if (!enumerate) {
      const lib = koffi.load('dsound.dll');
      koffi.proto('int __stdcall CP_DSEnumCallback(void *guid, str16 description, str16 module, void *context)');
      enumerate = lib.func('int32_t __stdcall DirectSoundEnumerateW(CP_DSEnumCallback *callback, void *context)');
    }
    const names: string[] = [];
    // Rappel synchrone : koffi le prend tel quel pendant l'appel, sans enregistrement.
    const status = enumerate((_guid: unknown, description: string | null) => {
      names.push(description ?? '');
      return 1;
    }, null) as number;
    return status === 0 ? names : undefined;
  } catch {
    return undefined;
  }
}
