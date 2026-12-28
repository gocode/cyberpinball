// DMD réel : [Plugin.DMDUtil] de VPinballX.ini, tel que VPX le lira, face à ce que le serveur du DMD attend.
//
// Quand dmdserver tient le DMD, VPX doit lui envoyer ses images (DMDServer = 1, 127.0.0.1, port 6789) et
// ne rien ouvrir lui-même (PIN2DMD = 0 : PIN2DMD_ONLY_THROUGH_SERVER). Une valeur changée à la main
// (rapport d'un joueur de décembre 2026 : « DMDServerAddr = <IP>& », DMDServer = 0, PIN2DMD = 1) laisse
// le DMD noir, ou fait planter VPX sur chaque table à DMD (libserum, 0xe06d7363, « A buggy plugin has
// put VPX in an invalid state ») sans que rien ne le dise au joueur. Ces constats disent la conséquence.

import { t } from './i18n';
import { IniDocument } from './ini';
import { DMDSERVER_ADDR, DMDSERVER_PORT, PIN2DMD_ONLY_THROUGH_SERVER, vpxDmdServerSettings } from './dmdserver';
import { iniBool, type VpxSetting } from './vpx';

const SECTION = 'Plugin.DMDUtil';

/** Une adresse IPv4 (quatre nombres de 0 à 255) ou un nom d'hôte valide (lettres, chiffres, tirets, points). */
export function dmdServerAddrValid(addr: string): boolean {
  const a = addr.trim();
  if (!a || a !== addr || a.length > 253) return false;
  const labels = a.split('.');
  if (labels.length === 4 && labels.every((l) => /^\d+$/.test(l))) return labels.every((l) => l.length <= 3 && Number(l) <= 255);
  if (!labels.every((l) => /^[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/.test(l))) return false;
  // Un « nom » tout en chiffres (1.2.3) n'est ni une adresse ni un nom.
  return !/^\d+$/.test(labels[labels.length - 1]!);
}

/** Le serveur du DMD n'écoute que la borne : ces adresses y mènent. */
function loopback(addr: string): boolean {
  return /^127(\.\d{1,3}){3}$/.test(addr) || addr.toLowerCase() === 'localhost';
}

export interface DmdUtilFault {
  key: 'Enable' | 'DMDServer' | 'DMDServerAddr' | 'DMDServerPort' | 'PIN2DMD';
  /** Valeur lue dans VPinballX.ini. */
  current: string;
  /** Valeur que Cyber Pinball y met pour le DMD réel. */
  expected: string;
  /** VPX plantera (adresse impossible) : jamais gardé ; sinon le DMD reste noir. */
  blocking: boolean;
  /** La conséquence, en clair. */
  message: string;
}

/**
 * Les valeurs de [Plugin.DMDUtil] qui empêchent VPX de joindre le serveur du DMD. Une clé absente ou vide n'est pas
 * un défaut : la synchronisation l'écrit. serverDriven : le serveur du DMD tient le DMD de cette partie.
 */
export function dmdUtilFaults(ini: IniDocument | string, serverDriven: boolean, vpxPin2dmd = false): DmdUtilFault[] {
  if (!serverDriven) return [];
  const doc = typeof ini === 'string' ? IniDocument.parse(ini) : ini;
  const faults: DmdUtilFault[] = [];
  const raw = (key: string) => doc.get(SECTION, key)?.trim() || undefined;
  const add = (key: DmdUtilFault['key'], current: string, expected: string, blocking: boolean, message: string) =>
    faults.push({ key, current, expected, blocking, message });

  const enable = raw('Enable');
  if (enable !== undefined && iniBool(enable) === false) {
    add('Enable', enable, '1', false, t('[Plugin.DMDUtil] Enable = {value} : VPX n’ouvre aucun DMD pendant les parties, le DMD réel restera noir.', { value: enable }));
  }
  const server = raw('DMDServer');
  if (server !== undefined && iniBool(server) === false) {
    add('DMDServer', server, '1', false, t('[Plugin.DMDUtil] DMDServer = {value} : VPX n’envoie pas ses images au serveur du DMD, le DMD réel restera noir pendant les parties.', { value: server }));
  }
  const addr = raw('DMDServerAddr');
  if (addr !== undefined) {
    if (!dmdServerAddrValid(addr)) {
      add(
        'DMDServerAddr',
        addr,
        DMDSERVER_ADDR,
        true,
        t('[Plugin.DMDUtil] DMDServerAddr = {value} n’est ni une adresse IPv4 ni un nom d’hôte valide : VPX plantera au lancement de chaque table à DMD (« A buggy plugin has put VPX in an invalid state »).', { value: addr }),
      );
    } else if (!loopback(addr)) {
      add('DMDServerAddr', addr, DMDSERVER_ADDR, false, t('[Plugin.DMDUtil] DMDServerAddr = {value} : le serveur du DMD n’écoute que la borne ({expected}), VPX ne l’atteindra pas et le DMD réel restera noir.', { value: addr, expected: DMDSERVER_ADDR }));
    }
  }
  const port = raw('DMDServerPort');
  if (port !== undefined && Number(port) !== DMDSERVER_PORT) {
    add('DMDServerPort', port, String(DMDSERVER_PORT), false, t('[Plugin.DMDUtil] DMDServerPort = {value} : le serveur du DMD écoute le port {expected}, VPX ne l’atteindra pas et le DMD réel restera noir.', { value: port, expected: DMDSERVER_PORT }));
  }
  const pin2dmd = raw('PIN2DMD');
  // VPX 10.9 (vpxPin2dmd) : avec DMDServer = 1 il n'ouvre aucun afficheur, un PIN2DMD = 1 est sans effet.
  if (PIN2DMD_ONLY_THROUGH_SERVER && !vpxPin2dmd && pin2dmd !== undefined && iniBool(pin2dmd) === true) {
    add('PIN2DMD', pin2dmd, '0', false, t('[Plugin.DMDUtil] PIN2DMD = {value} : le module DMD de cette version de VPX ne sait pas piloter un PIN2DMD, seul le serveur du DMD le fait ; le DMD réel restera noir.', { value: pin2dmd }));
  }
  return faults;
}

/** Les valeurs de Cyber Pinball pour les clés en défaut (vpxDmdServerSettings). */
export function dmdUtilRestore(faults: readonly DmdUtilFault[]): VpxSetting[] {
  const keys = new Set<string>(faults.map((f) => f.key));
  return vpxDmdServerSettings().filter((s) => s.section === SECTION && keys.has(s.key));
}

/** Une adresse impossible est à remettre même si le joueur voulait la garder : elle fait planter VPX. */
export function dmdUtilBlocking(faults: readonly DmdUtilFault[]): DmdUtilFault[] {
  return faults.filter((f) => f.blocking);
}

/** Les phrases des constats, suivies de l'action qui les répare. */
export function dmdUtilFaultLines(faults: readonly DmdUtilFault[]): string[] {
  if (!faults.length) return [];
  return [...faults.map((f) => f.message), t('Les valeurs de Cyber Pinball pour le DMD réel : DMDServer = 1, DMDServerAddr = {addr}, DMDServerPort = {port}, PIN2DMD = 0.', { addr: DMDSERVER_ADDR, port: DMDSERVER_PORT })];
}

/** L'identifiant mémorisé par la synchronisation pour une clé de [Plugin.DMDUtil] (ownedId, sync.ts). */
export function dmdUtilOwnedId(key: string): string {
  return `${SECTION}.${key}`;
}

/**
 * Écran « modifié à la main » : « garder mes valeurs » vaut pour tout sauf une adresse impossible, qui fait planter VPX.
 * forcedIds : les clés à remettre quand même ; keepable : les modifications que le joueur peut garder.
 */
export function dmdUtilKeepSplit<E extends { section: string; key: string }>(edits: readonly E[], faults: readonly DmdUtilFault[]): { keepable: E[]; forcedIds: string[] } {
  const blocking = new Set(dmdUtilBlocking(faults).map((f) => dmdUtilOwnedId(f.key)));
  const forced = edits.filter((e) => blocking.has(`${e.section}.${e.key}`));
  return { keepable: edits.filter((e) => !forced.includes(e)), forcedIds: forced.map((e) => `${e.section}.${e.key}`) };
}

/** Le texte de l'écran : les constats, et ce que « Valider » fera d'une adresse impossible. */
export function dmdUtilManualLines(faults: readonly DmdUtilFault[]): string[] {
  if (!faults.length) return [];
  const lines = dmdUtilFaultLines(faults);
  if (dmdUtilBlocking(faults).length) lines.push(t('Une adresse impossible n’est pas gardée : Valider la remet à {addr}, les autres valeurs sont gardées.', { addr: DMDSERVER_ADDR }));
  return lines;
}
