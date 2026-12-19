// Contrôle en ligne des composants hébergés sur GitHub : l'adresse de chaque composant du manifeste existe-t-elle encore,
// et l'empreinte annoncée (components.json) est-elle celle que GitHub publie pour ce fichier ? Et si ce n'est plus le cas,
// est-ce que la porte qui s'adapte (packages/installer/src/series.ts) et la copie de secours (mirrors.ts) en donnent un
// autre ? Origine : le 19/12/2026, la release de VPX 10.9.0-7267 a été vidée de ses fichiers (HTTP 404) et le VPX d'essai
// ne s'installait plus ; rien ne l'avait signalé avant qu'un joueur ne le constate.
//
//   node scripts/controle-composants-en-ligne.mjs    (npm run composants-en-ligne)
//
// Code de sortie 1 : un composant n'a plus aucune source valable (ni adresse, ni copie, ni version voisine de sa série).
// Les autres écarts (adresse morte mais copie ou voisine disponible) sont des avertissements, à traiter à la prochaine
// version. Réseau obligatoire : ce contrôle ne fait donc pas partie de `npm run controles` (tests rapides sans réseau) ;
// il tourne à chaque publication (publier.mjs) et à la demande. L'API de GitHub est limitée à 60 requêtes par heure sans
// jeton : un jeton (scripts/jeton-github.mjs), s'il existe, est utilisé ; sinon les requêtes sont comptées (une par release).

import { createRequire } from 'node:module';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { githubToken } from './jeton-github.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const installer = () => createRequire(import.meta.url)(path.join(repo, 'packages', 'installer', 'dist', 'index.js'));

/** « owner/name », tag et nom de fichier d'une adresse de release GitHub, ou undefined pour un autre hébergeur. */
export function parseReleaseUrl(url) {
  const m = /^https:\/\/github\.com\/([^/]+\/[^/]+)\/releases\/download\/([^/]+)\/([^/?#]+)$/.exec(url);
  return m ? { repo: m[1], tag: decodeURIComponent(m[2]), file: decodeURIComponent(m[3]) } : undefined;
}

/** Que dit une release de GitHub du fichier d'un composant ? Rend 'ok', ou la raison, ou 'inconnu' (rien à comparer). */
export function judgeAsset(component, release) {
  if (!release) return { status: 'retiree', detail: 'release introuvable' };
  const asset = release.assets?.find((a) => a.name === parseReleaseUrl(component.url)?.file);
  if (!asset) return { status: 'retiree', detail: release.assets?.length ? 'fichier absent de la release' : 'release sans aucun fichier' };
  if (asset.state && asset.state !== 'uploaded') return { status: 'retiree', detail: `fichier à l'état « ${asset.state} »` };
  if (asset.digest) {
    if (asset.digest.toLowerCase() !== `sha256:${component.sha256}`) return { status: 'empreinte', detail: `GitHub publie ${asset.digest}, le manifeste annonce sha256:${component.sha256}` };
    return { status: 'ok' };
  }
  if (component.size && asset.size !== component.size) return { status: 'empreinte', detail: `taille ${asset.size} chez GitHub, ${component.size} dans le manifeste (pas d'empreinte publiée)` };
  return { status: 'ok', detail: 'sans empreinte publiée, taille identique' };
}

/**
 * Le contrôle, sans réseau propre : `getRelease(repo, tag)` rend la release de GitHub (ou undefined si elle n'existe plus),
 * `getReleases(repo)` la liste récente d'un dépôt (pour la porte). Rend `{ errors, warnings, ok }`, des lignes de texte.
 */
export async function controlComponents({ components, getRelease, getReleases, mirror }) {
  const { seriesCandidates, mirrorUrl, archiveName } = installer();
  const errors = [];
  const warnings = [];
  const ok = [];
  for (const component of components) {
    const parsed = parseReleaseUrl(component.url);
    if (!parsed) continue;
    const label = `${component.name} ${component.version}`;
    let verdict;
    try {
      verdict = judgeAsset(component, await getRelease(parsed.repo, parsed.tag));
    } catch (error) {
      warnings.push(`${label} : contrôle impossible (${error.message})`);
      continue;
    }
    if (verdict.status === 'ok') {
      ok.push(label);
      continue;
    }
    // L'adresse connue ne donne pas la bonne archive : y a-t-il un recours ?
    const recours = [];
    if (mirrorUrl(component) && mirror) {
      const copy = mirror.assets?.find((a) => a.name === archiveName(component));
      if (copy && copy.state === 'uploaded' && (copy.digest ? copy.digest.toLowerCase() === `sha256:${component.sha256}` : copy.size === component.size)) recours.push('copie de secours');
    }
    if (component.series) {
      try {
        const found = seriesCandidates(component, await getReleases(component.series.repo));
        if (found.length) recours.push(`version voisine ${found[0].version}`);
      } catch (error) {
        warnings.push(`${label} : porte non vérifiée (${error.message})`);
      }
    }
    const line = `${label} : ${verdict.status === 'empreinte' ? 'empreinte différente' : 'adresse morte'} (${verdict.detail}), ${component.url}`;
    if (recours.length) warnings.push(`${line} ; recours : ${recours.join(', ')}`);
    else if (component.distribution === 'automatic' || component.trial || component.id === 'vpx') errors.push(`${line} ; aucun recours`);
    else warnings.push(`${line} ; aucun recours (non indispensable)`);
  }
  return { errors, warnings, ok };
}

/** Accès à l'API de GitHub, avec la liste des requêtes déjà faites (une release n'est demandée qu'une fois). */
export function githubApi(fetchImpl = fetch, token) {
  const cache = new Map();
  const get = (url) => {
    if (!cache.has(url)) {
      cache.set(
        url,
        fetchImpl(url, {
          headers: { accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', 'user-agent': 'CyberPinball-controle', ...(token && { authorization: `Bearer ${token}` }) },
          signal: AbortSignal.timeout(30_000),
        }).then(async (response) => {
          if (response.status === 404) return undefined;
          if (response.status === 403 || response.status === 429) throw new Error('API de GitHub limitée, réessayer plus tard ou poser un jeton (scripts/jeton-github.mjs)');
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          return response.json();
        }),
      );
    }
    return cache.get(url);
  };
  return {
    getRelease: (repository, tag) => get(`https://api.github.com/repos/${repository}/releases/tags/${encodeURIComponent(tag)}`),
    getReleases: async (repository) => (await get(`https://api.github.com/repos/${repository}/releases?per_page=30`)) ?? [],
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const { loadManifest, MIRROR_TAG } = installer();
    const token = (() => {
      try {
        return githubToken()?.token;
      } catch {
        return undefined;
      }
    })();
    const api = githubApi(fetch, token);
    const mirror = await api.getRelease('gocode/cyberpinball', MIRROR_TAG).catch(() => undefined);
    const { errors, warnings, ok } = await controlComponents({ components: loadManifest(), ...api, mirror });
    console.log(`Composants GitHub conformes (adresse et empreinte) : ${ok.length}`);
    for (const line of warnings) console.log(`Avertissement : ${line}`);
    for (const line of errors) console.error(`Erreur : ${line}`);
    if (errors.length) process.exit(1);
  } catch (error) {
    console.error(`Contrôle des composants : ${error.message}`);
    process.exit(1);
  }
}
