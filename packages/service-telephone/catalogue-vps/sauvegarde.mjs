// Sauvegarde et restauration du registre du Catalogue des créateurs (SQLite, VPS). Même méthode que celle de la boutique.
//   node sauvegarde.mjs sauvegarder           copie cohérente (VACUUM INTO, même pendant une écriture), contrôlée,
//                                                 compressée, avec son empreinte ; copiée hors du serveur si réglé
//   node sauvegarde.mjs restaurer <archive.sqlite.gz> <destination.sqlite>
//                                                 vérifie l'empreinte et l'intégrité, n'écrase jamais un fichier
//   node sauvegarde.mjs verifier              essai de restauration de la dernière archive, dans un dossier jetable
// Réglages : CAT_BASE (base), CAT_SAUVEGARDES (dossier local, défaut à côté de la base), CAT_GARDER_JOURS (défaut 14),
// CAT_COPIE_DISTANTE (destination rclone, ex. « r2:cp-catalogue-sauvegardes » ; rclone.conf lisible du seul service),
// CAT_RCLONE (chemin de rclone), CAT_SURVEILLANCE_SAUVEGARDE (adresse appelée en cas de réussite : healthchecks.io ou
// équivalent, qui alerte si elle n'est plus appelée).
import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { createGzip, createGunzip } from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import path from 'node:path';

const env = process.env;
const base = path.resolve(env.CAT_BASE ?? fileURLToPath(new URL('donnees/catalogue.sqlite', import.meta.url)));
const dossier = path.resolve(env.CAT_SAUVEGARDES ?? path.join(path.dirname(base), 'sauvegardes'));
const jours = Number(env.CAT_GARDER_JOURS ?? 14);

const empreinte = (f) => new Promise((ok, non) => { const h = createHash('sha256'); createReadStream(f).on('data', (d) => h.update(d)).on('end', () => ok(h.digest('hex'))).on('error', non); });

function controler(fichier) {
  const db = new DatabaseSync(fichier, { readOnly: true });
  try {
    const r = db.prepare('PRAGMA integrity_check').all();
    if (r.length !== 1 || r[0].integrity_check !== 'ok') throw new Error('base abîmée : ' + JSON.stringify(r).slice(0, 200));
    const n = db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table'").get().n;
    if (!n) throw new Error('base vide : aucune table');
    return n;
  } finally {
    db.close();
  }
}

export async function sauvegarder({ source = base, vers = dossier, maintenant = new Date() } = {}) {
  mkdirSync(vers, { recursive: true });
  const nom = `catalogue-${maintenant.toISOString().replace(/[:.]/g, '-')}.sqlite`;
  const copie = path.join(vers, nom);
  const db = new DatabaseSync(source);
  try {
    db.exec('PRAGMA busy_timeout = 10000;');
    db.exec(`VACUUM INTO '${copie.replace(/'/g, "''")}'`); // un instantané cohérent, sans arrêter le service
  } finally {
    db.close();
  }
  try {
    controler(copie);
    const archive = copie + '.gz';
    await pipeline(createReadStream(copie), createGzip({ level: 9 }), createWriteStream(archive + '.partiel', { mode: 0o600 }));
    renameSync(archive + '.partiel', archive);
    writeFileSync(archive + '.sha256', `${await empreinte(archive)}  ${path.basename(archive)}\n`);
    return archive;
  } finally {
    rmSync(copie, { force: true });
  }
}

export function nettoyer({ vers = dossier, garder = jours, maintenant = Date.now() } = {}) {
  let retirees = 0;
  const archives = readdirSync(vers).filter((f) => /^catalogue-.*\.sqlite\.gz$/.test(f)).sort();
  // Les plus récentes ne sont jamais retirées, même si l'horloge a sauté : au moins 3 archives restent.
  for (const f of archives.slice(0, -3)) {
    if (maintenant - statSync(path.join(vers, f)).mtimeMs > garder * 86400000) {
      rmSync(path.join(vers, f)); rmSync(path.join(vers, f + '.sha256'), { force: true }); retirees++;
    }
  }
  return retirees;
}

export async function restaurer(archive, destination) {
  const attendu = readFileSync(archive + '.sha256', 'utf8').split(/\s+/)[0];
  if ((await empreinte(archive)) !== attendu) throw new Error('archive abîmée ou modifiée : empreinte différente');
  if (existsSync(destination)) throw new Error(`${destination} existe : une restauration n'écrase rien`);
  const partiel = destination + '.partiel';
  try {
    await pipeline(createReadStream(archive), createGunzip(), createWriteStream(partiel, { flags: 'wx', mode: 0o600 }));
    const tables = controler(partiel);
    renameSync(partiel, destination);
    return { tables };
  } catch (e) {
    rmSync(partiel, { force: true });
    throw e;
  }
}

function copierHorsServeur(archive) {
  if (!env.CAT_COPIE_DISTANTE) return null;
  const rclone = env.CAT_RCLONE ?? 'rclone';
  for (const f of [archive, archive + '.sha256']) {
    const r = spawnSync(rclone, ['copyto', f, `${env.CAT_COPIE_DISTANTE.replace(/\/+$/, '')}/${path.basename(f)}`, '--s3-no-check-bucket'], { encoding: 'utf8' });
    if (r.status !== 0) throw new Error(`copie hors du serveur échouée : ${(r.stderr || r.error?.message || '').slice(0, 300)}`);
  }
  return env.CAT_COPIE_DISTANTE;
}

const dernier = () => { const a = readdirSync(dossier).filter((f) => /^catalogue-.*\.sqlite\.gz$/.test(f)).sort().at(-1); if (!a) throw new Error('aucune archive dans ' + dossier); return path.join(dossier, a); };

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [geste, a, b] = process.argv.slice(2);
  try {
    if (geste === 'sauvegarder') {
      const archive = await sauvegarder();
      const ou = copierHorsServeur(archive);
      const verifie = await restaurerEssai(archive); // l'archive qui vient d'être écrite se relit avant d'être déclarée bonne
      const retirees = nettoyer();
      console.log(`sauvegarde ${archive} (${statSync(archive).size} octets, ${verifie.tables} tables relues)${ou ? ', copiée vers ' + ou : ', PAS de copie hors du serveur (CAT_COPIE_DISTANTE non réglé)'}${retirees ? `, ${retirees} ancienne(s) retirée(s)` : ''}`);
      if (env.CAT_SURVEILLANCE_SAUVEGARDE) await fetch(env.CAT_SURVEILLANCE_SAUVEGARDE, { signal: AbortSignal.timeout(15000) }).catch((e) => console.error('surveillance non prévenue : ' + e.message));
    } else if (geste === 'restaurer') {
      if (!a || !b) throw new Error('attendu : restaurer <archive.sqlite.gz> <destination.sqlite>');
      console.log(await restaurer(path.resolve(a), path.resolve(b)));
    } else if (geste === 'verifier') {
      console.log('restauration essayée :', await restaurerEssai(dernier()));
    } else console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\nimport')[0]);
  } catch (e) {
    console.error('ÉCHEC : ' + e.message);
    process.exitCode = 1;
  }
}

async function restaurerEssai(archive) {
  const tmp = mkdtempSync(path.join(tmpdir(), 'cp-restauration-'));
  try { return await restaurer(archive, path.join(tmp, 'essai.sqlite')); } finally { rmSync(tmp, { recursive: true, force: true }); }
}
