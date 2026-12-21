// La base de présence sur le VPS : SQLite (node:sqlite) avec l'interface de D1 que statistiques.mjs utilise (adaptateur du Catalogue).
// Le schéma est CELUI de schema.sql, réduit aux tables du direct : stats_* (battements, jours, détail, pics, parc) et reseau_releves (vide ici :
// le réseau des bornes reste mesuré et rangé par le Worker, mais dashboard() et liveBoard() la lisent). Une seule définition : aucune copie.
// Les tables du Worker qui n'ont rien à voir (catalogue, retours, coffre…) et l'accusé d'archivage (stats_archive_accuse) n'y sont pas.

import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { adapterD1 } from '../catalogue-vps/base.mjs';

const ORDRE = /^CREATE (?:UNIQUE )?(?:TABLE|INDEX)(?: IF NOT EXISTS)? (?:stats_(?!archive)\w+|reseau_releves)\b/;

/** Les ordres de schema.sql qui créent une table ou un index du direct. */
export function schemaDePresence(texte) {
  return texte
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((ligne) => ligne.replace(/--.*$/, '')) // commentaires, entiers ou en fin de ligne (un « ; » dedans couperait l'ordre)
    .join('\n')
    .split(';')
    .map((s) => s.trim())
    .filter((o) => ORDRE.test(o));
}

/** Les tables du direct (ce que le test compare au Worker colonne par colonne). */
export const tablesDePresence = (texte) => schemaDePresence(texte).flatMap((o) => /^CREATE TABLE(?: IF NOT EXISTS)? (\w+)/.exec(o)?.[1] ?? []);

export function ouvrirBase(fichier = ':memory:', schema = readFileSync(new URL('../schema.sql', import.meta.url), 'utf8')) {
  const db = new DatabaseSync(fichier);
  db.exec('PRAGMA busy_timeout = 5000;');
  if (fichier !== ':memory:') db.exec('PRAGMA journal_mode = WAL;');
  db.exec(schemaDePresence(schema).join(';\n') + ';');
  return adapterD1(db);
}
