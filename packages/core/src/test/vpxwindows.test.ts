import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { toPhysicalScreen } from '../fingerprint';
import { IniDocument } from '../ini';
import { planVpxSync } from '../sync';
import { VPX_PLAY_SETTINGS, VPX_STARTUP_SCREEN_SETTINGS } from '../vpx';
import { isOwned, vpxOwnedKeys } from '../vpx-settings';
import { classifyVpxWindow, VPX_GAME_TITLES } from '../vpxwindows';
import { devPcDisplays, emptyCabinet } from './fixtures';

// Fenêtres relevées sur le PC de développement, VPX 10.8.1-5436 en -Play (interne/tests-manuels/tests-manuels.md).

test('les fenêtres de jeu de VPX sont laissées telles quelles', () => {
  for (const title of VPX_GAME_TITLES) assert.deepEqual(classifyVpxWindow({ title, className: 'SDL_app' }), { kind: 'game' });
});

test("l'invite ActiveX (SecurityLevel ≥ 1) arrête la partie avec le réglage à remettre", () => {
  const verdict = classifyVpxWindow({
    title: 'Visual Pinball',
    className: '#32770',
    texts: [
      '&Oui',
      '&Non',
      "This table is attempting to create an object of type 'Scripting.Dictionary'.  This object may not be safe.  Do you want to allow this object to be created?  Only answer Yes if you trust the author of this table.",
    ],
  });
  assert.equal(verdict.kind, 'dialog');
  assert.match(verdict.kind === 'dialog' ? verdict.message : '', /« Scripting\.Dictionary ».*\[Player\] SecurityLevel = 0/);
});

test('la question du casque VR (AskToTurnOn = 0) arrête la partie avec le réglage à remettre', () => {
  for (const w of [
    { title: 'Connection to VR headset failed', texts: ['&Oui', '&Non', 'Retry connection ?'] },
    { title: 'Visual Pinball Error', texts: ['OK', 'VR mode activated but OpenXR initialization failed.'] },
  ]) {
    const verdict = classifyVpxWindow({ ...w, className: '#32770' });
    assert.equal(verdict.kind, 'dialog');
    assert.match(verdict.kind === 'dialog' ? verdict.message : '', /\[PlayerVR\] AskToTurnOn = 2/);
  }
});

test('une autre boîte de dialogue garde son texte, sans les boutons', () => {
  assert.deepEqual(classifyVpxWindow({ title: 'Visual Pinball Error', className: '#32770 ', texts: ['OK', "Can't start game"] }), {
    kind: 'dialog',
    message: "Visual Pinball Error : Can't start game",
  });
});

// Boîte VPinMAME.WSHDlg que core.vbs ouvre pour les options d'une table (cvpmDips), relevée sur le
// PinCab le 12/11/2026 : « &Ok » BS_DEFPUSHBUTTON n° 1000, cadre (7), boutons radio (9), case (3), étiquette.
const WSHDLG_OPTIONS = {
  title: 'TABLE OPTIONS MENU',
  className: '#32770',
  controls: [
    { className: 'Button', id: 1000, style: 0x50030001, text: '&Ok' },
    { className: 'Button', id: 1001, style: 0x50020007, text: 'Bear Toy' },
    { className: 'Button', id: 1002, style: 0x50020009, text: 'Rug' },
    { className: 'Button', id: 1003, style: 0x50000009, text: 'Head' },
    { className: 'Button', id: 1004, style: 0x50030003, text: 'Enable Menu Next Start' },
    { className: 'Static', id: 1005, style: 0x50020000, text: '* Restart To Apply Settings' },
  ],
};

test("le formulaire d'options d'une table (core.vbs, WSHDlg) est validé par son OK, jamais pris pour une erreur", () => {
  const verdict = classifyVpxWindow({ ...WSHDLG_OPTIONS, texts: WSHDLG_OPTIONS.controls.map((c) => c.text) });
  assert.equal(verdict.kind, 'options');
  assert.equal(verdict.kind === 'options' && verdict.okId, 1000);
  assert.match(verdict.kind === 'options' ? verdict.notice : '', /« TABLE OPTIONS MENU » validée telle quelle/);
  // Sans le texte « Ok » : le seul bouton à presser fait l'affaire.
  const sansOk = WSHDLG_OPTIONS.controls.map((c) => (c.id === 1000 ? { ...c, text: 'Continuer' } : c));
  assert.equal(classifyVpxWindow({ ...WSHDLG_OPTIONS, controls: sansOk }).kind, 'options');
});

test("une boîte sans case ni bouton radio reste une erreur, même lue avec ses contrôles", () => {
  const verdict = classifyVpxWindow({
    title: 'Visual Pinball Error',
    className: '#32770',
    texts: ['OK', "Can't start game"],
    controls: [
      { className: 'Button', id: 2, style: 0x50030001, text: 'OK' },
      { className: 'Static', id: 65535, style: 0x50020080, text: "Can't start game" },
    ],
  });
  assert.equal(verdict.kind, 'dialog');
  // Des cases mais deux boutons sans OK : on ne devine pas lequel valide, la partie s'arrête.
  const ambigu = WSHDLG_OPTIONS.controls.map((c) => (c.id === 1000 ? { ...c, text: 'Plus tard' } : c));
  ambigu.push({ className: 'Button', id: 1006, style: 0x50010000, text: 'Quitter' });
  assert.equal(classifyVpxWindow({ ...WSHDLG_OPTIONS, controls: ambigu }).kind, 'dialog');
});

test("l'audit de la table est fermé, la partie continue", () => {
  const audit =
    "This table contains error(s) that need to be fixed to ensure correct play.\r\n\r\nTable audit:\r\n. Error: sound 'DropTarget_Down' is used for playfield physical sound but has multiple channels (not mono).\r\n . Error: sound 'RampLoop1' is used for playfield physical sound but has multiple channels (not mono).\r\n";
  assert.deepEqual(classifyVpxWindow({ title: 'Dialog', className: '#32770', texts: ['OK', audit] }), {
    kind: 'editor',
    action: 'close',
    notice: 'Fenêtre « Table audit » de VPX fermée (2 erreurs signalées par VPX).',
  });
  assert.equal(classifyVpxWindow({ title: 'Dialog', className: '#32770', texts: ['Table audit:\r\n. Warning: …'] }).kind, 'editor');
});

test("l'éditeur, le script et la progression sont masqués : les fermer quitterait VPX ou poserait une question", () => {
  for (const w of [
    { title: 'Visual Pinball', className: 'VPinball' },
    { title: 'Visual Pinball - [Terminator 2]', className: 'VPinball' },
    { title: 'Terminator 2', className: 'CVFrame' },
    { title: 'Preparing Table', className: '#32770', texts: ['Loading Textures...'] },
  ]) {
    const verdict = classifyVpxWindow(w);
    assert.equal(verdict.kind, 'editor', w.title);
    assert.equal(verdict.kind === 'editor' && verdict.action, 'hide', w.title);
  }
});

test('une fenêtre inconnue est signalée sans être touchée', () => {
  const verdict = classifyVpxWindow({ title: 'FlexDMD', className: 'WindowsForms10.Window.8.app.0.1' });
  assert.equal(verdict.kind, 'unknown');
  assert.match(verdict.kind === 'unknown' ? verdict.notice : '', /« FlexDMD » \(classe WindowsForms10/);
});

function cabinetForDevPc() {
  const cabinet = emptyCabinet();
  cabinet.screens = devPcDisplays().map(toPhysicalScreen);
  cabinet.roles = { playfield: cabinet.screens[3]!.fingerprint };
  return cabinet;
}

test('SecurityLevel et AskToTurnOn sont des clés gérées, écrites à la synchronisation', () => {
  const plan = planVpxSync(cabinetForDevPc(), devPcDisplays(), '[Player]\nSecurityLevel = \n[PlayerVR]\nAskToTurnOn = \n');
  const ini = IniDocument.parse(plan.nextIni!);
  assert.equal(ini.get('Player', 'SecurityLevel'), '0');
  assert.equal(ini.get('PlayerVR', 'AskToTurnOn'), '2');
  assert.equal(plan.memory['Player.SecurityLevel'], '0');
  assert.equal(plan.memory['PlayerVR.AskToTurnOn'], '2');
  const owned = vpxOwnedKeys({ displayIdFormat: 'name', enabledPlugins: [] });
  for (const s of VPX_PLAY_SETTINGS) assert.ok(isOwned(owned, s.section, s.key), `${s.section}.${s.key}`);
});

test("l'assistant de démarrage de VPX 10.9 ne s'ouvre jamais : marqué fini à la synchronisation, même dans un INI neuf", () => {
  // StartupWizardModel::ShouldAutoOpen : version différente de kStartupWizardVersion ET SetupDone faux.
  const vpx109 = { displayIdFormat: 'name-position' as const, enabledPlugins: [], startupScreens: true };
  for (const start of ['', '[Player]\nStartupWizardVersion = \n[Frontend]\nSetupDone = \n', '[Frontend]\nSetupDone = 0\n']) {
    const ini = IniDocument.parse(planVpxSync(cabinetForDevPc(), devPcDisplays(), start, vpx109).nextIni!);
    assert.equal(ini.get('Frontend', 'SetupDone'), '1', JSON.stringify(start));
    assert.equal(ini.get('Player', 'NumberOfTimesToShowTouchMessage'), '0', JSON.stringify(start));
  }
  const owned = vpxOwnedKeys(vpx109);
  for (const s of VPX_STARTUP_SCREEN_SETTINGS) assert.ok(isOwned(owned, s.section, s.key), `${s.section}.${s.key}`);
  // VPX 10.8.1 ne connaît pas ces clés : jamais écrites pour lui.
  const old = IniDocument.parse(planVpxSync(cabinetForDevPc(), devPcDisplays(), '', { displayIdFormat: 'name', enabledPlugins: [] }).nextIni!);
  assert.equal(old.get('Frontend', 'SetupDone'), undefined);
  assert.equal(old.get('Player', 'NumberOfTimesToShowTouchMessage'), undefined);
});

test('manifeste : chaque VPX 10.9 ou plus récent garde fermés les écrans de son interface en partie', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', '..', 'installer', 'components.json'), 'utf8')) as { components: { id: string; version: string; adapterSettings?: { startupScreens?: boolean } }[] };
  const vpx = manifest.components.filter((c) => c.id === 'vpx');
  assert.ok(vpx.length >= 2);
  for (const c of vpx) assert.equal(Boolean(c.adapterSettings?.startupScreens), !c.version.startsWith('10.8.'), c.version);
});

test('SecurityLevel changé à la main : repéré, jamais écrasé en silence, repris sur demande', () => {
  const cabinet = cabinetForDevPc();
  const first = planVpxSync(cabinet, devPcDisplays(), '');
  const edited = IniDocument.parse(first.nextIni!);
  edited.set('Player', 'SecurityLevel', '1');
  const second = planVpxSync(cabinet, devPcDisplays(), edited.toString(), undefined, { memory: first.memory });
  assert.deepEqual(
    second.manualEdits.map((e) => [e.section, e.key, e.current, e.value]),
    [['Player', 'SecurityLevel', '1', '0']],
  );
  assert.equal(second.nextIni, undefined, 'rien n’est écrasé en silence');
  assert.ok(second.findings.some((f) => f.severity === 'warning' && /\[Player\] SecurityLevel = 1 au lieu de 0/.test(f.message)));

  const restored = planVpxSync(cabinet, devPcDisplays(), edited.toString(), undefined, { memory: first.memory, overwriteManual: true });
  assert.equal(IniDocument.parse(restored.nextIni!).get('Player', 'SecurityLevel'), '0');
});

test('les clés gardées par l’utilisateur ne sont plus écrites', () => {
  const cabinet = { ...cabinetForDevPc(), vpxManual: ['PlayerVR.AskToTurnOn'] };
  const plan = planVpxSync(cabinet, devPcDisplays(), '[PlayerVR]\nAskToTurnOn = 1\n');
  assert.equal(IniDocument.parse(plan.nextIni!).get('PlayerVR', 'AskToTurnOn'), '1');
  assert.ok(!isOwned(vpxOwnedKeys({ displayIdFormat: 'name', enabledPlugins: [] }, cabinet.vpxManual), 'PlayerVR', 'AskToTurnOn'));
});
