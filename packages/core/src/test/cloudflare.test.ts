// Vérification de Cloudflare dans le navigateur intégré (cloudflare.ts, 15/12/2026) : un joueur restait
// bloqué sur la case « Vérifie que tu es humain » de VPForums et de VPUniverse. Cause démontrée hors
// écran : l'agent utilisateur réécrit sans « Electron ». Ces essais fixent l'invariant (identité
// d'origine, jamais déguisée), la place du défi hors du bloqueur de publicités et des injections,
// sa reconnaissance quelle que soit la langue, et la détection du défi qui revient sans fin.

import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  CHALLENGE_STUCK_COUNT,
  CHALLENGE_STUCK_MS,
  challengeLogLine,
  challengeStep,
  challengeStuck,
  challengeStuckText,
  isChallengeResponse,
  isCloudflareChallengeUrl,
} from '../cloudflare';
import { DOWNLOAD_PROBES } from '../sitesessions';

const ROOT = path.resolve(__dirname, '..', '..', '..', '..');
const APP_SRC = path.join(ROOT, 'app', 'src');

function appSources(): { file: string; text: string }[] {
  return fs
    .readdirSync(APP_SRC)
    .filter((f) => f.endsWith('.ts'))
    .map((f) => ({ file: f, text: fs.readFileSync(path.join(APP_SRC, f), 'utf8') }));
}

test('le navigateur intégré se présente tel qu’il est : aucune réécriture de l’agent utilisateur ni des Client Hints', () => {
  const disguise = /\.setUserAgent\s*\(|setUserAgentOverride|userAgent\s*:\s*[^,}\n]*replace|['"]user-agent['"]\s*\]?\s*=|['"]sec-ch-ua/i;
  const offenders = appSources()
    .filter(({ text }) => disguise.test(text))
    .map(({ file }) => file);
  assert.deepEqual(offenders, [], 'un déguisement de l’identité fait boucler la vérification de Cloudflare (cloudflare.ts)');
});

test('adresses du défi de Cloudflare : son cadre, ses scripts et ses appels, sur tout site', () => {
  for (const url of [
    'https://challenges.cloudflare.com/turnstile/v0/b/9bc446e81c12/api.js?render=explicit',
    'https://challenges.cloudflare.com/cdn-cgi/challenge-platform/h/b/turnstile/f/av0/rch/x',
    'https://brunhild.challenges.cloudflare.com/cdn-cgi/challenge-platform/h/b/i/x',
    'https://www.vpforums.org/cdn-cgi/challenge-platform/h/b/orchestrate/chl_page/v1?ray=1',
    'https://exemple.test/cdn-cgi/challenge-platform/scripts/jsd/main.js',
  ])
    assert.equal(isCloudflareChallengeUrl(url), true, url);
  for (const url of ['https://www.vpforums.org/index.php?app=downloads', 'https://cloudflare.com/', 'https://exemple.test/cdn-cgi/l/email-protection', 'file:///cdn-cgi/challenge-platform/x', 'pas une adresse', undefined])
    assert.equal(isCloudflareChallengeUrl(url), false, String(url));
});

test('le bloqueur de publicités et les injections laissent le défi tranquille', () => {
  const blocker = fs.readFileSync(path.join(APP_SRC, 'ad-blocker.ts'), 'utf8');
  // Requêtes, CSP des cadres, masquage et scriptlets : quatre entrées, chacune écarte le défi.
  assert.ok((blocker.match(/isHumanCheckUrl\(/g) ?? []).length >= 4, 'chaque entrée du bloqueur écarte le défi (et les captchas : captcha.test.ts)');
  const acquire = fs.readFileSync(path.join(APP_SRC, 'acquire-window.ts'), 'utf8');
  const sink = acquire.split('\n').find((l) => l.includes('audioSinkScript(output'));
  assert.ok(sink && /!inChallenge\(frame\.url\)/.test(sink), 'la sortie audio n’est pas injectée pendant le défi');
  assert.match(acquire, /const inChallenge = [^\n]*challenges\?\.pending\(\)[^\n]*isHumanCheckUrl\(url\)/);
  assert.match(acquire, /watchCloudflareChallenge\(s,/);
});

test('réponse remplacée par le défi : en-tête cf-mitigated, quelle que soit sa casse', () => {
  assert.equal(isChallengeResponse({ 'Cf-Mitigated': ['challenge'] }), true);
  assert.equal(isChallengeResponse({ 'cf-mitigated': 'challenge' }), true);
  assert.equal(isChallengeResponse({ server: ['cloudflare'] }), false);
  assert.equal(isChallengeResponse({ 'cf-mitigated': ['block'] }), false);
  assert.equal(isChallengeResponse(undefined), false);
});

test('défi qui revient : 3 fois ou 30 s sans passer ; passé ou autre site, tout repart de zéro', () => {
  let w = challengeStep(undefined, 'vpforums.org', true, 0);
  assert.equal(challengeStuck(w, 1000), false);
  assert.equal(challengeStuck(w, CHALLENGE_STUCK_MS), true, 'affiché depuis 30 s');
  for (let i = 1; i < CHALLENGE_STUCK_COUNT; i++) w = challengeStep(w, 'vpforums.org', true, 1000 * i);
  assert.equal(w?.count, CHALLENGE_STUCK_COUNT);
  assert.equal(challengeStuck(w, 3000), true, 'revenu trois fois');
  w = { ...w!, reported: true };
  assert.equal(challengeStep(w, 'vpforums.org', true, 4000)?.reported, true, 'signalé une fois par série');
  assert.equal(challengeStep(w, 'vpforums.org', false, 5000), undefined, 'défi passé');
  assert.deepEqual(challengeStep(w, 'vpuniverse.com', true, 6000), { host: 'vpuniverse.com', count: 1, since: 6000 }, 'un autre site');
  assert.match(challengeLogLine({ host: 'vpforums.org', count: 3, since: 0 }, 42_000), /Cloudflare.*vpforums\.org \(3 fois en 42 s\)/);
  assert.match(challengeStuckText(), /Ouvrir dans mon navigateur/);
  assert.match(challengeStuckText(), /Surveiller Téléchargements/);
});

/** Lance une sonde de page sur un faux document (titre, éléments présents, variables de la page). */
function runProbe(script: string, page: { title: string; selectors?: string[]; globals?: Record<string, unknown> }): unknown {
  const present = new Set(page.selectors ?? []);
  const document = {
    title: page.title,
    body: { innerText: 'Vérification de sécurité en cours', innerHTML: '' },
    querySelector: (sel: string) => (sel.split(/,\s*(?![^[]*\])/).some((s) => present.has(s.trim())) ? {} : null),
    querySelectorAll: () => [],
  };
  const window = { ...(page.globals ?? {}) };
  const location = { href: 'https://www.vpforums.org/index.php?app=downloads', hostname: 'www.vpforums.org' };
  return new Function('document', 'window', 'location', `return ${script}`)(document, window, location);
}

test('la sonde reconnaît le défi traduit (« Un instant… », 15/12/2026), sans #challenge-form', () => {
  for (const engine of Object.keys(DOWNLOAD_PROBES) as (keyof typeof DOWNLOAD_PROBES)[]) {
    const script = DOWNLOAD_PROBES[engine];
    assert.deepEqual(runProbe(script, { title: 'Un instant…', globals: { _cf_chl_opt: {} } }), { kind: 'show', reason: 'challenge' }, `${engine} : variable du défi`);
    assert.deepEqual(runProbe(script, { title: 'Einen Moment…', selectors: ['#challenge-error-text'] }), { kind: 'show', reason: 'challenge' }, `${engine} : marque du défi`);
    assert.deepEqual(runProbe(script, { title: 'Just a moment...' }), { kind: 'show', reason: 'challenge' }, `${engine} : titre anglais`);
  }
});
