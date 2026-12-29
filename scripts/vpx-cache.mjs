// Certificat de compilation : les entrées et les deux binaires doivent encore correspondre.
// Et ce qui permet une recompilation : des sources telles que la recette les a préparées, un dossier de compilation tel
// qu'elle l'a laissé. Le 14/12/2026, un essai à la main (source modifiée, puis cmake --build dans le dossier des
// publications) y a laissé des objets et un en-tête précompilé d'une autre compilation : trois préversions de suite
// n'ont plus pu construire le VPX corrigé (C1382, LNK1257). Le dossier était dans %LOCALAPPDATA%, qu'une application
// empaquetée (MSIX) voit à travers une copie privée : elle y modifie les vrais fichiers existants mais garde pour elle
// les nouveaux. Objet récrit dans l'un, en-tête précompilé dans l'autre ; un fichier effacé y réapparaît.
import * as fs from 'node:fs';
import * as crypto from 'node:crypto';
import * as path from 'node:path';

/** Empreinte déterministe des fichiers, y compris les noms et les fichiers ajoutés ou retirés. */
export function filesFingerprint(files) {
  const hash = crypto.createHash('sha256');
  function visit(file, name) {
    const stat = fs.lstatSync(file);
    if (stat.isSymbolicLink()) throw new Error(`Lien inattendu dans les entrées de VPX : ${file}`);
    hash.update(JSON.stringify([name, stat.isDirectory() ? 'dir' : stat.size]));
    if (stat.isDirectory()) {
      for (const child of fs.readdirSync(file).sort()) visit(path.join(file, child), `${name}/${child}`);
    } else {
      const fd = fs.openSync(file, 'r');
      try {
        const buffer = Buffer.allocUnsafe(1024 * 1024);
        let count;
        while ((count = fs.readSync(fd, buffer, 0, buffer.length, null))) hash.update(buffer.subarray(0, count));
      } finally {
        fs.closeSync(fd);
      }
    }
  }
  files.forEach((file, index) => visit(file, String(index)));
  return hash.digest('hex');
}

/** Un certificat absent, tronqué ou portant sur d'autres entrées ne permet aucune réutilisation. */
export function matchingBuild(certificate, inputs, outputs) {
  try {
    const saved = JSON.parse(fs.readFileSync(certificate, 'utf8'));
    return saved.inputs === inputs && saved.outputs === filesFingerprint(outputs)
      && outputs.every((file) => fs.statSync(file).size > 0);
  } catch {
    return false;
  }
}

/**
 * L'archive `dest`, d'empreinte `sha256` : déjà là, copiée d'un des fichiers `locals`, sinon téléchargée à la première
 * des adresses `urls` qui la donne. Une version officielle disparaît parfois de sa page (VPX 10.8.1-5436, 12/12/2026) :
 * un dossier de travail neuf ne pouvait alors plus rien construire.
 */
export function verifiedArchive({ dest, sha256, locals = [], urls, download, log = console.log }) {
  const good = (file) => fs.existsSync(file) && crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex') === sha256;
  if (good(dest)) return dest;
  const part = `${dest}.part`;
  const keep = () => {
    fs.rmSync(dest, { force: true });
    fs.renameSync(part, dest);
    return dest;
  };
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  const local = locals.find(good);
  if (local) {
    fs.copyFileSync(local, part);
    return keep();
  }
  const reasons = [];
  for (const url of urls) {
    try {
      download(url, part);
      if (good(part)) return keep();
      reasons.push(`${url} : empreinte inattendue`);
    } catch (error) {
      reasons.push(`${url} : ${error.message}`);
    }
    log(reasons.at(-1));
    fs.rmSync(part, { force: true });
  }
  throw new Error(`${path.basename(dest)} ne se trouve nulle part (${reasons.join(' ; ')})`);
}

/** Efface `dir` pour de bon : un reste visible à travers une autre couche se mêlerait à ce qu'on y écrit. */
export function wipe(dir, { remove = fs.rmSync } = {}) {
  remove(dir, { recursive: true, force: true });
  if (fs.existsSync(dir)) throw new Error(`${dir} ne s'efface pas : ce dossier est vu à travers la copie privée d'une application (%LOCALAPPDATA%). Choisir un autre dossier par CYBERPINBALL_VPX_BUILD.`);
}

/** Empreinte des sources préparées par la recette ; third-party\ est rempli par elle à chaque construction. */
export function sourcesFingerprint(src) {
  const entries = fs.readdirSync(src).filter((name) => name !== 'third-party').sort();
  return `${entries.length}-${filesFingerprint(entries.map((name) => path.join(src, name)))}`;
}

/**
 * Empreinte de la recette d'une construction : `files` lus en entier, et chaque dossier de `sources` tel que la recette
 * l'a préparé, sans third-party\, qu'elle remplit de nouveau à chaque construction. Le 28/12/2026, ses bibliothèques
 * d'import (tirées des DLL officielles, jamais deux fois les mêmes octets) changeaient l'empreinte de toutes les sources
 * dès qu'un autre dossier construisait la même série : la publication suivante ne pouvait plus rien réutiliser.
 */
export function recipeFingerprint(files, sources) {
  return [filesFingerprint(files), ...sources.map((src) => sourcesFingerprint(src))].join('-');
}

/**
 * Les sources de `src`, préparées par `prepare` (archive extraite, correctifs) si `key` a changé ou si un fichier n'est
 * plus celui que la recette a écrit. Le dossier de compilation `buildDir` repart alors de zéro.
 * Renvoie vrai si elles ont été préparées de nouveau.
 */
export function preparedSources({ src, key, buildDir, prepare, label, log = console.log }) {
  const stamp = `${src}.txt`;
  const [savedKey, savedPrint] = fs.existsSync(stamp) ? fs.readFileSync(stamp, 'utf8').trim().split(/\r?\n/) : [];
  if (fs.existsSync(src) && savedKey === key) {
    if (savedPrint && savedPrint === sourcesFingerprint(src)) return false;
    if (savedPrint) log(`${label} : sources modifiées hors de la recette, préparées de nouveau (${src}).`);
  }
  wipe(stamp);
  wipe(src);
  wipe(buildDir);
  prepare();
  fs.writeFileSync(stamp, `${key}\n${sourcesFingerprint(src)}\n`);
  return true;
}

/** État d'un dossier de compilation : nom, taille et date de chaque fichier (des milliers d'objets : sans les lire). */
export function buildDirState(dir) {
  const hash = crypto.createHash('sha256');
  const visit = (folder, name) => {
    for (const entry of fs.readdirSync(folder, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const full = path.join(folder, entry.name);
      const relative = `${name}/${entry.name}`;
      if (entry.isDirectory()) visit(full, relative);
      else if (relative !== '/construit.json') {
        const { size, mtimeMs } = fs.statSync(full);
        hash.update(JSON.stringify([relative, size, mtimeMs]));
      }
    }
  };
  visit(dir, '');
  return hash.digest('hex');
}

/**
 * Compile dans `dir` par `compile` (configuration et compilation). Le dossier n'est repris que s'il est tel que la
 * recette l'a laissé après une compilation réussie (état noté à côté, <dossier>.txt) ; sinon il repart de zéro. Un échec
 * dans un dossier repris (compilateur mis à jour…) est retenté une fois de zéro ; un échec de zéro est un vrai échec.
 */
export function compileFromKnownState(dir, label, compile, log = console.log) {
  const note = `${dir}.txt`;
  let reused = fs.existsSync(dir);
  if (reused && !(fs.existsSync(note) && fs.readFileSync(note, 'utf8').trim() === buildDirState(dir))) {
    log(`${label} : dossier de compilation modifié ou laissé inachevé, compilation de zéro.`);
    wipe(dir);
    reused = false;
  }
  wipe(note);
  try {
    compile();
  } catch (error) {
    if (!reused) throw error;
    log(`${label} : ${error.message} ; nouvel essai de zéro.`);
    wipe(dir);
    compile();
  }
  fs.writeFileSync(note, `${buildDirState(dir)}\n`);
}

/** Appelé seulement après une compilation réussie ; un certificat interrompu est sans effet. */
export function saveBuild(certificate, inputs, outputs, writeAtomic) {
  writeAtomic(certificate, JSON.stringify({ inputs, outputs: filesFingerprint(outputs) }));
}
