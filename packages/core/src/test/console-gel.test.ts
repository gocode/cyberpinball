// La console d'administration interne (interne/gestion-retours) ne doit jamais se figer, même quand le poste travaille
// déjà beaucoup (fusions, publication, essais Electron en arrière-plan : constaté le 10/12/2026).
//
// Invariants fixés ici :
// - le processus principal (main.cjs) ne lance ni git ni commande synchrone, ne lit pas l'état du train lui-même
//   (train-vue.mjs fait du git et relit une dizaine de fichiers que le train réécrit sans cesse) et ne recharge pas
//   la page quand on la réaffiche, sauf si ses fichiers ont changé ;
// - l'état du train se lit dans un fil à part : si la lecture bloque (disque verrouillé), l'appel rend au bout de
//   quelques centaines de millisecondes la dernière lecture réussie, sans bloquer la boucle d'événements ;
// - un fil resté sans répondre est remplacé, et la lecture reprend.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import { REPO_ROOT } from './i18n-scan';

const DIR = path.join(REPO_ROOT, 'interne', 'gestion-retours');
const present = fs.existsSync(path.join(DIR, 'train-fond.cjs'));
const skip = !present && 'démonstration interne absente';
const req = createRequire(__filename);

test('main.cjs : rien de synchrone lourd sur le processus principal, la page n’est pas rechargée à chaque affichage', { skip }, () => {
  const source = fs.readFileSync(path.join(DIR, 'main.cjs'), 'utf8');
  // Les lectures de fichiers synchrones restent permises (une enveloppe en cache, un petit fichier) : ce qui bloque, ce sont les processus et l'état du train.
  for (const interdit of [/\bexecSync\b/, /\bexecFileSync\b/, /\bspawnSync\b/, /\.instantane\(/, /titresSessions\s*\(/, /\.reload\s*\(/]) {
    assert.doesNotMatch(source, interdit, `main.cjs ne doit pas contenir ${interdit}`);
  }
  assert.match(source, /creerTrainEnFond/, 'l’état du train se lit dans un fil à part');
  const secondeInstance = source.slice(source.indexOf("app.on('second-instance'"), source.indexOf("app.whenReady()"));
  assert.match(secondeInstance, /show\(\)/);
  assert.match(secondeInstance, /actualiserTout/, 'la page se met à jour en fond');
  assert.match(secondeInstance, /if \(modifiee\) fenetre\.webContents\.reloadIgnoringCache/, 'rechargée seulement si ses fichiers ont changé');
  assert.ok(secondeInstance.indexOf('show()') < secondeInstance.indexOf('pageModifiee'), 'la fenêtre apparaît avant toute lecture');
});

// 18/12/2026 : l'onglet Règles calculait l'avancement de tout le catalogue sur le processus principal (47 à 100 s,
// relancé toutes les 10 s pendant une production) : fenêtre grise, « Ne répond pas », chaque clic en attente.
test('main.cjs : les calculs de l’onglet Règles passent par leur fil, jamais par le processus principal', { skip }, () => {
  const source = fs.readFileSync(path.join(DIR, 'main.cjs'), 'utf8');
  for (const interdit of [/fiches\.avancement\(/, /fiches\.catalogue\(/, /fiches\.tableState\(/, /require\([^)]*suivi-fiches/, /work\.(online|sheet|lot)\(/]) {
    assert.doesNotMatch(source, interdit, `main.cjs ne doit pas contenir ${interdit} : à faire dans fiches-calcul.cjs`);
  }
  for (const nom of ['fiches', 'suivi', 'fiche']) assert.match(source, new RegExp(`fichesEnFond\\.demander\\('${nom}'`), `« ${nom} » se demande au fil`);
  assert.match(source, /garde\.suivre\(name/, 'chaque demande de la page est suivie par la garde des lenteurs');
});

test('calculs des fiches en fond : un calcul figé ne bloque pas la boucle, les demandes identiques n’en font qu’une, un fil muet est remplacé', { skip, timeout: 60_000 }, async () => {
  const { creerFichesEnFond } = req(path.join(DIR, 'fiches-fond.cjs')) as { creerFichesEnFond: (o: Record<string, unknown>) => { demander(quoi: string, args?: unknown): Promise<unknown>; arreter(): unknown } };
  const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'gel-fiches-'));
  const fichier = path.join(dossier, 'faux-worker.cjs');
  // « lent » fige le fil 1 s (comme un calcul sur un disque lent) ; « muet » ne répond jamais ; « compte » rend le nombre de calculs faits.
  fs.writeFileSync(
    fichier,
    `const { parentPort } = require('node:worker_threads');
     let n = 0;
     parentPort.on('message', ({ id, quoi }) => {
       n++;
       if (quoi === 'lent') Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1000);
       if (quoi === 'muet') return;
       parentPort.postMessage({ id, valeur: { quoi, n } });
     });`,
  );
  const fond = creerFichesEnFond({ dir: dossier, fichier, bloqueMs: 2500 });
  try {
    let retardMax = 0;
    let dernier = performance.now();
    const sonde = setInterval(() => {
      const now = performance.now();
      retardMax = Math.max(retardMax, now - dernier - 20);
      dernier = now;
    }, 20);
    const [a, b] = await Promise.all([fond.demander('lent', { x: 1 }), fond.demander('lent', { x: 1 })]);
    clearInterval(sonde);
    assert.equal(a, b, 'deux demandes identiques en cours : un seul calcul');
    assert.ok(retardMax < 200, `la boucle d’événements reste libre pendant le calcul (retard max ${Math.round(retardMax)} ms)`);

    await assert.rejects(fond.demander('muet'), /sans réponse/, 'un fil muet fait échouer la demande');
    const apres = (await fond.demander('compte')) as { n: number };
    assert.equal(apres.n, 1, 'un fil neuf répond ensuite');
  } finally {
    fond.arreter();
    fs.rmSync(dossier, { recursive: true, force: true });
  }
});

test('garde des lenteurs : un blocage du processus principal est noté avec la demande qui l’a causé', { skip, timeout: 20_000 }, async () => {
  const { creerGardeLenteurs } = req(path.join(DIR, 'lenteurs.cjs')) as { creerGardeLenteurs: (o: Record<string, unknown>) => { suivre<T>(nom: string, fn: () => T): Promise<T>; arreter(): void } };
  const notes: string[] = [];
  const garde = creerGardeLenteurs({ ecrire: (l: string) => notes.push(l), seuilBlocageMs: 500, seuilDemandeMs: 400, pasMs: 50 });
  try {
    await new Promise((r) => setTimeout(r, 120));
    await garde.suivre('fiches', () => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 900));
    await new Promise((r) => setTimeout(r, 200));
    assert.ok(notes.some((l) => /bloqué \d+ ms \(demandes : fiches\)/.test(l)), `blocage noté avec sa cause : ${notes.join(' | ')}`);
    assert.ok(notes.some((l) => /demande « fiches » : \d+ ms/.test(l)), 'la demande longue est notée');
    notes.length = 0;
    await garde.suivre('etat', () => 1);
    await new Promise((r) => setTimeout(r, 200));
    assert.deepEqual(notes, [], 'une demande rapide ne note rien');
  } finally {
    garde.arreter();
  }
});

function faussDepot(corps: string): string {
  const depot = fs.mkdtempSync(path.join(os.tmpdir(), 'gel-'));
  fs.mkdirSync(path.join(depot, 'scripts'));
  fs.writeFileSync(path.join(depot, 'scripts', 'train-vue.mjs'), corps);
  return depot;
}

test('l’état du train : lecture bloquée → dernière lecture rendue vite, boucle d’événements libre, fil remplacé', { skip, timeout: 60_000 }, async () => {
  const { creerTrainEnFond } = req(path.join(DIR, 'train-fond.cjs')) as { creerTrainEnFond: (o: Record<string, unknown>) => { lire(): Promise<{ vue?: { n: number }; age: number } | undefined>; arreter(): unknown } };
  // La lecture n° 3 se fige 4 s (comme un git sur un dépôt verrouillé) ; les autres répondent tout de suite.
  const depot = faussDepot(`
    import * as fs from 'node:fs';
    const compte = ${JSON.stringify(path.join(os.tmpdir(), `gel-${process.pid}.n`))};
    export function instantane() {
      const n = (fs.existsSync(compte) ? Number(fs.readFileSync(compte, 'utf8')) : 0) + 1;
      fs.writeFileSync(compte, String(n));
      if (n === 3) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 4000);
      return { n, maj: Date.now() };
    }
  `);
  const train = creerTrainEnFond({ depot, attenteMs: 300, bloqueMs: 1500 });
  try {
    const un = await train.lire();
    assert.equal(un?.vue?.n, 1, 'première lecture');
    const deux = await train.lire();
    assert.equal(deux?.vue?.n, 2);

    // La lecture n° 3 se fige : la boucle d'événements du processus principal doit rester libre.
    let retardMax = 0;
    let dernier = performance.now();
    const sonde = setInterval(() => {
      const now = performance.now();
      retardMax = Math.max(retardMax, now - dernier - 20);
      dernier = now;
    }, 20);
    const debut = performance.now();
    const gelee = await train.lire();
    const duree = performance.now() - debut;
    clearInterval(sonde);
    assert.ok(duree < 1000, `l’appel rend sans attendre le gel (${Math.round(duree)} ms)`);
    assert.equal(gelee?.vue?.n, 2, 'pendant le gel : la dernière lecture réussie');
    assert.ok(retardMax < 200, `la boucle d’événements n’est pas bloquée (retard max ${Math.round(retardMax)} ms)`);

    // Le fil bloqué est remplacé au-delà de bloqueMs ; la lecture reprend.
    await new Promise((r) => setTimeout(r, 1700));
    // Le fil neuf met un instant à se charger, plus long quand le poste est chargé : on attend qu'il réponde (10 s au plus).
    let apres = await train.lire();
    for (const fin = performance.now() + 10_000; (apres?.vue?.n ?? 0) < 4 && performance.now() < fin; ) {
      await new Promise((r) => setTimeout(r, 200));
      apres = await train.lire();
    }
    assert.ok((apres?.vue?.n ?? 0) >= 4, `la lecture reprend avec un fil neuf (n = ${apres?.vue?.n})`);
  } finally {
    train.arreter();
    fs.rmSync(depot, { recursive: true, force: true });
    fs.rmSync(path.join(os.tmpdir(), `gel-${process.pid}.n`), { force: true });
  }
});

// ---------------------------------------------------------------------------------------------------------------------
// Pilotage (interne/pilotage) : l'application de bureau qui réunit la console, les réseaux et Claude. Les mêmes règles
// valent pour toute l'appli, pas seulement pour la console : aucune commande synchrone sur le processus principal, et
// une voie Claude longue ne retient jamais l'autre.

const PILOTAGE = path.join(REPO_ROOT, 'interne', 'pilotage');
const presentPilotage = fs.existsSync(path.join(PILOTAGE, 'main.cjs'));
function ptyInstallee(): boolean {
  try {
    createRequire(path.join(PILOTAGE, 'main.cjs')).resolve('node-pty');
    return true;
  } catch {
    return false;
  }
}
const skipPilotage = !presentPilotage && 'Pilotage absent';

test('Pilotage : le processus principal (main, monter, voies) ne lance ni git ni commande synchrone', { skip: skipPilotage }, () => {
  for (const f of ['main.cjs', path.join('reseaux', 'monter.cjs'), path.join('claude', 'voies.cjs'), 'construire-core.mjs']) {
    const source = fs.readFileSync(path.join(PILOTAGE, f), 'utf8');
    assert.doesNotMatch(source, /execSync|execFileSync|spawnSync/, `${f} : pas de commande synchrone sur le processus principal`);
    assert.doesNotMatch(source, /\.reload\(/, `${f} : jamais de rechargement sans contrôle (reloadIgnoringCache seulement si les fichiers ont changé)`);
  }
  const main = fs.readFileSync(path.join(PILOTAGE, 'main.cjs'), 'utf8');
  assert.match(main, /CYBERPINBALL_CORE/, 'Pilotage pose le paquet unique de packages/core pour la console et ses fils');
  assert.match(main, /PILOTAGE_HOTE/, 'la console tourne en mode hébergé dans Pilotage');
});

test('Pilotage : la console hébergée est suivie par la garde des lenteurs et lit le paquet unique de packages/core', { skip: skipPilotage || skip }, () => {
  const source = fs.readFileSync(path.join(DIR, 'main.cjs'), 'utf8');
  assert.match(source, /process\.env\.CYBERPINBALL_CORE/, 'main.cjs de la console lit le paquet unique quand Pilotage le fournit');
  for (const f of [path.join('fiches', 'atelier.cjs'), path.join('fiches', 'suivi-fiches.cjs'), path.join('gestion-retours', 'fiches-calcul.cjs')]) {
    assert.match(fs.readFileSync(path.join(REPO_ROOT, 'interne', f), 'utf8'), /process\.env\.CYBERPINBALL_CORE/, `${f} lit le paquet unique (les fils héritent de la variable)`);
  }
});

test('Pilotage : deux voies Claude, chacune sa file : une voie longue ne bloque pas l’autre, et chaque file reste dans l’ordre', { skip: skipPilotage || !ptyInstallee() && 'dépendances de Pilotage non installées', timeout: 30_000 }, async () => {
  const { Voie } = req(path.join(PILOTAGE, 'claude', 'voies.cjs')) as { Voie: new (o: Record<string, unknown>) => { executer(t: string, c: () => unknown): Promise<unknown>; etatTravail(): { etat: string; attente: string[] }; _viaTerminal: (c: () => unknown) => Promise<unknown>; occupee: boolean } };
  const faire = (id: string) => new Voie({ id, titre: id, chrome: id === 'chrome', autorises: [], dossiers: { projet: os.tmpdir() }, lireRetour: () => undefined });
  const chrome = faire('chrome');
  const analyse = faire('analyse');
  // Le terminal est remplacé : une tâche « lente » dure 1,2 s, les autres rendent aussitôt.
  const sansTerminal = (ordre: string[]) => async (creer: () => unknown) => {
    const t = creer() as { titre: string; ms: number };
    await new Promise((r) => setTimeout(r, t.ms));
    ordre.push(t.titre);
    return t.titre;
  };
  const ordre: string[] = [];
  chrome._viaTerminal = sansTerminal(ordre);
  analyse._viaTerminal = sansTerminal(ordre);
  const lente = chrome.executer('lente', () => ({ titre: 'chrome-lente', ms: 1200 }));
  const suite = chrome.executer('suite', () => ({ titre: 'chrome-suite', ms: 10 }));
  const debut = performance.now();
  await analyse.executer('rapide', () => ({ titre: 'analyse-1', ms: 10 }));
  await analyse.executer('rapide 2', () => ({ titre: 'analyse-2', ms: 10 }));
  const duree = performance.now() - debut;
  assert.ok(duree < 600, `la voie Analyse n'attend pas la voie Chrome (${Math.round(duree)} ms)`);
  assert.ok(chrome.occupee && !analyse.occupee, 'Chrome travaille, Analyse est libre');
  assert.deepEqual(chrome.etatTravail().attente, ['suite'], 'la file de Chrome garde sa tâche suivante');
  await Promise.all([lente, suite]);
  assert.deepEqual(ordre, ['analyse-1', 'analyse-2', 'chrome-lente', 'chrome-suite'], 'chaque file reste dans l’ordre, les voies sont indépendantes');
});
