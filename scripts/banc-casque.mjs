// Banc d'essai du compagnon du casque (packages/casque-vr) : le vrai compagnon, sur le runtime OpenXR factice
// (packages/casque-vr/test/runtime-factice.cpp), qui joue un scénario (casque retiré et remis, boutons des
// manettes, poses, limite de la pièce) sans casque ni fenêtre. Rend les lignes du compagnon et la trace du
// runtime, horodatées depuis le début du scénario.
//   node scripts/banc-casque.mjs <scenario.txt> [durée en ms]   (construit d'abord : npm run casque-vr)

import { spawn } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const BANC_COMPAGNON = path.join(repo, 'build', 'casque-vr', 'Release', 'cyberpinball-casque.exe');
export const BANC_RUNTIME = path.join(repo, 'build', 'casque-vr', 'Release', 'runtime-factice.dll');
export const BANC_SONDE = path.join(repo, 'build', 'casque-vr', 'Release', 'cyberpinball-sonde-ovr.exe');
/** Le témoin de la dernière construction réussie (HEADSET_BUILT de scripts/casque-vr.mjs). */
const HEADSET_BUILT = path.join(repo, 'build', 'casque-vr', 'construit.txt');

/**
 * Priorité normale pour le processus qui pilote le banc, donc pour tout ce qu'il lance (compagnon, sonde, runtime
 * factice : un processus enfant de Windows hérite d'une priorité basse, jamais d'une priorité haute).
 * Pourquoi (23/12/2026) : les contrôles lancent les tests en priorité BelowNormal (controles.mjs, `basse: true`). Le banc
 * joue jusqu'à LOT_PARALLELE scénarios en temps réel à la fois, dont les délais sont d'horloge (3 s de repli, sonde
 * muette depuis 3 s, saut mesuré entre deux relevés à moins de 60 ms) : au rang des tests des autres sessions, ses
 * processus n'étaient plus ordonnancés à l'heure dès que le poste était chargé, et ses essais tombaient au hasard (dix à
 * quinze sur vingt-huit, contre zéro ou un à priorité normale, sous la même charge).
 * Le banc attend presque tout le temps (Sleep, E/S) : cette priorité ne retire rien aux autres. Rend vrai si elle est posée.
 */
export function prioriteNormale(pid = 0) {
  try {
    os.setPriority(pid, os.constants.priority.PRIORITY_NORMAL);
    return true;
  } catch {
    return false;
  }
}
/** Vrai si la priorité normale a été posée à l'import (faux : Windows l'a refusée ; l'essai de priorité l'affiche). */
export const prioriteNormalePosee = prioriteNormale();

/**
 * La priorité d'un processus du banc (os.getPriority : 0 normale, négative au-dessus, 10 en dessous, 19 au plus bas), lue
 * au lancement : l'essai « banc : les processus du banc ne gardent pas la priorité basse des contrôles » la contrôle. Rien si le processus est déjà parti.
 */
const priorite = (pid) => {
  try {
    return os.getPriority(pid);
  } catch {
    return undefined;
  }
};

/**
 * La sonde LibOVR (packages/casque-vr/src/sonde-ovr.cpp) sur le runtime factice, qui exporte aussi les fonctions
 * de LibOVR : rend ses lignes au bout de `dureeMs` (la sonde reçoit « fin » et s'arrête).
 */
export async function sonder(scenario, { dureeMs = 3000, dll = BANC_RUNTIME, reel = false, args = [], commandes = [] } = {}) {
  // Reposée à chaque lancement : la priorité du processus d'essai peut avoir été rabaissée depuis l'import (un essai de priorité a
  // lu 10 une fois sous charge, sans cause trouvée), et ce que le banc lance en hérite.
  prioriteNormale();
  const dir = await dossierDeTravail('banc-sonde-');
  const scenarioFile = path.join(dir, 'scenario.txt');
  await fs.promises.writeFile(scenarioFile, scenario.trim() + '\n');
  // Aucune trace du runtime factice (CYBERPINBALL_XR_TRACE) : aucun essai de la sonde ne la lit (c'est la sortie de la sonde
  // qu'ils lisent), et chaque ligne de trace ouvre puis ferme un fichier, ce qui a pris plus de 60 ms dans 0,65 % des cas sur
  // ce poste (antivirus, disque : 899 ms au pire à vide). Écrite à l'instant d'une étape du scénario, entre deux relevés de la
  // tête, elle les espaçait de plus de 60 ms : la sonde refusait alors le saut (intervalle-long), à bon droit, et l'essai tombait.
  const env = { ...process.env, CYBERPINBALL_XR_SCENARIO: scenarioFile, CYBERPINBALL_XR_DEBUT_FICHIER: path.join(dir, 'debut.txt') };
  delete env.CYBERPINBALL_XR_TRACE;
  // Le vrai runtime (`reel`) ne lit pas de scénario : l'environnement du banc ne lui est pas donné.
  const child = spawn(BANC_SONDE, ['--ovr', dll, ...args], { env: reel ? process.env : env, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
  prioriteNormale(child.pid);
  const priorites = [priorite(child.pid)];
  // Une écriture vers une sonde déjà partie (EPIPE) arrive en événement « error » du flux, hors de tout try/catch : sans écouteur,
  // elle faisait tomber tout le processus d'essai (vu le 23/12/2026 : « write EPIPE » dans trois essais de passages différents).
  child.stdin.on('error', () => undefined);
  // Des commandes à la sonde à un instant donné ([ms, ligne]), comme Cyber Pinball (« origine-retour »).
  for (const [ms, ligne] of commandes) setTimeout(() => child.stdin.write(ligne + String.fromCharCode(10)), ms).unref();
  let out = '';
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (c) => (out += c));
  child.stderr.on('data', () => undefined);
  const code = await new Promise((resolve) => {
    const timer = setTimeout(() => child.stdin.end('fin\n'), dureeMs);
    const kill = setTimeout(() => child.kill(), dureeMs + 5000);
    child.on('exit', (c) => {
      clearTimeout(timer);
      clearTimeout(kill);
      resolve(c);
    });
  });
  await supprimer(dir);
  return { code, lignes: out.split(/\r?\n/).filter(Boolean), priorites };
}

/** Le banc est-il construit (compagnon et runtime factice) ? */
export function bancPret() {
  return fs.existsSync(BANC_COMPAGNON) && fs.existsSync(BANC_RUNTIME);
}

/**
 * Les sources du banc (packages/casque-vr : CMakeLists.txt, src, test) plus récentes que sa dernière construction
 * réussie (témoin écrit par scripts/casque-vr.mjs ; à défaut, le plus récent des binaires) : le banc les jouerait
 * sans elles, et ses essais échoueraient (ou passeraient) pour rien. Vide quand il est à jour ou pas construit.
 */
export function bancPerime() {
  const bins = [BANC_COMPAGNON, BANC_RUNTIME, BANC_SONDE].filter((f) => fs.existsSync(f));
  if (!bins.length) return [];
  const built = fs.existsSync(HEADSET_BUILT) ? fs.statSync(HEADSET_BUILT).mtimeMs : Math.max(...bins.map((f) => fs.statSync(f).mtimeMs));
  const base = path.join(repo, 'packages', 'casque-vr');
  const files = [path.join(base, 'CMakeLists.txt')];
  for (const dir of ['src', 'test']) {
    for (const name of fs.readdirSync(path.join(base, dir), { recursive: true })) files.push(path.join(base, dir, String(name)));
  }
  return files
    .filter((f) => fs.statSync(f).isFile() && fs.statSync(f).mtimeMs > built)
    .map((f) => path.relative(repo, f).replace(/\\/g, '/'));
}

/**
 * Un dossier de travail neuf pour un essai du compagnon, dans tmp/banc du dépôt (ignoré par git) plutôt que dans le
 * dossier temporaire de l'utilisateur : mesuré le 23/12/2026 sous douze scénarios en parallèle, ouvrir-écrire-fermer un
 * fichier y a pris plus de 800 ms cinq fois en deux minutes (2,2 s au pire) contre une fois (690 ms) sur le disque du dépôt.
 * Repli sur le dossier temporaire si tmp/ ne peut pas être créé.
 *
 * Tout le système de fichiers du banc est asynchrone, et c'est une règle : le disque s'arrête parfois plusieurs secondes sous
 * charge (mesuré le 23/12/2026, vingt-huit essais sous 32 processus occupés : mkdtempSync 7,6 s, existsSync 4,7 s, rmSync
 * 4,5 s, tous rendus au même instant), et un appel synchrone arrête alors toute la boucle d'événements du processus d'essai,
 * donc les douze scénarios qu'il mène : tubes des compagnons et des sondes non lus, garde de la sonde de l'application
 * retardée (relancée à 17,7 s au lieu de 11 s). En asynchrone, seul l'essai qui attend le disque attend.
 */
export async function dossierDeTravail(prefixe) {
  try {
    const base = path.join(repo, 'tmp', 'banc');
    await fs.promises.mkdir(base, { recursive: true });
    return await fs.promises.mkdtemp(path.join(base, prefixe));
  } catch {
    return fs.promises.mkdtemp(path.join(os.tmpdir(), prefixe));
  }
}

/** Supprime un dossier de travail sans bloquer ; un fichier tenu par l'antivirus : le dossier de tmp/ reste, sans conséquence. */
export async function supprimer(dir) {
  try {
    await fs.promises.rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  } catch {
    // Rien à dire : tmp/ est ignoré par git et purgé avec le dépôt.
  }
}

/** Le texte d'un fichier, ou '' s'il n'existe pas (encore) ou n'est pas lisible. */
async function lireOuRien(fichier) {
  try {
    return await fs.promises.readFile(fichier, 'utf8');
  } catch {
    return '';
  }
}

/** Lit la trace du runtime ; l'antivirus peut la tenir ouverte un instant (EBUSY vu le 23/12/2026) : quelques reprises. */
async function lireTrace(fichier) {
  for (let essai = 0; ; essai++) {
    try {
      return await fs.promises.readFile(fichier, 'utf8');
    } catch (err) {
      if (err.code === 'ENOENT') return '';
      if (essai >= 20 || !['EBUSY', 'EPERM', 'EACCES'].includes(err.code)) throw err;
      await new Promise((r) => setTimeout(r, 250));
    }
  }
}

/**
 * Joue un scénario : lance le compagnon (relancé comme Cyber Pinball le ferait s'il sort de lui-même, quand
 * `relancer` est vrai), lui décrit un écran, et rend au bout de `dureeMs` ses lignes et, si `trace` est demandée, la
 * trace du runtime (sinon `trace` rend null : la lire est une erreur, pas un « rien trouvé »).
 * `commandes` : des lignes à envoyer au compagnon à un instant donné ([ms, ligne]).
 *
 * La trace n'est pas écrite par défaut. Le runtime factice l'écrit en ouvrant puis fermant un fichier à chaque ligne, dans
 * l'appel même du compagnon, à l'instant d'une étape du scénario : un arrêt du disque (antivirus, autre session) de plus
 * d'une seconde, mesuré le 23/12/2026 sous charge, fait appliquer d'un coup le casque retiré et le casque remis, 600 ms
 * plus tard, que le compagnon ne voit alors jamais (6 à 8 suspensions sur 10, 0 clic sur 1). Seuls les essais qui lisent la
 * trace la demandent, avec des délais assez longs pour qu'un tel arrêt ne les fasse pas tomber.
 */
export async function jouer(scenario, { dureeMs = 8000, commandes = [], relancer = false, suspensionMaxMs, trace: avecTrace = false } = {}) {
  prioriteNormale(); // reposée à chaque lancement, voir sonder
  const dir = await dossierDeTravail('banc-casque-');
  const scenarioFile = path.join(dir, 'scenario.txt');
  const traceFile = path.join(dir, 'trace.txt');
  await fs.promises.writeFile(scenarioFile, scenario.trim() + '\n');
  // L'instant zéro : la première session créée (le runtime l'écrit) ; un compagnon lent à démarrer (machine
  // chargée, toute la suite de tests en même temps) ne décale pas le scénario.
  const startFile = path.join(dir, 'debut.txt');
  let debut = Date.now();
  const env = {
    ...process.env,
    CYBERPINBALL_XR_SCENARIO: scenarioFile,
    CYBERPINBALL_XR_DEBUT_FICHIER: startFile,
    ...(suspensionMaxMs !== undefined && { CYBERPINBALL_SUSPENSION_MAX_MS: String(suspensionMaxMs) }),
  };
  if (avecTrace) env.CYBERPINBALL_XR_TRACE = traceFile;
  else delete env.CYBERPINBALL_XR_TRACE;
  const lignes = [];
  const priorites = [];
  let lancements = 0;
  let fini = false;
  const vivants = new Set();
  const lancer = () => {
    lancements++;
    const child = spawn(BANC_COMPAGNON, ['--chargeur', BANC_RUNTIME], { env, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
    prioriteNormale(child.pid);
    priorites.push(priorite(child.pid));
    vivants.add(child);
    // Écrire à un compagnon déjà parti (« quitter », une commande) donne EPIPE en événement du flux, hors de tout try/catch :
    // sans écouteur, le processus d'essai tombait (vu le 23/12/2026, trois fois).
    child.stdin.on('error', () => undefined);
    let tampon = '';
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (chunk) => {
      tampon += chunk;
      let nl;
      while ((nl = tampon.indexOf('\n')) >= 0) {
        const ligne = tampon.slice(0, nl).trim();
        tampon = tampon.slice(nl + 1);
        if (ligne && !/^libre /.test(ligne)) lignes.push({ ms: Date.now(), pid: child.pid, ligne });
      }
    });
    child.stderr.on('data', () => undefined);
    child.on('exit', (code) => {
      vivants.delete(child);
      lignes.push({ ms: Date.now(), pid: child.pid, ligne: `(sortie ${code})` });
      if (relancer && !fini) setTimeout(lancer, 50);
    });
    // Un écran décrit, comme Cyber Pinball le fait au lancement.
    child.stdin.write('panneau playfield 0 0 640 360 0 1.0 -0.6 0 0 0 1 0.9 0.5\nfin\n');
    return child;
  };
  lancer();
  const timers = commandes.map(([ms, ligne]) =>
    setTimeout(() => {
      for (const c of vivants) {
        try {
          c.stdin.write(`${ligne}\n`);
        } catch {
          // Compagnon parti entre-temps.
        }
      }
    }, ms),
  );
  // Le scénario commence à la première session (jusqu'à 60 s pour la créer), puis dure `dureeMs`.
  for (let i = 0, lu = 0; i < 600 && !lu; i++) {
    lu = Number(await lireOuRien(startFile));
    if (lu) debut = lu;
    else await new Promise((r) => setTimeout(r, 100));
  }
  await new Promise((r) => setTimeout(r, Math.max(0, debut + dureeMs - Date.now())));
  fini = true;
  for (const t of timers) clearTimeout(t);
  for (const c of [...vivants]) {
    try {
      c.stdin.write('quitter\n');
    } catch {
      // Déjà parti.
    }
  }
  await new Promise((r) => setTimeout(r, 1500));
  for (const c of [...vivants]) c.kill();
  const trace = avecTrace
    ? (await lireTrace(traceFile))
        .split('\n')
        .filter(Boolean)
        .map((l) => {
          const [ms, pid, ...rest] = l.split(' ');
          return { ms: Number(ms), pid: Number(pid), ligne: rest.join(' ') };
        })
    : null;
  await supprimer(dir);
  // Les lignes du compagnon, en millisecondes depuis l'instant zéro du scénario, comme la trace.
  for (const l of lignes) l.ms -= debut;
  return { lignes, trace, lancements, priorites };
}

/**
 * Les étapes du scénario que le runtime a appliquées plus de `toleranceMs` après leur heure, d'après sa trace (jouer avec
 * `trace: true`) : le runtime s'est arrêté (disque, antivirus, poste saturé), et un casque retiré puis remis 600 ms plus tard
 * a pu passer sans que le compagnon le voie. Un essai qui échoue ainsi ne dit rien du compagnon : on le rejoue.
 * Rend { etape, du, vue, retard } par étape ; les étapes de l'instant 0 (appliquées au chargement, sans trace) sont ignorées.
 */
export function etapesEnRetard(scenario, trace, toleranceMs = 300) {
  const dues = [];
  for (const brut of scenario.split(/\r?\n/)) {
    const m = /^\s*(\d+)\s+(\S+)(?:\s+(\S+))?/.exec(brut);
    if (m && Number(m[1]) > 0) dues.push({ etape: `${m[2]}${m[3] !== undefined ? ` ${m[3]}` : ''}`, du: Number(m[1]) });
  }
  dues.sort((a, b) => a.du - b.du);
  // La trace écrit « scenario <verbe> <premier argument> » à chaque étape, dans l'ordre : la n-ième « porte 0 » vue est la n-ième due.
  const vues = new Map();
  for (const l of trace) {
    if (!l.ligne.startsWith('scenario ')) continue;
    const cle = l.ligne.slice('scenario '.length);
    vues.set(cle, [...(vues.get(cle) ?? []), l.ms]);
  }
  const rang = new Map();
  const retards = [];
  for (const d of dues) {
    const n = rang.get(d.etape) ?? 0;
    rang.set(d.etape, n + 1);
    const vue = vues.get(d.etape)?.[n];
    if (vue !== undefined && vue - d.du > toleranceMs) retards.push({ etape: d.etape, du: d.du, vue, retard: vue - d.du });
  }
  return retards;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const file = process.argv[2];
  if (!file || !bancPret()) {
    console.log(bancPret() ? 'usage : node scripts/banc-casque.mjs <scenario.txt> [durée]' : 'Banc pas construit : npm run casque-vr');
    process.exit(2);
  }
  const r = await jouer(fs.readFileSync(file, 'utf8'), { dureeMs: Number(process.argv[3]) || 8000, relancer: true, trace: true });
  for (const l of [...r.lignes.map((x) => ({ ...x, src: 'compagnon' })), ...r.trace.map((x) => ({ ...x, src: 'runtime' }))].sort((a, b) => a.ms - b.ms))
    console.log(`${String(l.ms).padStart(6)} ${l.src.padEnd(9)} ${l.pid} ${l.ligne}`);
}
