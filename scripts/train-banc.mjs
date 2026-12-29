// Le banc des tests du train de fusion (train*.test.mjs) : un vrai dépôt git d'essai, une vérification, une recherche, une
// publication et une réparation simulées. Partagé entre plusieurs fichiers de tests : un seul fichier dépassait 1 200 s sur
// un poste chargé (11/12/2026). Un test qui importe un module *-banc.mjs est un test lent (scripts/verifier.mjs, SLOW).
import { execFileSync, spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { publishGrouped } from './publication-groupee.mjs';
import { ES_CONTINUOUS, ES_SYSTEM_REQUIRED } from './veille-train.mjs';

export function makeRepo() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-train-'));
  const hooks = path.join(root, 'crochets');
  const main = path.join(root, 'depot');
  fs.mkdirSync(hooks);
  fs.mkdirSync(main);
  const git = (...args) => execFileSync('git', args, { cwd: main, encoding: 'utf8', windowsHide: true }).trim();
  git('init', '-q', '-b', 'proto/ecrans');
  git('config', 'user.name', 'Essai');
  git('config', 'user.email', 'essai@example.com');
  git('config', 'core.hooksPath', hooks);
  git('config', 'core.autocrlf', 'false');
  const commit = (file, text, message) => {
    fs.writeFileSync(path.join(main, file), text);
    git('add', file);
    git('commit', '-q', '-m', message);
    return git('rev-parse', 'HEAD');
  };
  commit('a.txt', '1\n', 'départ');
  const branch = (name, steps) => {
    git('checkout', '-q', '-b', name, 'proto/ecrans');
    let head;
    for (const [file, text] of steps) head = commit(file, text, `${name} : ${file}`);
    git('checkout', '-q', 'proto/ecrans');
    return head;
  };
  return { root, main, git, branch, commit };
}

export const isAncestor = (main, sha) => spawnSync('git', ['merge-base', '--is-ancestor', sha, 'proto/ecrans'], { cwd: main, windowsHide: true }).status === 0;
export const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
export const headOf = (cwd) => execFileSync('git', ['rev-parse', 'HEAD'], { cwd, encoding: 'utf8', windowsHide: true }).trim();

/**
 * Un dépôt d'essai prêt pour le train (dernière préversion publiée), une fausse vérification qui note le commit
 * vérifié (dans le candidat, jamais dans le dossier principal), une fausse recherche et une fausse publication qui fait
 * comme publier.mjs : commit « Version … » (CHANGELOG seul), accord du train sur ce commit, puis envoi.
 * Rouge : le fichier cassee.txt est présent dans l'arbre vérifié (échec « rouge.test.mjs »).
 * Une reprise (sans --essai) renvoie le commit « Version … » en place et, comme publier.mjs, refuse une version déjà en ligne
 * (`enLigne`). `envoi(n)` : ce que l'envoi de la n-ième publication attend avant de finir. `illisible` : GitHub ne répond pas.
 */
export function trainBench({ verdict, envoi = async () => true, duringVerify = () => {}, prepare = () => true, illisible = false, lenteVerdict, lenteConfirmee = true } = {}) {
  const repo = makeRepo();
  const { main, git, commit } = repo;
  commit('CHANGELOG.md', '## 0.0.1-essai.1\n', 'Version 0.0.1-essai.1');
  const dir = path.join(main, '.git', 'coordination');
  fs.mkdirSync(path.join(dir, 'certificats'), { recursive: true });
  // Ce que lit la recherche des branches suspectes d'une suite rouge sans file (scripts/verifier.mjs).
  fs.mkdirSync(path.join(main, 'packages', 'core', 'dist', 'test'), { recursive: true });
  fs.mkdirSync(path.join(main, 'scripts'), { recursive: true });
  const events = [];
  const verifies = [];
  const lentes = [];
  const rechecks = [];
  // La demande de veille (scripts/veille-train.mjs) : l'appel Windows est simulé (jamais l'état du vrai poste), chaque état demandé
  // est noté ; `veilleVue` dit si elle était tenue à chaque étape du train (porte, suite lente, publication, envoi).
  const veilleAppels = [];
  const veilleTenue = () => (((veilleAppels.at(-1) ?? 0) & ES_SYSTEM_REQUIRED) !== 0);
  const veilleVue = [];
  const voirVeille = (etape) => veilleVue.push({ etape, tenue: veilleTenue() });
  const veilleSysteme = { plateforme: 'win32', appel: (drapeaux) => (veilleAppels.push(drapeaux), ES_CONTINUOUS) };
  const publishes = [];
  const enLigne = new Set();
  const published = async (version) => (illisible ? undefined : enLigne.has(version));
  // repare.txt : un commit de proto/ecrans qui répare ce que la branche cassait (réparation venue d'ailleurs).
  const rouge = (cwd) => fs.existsSync(path.join(cwd, 'cassee.txt')) && !fs.existsSync(path.join(cwd, 'repare.txt'));
  const verify = async (options) => {
    const sha = headOf(options.cwd);
    // La suite lente (sans `lents: false`) passe après la publication : notée à part, jamais dans `verifies` (les portes).
    voirVeille(options.lents !== false ? 'lente' : 'porte');
    if (options.lents !== false) {
      lentes.push({ sha, cwd: options.cwd, testsRapides: options.testsRapides, mainHead: git('rev-parse', 'HEAD') });
      events.push(`lente ${lentes.length}`);
      const l = lenteVerdict ? lenteVerdict(lentes.length, options.cwd) : true;
      if (l === true) return { ok: true, failures: [], flaky: [] };
      return { ok: false, failures: ['lente.test.mjs'], flaky: [], details: [{ file: 'lente.test.mjs', details: [{ name: 'tient', error: 'attendu vert' }] }] };
    }
    verifies.push({ sha, cwd: options.cwd, testsRapides: options.testsRapides, mainHead: git('rev-parse', 'HEAD') });
    events.push(`verification ${verifies.length}`);
    duringVerify(verifies.length);
    const r = verdict ? verdict(verifies.length, options.cwd) : !rouge(options.cwd);
    if (r === true) return { ok: true, failures: [], flaky: [] };
    if (r === 'illisible') return { ok: false, failures: ['(sortie illisible)'], flaky: [], illisible: true };
    return { ok: false, failures: ['rouge.test.mjs'], flaky: [], details: [{ file: 'rouge.test.mjs', details: [{ name: 'tient', error: 'attendu vert' }] }] };
  };
  const recheck = async ({ cwd, failures, concurrence }) => {
    rechecks.push({ sha: headOf(cwd), failures, concurrence });
    if (failures.includes('lente.test.mjs')) return lenteConfirmee ? ['lente.test.mjs'] : [];
    return rouge(cwd) ? ['rouge.test.mjs'] : [];
  };
  const publish = (_main, args, { validate }) => {
    const n = publishes.length + 1;
    voirVeille('publication');
    const head = git('rev-parse', 'HEAD');
    const reprise = !args.includes('--essai');
    const version = reprise ? git('log', '-1', '--format=%s').replace('Version ', '') : `0.0.1-essai.${n + 1}`;
    if (reprise && enLigne.has(version)) {
      publishes.push({ head, frozen: head, args });
      events.push(`publication ${n}`);
      return { freed: Promise.resolve(undefined), done: Promise.resolve({ code: 1, out: `Publication arrêtée : la release v${version} existe déjà : changez la version de package.json.` }) };
    }
    if (!reprise) {
      fs.appendFileSync(path.join(main, 'CHANGELOG.md'), `## ${version}\n`);
      git('add', 'CHANGELOG.md');
      git('commit', '-q', '-m', `Version ${version}`);
    }
    const frozen = git('rev-parse', 'HEAD');
    const problem = validate(frozen);
    publishes.push({ head, frozen, args, problem });
    events.push(`publication ${n}`);
    if (problem) return { freed: Promise.resolve(undefined), done: Promise.resolve({ code: 1, out: problem }) };
    const done = (async () => {
      voirVeille('envoi');
      // `envoi(n)` rend true (en ligne), false (coupé) ou la fin de publier.mjs elle-même ({ code, out, enLigne }).
      const ok = await envoi(n);
      events.push(`fin de l'envoi ${n}`);
      if (ok === true || ok?.enLigne) enLigne.add(version);
      return typeof ok === 'object' ? { code: ok.code, out: ok.out ?? '' } : { code: ok ? 0 : 1, out: '' };
    })();
    return { freed: Promise.resolve({ frozen, version }), done };
  };
  const said = [];
  // La réparation automatique : jamais de vraie session Claude ni de notification ; un superviseur « vivant » simulé.
  const lancements = [];
  const notifications = [];
  const lancerSuperviseur = async ({ rep }) => {
    lancements.push(rep);
    events.push(`réparation ${rep.branche}`);
    return process.pid;
  };
  const notifier = (titre) => notifications.push(titre);
  // `deps` : ajoutés à ceux du banc (relance du train : outillage, relancer).
  const runTrain = ({ deps = {}, ...options } = {}) => publishGrouped({ cwd: main, say: (t) => said.push(t), write: () => {}, deps: { verify, recheck, publish, published, prepare, pause: async () => {}, lancerSuperviseur, notifier, veilleSysteme, ...deps }, ...options });
  return { ...repo, dir, events, verifies, lentes, rechecks, publishes, enLigne, said, lancements, notifications, veilleAppels, veilleVue, veilleTenue, runTrain };
}

export const cleanup = (root) => fs.rmSync(root, { recursive: true, force: true });

/** Un commit sur une branche existante (la réparation créée par le train), sans quitter proto/ecrans. */
export function commitSur(bench, branche, file, text) {
  bench.git('checkout', '-q', branche);
  const head = bench.commit(file, text, `${branche} : ${file}`);
  bench.git('checkout', '-q', 'proto/ecrans');
  return head;
}

/** La suite lente est rouge tant que la correction (repare-lente.txt) n'est pas dans l'arbre vérifié. */
export const lenteReparable = (_n, cwd) => fs.existsSync(path.join(cwd, 'repare-lente.txt'));
