// Page du QR de la télécommande (https://t.cyberpinball.com/q/#k=<clé>&h=<ip>&p=<port>&a=<jeton>&b=<jeton>),
// servie par le service de l'adresse stable (worker.mjs, meme-reseau.mjs). Le téléphone est-il sur le
// même réseau que la borne ?
// 1. tout ce que porte le QR est dans le fragment de l'adresse, que le navigateur n'envoie jamais : la
//    clé, l'adresse locale de la borne et son port ne passent pas par le service ;
// 2. la page envoie au service les seuls jetons du réseau de la borne (POST /api/q, { a, b } : IPv4,
//    IPv6), des empreintes qu'il est seul à savoir calculer ; il rend { same: true | false | null }. Un
//    QR sans jeton (borne sans Internet, ou QR des préversions 0.3.1-essai.19 à 24, /q/<id>) : aucune
//    requête, le téléphone part tout de suite ;
// 3. « false » seul arrête le téléphone : « Tu n'es pas sur le même réseau que la borne », avec
//    « Essayer quand même » (un routeur peut sortir par plusieurs adresses). Tout le reste (même
//    réseau, on ne sait pas, service lent ou en panne, aucune réponse) renvoie tout de suite le
//    téléphone vers http://<ip>:<port>/#k=<clé>, l'adresse du QR d'avant. Le service ne bloque
//    jamais un téléphone qu'il ne sait pas séparer de la borne.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.cyberQrPage = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /** Attente de la réponse du service : au-delà, la page renvoie le téléphone sans savoir. */
  const WAIT_MS = 1500;

  const TEXTS = {
    fr: {
      checking: 'Connexion à la borne…',
      checkingText: 'Un instant.',
      otherTitle: 'Tu n’es pas sur le même réseau que la borne',
      otherText: 'Passe sur le Wi-Fi de la borne (pas en 4G ou 5G, pas sur le Wi-Fi invité de la box), puis réessaie.',
      retry: 'Réessayer',
      anyway: 'Essayer quand même',
      badTitle: 'QR code incomplet',
      badText: 'Scanne de nouveau le QR code de la borne : Menu système > Ma borne > Télécommande du téléphone.',
    },
    en: {
      checking: 'Connecting to the cabinet…',
      checkingText: 'One moment.',
      otherTitle: 'You are not on the same network as the cabinet',
      otherText: 'Switch to the cabinet’s Wi-Fi (not mobile data, not the router’s guest Wi-Fi), then try again.',
      retry: 'Try again',
      anyway: 'Try anyway',
      badTitle: 'Incomplete QR code',
      badText: 'Scan the cabinet’s QR code again: System menu > My cabinet > Phone remote.',
    },
  };

  /** Langue de la page : celle du téléphone, français ou anglais. */
  function language(languages) {
    const first = String((languages && languages[0]) || 'en').toLowerCase();
    return first.startsWith('fr') ? 'fr' : 'en';
  }

  /** Une adresse vers laquelle la page accepte de renvoyer : IPv4 privée et port (relayAddressOk, remote-relay.ts). */
  function localAddress(host, port) {
    if (typeof host !== 'string' || typeof port !== 'number' || !Number.isInteger(port) || port < 1 || port > 65535) return false;
    const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
    if (!m) return false;
    const [a, b, c, d] = m.slice(1).map(Number);
    if ([a, b, c, d].some((x) => x > 255)) return false;
    return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
  }

  /** Un jeton du réseau de la borne (meme-reseau.mjs, TOKEN_RE), ou undefined. */
  function token(value) {
    return typeof value === 'string' && /^[A-Za-z0-9_-]{12}$/.test(value) ? value : undefined;
  }

  /**
   * Ce que porte l'adresse (fragment) : la clé, l'adresse locale, le port, et les jetons IPv4 (a) et IPv6 (b)
   * quand la borne les a ; null si incomplet. /q/<id> : QR des préversions 0.3.1-essai.19 à 24.
   */
  function parse(location) {
    const m = /^\/q\/(?:[A-Za-z0-9_-]{22}\/?)?$/.exec(location.pathname);
    const params = new URLSearchParams(String(location.hash || '').slice(1));
    const key = params.get('k') || '';
    const host = params.get('h') || '';
    const port = Number(params.get('p'));
    if (!m || !/^[A-Za-z0-9_-]{16,64}$/.test(key) || !localAddress(host, port)) return null;
    const out = { key, host, port };
    const a = token(params.get('a'));
    const b = token(params.get('b'));
    if (a) out.a = a;
    if (b) out.b = b;
    return out;
  }

  /** La page de la borne, comme le QR d'avant : la clé dans le fragment (jamais envoyée sur le réseau). */
  function target(p) {
    return `http://${p.host}:${p.port}/#k=${p.key}`;
  }

  /**
   * Où envoyer le téléphone : { kind: 'go', url } ou { kind: 'other', url } (autre réseau : l'adresse
   * reste pour « Essayer quand même »). Au plus une requête : POST /api/q avec les seuls jetons, sans clé ni
   * adresse ; aucune sans jeton.
   */
  async function decide(env) {
    const { page } = env;
    const url = target(page);
    const tokens = {};
    if (page.a) tokens.a = page.a;
    if (page.b) tokens.b = page.b;
    if (!tokens.a && !tokens.b) return { kind: 'go', url };
    const ctl = typeof AbortController === 'function' ? new AbortController() : undefined;
    const timer = setTimeout(() => ctl && ctl.abort(), env.timeoutMs || WAIT_MS);
    try {
      const r = await env.fetch('/api/q', { method: 'POST', body: JSON.stringify(tokens), headers: { 'Content-Type': 'application/json' }, cache: 'no-store', credentials: 'omit', signal: ctl && ctl.signal });
      if (r.status === 200) {
        const answer = await r.json();
        if (answer && answer.same === false) return { kind: 'other', url };
      }
    } catch {
      // Service injoignable ou lent : on ne sait pas, le téléphone part.
    } finally {
      clearTimeout(timer);
    }
    return { kind: 'go', url };
  }

  /** La page dans le navigateur. */
  function start(win) {
    const doc = win.document;
    const tx = TEXTS[language(win.navigator.languages || [win.navigator.language])];
    doc.documentElement.lang = tx === TEXTS.fr ? 'fr' : 'en';
    const show = (title, text, actions = []) => {
      doc.getElementById('title').textContent = title;
      doc.getElementById('text').textContent = text;
      doc.getElementById('actions').replaceChildren(
        ...actions.map((a) => {
          const b = doc.createElement('button');
          b.type = 'button';
          b.className = a.primary ? 'primary' : '';
          b.textContent = a.label;
          b.addEventListener('click', a.run);
          return b;
        }),
      );
      doc.body.dataset.busy = actions.length ? '' : '1';
    };
    const page = parse(win.location);
    if (!page) return show(tx.badTitle, tx.badText);
    const go = async () => {
      show(tx.checking, tx.checkingText);
      const where = await decide({ page, fetch: win.fetch.bind(win) });
      if (where.kind === 'go') return win.location.replace(where.url);
      show(tx.otherTitle, tx.otherText, [
        { label: tx.retry, primary: true, run: go },
        { label: tx.anyway, run: () => win.location.replace(where.url) },
      ]);
    };
    void go();
  }

  return { TEXTS, WAIT_MS, language, parse, token, localAddress, target, decide, start };
});

// Dans le navigateur : la page démarre.
if (typeof window !== 'undefined' && window.document && window.cyberQrPage) window.cyberQrPage.start(window);
