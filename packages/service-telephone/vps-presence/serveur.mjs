// Lance le service de présence : node serveur.mjs   (réglages dans l'environnement, /etc/cp-presence/presence.env)
//   PRESENCE_BASE     fichier SQLite (défaut /var/lib/cp-presence/presence.sqlite)
//   PRESENCE_PORT     port (défaut 8100) ; écoute seulement 127.0.0.1, Caddy est devant
//   PRESENCE_PROXY=1  l'adresse et le pays du joueur sont lus dans X-Client-Ip et X-Client-Country, POSÉS par Caddy (même machine) : il les écrase
//                     toujours, et ne copie le pays de Cloudflare (CF-IPCountry) que si la connexion vient bien d'une adresse Cloudflare.
//   ADMIN_PUBLIC_KEY  clé publique de l'administrateur (facultatif : celle du projet par défaut ; publique, pas un secret)
// AUCUN secret. Ctrl+C ou SIGTERM pour arrêter.

import { createServer } from 'node:http';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { STATS_LIVE_LIST_BODY_MAX } from '../statistiques.mjs';
import { ouvrirBase } from './base.mjs';
import { creerServicePresence, entretien } from './service.mjs';

/** Le corps d'un battement avec liste de tables, plus une marge ; au-delà, la connexion est coupée. */
export const CORPS_MAX = STATS_LIVE_LIST_BODY_MAX + 1024;
const boucle = (a) => a === '127.0.0.1' || a === '::1' || a === '::ffff:127.0.0.1';

export async function ecouter(service, port, { proxy = false, hote = '127.0.0.1' } = {}) {
  const serveur = createServer((q, r) => {
    const direct = q.socket.remoteAddress ?? '';
    const delegue = proxy && boucle(direct);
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
        // Ce que le client aurait envoyé à la place de ces en-têtes est toujours écrasé.
        const headers = { ...q.headers };
        for (const h of ['cf-connecting-ip', 'cf-ipcountry', 'x-forwarded-for']) delete headers[h];
        headers['cf-connecting-ip'] = (delegue && String(q.headers['x-client-ip'] ?? '').split(',').pop().trim()) || direct;
        if (delegue && q.headers['x-client-country']) headers['cf-ipcountry'] = String(q.headers['x-client-country']);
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

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const env = process.env;
  const fichier = resolve(env.PRESENCE_BASE ?? '/var/lib/cp-presence/presence.sqlite');
  mkdirSync(dirname(fichier), { recursive: true });
  const base = ouvrirBase(fichier);
  const service = creerServicePresence({ db: base, env: { ...(env.ADMIN_PUBLIC_KEY ? { ADMIN_PUBLIC_KEY: env.ADMIN_PUBLIC_KEY } : {}) } });
  // Chaque heure, comme le cron du Worker : agrégation des heures et des jours, listes de tables, battements anciens.
  const heure = () => entretien(base, Date.now()).catch((e) => console.error('entretien', e instanceof Error ? e.message : String(e)));
  void heure();
  const minuteur = setInterval(heure, 3_600_000);
  minuteur.unref();
  const serveur = await ecouter(service, Number(env.PRESENCE_PORT ?? 8100), { proxy: env.PRESENCE_PROXY === '1' });
  console.log(`présence sur http://127.0.0.1:${serveur.port} (PID ${process.pid})`);
  const arreter = async () => {
    clearInterval(minuteur);
    await serveur.fermer();
    base.fermer();
    process.exit(0);
  };
  process.on('SIGTERM', arreter);
  process.on('SIGINT', arreter);
}
