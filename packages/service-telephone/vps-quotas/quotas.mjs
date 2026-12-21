// cp-quotas : alerte avant le mur des quotas gratuits de Cloudflare (20/12/2026, après la coupure du quota KV).
//   node quotas.mjs surveiller   (défaut) lit l'usage du jour UTC, prévient à 50 % puis 80 % d'un quota
//   node quotas.mjs verifier     affiche l'usage et les parts, sans prévenir ni écrire (essai du jeton)
// Lit l'API GraphQL Analytics de Cloudflare avec un jeton en LECTURE SEULE (permission « Analytics : lecture » du compte).
// Les quotas se comptent pour tout le compte par jour UTC : aucune base, aucun espace ni script à nommer.
// Prévient par healthchecks.io (adresse de ping = secret, dans le fichier de réglages) :
//   - un seuil franchi pour la première fois dans la journée : appel de <adresse>/fail avec le détail (courriel de healthchecks) ;
//   - sinon un ping de réussite (le contrôle redevient vert) ; si le minuteur ne passe plus, healthchecks prévient lui-même ;
//   - une mesure impossible (jeton, API, champ GraphQL) : /fail aussi, pour ne jamais se taire sans le dire.
// Réglages (variables d'environnement, fichier 0600 lu par systemd) : CF_ACCOUNT_ID, CF_API_TOKEN, CP_QUOTAS_PING,
//   CP_QUOTAS_ETAT (défaut /var/lib/cp-quotas/etat.json), CP_QUOTAS_SEUILS (défaut « 0.5,0.8 »), QUOTA_<NOM> pour changer un plafond,
//   CF_API_BASE (essais seulement).
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** Plafonds de l'offre gratuite (à revérifier sur le tableau de bord ; `QUOTA_<cle>` dans le fichier de réglages les remplace). */
export const QUOTAS = [
  { cle: 'WORKERS_REQUETES', nom: 'Workers : requêtes', plafond: 100_000 },
  { cle: 'D1_ECRITURES', nom: 'D1 : lignes écrites', plafond: 100_000 },
  { cle: 'D1_LECTURES', nom: 'D1 : lignes lues', plafond: 5_000_000 },
  { cle: 'KV_ECRITURES', nom: 'KV : écritures', plafond: 1_000 },
  { cle: 'KV_LECTURES', nom: 'KV : lectures', plafond: 100_000 },
  { cle: 'AI_NEURONES', nom: 'Workers AI : neurones', plafond: 10_000, facultatif: true },
];

/** Un jour UTC : « AAAA-MM-JJ ». */
export const jourUtc = (ms) => new Date(ms).toISOString().slice(0, 10);

/**
 * Les requêtes GraphQL, une par ressource : un champ refusé par Cloudflare ne doit faire taire que sa ligne.
 * Le jour est celui du quota (UTC) : de minuit à maintenant.
 */
export function requetes(compte, now) {
  const jour = jourUtc(now);
  const debut = `${jour}T00:00:00Z`;
  const fin = new Date(now + 60_000).toISOString().replace(/\.\d+Z$/, 'Z');
  const enveloppe = (corps) => `query { viewer { accounts(filter: { accountTag: "${compte}" }) { ${corps} } } }`;
  return {
    workers: enveloppe(`workersInvocationsAdaptive(limit: 10000, filter: { datetime_geq: "${debut}", datetime_leq: "${fin}" }) { sum { requests } }`),
    d1: enveloppe(`d1AnalyticsAdaptiveGroups(limit: 10000, filter: { date_geq: "${jour}", date_leq: "${jour}" }) { sum { rowsRead rowsWritten } }`),
    kv: enveloppe(`kvOperationsAdaptiveGroups(limit: 10000, filter: { date_geq: "${jour}", date_leq: "${jour}" }) { sum { requests } dimensions { actionType } }`),
    ai: enveloppe(`aiInferenceAdaptiveGroups(limit: 10000, filter: { datetime_geq: "${debut}", datetime_leq: "${fin}" }) { sum { totalNeurons } }`),
  };
}

const nombre = (x) => (typeof x === 'number' && Number.isFinite(x) ? x : 0);
const groupes = (reponse, champ) => reponse?.data?.viewer?.accounts?.[0]?.[champ] ?? [];

/** De la réponse de chaque requête à { cle: nombre } ; une réponse absente ou en erreur laisse sa clé hors du résultat. */
export function usageDe(reponses) {
  const usage = {};
  if (reponses.workers) usage.WORKERS_REQUETES = groupes(reponses.workers, 'workersInvocationsAdaptive').reduce((n, g) => n + nombre(g.sum?.requests), 0);
  if (reponses.d1) {
    const g = groupes(reponses.d1, 'd1AnalyticsAdaptiveGroups');
    usage.D1_ECRITURES = g.reduce((n, x) => n + nombre(x.sum?.rowsWritten), 0);
    usage.D1_LECTURES = g.reduce((n, x) => n + nombre(x.sum?.rowsRead), 0);
  }
  if (reponses.kv) {
    const g = groupes(reponses.kv, 'kvOperationsAdaptiveGroups');
    usage.KV_ECRITURES = g.filter((x) => ['write', 'delete'].includes(x.dimensions?.actionType)).reduce((n, x) => n + nombre(x.sum?.requests), 0);
    usage.KV_LECTURES = g.filter((x) => ['read', 'list'].includes(x.dimensions?.actionType) || x.dimensions?.actionType === undefined).reduce((n, x) => n + nombre(x.sum?.requests), 0);
  }
  if (reponses.ai) usage.AI_NEURONES = groupes(reponses.ai, 'aiInferenceAdaptiveGroups').reduce((n, g) => n + nombre(g.sum?.totalNeurons), 0);
  return usage;
}

/** Les plafonds : ceux de l'offre gratuite, ou ceux du fichier de réglages (QUOTA_<cle>). */
export function plafonds(env) {
  return QUOTAS.map((q) => {
    const voulu = Number(env[`QUOTA_${q.cle}`]);
    return { ...q, plafond: Number.isFinite(voulu) && voulu > 0 ? voulu : q.plafond };
  });
}

/** Seuils d'alerte, croissants (défaut 50 % et 80 %). */
export function seuilsDe(env) {
  const liste = String(env.CP_QUOTAS_SEUILS ?? '0.5,0.8').split(',').map(Number).filter((x) => x > 0 && x <= 1).sort((a, b) => a - b);
  return liste.length ? liste : [0.5, 0.8];
}

/**
 * Compare l'usage aux seuils. `etat` = { jour, niveaux: { cle: seuil déjà annoncé } } : un seuil n'est annoncé qu'une fois par jour UTC.
 * Rend { lignes, nouveaux, etat }. `nouveaux` : les quotas dont le seuil franchi est plus haut que celui déjà annoncé.
 * La projection (usage / part de la journée écoulée) n'alerte pas seule : elle s'affiche pour juger si le mur est atteint avant minuit.
 */
export function evaluer(usage, quotas, seuils, etat, now) {
  const jour = jourUtc(now);
  const niveaux = etat?.jour === jour ? { ...(etat.niveaux ?? {}) } : {};
  const ecoule = Math.max(0.02, (now - Date.parse(`${jour}T00:00:00Z`)) / 86_400_000);
  const lignes = [];
  const nouveaux = [];
  for (const q of quotas) {
    if (!(q.cle in usage)) {
      lignes.push({ ...q, usage: undefined, part: undefined, projection: undefined, seuil: 0 });
      continue;
    }
    const part = usage[q.cle] / q.plafond;
    const seuil = seuils.filter((s) => part >= s).pop() ?? 0;
    const ligne = { ...q, usage: usage[q.cle], part, projection: part / ecoule, seuil };
    lignes.push(ligne);
    if (seuil > (niveaux[q.cle] ?? 0)) {
      nouveaux.push(ligne);
      niveaux[q.cle] = seuil;
    }
  }
  return { lignes, nouveaux, etat: { jour, niveaux } };
}

const pct = (x) => `${(x * 100).toFixed(x < 0.1 ? 1 : 0).replace('.', ',')} %`;
const fr = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

/** Le texte du résumé : une ligne par quota (ce que healthchecks.io montre dans son courriel et son journal). */
export function resume(lignes, now) {
  const tete = `Quotas Cloudflare, jour UTC ${jourUtc(now)}, relevé ${new Date(now).toISOString().slice(11, 16)} UTC`;
  return [
    tete,
    ...lignes.map((l) => (l.usage === undefined ? `- ${l.nom} : non mesuré` : `- ${l.nom} : ${fr(l.usage)} / ${fr(l.plafond)} (${pct(l.part)}), projeté ${pct(l.projection)} en fin de journée`)),
  ].join('\n');
}

function lireEtat(fichier) {
  try {
    return JSON.parse(readFileSync(fichier, 'utf8'));
  } catch {
    return undefined;
  }
}
function ecrireEtat(fichier, etat) {
  mkdirSync(path.dirname(fichier), { recursive: true });
  const tmp = `${fichier}.tmp`;
  writeFileSync(tmp, JSON.stringify(etat));
  renameSync(tmp, fichier);
}

async function graphql(env, requete, fetchImpl) {
  const base = env.CF_API_BASE ?? 'https://api.cloudflare.com/client/v4';
  const r = await fetchImpl(`${base}/graphql`, {
    method: 'POST',
    headers: { authorization: `Bearer ${env.CF_API_TOKEN}`, 'content-type': 'application/json' },
    body: JSON.stringify({ query: requete }),
    signal: AbortSignal.timeout(30_000),
  });
  const texte = await r.text();
  let json;
  try {
    json = JSON.parse(texte);
  } catch {
    throw new Error(`HTTP ${r.status} : réponse illisible`);
  }
  if (!r.ok || (json.errors && json.errors.length)) throw new Error(`HTTP ${r.status} : ${(json.errors ?? []).map((e) => e.message).join(' ; ').slice(0, 300) || 'erreur'}`);
  return json;
}

/** Lit les quatre requêtes ; rend { usage, erreurs }. Le jeton n'apparaît dans aucun message. */
export async function mesurer(env, now, fetchImpl = fetch) {
  const reponses = {};
  const erreurs = {};
  const liste = requetes(env.CF_ACCOUNT_ID, now);
  for (const [nom, requete] of Object.entries(liste)) {
    try {
      reponses[nom] = await graphql(env, requete, fetchImpl);
    } catch (e) {
      const message = String(e.message ?? e);
      erreurs[nom] = env.CF_API_TOKEN ? message.split(env.CF_API_TOKEN).join('***') : message;
    }
  }
  return { usage: usageDe(reponses), erreurs };
}

async function pinguer(env, suffixe, corps, fetchImpl) {
  if (!env.CP_QUOTAS_PING) return false;
  try {
    const r = await fetchImpl(`${env.CP_QUOTAS_PING.replace(/\/+$/, '')}${suffixe}`, { method: 'POST', body: corps.slice(0, 9000), signal: AbortSignal.timeout(15_000) });
    return r.ok;
  } catch {
    return false;
  }
}

/** Un passage. `sortie` reçoit les lignes du journal. Rend { code, texte } (code 0 : mesure faite, même si un seuil est franchi). */
export async function surveiller(env, { now = Date.now(), fetchImpl = fetch, sortie = console.log, ecrire = true } = {}) {
  const fichier = env.CP_QUOTAS_ETAT ?? '/var/lib/cp-quotas/etat.json';
  const quotas = plafonds(env);
  const { usage, erreurs } = await mesurer(env, now, fetchImpl);
  // Seuls Workers, D1 et KV sont indispensables ; l'IA est facultative (son champ GraphQL est le moins documenté).
  const manque = quotas.filter((q) => !q.facultatif && !(q.cle in usage));
  const { lignes, nouveaux, etat } = evaluer(usage, quotas, seuilsDe(env), lireEtat(fichier), now);
  const texte = resume(lignes, now) + (Object.keys(erreurs).length ? `\nMesures en erreur : ${Object.entries(erreurs).map(([k, v]) => `${k} (${v})`).join(' ; ')}` : '');
  sortie(texte);
  if (manque.length) {
    sortie(`ALERTE : mesure impossible pour ${manque.map((q) => q.nom).join(', ')}`);
    await pinguer(env, '/fail', `Mesure des quotas impossible : ${manque.map((q) => q.nom).join(', ')}\n${texte}`, fetchImpl);
    return { code: 1, texte };
  }
  if (nouveaux.length) {
    const titre = nouveaux.map((l) => `${l.nom} ${pct(l.part)} (seuil ${Math.round(l.seuil * 100)} %)`).join(' ; ');
    sortie(`ALERTE : ${titre}`);
    await pinguer(env, '/fail', `ALERTE QUOTA CLOUDFLARE : ${titre}\n${texte}`, fetchImpl);
  } else {
    await pinguer(env, '', texte, fetchImpl);
  }
  if (ecrire) ecrireEtat(fichier, etat);
  return { code: 0, texte };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const commande = process.argv[2] ?? 'surveiller';
  const env = process.env;
  if (!env.CF_ACCOUNT_ID || !env.CF_API_TOKEN) {
    console.error('CF_ACCOUNT_ID et CF_API_TOKEN manquent (fichier de réglages).');
    process.exit(2);
  }
  if (commande === 'verifier') {
    const { code } = await surveiller({ ...env, CP_QUOTAS_PING: '' }, { ecrire: false });
    process.exit(code);
  }
  const { code } = await surveiller(env);
  process.exit(code);
}
