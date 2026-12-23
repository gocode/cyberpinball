// Le paquet de l'application (build\app, puis release\CyberPinball-application.zip) : ce qui doit y
// être, et une seule fabrication à la fois.
//
// Le 13/11/2026, la préversion 0.1.13-essai.1 est partie sans son code (6,2 Mio au lieu de 17,8) :
// deux fabrications lancées dans le même dossier par deux sessions, la seconde a vidé build\ (début
// de scripts/fabriquer.mjs) pendant que la première le remplissait. Les bornes l'ont refusée
// (packages/core/src/update.ts, unpackAppPackage), mais rien ne l'avait arrêtée avant GitHub.
// Désormais : fabriquer.mjs prend un verrou, vérifie build\app avant d'en faire le paquet, et
// publier.mjs relit le paquet avant de l'envoyer.

import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';

/** Fichiers sans lesquels l'application ne démarre pas, ou ne se met plus à jour. */
export const VITAL_FILES = ['package.json', 'dist/main.js', 'dist/preload.js', 'dist/maj-legere.js', 'dist/veilleur.js', 'renderer/frontend.html', 'renderer/screen.html', 'components.json'];

/**
 * Composants natifs d'une application publiée. Une fabrication sans les outils C++ s'en passe (contributeur), une
 * publication jamais : les essais 0.2.7-essai.109 à 113 (14/12/2026) sont partis sans le VPX corrigé, dont la
 * compilation avait échoué, et chaque borne a remis le VPX officiel à la place, avec les défauts qu'il corrige.
 */
export const PUBLISHED_NATIVE = [
  'natif/vpx-corrige/VPinballX_BGFX64.exe',
  'natif/vpx-corrige/plugins/pup/plugin-pup64.dll',
  'natif/vpx-corrige/plugins/dof/dof64.dll',
  'natif/vpx-corrige/plugins/dmdutil/plugin-dmdutil64.dll',
  'natif/vpx-corrige/plugins/b2s/plugin-b2s64.dll',
  'natif/vpx-corrige/plugins/inspector/plugin-inspector64.dll',
  'natif/vpx-corrige/plugins/pinmame/plugin-pinmame64.dll',
  'natif/vpx-corrige/plugins/pinmame/pinmame64.dll',
  'natif/cyberpinball-casque.exe',
  'natif/cyberpinball-sonde-ovr.exe',
  'natif/couche-repere/XR_APILAYER_CYBERPINBALL_repere.dll',
  'natif/unspike/unspike-vpxtool.exe',
  'natif/fp-son/fmod.dll',
  'natif/vision3d/plugin-vision3d64.dll',
  'natif/cyberpinball/plugin-cyberpinball64.dll',
  'natif/cyberpinball-dmd/plugin-cyberpinballdmd64.dll',
  'natif/cyberpinball-pac/plugin-cyberpinballpac64.dll',
  'natif/cyberpinball-pac/pin2color64.dll',
  'natif/dmdserver/cyberpinball-dmdserver.exe',
  'natif/cyberpup/cyberpup.exe',
];

/** Tout ce qu'un paquet publié doit avoir (publier.mjs). */
export const PUBLISHED_FILES = [...VITAL_FILES, ...PUBLISHED_NATIVE];

/** Fabrication lancée par publier.mjs (il tient le verrou et donne son processus) : rien ne peut manquer. */
export const forPublication = () => Boolean(Number(process.env.CYBERPINBALL_FABRICATION_PARENT));

/**
 * Scripts de app/dist regroupés chacun dans son propre fichier (fabriquer.mjs) : ceux qu'un
 * processus charge par leur nom, path.join(__dirname, '<nom>.js'), à côté de main.js. Les préchargés
 * des fenêtres, la mise à jour légère, le veilleur de la relance par Start, l'enregistreur de la
 * musique des ROM, le runtime Visual C++, la sonde du PIN2DMD, le serveur des morceaux du Juke-box,
 * la sonde du pilote NVIDIA (lunettes 3D Vision), le relais DOF des tables originales. Le 19/11/2026, ce dernier manquait à la liste : il plantait dans l'application installée, et le
 * Juke-box retombait sur la lecture qui coupe (scripts/paquet-application.test.mjs le garde).
 */
export const SEPARATE_SCRIPTS = ['maj-legere.js', 'veilleur.js', 'enregistreur-rom.js', 'runtime-vc.js', 'sonde-pin2dmd.js', 'jukebox-media-worker.js', 'sonde-nvidia-3dvision.js', 'relais-dof.js', 'table-survey-worker.js', 'external-field-worker.js', 'install-plan-worker.js', 'script-print-worker.js', 'zen-relay-worker.js'];

export function builtApart(name) {
  return /preload\.js$/.test(name) || SEPARATE_SCRIPTS.includes(name);
}

/** Ce qui manque dans le dossier de l'application (build\app) ; vide : complet. */
export function stageProblems(stage, files = VITAL_FILES) {
  return files.filter((f) => !fs.existsSync(path.join(stage, ...f.split('/'))));
}

/** tar.exe de Windows (bsdtar) : il lit et écrit les zip. */
export function windowsTar() {
  return path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe');
}

/** Ce qui manque dans le paquet (zip) ; une erreur de lecture est rendue comme un manque. */
export function zipProblems(zip, tar = windowsTar(), files = VITAL_FILES) {
  const run = spawnSync(tar, ['-t', '-f', zip], { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 });
  if (run.status !== 0) return [`paquet illisible (${(run.error?.message ?? run.stderr ?? '').trim() || `tar ${run.status}`})`];
  const entries = new Set(run.stdout.split(/\r?\n/).map((l) => l.replace(/\\/g, '/').replace(/^\.\//, '')));
  return files.filter((f) => !entries.has(f));
}

function alive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    // EPERM : le processus existe, il appartient à un autre compte.
    return error.code === 'EPERM';
  }
}

/**
 * Verrou de fabrication (release\.fabrication.lock) : une seconde fabrication dans le même dossier
 * est refusée tant que la première tourne. Un verrou laissé par un processus disparu est repris.
 * Rend la fonction qui le libère (appelée aussi à la sortie du processus).
 */
export function lockBuild(releaseDir, pid = process.pid) {
  fs.mkdirSync(releaseDir, { recursive: true });
  const file = path.join(releaseDir, '.fabrication.lock');
  // Fabrication lancée par publier.mjs, qui tient déjà le verrou pour toute la publication.
  const parent = Number(process.env.CYBERPINBALL_FABRICATION_PARENT);
  if (parent) {
    try {
      if (JSON.parse(fs.readFileSync(file, 'utf8')).pid === parent) return () => undefined;
    } catch {
      // Pas de verrou du parent : on le prend comme d'habitude.
    }
  }
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      fs.writeFileSync(file, JSON.stringify({ pid, since: new Date().toISOString() }), { flag: 'wx' });
      const release = () => {
        try {
          const held = JSON.parse(fs.readFileSync(file, 'utf8'));
          if (held.pid === pid) fs.rmSync(file, { force: true });
        } catch {
          // Déjà libéré.
        }
      };
      process.once('exit', release);
      return release;
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      let held;
      try {
        held = JSON.parse(fs.readFileSync(file, 'utf8'));
      } catch {
        held = undefined;
      }
      if (held && alive(held.pid)) {
        throw new Error(`une autre fabrication tourne dans ce dossier (processus ${held.pid}, depuis ${held.since}) : attendez sa fin, puis relancez.`);
      }
      // Verrou d'un processus disparu (ou illisible) : repris.
      fs.rmSync(file, { force: true });
    }
  }
  throw new Error('verrou de fabrication impossible à prendre.');
}
