// Le seau R2 des images de la galerie (« cp-catalogue-images ») vu depuis le VPS : l'interface du binding R2 du Worker
// (put, get, delete, list), sur l'API S3 de Cloudflare R2. Les routes d'images de catalogue-images.mjs sont ainsi les
// mêmes au Worker et au VPS, et les images restent sur R2 dans tous les cas (décision du 16/12/2026).
//
// Le seul appel sortant du service du registre : vers `<compte>.r2.cloudflarestorage.com`, jamais vers une adresse d'auteur.
// Les clés d'accès sont celles d'un jeton R2 limité à ce seau (lecture et écriture d'objets, rien d'autre) : elles vivent
// dans /etc/cp-catalogue/catalogue.env, lisible du seul service, jamais dans le dépôt.

import { createHash, createHmac } from 'node:crypto';

const REGION = 'auto';
const SERVICE = 's3';
const TIMEOUT_MS = 20_000;
/** Suppressions en parallèle : quelques dizaines d'objets au plus par passage. */
const DELETE_PARALLEL = 6;

const sha256 = (data) => createHash('sha256').update(data).digest('hex');
const hmac = (key, data) => createHmac('sha256', key).update(data).digest();
/** RFC 3986, comme AWS l'exige (encodeURIComponent laisse passer ! ' ( ) *). */
const encode = (text) => encodeURIComponent(text).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

/**
 * L'en-tête Authorization (AWS Signature version 4) d'une requête S3 : `chemin` est déjà encodé, `requete` un objet
 * `{ nom: valeur }`, `date` « AAAAMMJJTHHMMSSZ ». Rend aussi l'empreinte du corps, à poser dans x-amz-content-sha256.
 */
export function signerS3({ methode, hote, chemin, requete = {}, corps = '', date, cle, secret, region = REGION }) {
  const jour = date.slice(0, 8);
  const empreinte = sha256(corps);
  const query = Object.keys(requete).sort().map((k) => `${encode(k)}=${encode(String(requete[k]))}`).join('&');
  const entetes = `host:${hote}\nx-amz-content-sha256:${empreinte}\nx-amz-date:${date}\n`;
  const signes = 'host;x-amz-content-sha256;x-amz-date';
  const canonique = [methode, chemin, query, entetes, signes, empreinte].join('\n');
  const portee = `${jour}/${region}/${SERVICE}/aws4_request`;
  const aSigner = ['AWS4-HMAC-SHA256', date, portee, sha256(canonique)].join('\n');
  const signature = createHmac('sha256', hmac(hmac(hmac(hmac(`AWS4${secret}`, jour), region), SERVICE), 'aws4_request')).update(aSigner).digest('hex');
  return { authorization: `AWS4-HMAC-SHA256 Credential=${cle}/${portee}, SignedHeaders=${signes}, Signature=${signature}`, empreinte, query };
}

const amzDate = (ms) => new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g, '');
const unescapeXml = (t) => t.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
const tag = (xml, name) => {
  const m = new RegExp(`<${name}>([\\s\\S]*?)</${name}>`).exec(xml);
  return m ? unescapeXml(m[1]) : undefined;
};

/**
 * Le seau, avec l'interface du binding R2 que catalogue-images.mjs emploie :
 *   put(clé, octets, { httpMetadata: { contentType } })
 *   get(clé)               -> { body, httpMetadata } ou null
 *   delete(clé | [clés])
 *   list({ prefix, limit, cursor }) -> { objects: [{ key, uploaded }], truncated, cursor }
 * Une réponse inattendue lève une erreur sans détail (le code HTTP seulement) : l'appelant refuse la requête (503), il ne devine pas.
 */
export function ouvrirSeauR2({ compte, cle, secret, seau, fetcher = fetch, maintenant = Date.now, hote = `${compte}.r2.cloudflarestorage.com` }) {
  if (!compte || !cle || !secret || !seau) throw new Error('r2 : réglages incomplets');
  const base = `/${encode(seau)}`;

  async function appeler(methode, chemin, { requete = {}, corps = '', type } = {}) {
    const date = amzDate(maintenant());
    const { authorization, empreinte, query } = signerS3({ methode, hote, chemin, requete, corps, date, cle, secret });
    const headers = { Authorization: authorization, 'x-amz-date': date, 'x-amz-content-sha256': empreinte };
    if (type) headers['Content-Type'] = type;
    const reponse = await fetcher(`https://${hote}${chemin}${query ? `?${query}` : ''}`, {
      method: methode,
      headers,
      ...(corps.length ? { body: corps } : {}),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return reponse;
  }
  const objet = (key) => `${base}/${key.split('/').map(encode).join('/')}`;
  const echec = (nom, reponse) => new Error(`r2 ${nom} : HTTP ${reponse.status}`);

  return {
    async put(key, octets, options = {}) {
      const corps = Buffer.from(octets);
      const reponse = await appeler('PUT', objet(key), { corps, type: options.httpMetadata?.contentType });
      if (!reponse.ok) throw echec('put', reponse);
      return { key };
    },
    async get(key) {
      const reponse = await appeler('GET', objet(key));
      if (reponse.status === 404) return null;
      if (!reponse.ok) throw echec('get', reponse);
      const octets = new Uint8Array(await reponse.arrayBuffer());
      return { body: octets, arrayBuffer: async () => octets.buffer.slice(octets.byteOffset, octets.byteOffset + octets.byteLength), httpMetadata: { contentType: reponse.headers.get('content-type') ?? undefined } };
    },
    async delete(keys) {
      const liste = Array.isArray(keys) ? keys : [keys];
      for (let i = 0; i < liste.length; i += DELETE_PARALLEL) {
        await Promise.all(liste.slice(i, i + DELETE_PARALLEL).map(async (key) => {
          const reponse = await appeler('DELETE', objet(key));
          if (!reponse.ok && reponse.status !== 404) throw echec('delete', reponse);
        }));
      }
    },
    async list({ prefix = '', limit = 1000, cursor } = {}) {
      const requete = { 'list-type': 2, 'max-keys': Math.min(limit, 1000), ...(prefix ? { prefix } : {}), ...(cursor ? { 'continuation-token': cursor } : {}) };
      const reponse = await appeler('GET', base, { requete });
      if (!reponse.ok) throw echec('list', reponse);
      const xml = await reponse.text();
      const objects = [...xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)].map((m) => ({ key: tag(m[1], 'Key') ?? '', uploaded: tag(m[1], 'LastModified') ?? '' })).filter((o) => o.key);
      return { objects, truncated: tag(xml, 'IsTruncated') === 'true', cursor: tag(xml, 'NextContinuationToken') };
    },
  };
}
