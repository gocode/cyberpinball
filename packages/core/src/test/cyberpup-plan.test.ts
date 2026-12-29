// Cyber Pup : qui joue le PuP-Pack d'une table Future Pinball, avec quels écrans, et ce que son journal dit.
// Cas de référence : MOTU Collector's Edition sur la borne (19/12/2026), pack FP_PE_MOTU_CE v1.4 (pilote
// PinUPDisplayX2.exe) face à PinUP Player 1.5 : « Pinup Player version is incorrect », pack coupé.
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';
import { REPO_ROOT } from './i18n-scan';
import {
  CYBERPUP_SCREENS_WAIT_MS,
  createPackScreensWait,
  describePackScreensEnd,
  cyberPupArgs,
  cyberPupModeOf,
  cyberPupScreenArgs,
  describeCyberPupEnd,
  describeCyberPupEvent,
  describeFpPupPlayer,
  fpPupPlayer,
  parseCyberPupEvent,
  type FpPupInput,
} from '../cyberpup-plan';
import type { FpPackState } from '../fp-pupack';

const ready = { kind: 'ready', name: 'FP_PE_MOTU_CE', required: 'FP_PE_MOTU_CE - v1.4', version: 'FP_PE_MOTU_CE - v1.4' } as const;
const driverMissing = { kind: 'driver-missing', name: 'FP_PE_MOTU_CE', driver: 'PinUPDisplayX2.exe' } as const;
const base: Omit<FpPupInput, 'state' | 'pupVideos'> = { exe: 'C:\\app\\natif\\cyberpup\\cyberpup.exe', plugin: 'C:\\vpx\\plugins\\pup' };

test('PinUP Player qui convient au pack : il le joue, Cyber Pup ne part pas', () => {
  assert.deepEqual(fpPupPlayer({ ...base, state: ready, pupVideos: 'C:\\vPinball\\PinUPSystem\\PUPVideos' }), { player: 'pinup', pupVideos: 'C:\\vPinball\\PinUPSystem\\PUPVideos' });
});

test('PinUP Player trop ancien pour le pack (MOTU sur la borne) : Cyber Pup le joue', () => {
  assert.deepEqual(fpPupPlayer({ ...base, state: driverMissing, pupVideos: 'C:\\vPinball\\PinUPSystem\\PUPVideos' }), { player: 'cyberpup', pack: 'FP_PE_MOTU_CE', why: 'driver-missing' });
});

test('PinUP Player absent : Cyber Pup joue le pack rangé avec la table', () => {
  assert.deepEqual(fpPupPlayer({ ...base, state: ready, pupVideos: undefined }), { player: 'cyberpup', pack: 'FP_PE_MOTU_CE', why: 'no-pinup' });
});

test('aucun pack prêt (absent, désactivé, mauvaise version) : personne ne joue, même en mode forcé', () => {
  const states: FpPackState[] = [
    { kind: 'none' },
    { kind: 'unknown' },
    { kind: 'absent', name: 'X' },
    { kind: 'disabled', name: 'X' },
    { kind: 'wrong-version', name: 'X', required: 'X - v2', found: 'X - v1' },
    { kind: 'misnamed', name: 'X', found: ['Y'] },
  ];
  for (const state of states) {
    assert.deepEqual(fpPupPlayer({ ...base, state, pupVideos: undefined }), { player: 'none' }, state.kind);
    assert.deepEqual(fpPupPlayer({ ...base, state, pupVideos: undefined, mode: 'cyberpup' }), { player: 'none' }, state.kind);
  }
});

test('Cyber Pup nécessaire mais impossible : dit pourquoi (programme ou plugin de VPX)', () => {
  assert.deepEqual(fpPupPlayer({ state: ready, pupVideos: undefined, exe: undefined, plugin: 'p' }), { player: 'unavailable', pack: 'FP_PE_MOTU_CE', problem: 'exe' });
  assert.deepEqual(fpPupPlayer({ state: ready, pupVideos: undefined, exe: 'e', plugin: undefined }), { player: 'unavailable', pack: 'FP_PE_MOTU_CE', problem: 'plugin' });
  assert.match(describeFpPupPlayer({ player: 'unavailable', pack: 'P', problem: 'plugin' })!, /plugin PuP de VPX/);
});

test('mode imposé : cyberpup même avec un PinUP Player qui convient ; pinup jamais Cyber Pup', () => {
  const pinup = 'C:\\PUPVideos';
  assert.deepEqual(fpPupPlayer({ ...base, state: ready, pupVideos: pinup, mode: 'cyberpup' }), { player: 'cyberpup', pack: 'FP_PE_MOTU_CE', why: 'forced' });
  assert.deepEqual(fpPupPlayer({ ...base, state: driverMissing, pupVideos: pinup, mode: 'pinup' }), { player: 'none' });
  assert.deepEqual(fpPupPlayer({ ...base, state: ready, pupVideos: pinup, mode: 'pinup' }), { player: 'pinup', pupVideos: pinup });
  assert.equal(cyberPupModeOf(' CyberPup '), 'cyberpup');
  assert.equal(cyberPupModeOf('pinup'), 'pinup');
  assert.equal(cyberPupModeOf(undefined), 'auto');
  assert.equal(cyberPupModeOf('n importe quoi'), 'auto');
});

test('écrans : un --ecran par rôle que le joueur a, à sa place, rien pour un rôle absent ou vide', () => {
  const rects = { backglass: { x: 1920, y: 0, width: 1920, height: 1080 }, dmd: { x: 3840, y: 0.4, width: 1280.6, height: 390 }, topper: { x: 0, y: 0, width: 0, height: 0 } };
  assert.deepEqual(cyberPupScreenArgs((r) => rects[r]), ['--ecran', 'fronton=1920,0,1920,1080', '--ecran', 'dmd=3840,0,1281,390']);
  assert.deepEqual(cyberPupScreenArgs(() => undefined), []);
  // Borne à 4 écrans : le topper aussi.
  assert.deepEqual(cyberPupScreenArgs((r) => (r === 'topper' ? { x: -1280, y: 0, width: 1280, height: 400 } : undefined)), ['--ecran', 'topper=-1280,0,1280,400']);
});

test('arguments complets : plugin, table, journal, écrans ; hors écran et muet seulement sur demande', () => {
  const a = cyberPupArgs({ plugin: 'P', table: 'T.fpt', journal: 'J', screens: ['--ecran', 'dmd=0,0,10,10'] });
  assert.deepEqual(a, ['--plugin', 'P', '--table', 'T.fpt', '--journal', 'J', '--ecran', 'dmd=0,0,10,10']);
  assert.deepEqual(cyberPupArgs({ plugin: 'P', table: 'T', journal: 'J', screens: [], offscreen: true, muted: true }).slice(-2), ['--hors-ecran', '--muet']);
});

test('événements : une ligne JSON par événement, le reste ignoré sans erreur', () => {
  assert.deepEqual(parseCyberPupEvent('{"evt":"pret","version":"0.2.7","pid":12}'), { evt: 'pret', version: '0.2.7', pid: 12 });
  assert.equal(parseCyberPupEvent('texte'), undefined);
  assert.equal(parseCyberPupEvent('{"evt":'), undefined);
  assert.equal(parseCyberPupEvent('{"pas":"d evenement"}'), undefined);
  assert.deepEqual(describeCyberPupEvent({ evt: 'inconnu' }), []);
  assert.match(describeCyberPupEvent({ evt: 'non_pris_en_charge', fonction: 'setWidth' }).join(''), /setWidth n'est pas pris en charge/);
  assert.match(describeCyberPupEvent({ evt: 'erreur', message: 'faute', fonction: 'B2SData' }).join(''), /erreur dans B2SData : faute/);
});

// Les lignes telles que Cyber Pup les écrit (journal.h, cyberpup.cpp), une par événement. Relevé sur la borne le 24/12/2026 :
// « pret » donnait `"ecrans":{…}` (un objet) là où le TypeScript attendait une liste, et `p.ecrans?.join is not a function`
// partait en exception non rattrapée dans le processus principal ; « non-pris-en-charge » s'écrit avec des tirets.
const REAL_LINES: Record<string, { line: string; speaks: boolean }> = {
  pret: { line: '{"evt":"pret","version":"0.3.1","pid":4242,"com":"0x00000000","nom":"ecrit","ecrans":{"fronton":2,"dmd":1},"son":true}', speaks: true },
  objet: { line: '{"evt":"objet","numero":1}', speaks: true },
  ecran: { line: '{"evt":"ecran","role":"dmd","titre":"Cyber Pup dmd","largeur":1920,"hauteur":1080}', speaks: true },
  non_pris_en_charge: { line: '{"evt":"non-pris-en-charge","fonction":"B2SData","message":"pas de B2S"}', speaks: true },
  erreur: { line: '{"evt":"erreur","fonction":"playlistplay","message":"fichier absent"}', speaks: true },
  reparer: { line: '{"evt":"reparer","retire":true}', speaks: false },
  fin: {
    line: '{"evt":"fin","images":1729,"objets":1,"appels":431,"ecrans":{"fronton":{"allumes":120,"total":2073600,"ouvert":true,"rendus":1726}},"son":{"echantillons":0,"plateau":false,"flux":0},"reponse":{"max_ms":3,"lentes":0,"boucle_max_ms":2},"non_pris_en_charge":{"B2SData":2}}',
    speaks: true,
  },
};

test('événements réels de Cyber Pup : chacun se lit et se décrit, « pret » compris', () => {
  for (const [name, { line, speaks }] of Object.entries(REAL_LINES)) {
    const e = parseCyberPupEvent(line);
    assert.equal(e?.evt, name, line);
    const said = describeCyberPupEvent(e!);
    assert.equal(said.length > 0, speaks, name);
    for (const s of said) assert.doesNotMatch(s, /undefined|\[object Object\]|illisible/, `${name} : ${s}`);
  }
  const pret = describeCyberPupEvent(parseCyberPupEvent(REAL_LINES.pret!.line)!).join('');
  assert.match(pret, /Cyber Pup 0\.3\.1 prêt \(processus 4242/);
  assert.match(pret, /fronton \(2 afficheurs du plugin\), dmd \(1 afficheur du plugin\)/);
  assert.match(describeCyberPupEvent(parseCyberPupEvent(REAL_LINES.non_pris_en_charge!.line)!).join(''), /B2SData n'est pas pris en charge \(pas de B2S\)/);
  // La liste de rôles d'avant (autre version de Cyber Pup) se lit toujours.
  assert.match(describeCyberPupEvent({ evt: 'pret', ecrans: ['fronton', 'dmd'] } as never).join(''), /écrans fronton, dmd/);
});

test('événement mal formé : une ligne qui le dit, jamais une exception (elle partait non rattrapée dans l\'application)', () => {
  const bad: unknown[] = [
    { evt: 'pret', ecrans: 5 },
    { evt: 'pret', ecrans: null, son: 'oui', pid: { x: 1 } },
    { evt: 'ecran' },
    { evt: 'erreur' },
    { evt: 'fin', ecrans: { fronton: null }, reponse: 7, son: 'bruit' },
    { evt: 'fin', non_pris_en_charge: [1, 2] },
  ];
  for (const e of bad) {
    let said: string[] = [];
    assert.doesNotThrow(() => {
      said = describeCyberPupEvent(e as never);
    }, JSON.stringify(e));
    assert.ok(said.every((s) => typeof s === 'string'), JSON.stringify(e));
  }
  assert.match(describeCyberPupEvent({ evt: 'fin', ecrans: { fronton: null } } as never).join(''), /illisible/);
});

test('chaque événement que le C++ de Cyber Pup émet est connu du TypeScript (journal.h, cyberpup.cpp, serveur-com.h)', () => {
  const dir = path.join(REPO_ROOT, 'packages/cyberpup/src');
  const emitted = new Set<string>();
  for (const f of fs.readdirSync(dir).filter((n) => /\.(cpp|h)$/.test(n))) {
    for (const m of fs.readFileSync(path.join(dir, f), 'utf8').matchAll(/\bEmit\(\s*"([a-z_-]+)"/g)) emitted.add(m[1]!.replaceAll('-', '_'));
  }
  // Un événement ajouté au C++ sans ligne ci-dessus (et sans description dans cyberpup-plan.ts) échoue ici.
  assert.deepEqual([...emitted].sort(), Object.keys(REAL_LINES).sort());
});

test('bilan de fin : écrans, son et appels non pris en charge', () => {
  const line = describeCyberPupEnd({ evt: 'fin', appels: 120, ecrans: { fronton: { ouvert: true, rendus: 40 }, topper: { ouvert: false } }, son: { echantillons: 9600, flux: 2 }, non_pris_en_charge: { setWidth: 3 } });
  assert.match(line, /120 appels/);
  assert.match(line, /fronton ouvert, 40 images/);
  assert.match(line, /topper jamais dessiné/);
  assert.match(line, /son joué \(2 flux\)/);
  assert.match(line, /setWidth × 3/);
  assert.match(describeCyberPupEnd({ evt: 'fin' }), /aucun écran ; aucun son\.$/);
  // Temps de réponse à la table (bille qui saccade quand Cyber Pup répond lentement).
  assert.match(describeCyberPupEnd({ evt: 'fin', reponse: { max_ms: 3, lentes: 0, boucle_max_ms: 2 } }), /réponse à la table : 3 ms au plus, 0 au-delà de 4 ms, fil principal occupé 2 ms au plus/);
});

test('rendu des écrans : jamais sur le fil qui répond à la table', () => {
  // Future Pinball attend chaque appel COM ; le fil principal de Cyber Pup (appartement unique) les sert. Un rendu
  // logiciel de 1920 × 1080 sur ce fil figeait la bille à chaque image (borne, 22/12/2026).
  const src = fs.readFileSync(path.join(REPO_ROOT, 'packages/cyberpup/src/ecrans.h'), 'utf8');
  const frame = src.slice(src.indexOf('bool Frame()'), src.indexOf('void Present()'));
  assert.ok(frame.length > 0, 'Frame() trouvée');
  assert.doesNotMatch(frame, /Rasterize\(|SetDIBitsToDevice/, 'Frame() ne dessine pas : elle remet la liste au fil de rendu');
  assert.match(frame, /Submit\(\)/);
  assert.match(src, /void Worker\(\)[\s\S]*Rasterize\(job, rect\)/, 'le fil de rendu dessine');
});

test('branchement : Cyber Pup est livré, lancé avant la table, suivi comme PinUP Player et arrêté avec la partie', () => {
  const read = (f: string) => fs.readFileSync(path.join(REPO_ROOT, f), 'utf8');
  assert.match(read('scripts/paquet-application.mjs'), /'natif\/cyberpup\/cyberpup\.exe'/);
  assert.match(read('scripts/fabriquer.mjs'), /buildCyberPup/);
  const frontend = read('app/src/frontend.ts');
  assert.match(frontend, /startCyberPup\(table\.file/);
  assert.match(frontend, /\.concat\(cyberPupPids\(\)\)/);
  assert.match(frontend, /stopCyberPup\(\)/);
  assert.match(frontend, /futurePinballPackScreens\(table\.folder, fpPackPinup\(/);
  // Les fenêtres de Cyber Pup portent les titres que le suivi reconnaît (pupScreenRole : PUPSCREEN0, 2 et 5).
  const host = read('packages/cyberpup/src/cyberpup.cpp');
  for (const title of ['PUPSCREEN0', 'PUPSCREEN2', 'PUPSCREEN5']) assert.ok(host.includes(title), title);
});

test('arguments : le réglage du son de la partie passe par --son-reglages, seulement quand il y en a un', () => {
  const a = cyberPupArgs({ plugin: 'P', table: 'T', journal: 'J', screens: [], soundSettings: 'C:\\FP\\cyberpinball-fmod.ini' });
  assert.deepEqual(a.slice(a.indexOf('--son-reglages'), a.indexOf('--son-reglages') + 2), ['--son-reglages', 'C:\\FP\\cyberpinball-fmod.ini']);
  assert.ok(!cyberPupArgs({ plugin: 'P', table: 'T', journal: 'J', screens: [] }).includes('--son-reglages'), 'son non séparé : rien');
  // L'application le donne : Cyber Pup ne cherche plus le fichier à côté de Future Pinball.
  const read = (f: string) => fs.readFileSync(path.join(REPO_ROOT, f), 'utf8');
  assert.match(read('app/src/frontend.ts'), /startCyberPup\([^\n]*soundSettings: fpSound\?\.settingsFile/);
  assert.match(read('app/src/cyberpup-launch.ts'), /cyberPupArgs\(\{[^\n]*soundSettings/);
  assert.doesNotMatch(read('packages/cyberpup/src/son-sorties.h'), /RunningGameSettings|Toolhelp32/);
});

test('attente des écrans du pack : jusqu’à leur ouverture, au plus 15 s, rien quand Cyber Pup ne joue pas', () => {
  const none = createPackScreensWait();
  assert.deepEqual(none.step(undefined, 1000), { wait: false, reason: 'none', waitedMs: 0 });
  // MOTU sur la borne : écrans ouverts 3 s après la table chargée.
  const motu = createPackScreensWait();
  assert.deepEqual(motu.step('closed', 10_000), { wait: true });
  assert.deepEqual(motu.step('closed', 12_000), { wait: true });
  assert.deepEqual(motu.step('open', 13_000), { wait: false, reason: 'open', waitedMs: 3000 });
  const never = createPackScreensWait();
  never.step('closed', 0);
  assert.deepEqual(never.step('closed', CYBERPUP_SCREENS_WAIT_MS - 1), { wait: true });
  assert.deepEqual(never.step('closed', CYBERPUP_SCREENS_WAIT_MS), { wait: false, reason: 'timeout', waitedMs: CYBERPUP_SCREENS_WAIT_MS });
  // Branchée au chargement de la table Future Pinball.
  const read = (f: string) => fs.readFileSync(path.join(REPO_ROOT, f), 'utf8');
  assert.match(read('app/src/frontend.ts'), /packScreens: cyberPupScreens,/);
  assert.match(read('app/src/futurepinball-chargement.ts'), /packWait\.step\(opts\.packScreens\?\.\(\)/);
});

test('fin de l’attente des écrans du pack : ouverts, Cyber Pup arrêté ou plafond, chacune sa phrase au journal', () => {
  const end = (state: 'open' | 'closed' | 'stopped', ms: number): string => {
    const wait = createPackScreensWait();
    wait.step('closed', 0);
    const verdict = wait.step(state, ms);
    assert.ok(!verdict.wait && verdict.reason !== 'none');
    return describePackScreensEnd(verdict.reason, verdict.waitedMs);
  };
  assert.equal(end('open', 4000), 'écrans du PuP-Pack ouverts 4,0 s après la table chargée');
  assert.equal(end('stopped', 2000), 'Cyber Pup arrêté 2,0 s après la table chargée, avant la fin de l\'attente : la partie n\'attend plus les écrans du PuP-Pack');
  assert.equal(end('closed', CYBERPUP_SCREENS_WAIT_MS), 'écrans du PuP-Pack toujours fermés 15,0 s après la table chargée, la partie ne les attend plus');
  // Un Cyber Pup arrêté n'est jamais donné pour des écrans ouverts, et le chargement écrit bien ces phrases.
  const read = (f: string) => fs.readFileSync(path.join(REPO_ROOT, f), 'utf8');
  assert.match(read('app/src/cyberpup-launch.ts'), /if \(run\.ended\) return 'stopped';\s*return run\.opened\.size >= run\.expected \? 'open' : 'closed';/);
  assert.match(read('app/src/futurepinball-chargement.ts'), /describePackScreensEnd\(pack\.reason, pack\.waitedMs\)/);
});

test('sortie du plateau : cherchée au démarrage dans un fil à part, jamais au premier son', () => {
  // Cherchée au premier son, elle retenait le fil qui répond à la table (fil principal occupé 26 ms au lieu de 7, MOTU, borne).
  const host = fs.readFileSync(path.join(REPO_ROOT, 'packages/cyberpup/src/cyberpup.cpp'), 'utf8');
  const mixer = host.slice(host.indexOf('Mixer* SoundBankMixer()'), host.indexOf('void StopSoundBank()'));
  assert.ok(mixer.length > 0, 'SoundBankMixer() trouvée');
  assert.doesNotMatch(mixer, /WaveOutByName|EndpointIdByName|ReadSoundSettings|\.Start\(/, 'aucune recherche ni ouverture de sortie au premier son');
  assert.match(host, /std::thread\(ResolvePlayfield/);
  const main = host.slice(host.indexOf('int wmain('));
  assert.ok(main.indexOf('StartSoundBank(') > 0 && main.indexOf('StartSoundBank(') < main.indexOf('CoRegisterClassObject('), 'lancée avant que la table puisse appeler');
});
