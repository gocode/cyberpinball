// Copie du registre de la D1 du Worker vers la base du VPS, et son contrôle ligne à ligne. Outil de l'administrateur, lancé depuis le
// poste (jamais par le service) ; la bascule est interdite tant que `controler` signale un écart.
//
//   node copier-d1.mjs extraire <dossier>              lit la D1 (wrangler, lecture seule) : un JSON par table cat_*
//   node copier-d1.mjs importer <dossier> <base>       écrit ces JSON dans la base SQLite du VPS (tables vides seulement)
//   node copier-d1.mjs controler <dossier> <base>      compte, puis SHA-256 de chaque ligne triée par clé : rapport, code 1 si écart
//   node copier-d1.mjs inverse <base> <fichier.sql>    retour arrière : les INSERT à rejouer dans la D1 (wrangler d1 execute --file)
//
// `extraire` ne fait que des SELECT. Le dossier d'extraction contient des comptes de créateurs : il reste sur le poste, hors dépôt.

import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { ouvrirBase, tablesDuRegistre } from './base.mjs';

const schemaTexte = () => readFileSync(new URL('../schema.sql', import.meta.url), 'utf8');
export const tables = () => tablesDuRegistre(schemaTexte());

const jsonLigne = (ligne) => JSON.stringify(Object.fromEntries(Object.keys(ligne).sort().map((k) => [k, ligne[k] instanceof Uint8Array ? Array.from(ligne[k]) : ligne[k]])));
export const empreinte = (ligne) => createHash('sha256').update(jsonLigne(ligne)).digest('hex');

/** Les colonnes de clé primaire d'une table (toutes les colonnes s'il n'y en a pas), pour trier de la même façon des deux côtés. */
function cles(sqlite, table) {
  const info = sqlite.prepare(`PRAGMA table_info(${table})`).all();
  const pk = info.filter((c) => c.pk).sort((a, b) => a.pk - b.pk).map((c) => c.name);
  return pk.length ? pk : info.map((c) => c.name);
}
const trier = (lignes, colonnes) => [...lignes].sort((a, b) => colonnes.map((c) => String(a[c] ?? '')).join('\u0001').localeCompare(colonnes.map((c) => String(b[c] ?? '')).join('\u0001')));

/** Les lignes d'une table de la D1, par wrangler (SELECT seulement). */
export function lireD1(table, { base = 'cyberpinball-retours', wrangler = 'npx', dossierWorker } = {}) {
  let r;
  // wrangler échoue de temps en temps sans rien dire (réseau) : trois essais, la lecture est sans effet.
  for (let essai = 1; essai <= 3; essai++) {
    r = spawnSync(wrangler, ['--yes', 'wrangler@4', 'd1', 'execute', base, '--remote', '--json', '--command', process.platform === 'win32' ? `"SELECT * FROM ${table}"` : `SELECT * FROM ${table}`], { cwd: dossierWorker, encoding: 'utf8', maxBuffer: 512 * 1024 * 1024, shell: process.platform === 'win32', timeout: 240_000 });
    if (r.status === 0) break;
  }
  if (r.status !== 0) throw new Error(`wrangler a échoué sur ${table} : ${(r.stderr || '').slice(0, 300)}`);
  const sortie = JSON.parse(r.stdout);
  const resultat = sortie.find((e) => Array.isArray(e.results));
  if (!resultat) throw new Error(`réponse de la D1 inattendue pour ${table}`);
  return resultat.results;
}

/** Toutes les tables en un seul appel de wrangler (un SELECT par table) : l'extraction dure une minute, pas dix, donc le gel aussi. */
export function lireToutD1({ base = 'cyberpinball-retours', dossierWorker } = {}) {
  const noms = tables();
  const commande = noms.map((t) => `SELECT * FROM ${t}`).join('; ');
  let r;
  for (let essai = 1; essai <= 3; essai++) {
    r = spawnSync('npx', ['--yes', 'wrangler@4', 'd1', 'execute', base, '--remote', '--json', '--command', process.platform === 'win32' ? `"${commande}"` : commande], { cwd: dossierWorker, encoding: 'utf8', maxBuffer: 512 * 1024 * 1024, shell: process.platform === 'win32', timeout: 240_000 });
    if (r.status === 0) break;
  }
  if (r.status !== 0) throw new Error('wrangler a échoué : ' + (r.stderr || '').slice(0, 300));
  const sortie = JSON.parse(r.stdout).filter((e) => Array.isArray(e.results));
  if (sortie.length !== noms.length) throw new Error(`réponse de la D1 inattendue : ${sortie.length} résultats pour ${noms.length} tables`);
  return Object.fromEntries(noms.map((t, i) => [t, sortie[i].results]));
}

export function extraire(dossier, lire = lireD1) {
  mkdirSync(dossier, { recursive: true });
  const compte = {};
  for (const t of tables()) {
    const lignes = lire(t);
    writeFileSync(path.join(dossier, `${t}.json`), JSON.stringify(lignes));
    compte[t] = lignes.length;
  }
  return compte;
}

const lireDossier = (dossier, t) => JSON.parse(readFileSync(path.join(dossier, `${t}.json`), 'utf8'));

/** Écrit les JSON dans la base : refuse si une table n'est pas vide (une copie ne se superpose pas à des écritures du VPS). */
export function importer(dossier, fichierBase) {
  const { sqlite } = ouvrirBase(fichierBase);
  try {
    for (const t of tables()) {
      const dejaLa = sqlite.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get().n;
      if (dejaLa) throw new Error(`${t} n'est pas vide (${dejaLa} lignes) : importer ne s'ajoute à rien`);
    }
    sqlite.exec('BEGIN IMMEDIATE');
    try {
      const compte = {};
      for (const t of tables()) {
        const lignes = lireDossier(dossier, t);
        // La D1 rend un BLOB en tableau d'octets : il redevient un BLOB.
        const blobs = new Set(sqlite.prepare(`PRAGMA table_info(${t})`).all().filter((col) => /BLOB/i.test(col.type)).map((col) => col.name));
        for (const ligne of lignes) {
          const noms = Object.keys(ligne);
          sqlite.prepare(`INSERT INTO ${t} (${noms.join(', ')}) VALUES (${noms.map(() => '?').join(', ')})`).run(...noms.map((n) => (blobs.has(n) && Array.isArray(ligne[n]) ? new Uint8Array(ligne[n]) : ligne[n])));
        }
        compte[t] = lignes.length;
      }
      sqlite.exec('COMMIT');
      return compte;
    } catch (e) {
      sqlite.exec('ROLLBACK');
      throw e;
    }
  } finally {
    sqlite.close();
  }
}

/** Compare, table par table : nombre de lignes, puis empreinte de chaque ligne. `ok` seulement si tout est identique. */
export function controler(dossier, fichierBase) {
  const sqlite = new DatabaseSync(fichierBase, { readOnly: true });
  const rapport = { ok: true, tables: {} };
  try {
    for (const t of tables()) {
      const colonnes = cles(sqlite, t);
      const source = trier(lireDossier(dossier, t), colonnes);
      const copie = trier(sqlite.prepare(`SELECT * FROM ${t}`).all(), colonnes);
      const ecarts = [];
      if (source.length !== copie.length) ecarts.push(`lignes : ${source.length} dans la D1, ${copie.length} sur le VPS`);
      for (let i = 0; i < Math.min(source.length, copie.length); i++) {
        if (empreinte(source[i]) !== empreinte(copie[i])) ecarts.push(`ligne ${i} (${colonnes.map((c) => source[i][c]).join('/')}) différente`);
        if (ecarts.length >= 5) break;
      }
      rapport.tables[t] = { d1: source.length, vps: copie.length, ecarts };
      if (ecarts.length) rapport.ok = false;
    }
  } finally {
    sqlite.close();
  }
  return rapport;
}

const litteral = (v) => (v === null ? 'NULL' : typeof v === 'number' ? String(v) : v instanceof Uint8Array ? `X'${Buffer.from(v).toString('hex')}'` : `'${String(v).replace(/'/g, "''")}'`);

/** Retour arrière : de quoi remettre dans la D1 ce que le VPS a reçu (INSERT OR REPLACE, table par table). */
export function inverse(fichierBase) {
  const sqlite = new DatabaseSync(fichierBase, { readOnly: true });
  try {
    const lignes = [];
    for (const t of tables()) for (const l of sqlite.prepare(`SELECT * FROM ${t}`).all()) {
      const noms = Object.keys(l);
      lignes.push(`INSERT OR REPLACE INTO ${t} (${noms.join(', ')}) VALUES (${noms.map((n) => litteral(l[n])).join(', ')});`);
    }
    return lignes.join('\n') + '\n';
  } finally {
    sqlite.close();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [geste, a, b] = process.argv.slice(2);
  try {
    if (geste === 'extraire' && a) { const tout = lireToutD1({ dossierWorker: fileURLToPath(new URL('..', import.meta.url)) }); console.log(extraire(path.resolve(a), (t) => tout[t])); }
    else if (geste === 'importer' && a && b) console.log(importer(path.resolve(a), path.resolve(b)));
    else if (geste === 'controler' && a && b) {
      const r = controler(path.resolve(a), path.resolve(b));
      console.log(JSON.stringify(r, null, 2));
      if (!r.ok) process.exitCode = 1;
    } else if (geste === 'inverse' && a && b) writeFileSync(path.resolve(b), inverse(path.resolve(a)));
    else console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\nimport')[0]);
  } catch (e) {
    console.error('ÉCHEC : ' + e.message);
    process.exitCode = 1;
  }
}
