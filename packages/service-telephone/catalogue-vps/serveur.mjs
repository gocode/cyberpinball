// Lance le service du registre : node serveur.mjs
// Réglages (environnement, /etc/cp-catalogue/catalogue.env) :
//   CAT_BASE     fichier SQLite (défaut : donnees/catalogue.sqlite à côté de ce fichier)
//   CAT_PORT     port (défaut 8098) ; écoute seulement 127.0.0.1, Caddy est devant
//   CAT_PROXY=1  l'adresse du joueur est lue dans X-Forwarded-For (Caddy, même machine), jamais celle du client
//   ADMIN_PUBLIC_KEY  clé publique de l'administrateur (facultatif : celle du projet par défaut ; publique, pas un secret)
// Aucun secret : les signatures se vérifient avec des clés publiques. Ctrl+C ou SIGTERM pour arrêter.

import { createServer } from 'node:http';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ouvrirBase } from './base.mjs';
import { creerServiceCatalogue } from './service.mjs';

/** Un corps au plus : le sommaire signé (CAT_INDEX_BODY_MAX) plus une marge ; au-delà, la connexion est coupée. */
export const CORPS_MAX = 2_000_000;

const boucle = (a) => a === '127.0.0.1' || a === '::1' || a === '::ffff:127.0.0.1';

export async function ecouter(service, port, { proxy = false, hote = '127.0.0.1' } = {}) {
  const serveur = createServer((q, r) => {
    const direct = q.socket.remoteAddress ?? '';
    const transfert = proxy && boucle(direct) ? String(q.headers['x-forwarded-for'] ?? '').split(',').pop().trim() : '';
    const morceaux = [];
    let taille = 0;
    let coupe = false;
    q.on('data', (d) => {
      taille += d.length;
      if (taille > CORPS_MAX) {
        coupe = true;
        r.writeHead(413, { 'Content-Type': 'application/json' }).end('{"erreur":"taille"}');
        q.destroy();
      } else morceaux.push(d);
    });
    q.on('end', async () => {
      if (coupe) return;
      try {
        // L'adresse vue par le service est celle de Caddy : tout en-tête envoyé par le client à sa place est écrasé.
        const headers = { ...q.headers, 'cf-connecting-ip': transfert || direct };
        delete headers['x-forwarded-for'];
        const rep = await service(new Request(`http://${hote}${q.url}`, { method: q.method, headers, body: ['GET', 'HEAD'].includes(q.method) ? undefined : Buffer.concat(morceaux) }));
        r.writeHead(rep.status, Object.fromEntries(rep.headers));
        r.end(Buffer.from(await rep.arrayBuffer()));
      } catch {
        r.writeHead(400).end();
      }
    });
  });
  await new Promise((ok, non) => serveur.once('error', non).listen(port, hote, ok));
  return { port: serveur.address().port, fermer: () => new Promise((ok) => { serveur.close(ok); serveur.closeAllConnections(); }) };
}

if (process.argv[1] && process.argv[1] === fileURLToPath(import.meta.url)) {
  const env = process.env;
  const fichier = env.CAT_BASE ?? fileURLToPath(new URL('donnees/catalogue.sqlite', import.meta.url));
  mkdirSync(dirname(fichier), { recursive: true });
  const base = ouvrirBase(fichier);
  const service = creerServiceCatalogue({ db: base, env: { ...(env.ADMIN_PUBLIC_KEY ? { ADMIN_PUBLIC_KEY: env.ADMIN_PUBLIC_KEY } : {}) } });
  const serveur = await ecouter(service, Number(env.CAT_PORT ?? 8098), { proxy: env.CAT_PROXY === '1' });
  console.log(`registre du Catalogue sur http://127.0.0.1:${serveur.port} (PID ${process.pid})`);
  const arreter = async () => {
    await serveur.fermer();
    base.fermer();
    process.exit(0);
  };
  process.on('SIGTERM', arreter);
  process.on('SIGINT', arreter);
}
