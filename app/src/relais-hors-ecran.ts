// Relais des essais sans opérateur vers le bureau Windows caché. Chargé par main.ts juste après sandbox-profile, avant tout le reste.
//
// Décidé le 11/12/2026. Jusqu'alors, le relais ne se décidait qu'à la ligne 83 de main.ts, après
// le chargement de toute l'application (cœur, front-end, bibliothèque…) : sous la charge d'une
// suite, ce chargement prenait 15 à 35 s, passées à ne rien faire d'autre qu'à décider de relancer
// le même Electron, qui reprenait ensuite son propre démarrage de zéro. Les 80 s d'un essai
// (table-surprise-menu, root-access-menu, parental-electron : « Electron sans réponse après 80 s »)
// s'y épuisaient alors que l'application avait fini en 1 s : le temps manquait avant le départ du
// processus caché, pas après sa fin.
//
// Ici : rien que node, electron et le bureau caché (win-displays/desktop, koffi seul), et le relais
// est bloquant : il attend le processus caché sans rendre la main, puis sort. Aucun autre module de
// l'application n'est chargé dans le relais. Les signaux d'arrêt n'ont plus de gestionnaire : le
// relais mort, le job du bureau caché (KILL_ON_JOB_CLOSE) tue de lui-même tout l'arbre.

import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { app } from 'electron';
import { currentDesktop, HIDDEN_DESKTOP, startOnHiddenDesktop } from '@cyberpinball/win-displays/dist/desktop';

// Mêmes valeurs que SUPERVISOR_FLAG (windowssettings.ts) et RELAUNCH_WATCHER_FLAG (start-relaunch.ts) :
// ces deux modes sans fenêtre ne se relaient pas (testés ensemble : relais-hors-ecran.test.ts).
export const NO_RELAY_FLAGS = ['--borne-compte', '--veilleur'];

/**
 * Même règle que offscreenMode (packages/core/src/offscreen.ts), recopiée pour ne rien charger du cœur
 * (relais-hors-ecran.test.ts les compare).
 */
export function offscreenEnv(env: NodeJS.ProcessEnv): boolean {
  if (env.CYBERPINBALL_A_L_ECRAN === '1') return false;
  return env.CYBERPINBALL_HORS_ECRAN === '1' || ['CYBERPINBALL_AUTOPILOT', 'CYBERPINBALL_CAPTURE', 'CYBERPINBALL_STRESS'].some((name) => Boolean(env[name]));
}

/** Argument de ligne de commande Windows (règles de CommandLineToArgvW). */
export function quoteArgument(arg: string): string {
  if (arg && !/[\s"]/.test(arg)) return arg;
  return `"${arg.replace(/(\\*)"/g, '$1$1\\"').replace(/(\\+)$/, '$1$1')}"`;
}

/** Secondes avec un chiffre après la virgule, comme les autres lignes du journal. */
const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

/**
 * Hors écran, l'application ne tourne que sur le bureau Windows caché (packages/win-displays/
 * src/desktop.ts), quel que soit le lanceur (scripts, npx electron à la main, autre session) :
 * sinon elle s'y relance avec les mêmes arguments, recopie sa sortie ici et en reprend le code de
 * sortie. Ne revient pas dans le processus qui a passé la main ; revient dans tous les autres.
 */
export function relayToHiddenDesktop(): void {
  if (!offscreenEnv(process.env) || process.platform !== 'win32') return;
  if (process.argv.some((a) => NO_RELAY_FLAGS.includes(a)) || currentDesktop() === HIDDEN_DESKTOP) return;
  const log = path.join(os.tmpdir(), `cyberpinball-bureau-cache-${process.pid}.txt`);
  const run = startOnHiddenDesktop(process.argv.map(quoteArgument).join(' '), process.cwd(), log);
  const launched = Date.now();
  console.log(`Hors écran : relancé sur le bureau Windows caché « ${HIDDEN_DESKTOP} » (processus ${run.pid}), ${seconds(process.uptime() * 1000)} après le début du relais.`);
  let read = 0;
  const copy = () => {
    try {
      const size = fs.statSync(log).size;
      if (size <= read) return;
      const fd = fs.openSync(log, 'r');
      const chunk = Buffer.alloc(size - read);
      fs.readSync(fd, chunk, 0, chunk.length, read);
      fs.closeSync(fd);
      read = size;
      process.stdout.write(chunk);
    } catch {
      // Journal pas encore créé : au tour suivant.
    }
  };
  while (!run.wait(300)) copy();
  const finished = Date.now();
  copy();
  const code = run.finish();
  // Le journal relais peut être encore tenu un instant (poignée du processus fini, antivirus,
  // indexeur) : EPERM. Un fichier temporaire resté là ne doit jamais changer le résultat d'un essai.
  try {
    fs.rmSync(log, { force: true, maxRetries: 5, retryDelay: 100 });
  } catch (error) {
    console.log(`Hors écran : journal relais laissé dans le dossier temporaire (${(error as NodeJS.ErrnoException).code ?? (error as Error).message}).`);
  }
  // Diagnostic de la fin réelle : quand un essai dit « sans réponse », ces durées disent où le temps est passé.
  console.log(`Hors écran : processus caché fini (code ${code}) ${seconds(finished - launched)} après son départ ; relais libéré en ${seconds(Date.now() - finished)} ; ${seconds(process.uptime() * 1000)} depuis le début du relais.`);
  // Plus rien à faire ici : sortir sans charger le reste de l'application.
  app.exit(code);
  process.exit(code);
}

relayToHiddenDesktop();
