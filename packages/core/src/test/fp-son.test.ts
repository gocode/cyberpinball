// Future Pinball : la musique sur le fronton, les bruits mécaniques sur le plateau (packages/fp-son, 21/12/2026).
// L'invariant : la séparation n'a lieu que pour deux sorties distinctes, présentes et reconnaissables par fmod, sans choix
// de sortie unique du joueur ; sinon le fmod.dll d'origine est remis et le jeu garde sa sortie unique. Les fichiers du
// dossier du jeu ne sont jamais à moitié posés, et le jeu qui n'a pas chargé le mandataire est dit au journal.
import assert from 'node:assert/strict';
import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import {
  FMOD_ORIGINAL_SHA256,
  fmodDeployAction,
  fmodLogLines,
  fmodRestoreAction,
  fmodSettingsText,
  futurePinballSoundMix,
  futurePinballSoundSplit,
  matchOutputGains,
  FP_NOISE_LEVEL_DEFAULT,
  FP_MUSIC_LEVEL_DEFAULT,
  type CabinetAudio,
  type ObservedAudioOutput,
} from '../index';
import { REPO_ROOT } from './i18n-scan';

interface Sound { finish(): void }
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { prepareFuturePinballSound, restoreFuturePinballSound } = require(path.join(REPO_ROOT, 'app', 'dist', 'futurepinball-son.js')) as {
  prepareFuturePinballSound: (o: { readOutputLevels?: (ids: readonly string[]) => { id: string; level: number; muted: boolean; db?: number }[]; gameDir: string; appDir: string; audio: CabinetAudio | undefined; outputs: ObservedAudioOutput[]; prefix: string; log: (line: string) => void; original?: string }) => Sound;
  restoreFuturePinballSound: (gameDir: string, log: (line: string) => void, prefix: string, original?: string) => void;
};

const PLATEAU = '{0.0.0.00000000}.{plateau}';
const FRONTON = '{0.0.0.00000000}.{fronton}';
const outputs = [
  { endpointId: PLATEAU, friendlyName: 'PL4380UH (NVIDIA High Definition Audio)' },
  { endpointId: FRONTON, friendlyName: 'Haut-parleurs (High Definition Audio Device)' },
] as unknown as ObservedAudioOutput[];
const both = (extra: Partial<CabinetAudio> = {}) => ({ roles: { playfield: PLATEAU, backglass: FRONTON }, outputs: [], playfieldMode: 'stereo', ...extra }) as unknown as CabinetAudio;

test('séparation : deux sorties distinctes et présentes, noms Windows donnés à fmod', () => {
  const s = futurePinballSoundSplit({ audio: both(), outputs });
  assert.equal(s.split, true);
  assert.equal(s.playfield, 'PL4380UH (NVIDIA High Definition Audio)');
  assert.equal(s.backglass, 'Haut-parleurs (High Definition Audio Device)');
  assert.match(s.line, /musique et voix du jeu sur le fronton.*bruits mécaniques sur le plateau/);
});

test('séparation : pas de séparation quand elle n’a pas lieu d’être, et la raison est dite', () => {
  const no = (audio: CabinetAudio | undefined, outs = outputs) => futurePinballSoundSplit({ audio, outputs: outs });
  assert.match(no(undefined).line, /une seule sortie/);
  assert.match(no({ ...both(), roles: { playfield: PLATEAU } } as CabinetAudio).line, /une seule sortie/);
  assert.match(no({ ...both(), roles: { playfield: PLATEAU, backglass: PLATEAU.toUpperCase() } } as CabinetAudio).line, /même sortie/);
  assert.match(no(both({ gameOutput: 'playfield' })).line, /ton choix de sortie unique/);
  assert.match(no(both({ playfieldMode: 'ssf' })).line, /SSF/);
  assert.match(no(both(), outputs.slice(1)).line, /plateau est absente/);
  assert.match(no(both(), outputs.slice(0, 1)).line, /fronton est absente/);
  const twins = [outputs[0]!, { ...outputs[1]!, friendlyName: outputs[0]!.friendlyName }] as ObservedAudioOutput[];
  assert.match(no(both(), twins).line, /même nom Windows/);
  for (const audio of [undefined, both({ gameOutput: 'backglass' }), both({ playfieldMode: 'ssf' })]) assert.equal(no(audio).split, false);
});

test('séparation : sortie du plateau recréée par Windows sous un autre identifiant, retrouvée par son ContainerId', () => {
  // Borne, 22/12/2026 : l'écran PL4380UH rebranché a pris un nouvel identifiant ; l'étape « Son » gardait l'ancien et
  // Future Pinball jouait tout sur le fronton (« la sortie du plateau est absente »), alors que VPX la retrouvait.
  const SCREEN = '{bdb0742f-5179-5401-a77d-9e17ae00f08e}';
  const NOUVEAU = '{0.0.0.00000000}.{plateau-recree}';
  const saved = [
    { endpointId: PLATEAU, containerId: SCREEN, label: 'PL4380UH (NVIDIA High Definition Audio)' },
    { endpointId: FRONTON, containerId: '{00000000-0000-0000-ffff-ffffffffffff}', label: 'Haut-parleurs (High Definition Audio Device)' },
  ];
  const audio = both({ outputs: saved } as unknown as Partial<CabinetAudio>);
  const now = [
    { endpointId: NOUVEAU, friendlyName: 'PL4380UH (NVIDIA High Definition Audio)', containerId: SCREEN.toUpperCase() },
    { ...outputs[1]!, containerId: '{00000000-0000-0000-FFFF-FFFFFFFFFFFF}' },
  ] as unknown as ObservedAudioOutput[];
  const s = futurePinballSoundSplit({ audio, outputs: now });
  assert.equal(s.split, true, s.line);
  assert.equal(s.playfield, 'PL4380UH (NVIDIA High Definition Audio)');
  // Deux sorties du même écran : ambigu, jamais deviné.
  const deux = [...now, { ...now[0]!, endpointId: '{0.0.0.00000000}.{autre}' }] as ObservedAudioOutput[];
  assert.equal(futurePinballSoundSplit({ audio, outputs: deux }).split, false);
});

test('réglages : UTF-8, une ligne par rôle, jamais de saut de ligne dans un nom', () => {
  assert.equal(fmodSettingsText({ playfield: 'A (é)', backglass: 'B\r\nC' }), '[son]\r\nplateau=A (é)\r\nfronton=B C\r\n');
  assert.equal(fmodSettingsText({ playfield: 'A', backglass: 'B' }, { noise: 69.6, music: 100 }), '[son]\r\nplateau=A\r\nfronton=B\r\nbruits=70\r\nmusique=100\r\n');
});

test('équilibre : défaut global (bruits réduits, musique intacte) ; les volumes relatifs de la table priment, même sens que sous VPX', () => {
  assert.deepEqual(futurePinballSoundMix(), { noise: FP_NOISE_LEVEL_DEFAULT, music: FP_MUSIC_LEVEL_DEFAULT, fromPlayer: false });
  assert.ok(FP_NOISE_LEVEL_DEFAULT < FP_MUSIC_LEVEL_DEFAULT, 'les bruits sont plus doux que la musique par défaut');
  assert.deepEqual(futurePinballSoundMix({ playfield: 50, backglass: 100 }), { noise: 50, music: 100, fromPlayer: true });
  assert.deepEqual(futurePinballSoundMix({ playfield: 100, backglass: 200 }), { noise: 50, music: 100, fromPlayer: true }, 'au-dessus de 100, le plus fort reste à 100 % réel et l’autre baisse');
  assert.deepEqual(futurePinballSoundMix({ playfield: 200, backglass: 100 }), { noise: 100, music: 50, fromPlayer: true });
});

test('compensation : l’écart de gain entre les deux sorties de Windows est rendu, jamais le volume de Windows', () => {
  const mix = { noise: 70, music: 100 };
  // Cas de la borne (22/12/2026) : fronton à 20 %, plateau bien plus haut. En dB (-13,9 contre -3) : le plateau est 3,5 fois plus fort.
  const loud = matchOutputGains(mix, { playfield: { level: 0.7, muted: false, db: -3 }, backglass: { level: 0.2, muted: false, db: -13.9 } });
  assert.equal(loud.music, 100, 'la musique garde son volume');
  assert.equal(loud.noise, Math.round(70 * Math.pow(10, -10.9 / 20)), 'les bruits baissent de l’écart exact en dB');
  assert.ok(loud.noise < 70 / 3, 'plus d’un facteur trois de moins');
  assert.match(loud.line, /plateau 70 % \(-3\.0 dB\), fronton 20 % \(-13\.9 dB\).*bruits ramenés de 70 % à \d+ %/);
  // Sans dB : le niveau tel quel (0,2 / 0,8 = 0,25).
  assert.equal(matchOutputGains(mix, { playfield: { level: 0.8, muted: false }, backglass: { level: 0.2, muted: false } }).noise, Math.round(70 * 0.25));
  // Plateau plus doux que le fronton : la musique baisse (fmod ne monte pas), les bruits restent.
  const soft = matchOutputGains(mix, { playfield: { level: 0.2, muted: false }, backglass: { level: 0.4, muted: false } });
  assert.deepEqual([soft.noise, soft.music], [70, 50]);
  assert.match(soft.line, /musique ramenée de 100 % à 50 %/);
  // Même force, sortie coupée, sortie illisible : rien ne change, et la raison est dite.
  assert.deepEqual(matchOutputGains(mix, { playfield: { level: 0.5, muted: false }, backglass: { level: 0.51, muted: false } }), { ...mix, line: matchOutputGains(mix, { playfield: { level: 0.5, muted: false }, backglass: { level: 0.51, muted: false } }).line });
  for (const readings of [
    { playfield: { level: 0.9, muted: true }, backglass: { level: 0.2, muted: false } },
    { playfield: { level: 0.9, muted: false } },
    { playfield: { level: 0, muted: false }, backglass: { level: 0.2, muted: false } },
  ]) {
    const r = matchOutputGains(mix, readings);
    assert.deepEqual([r.noise, r.music], [70, 100]);
    assert.match(r.line, /pas de compensation/);
  }
  // Jamais à zéro : un plateau 100 fois plus fort que le fronton laisse les bruits audibles.
  assert.equal(matchOutputGains(mix, { playfield: { level: 1, muted: false }, backglass: { level: 0.01, muted: false } }).noise, 5);
});

test('partie : la compensation entre sorties s’applique au défaut seulement, et une lecture qui échoue ne gêne pas la partie', () => {
  const read = (levels: Record<string, { level: number; muted: boolean; db?: number }>) => (ids: readonly string[]) => ids.filter((i) => levels[i]).map((i) => ({ id: i, ...levels[i]! }));
  const g = game();
  try {
    const base = { gameDir: g.gameDir, appDir: path.join(g.root, 'app'), audio: both(), outputs, prefix: 'FP : ', log: (l: string) => g.lines.push(l), original: sha('VRAI FMOD') };
    prepareFuturePinballSound({ ...base, readOutputLevels: read({ [PLATEAU]: { level: 0.8, muted: false }, [FRONTON]: { level: 0.2, muted: false } }) });
    assert.match(g.text('cyberpinball-fmod.ini') ?? '', /bruits=18\r\nmusique=100\r\n/, '70 % x 0,2 / 0,8 = 17,5, arrondi à 18');
    assert.match(g.lines.join('\n'), /son : volume de Windows : plateau 80 %, fronton 20 % ; le plateau est plus fort que le fronton : bruits ramenés de 70 % à 18 %\.\nFP : son : équilibre, bruits mécaniques à 18 %/);
    g.lines.length = 0;
    prepareFuturePinballSound({ ...base, readOutputLevels: () => { throw new Error('Windows ne répond pas'); } });
    assert.match(g.text('cyberpinball-fmod.ini') ?? '', /bruits=70\r\n/, 'lecture impossible : le défaut tel quel');
    assert.match(g.lines.join('\n'), /volume de Windows illisible \(Windows ne répond pas\) ; pas de compensation/);
  } finally {
    g.done();
  }
});

test('fichiers : posé seulement sur le vrai fmod ; jamais de déploiement partiel ; remis seulement si c’est le nôtre', () => {
  const O = FMOD_ORIGINAL_SHA256;
  const P = 'proxy';
  assert.equal(fmodDeployAction({ fmod: O }, P), 'install');
  assert.equal(fmodDeployAction({ fmod: P, playfield: O, backglass: O }, P), 'ready');
  assert.equal(fmodDeployAction({ fmod: 'ancien', playfield: O, backglass: O }, P), 'update');
  assert.equal(fmodDeployAction({ fmod: P, playfield: O }, P), 'foreign', 'une copie manque : rien n’est supposé');
  assert.equal(fmodDeployAction({ fmod: 'autre-version' }, P), 'foreign', 'un autre fmod que 3.74 n’est jamais remplacé');
  assert.equal(fmodDeployAction({}, P), 'foreign');
  assert.equal(fmodRestoreAction({ fmod: O }), 'none');
  assert.equal(fmodRestoreAction({ fmod: P, playfield: O, backglass: O }), 'restore');
  assert.equal(fmodRestoreAction({ fmod: P }), 'foreign', 'sans copie intacte du vrai fmod, rien ne prouve que ce soit notre mandataire');
});

test('journal du mandataire : l’essentiel recopié, le détail des échantillons et des flux reste dans son fichier', () => {
  const raw = '\uFEFF12:00:00.001 Son : séparation demandée : plateau "A", fronton "B"\r\n12:00:00.002 Son : pilote DirectSound [0] X\r\n12:00:00.003 Son : musique (flux) -> fronton [2] B\r\n12:00:00.004 Son : flux #1 ouvert (5000 ms)\r\n12:00:00.005 Son : échantillon #1 (0.5 s)\r\nbruit sans rapport\r\n';
  assert.deepEqual(fmodLogLines(raw), ['Son : séparation demandée : plateau "A", fronton "B"', 'Son : musique (flux) -> fronton [2] B']);
  const many = Array.from({ length: 100 }, (_, i) => `00:00:00.000 Son : bilan ${i}`).join('\r\n');
  const cut = fmodLogLines(many, 40);
  assert.ok(cut.length <= 41 && cut.some((l) => /lignes de plus/.test(l)) && cut.at(-1) === 'Son : bilan 99');
});

// --- Le module de l'application, sur un vrai dossier (le « vrai fmod » est un faux d'essai dont on donne l'empreinte). ---
const sha = (b: Buffer | string) => crypto.createHash('sha256').update(b).digest('hex');
function game() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-fp-son-'));
  const gameDir = path.join(root, 'fp');
  const appDir = path.join(root, 'app');
  fs.mkdirSync(gameDir);
  fs.mkdirSync(path.join(appDir, 'natif', 'fp-son'), { recursive: true });
  fs.writeFileSync(path.join(gameDir, 'fmod.dll'), 'VRAI FMOD');
  fs.writeFileSync(path.join(appDir, 'natif', 'fp-son', 'fmod.dll'), 'MANDATAIRE');
  const lines: string[] = [];
  const run = (audio: CabinetAudio | undefined = both()) => prepareFuturePinballSound({ gameDir, appDir, audio, outputs, prefix: 'FP : ', log: (l) => lines.push(l), original: sha('VRAI FMOD') });
  const text = (f: string) => (fs.existsSync(path.join(gameDir, f)) ? fs.readFileSync(path.join(gameDir, f), 'utf8') : undefined);
  return { root, gameDir, lines, run, text, done: () => fs.rmSync(root, { recursive: true, force: true }) };
}

test('partie : le mandataire est posé, le vrai fmod gardé en deux copies, les sorties écrites ; fin de partie : journal recopié', () => {
  const g = game();
  try {
    const sound = g.run();
    assert.equal(g.text('fmod.dll'), 'MANDATAIRE');
    assert.equal(g.text('fmod-plateau.dll'), 'VRAI FMOD');
    assert.equal(g.text('fmod-fronton.dll'), 'VRAI FMOD');
    assert.equal(g.text('cyberpinball-fmod.ini'), '[son]\r\nplateau=PL4380UH (NVIDIA High Definition Audio)\r\nfronton=Haut-parleurs (High Definition Audio Device)\r\nbruits=70\r\nmusique=100\r\n');
    assert.match(g.lines.join('\n'), /mandataire de fmod posé.*\nFP : son séparé : musique et voix du jeu sur le fronton/);
    assert.match(g.lines.join('\n'), /son séparé : .*\nFP : son : équilibre, bruits mécaniques à 70 % du volume du jeu, musique et voix à 100 % \(par défaut/, 'l’équilibre est dit au journal, après la séparation');
    // Le jeu a joué : le mandataire a écrit son journal.
    fs.writeFileSync(path.join(g.gameDir, 'cyberpinball-fmod.log'), '00:00:00.001 Son : musique (flux) -> fronton [1] B\r\n00:00:00.002 Son : flux #1 ouvert\r\n');
    g.lines.length = 0;
    sound.finish();
    assert.deepEqual(g.lines, ['FP : Son : musique (flux) -> fronton [1] B']);
    assert.equal(g.text('cyberpinball-fmod.ini'), undefined, 'réglages retirés à la fin');
    // Deuxième partie : tout est déjà en place.
    g.lines.length = 0;
    g.run();
    assert.doesNotMatch(g.lines.join('\n'), /posé|mis à jour/);
    assert.equal(g.text('fmod.dll'), 'MANDATAIRE');
  } finally {
    g.done();
  }
});

test('partie : le jeu qui n’a pas chargé le mandataire, ou dont la séparation a échoué, est dit', () => {
  const g = game();
  try {
    g.run().finish();
    assert.match(g.lines.join('\n'), /le jeu n’a pas chargé le mandataire/);
    g.lines.length = 0;
    const sound = g.run();
    fs.writeFileSync(path.join(g.gameDir, 'cyberpinball-fmod.log'), '00:00:00.001 Son : fmod-fronton.dll absent ou incomplet (2) : tout le son sur une seule sortie (repli)\r\n');
    g.lines.length = 0;
    sound.finish();
    assert.match(g.lines.join('\n'), /fmod-fronton\.dll absent.*\n.*la séparation n’a pas eu lieu/);
  } finally {
    g.done();
  }
});

test('partie : sans séparation à faire, le fmod.dll d’origine est remis ; un autre fmod n’est jamais touché', () => {
  const g = game();
  try {
    g.run();
    assert.equal(g.text('fmod.dll'), 'MANDATAIRE');
    g.lines.length = 0;
    g.run(both({ gameOutput: 'backglass' })).finish();
    assert.equal(g.text('fmod.dll'), 'VRAI FMOD', 'le jeu retrouve son fmod');
    assert.equal(g.text('cyberpinball-fmod.ini'), undefined);
    assert.match(g.lines.join('\n'), /sortie unique, ton choix[^]*fmod\.dll d’origine remis/);
    // Un fmod d'une autre version : rien n'est posé ni remis.
    fs.writeFileSync(path.join(g.gameDir, 'fmod.dll'), 'FMOD 4');
    fs.rmSync(path.join(g.gameDir, 'fmod-plateau.dll'));
    fs.rmSync(path.join(g.gameDir, 'fmod-fronton.dll'));
    g.lines.length = 0;
    g.run();
    assert.equal(g.text('fmod.dll'), 'FMOD 4');
    assert.equal(g.text('fmod-plateau.dll'), undefined);
    assert.match(g.lines.join('\n'), /n’est pas celui de Future Pinball 1\.9/);
    restoreFuturePinballSound(g.gameDir, () => undefined, 'FP : ', sha('VRAI FMOD'));
    assert.equal(g.text('fmod.dll'), 'FMOD 4');
  } finally {
    g.done();
  }
});

test('partie : mandataire absent ou dossier illisible, la partie garde sa sortie unique sans lever', () => {
  const g = game();
  try {
    fs.rmSync(path.join(g.root, 'app', 'natif'), { recursive: true });
    g.run().finish();
    assert.equal(g.text('fmod.dll'), 'VRAI FMOD');
    assert.match(g.lines.join('\n'), /mandataire de fmod absent/);
    g.lines.length = 0;
    const sound = prepareFuturePinballSound({ gameDir: path.join(g.root, 'inexistant'), appDir: path.join(g.root, 'app'), audio: both(), outputs, prefix: 'FP : ', log: (l) => g.lines.push(l) });
    sound.finish();
    assert.ok(g.lines.length >= 1);
  } finally {
    g.done();
  }
});

test('le lancement de Future Pinball met le son en place avant la partie et le défait à la fin', () => {
  const front = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'frontend.ts'), 'utf8');
  const prepare = front.indexOf('prepareFuturePinballSound({');
  const finish = front.indexOf('fpSound?.finish()');
  assert.ok(prepare > 0 && prepare < front.indexOf('launchPinballFx({'), 'mis en place avant le lancement du jeu');
  assert.ok(finish > prepare, 'défait à la fin de la partie');
  assert.ok(front.indexOf('if (simulated === undefined && fp && !simulatedDisplays()') < prepare, 'jamais sur des écrans simulés');
});
