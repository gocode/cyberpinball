// Archive des statistiques en direct de t.cyberpinball.com (D1 « cyberpinball-retours ») sur le VPS : SQLite, ajout seul.
// Le VPS TIRE le détail des JOURS FINIS (UTC) par des SELECT (même accès et même jeton en lecture que la sauvegarde nocturne),
// l'ajoute à l'archive, puis fait savoir au Worker jusqu'où il a archivé (cp-stats.mjs). Jamais de purge ici.
// Rejouable : la clé primaire de chaque table est celle de la table d'origine ; le détail déjà archivé est ignoré (INSERT OR IGNORE),
// les tables par jour (finales, petites) sont remplacées (INSERT OR REPLACE) sur les 2 derniers jours pour rattraper un lot tardif.
import { DatabaseSync } from 'node:sqlite';

export const DAY_MS = 86_400_000;
const PAGE = 5000;

const I = 'INTEGER NOT NULL';
const T = 'TEXT NOT NULL';
/**
 * Les tables archivées : mêmes noms, mêmes colonnes et mêmes clés que schema.sql du Worker (un test le contrôle).
 * genre « detail » : fenêtre `w` en `unite` (minute ou heure d'epoch), tirée jour par jour, ajout seul ;
 * genre « jour » : colonne `d` (AAAA-MM-JJ), tirée sur une plage, remplacée.
 */
export const TABLES = [
  { nom: 'stats_presence', genre: 'detail', w: 'm', unite: 'minute', cle: ['m', 'country', 'ver'], cols: { m: I, country: T, ver: T, n: I } },
  { nom: 'stats_presence_lente', genre: 'detail', w: 'm', unite: 'minute', cle: ['m', 'country', 'ver'], cols: { m: I, country: T, ver: T, n: I } },
  { nom: 'stats_direct_tables', genre: 'detail', w: 'h', unite: 'heure', cle: ['h', 'nom'], cols: { h: I, nom: T, g: I, m: I } },
  { nom: 'stats_direct_noms', genre: 'detail', w: 'h', unite: 'heure', cle: ['h', 'kind', 'nom'], cols: { h: I, kind: T, nom: T, n: I } },
  { nom: 'stats_pic_heure', genre: 'detail', w: 'h', unite: 'heure', cle: ['h'], cols: { h: I, pic: I } },
  { nom: 'reseau_releves', genre: 'detail', w: 'm', unite: 'minute', cle: ['m', 'country'], cols: { m: I, country: T, online: I, playing: I } },
  { nom: 'stats_jour', genre: 'jour', w: 'd', cle: ['d', 'country', 'ver'], cols: { d: T, country: T, ver: T, j: I, n: I, s: I, g: I, pl: I } },
  { nom: 'stats_tables_jour', genre: 'jour', w: 'd', cle: ['d', 'nom'], cols: { d: T, nom: T, g: I, m: I } },
  { nom: 'stats_noms_jour', genre: 'jour', w: 'd', cle: ['d', 'kind', 'nom'], cols: { d: T, kind: T, nom: T, n: I } },
  { nom: 'stats_pic_jour', genre: 'jour', w: 'd', cle: ['d'], cols: { d: T, bornes: 'INTEGER', reseau: 'INTEGER', partie: 'INTEGER' } },
];

const dayStr = (ms) => new Date(ms).toISOString().slice(0, 10);
const dayMs = (d) => Date.parse(d + 'T00:00:00Z');
const per = { minute: 1440, heure: 24 };

export function ouvrirArchive(fichier) {
  const db = new DatabaseSync(fichier);
  db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;');
  for (const t of TABLES) {
    const cols = Object.entries(t.cols).map(([c, type]) => `${c} ${type}`).join(', ');
    db.exec(`CREATE TABLE IF NOT EXISTS ${t.nom} (${cols}, PRIMARY KEY (${t.cle.join(', ')})) WITHOUT ROWID;`);
  }
  db.exec('CREATE TABLE IF NOT EXISTS archive_meta (cle TEXT PRIMARY KEY, valeur TEXT NOT NULL) WITHOUT ROWID;');
  return db;
}

/** Jusqu'où l'archive est complète (minute epoch, fin exclue) ; 0 : rien d'archivé. */
export function jusquaLocal(db) {
  const r = db.prepare("SELECT valeur FROM archive_meta WHERE cle = 'jusqua'").get();
  return r ? Number(r.valeur) : 0;
}
const fixer = (db, minute) => db.prepare("INSERT INTO archive_meta (cle, valeur) VALUES ('jusqua', ?) ON CONFLICT (cle) DO UPDATE SET valeur = MAX(CAST(valeur AS INTEGER), CAST(excluded.valeur AS INTEGER))").run(String(minute));

function inserer(db, t, lignes) {
  if (!lignes.length) return 0;
  const noms = Object.keys(t.cols);
  const stmt = db.prepare(`INSERT OR ${t.genre === 'jour' ? 'REPLACE' : 'IGNORE'} INTO ${t.nom} (${noms.join(', ')}) VALUES (${noms.map(() => '?').join(', ')})`);
  db.exec('BEGIN');
  try {
    for (const l of lignes) stmt.run(...noms.map((c) => l[c] ?? null));
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
  return lignes.length;
}

async function pages(lire, t, ou) {
  const noms = Object.keys(t.cols).join(', ');
  const tout = [];
  for (let k = 0; ; k += PAGE) {
    const lot = await lire(`SELECT ${noms} FROM ${t.nom} WHERE ${ou} ORDER BY ${t.cle.join(', ')} LIMIT ${PAGE} OFFSET ${k}`);
    tout.push(...lot);
    if (lot.length < PAGE) return tout;
  }
}

/**
 * Tire les jours finis et les range. `lire(sql)` rend les lignes (objets) d'un SELECT sur D1. Rend le point atteint.
 * jusqua rendu = minute epoch du début du jour en cours : tout ce qui précède est archivé.
 */
export async function archiver({ db, lire, maintenant = Date.now() }) {
  const aujourdhui = Math.floor(maintenant / DAY_MS) * DAY_MS;
  const fin = aujourdhui / 60_000;
  const lignes = {};
  const compte = (t, n) => (lignes[t.nom] = (lignes[t.nom] ?? 0) + n);
  const detail = TABLES.filter((t) => t.genre === 'detail');
  const parJour = TABLES.filter((t) => t.genre === 'jour');

  // Premier jour à tirer : celui où l'archive s'arrête ; au tout début, le plus ancien détail encore dans D1.
  let depart = jusquaLocal(db);
  const premiereFois = !depart;
  if (premiereFois) {
    const premiers = [];
    for (const t of detail) {
      const v = (await lire(`SELECT MIN(${t.w}) AS v FROM ${t.nom}`))[0]?.v;
      if (v != null) premiers.push(Number(v) * (t.unite === 'heure' ? 60 : 1));
    }
    depart = premiers.length ? Math.min(...premiers) : fin;
  }
  const premierJour = Math.floor(depart / 1440) * DAY_MS;
  for (let j = premierJour; j < aujourdhui; j += DAY_MS) {
    for (const t of detail) {
      const a = (j / DAY_MS) * per[t.unite];
      compte(t, inserer(db, t, await pages(lire, t, `${t.w} >= ${a} AND ${t.w} < ${a + per[t.unite]}`)));
    }
    fixer(db, (j + DAY_MS) / 60_000);
  }
  // Les tables par jour (petites, finales) : au début tout ; ensuite depuis 2 jours avant le point de départ (rattrape un lot tardif), jusqu'à hier.
  const depuis = premiereFois ? null : dayStr(premierJour - 2 * DAY_MS);
  for (const t of parJour) {
    const plage = `${depuis ? `${t.w} >= '${depuis}' AND ` : ''}${t.w} < '${dayStr(aujourdhui)}'`;
    compte(t, inserer(db, t, await pages(lire, t, plage)));
  }
  fixer(db, fin);
  return { jusqua: jusquaLocal(db), lignes };
}

/** Contrôles de l'archive : intégrité SQLite, et le nombre de lignes par table. */
export function controler(db) {
  const r = db.prepare('PRAGMA integrity_check').all();
  if (r.length !== 1 || r[0].integrity_check !== 'ok') throw new Error('archive abîmée : ' + JSON.stringify(r).slice(0, 200));
  return Object.fromEntries(TABLES.map((t) => [t.nom, db.prepare(`SELECT COUNT(*) AS n FROM ${t.nom}`).get().n]));
}
