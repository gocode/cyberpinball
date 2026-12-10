// Jeux de Feraswheel (10/12/2026) : des jeux Unity faits pour les boutons d'un pincab, publiés gratuitement sur
// feraswheel.itch.io. Deux choses n'ont rien de commun avec les autres jeux du catalogue :
//
// 1. Le téléchargement. itch.io ne donne pas de lien fixe : la page de téléchargement d'un fichier rend, sans
//    compte, une adresse signée qui ne vaut qu'une minute (même chemin que le bouton « Download » de la
//    page). Elle est demandée juste avant le téléchargement ; le fichier reçu n'est installé que s'il a la
//    taille et l'empreinte SHA-256 figées au catalogue, comme pour tout jeu. Rien n'est hébergé par Cyber Pinball.
//
// 2. Les réglages. Ces jeux demandent au premier lancement leurs boutons et leurs écrans, puis les gardent
//    dans Controls.txt (écrit dans le dossier PARENT de celui du jeu, relevé le 10/12/2026 dans son code) et
//    dans le registre de l'utilisateur (PlayerPrefs d'Unity, HKCU\Software\<société>\<produit>). Cyber Pinball
//    écrit ces deux réglages avant chaque lancement : boutons d'origine, écran de réglage sauté, crédits
//    donnés (aucun bouton « pièce » sur une borne). Rien n'est écrit dans le dossier du jeu lui-même.

import { spawnSync } from 'node:child_process';
import * as path from 'node:path';
import { writeFileAtomic } from './atomicwrite';
import { t } from './i18n';

/** Un fichier d'une page itch.io : sa page (`<slug>` sur le site de l'auteur) et l'identifiant du fichier. */
export interface ItchFile {
  /** Adresse de la page du jeu, sans « https:// » : « feraswheel.itch.io/vpstacktower ». */
  page: string;
  upload: number;
}

export interface ItchOptions {
  fetch?: typeof fetch;
  signal?: AbortSignal;
}

const ITCH_HOST = /^[a-z0-9-]+\.itch\.io$/;
const ITCH_SLUG = /^[a-z0-9-]+$/;

/** « Une page d'itch.io a changé » : le message est celui que le joueur voit. */
export class ItchError extends Error {}

function cookiesOf(response: Response): string[] {
  const list = (response.headers as Headers & { getSetCookie?: () => string[] }).getSetCookie?.() ?? [];
  return list.map((c) => c.split(';')[0] ?? '').filter(Boolean);
}

/**
 * L'adresse signée, valable environ une minute, d'un fichier public. Le jeton CSRF et le cookie de la page
 * du jeu sont repris tels quels, comme le fait le navigateur. Toute réponse inattendue (page changée, fichier
 * retiré, jeu devenu payant) lève une ItchError claire : le jeu n'est alors pas installé.
 */
export async function itchSignedUrl(file: ItchFile, opts: ItchOptions = {}): Promise<string> {
  const [host, slug, ...rest] = file.page.split('/');
  if (!host || !slug || rest.length || !ITCH_HOST.test(host) || !ITCH_SLUG.test(slug)) throw new ItchError(t('Adresse de jeu itch.io non reconnue.'));
  const get = opts.fetch ?? fetch;
  const changed = () => new ItchError(t('La page de téléchargement d’itch.io a changé : ce jeu ne peut pas être téléchargé pour le moment.'));
  const signal = opts.signal;
  const base = `https://${host}/${slug}`;
  const page = await get(base, { ...(signal ? { signal } : {}) });
  if (!page.ok) throw new ItchError(t('itch.io ne répond pas (code {code}).', { code: page.status }));
  const csrf = /name="csrf_token"\s+value="([^"]+)"/.exec(await page.text())?.[1];
  if (!csrf) throw changed();
  const reply = await get(`${base}/file/${Math.trunc(file.upload)}?source=view_game&as_props=1`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', cookie: cookiesOf(page).join('; ') },
    body: `csrf_token=${encodeURIComponent(csrf)}`,
    ...(signal ? { signal } : {}),
  });
  if (!reply.ok) throw new ItchError(t('itch.io refuse le téléchargement (code {code}).', { code: reply.status }));
  let url: unknown;
  try {
    url = ((await reply.json()) as { url?: unknown }).url;
  } catch {
    throw changed();
  }
  if (typeof url !== 'string' || !/^https:\/\//.test(url)) throw changed();
  return url;
}

// ---------------------------------------------------------------------------
// Les touches lues par ces jeux

/** Boutons d'origine d'un jeu de Feraswheel, relevés dans son code : nom Unity (KeyCode) de chaque touche. */
const UNITY_BUTTONS = ['flipperL', 'flipperR', 'magL', 'magR', 'launchBall', 'extraBall', 'fire', 'credit', 'start', 'quit', 'settings'] as const;
type UnityButton = (typeof UNITY_BUTTONS)[number];

/**
 * Touches envoyées par Cyber Pinball (codes de touche du navigateur, comme jeux-commandes). Les flippers sont
 * les flèches du front-end, Start est Entrée (Valider), Launch est Espace et les MagnaSave les flèches
 * haut et bas : ce sont les touches de `controls` de chaque jeu (un test le garde). « Pièce », « quitter » et
 * « réglages » reçoivent des touches que Cyber Pinball n'envoie jamais : Exit tenu ferme le jeu, et un
 * quitter ou un réglage lancé par mégarde ferait perdre la partie.
 */
export const FERASWHEEL_KEYS: Readonly<Record<UnityButton, string>> = {
  flipperL: 'ArrowLeft',
  flipperR: 'ArrowRight',
  magL: 'ArrowDown',
  magR: 'ArrowUp',
  launchBall: 'Space',
  extraBall: 'KeyZ',
  fire: 'KeyX',
  credit: 'F13',
  start: 'Enter',
  quit: 'F15',
  settings: 'F14',
};

const UNITY_NAMED: Readonly<Record<string, string>> = {
  ArrowLeft: 'LeftArrow',
  ArrowRight: 'RightArrow',
  ArrowUp: 'UpArrow',
  ArrowDown: 'DownArrow',
  Enter: 'Return',
  Space: 'Space',
  Escape: 'Escape',
  ShiftLeft: 'LeftShift',
  ShiftRight: 'RightShift',
  ControlLeft: 'LeftControl',
  ControlRight: 'RightControl',
  AltLeft: 'LeftAlt',
  AltRight: 'RightAlt',
  Tab: 'Tab',
  Backspace: 'Backspace',
};

/** Nom Unity (UnityEngine.KeyCode) d'un code de touche du navigateur ; undefined : touche inconnue. */
export function unityKeyName(code: string): string | undefined {
  const named = UNITY_NAMED[code];
  if (named) return named;
  const letter = /^Key([A-Z])$/.exec(code);
  if (letter) return letter[1];
  const digit = /^Digit([0-9])$/.exec(code);
  if (digit) return `Alpha${digit[1]}`;
  if (/^F([1-9]|1[0-5])$/.test(code)) return code;
  return undefined;
}

/**
 * Controls.txt : 11 touches, puis les numéros d'écran du terrain, du fond de table (backglass) et du DMD
 * (1 = écran principal), puis le son des pièces. Format relevé dans le code du jeu : 18 lignes jointes par un
 * saut de ligne ; une touche inconnue d'Unity ramènerait le jeu à son écran de réglage.
 */
export function feraswheelControlsText(screens: { playfield: number; backglass: number; dmd: number } = { playfield: 1, backglass: 2, dmd: 3 }): string {
  const names = UNITY_BUTTONS.map((b) => {
    const name = unityKeyName(FERASWHEEL_KEYS[b]);
    if (!name) throw new Error(`touche sans nom Unity : ${FERASWHEEL_KEYS[b]}`); // i18n-ignore : erreur de programmation
    return name;
  });
  return [
    '----------Cabinet Buttons----------',
    ...names,
    '----------Screen Displays----------',
    String(screens.playfield),
    String(screens.backglass),
    String(screens.dmd),
    '----------Other Settings----------',
    'False',
  ].join('\n');
}

// ---------------------------------------------------------------------------
// PlayerPrefs d'Unity (registre de l'utilisateur)

/** Nom d'une valeur PlayerPrefs dans le registre Windows : la clé, « _h » et son empreinte (djb2, ou exclusif). */
export function unityPrefName(key: string): string {
  let h = 5381;
  for (const byte of Buffer.from(key, 'utf8')) h = (Math.imul(h, 33) ^ byte) >>> 0;
  return `${key}_h${h}`;
}

/** Société et produit du jeu (fichier app.info d'Unity) : ils nomment la clé de registre. */
export interface UnityIdentity {
  company: string;
  product: string;
}

export const unityRegistryKey = (id: UnityIdentity): string => `HKCU\\Software\\${id.company}\\${id.product}`; // i18n-ignore : clé de registre

/** Ce que Cyber Pinball règle avant chaque lancement : DisplaySettingsPage à 0 saute la page de réglages d'écran, Credits donne les parties. */
export const FERASWHEEL_PREFS: Readonly<Record<string, number>> = { DisplaySettingsPage: 0, Credits: 99 };

export interface RegistryDeps {
  /** Écrit un entier (REG_DWORD) dans HKCU. */
  setInt(key: string, name: string, value: number): void;
  /** Retire la clé du jeu. */
  deleteKey(key: string): void;
}

function reg(args: string[]): void {
  const run = spawnSync('reg.exe', args, { windowsHide: true, stdio: 'ignore', timeout: 10_000 });
  if (run.error || run.status !== 0) throw new Error(`reg.exe ${args[0]} : ${run.error?.message ?? `code ${run.status}`}`); // i18n-ignore : journal
}

export const SYSTEM_REGISTRY: RegistryDeps = {
  setInt: (key, name, value) => reg(['add', key, '/v', name, '/t', 'REG_DWORD', '/d', String(value), '/f']),
  deleteKey: (key) => reg(['delete', key, '/f']),
};

export interface UnityGame {
  id: string;
  unity: UnityIdentity;
}

/** Dossier qui reçoit Controls.txt : le PARENT du dossier du jeu, donc le dossier d'installation (jeu imbriqué). */
export function feraswheelControlsPath(installDir: string): string {
  return path.join(installDir, 'Controls.txt');
}

/** Pose Controls.txt et les réglages du registre. Un échec n'empêche pas le lancement : le jeu montre alors son écran de réglage. */
export function prepareFeraswheelGame(game: UnityGame, installDir: string, deps: RegistryDeps = SYSTEM_REGISTRY): string[] {
  const problems: string[] = [];
  try {
    writeFileAtomic(feraswheelControlsPath(installDir), feraswheelControlsText());
  } catch (error) {
    problems.push((error as Error).message);
  }
  const key = unityRegistryKey(game.unity);
  for (const [name, value] of Object.entries(FERASWHEEL_PREFS)) {
    try {
      deps.setInt(key, unityPrefName(name), value);
    } catch (error) {
      problems.push((error as Error).message);
    }
  }
  return problems;
}

/** Retire les réglages d'un jeu désinstallé. Une clé absente n'est pas une erreur. */
export function forgetFeraswheelGame(game: UnityGame, deps: RegistryDeps = SYSTEM_REGISTRY): void {
  try {
    deps.deleteKey(unityRegistryKey(game.unity));
  } catch {
    // Jamais lancé : rien à retirer.
  }
}
