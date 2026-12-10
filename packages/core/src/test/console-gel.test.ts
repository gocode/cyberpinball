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
    await train.lire(); // démarre le fil neuf (qui met un instant à se charger)
    await new Promise((r) => setTimeout(r, 800));
    const apres = await train.lire();
    assert.ok((apres?.vue?.n ?? 0) >= 4, `la lecture reprend avec un fil neuf (n = ${apres?.vue?.n})`);
  } finally {
    train.arreter();
    fs.rmSync(depot, { recursive: true, force: true });
    fs.rmSync(path.join(os.tmpdir(), `gel-${process.pid}.n`), { force: true });
  }
});
