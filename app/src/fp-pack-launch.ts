// PuP-Pack d'une table Future Pinball, au lancement : le pack rangé dans le dossier de la table est publié à
// PinUP Player (jonction de PUPVideos vers lui) avant que la table ne demande son pack. Le cœur
// (packages/core/src/fp-pupack.ts) décide et exécute ; ici, seulement où PinUP Player est installé (son objet COM
// dans le registre) et ce qui est dit au journal. PinUP Player est facultatif : sans lui, rien n'est fait.

import { fpPackState, fpPackText, publishFpPack, pupVideosOfServer, readFpPackFacts } from '@cyberpinball/core';
import { hklmValue } from '@cyberpinball/win-displays';

/** Serveur COM de PinUpPlayer.PinDisplay (32 bits : la vue WOW6432Node de HKLM\SOFTWARE\Classes). */
const PINUP_SERVER_KEY = 'SOFTWARE\\Classes\\WOW6432Node\\CLSID\\{88919FAC-00B2-4AA8-B1C7-52AD65C476D3}\\LocalServer32'; // i18n-ignore : clé du registre

/** PUPVideos de PinUP Player, tel que Windows le lance pour une table ; undefined : PinUP Player n'est pas installé. */
export function pinupPupVideos(read: (key: string, name: string) => unknown = (key, name) => hklmValue(key, name)): string | undefined {
  try {
    const command = read(PINUP_SERVER_KEY, '');
    return pupVideosOfServer(typeof command === 'string' ? command : undefined);
  } catch {
    return undefined;
  }
}

/**
 * Publie à PinUP Player le pack de la table (dossier `folder`, fichier `file`), s'il y en a un d'actif ; chaque geste
 * est écrit au journal. Une erreur n'empêche jamais la partie : la table se joue alors sans les vidéos de son pack.
 */
export function publishFpTablePack(file: string, folder: string, log: (line: string) => void, root: string | undefined = pinupPupVideos()): void {
  try {
    const facts = readFpPackFacts(file);
    const done = publishFpPack(folder, facts, root);
    if (done.state.kind === 'none' || done.state.kind === 'unknown') return;
    log(`PuP-Pack : ${fpPackText(done.state).text}.`); // i18n-ignore : journal
    // En place, mais PinUP Player n'a pas le pilote qu'il exige (PinUP Player 2.0) : dit une fois de plus, avec ce que cela change.
    const checked = done.state.kind === 'ready' ? fpPackState(folder, facts, { pupVideos: root }) : undefined;
    if (checked?.kind === 'driver-missing') log(`PuP-Pack : ${fpPackText(checked).text}.`); // i18n-ignore : journal
    for (const line of done.lines) log(`PuP-Pack : ${line}.`); // i18n-ignore : journal
  } catch (error) {
    log(`PuP-Pack : publication impossible (${(error as Error).message}) ; la table se joue sans.`); // i18n-ignore : journal
  }
}
