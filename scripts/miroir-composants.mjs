// Copies de secours des archives de VPX que Cyber Pinball installe (packages/installer/src/mirrors.ts), et contrôle des
// adresses de tout ce qu'il télécharge. Les auteurs de VPX retirent parfois une version de leur page : le 12/12/2026, la
// 10.8.1-5436 et la 10.9.0-7267 ont répondu 404, et plus personne ne pouvait installer VPX.
//   node scripts/miroir-composants.mjs            -> contrôle les adresses (lecture seule)
//   node scripts/miroir-composants.mjs --deposer  -> dépose les copies qui manquent (jeton : scripts/jeton-github.mjs)
// Appelé par la publication (publier.mjs) avant chaque release : une version dont VPX ne se télécharge nulle part ne part pas.
// La release « composants » n'est pas une version de Cyber Pinball : les bornes ne la lisent que pour ces archives.

import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import { createRequire } from 'node:module';
import * as os from 'node:os';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { githubToken, missingTokenMessage } from './jeton-github.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const installer = () => createRequire(import.meta.url)(path.join(repo, 'packages', 'installer', 'dist', 'index.js'));

/** Archives gardées hors du dépôt, communes à tous ses dossiers : la seule copie quand l'adresse officielle a disparu. */
export const ARCHIVES_DIR = path.join(os.homedir(), '.cyberpinball', 'composants');

const BODY = [
  'Unmodified copies of the official Visual Pinball X archives that Cyber Pinball installs, used when the original download is no longer online. VPX is free software (GPLv3+, and a MAME-derived license for some files: no commercial use); the license is inside each archive (docs/license.txt). Not a Cyber Pinball release.',
  '',
  'Copies inchangées des archives officielles de Visual Pinball X que Cyber Pinball installe, utilisées quand le téléchargement d’origine n’est plus en ligne. VPX est un logiciel libre (GPLv3+, et une licence dérivée de MAME pour une partie des fichiers : pas d’usage commercial) ; la licence est dans chaque archive (docs/license.txt). Ce n’est pas une version de Cyber Pinball.',
].join('\n');

/** Le texte de la release : d'où vient chaque archive, son empreinte, son code source. */
export function mirrorNotes(components) {
  return [BODY, '', ...components.map((c) => `- \`${installer().archiveName(c)}\`\n  - ${c.url}\n  - SHA-256 \`${c.sha256}\`\n  - source: ${c.source}`)].join('\n');
}

/** Les composants dont une copie est gardée. */
export function mirroredComponents() {
  const { loadManifest, mirrorUrl } = installer();
  return loadManifest().filter((c) => mirrorUrl(c));
}

/** La copie déposée est-elle la bonne ? GitHub donne l'empreinte des fichiers récents ; à défaut, la taille. */
export function assetMatches(asset, component) {
  return asset?.state === 'uploaded' && (asset.digest ? asset.digest === `sha256:${component.sha256}` : asset.size === component.size);
}

async function sha256(file) {
  const hash = crypto.createHash('sha256');
  for await (const chunk of fs.createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}

/** L'archive vérifiée : copie gardée, cache de fabrication, sinon l'adresse officielle. */
async function localArchive(component) {
  const { archiveName, downloadComponent } = installer();
  const name = archiveName(component);
  for (const dir of [ARCHIVES_DIR, path.join(repo, 'cache', 'downloads')]) {
    const file = path.join(dir, name);
    if (fs.existsSync(file) && (await sha256(file)) === component.sha256) return file;
  }
  return downloadComponent(component, ARCHIVES_DIR);
}

/** Dépose dans la release les copies qui manquent ; renvoie les noms déposés. */
export async function ensureComponentMirrors({ repository, token, target = 'main' }) {
  const { archiveName, MIRROR_TAG } = installer();
  const api = async (method, url, body, headers = {}) => {
    const response = await fetch(url.startsWith('https://') ? url : `https://api.github.com/repos/${repository}${url}`, {
      method,
      headers: { accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', authorization: `Bearer ${token}`, ...headers },
      ...(body && { body: body instanceof Blob ? body : JSON.stringify(body) }),
    });
    const text = await response.text();
    let json;
    try {
      json = text ? JSON.parse(text) : undefined;
    } catch {
      json = text;
    }
    return { status: response.status, json };
  };
  const components = mirroredComponents();
  let release = await api('GET', `/releases/tags/${MIRROR_TAG}`);
  if (release.status === 404)
    release = await api('POST', '/releases', { tag_name: MIRROR_TAG, target_commitish: target, name: 'VPX archives (mirror)', body: mirrorNotes(components), prerelease: true, make_latest: 'false' });
  if (release.status !== 200 && release.status !== 201) throw new Error(`release des copies refusée (HTTP ${release.status}) : ${JSON.stringify(release.json)}`);
  const sent = [];
  for (const component of components) {
    const name = archiveName(component);
    const asset = release.json.assets?.find((a) => a.name === name);
    if (assetMatches(asset, component)) continue;
    const file = await localArchive(component);
    if (asset) await api('DELETE', `/releases/assets/${asset.id}`);
    console.log(`  ${name} (${(component.size / 1024 ** 2).toFixed(1)} Mio)…`);
    const upload = await api('POST', `${release.json.upload_url.replace(/\{.*\}$/, '')}?name=${encodeURIComponent(name)}`, await fs.openAsBlob(file), { 'content-type': 'application/zip' });
    if (upload.status !== 201) throw new Error(`envoi de ${name} refusé (HTTP ${upload.status}) : ${JSON.stringify(upload.json)}`);
    sent.push(name);
  }
  if (sent.length) await api('PATCH', `/releases/${release.json.id}`, { body: mirrorNotes(components) });
  return sent;
}

/** Adresses écrites dans le code, hors du manifeste : MAME, UnSpike, jeux du catalogue. */
const SOURCES_WITH_LINKS = ['app/src/mame.ts', 'app/src/unspike-install.ts', 'packages/core/src/jeux-catalogue.ts'];

/** Tout ce qui se télécharge à une adresse fixe : son nom, ses adresses, et s'il est indispensable. */
export function fixedDownloads() {
  const { loadManifest, downloadUrls } = installer();
  const list = loadManifest().map((c) => ({ name: `${c.name} ${c.version}`, urls: downloadUrls(c), vital: c.distribution === 'automatic' }));
  for (const file of SOURCES_WITH_LINKS)
    for (const m of fs.readFileSync(path.join(repo, file), 'utf8').matchAll(/\burl: '(https:\/\/[^']+)'/g)) list.push({ name: `${path.basename(file)}, ${path.basename(m[1])}`, urls: [m[1]], vital: false });
  return list;
}

/**
 * Contrôle des adresses. `gone` : chaque adresse morte (404, 410) ; `blocking` : les composants indispensables
 * qu'aucune adresse ne donne plus. Une panne passagère (réseau, 5xx, 429) n'est pas une adresse morte.
 */
export async function checkDownloads(list = fixedDownloads(), fetchImpl = fetch) {
  const gone = [];
  const blocking = [];
  for (const { name, urls, vital } of list) {
    let dead = 0;
    for (const url of urls) {
      const status = await fetchImpl(url, { method: 'HEAD', redirect: 'follow', signal: AbortSignal.timeout(30_000) }).then((r) => r.status, () => 0);
      if (status !== 404 && status !== 410) continue;
      dead++;
      gone.push(`${name} : HTTP ${status}, ${url}`);
    }
    if (vital && dead === urls.length) blocking.push(name);
  }
  return { gone, blocking };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv.includes('--deposer')) {
      const pkg = JSON.parse(fs.readFileSync(path.join(repo, 'package.json'), 'utf8'));
      const repository = /github\.com\/([^/]+\/[^/.]+)/.exec(pkg.repository?.url ?? '')?.[1];
      const token = githubToken()?.token;
      if (!repository || !token) throw new Error(token ? 'dépôt introuvable dans package.json' : missingTokenMessage());
      const sent = await ensureComponentMirrors({ repository, token });
      console.log(sent.length ? `Copies déposées : ${sent.join(', ')}` : 'Copies de secours : toutes en place.');
    }
    const { gone, blocking } = await checkDownloads();
    for (const line of gone) console.log(`Adresse morte : ${line}`);
    if (!gone.length) console.log('Toutes les adresses de téléchargement répondent.');
    if (blocking.length) throw new Error(`plus aucune adresse pour ${blocking.join(', ')}`);
  } catch (error) {
    console.error(`Copies de secours : ${error.message}`);
    process.exit(1);
  }
}
