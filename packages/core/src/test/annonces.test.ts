// garde-depot : relit app/src ; une annonce qui s'ouvre toute seule, après un délai, passe par la porte unique app/src/annonces.ts
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';

const SRC = path.join(__dirname, '..', '..', '..', '..', 'app', 'src');
const sources = fs.readdirSync(SRC).filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts') && !f.endsWith('.d.ts'));
const read = (f: string) => fs.readFileSync(path.join(SRC, f), 'utf8');

test('annonces : la porte existe et se règle par CYBERPINBALL_ANNONCES', () => {
  const door = read('annonces.ts');
  assert.match(door, /export function announcementsAllowed/);
  assert.match(door, /CYBERPINBALL_AUTOPILOT/);
  assert.match(door, /CYBERPINBALL_ANNONCES/);
});

test('annonces : un seul annonceur, défini dans annonces.ts ; les autres modules l’importent', () => {
  for (const f of sources) {
    if (f === 'annonces.ts') continue;
    assert.doesNotMatch(read(f), /function createAnnouncer|const createAnnouncer\b|ANNOUNCE_QUIET_MS\s*=/, `${f} redéfinit l’annonceur : passer par annonces.ts`);
  }
  assert.match(read('statistiques-menu.ts'), /createAnnouncer\(\{/, 'les statistiques passent par l’annonceur');
});

/** Les minuteries d'un texte source qui posent un message ou un écran sur la roue sans citer la porte ; \`lieu\` : où les compter dans le rapport. */
function bypasses(text: string, lieu: string): string[] {
  // Une minuterie (setTimeout / setInterval) dont le corps pose phase: 'message' ou ouvre un écran de la roue
  // (openFirewall, openCustom…) est une annonce différée : elle doit citer annonces.ts.
  const calls = /set(?:Timeout|Interval)\(\s*(?:\(\)\s*=>|function\s*\(\))\s*/g;
  const posesAScreen = /phase:\s*'message'|\.openFirewall\(|\.openCustom\(|\.openScreen\(/;
  const bad: string[] = [];
  for (const m of text.matchAll(calls)) {
    const from = m.index! + m[0].length;
    let inside: string;
    if (text[from] === '{') {
      let depth = 0, i = from;
      for (; i < text.length; i++) {
        if (text[i] === '{') depth++;
        else if (text[i] === '}' && --depth === 0) break;
      }
      inside = text.slice(from, i);
    } else inside = text.slice(from, text.indexOf('\n', from)); // corps d'une ligne
    if (posesAScreen.test(inside) && !/announcementsAllowed|createAnnouncer/.test(text.slice(Math.max(0, m.index! - 1500), from + inside.length))) {
      bad.push(`${lieu}:${text.slice(0, m.index).split('\n').length}`);
    }
  }
  return bad;
}

test('annonces : une minuterie ne pose pas un message ni un écran sur la roue sans passer par la porte', () => {
  const bad = sources.filter((f) => f !== 'annonces.ts').flatMap((f) => bypasses(read(f), f));
  assert.deepEqual(bad, [], 'minuterie qui prend la roue sans passer par annonces.ts (announcementsAllowed / createAnnouncer)');
});

test('annonces : la garde refuse un contournement (et laisse passer le code qui passe par la porte)', () => {
  const bypass = "setTimeout(() => {\n  state = { ...state, phase: 'message', message: { title: 'Annonce', lines: [] } };\n}, 20_000);";
  assert.equal(bypasses(bypass, 'x.ts').length, 1, 'minuterie qui pose un message sans la porte');
  assert.equal(bypasses("setTimeout(() => friendsMenu.openFirewall(back, screen), 5000);", 'x.ts').length, 1, 'minuterie d’une ligne qui ouvre un écran');
  assert.equal(bypasses('if (announcementsAllowed()) ' + bypass, 'x.ts').length, 0, 'derrière la porte');
  assert.equal(bypasses("setTimeout(() => host.library.changed(), 100);", 'x.ts').length, 0, 'une minuterie sans écran');
});

test('annonces : un écran posé après un travail de fond (pare-feu au démarrage) demande la porte', () => {
  const front = read('frontend.ts');
  const fn = front.slice(front.indexOf('async function checkFirewallAtStart'), front.indexOf('function showBanner'));
  assert.match(fn, /openFirewall/);
  assert.match(fn, /announcementsAllowed\(\)/, 'checkFirewallAtStart ouvre un écran : annonces.ts d’abord');
  assert.match(fn, /ANNOUNCE_QUIET_MS/, 'et seulement roue au repos');
});

test('annonces : le showNotice de la roue n’est branché que sur l’annonceur', () => {
  const users = sources.filter((f) => /\bshowNotice\b/.test(read(f)));
  assert.deepEqual(users.sort(), ['annonces.ts', 'frontend.ts', 'statistiques-menu.ts']);
});
