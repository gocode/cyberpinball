// Les images de la galerie sur le VPS (packages/service-telephone/catalogue-vps/r2-s3.mjs) : le seau R2 vu par l'API S3, avec
// l'interface du binding du Worker, pour que catalogue-images.mjs serve les mêmes routes aux deux endroits.
//
// Invariants fixés ici :
// - la signature AWS (version 4) suit l'exemple publié par AWS : une clé mal signée serait refusée par R2 sans explication ;
// - put, get, delete et list rendent ce que le binding rend (octets, type, objet absent = null, pages de liste) ;
// - sans jeton R2, le service du VPS refuse les images (503) et le reste du registre ne change pas ; avec lui, les routes répondent ;
// - le ménage horaire du VPS efface les objets sans ligne en base, comme le cron du Worker ;
// - le seul appel sortant du service est vers le seau R2 de Cloudflare, jamais vers une adresse d'auteur.

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { SERVICE_DIR } from './fausse-d1';

const load = <T>(...names: string[]) => import(pathToFileURL(path.join(SERVICE_DIR, ...names)).href) as Promise<T>;

interface Seau {
  put(key: string, octets: Buffer, options?: { httpMetadata?: { contentType?: string } }): Promise<unknown>;
  get(key: string): Promise<{ body: Uint8Array; httpMetadata: { contentType?: string } } | null>;
  delete(keys: string | string[]): Promise<void>;
  list(options?: { prefix?: string; limit?: number; cursor?: string }): Promise<{ objects: { key: string; uploaded: string }[]; truncated: boolean; cursor?: string }>;
}
interface Module {
  signerS3(o: Record<string, unknown>): { authorization: string; empreinte: string; query: string };
  ouvrirSeauR2(o: Record<string, unknown>): Seau;
}

// Identifiant d'exemple de la documentation d'AWS (sans valeur), coupé pour ne pas ressembler à une clé réelle.
const CLE_EXEMPLE_AWS = ['AKIA', 'IOSFODNN7EXAMPLE'].join('');
const HOTE = 'compte-essai.r2.cloudflarestorage.com';
const CLE = 'CLEESSAI';
const SECRET = 'secret-de-test-inventé';

/** Un faux R2 : vérifie la signature de chaque appel avec le même calcul que le module, et garde les objets en mémoire. */
function fauxS3(module: Module) {
  const objets = new Map<string, { corps: Buffer; type: string; at: number }>();
  const etat = { horloge: Date.UTC(2026, 11, 16, 12), appels: [] as string[] };
  const fetcher = async (adresse: string, init: RequestInit): Promise<Response> => {
    const url = new URL(adresse);
    assert.equal(url.host, HOTE, 'seul le seau R2 est appelé');
    const entetes = init.headers as Record<string, string>;
    const date = entetes['x-amz-date'];
    const corps = init.body ? Buffer.from(init.body as Buffer) : Buffer.alloc(0);
    const attendu = module.signerS3({ methode: init.method, hote: HOTE, chemin: url.pathname, requete: Object.fromEntries(url.searchParams), corps, date, cle: CLE, secret: SECRET });
    assert.equal(entetes.Authorization, attendu.authorization, `${init.method} ${url.pathname} : signature`);
    assert.equal(entetes['x-amz-content-sha256'], createHash('sha256').update(corps).digest('hex'));
    etat.appels.push(`${init.method} ${url.pathname}${url.search}`);
    const prefixe = '/cp-catalogue-images';
    assert.ok(url.pathname.startsWith(prefixe), 'le seau des images, jamais un autre');
    const key = decodeURIComponent(url.pathname.slice(prefixe.length + 1));
    if (url.pathname === prefixe) {
      const prefix = url.searchParams.get('prefix') ?? '';
      const max = Number(url.searchParams.get('max-keys'));
      const apres = url.searchParams.get('continuation-token') ?? '';
      const toutes = [...objets.keys()].filter((k) => k.startsWith(prefix) && k > apres).sort();
      const page = toutes.slice(0, max);
      const suite = toutes.length > page.length;
      const xml = `<?xml version="1.0"?><ListBucketResult><IsTruncated>${suite}</IsTruncated>${page.map((k) => `<Contents><Key>${k}</Key><LastModified>${new Date(objets.get(k)!.at).toISOString()}</LastModified></Contents>`).join('')}${suite ? `<NextContinuationToken>${page[page.length - 1]}</NextContinuationToken>` : ''}</ListBucketResult>`;
      return new Response(xml, { status: 200 });
    }
    if (init.method === 'PUT') {
      objets.set(key, { corps, type: entetes['Content-Type'] ?? '', at: etat.horloge });
      return new Response(null, { status: 200 });
    }
    if (init.method === 'DELETE') {
      objets.delete(key);
      return new Response(null, { status: 204 });
    }
    const objet = objets.get(key);
    return objet ? new Response(objet.corps, { status: 200, headers: { 'Content-Type': objet.type } }) : new Response('<Error><Code>NoSuchKey</Code></Error>', { status: 404 });
  };
  return { objets, etat, fetcher };
}

test('catalogue VPS images : la signature suit l\'exemple publié par AWS', async () => {
  const m = await load<Module>('catalogue-vps', 'r2-s3.mjs');
  // « GET Bucket Lifecycle » de la documentation de la signature version 4 d'Amazon S3, région us-east-1.
  const r = m.signerS3({
    methode: 'GET',
    hote: 'examplebucket.s3.amazonaws.com',
    chemin: '/',
    requete: { lifecycle: '' },
    corps: '',
    date: '20130524T000000Z',
    cle: CLE_EXEMPLE_AWS,
    secret: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
    region: 'us-east-1',
  });
  assert.match(r.authorization, /Signature=fea454ca298b7da1c68078a5d1bdbfbbe0d65c699e0f91ac7a200a0136783543$/);
  assert.match(r.authorization, new RegExp(`^AWS4-HMAC-SHA256 Credential=${CLE_EXEMPLE_AWS}/20130524/us-east-1/s3/aws4_request, SignedHeaders=host;x-amz-content-sha256;x-amz-date, `));
});

test('catalogue VPS images : le seau rend ce que rend le binding R2 du Worker', async () => {
  const m = await load<Module>('catalogue-vps', 'r2-s3.mjs');
  const faux = fauxS3(m);
  const seau = m.ouvrirSeauR2({ compte: 'compte-essai', cle: CLE, secret: SECRET, seau: 'cp-catalogue-images', fetcher: faux.fetcher, maintenant: () => faux.etat.horloge });

  const octets = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 0xff, 0xd9]);
  await seau.put('g/AAAAAAAAAAAAAAAAAAAAAA', octets, { httpMetadata: { contentType: 'image/jpeg' } });
  await seau.put('g/AAAAAAAAAAAAAAAAAAAAAA.m', Buffer.from('mini'), { httpMetadata: { contentType: 'image/png' } });
  await seau.put('g/BBBBBBBBBBBBBBBBBBBBBB', Buffer.from('autre'));
  assert.equal(faux.objets.get('g/AAAAAAAAAAAAAAAAAAAAAA')?.type, 'image/jpeg');

  const lu = await seau.get('g/AAAAAAAAAAAAAAAAAAAAAA');
  assert.ok(lu);
  assert.deepEqual(Buffer.from(lu.body), octets);
  assert.equal(lu.httpMetadata.contentType, 'image/jpeg');
  assert.equal(await seau.get('g/ZZZZZZZZZZZZZZZZZZZZZZ'), null, 'objet absent : null, pas une erreur');

  // La liste, par pages : le curseur rendu reprend là où la page s'arrête.
  const page1 = await seau.list({ prefix: 'g/', limit: 2 });
  assert.deepEqual(page1.objects.map((o) => o.key), ['g/AAAAAAAAAAAAAAAAAAAAAA', 'g/AAAAAAAAAAAAAAAAAAAAAA.m']);
  assert.equal(page1.truncated, true);
  const page2 = await seau.list({ prefix: 'g/', limit: 2, cursor: page1.cursor });
  assert.deepEqual(page2.objects.map((o) => o.key), ['g/BBBBBBBBBBBBBBBBBBBBBB']);
  assert.equal(page2.truncated, false);
  assert.equal(new Date(page1.objects[0]?.uploaded ?? '').getTime(), faux.etat.horloge);

  await seau.delete(['g/AAAAAAAAAAAAAAAAAAAAAA', 'g/AAAAAAAAAAAAAAAAAAAAAA.m']);
  await seau.delete('g/BBBBBBBBBBBBBBBBBBBBBB');
  await seau.delete('g/BBBBBBBBBBBBBBBBBBBBBB');
  assert.equal(faux.objets.size, 0, 'effacer deux fois est sans effet');

  // Un seau mal réglé ne démarre pas, et une réponse inattendue lève une erreur sans détail.
  assert.throws(() => m.ouvrirSeauR2({ compte: '', cle: CLE, secret: SECRET, seau: 'x' }), /réglages incomplets/);
  const casse = m.ouvrirSeauR2({ compte: 'compte-essai', cle: CLE, secret: SECRET, seau: 'cp-catalogue-images', fetcher: async () => new Response('secret interne', { status: 403 }) });
  await assert.rejects(casse.put('g/x', Buffer.from('x')), (e: Error) => /HTTP 403/.test(e.message) && !/secret interne/.test(e.message));
});

test('catalogue VPS images : sans jeton R2 le service refuse les images, avec lui il répond ; le ménage efface les orphelines', async () => {
  const s3 = await load<Module>('catalogue-vps', 'r2-s3.mjs');
  const base = await load<{ ouvrirBase(f?: string): { fermer(): void; prepare(sql: string): { bind(...a: unknown[]): { run(): Promise<unknown>; first(c?: string): Promise<unknown> } } } }>('catalogue-vps', 'base.mjs');
  const svc = await load<{ creerServiceCatalogue(o: Record<string, unknown>): ((r: Request) => Promise<Response>) & { entretien(now?: number): Promise<void> } }>('catalogue-vps', 'service.mjs');
  const db = base.ouvrirBase();
  const demander = (service: (r: Request) => Promise<Response>, route: string) => service(new Request(`http://127.0.0.1${route}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }));

  const sans = svc.creerServiceCatalogue({ db });
  for (const route of ['/api/catalogue/images', '/api/catalogue/compte/images/envoyer', '/api/catalogue/compte/images/retirer']) {
    const r = await demander(sans, route);
    assert.equal(r.status, 503, route);
    assert.deepEqual(await r.json(), { erreur: 'images' });
  }

  const faux = fauxS3(s3);
  const seau = s3.ouvrirSeauR2({ compte: 'compte-essai', cle: CLE, secret: SECRET, seau: 'cp-catalogue-images', fetcher: faux.fetcher, maintenant: () => faux.etat.horloge });
  const avec = svc.creerServiceCatalogue({ db, images: seau, maintenant: () => faux.etat.horloge });
  for (const route of ['/api/catalogue/images', '/api/catalogue/compte/images/envoyer', '/api/catalogue/compte/images/retirer']) {
    const r = await demander(avec, route);
    assert.equal(r.status, 400, `${route} : la route répond (corps vide refusé), elle ne dit plus « images »`);
  }

  // Deux objets sans ligne en base : le ménage horaire efface celui qui a plus d'une heure, pas le tout neuf.
  await seau.put('g/CCCCCCCCCCCCCCCCCCCCCC', Buffer.from('vieux'));
  faux.etat.horloge += 2 * 3_600_000;
  await seau.put('g/DDDDDDDDDDDDDDDDDDDDDD', Buffer.from('neuf'));
  await avec.entretien(faux.etat.horloge);
  assert.deepEqual([...faux.objets.keys()], ['g/DDDDDDDDDDDDDDDDDDDDDD']);
  db.fermer();
});

test('catalogue VPS : le service fournit à catalogue.mjs tous les outils que le Worker lui fournit', () => {
  // Un outil oublié (verifySigned l'a été) ne se voit qu'à la route qui s'en sert : toute la liste est donc comparée.
  const lu = (f: string[]) => fs.readFileSync(path.join(SERVICE_DIR, ...f), 'utf8');
  const attendus = /const \{([^}]+)\} = core;/.exec(lu(['catalogue.mjs']))?.[1]?.split(',').map((n) => n.trim()).filter(Boolean) ?? [];
  assert.ok(attendus.length > 10, 'la liste des outils est relue');
  for (const [nom, fichier] of [['le service du VPS', ['catalogue-vps', 'service.mjs']], ['le Worker', ['worker.mjs']]] as const) {
    const fournis = /creatorCatalogue\(\{([^}]+)\}\)/.exec(lu([...fichier]))?.[1]?.split(',').map((n) => n.trim()) ?? [];
    assert.deepEqual(attendus.filter((n) => !fournis.includes(n)), [], `${nom} ne fournit pas tout à catalogue.mjs`);
  }
});

test('catalogue VPS images : le seul appel sortant du service va au seau R2 de Cloudflare', () => {
  const dir = path.join(SERVICE_DIR, 'catalogue-vps');
  const code = (f: string) => fs.readFileSync(path.join(dir, f), 'utf8').replace(/(^|\s)\/\/.*$/gm, '$1');
  const r2 = code('r2-s3.mjs');
  assert.equal([...r2.matchAll(/\bfetcher\s*\(/g)].length, 1, 'un seul appel réseau, dans appeler()');
  assert.ok(/https:\/\/\$\{hote\}/.test(r2) && /r2\.cloudflarestorage\.com/.test(r2), 'vers l\'hôte du compte R2');
  assert.ok(!/\bfetch\s*\(|multipart|formData|writeFile|createWriteStream/.test(r2));
  for (const f of ['serveur.mjs', 'service.mjs', 'outils.mjs', 'base.mjs']) assert.ok(!/\bfetch\s*\(/.test(code(f)), `${f} : aucun appel sortant`);
  const installeur = fs.readFileSync(path.join(dir, 'installer.sh'), 'utf8');
  assert.ok(installeur.includes('catalogue-images.mjs'), 'l\'installeur copie le module des images, que catalogue.mjs importe');
});
