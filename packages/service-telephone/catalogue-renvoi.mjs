// Le registre du Catalogue vit sur le VPS (catalogue-vps/) ; le Worker n'y garde que des renvois, le temps de la transition.
// Deux réglages du Worker (wrangler.toml [vars] ou tableau de bord), tous deux absents tant que le registre est ici :
//   CATALOGUE_GEL=1       maintenance de la copie : toute route du Catalogue répond 503, rien n'est écrit
//   CATALOGUE_ORIGINE     « https://catalogue.cyberpinball.com » : le registre est là-bas. Les bornes et la console qui
//                         viennent encore ici sont renvoyées (308, même méthode, même corps : la requête signée reste valable),
//                         et le nombre de renvois par jour est compté (table renvois_catalogue) : plus aucun renvoi pendant
//                         quatorze jours, c'est que l'ancienne adresse ne sert plus.
// Le Worker ne dépend du VPS pour rien d'autre que l'oubli d'un joueur (voir effacerChezCatalogue) : le VPS tire et sert, le Worker
// ne l'attend jamais pour répondre à un joueur.

const HEADERS = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' };
const json = (status, body, extra = {}) => new Response(JSON.stringify(body), { status, headers: { ...HEADERS, ...extra } });

/** L'adresse du registre : seulement un https:// sans chemin (un réglage faux ne renvoie jamais ailleurs). */
export function catalogueOrigine(env) {
  const value = typeof env.CATALOGUE_ORIGINE === 'string' ? env.CATALOGUE_ORIGINE.trim().replace(/\/+$/, '') : '';
  return /^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(value) ? value : undefined;
}

/**
 * Une route du Catalogue (/api/catalogue/… ou /api/admin/catalogue/…) arrivée au Worker : en maintenance, ou renvoyée au VPS.
 * `undefined` : le Worker la sert lui-même (registre encore ici).
 */
export async function renvoiCatalogue(env, request, url, now) {
  const path = url.pathname;
  if (!path.startsWith('/api/catalogue/') && !path.startsWith('/api/admin/catalogue/')) return undefined;
  if (env.CATALOGUE_GEL === '1') return json(503, { erreur: 'maintenance' });
  const origine = catalogueOrigine(env);
  if (!origine) return undefined;
  if (env.RETOURS) {
    try {
      await env.RETOURS.prepare('INSERT INTO renvois_catalogue (jour, n) VALUES (?1, 1) ON CONFLICT (jour) DO UPDATE SET n = n + 1').bind(new Date(now).toISOString().slice(0, 10)).run();
    } catch {
      // Le compte est une aide : un renvoi ne s'arrête jamais pour lui.
    }
  }
  // La page du téléphone (même origine que le Worker) ne suit pas un renvoi d'un domaine à l'autre : elle lit l'adresse et s'y rend.
  if (path.startsWith('/api/catalogue/telephone/')) return json(200, { deplace: origine });
  return new Response(null, { status: 308, headers: { Location: origine + path + url.search, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } });
}

/**
 * L'oubli d'un joueur (op « forget ») : une fois le registre sur le VPS, ce qu'il y garde de sa borne doit s'effacer aussi.
 * Appelée AVANT l'écriture du Worker, avec le texte exact que la borne a signé : si le VPS ne répond pas, rien n'est effacé
 * ici non plus (la borne réessaiera), et le VPS accepte la même requête autant de fois qu'il le faut (effacer est sans effet la deuxième fois).
 * Rend undefined si c'est fait (ou si le registre est encore ici), sinon la réponse à rendre.
 */
export async function effacerChezCatalogue(env, texte, fetcher = fetch) {
  const origine = catalogueOrigine(env);
  if (!origine) return undefined;
  try {
    const r = await fetcher(`${origine}/api/catalogue/oubli`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: texte, signal: AbortSignal.timeout(8000) });
    if (r.ok) return undefined;
  } catch {
    // Le VPS ne répond pas : même suite.
  }
  return json(503, { erreur: 'catalogue' });
}
