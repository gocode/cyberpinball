// i18n-ignore-file : lignes du journal de la partie (Cyber Pup), aucune n'est montrée dans l'interface.
// Cyber Pup : le lecteur de PuP-Packs de Cyber Pinball pour les tables Future Pinball. Il répond à la place de
// PinUP Player quand celui-ci manque ou est trop ancien pour le pack (une table PinEvent V2 exige PinUP Player 2.0 :
// GetVersion lu par son script, 200 au moins une fois les points ôtés ; sinon « Pinup Player version is incorrect »
// et le pack est coupé, PinCab, 19/12/2026). Il joue le pack avec le plugin PuP de VPX, déjà installé avec VPX.
// Logique pure ici : qui joue le pack, avec quels écrans, et ce que Cyber Pup a dit de la partie ; le lancement est
// dans app/src/cyberpup-launch.ts, le programme natif dans packages/cyberpup.

import type { FpPackState } from './fp-pupack';
import type { Rect } from './model';

/** Choix du joueur (ou d'un essai) : `auto` laisse décider, les deux autres imposent le lecteur. */
export type CyberPupMode = 'auto' | 'cyberpup' | 'pinup';

/** Qui joue le PuP-Pack de la table pendant la partie. */
export type FpPupPlayer =
  /** Aucun pack prêt pour la table : rien à jouer (le pack manque, est désactivé ou n'a pas la version exigée). */
  | { player: 'none' }
  /** PinUP Player de la machine, qui convient au pack. */
  | { player: 'pinup'; pupVideos: string }
  /** Cyber Pup, faute de PinUP Player (`no-pinup`), parce qu'il est trop ancien pour le pack (`driver-missing`) ou à la demande. */
  | { player: 'cyberpup'; pack: string; why: 'no-pinup' | 'driver-missing' | 'forced' }
  /** Il faudrait Cyber Pup, mais il ne peut pas tourner ici : la table se joue sans les écrans de son pack. */
  | { player: 'unavailable'; pack: string; problem: 'exe' | 'plugin' };

export interface FpPupInput {
  /** État du pack, calculé avec le PinUP Player de la machine (fpPackState(folder, facts, { pupVideos })). */
  state: FpPackState;
  /** PUPVideos de PinUP Player ; undefined : PinUP Player n'est pas installé. */
  pupVideos: string | undefined;
  /** Programme de Cyber Pup (natif\cyberpup\cyberpup.exe) ; undefined : absent de cette version. */
  exe: string | undefined;
  /** Dossier du plugin PuP de VPX (plugins\pup avec plugin-pup64.dll) ; undefined : VPX ou son plugin manque. */
  plugin: string | undefined;
  mode?: CyberPupMode;
}

/** Lecteur du pack : PinUP Player quand il convient, sinon Cyber Pup ; `mode` impose l'un des deux. */
export function fpPupPlayer(input: FpPupInput): FpPupPlayer {
  const { state, pupVideos } = input;
  const mode = input.mode ?? 'auto';
  const pack = state.kind === 'ready' || state.kind === 'driver-missing' ? state.name : undefined;
  if (!pack) return { player: 'none' };
  const pinupFits = state.kind === 'ready' && pupVideos !== undefined;
  if (mode === 'pinup' || (mode === 'auto' && pinupFits)) return pupVideos !== undefined && state.kind === 'ready' ? { player: 'pinup', pupVideos } : { player: 'none' };
  const why = mode === 'cyberpup' ? 'forced' : state.kind === 'driver-missing' ? 'driver-missing' : 'no-pinup';
  if (!input.exe) return { player: 'unavailable', pack, problem: 'exe' };
  if (!input.plugin) return { player: 'unavailable', pack, problem: 'plugin' };
  return { player: 'cyberpup', pack, why };
}

/** Mode lu dans CYBERPINBALL_FP_PUP (auto, cyberpup, pinup) ; toute autre valeur : auto. */
export function cyberPupModeOf(value: string | undefined): CyberPupMode {
  const v = value?.trim().toLowerCase();
  return v === 'cyberpup' || v === 'pinup' ? v : 'auto';
}

/** Rôles des écrans de Cyber Pinball et nom que Cyber Pup leur donne (--ecran <nom>=x,y,l,h). */
const SCREEN_NAMES = [
  ['backglass', 'fronton'],
  ['dmd', 'dmd'],
  ['topper', 'topper'],
] as const;

export type CyberPupRole = (typeof SCREEN_NAMES)[number][0];

/**
 * Arguments --ecran d'après la disposition du joueur : un écran par rôle qu'il a (fronton, DMD, topper), à sa place
 * et à sa taille. Un rôle sans écran n'est pas donné : Cyber Pup n'ouvre pas de fenêtre pour lui.
 */
export function cyberPupScreenArgs(roleRect: (role: CyberPupRole) => Rect | undefined): string[] {
  const out: string[] = [];
  for (const [role, name] of SCREEN_NAMES) {
    const r = roleRect(role);
    if (!r || r.width <= 0 || r.height <= 0) continue;
    out.push('--ecran', `${name}=${Math.round(r.x)},${Math.round(r.y)},${Math.round(r.width)},${Math.round(r.height)}`);
  }
  return out;
}

/** Arguments complets de cyberpup.exe pour une partie. */
/** `record` : fichier où chaque appel de la table est écrit (une ligne JSON), que le banc de Cyber Pup sait rejouer. */
export function cyberPupArgs(opts: { plugin: string; table: string; journal: string; screens: string[]; record?: string; offscreen?: boolean; muted?: boolean }): string[] {
  return ['--plugin', opts.plugin, '--table', opts.table, '--journal', opts.journal, ...opts.screens, ...(opts.record ? ['--enregistrer', opts.record] : []), ...(opts.offscreen ? ['--hors-ecran'] : []), ...(opts.muted ? ['--muet'] : [])];
}

/** Ce que Cyber Pup écrit sur sa sortie, une ligne JSON par événement. */
export type CyberPupEvent =
  | { evt: 'pret'; version?: string; pid?: number; com?: string; nom?: string; ecrans?: string[]; son?: string }
  | { evt: 'objet'; n?: number }
  | { evt: 'ecran'; role: string; titre?: string; largeur?: number; hauteur?: number }
  | { evt: 'non_pris_en_charge'; fonction: string; message?: string }
  | { evt: 'erreur'; message: string; fonction?: string }
  | { evt: 'fin'; images?: number; objets?: number; appels?: number; ecrans?: Record<string, { allumes?: number; total?: number; ouvert?: boolean; rendus?: number }>; son?: { echantillons?: number; flux?: number }; reponse?: { max_ms?: number; lentes?: number; boucle_max_ms?: number }; non_pris_en_charge?: Record<string, number> }
  | { evt: string; [key: string]: unknown };

/** Un événement lu sur une ligne de sortie ; undefined : ligne qui n'en est pas un (texte, JSON abîmé). */
export function parseCyberPupEvent(line: string): CyberPupEvent | undefined {
  const s = line.trim();
  if (!s.startsWith('{')) return undefined;
  try {
    const e = JSON.parse(s) as unknown;
    return e && typeof e === 'object' && typeof (e as { evt?: unknown }).evt === 'string' ? (e as CyberPupEvent) : undefined;
  } catch {
    return undefined;
  }
}

/** Lignes de journal pour un événement (une partie se relit au journal) ; vide : rien à dire. */
export function describeCyberPupEvent(e: CyberPupEvent): string[] {
  switch (e.evt) {
    case 'pret': {
      const p = e as Extract<CyberPupEvent, { evt: 'pret' }>;
      return [`Cyber Pup ${p.version ?? '?'} prêt (processus ${p.pid ?? '?'}, ${p.nom ?? 'PinUpPlayer.PinDisplay'} : ${p.com ?? '?'} ; écrans ${p.ecrans?.join(', ') || 'aucun'} ; son ${p.son ?? '?'}).`];
    }
    case 'objet':
      return ['Cyber Pup : la table a ouvert le lecteur de PuP-Pack.'];
    case 'ecran': {
      const p = e as Extract<CyberPupEvent, { evt: 'ecran' }>;
      return [`Cyber Pup : écran ${p.role} ouvert (${p.largeur ?? '?'} × ${p.hauteur ?? '?'}).`];
    }
    case 'non_pris_en_charge': {
      const p = e as Extract<CyberPupEvent, { evt: 'non_pris_en_charge' }>;
      return [`Cyber Pup : ${p.fonction} n'est pas pris en charge${p.message ? ` (${p.message})` : ''} ; la partie continue.`];
    }
    case 'erreur': {
      const p = e as Extract<CyberPupEvent, { evt: 'erreur' }>;
      return [`Cyber Pup : erreur${p.fonction ? ` dans ${p.fonction}` : ''} : ${p.message}.`];
    }
    case 'fin':
      return [describeCyberPupEnd(e as Extract<CyberPupEvent, { evt: 'fin' }>)];
    default:
      return [];
  }
}

/** Bilan de la partie : écrans dessinés, son, appels non pris en charge. */
export function describeCyberPupEnd(fin: Extract<CyberPupEvent, { evt: 'fin' }>): string {
  const screens = Object.entries(fin.ecrans ?? {}).map(([role, s]) => `${role} ${s.ouvert ? `ouvert, ${s.rendus ?? 0} images` : 'jamais dessiné'}`);
  const sound = fin.son?.echantillons ? `son joué (${fin.son.flux ?? 0} flux)` : 'aucun son';
  const missing = Object.entries(fin.non_pris_en_charge ?? {}).map(([k, n]) => `${k} × ${n}`);
  // Future Pinball attend chaque réponse, sa physique comprise : une réponse lente fait saccader la bille.
  const r = fin.reponse;
  const answer = r ? ` ; réponse à la table : ${r.max_ms ?? 0} ms au plus, ${r.lentes ?? 0} au-delà de 4 ms, fil principal occupé ${r.boucle_max_ms ?? 0} ms au plus` : '';
  return `Cyber Pup : fin de partie, ${fin.appels ?? 0} appels de la table ; ${screens.join(', ') || 'aucun écran'} ; ${sound}${answer}${missing.length ? ` ; non pris en charge : ${missing.join(', ')}` : ''}.`;
}

/** Pourquoi Cyber Pup joue le pack, pour le journal. */
export function describeFpPupPlayer(p: FpPupPlayer): string | undefined {
  switch (p.player) {
    case 'cyberpup':
      return `PuP-Pack "${p.pack}" joué par Cyber Pup (${p.why === 'no-pinup' ? 'PinUP Player absent' : p.why === 'driver-missing' ? 'PinUP Player trop ancien pour ce pack' : 'demandé'}).`;
    case 'unavailable':
      return `PuP-Pack "${p.pack}" : Cyber Pup devrait le jouer, mais ${p.problem === 'exe' ? 'il manque à cette version de Cyber Pinball' : 'le plugin PuP de VPX manque (réinstalle VPX depuis Cyber Pinball)'} ; la table se joue sans les écrans de son pack.`;
    default:
      return undefined;
  }
}
