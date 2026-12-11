// ffmpeg à la demande (ffmpeg.ts, app/src/ffmpeg-tool.ts) : la compilation LGPL choisie sur GitHub, les deux empreintes qui
// doivent s'accorder, les arguments de réduction, puis l'outil de l'application avec un faux GitHub et une vraie petite archive
// zip (tar de Windows) : installation vérifiée, seuls ffmpeg.exe et les DLL gardés, refus d'une archive altérée, aucun
// téléchargement quand l'outil est déjà là ni quand on ne fait que réduire une vidéo.

import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import * as crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { ffmpegFrames, ffmpegRefusal, ffmpegShrinkArgs, FFMPEG_DOWNLOAD_PREFIX, FFMPEG_LATEST_URL, parseFfmpegRelease } from '../ffmpeg';
import { setLanguage } from '../i18n';

setLanguage('fr');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'cp-ffmpeg-'));
const sha = (data: Buffer | string) => crypto.createHash('sha256').update(data).digest('hex');
const NAME = 'ffmpeg-n9.1-latest-win64-lgpl-shared-9.1.zip';
const APP_DIST = path.join(__dirname, '..', '..', '..', '..', 'app', 'dist');

/** Réponse de l'API réduite à ce que lit Cyber Pinball : plusieurs variantes, dont la GPL et des versions plus anciennes. */
function apiRelease(zip: Buffer) {
  const asset = (name: string, size = 10, digest?: string) => ({ name, size, browser_download_url: `${FFMPEG_DOWNLOAD_PREFIX}${name}`, ...(digest ? { digest } : {}) });
  return {
    tag_name: 'latest',
    assets: [
      asset('ffmpeg-n9.1-latest-win64-gpl-shared-9.1.zip'),
      asset('ffmpeg-n8.1-latest-win64-lgpl-shared-8.1.zip'),
      asset('ffmpeg-n9.1-latest-win64-lgpl-9.1.zip', 170_000_000),
      asset(NAME, zip.length, `sha256:${sha(zip)}`),
      asset('ffmpeg-master-latest-win64-lgpl-shared.zip'),
      asset('checksums.sha256', 5000),
    ],
  };
}
const sumsText = (zip: Buffer) => `${'0'.repeat(64)}  ffmpeg-n8.1-latest-win64-lgpl-shared-8.1.zip\n${sha(zip)} *${NAME}\n`;

/** Une archive zip faite comme celle de BtbN : un dossier racine, bin\ (ffmpeg, DLL, ffplay), doc\, LICENSE.txt. */
function makeZip(): Buffer {
  const work = tmp();
  const root = path.join(work, 'ffmpeg-n9.1-latest-win64-lgpl-shared-9.1');
  fs.mkdirSync(path.join(root, 'bin'), { recursive: true });
  fs.mkdirSync(path.join(root, 'doc'));
  for (const f of ['ffmpeg.exe', 'avcodec-63.dll', 'avutil-61.dll', 'ffplay.exe', 'ffprobe.exe']) fs.writeFileSync(path.join(root, 'bin', f), `faux ${f}`);
  fs.writeFileSync(path.join(root, 'doc', 'faq.html'), '<html>');
  fs.writeFileSync(path.join(root, 'LICENSE.txt'), 'LGPL');
  const zip = path.join(work, 'archive.zip');
  execFileSync(path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe'), ['-a', '-cf', zip, '-C', work, path.basename(root)], { windowsHide: true });
  const data = fs.readFileSync(zip);
  fs.rmSync(work, { recursive: true, force: true });
  return data;
}

test('compilation : la plus récente version stable de la variante LGPL partagée, jamais la GPL', () => {
  const zip = Buffer.from('zip');
  const release = parseFfmpegRelease(apiRelease(zip))!;
  assert.equal(release.version, '9.1');
  assert.equal(release.asset, NAME);
  assert.equal(release.sha256, sha(zip));
  assert.equal(release.url, `${FFMPEG_DOWNLOAD_PREFIX}${NAME}`);
  assert.equal(release.sumsUrl, `${FFMPEG_DOWNLOAD_PREFIX}checksums.sha256`);
  assert.match(FFMPEG_LATEST_URL, /BtbN\/FFmpeg-Builds/);
  // Une adresse qui n'est pas celle du dépôt officiel, ou pas de checksums.sha256 : refus.
  const elsewhere = apiRelease(zip);
  elsewhere.assets = elsewhere.assets.filter((a) => a.name === NAME || a.name === 'checksums.sha256');
  elsewhere.assets[0]!.browser_download_url = `https://exemple.test/${NAME}`;
  assert.equal(parseFfmpegRelease(elsewhere), undefined);
  assert.equal(parseFfmpegRelease({ assets: apiRelease(zip).assets.filter((a) => a.name !== 'checksums.sha256') }), undefined);
  assert.equal(parseFfmpegRelease({ assets: [{ name: 'ffmpeg-n9.1-latest-win64-gpl-9.1.zip', browser_download_url: `${FFMPEG_DOWNLOAD_PREFIX}x` }] }), undefined);
  assert.equal(parseFfmpegRelease(undefined), undefined);
});

test('empreintes : checksums.sha256 et GitHub doivent s’accorder avec l’archive reçue', () => {
  const zip = Buffer.from('zip');
  const release = parseFfmpegRelease(apiRelease(zip))!;
  assert.equal(ffmpegRefusal(sha(zip), release, sumsText(zip)), undefined);
  assert.match(ffmpegRefusal(sha('autre'), release, sumsText(zip))!, /différente de checksums\.sha256/);
  assert.match(ffmpegRefusal(sha(zip), { ...release, sha256: 'a'.repeat(64) }, sumsText(zip))!, /annoncée par GitHub/);
  assert.match(ffmpegRefusal(sha(zip), release, undefined)!, /absente de checksums\.sha256/, 'sans somme de contrôle, pas d’installation');
});

test('arguments : vidéo seule à la taille du DMD, conteneur imposé, progression lisible', () => {
  const args = ffmpegShrinkArgs('in.wmv', 'out.tmp', 128, 32);
  assert.deepEqual(args.slice(args.indexOf('-i'), args.indexOf('-i') + 2), ['-i', 'in.wmv']);
  assert.ok(args.includes('-an') && args.includes('-nostdin') && args.includes('-y'));
  assert.match(args[args.indexOf('-vf') + 1]!, /^scale=128:32:flags=area,fps=30,/);
  assert.equal(args[args.indexOf('-c:v') + 1], 'libvpx');
  assert.deepEqual(args.slice(-3), ['-f', 'webm', 'out.tmp'], 'le fichier de travail n’a pas de bonne extension : le conteneur est imposé');
  const wmv2 = ffmpegShrinkArgs('in.avi', 'out.tmp', 128, 32, 'wmv2');
  assert.equal(wmv2[wmv2.indexOf('-c:v') + 1], 'wmv2');
  assert.deepEqual(wmv2.slice(-3), ['-f', 'asf', 'out.tmp']);
  assert.equal(ffmpegFrames('frame=12\nprogress=continue\nframe=87\nprogress=end\n'), 87);
  assert.equal(ffmpegFrames(''), 0);
});

interface Tool {
  installed(): boolean;
  ready(): string | undefined;
  install(progress?: (p: { phase: string; received: number }) => void, signal?: AbortSignal): Promise<string>;
  shrinkVideo(file: string, out: string): Promise<{ frames: number; bytes: number }>;
}

function toolWith(root: string, zip: Buffer, sums = sumsText(zip)) {
  const { createFfmpeg } = require(path.join(APP_DIST, 'ffmpeg-tool.js')) as { createFfmpeg(opts: object): Tool };
  const calls: string[] = [];
  const answers = new Map<string, () => Response>([
    [FFMPEG_LATEST_URL, () => Response.json(apiRelease(zip))],
    [`${FFMPEG_DOWNLOAD_PREFIX}checksums.sha256`, () => new Response(sums)],
    [`${FFMPEG_DOWNLOAD_PREFIX}${NAME}`, () => new Response(zip, { headers: { 'content-length': String(zip.length) } })],
  ]);
  const fetch = async (url: string) => {
    calls.push(url);
    const answer = answers.get(url);
    if (!answer) throw new Error('réseau injoignable');
    return answer();
  };
  return { tool: createFfmpeg({ root: () => root, fetch }), calls };
}

test('outil : installé à la demande et vérifié, seuls ffmpeg.exe et les DLL gardés, jamais retéléchargé', async () => {
  const root = tmp();
  const zip = makeZip();
  const { tool, calls } = toolWith(root, zip);
  assert.equal(tool.installed(), false);
  const steps: string[] = [];
  const exe = await tool.install((p) => steps.push(p.phase));
  const dir = path.join(root, 'tools', 'ffmpeg');
  assert.equal(exe, path.join(dir, 'ffmpeg.exe'));
  assert.deepEqual(fs.readdirSync(dir).sort(), ['LICENSE.txt', 'avcodec-63.dll', 'avutil-61.dll', 'ffmpeg.exe', 'version.json']);
  assert.ok(steps.includes('download') && steps.includes('extract'));
  const state = JSON.parse(fs.readFileSync(path.join(dir, 'version.json'), 'utf8'));
  assert.equal(state.version, '9.1');
  assert.equal(state.sha256, sha(zip));
  assert.equal(tool.installed(), true);
  const before = calls.length;
  await tool.install();
  assert.equal(calls.length, before, 'déjà là : aucune requête');
  fs.rmSync(root, { recursive: true, force: true });
});

test('outil : une archive altérée est refusée et supprimée, rien d’installé', async () => {
  const root = tmp();
  const zip = makeZip();
  const { tool } = toolWith(root, zip, `${sha('autre chose')} *${NAME}\n`);
  await assert.rejects(tool.install(), /ffmpeg refusé : empreinte SHA-256 différente de checksums\.sha256/);
  const dir = path.join(root, 'tools', 'ffmpeg');
  assert.deepEqual(fs.readdirSync(dir), [], 'ni archive, ni exécutable');
  assert.equal(tool.installed(), false);
  fs.rmSync(root, { recursive: true, force: true });
});

test('réduction sans ffmpeg : refusée, sans rien télécharger ; un ffmpeg qui échoue dit pourquoi', async () => {
  const root = tmp();
  const { tool, calls } = toolWith(root, Buffer.from('zip'));
  await assert.rejects(tool.shrinkVideo('a.wmv', path.join(root, 'a.tmp')), /ffmpeg n’est pas installé/);
  assert.deepEqual(calls, [], 'réduire une vidéo ne télécharge jamais ffmpeg');
  // Un « ffmpeg » qui refuse ces arguments (Node, ici) : l'erreur remonte, aucun fichier de sortie.
  const { createFfmpeg } = require(path.join(APP_DIST, 'ffmpeg-tool.js')) as { createFfmpeg(opts: object): Tool };
  const broken = createFfmpeg({ root: () => root, override: () => process.execPath });
  await assert.rejects(broken.shrinkVideo('a.wmv', path.join(root, 'a.tmp')));
  assert.ok(!fs.existsSync(path.join(root, 'a.tmp')));
  fs.rmSync(root, { recursive: true, force: true });
});

test('lancement : ffmpeg ne se télécharge que par le bouton du constat, jamais avant une partie', () => {
  const repo = path.join(__dirname, '..', '..', '..', '..');
  const read = (f: string) => fs.readFileSync(path.join(repo, 'app', 'src', f), 'utf8');
  assert.ok(!/ffmpeg[\w.]*\.install\(/.test(read('dmd-video-shrink.ts')) && !/ffmpegTool\.install\(/.test(read('frontend.ts')), 'ni la réduction ni le front-end n’installent ffmpeg');
  assert.match(read('dmd-videos-repair.ts'), /host\.ffmpeg\.install\(/);
  assert.match(read('frontend.ts'), /\.\.\.\(ffmpegTool\.installed\(\) \? \{ ffmpeg: ffmpegTool \} : \{\}\)/);
});
