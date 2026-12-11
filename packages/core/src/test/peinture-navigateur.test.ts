// Fenêtre « Récupérer » noire sur la borne d'un joueur (rapports du 10/12/2026, 0.2.7-essai.37) : la fenêtre était bien
// placée, sa page « visible », l'écran restait noir. Invariants du relevé qui doit trancher au rapport suivant :
// chaque couche (bandeau, page, compositeur, bureau vu par Windows) est mesurée à part et lue par paintVerdict ;
// la fiche technique dit les logiciels accrochés à l'image et les réglages de Windows qui changent la présentation
// d'une fenêtre plein écran, sans jamais interroger Windows sur les antivirus (powershell.ts, 19/11/2026).

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';
import { setLanguage } from '../i18n';
import { describeStats, imageStats, isBlank, overlayModulePattern, overlayProcessPattern, paintVerdict, recognizeOverlays, summarizeGpuInfo, type ImageStats } from '../paint-probe';
import { parseTechProbe, techBlocks, type TechFacts } from '../techsheet';
import { REPO_ROOT } from './i18n-scan';

setLanguage('fr');

/** Image BGRA de `w` × `h` : noire, ou avec `lit` pixels clairs au début. */
function bitmap(w: number, h: number, lit = 0): Uint8Array {
  const data = new Uint8Array(w * h * 4);
  for (let p = 0; p < w * h; p++) {
    const on = p < lit;
    data.set([on ? 230 : 8, on ? 230 : 8, on ? 230 : 7, 255], p * 4);
  }
  return data;
}
const stats = (lit: number): ImageStats => imageStats(bitmap(100, 100, lit), 100, 100)!;

test('une image noire est noire, une image avec du texte ne l’est pas', () => {
  assert.equal(isBlank(stats(0)), true);
  assert.equal(isBlank(stats(2000)), false);
  assert.equal(imageStats(new Uint8Array(4), 100, 100), undefined, 'image tronquée : jamais de mesure inventée');
  assert.match(describeStats(stats(0)), /100 % presque noir/);
  assert.equal(describeStats(undefined), 'illisible');
});

test('la lecture descend du compositeur au bureau et nomme la couche en cause', () => {
  const lit = stats(3000);
  const dark = stats(0);
  const ok = { bar: lit, page: lit, screen: lit, barFrames: 30, pageFrames: 30 };
  assert.equal(paintVerdict(ok).code, 'ok');
  assert.equal(paintVerdict({ ...ok, barFrames: 0 }).code, 'frames-stopped', 'aucune image : occlusion ou visibilité');
  assert.equal(paintVerdict({ ...ok, bar: dark }).code, 'bar-blank', 'la fenêtre elle-même ne se peint pas');
  assert.equal(paintVerdict({ ...ok, page: dark }).code, 'page-blank', 'seule la page : session, préchargement, navigation');
  assert.equal(paintVerdict({ ...ok, screen: dark }).code, 'screen-black', 'peint pour Chromium, noir pour Windows : la présentation');
  assert.equal(paintVerdict({ ...ok, screen: undefined }).code, 'render-ok-screen-unknown');
  assert.equal(paintVerdict({}).code, 'unknown');
  // Le cas du joueur : tout est peint mais le bureau est noir ne doit jamais passer pour un rendu défaillant.
  assert.match(paintVerdict({ ...ok, screen: dark }).text, /n’arrive pas à l’écran/);
});

test('les surcouches se reconnaissent à leur processus ou à la bibliothèque qu’elles injectent, jamais par une liste des antivirus', () => {
  const r = recognizeOverlays(['RTSS', 'explorer', 'Discord'], ['RTSSHooks64.dll', 'aswhook.dll', 'NahimicOSD.dll', 'bad name;.dll']);
  assert.deepEqual(r.overlays, ['Avast / AVG (antivirus)', 'Discord', 'RivaTuner / MSI Afterburner']);
  assert.deepEqual(r.others, ['NahimicOSD.dll'], 'une bibliothèque inconnue est gardée par son nom, une chaîne douteuse non');
  assert.deepEqual(recognizeOverlays([], []), { overlays: [], others: [] });
  assert.match('RTSS', new RegExp(`^(${overlayProcessPattern()})$`, 'i'));
  assert.match('RTSSHooks64.dll', new RegExp(`^(${overlayModulePattern()})`, 'i'));
});

test('le relevé de Windows dit ce qui change la présentation d’une fenêtre plein écran', () => {
  const { windows } = parseTechProbe({
    dxGlobal: 'SwapEffectUpgradeEnable=0;',
    gpuPref: ['GpuPreference=2;'],
    compat: ['~ DISABLEDXMAXIMIZEDWINDOWEDMODE'],
    exploit: true,
    procs: ['MSIAfterburner'],
    modules: ['RTSSHooks64.dll', 'SomeFilter.dll'],
  });
  assert.equal(windows.windowedGames, false);
  assert.equal(windows.gpuPreference, 'high-performance');
  assert.equal(windows.compatFlags, '~ DISABLEDXMAXIMIZEDWINDOWEDMODE');
  assert.equal(windows.exploitProtection, true);
  assert.deepEqual(windows.overlays, ['RivaTuner / MSI Afterburner']);
  assert.deepEqual(windows.otherModules, ['SomeFilter.dll']);
  // Réglage jamais touché : rien d'affirmé. Relevé des logiciels fait et vide : « aucune reconnue », pas « non relevé ».
  const quiet = parseTechProbe({ procs: [], modules: [] }).windows;
  assert.equal(quiet.windowedGames, undefined);
  assert.deepEqual(quiet.overlays, []);
  assert.equal(parseTechProbe({}).windows.overlays, undefined);
});

test('la fiche montre les logiciels accrochés, le HDR et le moteur, et alerte sur ce qui peut noircir une fenêtre', () => {
  const facts: TechFacts = {
    at: '2026-12-11T10:00:00.000Z',
    windows: { name: 'Windows 11 Pro', windowedGames: true, overlays: ['RivaTuner / MSI Afterburner'], compatFlags: '~ DISABLEDXMAXIMIZEDWINDOWEDMODE', otherModules: ['NahimicOSD.dll'] },
    displays: [{ name: 'Fronton', width: 1920, height: 1080, hz: 60, rotation: 0, primary: false, hdr: true }],
    app: { version: '0.2.7', mode: 'cabinet', tables: 1, data: 'C:\\x', errors: 0, language: 'Français', engine: { electron: '44.5.1', chromium: '148.0.0.0' } },
  };
  const blocks = techBlocks(facts);
  const windows = blocks.find((b) => b.id === 'windows')!;
  const rows = windows.sections.flatMap((s) => s.rows);
  assert.ok(rows.some((r) => r.label === 'Surcouches et capture' && r.value.includes('RivaTuner') && r.state === 'check'));
  assert.ok(rows.some((r) => r.label === 'Jeux fenêtrés' && r.value === 'Optimisations activées'));
  assert.ok(rows.some((r) => r.label === 'Bibliothèques d’ailleurs'));
  assert.ok(windows.notes.some((n) => /s’accroche à l’image/.test(n.title)));
  assert.ok(windows.notes.some((n) => /compatibilité/.test(n.title)));
  assert.ok(blocks.find((b) => b.id === 'displays')!.sections[0]!.rows[0]!.detail?.includes('HDR actif'));
  assert.ok(blocks.find((b) => b.id === 'app')!.sections[0]!.rows.some((r) => r.label === 'Moteur d’affichage' && r.value === 'Chromium 148.0.0.0' && r.detail === 'Electron 44.5.1'));
});

test('le script de relevé lit les bibliothèques des processus de Cyber Pinball sans lister les antivirus', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { techProbeScript } = require(path.join(REPO_ROOT, 'app', 'dist', 'tech-facts.js')) as { techProbeScript(own?: { pids?: number[]; appDir?: string; exe?: string }): string };
  const script = techProbeScript({ pids: [101, 202, -3, 4.5], appDir: "D:\\Programmes\\L'app\\app", exe: 'CyberPinball.exe' });
  assert.match(script, /\$cpPids = @\(101,202\)/, 'les seuls entiers positifs, sans rien d’exécutable');
  assert.ok(script.includes("$appDir = 'D:\\Programmes\\L''app\\app'"), 'apostrophe doublée');
  assert.ok(script.includes('.Modules'), 'bibliothèques chargées dans les processus de Cyber Pinball');
  assert.ok(!/AntiVirusProduct|SecurityCenter2/i.test(script), 'jamais d’interrogation de Windows sur les antivirus');
  assert.ok(script.includes(overlayProcessPattern()) && script.includes(overlayModulePattern()));
});

test('le résumé de la carte graphique de Chromium ne garde que ce qui sert à une composition noire', () => {
  const text = summarizeGpuInfo({
    gpuDevice: [{ active: true, vendorId: 0x10de, deviceId: 0x2484, driverVersion: '32.0.15.6621' }],
    auxAttributes: { overlayInfo: { directComposition: true }, glRenderer: 'ANGLE', machineModelName: 'secret', cpuBrand: 'x' },
  });
  assert.match(text, /active fournisseur 0x10de périphérique 0x2484 pilote 32\.0\.15\.6621/);
  assert.match(text, /overlayInfo=/);
  assert.ok(!/secret|cpuBrand/.test(text));
});

test('la fenêtre « Récupérer » relève sa peinture à l’ouverture et reste toujours dessinée', () => {
  const source = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'acquire-window.ts'), 'utf8');
  assert.ok(source.includes('watchPaint(win, contents,'), 'relevé de peinture branché sur l’ouverture');
  assert.ok(/backgroundThrottling: false/.test(source), 'correctif de l’occlusion conservé (81ea45e5)');
  const check = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'paint-check.ts'), 'utf8');
  assert.ok(/capturePage/.test(check) && /desktopCapturer/.test(check) && /requestAnimationFrame/.test(check) && /getGPUFeatureStatus/.test(check) && /getGPUInfo/.test(check), 'bandeau, page, bureau, cadence, état GPU');
  assert.ok(/process\.versions\.chrome/.test(check) && /process\.versions\.electron/.test(check), 'moteur noté');
});
