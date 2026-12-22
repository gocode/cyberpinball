// Une partie compte-t-elle ? (app/src/partie-comptee.ts) Une seule règle, lue par l'envoi des scores (classements
// national et mondial, ligue), les défis, les tables du jour, la carte de fin de partie et la carte de la ligue.
//
// Invariant fixé ici (décision du 22/12/2026, « la 10.9 doit disposer des mêmes fonctionnalités que la
// 10.8.1 ») : le VPX joué n'y entre jamais. Une partie faite avec le VPX d'essai compte partout comme une autre ;
// seuls le mode invité et la partie à plusieurs (chaque score va à son joueur, par local-players) en sont exclus.
// Le 21/12/2026, un score de 6 074 940 joué depuis l'onglet Ligue n'avait compté nulle part : la carte disait
// « Prête », l'envoi disait « VPX d'essai ».

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';
import { REPO_ROOT } from './i18n-scan';
import type { LeagueState, LeagueTable } from '../ligue';

const comptee = require(path.join(REPO_ROOT, 'app', 'dist', 'partie-comptee.js')) as {
  gameNotCounted(facts: { guest: boolean; several?: boolean }): 'guest' | 'several' | undefined;
  gameNotCountedText(why: 'guest' | 'several'): string;
};
const ligueMenu = require(path.join(REPO_ROOT, 'app', 'dist', 'ligue-menu.js')) as {
  createLeagueMenu(host: object): { sections(here: () => void): { sections: { cards: { key: string; detail?: string }[] }[] } };
};

const frontend = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'frontend.ts'), 'utf8');
/** Le corps d'une fonction de premier niveau de frontend.ts, jusqu'à son accolade fermante en colonne 0. */
function body(name: string): string {
  const from = frontend.search(new RegExp(`^(?:async )?function ${name}\\b`, 'm'));
  assert.ok(from >= 0, `${name} introuvable dans frontend.ts`);
  return frontend.slice(from, frontend.indexOf('\n}', from));
}

test('la règle : seuls le mode invité et la partie à plusieurs ne comptent pas', () => {
  assert.equal(comptee.gameNotCounted({ guest: false }), undefined);
  assert.equal(comptee.gameNotCounted({ guest: false, several: false }), undefined);
  assert.equal(comptee.gameNotCounted({ guest: true }), 'guest');
  assert.equal(comptee.gameNotCounted({ guest: false, several: true }), 'several');
  assert.equal(comptee.gameNotCounted({ guest: true, several: true }), 'guest');
  assert.ok(comptee.gameNotCountedText('guest'));
  assert.ok(comptee.gameNotCountedText('several'));
  // Le VPX ne fait pas partie des faits : la règle ne peut pas le lire.
  const src = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'partie-comptee.ts'), 'utf8');
  assert.doesNotMatch(src.replace(/^\s*(\/\/|\*|\/\*\*).*$/gm, ''), /trial|vpx|emulator/i);
});

test('frontend : chaque usage lit la même règle, jamais le VPX joué', () => {
  assert.doesNotMatch(frontend, /trialVpxGame|trialPlayed|partie jouée avec le VPX d.essai/);
  for (const name of ['publishScores', 'noteChallengeScores']) assert.match(body(name), /if \(gameNotCounted\(\{ guest: guest\.active, several: multi \}\) \|\| !solo\.length\) return;/, name);
  assert.match(body('endCardFor'), /gameNotCounted\(\{ guest: guest\.active \}\)/);
  assert.match(frontend, /!gameNotCounted\(\{ guest: guest\.active \}\) && result\.seconds >= 60\) void notePlayedVersion\(table\)/);
  assert.match(frontend, /localPlayersMenu\.gameOver\([^;]*!gameNotCounted\(\{ guest: guest\.active \}\) \? rankedGame\(table\)/);
  assert.doesNotMatch(body('rankedGame'), /trial/i, 'la version classée ne dépend pas du VPX');
  assert.match(frontend, /notCounted: \(\) => \{\s*const why = gameNotCounted\(\{ guest: guest\.active \}\);\s*return why && gameNotCountedText\(why\);\s*\}/, 'la carte de la ligue lit la même règle');
});

test('carte de la ligue : « Prête » seulement si la partie comptera', () => {
  const HOUR = 3_600_000;
  const debut = Date.UTC(2026, 11, 14);
  const board = `${'a'.repeat(64)}:`;
  const table: LeagueTable = { board, title: 'Essai', vpsId: 'vps1', balls: 3, kind: 'connue' };
  const state: LeagueState = { saison: { id: 'essai', debut, semaines: 4 }, semaine: 1, ouvertes: [{ n: 1, tables: [table], fin: debut + 7 * 24 * HOUR, cloture: debut + 8 * 24 * HOUR, classement: [] }] };
  const status = (notCounted?: () => string | undefined): string => {
    const host = {
      client: { state: () => state, me: () => 'moi', joined: () => true, pending: () => 0, refresh: async () => false, join: async () => 'ok', vote: async () => 'ok' },
      net: { state: () => ({ key: { publicKey: 'cle' }, name: 'Alix', enabled: true }), rankings: () => ({ scores: [] }), country: () => undefined },
      rankings: { version: () => ({ state: 'ok', board, balls: 3 }) },
      table: () => ({ id: 'essai', title: 'Essai' }),
      play: () => undefined,
      install: () => undefined,
      online: () => false,
      now: () => new Date(debut + HOUR),
      ...(notCounted ? { notCounted } : {}),
    };
    const card = ligueMenu.createLeagueMenu(host).sections(() => undefined).sections.flatMap((s) => s.cards).find((c) => c.key === `league:table:${board}`);
    assert.ok(card, 'la carte de la table de la semaine');
    return card.detail!;
  };
  assert.match(status(), /^Prête : Valider pour jouer/);
  assert.match(status(() => undefined), /^Prête : Valider pour jouer/, 'une partie qui compte, VPX d’essai ou non');
  assert.match(status(() => 'Mode invité : pas de classement'), /^Mode invité : pas de classement/);
});
