// Publie une version de Cyber Pinball : les bornes la trouvent par « Mise à jour de
// Cyber Pinball » (menu système, packages/core/src/update.ts).
//   node scripts/publier.mjs --rapide --essai -> le cas courant, après une fusion : préversion d'essai
//                                            suivante, numéro pris après la plus haute étiquette de
//                                            GitHub (dépôt public et dépôt du canal d'essai), nouveautés
//                                            de changements/ rassemblées dans les CHANGELOG, commit
//                                            « Version … » fait ici, puis publication
//   ... --liberer (lancé par le train, avec un canal IPC) -> une fois le flux signé, le dossier principal
//                                            est rendu au train, qui accepte d'abord le commit figé ;
//                                            l'envoi sur GitHub part de copies des fichiers
//   npm run publier -- --suivante <correctif|mineure|majeure|essai> -> de même, pour une autre sorte de version
//                                            (version finale : manuels révisés d'abord, scripts/manuels-a-reviser.mjs)
//   npm run publier                       -> release GitHub v<version> de package.json
//   npm run publier -- --brouillon        -> release laissée en brouillon (invisible des bornes)
//   npm run publier -- --sans-fabrication -> reprend release\ tel qu'il est
//   npm run publier -- --notes <fichier>  -> nouveautés, « ## Français » puis « ## English » (sinon :
//                                            section « ## <version> » de CHANGELOG.md et de CHANGELOG.en.md) ;
//                                            la page de release commence par l'anglais (scripts/page-release.mjs)
//   npm run publier -- --rapide           -> sans refaire les installeurs (une à deux minutes) : le
//                                            paquet léger seul, le flux désignant les installeurs
//                                            de la dernière publication complète
//   npm run publier -- --prive [--depot <proprietaire/nom>] -> préversion d'essai dans le dépôt privé du
//                                            canal d'essai (sinon : celui de %USERPROFILE%\.cyberpinball\canal-essai.json) :
//                                            seules les bornes qui ont ce canal la voient ; le code n'est pas
//                                            envoyé sur le dépôt public (il le sera avec la publication publique suivante)
//   npm run publier -- --local <dossier> --url <adresse> -> flux, installeur et paquet léger dans
//                                            un dossier servi à cette adresse, sans GitHub (essais ;
//                                            --leger : sans fabriquer la version complète ;
//                                            --rapide demande --reference <flux publié>).
//                                            Version d'essai de borne : <version de la branche>.<n>, n tiré du
//                                            compteur partagé (scripts/numero-essai.mjs) ; flux marqué « essai »
//                                            et paquet marqué (cyberpinball.essai), que seul --local pose.
//                                            --au-dessus-de <version> : <version>.<n>, pour une borne dont
//                                            l'application date d'avant ce mécanisme (elle n'installe qu'une
//                                            version plus haute ; première pose seulement)
//
// Étapes : contrôle de publication (scripts/audit-publication.mjs), fabrication des deux
// installeurs et du paquet léger (CyberPinball-application.zip), flux cyberpinball-maj.json
// signé par la clé de publication (scripts/cle-publication.mjs), puis release GitHub avec ces
// quatre fichiers, posée sur l'instantané du code envoyé sur main (scripts/envoyer-github.mjs).
// Une version avec préversion (0.2.0-essai.1) est publiée en « pre-release » : GitHub ne la
// donne pas pour « latest », seules les bornes qui acceptent les préversions la voient.
//
// Version finale : elle porte toujours ses deux installeurs, que donnent les liens de
// téléchargement direct en tête des README (releases/latest/download/…, scripts/telechargement-direct.mjs) :
// --rapide et --leger sont refusés pour elle, et ces liens sont vérifiés une fois la version publiée.
// Vient ensuite l'étape propre au poste qui publie, s'il en a une (scripts/apres-finale.mjs).
//
// Essai privé (--prive) : préversion seulement. Le dépôt privé doit déjà avoir un commit (un
// README suffit) : ses releases y sont toutes posées. Le jeton de publication doit pouvoir écrire
// dans ce dépôt (« Contents » en lecture et écriture). Les bornes le lisent avec un autre jeton,
// en lecture seule (packages/core/src/update.ts, « Source des mises à jour »).
//
// Publication rapide : refusée si le socle (Electron, exécutable : scripts/fabriquer.mjs) n'est
// plus celui du dernier flux publié, puisque les bornes ne pourraient pas prendre le paquet léger.
//
// Jeton GitHub : voir scripts/jeton-github.mjs (%USERPROFILE%\.cyberpinball\jeton-github.txt, ou
// CYBERPINBALL_GITHUB_TOKEN). Jamais dans le dépôt ni sur la ligne de commande.

import { execFileSync, spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import { createRequire } from 'node:module';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runAfterFinal } from './apres-finale.mjs';
import { auditRepository } from './audit-publication.mjs';
import { releaseNoteProblems } from './termes-internes.mjs';
import { outilsWindowsEnTete } from './chemin-windows.mjs';
import { localDate } from './date-locale.mjs';
import { loadPrivateKey } from './cle-publication.mjs';
import { lockBuild, PUBLISHED_FILES, windowsTar, zipProblems } from './paquet-application.mjs';
import { prochainNumeroEssai, versionEssai } from './numero-essai.mjs';
import { describeRepository } from './decrire-github.mjs';
import { githubToken, missingTokenMessage } from './jeton-github.mjs';
import { snapshotAndPush } from './envoyer-github.mjs';
import { compileOnce } from './compilation-faite.mjs';
import { frozenProblem } from './publication-figee.mjs';
import { LISTE_EN_RETARD, seulRetardDeListe } from './sortie-publier.mjs';
import { DIRECT_DOWNLOADS, directDownloadProblems } from './telechargement-direct.mjs';
import { toReview } from './manuels-a-reviser.mjs';
import { releaseBody } from './page-release.mjs';
import { signatureConfigured } from './signature.mjs';
import { bulletPoints, fragmentNotes } from './traductions.mjs';
import { FRAGMENTS_DIR, NEWS_FILE, REVISED_FILE, applyVersion, foldFragments, nextVersion, notesVersion, renameVersionNotes, sectionToRename } from './version-suivante.mjs';

outilsWindowsEnTete();
const require = createRequire(import.meta.url);
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const release = path.join(repo, 'release');
const pkg = JSON.parse(fs.readFileSync(path.join(repo, 'package.json'), 'utf8'));
let version = pkg.version;
const argv = process.argv.slice(2);
const option = (name) => {
  const at = argv.indexOf(name);
  return at >= 0 ? argv[at + 1] : undefined;
};
const local = option('--local');
const rapid = argv.includes('--rapide');
// Version d'essai de borne : jamais un numéro posé à la main.
if (process.env.CYBERPINBALL_VERSION_ESSAI) fail('CYBERPINBALL_VERSION_ESSAI n\'existe plus pour publier : --local donne lui-même le numéro d\'essai (<version de la branche>.<n>).');
if (!local && (process.env.CYBERPINBALL_PAQUET_ESSAI || option('--au-dessus-de'))) fail('Le marquage « essai » (paquet et flux) est réservé à --local : jamais sur GitHub.');
if (local && argv.includes('--sans-fabrication')) fail('--sans-fabrication ne va pas avec --local : chaque essai a son numéro et son paquet marqué.');
// Numéro posé par la publication : sorte de la version suivante (--essai, ou --suivante <sorte>).
const bump = argv.includes('--essai') ? 'essai' : option('--suivante');

function step(text) {
  console.log(`\n> ${text}`);
}
function fail(message) {
  console.error(`\nPublication arrêtée : ${message}`);
  process.exit(1);
}

// Manuels : révisés d'un bloc avant chaque version finale, jamais pendant les préversions
// (scripts/manuels-a-reviser.mjs). Une version finale part avec des manuels à jour, sauf
// --manuels-non-revises, demandé expressément.
if (bump && bump !== 'essai' && !argv.includes('--manuels-non-revises')) {
  const { section, remaining } = toReview(repo);
  if (remaining.length) {
    fail(`${remaining.length} nouveauté(s)${section ? ` de la ${section}` : ''} ne sont pas encore dans les manuels :\n  - ${remaining.join('\n  - ')}\nRévisez docs/manuel/, docs/manual/ et les tests manuels (FR et EN), puis node scripts/manuels-a-reviser.mjs --fait et commit. Pour publier sans : --manuels-non-revises.`);
  }
}

// Le verrou de fabrication (scripts/paquet-application.mjs), pris avant toute écriture et tenu
// jusqu'à la fin : une seconde publication lancée dans ce dossier s'arrête ici, sans compiler, sans
// lire les étiquettes, sans toucher à package.json, aux CHANGELOG, à changements/ ni faire de commit
// (le 17/11/2026, deux publications simultanées ont fait chacune un commit « Version 0.1.14-essai.35 »,
// la seconde n'étant arrêtée qu'à la fabrication). Il protège aussi release\ entre la fabrication et
// l'envoi. Un verrou laissé par un processus disparu est repris.
let releaseBuild;
try {
  releaseBuild = lockBuild(release);
} catch (error) {
  fail(error.message);
}

step('Compilation TypeScript');
// Déjà faite sur ces sources par les contrôles du train : pas refaite (compilation-faite.mjs).
try {
  compileOnce(repo);
} catch (error) {
  fail(error.message);
}
const update = require(path.join(repo, 'packages', 'core', 'dist', 'update.js'));
const journal = require(path.join(repo, 'packages', 'core', 'dist', 'changelog.js'));
const repository = /github\.com\/([^/]+\/[^/.]+)/.exec(pkg.repository?.url ?? '')?.[1];
if (repository !== update.UPDATE_REPOSITORY) fail(`le dépôt de package.json (${repository}) n'est pas celui que lisent les bornes (${update.UPDATE_REPOSITORY}).`);
const privateKey = loadPrivateKey();
// Essai privé : le dépôt du canal d'essai, au lieu du dépôt public.
const privateRepo = argv.includes('--prive') ? (option('--depot') ?? update.loadPrivateChannel()?.repository) : undefined;
const target = privateRepo ?? repository;
const found = githubToken();
const token = found?.token;
const git = (args) => execFileSync('git', args, { cwd: repo, encoding: 'utf8' });

/** Versions déjà publiées d'un dépôt GitHub : ses étiquettes v<version>. */
async function publishedVersions(name, auth) {
  const response = await fetch(`https://api.github.com/repos/${name}/git/matching-refs/tags/v`, {
    headers: { accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', ...(auth && { authorization: `Bearer ${auth}` }) },
  });
  if (!response.ok) throw new Error(`étiquettes de github.com/${name} illisibles (HTTP ${response.status})`);
  return (await response.json()).map((r) => r.ref.replace(/^refs\/tags\/v/, '')).filter((v) => update.isVersion(v));
}

// Numéro posé ici, jamais dans une branche : la plus haute étiquette des deux dépôts (une seule
// numérotation pour le public et le canal d'essai), la version suivante, les nouveautés en attente
// rassemblées dans les CHANGELOG, et le commit « Version … ».
if (bump) {
  step('Numéro de version, d’après les étiquettes de GitHub');
  if (local) fail('--essai et --suivante ne vont pas avec --local : le numéro vient des étiquettes de GitHub.');
  if (process.env.CYBERPINBALL_VERSION_ESSAI) fail('--essai et --suivante ne vont pas avec CYBERPINBALL_VERSION_ESSAI.');
  if (option('--commit')) fail('--essai et --suivante ne vont pas avec --commit : le commit de version est fait ici.');
  if (!['correctif', 'mineure', 'majeure', 'essai'].includes(bump)) fail(`--suivante ${bump ?? ''} : correctif, mineure, majeure ou essai.`);
  if (!token) fail(missingTokenMessage());
  if (git(['status', '--porcelain', '--untracked-files=no']).trim()) fail('des modifications ne sont pas enregistrées (git status) : la version publiée doit correspondre à un commit.');
  try {
    git(['rev-parse', '-q', '--verify', 'MERGE_HEAD']);
    fail('une fusion est en cours (MERGE_HEAD) : terminez-la d’abord.');
  } catch (error) {
    if (error?.status === undefined) throw error;
  }
  const published = await publishedVersions(repository, token).catch((error) => fail(error.message));
  const channel = update.loadPrivateChannel();
  const secret = privateRepo ?? channel?.repository;
  if (secret) {
    // Le jeton de publication, sinon celui du canal d'essai (lecture seule) : la numérotation est commune aux deux dépôts.
    let tags;
    try {
      tags = await publishedVersions(secret, token);
    } catch {
      tags = await publishedVersions(secret, channel?.token).catch((error) => fail(`${error.message} : la numérotation est commune au dépôt public et au canal d'essai.`));
    }
    published.push(...tags);
  }
  const latest = [...published].sort((a, b) => update.compareAppVersions(a, b)).at(-1) ?? pkg.version;
  let next = nextVersion(latest, bump);
  // Une publication interrompue a pu poser un numéro plus haut sans le publier : il est repris.
  if (!published.includes(pkg.version) && update.compareAppVersions(pkg.version, next) > 0) next = pkg.version;
  console.log(`Dernière version publiée : ${latest}${secret ? ` (dépôt public et canal d'essai)` : ''}. Version de cette publication : ${next}.`);
  // Version finale d'un autre numéro que la préversion (0.2.7-essai.158 -> mineure 0.3.0) : les nouveautés
  // des préversions (## 0.2.7, lignes de news.ts, relevé des manuels) passent sous le nouveau numéro.
  let renamedNews = 0;
  const renameFrom = bump === 'essai' ? undefined : sectionToRename(latest, next);
  if (renameFrom) {
    try {
      const renamed = renameVersionNotes(renameFrom, next);
      renamedNews = renamed.news;
      console.log(`Nouveautés de la ${renameFrom} passées sous « ## ${next} » : ${renamed.changelogs.join(', ') || 'aucun CHANGELOG à renommer (déjà fait)'} ; ${renamed.news} ligne(s) de packages/core/src/news.ts.`);
    } catch (error) {
      fail(error.message);
    }
  }
  if (next !== pkg.version) applyVersion(next);
  const folded = foldFragments(next);
  if (folded.files.length) console.log(`Nouveautés rassemblées sous « ## ${notesVersion(next)} » : ${folded.fr} point(s), de ${folded.files.join(', ')}.`);
  const versionFiles = ['package.json', 'package-lock.json', 'CHANGELOG.md', 'CHANGELOG.en.md', NEWS_FILE, REVISED_FILE, FRAGMENTS_DIR];
  if (git(['status', '--porcelain', '--', ...versionFiles]).trim()) {
    git(['add', '-A', '--', ...versionFiles]);
    git(['commit', '-q', '-m', `Version ${next}`]);
    console.log(`Commit « Version ${next} » : ${git(['rev-parse', '--short', 'HEAD']).trim()}.`);
  }
  // news.ts a changé : les nouveautés compilées (dist/news.js) doivent suivre avant leur lecture plus bas.
  if (renamedNews) {
    try {
      compileOnce(repo);
    } catch (error) {
      fail(error.message);
    }
  }
  version = next;
}
if (local) {
  // Numéro d'essai : jamais une préversion, jamais publié ; le compteur est commun à toutes les sessions.
  try {
    version = versionEssai(option('--au-dessus-de') ?? pkg.version, await prochainNumeroEssai());
  } catch (error) {
    fail(error.message);
  }
  console.log(`Version d'essai de borne : ${version}.`);
}
if (!update.isVersion(version)) fail(`version illisible : ${version}`);
// Le commit que cette publication porte (scripts/publication-figee.mjs) : le commit « Version … »,
// sinon HEAD au départ. L'instantané envoyé sur GitHub est le sien, jamais HEAD au moment de l'envoi.
const frozen = git(['rev-parse', 'HEAD']).trim();
const prerelease = version.includes('-');
// Les liens directs des README donnent la dernière version finale : elle doit porter ses installeurs.
if (!prerelease && !local && (rapid || argv.includes('--leger'))) {
  fail(`${version} est une version finale ; elle doit porter ses deux installeurs (${DIRECT_DOWNLOADS.join(', ')}), que donnent les liens de téléchargement direct des README. Publiez-la sans --rapide ni --leger, ou en préversion (--essai).`);
}
// Les préversions partent avant la suite lente (le train la passe après) : une version finale exige qu'elle soit verte.
if (!prerelease && !local) {
  const { finaleBloquee } = await import('./publication-groupee.mjs');
  const raison = finaleBloquee();
  if (raison) fail(`${version} est une version finale : ${raison}`);
}
if (argv.includes('--prive')) {
  if (!privateRepo || !/^[\w.-]+\/[\w.-]+$/.test(privateRepo)) fail(`--prive : dépôt du canal d'essai inconnu. Passez --depot <proprietaire/nom>, ou écrivez-le dans ${update.privateChannelFile()} ({ "depot": "proprietaire/nom", "jeton": "…" }).`);
  if (!prerelease) fail(`${version} est une version finale : un essai privé est une préversion (--essai).`);
  if (local) fail('--prive et --local ne vont pas ensemble.');
}
// Exécutables non signés : des antivirus les prennent pour des chevaux de Troie (Kaspersky, 19/11/2026).
// Rappel à chaque publication tant qu'aucun certificat n'est configuré (scripts/signature.mjs).
if (!signatureConfigured()) {
  console.log(`Signature : aucun certificat configuré, les exécutables de la ${version} partent non signés et des antivirus peuvent les bloquer (scripts/signature.mjs).`);
}

// Nouveautés du front-end (packages/core/src/news.ts, Menu système > Nouveautés) : choisies à la main,
// jamais remplies d'office. À chaque publication, un rappel : ce qu'elles disent de cette version, la
// dernière ligne, et la question (les niveaux sont sortis en préversion sans leur ligne, 17/11/2026 :
// le rappel ne venait qu'aux versions finales). À une version finale, ses lignes sont datées du jour.
{
  const news = require(path.join(repo, 'packages', 'core', 'dist', 'news.js'));
  const base = version.replace(/-.*$/, '');
  const own = news.NEWS.filter((n) => n.version === base);
  if (!prerelease) {
    const today = localDate();
    for (const n of own) if (n.date !== today) console.log(`Nouveautés : « ${n.title} » (${base}) est datée du ${n.date} ; sa date est celle de la sortie (${today}), dans packages/core/src/news.ts.`);
  }
  const latest = news.NEWS[0];
  const listed = own.length ? `${own.length} pour la ${base} (${own.map((n) => n.title).join(', ')})` : `aucune pour la ${base}`;
  console.log(`Nouveautés du front-end : ${listed} ; dernière ligne le ${latest.date} (« ${latest.title} »). Une fonction de cette publication mérite-t-elle une ligne ? Rien n'est ajouté d'office (packages/core/src/news.ts), et chaque ligne vient avec son image (écran de la fonction ou illustration).`);
}

step('Contrôle de publication');
const audit = auditRepository();
if (audit.problems.length) fail(`le dépôt est public, à retirer d'abord :\n  ${audit.problems.join('\n  ')}`);
console.log(`${audit.files} fichiers suivis : rien de personnel ni de secret.`);

// GitHub : la release est posée sur l'instantané du commit local (scripts/envoyer-github.mjs :
// le dépôt public n'a pas l'historique détaillé), ou sur --commit, déjà sur GitHub.
const api = async (method, url, body, headers = {}) => {
  const response = await fetch(url.startsWith('https://') ? url : `https://api.github.com/repos/${target}${url}`, {
    method,
    headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', ...headers },
    body: body === undefined ? undefined : body instanceof Blob ? body : JSON.stringify(body),
  });
  const text = await response.text();
  // Une erreur 5xx de GitHub peut répondre autre chose que du JSON.
  let json;
  try { json = text ? JSON.parse(text) : undefined; } catch { json = { message: text.slice(0, 200) }; }
  return { status: response.status, json };
};
if (!local) {
  if (!token) fail(missingTokenMessage());
  console.log(`Jeton GitHub : ${found.source}.`);
  if (!option('--commit') && execFileSync('git', ['status', '--porcelain', '--untracked-files=no'], { cwd: repo, encoding: 'utf8' }).trim()) {
    fail('des modifications ne sont pas enregistrées (git status) : la version publiée doit correspondre à un commit.');
  }
  if (option('--commit')) {
    const remote = await api('GET', `/commits/${option('--commit')}`);
    if (remote.status !== 200) fail(`le commit ${option('--commit')} n'est pas sur github.com/${repository} (HTTP ${remote.status}).`);
  }
  const existing = await api('GET', `/releases/tags/v${version}`);
  if (existing.status === 200) fail(`la release v${version} existe déjà : changez la version de package.json.`);
  if (privateRepo) {
    // Une numérotation pour les deux dépôts : un essai privé ne reprend pas un numéro déjà publié.
    const pub = await api('GET', `https://api.github.com/repos/${repository}/releases/tags/v${version}`);
    if (pub.status === 200) fail(`la release v${version} existe déjà sur github.com/${repository} : changez la version de package.json.`);
    const info = await api('GET', '');
    if (info.status !== 200) fail(`dépôt privé ${privateRepo} illisible (HTTP ${info.status}) : créez-le, et donnez au jeton de publication l'accès « Contents » en lecture et écriture.`);
    if (!info.json.private) fail(`${privateRepo} est public : un essai privé doit aller dans un dépôt privé.`);
    const commits = await api('GET', '/commits?per_page=1');
    if (commits.status !== 200) fail(`le dépôt privé ${privateRepo} n'a aucun commit (HTTP ${commits.status}) : ajoutez-y un README depuis GitHub, ses releases y seront posées.`);
  }
}

// Le verrou, pris au début, est toujours tenu : fabriquer.mjs le reconnaît par CYBERPINBALL_FABRICATION_PARENT.
if (!argv.includes('--sans-fabrication')) {
  step(rapid ? 'Fabrication de l’application seule (sans electron-builder ni installeurs)' : 'Fabrication des installeurs');
  const args = [path.join(repo, 'scripts', 'fabriquer.mjs'), ...(rapid ? ['--application'] : ['--installeur', ...(argv.includes('--leger') ? ['--leger'] : [])])];
  const run = spawnSync(process.execPath, args, { cwd: repo, stdio: 'inherit', env: { ...process.env, CYBERPINBALL_FABRICATION_PARENT: String(process.pid), ...(local && { CYBERPINBALL_VERSION_ESSAI: version, CYBERPINBALL_PAQUET_ESSAI: '1' }) } });
  if (run.status !== 0) fail('la fabrication a échoué.');
  // Une fusion d'une autre session pendant la fabrication : les installeurs peuvent mêler deux états.
  const changed = frozenProblem(git, frozen);
  if (changed) fail(changed);
}
// L'application telle que fabriquée (build\app), dont le paquet léger est l'image exacte.
const appPkg = JSON.parse(fs.readFileSync(path.join(repo, 'build', 'app', 'package.json'), 'utf8'));
const built = rapid ? appPkg.version : JSON.parse(fs.readFileSync(path.join(release, 'win-unpacked', 'resources', 'app', 'package.json'), 'utf8')).version;
if (built !== version || appPkg.version !== version) fail(`release\\ contient la version ${built}, pas ${version} : relancez sans --sans-fabrication.`);
if (!local && appPkg.cyberpinball?.essai) fail('build\\app est marqué « essai » (cyberpinball.essai) : jamais publié sur GitHub ; relancez sans --sans-fabrication.');
if (local && appPkg.cyberpinball?.essai !== true) fail('build\\app n\'est pas marqué « essai » (cyberpinball.essai) : l\'application ne se protégerait pas d\'une mise à jour automatique pendant l\'essai.');
const socle = appPkg.cyberpinball?.socle;
if (!socle) fail('build\\app\\package.json n’a pas de socle (cyberpinball.socle) : relancez sans --sans-fabrication.');
const installer = path.join(release, update.UPDATE_INSTALLER_NAME);
const complete = path.join(release, 'CyberPinball-Setup-complet.exe');
const appPackage = path.join(release, update.UPDATE_APP_NAME);
if (!rapid && !fs.existsSync(installer)) fail(`${installer} manque.`);
if (!fs.existsSync(appPackage)) fail(`${appPackage} manque.`);
// Le paquet relu tel qu'il partira : sans son code, les bornes le refuseraient (0.1.13-essai.1) ; sans le VPX corrigé,
// elles remettraient le VPX officiel (0.2.7-essai.109 à 113).
const packageMissing = zipProblems(appPackage, windowsTar(), PUBLISHED_FILES);
if (packageMissing.length) fail(`${update.UPDATE_APP_NAME} incomplet, rien n'est publié : il manque ${packageMissing.join(', ')}. Relancez sans --sans-fabrication.`);

// Publication rapide : les installeurs sont ceux du dernier flux publié (préversions comprises
// pour une préversion), à condition que les bornes puissent prendre le paquet léger.
let reference;
if (rapid) {
  step('Installeurs de la dernière publication complète');
  if (privateRepo && !option('--reference')) {
    // Le plus récent des deux dépôts, lu comme une borne qui a ce canal d'essai.
    reference = (await update.checkForUpdate({ current: '0.0.0', prereleases: true, channel: { repository: privateRepo, token } }).catch((error) => fail(`flux publié illisible : ${error.message}`))).latest;
  } else {
    const source = option('--reference') ?? (local ? undefined : prerelease ? await update.prereleaseFeedUrl().catch((error) => fail(`liste des publications illisible : ${error.message}`)) : update.updateFeedUrl({}));
    if (!source) fail('--rapide avec --local demande --reference <fichier ou adresse du flux publié>.');
    // Lu comme une borne le lit : patient sur une connexion lente, réessayé sur une coupure (patientfetch.ts).
    reference = /^https?:\/\//.test(source)
      ? await update.readFeed(source, { publicKey: update.updatePublicKey({}) }).catch((error) => fail(`flux publié illisible : ${error.message} (${source})`))
      : update.openEnvelope(fs.readFileSync(source, 'utf8'), update.updatePublicKey({}));
  }
  const installs = reference.installer.version ?? reference.version;
  if (!reference.app) fail(`le flux publié (${reference.version}) n'a pas de paquet léger : faites d'abord une publication complète (sans --rapide).`);
  if (reference.app.socle !== socle) {
    fail(`le socle a changé (publié : ${reference.app.socle} ; fabriqué : ${socle}) : Electron ou l'exécutable ne sont plus les mêmes, les bornes ont besoin de l'installeur. Publication complète (sans --rapide).`);
  }
  if (!local && update.compareAppVersions(reference.version, version) >= 0) fail(`la version ${reference.version} est déjà publiée : changez la version de package.json.`);
  console.log(`Flux publié : ${reference.version}, socle identique. Installeurs repris : ceux de la ${installs}.`);
}

step('Nouveautés');
const notesFile = option('--notes');
// Une préversion d'essai (0.2.0-essai.1) n'annonce que ses nouveautés, rangées sous son titre dans la
// section de sa version finale (## 0.2.0) : core/changelog.ts.
const base = version.replace(/-.*$/, '');
const readText = (file) => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '');
const changelog = (file) => journal.publishedNotes(readText(file), version);
// --notes : même forme que changements/<branche>.md (« ## Français » puis « ## English »).
const notesText = notesFile ? fs.readFileSync(notesFile, 'utf8') : undefined;
const fromFile = notesText && (/^## English\s*$/m.test(notesText) ? fragmentNotes(notesText) : { fr: bulletPoints(notesText), en: [] });
let notes = fromFile ? fromFile.fr : changelog(path.join(repo, 'CHANGELOG.md'));
// Version anglaise : en tête de la release GitHub, et dans le flux pour les bornes réglées en anglais.
let notesEn = fromFile ? fromFile.en : changelog(path.join(repo, 'CHANGELOG.en.md'));
if (!notes.length && prerelease) {
  notes = [`Préversion d'essai de la ${base}.`];
  notesEn = [`Test pre-release of ${base}.`];
}
if (!notes.length && !local) fail(`aucune nouveauté pour ${version} : ajoutez une section « ## ${version} » à CHANGELOG.md (une ligne « - » par point), ou --notes <fichier>.`);
for (const n of notes) console.log(`  - ${n}`);
for (const n of notesEn) console.log(`  - (en) ${n}`);
// Le public de la page de release est d'abord anglophone : elle commence par l'anglais.
if (!local && notesEn.length !== notes.length) {
  fail(
    notesFile
      ? `${notesFile} : il faut « ## Français » puis « ## English », autant de points « - » dans chacune (${notes.length} en français, ${notesEn.length} en anglais).`
      : `${notes.length} nouveauté(s) en français, ${notesEn.length} en anglais (section « ## ${version} » de CHANGELOG.en.md) : la page de release commence par l'anglais.`,
  );
}
// Nouveautés des versions précédentes (les 20 dernières finales, et chaque essai de celle en cours) :
// une borne qui en a sauté les voit toutes.
const history = journal.publishedHistory(readText(path.join(repo, 'CHANGELOG.md')), readText(path.join(repo, 'CHANGELOG.en.md')), version);
// Aucun outil interne ni gestion du projet dans une note de version (scripts/termes-internes.mjs) : la page de release
// et le flux sont publics.
{
  const internal = releaseNoteProblems({ notes, notesEn, history });
  if (internal.length) fail(`notes de version : terme d'outil interne ou de gestion du projet (liste : termes-internes.txt), à retirer du texte public :\n  ${internal.join('\n  ')}`);
}
if (history.length) console.log(`  Versions précédentes dans le flux : ${history.map((h) => h.version).join(', ')}`);

step('Flux signé');
const urlBase = option('--url');
if (local && !urlBase) fail('--local demande --url (adresse où le dossier sera servi).');
const manifest = {
  version,
  date: new Date().toISOString(),
  notes,
  ...(notesEn.length && { notesByLanguage: { en: notesEn } }),
  ...(history.length && { history }),
  installer: reference
    ? { ...reference.installer, version: reference.installer.version ?? reference.version }
    : {
        name: update.UPDATE_INSTALLER_NAME,
        url: local ? `${urlBase.replace(/\/$/, '')}/${update.UPDATE_INSTALLER_NAME}` : update.releaseAssetUrl(version, update.UPDATE_INSTALLER_NAME, target),
        size: fs.statSync(installer).size,
        sha256: await update.sha256File(installer),
      },
  app: {
    name: update.UPDATE_APP_NAME,
    url: local ? `${urlBase.replace(/\/$/, '')}/${update.UPDATE_APP_NAME}` : update.releaseAssetUrl(version, update.UPDATE_APP_NAME, target),
    size: fs.statSync(appPackage).size,
    sha256: await update.sha256File(appPackage),
    socle,
  },
};
// Un flux d'essai ne part jamais sur GitHub (la borne l'installerait même plus bas) : seul --local le marque.
if (local) manifest.essai = true;
if (!local && (manifest.essai || appPkg.cyberpinball?.essai)) fail('flux ou paquet marqué « essai » dans une publication GitHub : refusé.');
const envelope = update.signManifest(manifest, privateKey);
// Relu comme le ferait une borne, avec la clé livrée dans l'application.
update.openEnvelope(JSON.stringify(envelope), update.updatePublicKey({}));
const feed = path.join(release, update.UPDATE_FEED_NAME);
fs.writeFileSync(feed, `${JSON.stringify(envelope, null, 2)}\n`, 'utf8');
console.log(`${feed}\n  installeur ${manifest.installer.size} octets${reference ? ` (celui de la ${manifest.installer.version})` : ''}, SHA-256 ${manifest.installer.sha256}`);
console.log(`  paquet léger ${manifest.app.size} octets, SHA-256 ${manifest.app.sha256}, socle ${socle}`);

if (local) {
  fs.mkdirSync(local, { recursive: true });
  if (!reference) fs.copyFileSync(installer, path.join(local, update.UPDATE_INSTALLER_NAME));
  fs.copyFileSync(appPackage, path.join(local, update.UPDATE_APP_NAME));
  fs.copyFileSync(feed, path.join(local, update.UPDATE_FEED_NAME));
  console.log(`\nPublication locale : ${local} (à servir à ${urlBase})`);
  process.exit(0);
}

// Le VPX corrigé (packages/vpx-corrige) est un binaire de VPX modifié : ses sources complètes doivent être publiées
// (licences de VPX). Une release à part, faite une fois par version du correctif ; sans elle, rien ne part.
// Avant de rendre le dossier principal : elle lit packages/core/dist et écrit build\vpx-corrige.
if (!privateRepo) {
  step('Sources du VPX corrigé (licences de VPX)');
  const { ensureVpxCorrigeSources } = await import('./vpx-corrige-sources.mjs');
  const sources = await ensureVpxCorrigeSources({ repository, token }).catch((error) => fail(`sources du VPX corrigé : ${error.message}`));
  console.log(`Sources : ${sources}`);
}

// Copies de secours des archives de VPX, et contrôle de toutes les adresses de téléchargement : une version retirée par
// ses auteurs ne doit plus empêcher d'installer VPX (miroir-composants.mjs).
if (!privateRepo) {
  step('Adresses de téléchargement et copies de secours');
  const { checkDownloads, ensureComponentMirrors } = await import('./miroir-composants.mjs');
  const sent = await ensureComponentMirrors({ repository, token }).catch((error) => fail(`copies de secours : ${error.message}`));
  if (sent.length) console.log(`Copies déposées : ${sent.join(', ')}`);
  const { gone, blocking } = await checkDownloads();
  for (const line of gone) console.log(`Adresse morte : ${line}`);
  if (blocking.length) fail(`plus aucune adresse de téléchargement pour ${blocking.join(', ')}`);
  // Adresse et empreinte de chaque composant GitHub contre ce que GitHub publie : une adresse morte sans copie ni version
  // voisine de sa série (la porte qui s'adapte) ne part pas (controle-composants-en-ligne.mjs ; 19/12/2026, VPX 10.9.0-7267).
  const { controlComponents, githubApi } = await import('./controle-composants-en-ligne.mjs');
  const { loadManifest, MIRROR_TAG } = await import('../packages/installer/dist/index.js');
  const api = githubApi(fetch, token);
  const mirror = await api.getRelease('gocode/cyberpinball', MIRROR_TAG).catch(() => undefined);
  const control = await controlComponents({ components: loadManifest(), ...api, mirror });
  for (const line of control.warnings) console.log(`Avertissement : ${line}`);
  if (control.errors.length) fail(`composants sans source valable : ${control.errors.join(' | ')}`);
}

// Description et sujets du dépôt, d'après package.json (lu avant de rendre le dossier principal).
// Sans la permission « Administration », la release est faite quand même : seul ce point reste à
// refaire (npm run decrire).
if (!privateRepo) {
  step('Description et sujets du dépôt');
  await describeRepository().catch((error) => console.log(`Non appliqués : ${error.message}`));
}

// Fichiers envoyés dans la release.
let files = reference ? [appPackage, feed] : [installer, ...(fs.existsSync(complete) ? [complete] : []), appPackage, feed];

// --liberer (le train, scripts/publication-groupee.mjs) : le dossier principal lui est rendu avant
// l'envoi, qui part de copies des fichiers et du commit figé ; le train fusionne et vérifie le lot
// suivant pendant ce temps. Il contrôle d'abord que le commit figé est bien celui qu'il a vérifié
// (plus le seul numéro de version) : sinon, rien ne part.
let liberated = false;
if (argv.includes('--liberer') && process.send) {
  step('Dossier principal rendu au train (envoi depuis une copie)');
  const staged = fs.mkdtempSync(path.join(os.tmpdir(), `cyberpinball-envoi-${version}-`));
  process.once('exit', () => fs.rmSync(staged, { recursive: true, force: true }));
  files = files.map((file) => {
    const copy = path.join(staged, path.basename(file));
    fs.copyFileSync(file, copy);
    return copy;
  });
  const reply = await new Promise((resolve) => {
    process.once('message', resolve);
    process.once('disconnect', () => resolve(undefined));
    process.send({ libere: true, frozen, version });
  });
  process.disconnect?.();
  if (!reply?.continuer) fail(`le train refuse l'envoi : ${reply?.raison ?? 'pas de réponse'}.`);
  releaseBuild?.();
  liberated = true;
  console.log(`Envoi de ${files.map((f) => path.basename(f)).join(', ')} depuis ${staged}.`);
}

let commit;
if (privateRepo) {
  // Le code ne part pas sur le dépôt public : la release est posée sur la branche du dépôt privé.
  commit = (await api('GET', '')).json.default_branch;
} else {
  step('Code sur GitHub (instantané, sans l’historique)');
  // Rendu au train : il peut y avoir une fusion en cours ; le commit figé a passé le contrôle de publication.
  commit = option('--commit') ?? snapshotAndPush({ message: `Cyber Pinball ${version}`, source: frozen, audited: liberated });
}

step(`Release v${version} sur github.com/${target}${privateRepo ? ' (essai privé)' : ''}`);
// Anglais d'abord, puis français ; pied bilingue (scripts/page-release.mjs).
const body = releaseBody({
  version,
  notes,
  notesEn,
  repository,
  socle,
  installerName: update.UPDATE_INSTALLER_NAME,
  appName: update.UPDATE_APP_NAME,
  installerSha256: manifest.installer.sha256,
  appSha256: manifest.app.sha256,
  reference: reference && {
    version: manifest.installer.version ?? version,
    url: manifest.installer.url.replace(/\/download\/(v[^/]+)\/.*$/, '/tag/$1'),
  },
});
// Un brouillon de la même version, laissé par une publication interrompue (envoi refusé par
// GitHub, 04/11/2026 : HTTP 500 sur le paquet), est retiré : sinon il resterait orphelin à côté
// du nouveau. Un brouillon n'a pas encore d'étiquette, d'où la liste plutôt que /releases/tags.
const drafts = await api('GET', '/releases?per_page=50');
for (const draft of (drafts.status === 200 ? drafts.json : []).filter((r) => r.draft && r.tag_name === `v${version}`)) {
  const removed = await api('DELETE', `/releases/${draft.id}`);
  console.log(`Brouillon interrompu de v${version} retiré (HTTP ${removed.status}).`);
}
const created = await api('POST', '/releases', {
  tag_name: `v${version}`,
  target_commitish: commit,
  name: `Cyber Pinball ${version}`,
  body,
  draft: true,
  prerelease,
});
if (created.status !== 201) fail(`création de la release refusée (HTTP ${created.status}) : ${JSON.stringify(created.json)}`);
const uploadBase = created.json.upload_url.replace(/\{.*\}$/, '');
if (!prerelease) {
  const missing = DIRECT_DOWNLOADS.filter((name) => !files.some((file) => path.basename(file) === name));
  if (missing.length) fail(`la version finale ${version} n'aurait pas ${missing.join(', ')} : les liens de téléchargement direct des README mèneraient à une erreur. La release reste en brouillon.`);
}
for (const file of files) {
  const name = path.basename(file);
  process.stdout.write(`  ${name} (${(fs.statSync(file).size / 1024 ** 2).toFixed(1)} Mio)… `);
  // Jusqu'à trois essais : une erreur passagère de GitHub (5xx) ne doit pas arrêter la
  // publication. Un envoi coupé peut laisser un fichier partiel du même nom, retiré avant de
  // renvoyer (sinon GitHub répond 422 « already_exists »).
  let sent;
  for (let attempt = 1; attempt <= 3; attempt++) {
    const blob = await fs.openAsBlob(file);
    sent = await api('POST', `${uploadBase}?name=${encodeURIComponent(name)}`, blob, { 'content-type': name.endsWith('.json') ? 'application/json' : 'application/octet-stream' });
    if (sent.status === 201 || attempt === 3 || (sent.status < 500 && sent.status !== 422)) break;
    process.stdout.write(`refusé (HTTP ${sent.status}), nouvel essai… `);
    const assets = await api('GET', `/releases/${created.json.id}/assets`);
    for (const asset of (assets.status === 200 ? assets.json : []).filter((a) => a.name === name)) await api('DELETE', `/releases/assets/${asset.id}`);
    await new Promise((resolve) => setTimeout(resolve, 5000 * attempt));
  }
  if (sent.status !== 201) fail(`envoi de ${name} refusé (HTTP ${sent.status}) : ${JSON.stringify(sent.json)}. La release reste en brouillon.`);
  console.log('envoyé');
}
if (argv.includes('--brouillon')) {
  console.log(`\nBrouillon : ${created.json.html_url}\nLes bornes ne le voient pas tant qu'il n'est pas publié (bouton « Publish release »).`);
} else {
  const published = await api('PATCH', `/releases/${created.json.id}`, { draft: false });
  if (published.status !== 200) fail(`publication refusée (HTTP ${published.status}) ; la release reste en brouillon : ${created.json.html_url}`);
  console.log(`\nPubliée : ${published.json.html_url}`);
  // Les bornes lisent ce flux : vérifié tel qu'elles le recevront, de leurs deux façons.
  // - Aujourd'hui : la plus haute étiquette (update.checkForUpdate). Une préversion : lue comme une
  //   borne qui accepte les préversions.
  // - Les bornes installées avant le 28/11/2026 : seulement les premières releases de la liste de
  //   GitHub (update.newestListedRelease). GitHub la range par jour, puis par nom d'étiquette comme
  //   du texte : le 27/11/2026, la 0.2.4-essai.100 est arrivée 27e, après essai.74, et aucune de ces
  //   bornes ne l'a vue ; la publication ne l'avait signalé que par un avertissement.
  // GitHub met sa liste à jour avec quelques secondes de retard (le 25/10/2026, 0.1.3-essai.2 lue
  // « 0.1.3-essai.1 ») : on relit jusqu'à voir la version publiée. Lu avec le jeton (5 000 requêtes
  // par heure au lieu de 60) : l'ordre est le même, les brouillons sont écartés comme sans jeton.
  const readAs = update.channelFetch({ repository: target, token });
  const listUrl = privateRepo ? update.releasesApiUrl(privateRepo, undefined, update.PRIVATE_RELEASES_LISTED) : update.releasesApiUrl();
  const listedCount = privateRepo ? update.PRIVATE_RELEASES_LISTED : update.PUBLIC_RELEASES_LISTED;
  let check;
  let listed;
  for (let attempt = 0; attempt < 12; attempt++) {
    if (attempt) await new Promise((resolve) => setTimeout(resolve, 5000));
    check = await update.checkForUpdate({ current: '0.0.0', prereleases: prerelease, fetch: readAs, ...(privateRepo && { channel: { repository: privateRepo, token } }) }).catch((error) => error);
    listed = await update.newestListedRelease(listUrl, { fetch: readAs, viaApi: Boolean(privateRepo) }).then((best) => best?.version ?? '(aucune)', (error) => error);
    if (!(check instanceof Error) && check.latest.version === version && listed === version) break;
  }
  const unseen = [];
  if (check instanceof Error) unseen.push(`son flux n'est pas lisible par les bornes (${check.message})`);
  else if (check.latest.version !== version) unseen.push(`au bout d'une minute, les bornes lisent encore la version ${check.latest.version}`);
  let listeEnRetard;
  if (listed instanceof Error) unseen.push(`la liste des releases est illisible (${listed.message})`);
  else if (listed !== version) {
    listeEnRetard =
      `les bornes installées avant le 28/11/2026, qui ne lisent que les ${listedCount} premières releases de la liste de GitHub, y trouvent au mieux la ${listed}. ` +
      `GitHub range cette liste par jour, puis par nom d'étiquette comme du texte (« essai.100 » après « essai.74 ») : elles la verront à la première publication d'un autre jour (UTC). ` +
      `Sur une borne en attente : CYBERPINBALL_MAJ_URL=${update.releaseAssetUrl(version, update.UPDATE_FEED_NAME, target)}`;
    unseen.push(listeEnRetard);
  }
  if (!unseen.length) console.log(`Flux lu comme une borne, par les étiquettes et par les ${listedCount} premières releases de la liste : version ${version}${privateRepo ? ' (essai privé : seules les bornes qui ont ce canal d’essai la voient)' : prerelease ? ' (préversion : seules les bornes qui acceptent les préversions la voient)' : ''}.`);
  if (!prerelease) {
    const problems = await directDownloadProblems(repository, version);
    if (problems.length) console.log(`Attention : téléchargement direct des README pas encore sur ${version} :\n  ${problems.join('\n  ')}`);
    else console.log(`Téléchargement direct des README : ${DIRECT_DOWNLOADS.join(' et ')} de la version ${version}.`);
    // Ce que ce poste fait en plus à chaque version finale (apres-finale.mjs) ; un échec n'arrête rien.
    runAfterFinal({ version });
  }
  // Publiée, mais pas vue : la publication échoue (le train le signale, sans la relancer : le numéro est pris).
  // Seule la liste des anciennes bornes en retard : code à part (scripts/sortie-publier.mjs), le train continue.
  if (seulRetardDeListe(unseen, listeEnRetard)) {
    console.error(`\nPublication arrêtée : la release ${version} est publiée (${published.json.html_url}) et lue par les bornes d'aujourd'hui, mais ${listeEnRetard}.`);
    process.exit(LISTE_EN_RETARD);
  }
  if (unseen.length) fail(`la release ${version} est publiée (${published.json.html_url}), mais ${unseen.join(' ; ')}.`);
}
