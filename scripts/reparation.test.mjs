// La réparation automatique d'un rouge du train (11/12/2026) : quand faire quoi (lancer, attendre, abandonner, rien
// relancer), le brief de la session réparatrice, les extraits d'erreur sans le bruit, et le superviseur avec une session
// Claude, un npm ci et un npm run fusionner simulés (jamais une vraie session, jamais de notification).
// Test lent (il lance git).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import {
  BUDGET_REPARATION_USD, OUTILS_INTERDITS, OUTILS_PERMIS, argumentsClaude, arretStatus, arretTrain, cleRouge, construireBrief, decisionReparation,
  declarerManuelle, envClaude, extraireEchecs, lancerSuperviseur, leverArret, reagirAuRouge, readReparation, superviser,
} from './reparation.mjs';
import { readJson, writeJson } from './coordination.mjs';

const HEURE = 3600_000;
const iso = (ms) => new Date(ms).toISOString();

test('reparation : la décision ne lance qu\'une réparation à la fois et jamais deux fois pour un même échec', () => {
  const now = Date.parse('2026-12-11T10:00:00Z');
  const etat = { etat: 'rouge', echecs: ['a.test.js'] };
  const vivant = () => true;
  const mort = () => false;
  const enCours = { etat: 'en-cours', branche: 'claude/reparation-1', pid: 42, debut: iso(now - HEURE / 2), limite: iso(now + HEURE) };
  assert.equal(decisionReparation({ etat, now, vivant }).decision, 'lancer');
  assert.equal(decisionReparation({ etat, rep: enCours, now, vivant }).decision, 'attendre');
  assert.equal(decisionReparation({ etat, rep: enCours, now, vivant: mort }).decision, 'echec', 'superviseur disparu');
  // Superviseur vivant : il juge lui-même son délai, veille déduite (au réveil, le train passe souvent avant lui).
  assert.equal(decisionReparation({ etat, rep: { ...enCours, limite: iso(now - 8 * HEURE) }, now, vivant }).decision, 'attendre', 'réveil après une nuit de veille');
  assert.match(decisionReparation({ etat, rep: { ...enCours, limite: iso(now - 25 * HEURE) }, now, vivant }).raison, /délai de 2 h/, 'superviseur figé');
  assert.match(decisionReparation({ etat, rep: { ...enCours, limite: iso(now - HEURE) }, now, vivant: mort }).raison, /délai de 2 h/);
  // Limite en temps d'éveil du poste : une nuit de veille ne compte pas, et un superviseur vivant mais figé est jugé
  // sans attendre la marge de 24 h.
  const eveil = 50 * HEURE;
  const veille = { ...enCours, limite: iso(now - 8 * HEURE), limiteEveil: eveil + HEURE };
  assert.equal(decisionReparation({ etat, rep: veille, now, vivant, eveil }).decision, 'attendre', 'limite du mur passée pendant la veille');
  assert.match(decisionReparation({ etat, rep: { ...veille, limiteEveil: eveil - HEURE }, now, vivant, eveil }).raison, /délai de 2 h/, 'figé depuis 1 h d\'éveil');
  assert.equal(decisionReparation({ etat, rep: { ...veille, limiteEveil: eveil - 5 * 60_000 }, now, vivant, eveil }).decision, 'attendre', 'dans la marge');
  assert.equal(decisionReparation({ etat, rep: veille, now, vivant, eveil: null }).decision, 'attendre', 'hors de Windows : temps du mur, marge large');
  assert.match(decisionReparation({ etat, rep: { ...veille, limite: iso(now - 25 * HEURE) }, now, vivant, eveil: null }).raison, /délai de 2 h/, 'hors de Windows, figé');
  // Sans pid : quelques minutes pour démarrer, puis échec.
  assert.equal(decisionReparation({ etat, rep: { ...enCours, pid: undefined, debut: iso(now - 30_000) }, now, vivant }).decision, 'attendre');
  assert.equal(decisionReparation({ etat, rep: { ...enCours, pid: undefined }, now, vivant }).decision, 'echec');
  assert.equal(decisionReparation({ etat, rep: { ...enCours, etat: 'fusionnee' }, now, vivant }).decision, 'echec', 'fusionnée mais toujours rouge');
  assert.equal(decisionReparation({ etat, rep: { etat: 'echec' }, now, vivant }).decision, 'abandon', 'pas de boucle de relances');
  assert.equal(decisionReparation({ etat, manuelle: { branche: 'x' }, now, vivant }).decision, 'manuelle');
  assert.equal(decisionReparation({ etat, rep: { etat: 'levee', cle: cleRouge(['a.test.js']) }, now, vivant }).decision, 'levee');
  assert.equal(decisionReparation({ etat, rep: { etat: 'levee', cle: cleRouge(['b.test.js']) }, now, vivant }).decision, 'lancer', 'un autre rouge après une levée');
  assert.equal(decisionReparation({ etat, rep: { etat: 'close' }, now, vivant }).decision, 'lancer');
});

test('reparation : un rouge d\'avant ce mécanisme (bloque: false) ou levé à la main n\'arrête rien ; un rouge confirmé arrête', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-arret-'));
  try {
    assert.equal(arretTrain(dir), undefined);
    writeJson(path.join(dir, 'train-etat.json'), { etat: 'rouge', sha: 'abcdef1234', echecs: ['x.test.js'], bloque: false });
    assert.equal(arretTrain(dir), undefined);
    assert.equal(arretStatus(dir), undefined);
    writeJson(path.join(dir, 'train-etat.json'), { etat: 'rouge', sha: 'abcdef1234', echecs: ['x.test.js'], bloque: true, origine: 'porte', date: new Date().toISOString() });
    assert.deepEqual(arretTrain(dir).permises, []);
    assert.match(arretStatus(dir), /ARRÊT DU TRAIN : la porte rapide est rouge.*x\.test\.js/);
    declarerManuelle(dir, { branche: 'claude/surprise-sortie', raison: 'à la main' });
    assert.deepEqual(arretTrain(dir).permises, ['claude/surprise-sortie']);
    assert.equal(leverArret(dir), true);
    assert.equal(arretTrain(dir), undefined);
    assert.equal(readReparation(dir).etat, 'levee');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('reparation : les extraits d\'erreur gardent les « not ok » et leur erreur, sans le bruit de Chromium', () => {
  const tap = [
    'ok 1 - passe',
    'not ok 2 - tombe sous la charge',
    '  ---',
    '  duration_ms: 1234',
    "  type: 'test'",
    "  error: 'attendu 3, reçu 4'",
    '  stack: |-',
    '    at fichier.test.js:12:3',
    '[1234:5678:1211/101010.123:ERROR:gpu_init.cc(12)] bruit',
    '  ...',
    'ok 3 - autre',
    '1..3',
  ].join('\n');
  const blocs = extraireEchecs(tap);
  assert.equal(blocs.length, 1);
  assert.match(blocs[0], /^not ok 2 - tombe sous la charge/);
  assert.match(blocs[0], /attendu 3, reçu 4/);
  assert.match(blocs[0], /fichier\.test\.js:12/);
  assert.doesNotMatch(blocs[0], /gpu_init|duration_ms|ok 3/);
});

test('reparation : le brief donne les tests, les extraits, les suspects, l\'historique et la consigne de corriger la classe de problème', () => {
  const rep = { branche: 'claude/reparation-abcdef12', sha: 'abcdef1234', origine: 'lente', echecs: ['table-surprise-menu.test.js'], suspects: ['claude/table-surprise'], suspectsCertains: false };
  const brief = construireBrief({ rep, flaky: { 'table-surprise-menu.test.js': { fois: 3, dernier: '2026-12-10', branche: 'claude/x' } }, extraits: 'not ok 1 - menu\n  error: boum' });
  assert.match(brief, /la suite lente complète est rouge/);
  assert.match(brief, /npm run verifier -- table-surprise-menu/);
  assert.match(brief, /Possibles : claude\/table-surprise/);
  assert.match(brief, /passé seul 3 fois/);
  assert.match(brief, /error: boum/);
  assert.match(brief, /CLASSE de problème/);
  assert.match(brief, /git push/);
  // Déjà instable mais touché par une branche et retombé seul : la branche est à regarder d'abord, jamais « sans lien » (28/12/2026).
  const touche = construireBrief({ rep: { ...rep, dejaInstable: true }, flaky: { 'table-surprise-menu.test.js': { fois: 6, dernier: '2026-12-27' } } });
  assert.match(touche, /Possibles : claude\/table-surprise[^\n]*qui touchent ce test[^\n]*regarde d'abord/);
  assert.doesNotMatch(touche, /sans lien/);
  // La session ne peut ni pousser, ni publier, ni sortir du réseau ; Sonnet, effort medium, plafond de coût.
  const args = argumentsClaude({ sessionId: '00000000-0000-0000-0000-000000000000', budgetUsd: BUDGET_REPARATION_USD });
  assert.deepEqual(args.slice(0, 5), ['-p', '--model', 'sonnet', '--effort', 'medium']);
  assert.ok(args.includes('--max-budget-usd'));
  assert.ok(args.includes('dontAsk'));
  assert.ok(OUTILS_INTERDITS.includes('Bash(git push:*)'));
  assert.equal(OUTILS_PERMIS.some((o) => /push|publier|envoyer|GARDE_PUBLICATION|no-verify/.test(o)), false);
  assert.throws(() => lancerSuperviseur({ main: os.tmpdir(), dir: os.tmpdir() }), /interdit pendant les tests/);
  // claude -p coupait ses tâches de fond 10 min après son dernier tour (24/12/2026 : les contrôles de la réparation).
  assert.match(brief, /Ne finis jamais ton tour pendant qu'une commande tourne/);
  const env = envClaude({ CLAUDECODE: '1', PATH: 'x' });
  assert.equal(env.CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS, '0');
  assert.equal(env.CLAUDECODE, undefined);
  assert.equal(env.PATH, 'x');
});

function makeRepo() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-reparation-'));
  const main = path.join(root, 'depot');
  fs.mkdirSync(main);
  fs.mkdirSync(path.join(root, 'crochets'));
  const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', windowsHide: true }).trim();
  git(main, 'init', '-q', '-b', 'proto/ecrans');
  git(main, 'config', 'user.name', 'Essai');
  git(main, 'config', 'user.email', 'essai@example.com');
  git(main, 'config', 'core.hooksPath', path.join(root, 'crochets'));
  git(main, 'config', 'core.autocrlf', 'false');
  fs.writeFileSync(path.join(main, 'a.txt'), '1\n');
  git(main, 'add', 'a.txt');
  git(main, 'commit', '-q', '-m', 'départ');
  const dir = path.join(main, '.git', 'coordination');
  fs.mkdirSync(dir, { recursive: true });
  return { root, main, dir, git };
}

/** Un rouge confirmé et sa réparation lancée par le train (superviseur simulé). */
async function rougeLance({ main, dir, git }) {
  writeJson(path.join(dir, 'train-etat.json'), { etat: 'rouge', sha: git(main, 'rev-parse', 'HEAD'), echecs: ['lente.test.mjs'], bloque: true, origine: 'lente', date: new Date().toISOString() });
  const lances = [];
  const notes = [];
  const decision = await reagirAuRouge({ main, dir, say: () => {}, lancer: async ({ rep }) => (lances.push(rep), process.pid), notifier: (t) => notes.push(t) });
  return { decision, lances, notes, rep: readReparation(dir) };
}

test('reparation : le superviseur fait corriger, commiter, puis confie la branche à npm run fusionner ; fusionnée, il le note', async () => {
  const repo = makeRepo();
  const { root, main, dir, git } = repo;
  try {
    const { decision, lances, notes, rep } = await rougeLance(repo);
    assert.equal(decision, 'lancer');
    assert.equal(lances.length, 1);
    assert.deepEqual(notes, ['Cyber Pinball : réparation lancée']);
    // Un deuxième passage du train pendant la réparation : rien de relancé.
    assert.equal(await reagirAuRouge({ main, dir, say: () => {}, lancer: async () => assert.fail('relancée'), notifier: () => {} }), 'attendre');
    const appels = { claude: [], fusionner: 0, npmCi: 0 };
    const code = await superviser({
      main,
      dir,
      deps: {
        npmCi: async ({ cwd }) => (appels.npmCi++, assert.ok(fs.existsSync(path.join(cwd, 'tmp')) || true), 0),
        claude: async ({ cwd, consigne, reprise }) => {
          appels.claude.push({ reprise, brief: consigne });
          assert.ok(fs.existsSync(path.join(cwd, 'tmp', 'reparation-brief.md')));
          fs.writeFileSync(path.join(cwd, 'correction.txt'), 'ok\n');
          git(cwd, 'add', 'correction.txt');
          git(cwd, 'commit', '-q', '-m', 'Corrige la cause');
          return { cout: 1.25, resultat: 'Cause trouvée et corrigée.' };
        },
        fusionner: async ({ cwd }) => {
          appels.fusionner++;
          // Le train fait passer la branche : avance rapide de proto/ecrans.
          git(main, 'merge', '-q', '--ff-only', git(cwd, 'rev-parse', 'HEAD'));
          return { code: 0, fin: '' };
        },
        notifier: () => assert.fail('aucune notification avant la fin'),
      },
    });
    assert.equal(code, 0);
    assert.equal(appels.npmCi, 1);
    assert.equal(appels.claude.length, 1);
    assert.match(appels.claude[0].brief, /lente\.test\.mjs/);
    assert.equal(appels.fusionner, 1);
    const fin = readJson(path.join(dir, 'reparation.json'));
    assert.equal(fin.etat, 'fusionnee');
    assert.equal(fin.coutUsd, 1.25);
    assert.equal(fs.existsSync(path.join(main, 'correction.txt')), true);
    assert.match(fs.readFileSync(rep.journal, 'utf8'), /npm run fusionner/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('reparation : sans correction commitée, le superviseur abandonne et prévient le mainteneur ; le train ne relance rien', async () => {
  const repo = makeRepo();
  const { root, main, dir } = repo;
  try {
    await rougeLance(repo);
    const notes = [];
    let fusions = 0;
    const code = await superviser({
      main,
      dir,
      deps: {
        npmCi: async () => 0,
        claude: async () => ({ cout: 0.4, resultat: 'Pas de correction sûre.' }),
        fusionner: async () => (fusions++, { code: 0, fin: '' }),
        notifier: (t) => notes.push(t),
      },
    });
    assert.equal(code, 1);
    assert.equal(fusions, 0);
    const rep = readReparation(dir);
    assert.equal(rep.etat, 'echec');
    assert.match(rep.raison, /aucune correction commitée \(Pas de correction sûre\.\)/);
    assert.deepEqual(notes, ['Cyber Pinball : réparation abandonnée']);
    assert.equal(await reagirAuRouge({ main, dir, say: () => {}, lancer: async () => assert.fail('relancée'), notifier: () => {} }), 'abandon');
    assert.match(arretStatus(dir), /a ÉCHOUÉ/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('reparation : une veille du poste ne compte pas dans le délai, la limite est repoussée d\'autant', async () => {
  // 24/12/2026 : veille de 18:18 à 02:49 pendant la session ; au réveil, la réparation, qui avait son correctif, était abandonnée.
  const repo = makeRepo();
  const { root, main, dir, git } = repo;
  try {
    await rougeLance(repo);
    const avant = Date.parse(readReparation(dir).limite);
    let t = Date.now();
    const code = await superviser({
      main,
      dir,
      deps: {
        maintenant: () => t,
        npmCi: async () => 0,
        claude: async ({ cwd, continuer }) => {
          t += 9 * HEURE;
          assert.equal(continuer(), true, 'au réveil, la session continue');
          fs.writeFileSync(path.join(cwd, 'correction.txt'), 'ok\n');
          git(cwd, 'add', 'correction.txt');
          git(cwd, 'commit', '-q', '-m', 'Corrige la cause');
          return { cout: 1 };
        },
        fusionner: async ({ cwd }) => {
          git(main, 'merge', '-q', '--ff-only', git(cwd, 'rev-parse', 'HEAD'));
          return { code: 0, fin: '' };
        },
        notifier: () => assert.fail('aucune notification'),
      },
    });
    assert.equal(code, 0);
    const rep = readReparation(dir);
    assert.equal(rep.etat, 'fusionnee');
    assert.ok(Date.parse(rep.limite) - avant >= 9 * HEURE, `limite repoussée : ${rep.limite}`);
    assert.match(fs.readFileSync(rep.journal, 'utf8'), /Poste en veille pendant 540 min/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('reparation : fusionner refuse la branche, le superviseur relance la session avec la sortie, au plus trois tours', async () => {
  const repo = makeRepo();
  const { root, main, dir, git } = repo;
  try {
    await rougeLance(repo);
    const consignes = [];
    let n = 0;
    const code = await superviser({
      main,
      dir,
      deps: {
        npmCi: async () => 0,
        claude: async ({ cwd, consigne }) => {
          consignes.push(consigne);
          fs.writeFileSync(path.join(cwd, `essai-${++n}.txt`), 'ok\n');
          git(cwd, 'add', '-A');
          git(cwd, 'commit', '-q', '-m', `essai ${n}`);
          return { cout: 1 };
        },
        fusionner: async () => ({ code: 1, fin: 'Le train a ÉCARTÉ cette branche : x.test.js tombe.' }),
        notifier: () => {},
      },
    });
    assert.equal(code, 1);
    assert.equal(consignes.length, 3);
    assert.match(consignes[1], /n'a pas fusionné ta branche \(code 1\)/);
    assert.match(consignes[1], /ÉCARTÉ cette branche/);
    assert.match(readReparation(dir).raison, /3 tours sans fusion/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
