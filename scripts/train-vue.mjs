// Vue du train de fusion et de publication, en lecture seule : un instantané de ce que les scripts écrivent dans
// .git/coordination (chef du train, file des branches, places de vérification, refus, durées), prêt à afficher dans un
// outil de suivi ou en ligne de commande :
//
//   node scripts/train-vue.mjs            un instantané lisible, une fois
//   node scripts/train-vue.mjs --json     le même, en JSON
//
// Rien n'est écrit ici. L'heure d'arrivée des branches dans le prochain lot est une estimation d'après les durées
// mesurées (expectedSuiteMs, expectedPublicationMs) : elle le dit (`estime: true`).
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BASE, alive, coordinationDir, expectedPublicationMs, expectedSuiteMs, lockHolder, readDurations, readFlaky, readJson, readQueue } from './coordination.mjs';
import { LEADER, readLente, readMergeQueue, readRefus, readTrainState } from './publication-groupee.mjs';
import { PORTE, SUITES_SIMULTANEES, suiteSlots } from './avant-fusion.mjs';
import { arretStatus, arretTrain, readReparation } from './reparation.mjs';

/** Taille lue en fin de train.txt : le journal pèse plus d'un Mo, seul le bout récent intéresse. */
const JOURNAL_OCTETS = 48 * 1024;

export const PHASES = {
  attente: 'Au repos',
  fusion: 'Fusion des branches dans le candidat',
  verification: 'Porte rapide du lot (contrôles et tests rapides)',
  recherche: 'Recherche de la branche fautive',
  avance: `Avance de ${BASE} sur le lot`,
  fabrication: 'Fabrication de la préversion',
  lente: `Suite lente complète sur ${BASE} (après la publication)`,
};

/** Étape annoncée par une branche (fusionner.mjs, avant-fusion.mjs). */
export const ETAPES = {
  integration: `Intégration de ${BASE}`,
  'attente-suite': 'Attend une place de vérification',
  tests: 'Contrôles et tests en cours',
  testee: 'Testée, mise en file',
};

const iso = (ms) => new Date(ms).toISOString();
const ms = (s) => Date.parse(s ?? '') || undefined;

/** Les dernières lignes du journal du train, sans sauts de ligne ni bruit d'installation. */
export function finDuJournal(dir, max = 40) {
  let texte = '';
  try {
    const file = path.join(dir, 'train.txt');
    const taille = fs.statSync(file).size;
    const fd = fs.openSync(file, 'r');
    try {
      const debut = Math.max(0, taille - JOURNAL_OCTETS);
      const buf = Buffer.alloc(taille - debut);
      fs.readSync(fd, buf, 0, buf.length, debut);
      texte = buf.toString('utf8');
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    return [];
  }
  return texte
    .split(/\r?\n/)
    .filter((l) => l.trim())
    .slice(-max)
    .map((l) => l.slice(0, 240));
}

/**
 * L'instantané. `now` : l'heure de référence (tests). Chaque partie se lit seule : un fichier illisible n'empêche pas
 * d'afficher le reste.
 */
export function instantane(dir = coordinationDir(), now = Date.now()) {
  const chef = readJson(path.join(dir, LEADER));
  const chefVivant = Boolean(chef && alive(chef.pid));
  const durees = readDurations(dir);
  // Un lot attend la porte rapide (sans les tests lents) ; la suite lente passe après sa publication.
  const suite = expectedSuiteMs(durees, undefined, { chemin: PORTE });
  const publication = expectedPublicationMs(durees);
  const etat = readTrainState(dir);
  const file = readMergeQueue(dir);
  const refus = readRefus(dir);
  const flaky = readFlaky(dir);

  const train = {
    actif: chefVivant,
    phase: chefVivant ? (chef.phase ?? 'attente') : undefined,
    libelle: chefVivant ? (PHASES[chef.phase] ?? chef.phase) : 'Arrêté (aucun train ne tourne)',
    depuis: ms(chef?.maj),
    finPrevue: ms(chef?.finPrevue),
    envoi: chef?.envoi,
    lot: Array.isArray(chef?.lot) ? chef.lot : [],
    candidat: chef?.candidat,
    pid: chef?.pid,
  };

  const places = suiteSlots(dir, SUITES_SIMULTANEES).map((f, i) => {
    const t = lockHolder(f);
    // attend : 'train' (la branche cède ses jetons au train) ou 'jetons' (poste plein) ; reprise : place reprise par le
    // train à une branche figée (veilleur-places.mjs).
    return { numero: i + 1, libre: !t, branche: t?.branche, depuis: ms(t?.since), finPrevue: ms(t?.finPrevue), attend: t?.attend, attendDepuis: ms(t?.attendDepuis), progres: ms(t?.progres), reprise: t?.reprise?.branche };
  });

  const annonces = readQueue(dir).map((e) => ({ branche: e.branche, etape: e.etape, libelle: ETAPES[e.etape] ?? e.etape, finPrevue: ms(e.finPrevue), maj: ms(e.maj), vivante: alive(e.pid) }));

  const enFile = file.filter((e) => e.etat === 'en-file').map((e) => ({ branche: e.branche, head: String(e.head ?? '').slice(0, 8), depuis: ms(e.date), dansLeLot: train.lot.includes(e.branche) }));
  const bloquees = file
    .filter((e) => e.etat !== 'en-file')
    .map((e) => ({ branche: e.branche, etat: e.etat, fichiers: e.fichiers ?? [], message: String(e.message ?? '').slice(0, 300), depuis: ms(e.date) }));

  // Le prochain lot : les branches en file qui ne sont pas dans le lot en cours, après sa fin et celle de sa publication.
  const prochaines = enFile.filter((e) => !e.dansLeLot);
  const finLotEnCours = chefVivant && train.phase !== 'attente' ? (train.finPrevue ?? now) : now;
  const debutProchain = Math.max(finLotEnCours, now);
  const prochainLot = prochaines.length
    ? { branches: prochaines.map((e) => e.branche), debutPrevu: debutProchain, finPrevue: debutProchain + suite, preversionPrevue: debutProchain + suite + (publication.libereMs ?? publication.totalMs ?? 0), estime: true }
    : undefined;

  const jour = new Date(now).toDateString();
  const dujour = (d) => d && new Date(d).toDateString() === jour;
  const fusions = readJson(path.join(dir, 'fusions.json'), []);
  const bilan = {
    fusionsAujourdhui: (Array.isArray(fusions) ? fusions : []).filter((f) => dujour(ms(f.date))).length,
    preversionsAujourdhui: durees.filter((d) => d.type === 'publication' && dujour(ms(d.date))).length,
    ecartees: refus.length,
    instablesConnus: Object.keys(flaky).length,
  };

  return {
    maj: now,
    base: BASE,
    etat: { etat: etat.etat ?? 'inconnu', sha: String(etat.sha ?? '').slice(0, 8), echecs: etat.echecs ?? [], depuis: ms(etat.date), anterieur: Boolean(etat.anterieur), bloque: Boolean(arretTrain(dir)), arret: arretStatus(dir), reparation: readReparation(dir), suspects: etat.suspects ?? [], lente: readLente(dir) ? { lots: readLente(dir).lots, depuis: ms(readLente(dir).depuis) } : undefined },
    train,
    places,
    annonces,
    enFile,
    bloquees,
    refus: refus.map((r) => ({ branche: r.branche, fichiers: r.fichiers ?? [], etape: r.etape, message: String(r.message ?? '').slice(0, 300), reprises: r.reprises ?? 0, depuis: ms(r.date) })),
    prochainLot,
    durees: { suiteMs: suite, publicationMs: publication.totalMs ?? publication.libereMs },
    bilan,
    journal: finDuJournal(dir),
  };
}

const hhmm = (v) => (v ? new Date(v).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '—');

/** L'instantané en texte, pour la ligne de commande. */
export function texte(i) {
  const l = [];
  l.push(`${i.base} : suite lente ${i.etat.etat}${i.etat.echecs.length ? ` (${i.etat.echecs.join(', ')})` : ''}${i.etat.lente ? `, due sur ${i.etat.lente.lots} lot(s)` : ''}`);
  if (i.etat.arret) l.push(i.etat.arret);
  l.push(`Train : ${i.train.libelle}${i.train.lot.length ? ` — lot ${i.train.lot.join(', ')}` : ''}${i.train.finPrevue ? ` — fin prévue ${hhmm(i.train.finPrevue)}` : ''}${i.train.envoi ? ` — envoi ${i.train.envoi}` : ''}`);
  const attente = (p) => (p.attend === 'train' ? `, attend le train depuis ${hhmm(p.attendDepuis)}` : p.attend === 'jetons' ? `, attend des jetons depuis ${hhmm(p.attendDepuis)}` : '');
  for (const p of i.places) l.push(`  place ${p.numero} : ${p.libre ? 'libre' : `${p.branche} (fin prévue ${hhmm(p.finPrevue)}${attente(p)}${p.reprise ? `, reprise à ${p.reprise}` : ''})`}`);
  for (const a of i.annonces) l.push(`  ${a.branche} : ${a.libelle}${a.finPrevue ? ` (fin prévue ${hhmm(a.finPrevue)})` : ''}`);
  for (const e of i.enFile) l.push(`  en file : ${e.branche}${e.dansLeLot ? ' (dans le lot en cours)' : ''}`);
  for (const b of i.bloquees) l.push(`  ${b.etat} : ${b.branche}${b.fichiers.length ? ` — ${b.fichiers.join(', ')}` : ''}`);
  for (const r of i.refus) l.push(`  écartée : ${r.branche} — ${r.fichiers.join(', ')}`);
  if (i.prochainLot) l.push(`Prochain lot (estimé) : ${i.prochainLot.branches.join(', ')} — suite vers ${hhmm(i.prochainLot.finPrevue)}, préversion vers ${hhmm(i.prochainLot.preversionPrevue)}`);
  l.push(`Aujourd'hui : ${i.bilan.fusionsAujourdhui} fusion(s), ${i.bilan.preversionsAujourdhui} préversion(s), ${i.bilan.ecartees} branche(s) écartée(s)`);
  return l.join('\n');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const i = instantane();
  console.log(process.argv.includes('--json') ? JSON.stringify(i, null, 2) : texte(i));
}
