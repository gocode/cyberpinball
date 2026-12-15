// Créer la clé d'accès de son compte de créateur avec le téléphone (https://t.cyberpinball.com/createur#<jeton>),
// pour une borne sans clavier ni souris. La borne montre le QR code, ce téléphone fait le reste :
// 1. la page s'ouvre et se lie au QR code par un secret au hasard : un second téléphone est refusé ;
// 2. le téléphone crée la clé d'accès (visage, empreinte ou code), puis les dix codes de récupération.
//    Le service ne reçoit que la clé publique et l'empreinte des codes ;
// 3. codes gardés, les deux écrans montrent le même nombre : le joueur valide sur la borne, et c'est
//    seulement là que le compte se crée.
// Le jeton est dans le fragment de l'adresse, que le navigateur n'envoie pas en ouvrant la page. Ce qui doit
// survivre à un rechargement (secret, codes pas encore gardés) reste dans la mémoire de cet onglet.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.cyberCreateur = api;
    api.start(root);
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const TEXTS = {
    fr: {
      wait: 'Un instant…',
      openTitle: 'Crée ta clé d’accès',
      openText: 'Elle remplace le mot de passe de ton compte de créateur. Ton téléphone va te demander ton visage, ton empreinte ou ton code.',
      nameLabel: 'Nom public, choisi sur ta borne',
      openPrivate: 'Ton visage et ton empreinte ne quittent jamais ton téléphone.',
      create: 'Créer ma clé d’accès',
      notMe: 'Ce n’est pas moi',
      notCreated: 'Clé d’accès pas créée : recommence.',
      codesTitle: 'Garde tes codes de récupération',
      codesText: 'Si tu perds ton téléphone, un de ces codes te rendra ton compte. Chacun sert une seule fois. Ils ne seront plus montrés.',
      save: 'Enregistrer mes codes',
      saved: 'Codes enregistrés dans tes téléchargements',
      copy: 'Copier',
      copied: 'Codes copiés',
      copyFailed: 'Copie impossible : note-les',
      kept: 'Je les ai gardés',
      file: 'Cyber Pinball - codes de récupération.txt',
      fileHead: 'Cyber Pinball : codes de récupération du compte de créateur {name}',
      fileText: 'Chaque code sert une seule fois. Ne les montre à personne.',
      compareTitle: 'Regarde ta borne',
      compareText: 'Elle doit afficher le même nombre :',
      compareOk: 'Si c’est bien lui, valide sur ta borne pour créer ton compte.',
      compareNo: 'Le nombre est différent ? Choisis « Non, recommencer » sur la borne.',
      doneTitle: 'Ton compte de créateur est créé',
      doneText: '{name}, la suite se passe sur ta borne. Tu peux fermer cette page.',
      staleTitle: 'Ce QR code n’est plus valable',
      staleText: 'Il sert une seule fois, pendant quelques minutes. Sur ta borne, choisis « Afficher un nouveau QR code », puis vise-le.',
      takenTitle: 'QR code déjà ouvert ailleurs',
      takenText: 'Un autre téléphone, ou un autre onglet, l’a ouvert avant celui-ci. Si ce n’est pas toi, choisis « Recommencer avec un nouveau QR code » sur ta borne.',
      refusedTitle: 'C’est noté',
      refusedText: 'Rien n’a été créé. Tu peux fermer cette page.',
      oldTitle: 'Ce navigateur ne crée pas de clé d’accès',
      oldText: 'Ouvre le QR code avec l’appareil photo du téléphone, dans Safari ou dans Chrome. Sinon, sur la borne : « Utiliser Windows Hello sur ce PC ».',
      offlineTitle: 'Pas de réponse du service',
      offlineText: 'Vérifie que ton téléphone est relié à Internet, puis réessaie.',
      retry: 'Réessayer',
      offlineNote: 'Pas de réponse du service : réessaie.',
      bareTitle: 'Compte de créateur',
      bareText: 'Cette page s’ouvre en visant le QR code que la borne affiche pendant la création du compte.',
      openTitleBack: 'Crée ta nouvelle clé d’accès',
      openTextBack: 'Elle remplace celle que tu as perdue. Ton téléphone va te demander ton visage, ton empreinte ou ton code.',
      nameLabelBack: 'Compte à retrouver',
      compareOkBack: 'Si c’est bien lui, valide sur ta borne pour retrouver ton compte.',
      doneTitleBack: 'Ton compte de créateur est retrouvé',
    },
    en: {
      wait: 'One moment…',
      openTitle: 'Create your passkey',
      openText: 'It replaces the password of your creator account. Your phone will ask for your face, your fingerprint or your passcode.',
      nameLabel: 'Public name, chosen on your cabinet',
      openPrivate: 'Your face and fingerprint never leave your phone.',
      create: 'Create my passkey',
      notMe: 'This isn’t me',
      notCreated: 'Passkey not created: try again.',
      codesTitle: 'Keep your recovery codes',
      codesText: 'If you lose your phone, one of these codes will give you your account back. Each works once. They won’t be shown again.',
      save: 'Save my codes',
      saved: 'Codes saved to your downloads',
      copy: 'Copy',
      copied: 'Codes copied',
      copyFailed: 'Couldn’t copy: write them down',
      kept: 'I’ve kept them',
      file: 'Cyber Pinball - recovery codes.txt',
      fileHead: 'Cyber Pinball: recovery codes for the creator account {name}',
      fileText: 'Each code works once. Don’t show them to anyone.',
      compareTitle: 'Look at your cabinet',
      compareText: 'It should show the same number:',
      compareOk: 'If it does, confirm on your cabinet to create your account.',
      compareNo: 'Is the number different? Choose “No, start over” on the cabinet.',
      doneTitle: 'Your creator account is created',
      doneText: '{name}, carry on at your cabinet. You can close this page.',
      staleTitle: 'This QR code is no longer valid',
      staleText: 'It works once, for a few minutes. On your cabinet, choose “Show a new QR code”, then scan it.',
      takenTitle: 'QR code already open elsewhere',
      takenText: 'Another phone, or another tab, opened it before this one. If that wasn’t you, choose “Start over with a new QR code” on your cabinet.',
      refusedTitle: 'Got it',
      refusedText: 'Nothing was created. You can close this page.',
      oldTitle: 'This browser can’t create a passkey',
      oldText: 'Open the QR code with your phone’s camera, in Safari or Chrome. Otherwise, on the cabinet: “Use Windows Hello on this PC”.',
      offlineTitle: 'No answer from the service',
      offlineText: 'Check that your phone is connected to the Internet, then try again.',
      retry: 'Try again',
      offlineNote: 'No answer from the service: try again.',
      bareTitle: 'Creator account',
      bareText: 'This page opens by scanning the QR code your cabinet shows while creating the account.',
      openTitleBack: 'Create your new passkey',
      openTextBack: 'It replaces the one you lost. Your phone will ask for your face, your fingerprint or your passcode.',
      nameLabelBack: 'Account to recover',
      compareOkBack: 'If it does, confirm on your cabinet to get your account back.',
      doneTitleBack: 'Your creator account is back',
    },
  };

  const language = (languages) => (String((languages && languages[0]) || 'en').toLowerCase().startsWith('fr') ? 'fr' : 'en');

  /** Comme creator-catalog.ts : mêmes signes (sans O, 0, I ni 1), même forme, même empreinte. */
  const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const CODES = 10;
  const CODE_PREFIX = 'cyberpinball:catalogue-recuperation:v1\n';
  /** Le service accepte vingt relevés par minute. */
  const FOLLOW_MS = 4000;

  const toB64u = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const fromB64u = (text) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

  function recoveryCodes(crypto) {
    const codes = new Set();
    while (codes.size < CODES) {
      const signs = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => ALPHABET[b & 31]).join('');
      codes.add(signs.match(/.{4}/g).join('-'));
    }
    return [...codes];
  }

  async function digest(crypto, code) {
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(CODE_PREFIX + code));
    return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  /**
   * Le parcours, sans la page : `show(view)` reçoit l'écran à montrer, { screen, name, codes, number, note }.
   * `env` : { token, crypto, fetch, credentials, passkeys (PublicKeyCredential), storage, later, show }.
   */
  function createFlow(env) {
    const { token, crypto, storage } = env;
    const MEMORY = `cyberpinball.createur.${token}`;
    let memory = { secret: toB64u(crypto.getRandomValues(new Uint8Array(16))) };
    let view = { screen: 'wait' };
    let challenge;
    let busy = false;
    /** Le registre des créateurs : sur le Worker (adresse relative) tant qu'il n'a pas dit qu'il est parti. */
    const REGISTRY = 'https://catalogue.cyberpinball.com';
    let base = '';

    // `reprise` : ce QR code retrouve un compte, les écrans le disent autrement.
    const show = (next) => env.show((view = memory.reprise ? { ...next, reprise: memory.reprise } : next));
    function keep(change) {
      memory = { ...memory, ...change };
      try {
        storage.setItem(MEMORY, JSON.stringify(memory));
      } catch {
        // Mémoire refusée : un rechargement de la page obligera à recommencer.
      }
    }

    /** Une demande au service : { status, json }, undefined sans réponse. */
    async function ask(route, more) {
      try {
        const r = await env.fetch(`${base}/api/catalogue/telephone/${route}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jeton: token, secret: memory.secret, ...more }) });
        if (r.status >= 500 || r.status === 429) return undefined;
        const json = await r.json();
        // Le registre est passé sur le VPS : le Worker le dit, la page s'y rend (seulement à l'adresse connue d'avance).
        if (r.status === 200 && json && json.deplace === REGISTRY && base !== REGISTRY) {
          base = REGISTRY;
          return await ask(route, more);
        }
        return { status: r.status, json };
      } catch {
        return undefined;
      }
    }

    /** Le QR code ne vaut plus : une clé déjà créée ici n'ouvrira aucun compte, le téléphone peut l'oublier. */
    function ended(screen) {
      const orphan = screen === 'stale' && memory.cred && memory.cred.id;
      if (orphan && env.passkeys && env.passkeys.signalUnknownCredential) {
        Promise.resolve(env.passkeys.signalUnknownCredential({ rpId: memory.domain, credentialId: orphan })).catch(() => {});
      }
      forget();
      show({ screen });
    }

    function forget() {
      try {
        storage.removeItem(MEMORY);
      } catch {
        // Rien n'était gardé.
      }
    }

    /** L'écran que dit l'état du service. */
    function follow(json) {
      if (json.nom) keep({ name: json.nom, domain: json.domaine, reprise: json.reprise });
      challenge = json.defi;
      const name = memory.name || '';
      if (json.etat === 'ouvert') return memory.cred ? void sendKey() : show({ screen: 'open', name });
      if (json.etat === 'cle') return memory.codes ? show({ screen: 'codes', name, codes: memory.codes }) : ended('stale');
      if (json.etat === 'gardes') {
        // Codes gardés : le téléphone ne les montre plus, et cet onglet les oublie.
        if (memory.codes) keep({ codes: undefined });
        if (view.screen !== 'compare') show({ screen: 'compare', name, number: json.nombre });
        return void env.later(watch, FOLLOW_MS);
      }
      if (json.etat === 'fini') {
        forget();
        return show({ screen: 'done', name });
      }
      return ended(json.etat === 'refus' ? 'refused' : 'stale');
    }

    function answer(r) {
      if (!r) return false;
      if (r.status === 200) follow(r.json);
      else ended(r.json.erreur === 'pris' ? 'taken' : 'stale');
      return true;
    }

    async function open() {
      if (!env.passkeys || !env.credentials) return show({ screen: 'old' });
      try {
        const kept = JSON.parse(storage.getItem(MEMORY) || 'null');
        if (kept && typeof kept.secret === 'string') memory = kept;
      } catch {
        // Mémoire illisible : on repart de zéro.
      }
      keep({});
      show({ screen: 'wait' });
      if (!answer(await ask('ouvrir', { cle: memory.cred && memory.cred.id }))) show({ screen: 'offline' });
    }

    async function create() {
      if (busy || view.screen !== 'open') return;
      busy = true;
      try {
        if (!challenge) {
          // Le défi précédent a servi : un neuf, puis la demande au téléphone.
          const again = await ask('ouvrir', {});
          if (!again) return show({ ...view, note: 'offlineNote' });
          if (again.status !== 200 || again.json.etat !== 'ouvert') return void answer(again);
          challenge = again.json.defi;
        }
        const used = challenge;
        let made;
        try {
          made = await env.credentials.create({
            publicKey: {
              rp: { id: memory.domain, name: 'Cyber Pinball' },
              user: { id: crypto.getRandomValues(new Uint8Array(16)), name: memory.name, displayName: memory.name },
              challenge: fromB64u(used),
              pubKeyCredParams: [-7, -8, -257].map((alg) => ({ type: 'public-key', alg })),
              authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'required', userVerification: 'required' },
              attestation: 'none',
              timeout: 120000,
            },
          });
        } catch {
          return show({ ...view, note: 'notCreated' });
        }
        // Retrouvé avec un code : les autres restent bons, aucun neuf.
        const codes = memory.reprise === 'code' ? undefined : recoveryCodes(crypto);
        keep({ codes, cred: { id: toB64u(made.rawId), client: toB64u(made.response.clientDataJSON), attestation: toB64u(made.response.attestationObject) } });
        await sendKey();
      } finally {
        busy = false;
      }
    }

    /** Envoie la clé publique et l'empreinte des codes ; la même demande peut repartir telle quelle. */
    async function sendKey() {
      show({ screen: 'wait' });
      const body = { cred: memory.cred, codes: memory.codes && (await Promise.all(memory.codes.map((c) => digest(crypto, c)))) };
      const r = (await ask('cle', body)) || (await ask('cle', body));
      if (!r) return show({ screen: 'offline' });
      if (r.status === 403) {
        keep({ cred: undefined, codes: undefined });
        challenge = undefined;
        return show({ screen: 'open', name: memory.name, note: 'notCreated' });
      }
      answer(r);
    }

    async function kept() {
      if (busy || view.screen !== 'codes') return;
      busy = true;
      try {
        if (!answer(await ask('gardes', {}))) show({ ...view, note: 'offlineNote' });
      } finally {
        busy = false;
      }
    }

    async function refuse() {
      if (busy || view.screen !== 'open') return;
      busy = true;
      try {
        const r = await ask('refuser', {});
        if (!r) return show({ ...view, note: 'offlineNote' });
        ended('refused');
      } finally {
        busy = false;
      }
    }

    /** Suit la borne pendant que le joueur compare ; sans réponse, il y aura une prochaine fois. */
    async function watch() {
      if (view.screen !== 'compare') return;
      if (!answer(await ask('etat', { cle: memory.cred && memory.cred.id }))) env.later(watch, FOLLOW_MS);
    }

    return { open, create, kept, refuse, watch, view: () => view };
  }

  // ---------- La page ----------

  const ICONS = { check: ['M4 12.5 9.5 18 20 6.5'], clock: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18', 'M12 7v5l3.5 2'] };

  function start(win) {
    const { document, navigator } = win;
    const T = TEXTS[language(navigator.languages)];
    document.documentElement.lang = T === TEXTS.fr ? 'fr' : 'en';
    const page = document.getElementById('page');
    const el = (tag, className, text) => {
      const node = document.createElement(tag);
      if (className) node.className = className;
      if (text !== undefined) node.textContent = text;
      return node;
    };
    const icon = (name, tone) => {
      const box = el('div', `state${tone ? ` ${tone}` : ''}`);
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.setAttribute('aria-hidden', 'true');
      for (const d of ICONS[name]) {
        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('d', d);
        svg.append(path);
      }
      box.append(svg);
      return box;
    };
    const button = (label, run, primary) => {
      const b = el('button', primary ? 'primary' : '', label);
      b.type = 'button';
      b.addEventListener('click', run);
      return b;
    };
    const named = (text, name) => text.replace('{name}', () => name || '');
    const said = (view, key) => T[view.reprise ? `${key}Back` : key];
    const message = (title, text, mark, ...buttons) => ({ body: [...(mark ? [mark] : []), el('h1', 'center', title), el('p', 'center', text)], buttons });

    let flow;
    const note = el('p', 'note');
    const say = (text, bad) => {
      note.className = `note${bad ? ' ko' : ''}`;
      note.textContent = text;
    };

    function codesText(view) {
      return [named(T.fileHead, view.name), T.fileText, '', ...view.codes].join('\r\n');
    }
    function save(view) {
      const link = document.createElement('a');
      link.href = win.URL.createObjectURL(new win.Blob([`﻿${codesText(view)}\r\n`], { type: 'text/plain;charset=utf-8' }));
      link.download = T.file;
      link.click();
      win.setTimeout(() => win.URL.revokeObjectURL(link.href), 60000);
      say(T.saved);
    }
    async function copy(view) {
      try {
        await navigator.clipboard.writeText(codesText(view));
        say(T.copied);
      } catch {
        say(T.copyFailed, true);
      }
    }

    const SCREENS = {
      wait: () => message(T.wait, ''),
      open: (view) => {
        const card = el('div', 'card');
        card.append(el('small', '', said(view, 'nameLabel')), el('b', '', view.name));
        return { body: [el('h1', '', said(view, 'openTitle')), el('p', '', said(view, 'openText')), card, el('p', '', T.openPrivate)], buttons: [button(T.create, () => flow.create(), true), button(T.notMe, () => flow.refuse())] };
      },
      codes: (view) => {
        const card = el('div', 'card codes');
        card.append(...view.codes.map((c) => el('span', '', c)));
        return { body: [el('h1', '', T.codesTitle), el('p', '', T.codesText), card], buttons: [button(T.save, () => save(view), true), button(T.copy, () => void copy(view)), button(T.kept, () => flow.kept())] };
      },
      compare: (view) => {
        const card = el('div', 'card');
        card.append(el('div', 'num', `${view.number.slice(0, 2)} ${view.number.slice(2)}`));
        return { body: [el('h1', 'center', T.compareTitle), el('p', 'center', T.compareText), card, el('p', 'center', said(view, 'compareOk')), el('p', 'center', T.compareNo)], buttons: [] };
      },
      done: (view) => message(said(view, 'doneTitle'), named(T.doneText, view.name), icon('check')),
      stale: () => message(T.staleTitle, T.staleText, icon('clock', 'ko')),
      taken: () => message(T.takenTitle, T.takenText, icon('clock', 'ko')),
      refused: () => message(T.refusedTitle, T.refusedText, icon('check')),
      old: () => message(T.oldTitle, T.oldText, icon('clock', 'ko')),
      offline: () => message(T.offlineTitle, T.offlineText, icon('clock', 'ko'), button(T.retry, () => void flow.open(), true)),
      bare: () => message(T.bareTitle, T.bareText),
    };

    function show(view) {
      const { body, buttons } = SCREENS[view.screen](view);
      const brand = el('div', 'brand', 'CYBER ');
      brand.append(el('span', '', 'PINBALL'));
      const actions = el('div');
      actions.id = 'actions';
      say(view.note ? T[view.note] : '', true);
      actions.append(...(buttons.length ? [note] : []), ...buttons);
      page.dataset.screen = view.screen;
      page.replaceChildren(brand, ...body, actions);
    }

    // Un nouveau QR code ouvert dans le même onglet ne change que le fragment.
    win.addEventListener('hashchange', () => win.location.reload());
    const token = String(win.location.hash || '').slice(1);
    if (!/^[A-Za-z0-9_-]{22}$/.test(token)) return show({ screen: 'bare' });
    let storage;
    try {
      storage = win.sessionStorage;
    } catch {
      storage = undefined;
    }
    flow = createFlow({ token, crypto: win.crypto, fetch: win.fetch.bind(win), credentials: navigator.credentials, passkeys: win.PublicKeyCredential, storage, later: (run, ms) => win.setTimeout(run, ms), show });
    void flow.open();
  }

  return { TEXTS, language, recoveryCodes, digest, createFlow, start };
});
