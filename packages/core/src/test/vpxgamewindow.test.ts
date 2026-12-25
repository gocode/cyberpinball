// Fenêtre de jeu de VPX reconnue en un seul endroit (vpxgamewindow.ts). Cas réel : borne de Davidaames, préversion
// 0.3.1-essai.52 (24/12/2026) : VPX 10.9.0-7468 titre sa fenêtre « <fichier>.vpx - Visual Pinball » (classe VPPlayer) ;
// la comparaison exacte avec « Visual Pinball Player » ne la voyait pas, la partie était tuée après 90 s.
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';
import { classifyVpxWindow } from '../vpxwindows';
import { isVpxGameWindow, isVpxPlayerWindow, isVpxPlayWindow, isVpxVrWindow, vpxAncillaryRole } from '../vpxgamewindow';
import { REPO_ROOT } from './i18n-scan';

const w = (title: string, className?: string) => ({ title, ...(className !== undefined && { className }) });

test('titres des révisions connues : 10.8.1, 10.9.0-7328, 10.9.0-7468', () => {
  // 10.8.1 et 10.9.0-7328 : titre exact, classe SDL.
  assert.ok(isVpxPlayerWindow(w('Visual Pinball Player', 'SDL_app')));
  assert.ok(isVpxPlayerWindow(w('Visual Pinball Player')));
  // 10.9.0-7468 : « <fichier>.vpx - Visual Pinball », classe VPPlayer (journal de la borne).
  assert.ok(isVpxPlayerWindow(w('Vampirella (Stern 2026) VPW 1.0.vpx - Visual Pinball', 'VPPlayer')));
  assert.ok(isVpxPlayerWindow(w('Table.vpx - Visual Pinball')), 'le suffixe suffit quand la classe est inconnue');
  assert.ok(isVpxPlayerWindow(w('Titre inattendu', 'VPPlayer')), 'la classe VPPlayer suffit');
  assert.ok(isVpxPlayWindow(w('Table.vpx - Visual Pinball', 'VPPlayer')));
});

test('jamais confondue avec l’éditeur, une boîte de dialogue, une annexe ou une fenêtre de pack', () => {
  for (const x of [
    w('Visual Pinball', 'VPinball'),
    w('Visual Pinball - [Table1]', 'VPinball'),
    w('Table.vpx - Visual Pinball', 'VPinball'),
    w('Table.vpx - Visual Pinball', '#32770'),
    w('Visual Pinball', '#32770'),
    w('Visual Pinball'),
    w('Script', 'CVFrame'),
    w('B2SBackglass', 'WindowsForms10.Window.8.app'),
    w('B2S Backglass Server'),
    w('PUPDMD'),
    w('PUPBackglass'),
    w('PinUP Player'),
    w('Cyber Pinball — Playfield', 'Chrome_WidgetWin_1'),
    w('Table.vpx - Visual Pinball Backglass', 'VPPlayer'),
    w('Visual Pinball Score View', 'VPPlayer'),
  ]) assert.equal(isVpxPlayerWindow(x), false, x.title + '/' + x.className);
});

test('annexes et aperçu VR : reconnus, jamais pris pour le playfield', () => {
  assert.equal(vpxAncillaryRole(w('Visual Pinball Score View', 'SDL_app')), 'dmd');
  assert.equal(vpxAncillaryRole(w('Table.vpx - Visual Pinball Score View', 'VPPlayer')), 'dmd');
  assert.equal(vpxAncillaryRole(w('Visual Pinball Backglass')), 'backglass');
  assert.equal(vpxAncillaryRole(w('Visual Pinball Topper')), 'topper');
  assert.equal(vpxAncillaryRole(w('Visual Pinball Player')), undefined);
  assert.ok(isVpxVrWindow(w('Visual Pinball VR Preview')));
  assert.ok(isVpxPlayWindow(w('Visual Pinball VR Preview')), 'en VR, la partie est l’aperçu');
  assert.equal(isVpxPlayerWindow(w('Visual Pinball VR Preview')), false);
  assert.ok(isVpxGameWindow(w('Visual Pinball Backglass')));
  assert.equal(isVpxGameWindow(w('Visual Pinball', 'VPinball')), false);
});

test('le lanceur laisse la fenêtre de jeu de la 7468 telle quelle (pas « fenêtre inattendue »)', () => {
  assert.deepEqual(classifyVpxWindow({ title: 'Table.vpx - Visual Pinball', className: 'VPPlayer' }), { kind: 'game' });
  assert.equal(classifyVpxWindow({ title: 'Visual Pinball', className: 'VPinball' }).kind, 'editor');
});

// Garde : aucun titre de fenêtre de VPX écrit en dur hors de vpxgamewindow.ts (quatre copies exactes avaient laissé
// la 7468 sans fenêtre de jeu). Une copie de plus se retrouve ici, pas sur la borne d'un joueur.
test('garde : aucun titre de fenêtre de VPX en dur hors de vpxgamewindow.ts', () => {
  const roots = [path.join(REPO_ROOT, 'app', 'src'), ...fs.readdirSync(path.join(REPO_ROOT, 'packages')).map((p) => path.join(REPO_ROOT, 'packages', p, 'src'))];
  const literal = /(['"`])(?:[^'"`\n]*\s-\s)?Visual Pinball (?:Player|Backglass|Score View|Topper|VR Preview)\1/;
  const found: string[] = [];
  const walk = (dir: string) => {
    if (!fs.existsSync(dir)) return;
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (!['test', 'tests', 'node_modules', 'dist'].includes(e.name)) walk(p);
      } else if (/\.(ts|tsx|js|mjs|cjs)$/.test(e.name) && e.name !== 'vpxgamewindow.ts' && !e.name.endsWith('.d.ts')) {
        fs.readFileSync(p, 'utf8').split(/\r?\n/).forEach((line, i) => {
          if (literal.test(line) && !/^\s*(\/\/|\*|\/\*)/.test(line)) found.push(`${path.relative(REPO_ROOT, p)}:${i + 1}`);
        });
      }
    }
  };
  roots.forEach(walk);
  assert.deepEqual(found, [], 'un titre de fenêtre de VPX écrit en dur : utiliser isVpxPlayerWindow, isVpxPlayWindow ou vpxAncillaryRole (vpxgamewindow.ts)');
});
