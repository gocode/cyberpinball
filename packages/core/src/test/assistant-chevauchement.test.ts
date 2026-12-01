import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { toPhysicalScreen } from '../fingerprint';
import { parseSimulatedDisplays } from '../offscreen';
import { saveCabinet } from '../store';
import { GAME_BY_KEYBOARD, keyboard, runWizard, skip } from './clavier-reel-outils';
import { emptyCabinet } from './fixtures';
import { removeTempDir } from './temp-dir';

// Photos d'un joueur (30/11/2026) : sur « Boutons du jeu » et au récapitulatif, les consignes du bas
// passaient sous les boutons d'action. Le contenu d'un écran de l'assistant tenait dans une rangée de
// grille qui ne grandit pas : ce qui ne tenait pas (vingt et un boutons, consignes sur plusieurs lignes)
// débordait sur le pied. Invariant : à toute définition et tout format, aucun texte ni bouton de
// l'assistant n'en recouvre un autre, et rien n'est coupé. Le garde-fou de mise en page de
// l'autopilote (app/src/layout-check.ts) mesure les rectangles de chaque bloc après chaque touche ;
// ici, le relevé des vingt et un boutons du jeu, l'essai et le récapitulatif, sur un écran seul.

const FORMATS: [name: string, width: number, height: number, language: 'fr' | 'en'][] = [
  ['16:9 en 1080p', 1920, 1080, 'fr'],
  ['16:10', 1680, 1050, 'fr'],
  ['4:3', 1024, 768, 'en'],
  ['4:3 en 1080p', 1440, 1080, 'fr'],
  ['21:9', 2560, 1080, 'en'],
  ['9:16 (écran couché)', 1080, 1920, 'fr'],
  ['16:9 en 4K', 3840, 2160, 'fr'],
  ['16:9 petit (1366 × 768)', 1366, 768, 'en'],
];

for (const [name, width, height, language] of FORMATS) {
  test(`assistant, relevé des boutons du jeu et récapitulatif en ${name} (${language}) : aucun texte ni bouton ne se recouvre`, { skip, timeout: 290_000 }, () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-chevauchement-'));
    try {
      const home = path.join(dir, 'home');
      const file = path.join(dir, 'ecran.json');
      const display = {
        gdiName: '\\\\.\\DISPLAY1',
        friendlyName: '',
        monitorDescription: 'Generic PnP Monitor',
        devicePath: '\\\\?\\DISPLAY#AUO139D#5&5e6f7a8b&0&UID4357#{e6f07b5f-ee97-4a90-b076-33f57bf4eaa7}',
        bounds: { x: 0, y: 0, width, height },
        rotation: 0,
        primary: true,
        scale: 1,
        edid: { manufacturer: 'AUO', productCode: 5021, serialNumber: 0, widthCm: 38, heightCm: 21 },
      };
      fs.writeFileSync(file, JSON.stringify([display]));
      const displays = parseSimulatedDisplays(JSON.parse(fs.readFileSync(file, 'utf8')), file);
      const cabinet = emptyCabinet();
      cabinet.screens = displays.map(toPhysicalScreen);
      cabinet.roles = { playfield: cabinet.screens[0]!.fingerprint };
      cabinet.vpx = { iniPath: path.join(home, 'sandbox', 'VPinballX.ini') };
      fs.mkdirSync(path.join(home, 'sandbox'), { recursive: true });
      saveCabinet(home, cabinet);
      const output = runWizard(
        home,
        [
          // « Tout modifier » (quatrième action), les vingt et un boutons au clavier, des appuis facultatifs, puis Start valide.
          ...keyboard('ArrowRight', 'ArrowRight', 'ArrowRight', 'Enter'),
          ...keyboard(...Object.values(GAME_BY_KEYBOARD)),
          ...keyboard('KeyA', 'KeyS', 'KeyQ', 'Digit2'),
        ],
        ['--boutons'],
        { CYBERPINBALL_DISPLAYS: file, CYBERPINBALL_LANGUE: language },
      );
      assert.match(output, /Autopilote : Clavier:Digit2 → /, 'le parcours est allé jusqu’au bout');
      const problems = [...new Set(output.split('\n').filter((l) => l.startsWith('Mise en page :')))];
      assert.deepEqual(problems, [], problems.slice(0, 8).join('\n'));
    } finally {
      removeTempDir(dir);
    }
  });
}
