// Contrôles express : tout ce qui ne demande ni Electron, ni Chromium, ni processus lancé, en une
// passe, et TOUS les problèmes rapportés ensemble.
//   npm run controles              -> dans une branche : les tests rapides qu'elle touche et les gardes
//   npm run controles -- --tout    -> tous les tests rapides (ce que fait la porte du train à chaque lot)
//
// Compilation (liens-espaces, sorties-orphelines, tsc), traductions, audit de publication, puis les
// tests rapides : toujours les gardes qui relisent tout le dépôt (écritures atomiques, copies de dossiers,
// lectures bornées, i18n, vocabulaire, démonstrations…), qu'un `verifier --modifies` ne lance pas quand
// le fichier fautif ne les nomme pas ; dans une branche, en plus, ceux qui touchent ses fichiers changés.
//
// Pourquoi : `avant-fusion` enchaînait `audit && build && traductions && tests` et s'arrêtait au premier
// échec. Les sessions découvraient ainsi un problème par suite complète, à 8 minutes la suite
// (21/11/2026 : .gitattributes, puis une traduction, puis fs.cpSync, puis un test instable : quatre
// suites pour quatre problèmes visibles en une minute). Lancé aussi en tête de scripts/avant-fusion.mjs
// et par scripts/fusionner.mjs. Journaux complets : tmp/controles-<étape>.txt.

import { spawn, spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { forgetCompilation, recordCompilation } from './compilation-faite.mjs';
import { preparerDependances } from './dependances.mjs';
import { coordinationDir, currentBranch, recordFlaky } from './coordination.mjs';
import { failureDetails, fichiersEnEchec, shortReport, totals } from './sortie-tests.mjs';
import { changedFiles, collectTests, testsDeBranche, toucheTout } from './verifier.mjs';
import { NODE_TEST_ARGS, argumentsDeTests } from './tests-node.mjs';
import { TEST_FIGE_MS } from './veille-tests.mjs';
import { avertissementsLents, lireDurees, reporterArgs } from './durees-tests.mjs';
import { jetonsMax, nomSuite, prendreJetons, prioriteBasse } from './jetons-tests.mjs';

delete process.env.PSModulePath; // hérité de PowerShell 7, il prive Windows PowerShell 5.1 de Get-FileHash (powershell-propre.test.ts)

const here = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/**
 * Valeur de node --test-timeout. Node l'applique à chaque fichier de test entier (isolation par
 * processus), pas à chaque test : c'est un plafond par fichier, large. Un test figé échoue bien avant,
 * par la veille (veille-tests.mjs : TEST_FIGE_MS, 5 min sans aucun progrès). À 5 min ici, clavier-reel
 * et telecommande, longs mais sains, étaient interrompus (23/11/2026).
 */
export const TEST_TIMEOUT_MS = 4 * TEST_FIGE_MS;

/** Fichiers relancés en même temps au plus par rerunAlone (node --test-concurrency). */
export const RELANCE_CONCURRENCE = 3;

/** Fichiers de test encore en cours sous un lanceur node --test (ceux qui l'empêchent de finir). */
export function runningTestFiles(pid) {
  const r = spawnSync('powershell', ['-NoProfile', '-Command', `Get-CimInstance Win32_Process -Filter 'ParentProcessId=${Number(pid)}' | ForEach-Object CommandLine`], { encoding: 'utf8', windowsHide: true });
  return [...(r.stdout ?? '').matchAll(/(\S+\.test\.m?js)/g)].map((m) => m[1].replace(/^"|"$/g, ''));
}

/**
 * Lance une commande, sortie complète dans un fichier ; rend { code, out, timedOut, hung }.
 * `timeoutMs` : au-delà, l'arbre de processus est arrêté (taskkill /T) ; `hung` liste les fichiers
 * de test qui tournaient encore. Le 21/11/2026, telecommande.test.js figé a tenu le verrou de suite
 * plus de dix minutes : toutes les fusions de la machine attendaient derrière.
 * `basse` : priorité BelowNormal (tests, tsc), héritée par ce que le processus lance (jetons-tests.mjs, prioriteBasse).
 */
export function run(cmd, args, { cwd, log, shell = false, timeoutMs, basse = false } = {}) {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { cwd, windowsHide: true, shell });
    if (basse && child.pid) prioriteBasse(child.pid);
    let out = '';
    let timedOut = false;
    let hung = [];
    const timer = timeoutMs
      ? setTimeout(() => {
          timedOut = true;
          hung = runningTestFiles(child.pid);
          out += `\n# délai dépassé (${Math.round(timeoutMs / 60_000)} min) : arrêt${hung.length ? ` ; encore en cours : ${hung.join(', ')}` : ''}\n`;
          spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true });
        }, timeoutMs)
      : undefined;
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    child.on('error', (error) => (out += `\n${error.message}`));
    child.on('close', (code) => {
      if (timer) clearTimeout(timer);
      if (log) {
        // Un worktree neuf n'a pas encore de tmp/ : le créer plutôt que planter (fusionner, npm ci).
        fs.mkdirSync(path.dirname(log), { recursive: true });
        fs.writeFileSync(log, out);
      }
      resolve({ code: timedOut ? 1 : code ?? 1, out, timedOut, hung });
    });
  });
}

/**
 * Chaque fichier en échec relancé seul, l'un après l'autre. Passé seul : instable (noté dans le
 * registre commun, non bloquant). Tombé encore : vrai échec, avec ses cas et leurs erreurs.
 * Les instables relevés le 21/11/2026 venaient surtout de la charge (plusieurs suites en même temps)
 * et du lanceur de node lui-même (« Unable to deserialize cloned data »).
 */
export async function rerunAlone(files, { cwd, say = console.log, prefix = 'relance' }) {
  const flaky = [];
  const failures = [];
  if (!files.length) return { flaky, failures };
  // Tous ensemble, en une passe, hors de la grande suite : relancés un par un, six fichiers lents
  // prenaient 5 à 10 minutes de plus (21/11/2026).
  say(`Relance des ${files.length} fichier(s) en échec, à part : ${files.map((f) => path.basename(f)).join(', ')}…`);
  const debut = Date.now();
  // Trois fichiers à la fois au plus : la relance confirme un échec, elle ne doit pas retomber sur la charge qui l'a causé
  // (dix fichiers Electron ensemble, 6/12/2026 : le même test à 1 200 s au premier passage et à la relance).
  // Jetons du poste (jetons-tests.mjs) : la relance compte dans le plafond commun, au plus RELANCE_CONCURRENCE.
  const jetons = await prendreJetons({ cwd, voulu: Math.min(RELANCE_CONCURRENCE, files.length), min: 1, quoi: nomSuite(cwd, 'relance'), say, echeanceMs: TEST_TIMEOUT_MS + 2 * 60_000 });
  let again;
  try {
    again = await run(process.execPath, [...NODE_TEST_ARGS, ...reporterArgs(cwd, 'relance'), `--test-timeout=${TEST_TIMEOUT_MS}`, `--test-concurrency=${jetons.n}`, ...argumentsDeTests(files, cwd)], { cwd, log: path.join(cwd, 'tmp', `${prefix}.txt`), timeoutMs: TEST_TIMEOUT_MS + 60_000, basse: true });
  } finally {
    jetons.rendre();
  }
  const echecs = echecsDuReporter(cwd, 'relance', debut);
  const lus = again.code === 0 ? { fichiers: [], nonRattaches: [] } : fichiersEnEchec({ out: again.out, echecs, files, cwd });
  const still = new Set([...lus.fichiers, ...again.hung].map((f) => path.basename(f)));
  // Échec qu'on ne sait pas placer : tous les fichiers relancés restent en échec, jamais un instable de trop.
  if (again.code !== 0 && (!still.size || lus.nonRattaches.length)) for (const f of files) still.add(path.basename(f));
  const details = failureDetails(again.out);
  for (const file of files) {
    const name = path.basename(file);
    // Essais déclarés dans un module d'aide : la sortie TAP les situe dans l'aide, le reporter dans le fichier lancé.
    const parReporter = Object.entries(echecs ?? {}).filter(([f]) => path.basename(f) === name).flatMap(([, l]) => l.map((e) => ({ name: e.test, file: name, error: e.erreur })));
    const parTap = details.filter((d) => d.file === name);
    if (!still.has(name)) flaky.push(name);
    else failures.push({ file: name, details: again.hung.some((h) => path.basename(h) === name) ? [{ name: 'figé : ne finit pas, même à part', file: name }] : parTap.length ? parTap : parReporter });
  }
  if (flaky.length) {
    let reg = {};
    try {
      reg = recordFlaky(flaky, currentBranch(cwd), coordinationDir(cwd));
    } catch {
      // Registre illisible : les instables restent signalés ici.
    }
    say(`Instables (tombés avec les autres, passés seuls, non bloquants) :\n${flaky.map((f) => `  - ${f}${reg[f] ? ` (${reg[f].fois} fois au total)` : ''}`).join('\n')}`);
  }
  return { flaky, failures };
}

/**
 * Codes de fin de Windows vus sur le lanceur de node : ils disent que la série n'a pas échoué d'elle-même
 * (30/11/2026 09:44 : 0x40010004 après 2 346 lignes, puis 0xC0000142 sans une ligne).
 */
const CODES_WINDOWS = {
  0x40010004: 'processus arrêté de l’extérieur : console ou session fermée, arrêt forcé',
  0xc0000142: 'démarrage impossible (DLL non initialisée) : console, bureau ou mémoire du bureau indisponibles',
  0xc0000005: 'plantage (violation d’accès)',
  0xc00000fd: 'plantage (pile épuisée)',
  0xc0000409: 'plantage (dépassement de tampon détecté)',
  0xc000013a: 'interrompu (Ctrl+C ou fermeture de la console)',
};

/** Le code de fin lisible : tel quel, plus l'hexadécimal et le sens pour un code de Windows. */
export function codeLisible(code) {
  const n = Number(code);
  if (!Number.isInteger(n) || n < 0x10000) return String(code);
  return `${code} (0x${n.toString(16).toUpperCase().padStart(8, '0')}${CODES_WINDOWS[n] ? ` : ${CODES_WINDOWS[n]}` : ''})`;
}

/** Fin d'une sortie illisible : de quoi comprendre sans rouvrir le journal (code, dernières lignes). */
export function diagnosticIllisible(out, code, log) {
  const lines = out.split(/\r?\n/).map((l) => l.trimEnd()).filter(Boolean);
  return `code ${codeLisible(code)}, ${lines.length} ligne(s) de sortie${log ? ` (journal : ${log})` : ''}. Fin :\n${lines.slice(-12).map((l) => `    ${l.slice(0, 200)}`).join('\n')}`;
}

/** Échecs rangés par fichier lancé, d'après le reporter de la série (durees-tests.mjs) ; rien s'il n'a pas écrit depuis `debut`. */
export function echecsDuReporter(cwd, genre, debut) {
  const rapport = lireDurees(cwd, genre);
  const date = Date.parse(rapport?.date ?? '');
  return rapport && date >= debut - 1000 && rapport.echecs && typeof rapport.echecs === 'object' ? rapport.echecs : undefined;
}

/** Échecs situés dans un module d'aide sans fichier de test connu : une ligne par essai. */
function diagnosticNonRattaches(nonRattaches, log) {
  return `${nonRattaches.length} essai(s) en échec dans un module d'aide qu'aucun fichier de test lancé n'importe${log ? ` (journal : ${log})` : ''} :\n${nonRattaches
    .slice(0, 12)
    .map((e) => `    ${e.module} › ${e.test}${e.erreur ? ` : ${String(e.erreur).slice(0, 160)}` : ''}`)
    .join('\n')}`;
}

/**
 * Passe `files` (chemins) sous node --test. Quand la série échoue sans qu'aucun fichier soit identifiable
 * (lanceur de node planté, sortie coupée, « Unable to deserialize cloned data »), elle est refaite une fois en
 * entier : seul un second échec illisible est rendu, avec son diagnostic, jamais un fichier fictif à blâmer.
 * Un essai déclaré dans un module d'aide est rendu sous le fichier de test lancé (reporter, sinon les importeurs de
 * l'aide : sortie-tests.mjs, fichiersEnEchec) ; s'il n'a aucun fichier, `illisible` le dit, même à côté de fichiers
 * nommés : la série n'est jamais verte sur un échec laissé de côté.
 * Rend { code, out, hung, timedOut, failing, nonRattaches, essais, illisible? } ; `illisible` : le diagnostic.
 * Une série arrêtée au plafond n'est pas refaite (elle prendrait le même temps) : ses fichiers figés sont nommés.
 * Un second passage vert est noté comme instable du lanceur (registre commun), pas comme un échec.
 */
/** Longueur de ligne de commande que Windows refuse au-delà (32 767 caractères) : les fichiers se lancent alors en plusieurs séries (ENAMETOOLONG, 17/12/2026 : 697 fichiers de test). */
export const LIGNE_MAX = 28_000;

export async function runSerie({ cwd, files, log, genre = 'rapides', timeoutMs, say = () => {}, concurrence, jetons: tenus }) {
  // Jetons du poste (jetons-tests.mjs) : autant de fichiers en même temps que de jetons obtenus, jamais le défaut de node
  // (un par cœur), qui mettait deux suites à 32 processus pour 16 cœurs (18/12/2026). `concurrence` : fichiers lancés en même
  // temps au plus (1 = un par un, pour confirmer un échec sans charge). Moins d'un tiers du souhaité : la série attend.
  // Pris une fois pour toute la suite, parties comprises : rendus entre deux parties, une autre suite les prenait et la
  // seconde partie attendait la fin de celle-ci (18/12/2026, 701 fichiers en deux parties).
  const voulu = Math.min(concurrence || jetonsMax(), files.length);
  const jetons = tenus ?? (await prendreJetons({ cwd, voulu, min: concurrence ? voulu : Math.ceil(voulu / 3), quoi: nomSuite(cwd, genre), say, echeanceMs: 4 * (timeoutMs || TEST_TIMEOUT_MS) + 2 * 60_000 }));
  try {
    return await serieAvecJetons({ cwd, files, log, genre, timeoutMs, say, jetons });
  } finally {
    if (!tenus) jetons.rendre();
  }
}

async function serieAvecJetons({ cwd, files, log, genre, timeoutMs, say, jetons }) {
  const longueur = files.reduce((n, f) => n + path.relative(cwd, f).length + 1, 0);
  if (longueur > LIGNE_MAX && files.length > 1) {
    const moitie = Math.ceil(files.length / 2);
    const parts = [];
    for (const [i, part] of [files.slice(0, moitie), files.slice(moitie)].entries()) parts.push(await serieAvecJetons({ cwd, files: part, log: log.replace(/\.txt$/, `-partie${i + 1}.txt`), genre, timeoutMs, say, jetons }));
    const failed = parts.find((p) => p.code !== 0);
    return {
      ...parts[0],
      code: failed ? failed.code : 0,
      out: parts.map((p) => p.out).join('\n'),
      timedOut: parts.some((p) => p.timedOut),
      hung: parts.flatMap((p) => p.hung ?? []),
      failing: [...new Set(parts.flatMap((p) => p.failing ?? []))],
      nonRattaches: parts.flatMap((p) => p.nonRattaches ?? []),
      illisible: parts.map((p) => p.illisible).find(Boolean),
      log: (failed ?? parts[0]).log,
    };
  }
  let result;
  for (let essai = 1; essai <= 2; essai++) {
    const args = [...NODE_TEST_ARGS, ...reporterArgs(cwd, genre), `--test-timeout=${TEST_TIMEOUT_MS}`, `--test-concurrency=${jetons.n}`, ...argumentsDeTests(files, cwd)];
    const logFile = essai === 1 ? log : log.replace(/\.txt$/, '-2.txt');
    const debut = Date.now();
    const r = await run(process.execPath, args, { cwd, log: logFile, timeoutMs, basse: true });
    // Fichiers en échec : sortie TAP, plus le reporter, qui range sous le fichier lancé les essais déclarés dans un
    // module d'aide (la sortie TAP ne les situe que dans l'aide).
    const lus = r.code === 0 ? { fichiers: [], nonRattaches: [] } : fichiersEnEchec({ out: r.out, echecs: echecsDuReporter(cwd, genre, debut), files, cwd });
    const failing = [...new Set([...lus.fichiers, ...r.hung])];
    result = { ...r, failing, nonRattaches: lus.nonRattaches, essais: essai, log: logFile };
    if (r.code === 0 || failing.length || r.timedOut) break;
    say(`Sortie illisible (${diagnosticIllisible(r.out, r.code).split('\n')[0]}${lus.nonRattaches.length ? `, ${lus.nonRattaches.length} échec(s) dans un module d'aide sans fichier de test` : ''}) : la série est refaite une fois.`);
  }
  if (result.code !== 0 && result.nonRattaches.length) result.illisible = diagnosticNonRattaches(result.nonRattaches, result.log);
  else if (result.code !== 0 && !result.failing.length) result.illisible = diagnosticIllisible(result.out, result.code, result.log);
  else if (result.code === 0 && result.essais > 1) {
    try {
      recordFlaky(['(lanceur de node : sortie illisible)'], currentBranch(cwd), coordinationDir(cwd));
    } catch {
      // Registre illisible : la relance verte suffit.
    }
    say('La série refaite est verte : sortie illisible du premier passage notée comme instable, non bloquante.');
  }
  return result;
}

/** Lignes utiles d'une sortie en échec : celles qui disent le problème, sans le bruit de npm. */
export function problemLines(out, max = 15) {
  const lines = out.split(/\r?\n/).map((l) => l.trimEnd()).filter((l) => l.trim() && !/^\s*>|^npm (ERR|error)|^\s*at |node:internal/.test(l));
  const useful = lines.filter((l) => /error|erreur|problème|:\d+|manque|sans traduction|écart|interdit|à ranger|introuvable/i.test(l));
  const pick = (useful.length ? useful : lines.slice(-max)).slice(0, max);
  return pick.map((l) => `  ${l.trim().slice(0, 240)}`);
}

/**
 * Tous les contrôles express. Rend { ok, problems: [{ etape, lignes }] } ; écrit les journaux dans
 * <cwd>/tmp. `tests: false` pour s'arrêter avant les tests rapides.
 * `cibles` : fichiers changés par une branche. Seuls passent alors les tests rapides qui les touchent et les gardes du
 * dépôt (verifier.mjs, testsDeBranche) ; tous les autres passent à la porte du train, une fois par lot. Pourquoi
 * (23/12/2026) : chaque branche relançait les 700 fichiers rapides, qui prenaient les 10 jetons de processus du poste ;
 * les vérifications passaient l'une après l'autre (52 min d'attente de jetons, place tenue, pour 17 min de tests), et
 * douze branches en une soirée ne laissaient passer presque aucune préversion.
 */
export async function runControles({ cwd = here, tests = true, say = console.log, lecteurs = true, cibles } = {}) {
  const tmp = path.join(cwd, 'tmp');
  fs.mkdirSync(tmp, { recursive: true });
  const node = process.execPath;
  const s = (f) => path.join(cwd, 'scripts', f);
  const tsc = path.join(cwd, 'node_modules', 'typescript', 'bin', 'tsc');
  const started = Date.now();
  await preparerDependances(cwd, say);
  // La compilation dans l'ordre de npm run build (liens des espaces, puis sorties orphelines retirées
  // de dist\, puis tsc), tout du long ; traductions et audit, qui ne font que lire, pendant ce temps.
  const problems = [];
  // Compilation notée une fois réussie : publier.mjs et fabriquer.mjs ne la refont pas (compilation-faite.mjs).
  forgetCompilation(cwd);
  const compile = (async () => {
    const chain = [
      ['liens-espaces', [s('liens-espaces.mjs')], 'controles-liens.txt'],
      ['sorties-orphelines', [s('sorties-orphelines.mjs')], 'controles-orphelines.txt'],
      ['compilation', [tsc, '-b'], 'controles-tsc.txt'],
    ];
    const results = [];
    for (const [etape, args, log] of chain) {
      // Priorité basse (tsc surtout) : deux tsc -b de plus tournaient pendant la saturation du 18/12/2026.
      const r = await run(node, args, { cwd, log: path.join(tmp, log), basse: true });
      results.push([etape, r]);
      if (r.code !== 0 && etape !== 'compilation') {
        results.push(['compilation', { code: 1, out: `non lancée : ${etape} a échoué` }]);
        break;
      }
    }
    return results;
  })();
  // `lecteurs: false` : seulement la compilation (le train qui cherche quelle branche casse un test, scripts/publication-groupee.mjs).
  const readers = lecteurs
    ? [
        ['traductions', run(node, [s('traductions.mjs')], { cwd, log: path.join(tmp, 'controles-traductions.txt'), basse: true })],
        ['audit de publication', run(node, [s('audit-publication.mjs')], { cwd, log: path.join(tmp, 'controles-audit.txt'), basse: true })],
      ]
    : [];
  for (const [etape, { code, out }] of await compile) if (code !== 0) problems.push({ etape, lignes: problemLines(out) });
  for (const [etape, promise] of readers) {
    const { code, out } = await promise;
    if (code !== 0) problems.push({ etape, lignes: problemLines(out) });
  }
  const compiled = !problems.some((p) => p.etape === 'compilation');
  if (!problems.some((p) => ['liens-espaces', 'sorties-orphelines', 'compilation'].includes(p.etape))) recordCompilation(cwd);
  const all = tests && compiled ? collectTests(cwd) : [];
  const rapides = all.filter((t) => !t.slow);
  // Dépendances ou réglages de compilation changés : tout est touché, tous les tests rapides passent.
  const cible = Boolean(cibles) && !toucheTout(cibles);
  const fast = cible ? testsDeBranche(cibles, rapides, all, { relecteurs: true }) : rapides;
  if (tests && compiled && !fast.length) {
    say(`Contrôles : aucun test rapide ne touche la branche, et aucune garde (${rapides.length} fichiers passent à la porte du train).`);
  } else if (tests && compiled) {
    say(cible ? `Contrôles : ${fast.length} fichiers de tests rapides touchés par la branche ou gardes qui relisent le dépôt (les ${rapides.length} passent à la porte du train)…` : `Contrôles : ${fast.length} fichiers de tests rapides…`);
    const { code, out, illisible, failing: files } = await runSerie({ cwd, files: fast.map((t) => t.file), log: path.join(tmp, 'controles-tests.txt'), timeoutMs: 20 * 60_000, say });
    // Un fichier rapide de plus de 60 s fixe la durée de toute la suite : signalé, jamais un échec.
    for (const l of avertissementsLents(lireDurees(cwd)?.fichiers ?? {})) say(l);
    if (code !== 0) {
      // Échec sans fichier de test (même après une seconde passe) : jamais un fichier à blâmer, le diagnostic complet
      // à la place ; et à côté de fichiers nommés, il bloque aussi, même si ceux-ci repassent seuls.
      if (illisible) problems.push({ etape: 'tests rapides', illisible: true, lignes: [`  ${files.length ? 'échecs sans fichier de test' : 'sortie illisible deux fois de suite'} : ${illisible}`] });
      if (files.length) {
        const { failures } = await rerunAlone(files, { cwd, say, prefix: 'controles-relance' });
        if (failures.length) {
          problems.push({ etape: `tests rapides (${failures.length} fichier(s))`, fichiers: failures.map((f) => f.file), lignes: failures.flatMap((f) => (f.details.length ? shortReport(f.details, 6) : `  - ${f.file}`).split('\n')) });
        } else if (!illisible) {
          say(`Contrôles : tests rapides passés (${files.length} instable(s) repassé(s) seul(s)).`);
        }
      }
    } else {
      const t = totals(out);
      say(`Contrôles : ${t.pass ?? '?'} tests rapides passés.`);
    }
  } else if (tests) {
    problems.push({ etape: 'tests rapides', lignes: ['  non lancés : la compilation a échoué'] });
  }
  const seconds = Math.round((Date.now() - started) / 1000);
  return { ok: problems.length === 0, problems, seconds };
}

export function printControles(result, say = console.log) {
  if (result.ok) {
    say(`Contrôles express : tout passe (${result.seconds} s).`);
    return;
  }
  say(`Contrôles express : ${result.problems.length} étape(s) en échec (${result.seconds} s). Tout est listé ici ; journaux complets dans tmp/controles-*.txt.`);
  for (const p of result.problems) {
    say(`\n[${p.etape}]`);
    say(p.lignes.join('\n'));
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  // Dans une branche : les tests rapides qu'elle touche et les gardes, comme sa vérification (avant-fusion.mjs) ;
  // `--tout` pour tous.
  let cibles;
  if (!process.argv.includes('--tout')) {
    try {
      if (currentBranch(here) !== 'proto/ecrans') cibles = changedFiles(here, 'proto/ecrans');
    } catch {
      // Hors d'une branche (ou proto/ecrans introuvable) : tous les tests rapides.
    }
  }
  const result = await runControles({ tests: !process.argv.includes('--sans-tests'), cibles });
  printControles(result);
  process.exit(result.ok ? 0 : 1);
}
