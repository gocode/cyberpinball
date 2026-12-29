// Fin de branche en une commande, depuis le worktree de la branche :
//   npm run fusionner                 -> vérifie la branche, la confie au train (fusion puis préversion)
//   npm run fusionner -- --leger      -> idem, la préversion refait les installeurs (Electron ou exécutable changés)
//   npm run fusionner -- --sans-publier
//
// Étapes, sans rien taper à la main :
// 1. Arbre propre exigé (tout est commité).
// 2. Intégration de proto/ecrans dans la branche ; dépendances (dependances.mjs) si le lockfile a changé. Conflit : arrêt,
//    la session le résout, commite et relance.
// 3. Vérification de branche : contrôles express et tests lents touchés par la branche
//    (scripts/avant-fusion.mjs). Si une vérification verte porte déjà sur le même travail (certificat),
//    seulement les contrôles sans tests et les tests touchés.
// 4. La branche, au commit vérifié, est confiée au train de fusion (scripts/publication-groupee.mjs),
//    lancé détaché s'il ne tourne pas : il la fusionne dans un candidat avec le reste du lot, passe la
//    suite complète une fois dessus, n'avance proto/ecrans que si elle est verte, puis publie la
//    préversion. Si la branche fait tomber le lot, elle est écartée avec sa cause (refus.json) et le
//    reste du lot part sans elle ; le refus s'affiche en tête de chaque npm run fusionner.
// 5. La commande attend le vrai résultat (jusqu'à 2 h) : fusionnée puis publiée (code 0), ou conflit, refus,
//    erreur, publication en échec (code 1). Lancée en arrière-plan, elle réveille la session à sa fin :
//    plus aucun blocage ne reste ignoré. Une note changements/*.md supprimée par une publication et retouchée
//    par la branche est résolue seule (scripts/conflit-notes.mjs).
// 6. Train à l'ARRÊT (rouge confirmé sur proto/ecrans, scripts/reparation.mjs) : la branche reste en file, la
//    commande ne lance pas le train et dit pourquoi il attend et vers quelle heure il reprendra ; ce temps ne
//    compte pas dans les 2 h (ARRET_MAX_MS au plus). Réparation abandonnée : elle le dit et rend 0, la branche
//    repartira seule à la levée de l'arrêt. Seule la branche de réparation passe pendant l'arrêt.
//
// Pourquoi (23/11/2026) : chaque session passait la suite lente complète (11 à 22 min à plusieurs),
// attendait la fabrication pour fusionner, puis la publication : 25 à 40 min pour une petite
// modification, et une session IA qui attend tout ce temps.

import { spawnSync } from 'node:child_process';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BASE, DUREE_FUSION_MS, REPO, announce, coordinationDir, currentBranch, git, mainDir, readCertificate, readQueue, recentFlaky, sleep, withdraw, workFingerprint,
} from './coordination.mjs';
import { printControles, rerunAlone, run, runControles } from './controles.mjs';
import { fichiersEnEchec, shortReport } from './sortie-tests.mjs';
import { collectTests } from './verifier.mjs';
import { passerPlaceAuTrain, runAvantFusion } from './avant-fusion.mjs';
import { resoudreConflitsSimples } from './conflit-notes.mjs';
import { installer as installerDependances } from './dependances.mjs';
import { bloqueesStatus, dropMerge, enqueueMerge, launchTrain, readMergeQueue, readTrainState, refusBrief, refusStatus, readRefus, requestLeger, trainHolder, trainStatus } from './publication-groupee.mjs';
import { arretStatus, arretTrain, repriseEstimee } from './reparation.mjs';

const iso = (ms) => new Date(ms).toISOString();
const hhmm = (d) => new Date(d).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
/** Attente de la fusion par le train quand il est libre ; au-delà, la session s'arrête sur « en file ». */
const ATTENTE_FUSION_MS = 3 * 60_000;
/** Durée maximale du suivi (file, fusion, publication) : au-delà, le processus rend la main en le disant. */
const SUIVI_MAX_MS = 120 * 60_000;
/** Attente plafonnée, arrêt du train compris : au-delà, la session rend la main (la branche reste en file). */
export const ARRET_MAX_MS = 4 * 3600_000;

const isAncestor = (sha, ref, cwd) => spawnSync('git', ['merge-base', '--is-ancestor', sha, ref], { cwd, windowsHide: true }).status === 0;
/** Le train relancé (outillage changé) reprend son verrou en quelques secondes : sans lui, on attend au plus ceci. */
export const SANS_TRAIN_MAX_MS = 3 * 60_000;

/**
 * Une préversion contient ce commit : le dernier commit « Version … » de BASE le contient. Le 26/12/2026 à 01 h 38, le
 * train s'est relancé (outillage changé) avant de publier le lot : sans verrou du train pendant cinq secondes, fusionner
 * a annoncé « la préversion contenant cette branche est publiée », alors qu'elle ne l'était pas.
 */
export function dansUnePreversion(head, main) {
  const version = spawnSync('git', ['log', '-1', '--format=%H', '--extended-regexp', '--grep=^Version [0-9]', BASE], { cwd: main, encoding: 'utf8', windowsHide: true }).stdout?.trim();
  return Boolean(version) && isAncestor(head, version, main);
}

/** Numéro de la première préversion qui contient ce commit (le plus ancien commit « Version … » de BASE qui en descend). */
export function premierePreversion(head, main) {
  const sujets = spawnSync('git', ['log', '--ancestry-path', '--reverse', '--format=%s', '--extended-regexp', '--grep=^Version [0-9]', `${head}..${BASE}`], { cwd: main, encoding: 'utf8', windowsHide: true }).stdout ?? '';
  return /^Version (\S+)/.exec(sujets.split(/\r?\n/)[0] ?? '')?.[1];
}

/**
 * La préversion qui contient ce commit est-elle en ligne, alors que le train tourne encore (lot suivant, suite lente) ?
 * Le 28/12/2026, la 0.3.1-essai.83 était en ligne à 00 h 24 et le fusionner de ses cinq branches attendait encore à
 * 00 h 47 que le train soit libre : un train qui enchaîne les lots retenait chaque session jusqu'à 2 h après sa
 * publication. Pas en ligne : son envoi encore ouvert, un envoi fini en échec, ou sa fabrication en cours (le commit
 * « Version … » existe déjà, l'envoi pas encore). Un train d'avant ce correctif laisse « envoi » au verrou jusqu'au lot
 * suivant : la commande attend alors comme avant.
 */
export function preversionEnLigne(head, main, chef) {
  if (!chef) return false;
  const version = premierePreversion(head, main);
  if (!version || chef.envoi === version) return false;
  if (chef.envoiFini?.version === version) return chef.envoiFini.ok === true;
  if (chef.phase === 'fabrication') {
    const derniere = spawnSync('git', ['log', '-1', '--format=%s', '--extended-regexp', '--grep=^Version [0-9]', BASE], { cwd: main, encoding: 'utf8', windowsHide: true }).stdout?.trim();
    if (derniere === `Version ${version}`) return false;
  }
  return true;
}

/** Réponse de `verifier` : l'intégration de proto/ecrans a changé l'outillage, la vérification se fait par un nouveau processus. */
const RELANCER = Symbol('relancer');
/** Réponse de `verifier` : proto/ecrans contient déjà tout le travail de la branche ; rien à vérifier ni à confier. */
const DEJA = Symbol('deja');

/**
 * Proto/ecrans contient-il déjà le commit de travail de `cwd` ? Rend la raison à dire, sinon undefined. Relu pendant
 * l'attente d'une place (avant-fusion.mjs, AttenteSansObjet) : une branche fusionnée entre-temps n'en prend plus.
 */
export function dejaDansBase(cwd) {
  if (!isAncestor('HEAD', BASE, cwd)) return undefined;
  return `Rien à vérifier : ${BASE} contient déjà tout le travail de cette branche (${git(['log', '-1', '--format=%h %s', 'HEAD'], cwd)}).`;
}

/**
 * Un autre fusionner (ou avant-fusion) de cette branche, vivant, dans la file des vérifications : l'entrée, sinon
 * undefined. Une seule vérification par branche : le 28/12/2026, un second fusionner lancé à 20 h 34 depuis le même
 * worktree, pendant que le premier vérifiait déjà (place tenue à 20 h 38), a attendu une place jusqu'à 22 h 20 et l'a
 * prise devant quatre branches, alors que le premier avait fait fusionner le travail à 22 h 06 (0.3.1-essai.97).
 */
export function autreVerification(branche, dir, pid = process.pid) {
  return readQueue(dir).find((e) => e.branche === branche && e.etape !== 'testee' && e.pid && e.pid !== pid);
}
/** Posée pour le processus relancé : il ne se relance pas une seconde fois. */
const RELANCE_ENV = 'CYBERPINBALL_FUSIONNER_RELANCE';

/**
 * L'intégration de proto/ecrans change-t-elle l'outillage de la vérification (scripts/, sans les tests) ? Ce processus a
 * chargé le code de la branche avant l'intégration : le 25/12/2026, le correctif de l'interblocage fusionné, les branches
 * qui l'intégraient vérifiaient encore avec l'ancien code, et le cycle pouvait se reformer.
 */
export function outillageChange(fichiers) {
  return fichiers.some((f) => f.startsWith('scripts/') && !f.endsWith('.test.mjs'));
}

/** Relance fusionner avec le code intégré (mêmes options, même sortie) ; rend son code de sortie. */
function relancerFusionner(cwd) {
  const r = spawnSync(process.execPath, [path.join(cwd, 'scripts', 'fusionner.mjs'), ...process.argv.slice(2)], { cwd, stdio: 'inherit', windowsHide: true, env: { ...process.env, [RELANCE_ENV]: '1' } });
  return r.status ?? 1;
}

/**
 * Vérifie la branche (intégration de proto/ecrans comprise). Rend le commit vérifié (sha), ou false. Ce commit est
 * celui qui est confié au train : fixé avant les tests, il est relu à la fin ; un commit fait pendant la vérification
 * n'est jamais confié sans avoir été vu (26/11/2026).
 */
async function verifier({ cwd, dir, branche, say }) {
  announce({ branche, etape: 'integration', finPrevue: iso(Date.now() + DUREE_FUSION_MS) }, dir);
  const before = git(['rev-parse', 'HEAD'], cwd);
  const merge = await run('git', ['merge', '--no-edit', BASE], { cwd });
  if (merge.code !== 0 && !resoudreConflitsSimples(cwd, { say }).resolu) {
    const conflicts = git(['diff', '--name-only', '--diff-filter=U'], cwd);
    say(`Conflit en intégrant ${BASE} :\n${conflicts.split('\n').map((f) => `  - ${f}`).join('\n')}\nRésous, commite (git commit --no-edit), puis relance npm run fusionner.`);
    return false;
  }
  const after = git(['rev-parse', 'HEAD'], cwd);
  // Intégration jusqu'au bout de proto/ecrans (branche déjà fusionnée, ou sans commit à elle) : rien à vérifier.
  if (dejaDansBase(cwd)) return DEJA;
  if (before !== after) {
    say(`${BASE} intégré (${git(['log', '-1', '--format=%s', BASE], cwd)}).`);
    const changed = git(['diff', '--name-only', before, after], cwd).split('\n');
    if (changed.includes('package-lock.json')) {
      // Réserve partagée de ce lockfile (liens physiques), npm ci seulement si aucun worktree ne l'a encore installé.
      say('Le lockfile a changé : dépendances (npm run dependances)…');
      try {
        await installerDependances(cwd, { say, journal: path.join(cwd, 'tmp', 'fusionner-npm-ci.txt') });
      } catch (error) {
        say(`Dépendances impossibles à installer : ${error instanceof Error ? error.message : error}`);
        return false;
      }
    }
    if (outillageChange(changed) && !process.env[RELANCE_ENV]) return RELANCER;
  }
  const cert = readCertificate(branche, dir);
  const head = git(['rev-parse', 'HEAD'], cwd);
  // Vérification ciblée : son commit est noté `commit` (avant-fusion.mjs), complète : `head`.
  if (cert && (cert.head ?? cert.commit) === head) {
    say('Vérification verte sur ce commit même : rien à revérifier.');
    return head;
  }
  if (cert && cert.empreinte === workFingerprint(cwd)) {
    // Le travail est celui de la vérification verte ; seul proto/ecrans a changé : contrôles sans
    // tests, puis les tests touchés par la branche.
    say('Vérification déjà verte pour ce travail : contrôles sans tests, puis les tests touchés par la branche.');
    const controles = await runControles({ cwd, say, tests: false });
    printControles(controles, say);
    if (!controles.ok) return false;
    const touched = await run(process.execPath, [path.join(cwd, 'scripts', 'verifier.mjs'), '--sans-build', '--modifies'], { cwd, log: path.join(cwd, 'tmp', 'fusionner-touches.txt'), timeoutMs: 15 * 60_000 });
    const stable = () => git(['rev-parse', 'HEAD'], cwd) === head;
    if (touched.code === 0) return stable() ? head : false;
    // Relance à part des seuls fichiers en échec, jamais une suite complète.
    // Un essai déclaré dans un module d'aide est rattaché aux fichiers de test qui l'importent (sortie-tests.mjs).
    const lus = fichiersEnEchec({ out: touched.out, files: collectTests(cwd).map((t) => t.file), cwd });
    const failing = [...new Set([...lus.fichiers, ...touched.hung])];
    if (lus.nonRattaches.length) {
      say(`Tests touchés : ${lus.nonRattaches.length} échec(s) dans un module d'aide sans fichier de test (${[...new Set(lus.nonRattaches.map((e) => e.module))].join(', ')} ; tmp/fusionner-touches.txt).`);
      return false;
    }
    if (!failing.length) {
      say('Tests touchés en échec sans fichier identifiable (tmp/fusionner-touches.txt).');
      return false;
    }
    const { failures } = await rerunAlone(failing, { cwd, say, prefix: 'fusionner-relance' });
    if (failures.length) {
      say(`Échecs confirmés :\n${failures.map((f) => `  ${f.file}\n${shortReport(f.details, 6)}`).join('\n')}`);
      return false;
    }
    return stable() ? head : false;
  }
  if (cert) say('Le travail a changé depuis la dernière vérification verte : nouvelle vérification.');
  const result = await runAvantFusion({ cwd, say, abandon: () => dejaDansBase(cwd), passerAuTrain: true });
  if (result.sansObjet) return DEJA;
  if (!result.ok) return false;
  // Le commit certifié est celui du début de la vérification ; s'il a bougé depuis, rien n'est confié.
  return git(['rev-parse', 'HEAD'], cwd) === result.head ? result.head : false;
}

/**
 * La branche est en file : le train est lancé s'il ne tourne pas, puis la session attend la fusion,
 * tant que le train est libre et au plus ATTENTE_FUSION_MS. Rend le code de sortie.
 */
export async function confier({ dir, main, branche, head, say, publier = true, wait = ATTENTE_FUSION_MS, suivi = SUIVI_MAX_MS, pas = 3000, arretMax = ARRET_MAX_MS, sansTrainMax = SANS_TRAIN_MAX_MS }) {
  const started = Date.now();
  let sansTrainDepuis = 0;
  let launches = 0;
  let lastLaunch = 0;
  let toldOld = false;
  let toldQueue = false;
  let lastNews = started;
  let fusionneeA = 0;
  // Le temps passé train à l'arrêt ne compte pas dans `wait` ni dans `suivi` (seulement dans `arretMax`).
  let arretDepuis = 0;
  let arretTotal = 0;
  let arretDit = 0;
  const ecoule = () => Date.now() - started - arretTotal - (arretDepuis ? Date.now() - arretDepuis : 0);
  for (;;) {
    const entry = readMergeQueue(dir).find((e) => e.branche === branche);
    if (entry?.etat === 'conflit') {
      dropMerge(branche, dir);
      say(`Conflit avec ce qui vient d'arriver sur ${BASE} : ${(entry.fichiers ?? []).join(', ')}. Rien n'a été fusionné : relance npm run fusionner (il intègre ${BASE}, tu résous, tu commites, tu relances).`);
      return 1;
    }
    if (entry?.etat === 'refusee') {
      dropMerge(branche, dir);
      const refus = readRefus(dir).find((r) => r.branche === branche);
      say(`Le train a ÉCARTÉ cette branche : sa suite complète tombe avec son travail (le lot sans elle passe). Rien n'a été fusionné.\n${refus ? refusBrief(refus) : (entry.fichiers ?? []).join(', ')}\nCorrige la cause, commite, relance npm run fusionner. Le refus reste affiché en tête de chaque npm run fusionner (et par npm run refus) tant que la branche n'est pas reconfiée.`);
      return 1;
    }
    if (entry?.etat === 'erreur') {
      dropMerge(branche, dir);
      say(`Le train n'a pas pu fusionner la branche :\n${entry.message ?? '?'}`);
      return 1;
    }
    if (!entry && isAncestor(head, BASE, main)) {
      if (!fusionneeA) {
        fusionneeA = Date.now();
        say(`Fusionnée dans ${BASE} (${git(['log', '-1', '--format=%h %s', BASE], main)}), après la porte rapide du lot (contrôles express et tests rapides) ; la suite lente complète passe ensuite sur ${BASE}, sans retarder la préversion.`);
        // La réparation d'un train à l'arrêt : la suite lente repasse avant toute préversion, le train conclut seul.
        if (arretTrain(dir)) {
          say(`Fusionnée pendant l'arrêt du train : la suite lente repasse sur ${BASE} pour le lever ; verte, le train reprend la file et publie. Suivi : npm run reparation, journal .git/coordination/train.txt.`);
          return 0;
        }
        if (!publier) {
          say('Le train a fini (--sans-publier). Rien d\'autre à faire ici.');
          return 0;
        }
        say('J\'attends la fin de la publication de la préversion pour te dire si elle est en ligne (journal : .git/coordination/train.txt).');
      }
      // Le suivi va jusqu'au bout : fusionnée ne suffit pas, la branche n'est utile que publiée (27/11/2026).
      // La suite lente passe après la publication : ni l'envoi fini, ni elle, ne retiennent la session (un envoi encore ouvert, si).
      const chef = trainHolder(dir);
      const lenteSeule = chef?.phase === 'lente' && !chef.envoi;
      // Sa préversion en ligne, la session a fini, même si le train enchaîne (lot suivant, suite lente).
      const enLigne = !lenteSeule && preversionEnLigne(head, main, chef);
      if (chef && !lenteSeule && !enLigne && ecoule() < suivi) {
        await sleep(pas);
        continue;
      }
      const etat = readTrainState(dir);
      // Seule compte une publication qui contient la branche : celle d'un lot d'avant, en échec juste après la fusion,
      // ne la concerne pas, le lot suivant l'emporte (29/12/2026 : quatre branches avaient lu « ÉCHOUÉ » pour la 0.3.1-essai.100).
      const sienne = !etat.publicationSha || isAncestor(head, etat.publicationSha, main);
      if (etat.publication === 'echec' && Date.parse(etat.date) >= fusionneeA - 60_000 && sienne) {
        const version = etat.publicationVersion ? `la ${etat.publicationVersion}` : 'la préversion';
        say(
          etat.publicationEnLigne
            ? `${version[0].toUpperCase()}${version.slice(1)}, qui contient ${branche}, est en ligne, mais un contrôle d'après publication a échoué (journal : .git/coordination/train.txt). Rien ne se relance sous le même numéro : la branche est fusionnée et publiée, la cause est à voir dans le journal.`
            : `La publication de ${version} a ÉCHOUÉ après la fusion de ${branche} (la branche, elle, est bien dans ${BASE}). Lance npm run publication-groupee depuis le dossier principal ; journal : .git/coordination/train.txt.`,
        );
        return 1;
      }
      // Publiée seulement si une préversion la contient : un train qui se relance, ou une suite lente d'un lot d'avant,
      // ne le disent pas.
      if (!dansUnePreversion(head, main)) {
        sansTrainDepuis = chef ? 0 : sansTrainDepuis || Date.now();
        const attendre = ecoule() < suivi && (chef || Date.now() - sansTrainDepuis < sansTrainMax);
        if (attendre) {
          await sleep(pas);
          continue;
        }
        say(`La branche est fusionnée dans ${BASE}, mais aucune préversion ne la contient encore : ${chef ? 'le train tourne encore' : 'le train ne tourne plus'}. Le prochain lot l'emporte ; s'il n'y en a pas, lance npm run publication-groupee depuis le dossier principal (journal : .git/coordination/train.txt).`);
        return 0;
      }
      say(enLigne ? `La préversion ${premierePreversion(head, main)}, qui contient cette branche, est en ligne ; le train continue avec la suite (si la suite lente tombe, il s'arrête, lance la réparation et le dit en tête de chaque npm run fusionner). Rien d'autre à faire ici.` : chef && !lenteSeule ? `Le train tourne encore après ${Math.round(suivi / 60_000)} min : la branche est fusionnée, je n'attends pas plus (journal : .git/coordination/train.txt).` : `${lenteSeule ? 'La préversion contenant cette branche est publiée ; la suite lente complète passe maintenant sur ' + BASE + ' (si elle tombe, le train s\'arrête, lance la réparation et le dit en tête de chaque npm run fusionner).' : 'Le train a fini : la préversion contenant cette branche est publiée.'} Rien d'autre à faire ici.`);
      return 0;
    }
    if (!entry) {
      say(`La branche n'est plus dans la file du train mais ${head.slice(0, 8)} n'est pas dans ${BASE} : relance npm run fusionner.`);
      return 1;
    }
    // Train à l'arrêt : la branche reste en file, le train n'est pas relancé pour elle (seule la réparation passe).
    const arret = arretTrain(dir);
    if (arret && !arret.permises.includes(branche)) {
      const now = Date.now();
      arretDepuis ||= now;
      if (arret.reparation?.etat === 'echec' && !arret.manuelle) {
        say(`${arretStatus(dir)}\nLa branche reste en file à ${head.slice(0, 8)} : le train la fusionnera seul à la levée de l'arrêt. Je n'attends pas ici la décision du mainteneur.`);
        return 0;
      }
      if (!arretDit) say(`En file, mais le train est à l'arrêt. ${arretStatus(dir)} J'attends ici sans rien relancer ; la branche partira seule à la reprise.`);
      else if (now - arretDit > 10 * 60_000) say(`Toujours à l'arrêt (reprise estimée vers ${hhmm(repriseEstimee(dir, now))}).`);
      if (!arretDit || now - arretDit > 10 * 60_000) arretDit = now;
      if (now - started > arretMax) {
        say(`J'attends depuis ${Math.round(arretMax / 3600_000)} h, train toujours à l'arrêt : je rends la main. La branche reste en file et partira seule à la reprise (npm run reparation).`);
        return 0;
      }
      await sleep(pas);
      continue;
    }
    if (arretDepuis) {
      arretTotal += Date.now() - arretDepuis;
      arretDepuis = 0;
      arretDit = 0;
      say('Arrêt du train levé : la branche repart.');
    }
    const holder = trainHolder(dir);
    if (!holder) {
      // Pas de train (ou il vient de finir sans voir cette branche) : on le lance, deux fois au plus.
      if (Date.now() - lastLaunch > 20_000) {
        if (launches >= 2) {
          say('Le train ne démarre pas : la branche reste en file. Lance npm run publication-groupee depuis le dossier principal, puis regarde .git/coordination/train.txt.');
          return 1;
        }
        const pid = launchTrain(main, { args: publier ? [] : ['--sans-publier'], dir });
        say(`Train lancé (processus ${pid}, détaché : il continue sans cette session).`);
        launches++;
        lastLaunch = Date.now();
      }
    } else if (!holder.phase) {
      // Publication groupée d'avant le train (sans file des fusions) : sa fin, puis le train.
      if (!toldOld) say(`Une publication groupée d'avant le train tourne (processus ${holder.pid}) : j'attends sa fin pour lancer le train.`);
      toldOld = true;
    } else if (['verification', 'recherche', 'fabrication'].includes(holder.phase) || ecoule() > wait) {
      const fin = holder.finPrevue ? `, fin prévue vers ${hhmm(holder.finPrevue)}` : '';
      const phase = { verification: 'suite complète du lot en cours', recherche: 'recherche de la branche qui fait tomber le lot', fabrication: 'fabrication de la préversion' }[holder.phase] ?? holder.phase ?? '?';
      // Le processus reste là jusqu'au vrai résultat (fusionnée et publiée, conflit, refus, erreur) : lancé en arrière-plan,
      // il réveille la session à sa fin. Avant : « En file », code 0, et personne n'apprenait un blocage (27/11/2026).
      if (!toldQueue) {
        toldQueue = true;
        say(`En file : le train est occupé (${phase}${fin}). Il fusionnera ${branche} (${head.slice(0, 8)}) dans le lot suivant, une fois la suite verte${publier ? ', puis la publiera' : ''}. Si le lot tombe à cause de cette branche, elle sera écartée avec sa cause ; les autres partent sans elle. J'attends le résultat ici et je le dirai : ne recommite pas sur cette branche d'ici là.`);
      } else if (Date.now() - lastNews > 10 * 60_000) {
        lastNews = Date.now();
        say(`Toujours en file (${phase}${fin}).`);
      }
      if (ecoule() > suivi) {
        say(`En file depuis ${Math.round(suivi / 60_000)} min : j'arrête d'attendre. Le train garde la branche ; vérifie .git/coordination/train.txt, ou relance npm run fusionner.`);
        return 0;
      }
    }
    await sleep(pas);
  }
}

/**
 * Les tests qui tombent le plus en ce moment (instables.json, 7 derniers jours), dits avant tout : une session voit
 * venir celui qui ralentira le train, et peut s'en charger (26/11/2026).
 */
export function flakyLine(recent) {
  if (!recent.length) return '';
  return `Tests instables des 7 derniers jours (tombés dans la suite complète, passés seuls) : ${recent.map((e) => `${e.test} (${e.fois} fois)`).join(', ')}.`;
}

export async function fusionner({ cwd = REPO, say = console.log, leger = false, publier = true } = {}) {
  const dir = coordinationDir(cwd);
  const main = mainDir(cwd);
  const branche = currentBranch(cwd);
  if (!branche || branche === BASE || path.resolve(cwd) === path.resolve(main)) {
    say(`Lance npm run fusionner depuis le worktree de la branche à fusionner (ici : ${branche || 'HEAD détachée'}, ${cwd}).`);
    return 1;
  }
  if (git(['status', '--porcelain', '--untracked-files=no'], cwd)) {
    say('Des modifications ne sont pas commitées : commite-les (ou mets-les de côté), puis relance.');
    return 1;
  }
  const flaky = flakyLine(recentFlaky(dir));
  if (flaky) say(`${flaky}\n`);
  const refuses = refusStatus(dir);
  if (refuses) say(`${refuses}\n`);
  const bloquees = bloqueesStatus(dir);
  if (bloquees) say(`${bloquees}\n`);
  const status = trainStatus(dir);
  if (status) say(`${status}\n`);
  const autre = autreVerification(branche, dir);
  if (autre) {
    say(`Un autre npm run fusionner de cette branche tourne déjà (processus ${autre.pid}, étape ${autre.etape ?? '?'}) : je n'en lance pas un second, qui revérifierait le même travail et prendrait une place de plus. Attends son résultat ; s'il ne répond plus, arrête-le (Stop-Process -Id ${autre.pid}), puis relance.`);
    return 1;
  }
  const previous = readMergeQueue(dir).find((e) => e.branche === branche);
  if (previous?.etat === 'en-file' && previous.head === git(['rev-parse', 'HEAD'], cwd)) {
    say('Cette branche est déjà dans la file du train, à ce commit.');
    return confier({ dir, main, branche, head: previous.head, say, publier });
  }
  if (previous) dropMerge(branche, dir);
  let head;
  try {
    head = await verifier({ cwd, dir, branche, say });
    withdraw(branche, dir);
    if (head === DEJA) {
      const version = premierePreversion(git(['rev-parse', 'HEAD'], cwd), main);
      say(`${dejaDansBase(cwd) ?? `${BASE} contient déjà ce travail.`} Rien n'est confié au train${version ? ` ; il est dans la préversion ${version}` : ''}.`);
      return 0;
    }
    if (head === RELANCER) {
      say(`Outillage de vérification changé par l'intégration de ${BASE} : je me relance avec le nouveau code.`);
      return relancerFusionner(cwd);
    }
    if (!head) {
      say('Rien n\'est confié au train : la vérification a échoué, ou le travail a bougé pendant qu\'elle tournait (relance npm run fusionner).');
      return 1;
    }
  } catch (error) {
    withdraw(branche, dir);
    throw error;
  }
  if (leger) requestLeger(branche, dir);
  // Le train va demander une place pour ce lot : la prochaine libérée est pour lui (avant-fusion.mjs, passerPlaceAuTrain).
  passerPlaceAuTrain(dir);
  enqueueMerge({ branche, head }, dir);
  say(`Vérifiée : ${branche} (${head.slice(0, 8)}) confiée au train de fusion.`);
  return confier({ dir, main, branche, head, say, publier });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exit(await fusionner({ leger: process.argv.includes('--leger'), publier: !process.argv.includes('--sans-publier') }));
}
