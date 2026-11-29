// Substituts COM (DllHost.exe) laissés par une partie de VPX.
//
// VPX 10.8.1 est en 64 bits ; un contrôleur COM 32 bits (VPinSPA.dll des tables Stern Spike, un
// VPinMAME ou un B2S 32 bits) ne peut pas se charger dans son processus. Windows le fait alors tourner
// dans un substitut, « C:\Windows\SysWOW64\DllHost.exe /Processid:{CLSID} », qui ne meurt pas avec VPX.
// Constaté sur une borne réelle le 29/11/2026 : après une partie de Ghostbusters LE, le DllHost de
// VPinSPA continuait l'émulation (2,3 cœurs, son de la table qui reste après la sortie), et chaque
// partie suivante se raccrochait à lui puis restait figée au chargement (délai de 90 s).
//
// Après une partie, aucun substitut d'un contrôleur de table n'a plus de client légitime : il est arrêté,
// reconnu à la classe qu'il héberge (jamais à son seul nom, DllHost sert à tout Windows).

/** Contrôleurs que les scripts de table créent et qu'un substitut peut héberger. */
export const GAME_COM_PROGIDS: readonly string[] = ['VPinSPA.Controller', 'VPinMAME.Controller', 'B2S.Server', 'UltraDMD.DMDObject', 'FlexDMD.FlexDMD', 'PinUpPlayer.PinDisplay'];

/** Classe hébergée par un substitut COM, en majuscules avec ses accolades ; undefined pour tout autre processus. */
export function surrogateClsid(commandLine: string): string | undefined {
  const m = /(?:^|[\\/"\s])dllhost\.exe"?\s+\/processid:(\{[0-9a-f-]{36}\})/i.exec(commandLine);
  return m?.[1]?.toUpperCase();
}

/** Processus à arrêter : les substituts COM qui hébergent l'une des classes données. */
export function surrogatesToStop(processes: readonly { pid: number; commandLine: string | undefined }[], clsids: readonly string[]): { pid: number; clsid: string }[] {
  const wanted = new Set(clsids.map((c) => c.toUpperCase()));
  const out: { pid: number; clsid: string }[] = [];
  for (const p of processes) {
    const clsid = p.commandLine ? surrogateClsid(p.commandLine) : undefined;
    if (clsid && wanted.has(clsid)) out.push({ pid: p.pid, clsid });
  }
  return out;
}
