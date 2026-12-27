// DOFLinx autour d'une partie de Pinball FX, Midnight ou FX3 (11/12/2026 ; règles dans core/doflinx.ts).
// S'il est installé et ne tourne pas, il est lancé avant la partie, sans droits d'administrateur (sa
// documentation l'interdit), et fermé après : par DOFLinxMsg QUIT d'abord, puis par son numéro de
// processus. Un DOFLinx déjà lancé (mode « Set and Forget ») est laissé tel quel, avant comme après.
// Les LED sont d'abord rendues : au menu, Cyber Pinball tient le port série des bandes, et DOFLinx ne le
// demande qu'une fois, à son démarrage (essai du 12/12/2026 : « L'accès au port COM3 est refusé »).
// Il reçoit au besoin sa propre DirectOutput.dll en argument, et n'est pas lancé quand aucune ne lui convient
// (core/doflinx-dof.ts).
// La configuration est relue à chaque partie, et celle du DOFLinx de Cyber Pinball réécrite d'après les LED
// de la borne ; ce qui manque va au journal et sur l'écran DOFLinx (doflinx-ui.ts).

import { checkDofLinx, codeBasePath, DOF_COM_CLSID, dofLinxCandidates, dofLinxDof, DOFLINX_EXE, dofLinxProblemText, dofPathArgument, findDofLinxDir, type DofLinxCheck, type DofLinxDof, type DofLinxGame, type DofSources } from '@cyberpinball/core';
import { hkcuValue, hklmValue, processCommandLine, processIdsByName } from '@cyberpinball/win-displays';
import { spawn } from 'node:child_process';
import type { DofLinxTool } from './doflinx-tool';
import { DUDESCAB_MX_RELEASE_MS } from './led-dudescab-mx';

/** Le chemin du DOFLinx.exe qui tourne, s'il tourne. */
function runningDofLinx(): { pid: number; exe?: string } | undefined {
  const pid = processIdsByName(DOFLINX_EXE)[0];
  if (pid === undefined) return undefined;
  const line = processCommandLine(pid)?.trim();
  const exe = line ? (line.startsWith('"') ? line.slice(1, line.indexOf('"', 1)) : line.split(/\s+/)[0]) : undefined;
  return { pid, ...(exe ? { exe } : {}) };
}

/** Un DOFLinx tourne-t-il, quel qu'il soit ? */
export const dofLinxRunning = (): boolean => processIdsByName(DOFLINX_EXE).length > 0;

export type DofLinxState = DofLinxCheck & { running: boolean; dof?: DofLinxDof };

/** Ce que Windows dit de DOF, vu d'un programme 64 bits comme DOFLinx. Lu par l'API du registre : sans lancer
 * de programme, l'écran DOFLinx le relit pendant la navigation. */
export function readDofSources(): DofSources {
  const read = (key: string, name: string): string[] =>
    [hkcuValue, hklmValue].flatMap((hive) => {
      const value = hive(key, name);
      return typeof value === 'string' && value.trim() ? [value.trim()] : [];
    });
  return {
    codeBases: read(`Software\\Classes\\CLSID\\${DOF_COM_CLSID}\\InprocServer32`, 'CodeBase').map(codeBasePath),
    installPaths: read('Software\\DirectOutput\\DirectOutput', 'InstallPath'),
  };
}

/**
 * DOFLinx sur ce PC et ce qui manque pour `game` ; undefined : DOFLinx n'est pas installé. `managed` : le
 * dossier de celui que Cyber Pinball installe, pris avant ceux où le joueur le met d'habitude.
 */
export function dofLinxState(game: DofLinxGame, gameDir: string | undefined, managed?: string, sources: () => DofSources = readDofSources): DofLinxState | undefined {
  const running = runningDofLinx();
  const dir = findDofLinxDir(running?.exe, [...(managed ? [managed] : []), ...dofLinxCandidates()]);
  if (!dir) return undefined;
  const check = checkDofLinx(dir, game, gameDir);
  // Celui de Cyber Pinball : son DOFLinx.INI est réécrit juste avant la partie, rien n'y manque pour le joueur.
  const problems = dir === managed ? check.problems.filter((p) => p !== 'no-ini' && p !== 'no-process') : check.problems;
  const dof = dofLinxDof(dir, sources(), dir === managed);
  const wrong = dof.use === 'wrong-bits' ? { wrongDll: { ...dof.dll, bits: dof.bits } } : {};
  return { ...check, ...wrong, problems: dof.use === 'wrong-bits' ? ['wrong-bits', ...problems] : problems, running: !!running, dof };
}

export interface DofLinxSession {
  /** Ferme DOFLinx s'il a été lancé pour cette partie ; sinon rien. */
  stop(): Promise<void>;
}

const NOTHING: DofLinxSession = { stop: async () => undefined };

/** Attente la plus longue du port des LED : passé ce délai, DOFLinx est lancé quand même. */
export const RELEASE_LEDS_MS = Math.max(3000, DUDESCAB_MX_RELEASE_MS + 300);

/**
 * Lance DOFLinx pour la partie qui commence, s'il est installé et ne tourne pas déjà. `releaseLeds` rend le
 * port des bandes ; DOFLinx n'est lancé qu'ensuite.
 */
export async function startDofLinx(game: DofLinxGame, gameDir: string | undefined, gameName: string, host: { tool: DofLinxTool; releaseLeds: () => Promise<void> }): Promise<DofLinxSession> {
  let state: ReturnType<typeof dofLinxState>;
  try {
    state = dofLinxState(game, gameDir, host.tool.dir());
  } catch (error) {
    console.log(`${gameName} : DOFLinx pas relu (${(error as Error).message}).`); // i18n-ignore : journal
    return NOTHING;
  }
  if (!state) return NOTHING;
  for (const problem of state.problems) console.log(`${gameName} : DOFLinx, ${dofLinxProblemText(problem, state)}`); // i18n-ignore : journal
  if (state.running) {
    console.log(`${gameName} : DOFLinx tourne déjà, laissé tel quel.`); // i18n-ignore : journal
    return NOTHING;
  }
  // Il tomberait sur une erreur .NET devant le joueur : le manque, au journal ci-dessus, dit pourquoi.
  if (state.problems.includes('wrong-bits')) return NOTHING;
  if (state.dir === host.tool.dir()) {
    // DOFLinx copie lui-même sa DLL dans un jeu qu'il voit tourner (depuis sa V10.12) : pas lancé pour un jeu
    // que le joueur n'a pas activé.
    if (state.problems.includes('no-trigger')) {
      console.log(`${gameName} : DOFLinx pas lancé, ce jeu n’est pas activé sur l’écran DOFLinx.`); // i18n-ignore : journal
      return NOTHING;
    }
    try {
      host.tool.refresh();
    } catch (error) {
      console.log(`${gameName} : configuration de DOFLinx pas réécrite (${(error as Error).message}).`); // i18n-ignore : journal
    }
  }
  await Promise.race([host.releaseLeds().catch(() => undefined), new Promise((r) => setTimeout(r, RELEASE_LEDS_MS))]);
  const args: string[] = [];
  if (state.dof?.use === 'own') {
    args.push(dofPathArgument(state.dir));
    console.log(`${gameName} : ${state.dof.skipped.path} (${state.dof.skipped.kind}) ne convient pas à DOFLinx (${state.dof.bits} bits), lancé avec sa propre copie de DOF.`); // i18n-ignore : journal
  }
  let pid: number | undefined;
  try {
    // Lancé comme Cyber Pinball (sans élévation), depuis son dossier : il y lit DOFLinx.INI. Sa fenêtre
    // n'est pas cachée : c'est son interface (le jeu, lancé juste après, passe devant).
    const child = spawn(state.exe, args, { cwd: state.dir, detached: true, stdio: 'ignore' }); // fenêtre voulue
    child.on('error', (error) => console.log(`${gameName} : DOFLinx pas lancé (${error.message}).`)); // i18n-ignore : journal
    child.unref();
    pid = child.pid;
  } catch (error) {
    console.log(`${gameName} : DOFLinx pas lancé (${(error as Error).message}).`); // i18n-ignore : journal
    return NOTHING;
  }
  if (pid === undefined) return NOTHING;
  console.log(`${gameName} : DOFLinx lancé pour la partie (processus ${pid}).`); // i18n-ignore : journal
  const ours = pid;
  const msg = state.msg;
  const dir = state.dir;
  const alive = () => processIdsByName(DOFLINX_EXE).includes(ours);
  return {
    stop: async () => {
      if (!alive()) return;
      if (msg) {
        try {
          spawn(msg, ['QUIT'], { cwd: dir, stdio: 'ignore', windowsHide: true }).on('error', () => undefined);
        } catch {
          // DOFLinxMsg absent ou refusé : la fermeture par le processus suit.
        }
        for (let i = 0; i < 20 && alive(); i++) await new Promise((r) => setTimeout(r, 250));
      }
      if (alive()) {
        try {
          process.kill(ours);
        } catch {
          // Déjà parti.
        }
      }
      console.log(`${gameName} : DOFLinx fermé avec la partie${msg ? '' : ' (DOFLinxMsg absent : processus arrêté)'}.`); // i18n-ignore : journal
    },
  };
}
