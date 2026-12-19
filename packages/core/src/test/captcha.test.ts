// Cases « Je ne suis pas un robot » dans le navigateur intégré (captcha.ts, rapport -Owwrmu4_s du
// 19/12/2026) : les adresses de reCAPTCHA et d'hCaptcha échappent au bloqueur de publicités et aux
// injections comme le défi de Cloudflare ; la première case vue est notée au journal ; une case qui
// reste plus de 30 s ou revient fait proposer le navigateur de l'utilisateur. Rien ne la résout :
// le joueur la coche lui-même.

import { test, mock } from 'node:test';
import * as assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  CAPTCHA_GONE_MS,
  captchaLogLine,
  captchaPageLoaded,
  captchaSeenLine,
  captchaStuck,
  captchaStuckText,
  captchaWidgetSeen,
  isCaptchaUrl,
  isCaptchaWidgetUrl,
  isHumanCheckUrl,
} from '../captcha';
import { CHALLENGE_STUCK_COUNT, CHALLENGE_STUCK_MS } from '../cloudflare';
import { DOWNLOAD_PROBES } from '../sitesessions';

const ROOT = path.resolve(__dirname, '..', '..', '..', '..');
const APP_SRC = path.join(ROOT, 'app', 'src');

const CAPTCHA_URLS = [
  'https://www.google.com/recaptcha/api.js?hl=fr',
  'https://www.google.com/recaptcha/api2/anchor?ar=1&k=6Lxxx&co=aHR0cHM6Ly93d3cudnBmb3J1bXMub3JnOjQ0Mw..&hl=fr&v=x&size=normal',
  'https://www.google.com/recaptcha/api2/bframe?hl=fr&v=x',
  'https://www.google.com/recaptcha/enterprise/anchor?ar=1&k=6Lxxx',
  'https://www.recaptcha.net/recaptcha/api2/anchor?ar=1',
  'https://www.gstatic.com/recaptcha/releases/x/recaptcha__fr.js',
  'https://newassets.hcaptcha.com/captcha/v1/x/static/hcaptcha.html#frame=checkbox&id=1',
  'https://hcaptcha.com/1/api.js',
];

test('adresses des captchas : reCAPTCHA et hCaptcha, sur tout site', () => {
  for (const url of CAPTCHA_URLS) {
    assert.equal(isCaptchaUrl(url), true, url);
    assert.equal(isHumanCheckUrl(url), true, url);
  }
  for (const url of [
    'https://www.google.com/search?q=recaptcha',
    'https://www.google.com/',
    'https://www.gstatic.com/images/branding/product/1x/x.png',
    'https://www.vpforums.org/recaptcha/api2/anchor',
    'https://hcaptcha.com.exemple.test/x',
    'file:///recaptcha/x',
    'pas une adresse',
    undefined,
  ])
    assert.equal(isCaptchaUrl(url), false, String(url));
  // Le défi de Cloudflare reste couvert par la même porte.
  assert.equal(isHumanCheckUrl('https://challenges.cloudflare.com/turnstile/v0/api.js'), true);
  assert.equal(isHumanCheckUrl('https://www.vpforums.org/index.php?app=downloads'), false);
});

test('cadre de la case visible : l’ancre de reCAPTCHA et la case d’hCaptcha, pas l’invisible ni les images', () => {
  assert.equal(isCaptchaWidgetUrl('https://www.google.com/recaptcha/api2/anchor?ar=1&k=6Lxxx&size=normal'), true);
  assert.equal(isCaptchaWidgetUrl('https://www.google.com/recaptcha/enterprise/anchor?ar=1&k=6Lxxx'), true);
  assert.equal(isCaptchaWidgetUrl('https://newassets.hcaptcha.com/captcha/v1/x/static/hcaptcha.html#frame=checkbox&id=1'), true);
  assert.equal(isCaptchaWidgetUrl('https://www.google.com/recaptcha/api2/anchor?ar=1&k=6Lxxx&size=invisible'), false, 'reCAPTCHA invisible : pas de case');
  assert.equal(isCaptchaWidgetUrl('https://www.google.com/recaptcha/api2/bframe?hl=fr'), false, 'images du défi');
  assert.equal(isCaptchaWidgetUrl('https://www.google.com/recaptcha/api.js'), false, 'le script');
  assert.equal(isCaptchaWidgetUrl('https://newassets.hcaptcha.com/captcha/v1/x/static/hcaptcha.html#frame=challenge&id=1'), false);
});

test('le bloqueur de publicités, les injections et le préchargement laissent les captchas tranquilles', () => {
  const blocker = fs.readFileSync(path.join(APP_SRC, 'ad-blocker.ts'), 'utf8');
  assert.ok((blocker.match(/isHumanCheckUrl\(/g) ?? []).length >= 4, 'requêtes, CSP, masquage et scriptlets écartent les captchas');
  assert.doesNotMatch(blocker, /isCloudflareChallengeUrl\(/, 'une seule porte : isHumanCheckUrl');
  const acquire = fs.readFileSync(path.join(APP_SRC, 'acquire-window.ts'), 'utf8');
  assert.match(acquire, /const inChallenge = [^\n]*challenges\?\.pending\(\)[^\n]*isHumanCheckUrl\(url\)/, 'sortie audio : pas dans le cadre d’un captcha');
  assert.match(acquire, /captchaSeenLine\(/, 'la sonde de téléchargement note la case au journal');
  assert.match(acquire, /probe\.reason === 'captcha'/);
});

test('le préchargement des pages saute les cadres des captchas, avec la même liste que isCaptchaUrl', () => {
  const source = fs.readFileSync(path.join(APP_SRC, 'acquire-page-preload.ts'), 'utf8').replace(/\r\n/g, '\n');
  const body = /function inCaptchaFrame\(\): boolean \{\n([\s\S]*?)\n\}\n/.exec(source)?.[1];
  assert.ok(body, 'inCaptchaFrame existe');
  assert.match(source, /if \(!inCaptchaFrame\(\)\)\s*\n\s*contextBridge\.executeInMainWorld/);
  const inFrame = new Function('location', body!) as (loc: { hostname: string; pathname: string }) => boolean;
  for (const url of [...CAPTCHA_URLS, 'https://www.google.com/search?q=a', 'https://www.vpforums.org/', 'https://www.vpforums.org/recaptcha/x', 'https://hcaptcha.com.exemple.test/x']) {
    const u = new URL(url);
    assert.equal(inFrame({ hostname: u.hostname, pathname: u.pathname }), isCaptchaUrl(url), url);
  }
});

test('case qui reste ou revient : 30 s ou 3 pages ; une page sans case, puis CAPTCHA_GONE_MS, et tout repart', () => {
  let w = captchaWidgetSeen(undefined, 'vpforums.org', 0);
  assert.equal(captchaStuck(w, 1000), false);
  assert.equal(captchaStuck(w, CHALLENGE_STUCK_MS), true, 'affichée depuis 30 s');
  assert.equal(captchaWidgetSeen(w, 'vpforums.org', 500).count, 1, 'deux cases sur la même page : une fois');
  for (let i = 1; i < CHALLENGE_STUCK_COUNT; i++) {
    w = captchaPageLoaded(w, 'vpforums.org')!;
    assert.equal(w.onPage, false);
    w = captchaWidgetSeen(w, 'vpforums.org', 1000 * i);
  }
  assert.equal(w.count, CHALLENGE_STUCK_COUNT);
  assert.equal(captchaStuck(w, 3000), true, 'revenue trois fois');
  assert.equal(captchaPageLoaded(w, 'vpuniverse.com'), undefined, 'un autre site');
  assert.deepEqual(captchaWidgetSeen(w, 'vpuniverse.com', 4000), { host: 'vpuniverse.com', count: 1, since: 4000, onPage: true });
  assert.ok(CAPTCHA_GONE_MS >= 5000);
  assert.equal(captchaSeenLine('vpforums.org'), 'Navigateur intégré : le site demande un CAPTCHA sur vpforums.org');
  assert.match(captchaLogLine({ host: 'vpforums.org', count: 2, since: 0 }, 42_000), /CAPTCHA.*vpforums\.org \(2 fois en 42 s\)/);
  assert.match(captchaStuckText(), /Je ne suis pas un robot/);
  assert.match(captchaStuckText(), /Ouvrir dans mon navigateur/);
  assert.match(captchaStuckText(), /Surveiller Téléchargements/);
});

test('la sonde de téléchargement reconnaît une page qui porte un reCAPTCHA ou un hCaptcha', () => {
  const run = (script: string, selectors: string[], html: string) => {
    const present = new Set(selectors);
    const document = {
      title: 'Téléchargement',
      body: { innerText: 'Fichier', innerHTML: html },
      querySelector: (sel: string) => (sel.split(/,\s*(?![^[]*\])/).some((s) => present.has(s.trim())) ? {} : null),
      querySelectorAll: () => [],
    };
    const location = { href: 'https://www.vpforums.org/x', hostname: 'www.vpforums.org' };
    return new Function('document', 'window', 'location', `return ${script}`)(document, {}, location);
  };
  for (const engine of Object.keys(DOWNLOAD_PROBES) as (keyof typeof DOWNLOAD_PROBES)[]) {
    assert.deepEqual(run(DOWNLOAD_PROBES[engine], ['.g-recaptcha'], '<div class="g-recaptcha"></div> captcha'), { kind: 'show', reason: 'captcha' }, `${engine} : reCAPTCHA`);
    assert.deepEqual(run(DOWNLOAD_PROBES[engine], ['.h-captcha'], '<div class="h-captcha"></div> captcha'), { kind: 'show', reason: 'captcha' }, `${engine} : hCaptcha`);
  }
});

// Le veilleur de la fenêtre (app/dist/cloudflare-watch.js) sur une fausse session : ce qu'il note et ce qu'il affiche.
interface Details {
  webContentsId: number;
  resourceType: string;
  url: string;
  responseHeaders?: Record<string, string[]>;
  frame?: { top: { url: string } };
}
type Watch = { reset(): void; pending(): boolean };
const { watchCloudflareChallenge } = require(path.join(ROOT, 'app', 'dist', 'cloudflare-watch.js')) as {
  watchCloudflareChallenge(s: unknown, o: { visibleId(): number | undefined; stuck(t: string): void; passed(t: string): void; log(l: string): void; now(): number }): Watch;
};

function harness() {
  let at = 0;
  let listener: ((d: Details) => void) | undefined;
  const logs: string[] = [];
  const banners: string[] = [];
  const passed: string[] = [];
  watchCloudflareChallenge(
    { webRequest: { onCompleted: (_f: unknown, cb: (d: Details) => void) => (listener = cb) } },
    { visibleId: () => 1, stuck: (t) => banners.push(t), passed: (t) => passed.push(t), log: (l) => logs.push(l), now: () => at },
  );
  const widget = (url = 'https://www.google.com/recaptcha/api2/anchor?ar=1&k=6Lxxx', top = 'https://www.vpforums.org/index.php?app=core&module=global&section=login') =>
    listener!({ webContentsId: 1, resourceType: 'subFrame', url, frame: { top: { url: top } } });
  const page = (url = 'https://www.vpforums.org/index.php?app=core') => listener!({ webContentsId: 1, resourceType: 'mainFrame', url, responseHeaders: { server: ['cloudflare'] } });
  return { logs, banners, passed, widget, page, tick: (ms: number) => ((at += ms), mock.timers.tick(ms)) };
}

test('veilleur : la première case est notée une fois, puis le bandeau après 30 s, puis il s’efface quand la case a disparu', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const h = harness();
    h.page();
    h.widget();
    assert.deepEqual(h.logs, ['Navigateur intégré : le site demande un CAPTCHA sur vpforums.org']);
    h.tick(10_000);
    h.widget(); // deuxième case sur la même page
    assert.equal(h.banners.length, 0);
    h.tick(CHALLENGE_STUCK_MS - 10_000);
    assert.equal(h.banners.length, 1, 'bandeau à 30 s');
    assert.equal(h.banners[0], captchaStuckText());
    assert.match(h.logs.at(-1)!, /la case CAPTCHA ne passe pas sur vpforums\.org/);
    h.tick(5_000);
    assert.equal(h.banners.length, 1, 'une seule fois par série');
    h.page(); // page suivante, sans case
    h.tick(CAPTCHA_GONE_MS);
    assert.deepEqual(h.passed, [captchaStuckText()]);
    assert.match(h.logs.at(-1)!, /la case CAPTCHA est finalement passée sur vpforums\.org/);
  } finally {
    mock.timers.reset();
  }
});

test('veilleur : la case qui revient sur trois pages fait afficher le bandeau, sans attendre 30 s', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const h = harness();
    for (let i = 0; i < CHALLENGE_STUCK_COUNT; i++) {
      h.page();
      h.widget();
      h.tick(2_000);
    }
    assert.equal(h.banners.length, 1);
    assert.equal(h.logs.filter((l) => /demande un CAPTCHA/.test(l)).length, 1, 'première case notée une fois');
  } finally {
    mock.timers.reset();
  }
});

test('veilleur : reCAPTCHA invisible, cadre d’images et défi de Cloudflare ne comptent pas comme une case', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const h = harness();
    for (const url of ['https://www.google.com/recaptcha/api2/anchor?ar=1&k=6Lxxx&size=invisible', 'https://www.google.com/recaptcha/api2/bframe?hl=fr', 'https://challenges.cloudflare.com/cdn-cgi/challenge-platform/h/b/turnstile/if/x'])
      h.widget(url);
    h.tick(60_000);
    assert.deepEqual(h.banners, []);
  } finally {
    mock.timers.reset();
  }
});
