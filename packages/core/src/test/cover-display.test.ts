import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';

// Fenêtres de l'application : chacune couvre son écran, barre des tâches de Windows comprise.
// Une fenêtre sans cadre posée aux limites de l'écran par setBounds reste sous la barre des
// tâches, qui cache alors le bas de la page et ce qu'on y clique (menu, réglages, assistant).
const APP = path.join(__dirname, '..', '..', '..', '..', 'app');
const SOURCES = path.join(APP, 'src');

function appSources(): { file: string; text: string }[] {
  return fs
    .readdirSync(SOURCES)
    .filter((f) => f.endsWith('.ts'))
    .map((file) => ({ file, text: fs.readFileSync(path.join(SOURCES, file), 'utf8') }));
}

test('aucune fenêtre n’est dimensionnée à la main : setBounds n’est appelé que par coverDisplay', () => {
  const offenders = appSources()
    .filter((s) => s.file !== 'cover-display.ts')
    .flatMap((s) => s.text.split('\n').flatMap((line, i) => (/\.setBounds\(/.test(line) ? [`${s.file}:${i + 1} ${line.trim()}`] : [])));
  assert.deepEqual(offenders, [], 'utiliser coverDisplay(win, bounds) de app/src/cover-display.ts');
});

test('chaque module qui crée une fenêtre la fait couvrir son écran par coverDisplay', () => {
  // Les fenêtres naissent toutes par createWindow (offscreen.ts) : voir offscreen.test.ts.
  const creators = appSources().filter((s) => s.file !== 'offscreen.ts' && /createWindow\(/.test(s.text));
  assert.ok(creators.length >= 3, 'menu, réglages et assistant créent leurs fenêtres');
  // Fenêtres qui ne sont pas un écran : l'enregistreur d'une partie, jamais montré, et son témoin,
  // pastille transparente posée au coin du plateau (indicatorBounds), à sa taille ; l'invitation
  // d'un ami pendant la partie, carte transparente posée à l'autre coin (gameNoticeBounds) ; les
  // réglages en partie, calques transparents posés sur chaque écran par-dessus VPX (menuScreens), le
  // temps du réglage : VPX garde ses fenêtres plein écran dessous, et on le voit au travers.
  const notScreens: Record<string, RegExp[]> = {
    // L’éditeur MX est une boîte de dialogue annexe du menu, sans bouton dans la barre des tâches.
    'led-mx-editor.ts': [/parent,\s*modal:\s*true/, /skipTaskbar:\s*true/, /sandbox:\s*true/, /nodeIntegration:\s*false/],
    // La première image d'une animation de galerie : fenêtre de 64 px jamais montrée, détruite aussitôt.
    'creator-animation.ts': [/show: false, width: 64, height: 64,/],
    'game-recording.ts': [/show: false,\s+width: 320,/, /transparent: true,[\s\S]*?\.\.\.windowRect\(bounds\)/],
    'game-notice.ts': [/gameNoticeBounds\(/, /transparent: true,[\s\S]*?\.\.\.windowRect\(bounds\)/],
    'in-game-menu.ts': [/menuScreens\(/, /transparent: true,[\s\S]*?\.\.\.windowRect\(screen\.bounds\)/],
    // La leçon de la partie : carte transparente posée sur la zone du plateau, reposée à sa place si elle en est amputée.
    'didacticiel-partie.ts': [/windowRect\(g\.place\.zone\)/, /transparent: true,/, /keepOverlayOnScreen\(w, rect\)/],
    // Le pointeur du téléphone : calque transparent posé sur la fenêtre « Récupérer », qui couvre déjà son écran.
    'remote-pointer.ts': [/parent,/, /transparent: true,/, /overlayContent\(win, parent\)/],
    // Le pointeur de Cyber Pinball, dessiné quand Windows ne montre pas le sien : petite flèche transparente à sa taille.
    'pointer-fallback.ts': [/\.\.\.windowRect\(bounds\)/, /transparent: true,/, /const SIZE = 48;/],
    // Le menu dessiné pour le casque : rendu hors écran par nature (texture partagée), jamais montré.
    'casque-vues.ts': [/show: false,/, /offscreen: \{ useSharedTexture: true \}/],
    // L'image du schéma des manettes pour la pause en partie : page jamais montrée, rendue hors écran puis capturée.
    'schema-image.ts': [/show: false,/, /webPreferences: \{ offscreen: true/],
    // Le fronton fabriqué d'une table de Pinball FX : page jamais montrée, rendue hors écran puis capturée.
    'made-backglass.ts': [/show: false,/, /webPreferences: \{ offscreen: true/],
    // La webcam de la Vision 3D : page jamais montrée, dans sa propre partition sans réseau.
    'vision3d.ts': [/show: false,\s+width: 320,/, /partition: WEBCAM_PARTITION,/],
    // Root Access : le jeu caché, posé sur la zone du plateau (qui peut ne couvrir qu'une partie d'un
    // écran partagé), sans plein écran ; reposé à sa place s'il en est amputé (keepOverlayOnScreen).
    'root-access.ts': [/\.\.\.place\.bounds,/, /keepOverlayOnScreen\(w, place\.bounds\)/],
    // Diapason (le jeu de rythme) : une fenêtre par rôle (playfield, fronton, DMD), posée sur sa zone
    // comme Root Access, reposée à sa place si elle en est amputée.
    'rythme.ts': [/\.\.\.bornes,/, /keepOverlayOnScreen\(win, bornes\)/],
    // La demande de clé d'accès : petite fenêtre au centre du plateau, sous la boîte de Windows Hello, le temps de répondre.
    'creator-passkey.ts': [/const width = 520;\s+const height = 220;/, /fromPartition\(`cle-acces-/],
    // Essai sur une borne (CYBERPINBALL_ESSAI_GPU) : page jamais montrée qui charge chrome://gpucrash, détruite 3 s après.
    'gpu-recover.ts': [/show: false, width: 64, height: 64,/, /loadURL\('chrome:\/\/gpucrash'\)/],
  };
  for (const s of creators) {
    if (notScreens[s.file]) for (const re of notScreens[s.file]!) assert.match(s.text, re, `${s.file} : fenêtre qui n'est pas un écran`);
    else assert.match(s.text, /coverDisplay\(/, `${s.file} crée une fenêtre sans coverDisplay`);
  }
});

test('coverProblem : plein écran et écran couvert, ou l’écart en clair', () => {
  // Compilé avec l'application (npm test construit tout avant de lancer les tests).
  type Rect = { x: number; y: number; width: number; height: number };
  const { coverProblem } = require(path.join(APP, 'dist', 'cover-display.js')) as {
    coverProblem(state: { fullScreen: boolean; bounds: Rect }, wanted: Rect): string | undefined;
  };
  const screen = { x: 0, y: 0, width: 1920, height: 1080 };
  const rotated = { x: -1080, y: 0, width: 1080, height: 1920 };
  assert.equal(coverProblem({ fullScreen: true, bounds: screen }, screen), undefined);
  // Écran non principal, pivoté : coordonnées négatives, plus haut que large.
  assert.equal(coverProblem({ fullScreen: true, bounds: rotated }, rotated), undefined);
  // Le cas de la barre des tâches : aux limites de l'écran, mais pas en plein écran.
  assert.match(coverProblem({ fullScreen: false, bounds: screen }, screen) ?? '', /pas en plein écran/);
  // Plein écran sur le mauvais écran, ou amputé de la hauteur de la barre des tâches.
  assert.match(coverProblem({ fullScreen: true, bounds: screen }, rotated) ?? '', /1920 × 1080 en 0, 0 au lieu de 1080 × 1920 en -1080, 0/);
  assert.ok(coverProblem({ fullScreen: true, bounds: { ...screen, height: 1032 } }, screen));
});
