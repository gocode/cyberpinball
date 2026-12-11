// Onglet Statistiques de la console d'administration : ce qui relit les données (interne/gestion-retours/statistiques-chargeur.js).
//
// Il fallait relancer la console pour voir les chiffres, l'affichage restait partiel, et l'écran annonçait une relecture
// toutes les 45 s alors que la dernière datait de 20 min. Une cause par essai :
// - une lecture qui n'arrive jamais ne bloque plus les suivantes (délai maximal) ;
// - une lecture qui échoue ou lève une exception relance la boucle, vite d'abord, puis à la cadence ;
// - un affichage qui plante ne casse ni la lecture ni la boucle ;
// - rien n'est lu fenêtre masquée ou onglet quitté, et tout est relu dès le retour ;
// - une mise en veille (minuterie perdue, horloge qui saute) ne laisse pas la boucle arrêtée ;
// - un bloc qui échoue ne touche pas les autres ;
// - l'heure affichée est celle des données reçues : un échec ne la change pas, et des chiffres trop vieux sont dits périmés ;
// - Actualiser repart d'une lecture neuve même quand une autre est bloquée.
// Aucun vrai minuteur : une horloge simulée, avancée à la main.

import assert from 'node:assert/strict';
import * as path from 'node:path';
import { test } from 'node:test';
import { REPO_ROOT } from './i18n-scan';

interface Etat {
  nom: string;
  statut: 'attente' | 'chargement' | 'ok' | 'erreur';
  donnees: unknown;
  recu: number;
  age: number | undefined;
  erreur: string | undefined;
  echecs: number;
  lectures: number;
  prochain: number;
  perime: boolean;
  enPause: boolean;
  erreurAffichage: string | undefined;
}
interface Source {
  etat(): Etat;
  lire(o?: { force?: boolean }): Promise<void>;
  demarrer(): void;
  arreter(): void;
  reveiller(): void;
  vider(): void;
}
interface Module {
  creerSource(o: Record<string, unknown>): Source;
  duree(ms: number): string;
  REPRISES_MS: number[];
}
const { creerSource, duree, REPRISES_MS } = require(path.join(REPO_ROOT, 'interne', 'gestion-retours', 'statistiques-chargeur.js')) as Module;

const SEC = 1000;
const CADENCE = 45 * SEC;
const DELAI = 20 * SEC;

/** Une horloge simulée : `avancer` déclenche les minuteries échues dans l'ordre, `sauter` avance sans rien déclencher (veille). */
function horloge() {
  let t = 1_000_000;
  let id = 0;
  const file = new Map<number, { at: number; fn: () => void }>();
  const vider = async () => {
    for (let i = 0; i < 30; i++) await Promise.resolve();
  };
  return {
    maintenant: () => t,
    minuteur: {
      setTimeout: (fn: () => void, ms: number) => {
        const i = ++id;
        file.set(i, { at: t + ms, fn });
        return i;
      },
      clearTimeout: (i: number) => void file.delete(i),
    },
    minuteries: () => file.size,
    perdreLesMinuteries: () => file.clear(),
    async avancer(ms: number) {
      const fin = t + ms;
      for (;;) {
        await vider();
        const suivante = [...file.entries()].filter(([, x]) => x.at <= fin).sort((a, b) => a[1].at - b[1].at)[0];
        if (!suivante) break;
        t = Math.max(t, suivante[1].at);
        file.delete(suivante[0]);
        suivante[1].fn();
      }
      await vider();
      t = Math.max(t, fin);
    },
    sauter(ms: number) {
      t += ms;
    },
  };
}

function source(h: ReturnType<typeof horloge>, charger: () => Promise<unknown>, extra: Record<string, unknown> = {}) {
  return creerSource({ nom: 'essai', charger, toutesLesMs: CADENCE, delaiMs: DELAI, maintenant: h.maintenant, minuteur: h.minuteur, ...extra });
}

test('une lecture qui n’arrive jamais est abandonnée au délai maximal et n’empêche pas la suivante', async () => {
  const h = horloge();
  let appels = 0;
  const s = source(h, () => {
    appels++;
    return appels === 1 ? new Promise(() => {}) : Promise.resolve({ n: appels });
  });
  s.demarrer();
  await h.avancer(DELAI - SEC);
  assert.equal(s.etat().statut, 'chargement', 'encore en attente avant le délai');
  await h.avancer(2 * SEC);
  assert.equal(s.etat().statut, 'erreur');
  assert.match(s.etat().erreur ?? '', /pas de réponse après 20 s/);
  await h.avancer(REPRISES_MS[0]!);
  assert.equal(s.etat().statut, 'ok', 'la reprise suit l’abandon, sans que personne ait rien relancé');
  assert.deepEqual(s.etat().donnees, { n: 2 });
});

test('une lecture qui échoue ou lève une exception relance la boucle : reprises rapides, puis la cadence', async () => {
  const h = horloge();
  const dates: number[] = [];
  let echecs = 0;
  const s = source(h, () => {
    dates.push(h.maintenant());
    if (echecs < 6) {
      echecs++;
      if (echecs % 2) throw new Error('exception synchrone');
      return Promise.reject(new Error('HTTP 503'));
    }
    return Promise.resolve('ok');
  });
  s.demarrer();
  await h.avancer(5 * 60 * SEC);
  const ecarts = dates.slice(1).map((d, i) => d - dates[i]!);
  assert.deepEqual(ecarts.slice(0, 6), [2000, 5000, 15_000, 30_000, 30_000, 30_000], 'reprises rapides, puis une lecture toutes les 30 s tant que ça échoue');
  assert.equal(s.etat().statut, 'ok');
  assert.equal(s.etat().echecs, 0, 'une lecture réussie remet le compte à zéro');
  assert.ok(ecarts.slice(6).length >= 3 && ecarts.slice(6).every((e) => e === CADENCE), 'après la première réussite, la cadence normale, sans jamais s’arrêter');
});

test('au moment où l’échec est annoncé, l’heure du prochain essai est déjà la bonne (pas celle de la lecture précédente)', async () => {
  const h = horloge();
  const vus: { statut: string; dans: number }[] = [];
  const s = source(h, () => Promise.reject(new Error('HTTP 503')), { surChangement: (e: { statut: string; prochain: number }) => vus.push({ statut: e.statut, dans: e.prochain - h.maintenant() }) });
  s.demarrer();
  await h.avancer(SEC);
  const echec = vus.find((v) => v.statut === 'erreur');
  assert.ok(echec, 'l’échec est annoncé');
  assert.equal(echec.dans, REPRISES_MS[0], 'prochain essai dans 2 s, annoncé avec l’échec');
});

test('un affichage qui plante est signalé mais ne casse ni la lecture ni la boucle', async () => {
  const h = horloge();
  let rendus = 0;
  const s = source(h, () => Promise.resolve({ n: ++rendus }), {
    surChangement: (e: Etat) => {
      if (e.statut === 'ok') throw new Error('carte mal formée');
    },
  });
  s.demarrer();
  await h.avancer(3 * CADENCE);
  const e = s.etat();
  assert.equal(e.statut, 'ok');
  assert.ok(e.lectures >= 3, 'la lecture continue malgré l’affichage cassé');
  assert.equal(e.erreurAffichage, 'carte mal formée');
  assert.deepEqual(e.donnees, { n: e.lectures }, 'les chiffres reçus sont gardés');
});

test('rien n’est lu quand la fenêtre est masquée ou l’onglet quitté ; tout est relu au retour', async () => {
  const h = horloge();
  let visible = true;
  let appels = 0;
  const s = source(h, () => Promise.resolve(++appels), { actif: () => visible });
  s.demarrer();
  await h.avancer(CADENCE + SEC);
  const avant = appels;
  assert.ok(avant >= 2);
  visible = false;
  await h.avancer(30 * 60 * SEC);
  assert.equal(appels, avant, 'pas une lecture en une demi-heure de fenêtre masquée : la base n’est pas relue pour rien');
  assert.equal(s.etat().enPause, true);
  assert.ok(h.minuteries() > 0, 'la boucle continue de veiller');
  visible = true;
  s.reveiller();
  await h.avancer(SEC);
  assert.equal(appels, avant + 1, 'relu dès que la fenêtre revient, sans attendre la minuterie');
  assert.equal(s.etat().enPause, false);
});

test('une mise en veille ne laisse pas la boucle arrêtée : minuterie perdue, ou horloge qui saute', async () => {
  const h = horloge();
  let appels = 0;
  const s = source(h, () => Promise.resolve(++appels));
  s.demarrer();
  await h.avancer(CADENCE + SEC);
  const avant = appels;
  // Le poste dort : la minuterie est perdue et vingt minutes passent.
  h.perdreLesMinuteries();
  h.sauter(20 * 60 * SEC);
  s.reveiller();
  await h.avancer(SEC);
  assert.equal(appels, avant + 1, 'relue au réveil');
  await h.avancer(CADENCE + SEC);
  assert.equal(appels, avant + 2, 'et la boucle repart à sa cadence');
  // Autre forme : la minuterie existe mais n’a pas tiré pendant la veille (horloge qui saute).
  h.sauter(20 * 60 * SEC);
  s.reveiller();
  await h.avancer(SEC);
  assert.equal(appels, avant + 3);
});

test('un bloc qui échoue ne touche pas les autres', async () => {
  const h = horloge();
  let n = 0;
  const casse = source(h, () => Promise.reject(new Error('HTTP 500')));
  const sain = source(h, () => Promise.resolve(++n));
  casse.demarrer();
  sain.demarrer();
  await h.avancer(5 * 60 * SEC);
  assert.equal(casse.etat().statut, 'erreur');
  assert.equal(sain.etat().statut, 'ok');
  assert.ok(sain.etat().lectures >= 6, 'le bloc sain garde sa cadence de 45 s');
  assert.equal(sain.etat().echecs, 0);
});

test('l’heure affichée est celle des données reçues : un échec ne la change pas, et des chiffres trop vieux sont périmés', async () => {
  const h = horloge();
  let marche = true;
  const s = source(h, () => (marche ? Promise.resolve({ v: 1 }) : Promise.reject(new Error('HTTP 503'))));
  s.demarrer();
  await h.avancer(SEC);
  const recu = s.etat().recu;
  assert.equal(recu, h.maintenant() - SEC, 'l’heure de réception, pas celle de la dernière tentative');
  marche = false;
  await h.avancer(CADENCE + 5 * SEC);
  let e = s.etat();
  assert.equal(e.statut, 'erreur');
  assert.equal(e.recu, recu, 'l’échec ne rafraîchit pas l’heure');
  assert.deepEqual(e.donnees, { v: 1 }, 'les derniers chiffres reçus restent affichés');
  assert.equal(e.perime, false, 'un échec récent : encore frais');
  await h.avancer(20 * 60 * SEC);
  e = s.etat();
  assert.equal(e.perime, true, 'vingt minutes sans lecture réussie : périmé, et la page doit le dire');
  assert.equal(e.age, h.maintenant() - recu);
  assert.equal(duree(e.age ?? 0), '20 min');
  assert.equal(duree(45 * SEC), '45 s');
  assert.equal(duree(3_725_000), '1 h 02');
  marche = true;
  await h.avancer(CADENCE);
  assert.equal(s.etat().perime, false, 'la lecture suivante réussie efface l’avertissement');
});

test('Actualiser repart d’une lecture neuve même quand une autre est bloquée, et l’ancienne n’écrit plus rien', async () => {
  const h = horloge();
  const reponses: Array<(v: unknown) => void> = [];
  const s = source(h, () => new Promise((ok) => reponses.push(ok)));
  s.demarrer();
  await h.avancer(5 * SEC);
  assert.equal(s.etat().statut, 'chargement');
  void s.lire({ force: true });
  await h.avancer(SEC);
  assert.equal(reponses.length, 2, 'une deuxième lecture a bien été lancée');
  reponses[1]!('neuf');
  await h.avancer(SEC);
  assert.deepEqual(s.etat().donnees, 'neuf');
  reponses[0]!('ancien'); // la première finit enfin : elle ne doit rien écraser
  await h.avancer(SEC);
  assert.deepEqual(s.etat().donnees, 'neuf');
  // Sans force, une lecture en cours est rejointe, pas doublée.
  let appels = 0;
  const t = source(h, () => (++appels, new Promise(() => {})));
  void t.lire();
  void t.lire();
  await h.avancer(SEC);
  assert.equal(appels, 1);
});

test('une lecture bloquée au-delà du délai est reprise au réveil de la page', async () => {
  const h = horloge();
  let appels = 0;
  const s = source(h, () => (++appels === 1 ? new Promise(() => {}) : Promise.resolve('ok')));
  s.demarrer();
  h.perdreLesMinuteries(); // la minuterie d’abandon est perdue elle aussi (veille)
  h.sauter(10 * 60 * SEC);
  s.reveiller();
  await h.avancer(SEC);
  assert.equal(appels, 2);
  assert.equal(s.etat().statut, 'ok');
});

test('vider oublie les chiffres d’une autre période et la lecture en cours', async () => {
  const h = horloge();
  let periode = 30;
  const s = source(h, () => Promise.resolve({ periode }));
  s.demarrer();
  await h.avancer(SEC);
  assert.deepEqual(s.etat().donnees, { periode: 30 });
  periode = 7;
  s.vider();
  assert.equal(s.etat().donnees, undefined);
  assert.equal(s.etat().recu, 0);
  await s.lire({ force: true });
  assert.deepEqual(s.etat().donnees, { periode: 7 });
});

test('trois heures à 45 s avec des pannes, des veilles et un affichage cassé : la boucle ne s’arrête jamais', async () => {
  const h = horloge();
  let visible = true;
  let appels = 0;
  let panne = false;
  const s = source(
    h,
    () => {
      appels++;
      if (appels % 7 === 0) return new Promise(() => {}); // une réponse qui n’arrive jamais, de temps en temps
      return panne ? Promise.reject(new Error('HTTP 502')) : Promise.resolve(appels);
    },
    { actif: () => visible, surChangement: () => { if (appels % 5 === 0) throw new Error('affichage'); } },
  );
  s.demarrer();
  let dernier = 0;
  for (let minute = 0; minute < 180; minute++) {
    panne = minute % 40 >= 30; // dix minutes de panne toutes les quarante
    visible = !(minute % 60 >= 50); // dix minutes de fenêtre masquée par heure
    if (minute % 60 === 0) s.reveiller(); // retour au premier plan
    await h.avancer(60 * SEC);
    const e = s.etat();
    const calme = minute % 40 >= 5 && minute % 40 < 30 && minute % 60 >= 5 && minute % 60 < 50;
    if (calme) {
      assert.ok(e.recu > h.maintenant() - 3 * CADENCE - DELAI, `minute ${minute} : des chiffres frais (reçus il y a ${duree(h.maintenant() - e.recu)})`);
      dernier = e.recu;
    }
  }
  assert.ok(dernier > 0);
  assert.ok(appels > 100, `la boucle a tourné (${appels} lectures)`);
});

test('arreter coupe la boucle : plus aucune minuterie, plus aucune lecture', async () => {
  const h = horloge();
  let appels = 0;
  const s = source(h, () => Promise.resolve(++appels));
  s.demarrer();
  await h.avancer(CADENCE + SEC);
  s.arreter();
  const avant = appels;
  await h.avancer(10 * 60 * SEC);
  assert.equal(appels, avant);
  assert.equal(h.minuteries(), 0);
});
