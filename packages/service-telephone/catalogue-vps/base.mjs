// La base du registre sur le VPS : SQLite (node:sqlite), avec l'interface de D1 que catalogue.mjs utilise
// (prepare().bind().first()/all()/run() et batch(), une transaction). Le schéma est celui de schema.sql, réduit aux tables
// `cat_*` et à `signatures` (rejeu) : une seule source, aucune copie de la définition des tables.

import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

/** Les ordres de schema.sql qui créent une table ou un index du registre, la table de rejeu ou `cles_service` (curseur du ménage des images). */
export function schemaDuRegistre(texte) {
  const ordres = texte
    .split('\n')
    .filter((ligne) => !ligne.trimStart().startsWith('--'))
    .join('\n')
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean);
  return ordres.filter((o) => /^CREATE (?:UNIQUE )?(?:TABLE|INDEX)(?: IF NOT EXISTS)? (?:cat_\w+|signatures\w*|cles_service)\b/.test(o));
}

/** Les tables `cat_*` du schéma (ce que la copie D1 → VPS doit rendre identique). */
export const tablesDuRegistre = (texte) => schemaDuRegistre(texte).flatMap((o) => /^CREATE TABLE(?: IF NOT EXISTS)? (cat_\w+)/.exec(o)?.[1] ?? []);

export function ouvrirBase(fichier = ':memory:', schema = readFileSync(new URL('../schema.sql', import.meta.url), 'utf8')) {
  const db = new DatabaseSync(fichier);
  db.exec('PRAGMA busy_timeout = 5000;');
  if (fichier !== ':memory:') db.exec('PRAGMA journal_mode = WAL;');
  db.exec(schemaDuRegistre(schema).join(';\n') + ';');
  return adapterD1(db);
}

/** L'interface de D1 (prepare().bind().first()/all()/run(), batch()) sur une base node:sqlite ouverte : le service de présence (vps-presence) la réutilise. */
export function adapterD1(db) {
  const entree = (v) => {
    if (v === undefined) throw new TypeError('D1_TYPE_ERROR: undefined');
    if (typeof v === 'boolean') return v ? 1 : 0;
    if (v instanceof ArrayBuffer) return new Uint8Array(v);
    return v;
  };
  const sortie = (row) => Object.fromEntries(Object.entries(row).map(([k, v]) => [k, v instanceof Uint8Array ? Array.from(v) : v]));
  class Ordre {
    constructor(sql, params = []) {
      this.sql = sql;
      this.params = params;
    }
    bind(...params) {
      return new Ordre(this.sql, params.map(entree));
    }
    lignes() {
      return db.prepare(this.sql).all(...this.params).map(sortie);
    }
    async all() {
      return { results: this.lignes(), success: true, meta: {} };
    }
    async first(colonne) {
      const ligne = this.lignes()[0];
      if (!ligne) return null;
      return colonne === undefined ? ligne : (ligne[colonne] ?? null);
    }
    async run() {
      const r = db.prepare(this.sql).run(...this.params);
      return { results: [], success: true, meta: { changes: Number(r.changes) } };
    }
  }
  return {
    prepare: (sql) => new Ordre(sql),
    // Comme D1 : tout ou rien. IMMEDIATE : deux écritures ne s'entremêlent pas.
    batch: async (ordres) => {
      db.exec('BEGIN IMMEDIATE');
      try {
        const out = ordres.map((o) => ({ results: o.lignes(), success: true, meta: {} }));
        db.exec('COMMIT');
        return out;
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
    },
    sqlite: db,
    fermer: () => db.close(),
  };
}
