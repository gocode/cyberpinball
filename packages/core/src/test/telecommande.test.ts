// Télécommande du téléphone, de bout en bout, dans un vrai Chromium hors écran : le navigateur
// intégré (acquire-window.ts) sur une fausse page de connexion, un téléphone simulé (la vraie page
// du téléphone, servie par la borne) qui lit le QR code, est accepté par Start, déplace le
// pointeur, clique, tape (accents, émoji, effacement, mot de passe, Entrée), ouvre un lien par un
// appui long, revient, avance, se déconnecte ; puis ce qui doit être refusé (autre hôte, autre
// origine, QR déjà servi, Exit, touche interdite, trame rejouée, clé inconnue) et Fermer, qui
// coupe l'écoute. Le scénario est interne/demos/demo-telecommande.cjs, ici sans captures. Tout sur
// 127.0.0.1 ; aucune fenêtre n'apparaît (rendu hors écran).
// Et l'invariant du réseau : seuls social-net.ts, phone-remote.ts et le serveur des morceaux du
// Juke-box (jukebox-media-worker.ts, 127.0.0.1 seulement) écoutent, la télécommande sur 127.0.0.1
// hors du réseau local réel, jamais pendant un essai.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { runElectron } from './electron-run';
import { REPO_ROOT } from './i18n-scan';
import { DEMOS, withoutInternal } from './interne';
import { removeTempDir } from './temp-dir';

function electronPath(): string | undefined {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require(require.resolve('electron', { paths: [REPO_ROOT] })) as string;
  } catch {
    return undefined;
  }
}
const electron = process.platform === 'win32' ? electronPath() : undefined;

test('télécommande du téléphone : appairage, injection et refus, de bout en bout', { skip: (electron ? false : 'Electron sous Windows requis') || withoutInternal(), timeout: 290_000 }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-telecommande-'));
  try {
    const env: NodeJS.ProcessEnv = { ...process.env, CYBERPINBALL_HORS_ECRAN: '1', CYBERPINBALL_RESEAU: 'simule', CP_TELECOMMANDE_OUT: dir, CP_TELECOMMANDE_CAPTURES: '0', CYBERPINBALL_LANGUE: 'fr' };
    delete env.ELECTRON_RUN_AS_NODE;
    delete env.CYBERPINBALL_A_L_ECRAN;
    const run = runElectron(electron!, [path.join(DEMOS, 'demo-telecommande.cjs'), `--user-data-dir=${path.join(dir, 'chromium')}`], { dir, env, timeout: 270_000, cwd: REPO_ROOT });
    const result = fs.existsSync(path.join(dir, 'resultat.txt')) ? fs.readFileSync(path.join(dir, 'resultat.txt'), 'utf8') : `${run.stdout}\n${run.stderr}`;
    assert.equal(run.status, 0, result);
    assert.doesNotMatch(result, /ÉCHEC/, result);
    // Le scénario a bien tout parcouru (une vérification sautée se verrait ici).
    assert.ok((result.match(/^OK /gm) ?? []).length >= 40, result);
    for (const step of ['même code sur la borne et sur le téléphone', 'Start accepte le téléphone', 'accents et émoji arrivent tels quels', 'le mot de passe tapé au téléphone arrive dans le champ', 'Entrée envoie le formulaire de la page', 'appui long, « Ouvrir le lien »', 'deux doigts : la page défile', 'Exit refuse le téléphone qui attend', 'une trame rejouée coupe la liaison', 'plus rien n’écoute après la fermeture']) assert.match(result, new RegExp(`OK +${step.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`), step);
  } finally {
    removeTempDir(dir);
  }
});

test('télécommande du téléphone dans tout le menu : boutons, clavier à l’écran, envoi d’un fichier, refus, de bout en bout', { skip: (electron ? false : 'Electron sous Windows requis') || withoutInternal(), timeout: 290_000 }, () => {
  // interne/demos/demo-telecommande-menu.cjs : la vraie gestion des tables (library.ts) hors écran, la vraie
  // page du téléphone ; le QR lu sur la capture de l'écran, Start, les boutons tenus, la saisie,
  // l'envoi octet pour octet ; puis les refus, une partie, le navigateur intégré, l'inactivité,
  // Déconnecter et la fermeture. Le garde-fou de mise en page relit chaque écran de la borne.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-telecommande-menu-'));
  try {
    const env: NodeJS.ProcessEnv = { ...process.env, CYBERPINBALL_HORS_ECRAN: '1', CYBERPINBALL_RESEAU: 'simule', CP_TELECOMMANDE_OUT: dir, CP_TELECOMMANDE_CAPTURES: '0', CYBERPINBALL_LANGUE: 'fr' };
    delete env.ELECTRON_RUN_AS_NODE;
    delete env.CYBERPINBALL_A_L_ECRAN;
    const run = runElectron(electron!, [path.join(DEMOS, 'demo-telecommande-menu.cjs'), `--user-data-dir=${path.join(dir, 'chromium')}`], { dir, env, timeout: 270_000, cwd: REPO_ROOT });
    const result = fs.existsSync(path.join(dir, 'resultat.txt')) ? fs.readFileSync(path.join(dir, 'resultat.txt'), 'utf8') : `${run.stdout}\n${run.stderr}`;
    assert.equal(run.status, 0, result);
    assert.doesNotMatch(result, /ÉCHEC/, result);
    assert.ok((result.match(/^OK /gm) ?? []).length >= 45, result);
    for (const step of [
      'le QR code de l’écran se lit sur la capture',
      'Start accepte le téléphone : il pilote le menu',
      'Exit au téléphone ferme l’écran',
      'un flipper tenu au téléphone se répète',
      'ce qui est tapé au téléphone remplace le texte du clavier à l’écran',
      'Valider au téléphone : Entrée du clavier à l’écran',
      'le fichier envoyé arrive dans le dossier d’import, octet pour octet',
      'même nom déjà pris : « (2) »',
      'plus de 2 Go : refusé',
      'mode invité : envoi refusé',
      'un nom qui remonte les dossiers reste dans le dossier d’import',
      'un morceau scellé pour une autre connexion est refusé',
      'le même morceau rejoué est refusé',
      'les boutons du téléphone ne font rien pendant la partie',
      '« Récupérer » fermé : le téléphone revient aux boutons du menu',
      'le QR code sous le clavier à l’écran se lit sur la capture',
      'Start accepte le téléphone sans taper de touche',
      'sans geste au menu, la liaison se coupe',
      'plus de QR affiché ni de téléphone : plus rien n’écoute',
      'Cyber Pinball se ferme : le téléphone l’apprend',
      'garde-fou de mise en page',
    ])
      assert.match(result, new RegExp(`OK +${step.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`), step);
  } finally {
    removeTempDir(dir);
  }
});

test('téléphone gardé : revient sans QR, Reprendre, prise de main, Oublier, retour après relance, de bout en bout', { skip: (electron ? false : 'Electron sous Windows requis') || withoutInternal(), timeout: 290_000 }, () => {
  // interne/demos/demo-telephone-garde.cjs : deux vraies pages du téléphone (chacune son stockage), la
  // vraie gestion des tables hors écran ; accepté une fois, gardé (data	elephones.json) ; la borne
  // écoute l'écran quitté ; Reprendre ; page rouverte sans adresse ; prise de main ; Oublier ; Cyber
  // Pinball fermé puis relancé sur le même port.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-telephone-garde-'));
  try {
    const env: NodeJS.ProcessEnv = { ...process.env, CYBERPINBALL_HORS_ECRAN: '1', CYBERPINBALL_RESEAU: 'simule', CP_TELECOMMANDE_OUT: dir, CP_TELECOMMANDE_CAPTURES: '0', CYBERPINBALL_LANGUE: 'fr' };
    delete env.ELECTRON_RUN_AS_NODE;
    delete env.CYBERPINBALL_A_L_ECRAN;
    const run = runElectron(electron!, [path.join(DEMOS, 'demo-telephone-garde.cjs'), `--user-data-dir=${path.join(dir, 'chromium')}`], { dir, env, timeout: 270_000, cwd: REPO_ROOT });
    const result = fs.existsSync(path.join(dir, 'resultat.txt')) ? fs.readFileSync(path.join(dir, 'resultat.txt'), 'utf8') : `${run.stdout}
${run.stderr}`;
    assert.equal(run.status, 0, result);
    assert.doesNotMatch(result, /ÉCHEC/, result);
    assert.ok((result.match(/^OK /gm) ?? []).length >= 30, result);
    for (const step of [
      'accepté, le téléphone est gardé par la borne',
      'la page range sa clé dans son adresse',
      'une fois, juste après l’appairage',
      'écran quitté : la borne écoute encore',
      '« Reprendre » : il pilote de nouveau, sans QR ni Start',
      'page rouverte sans clé dans l’adresse',
      'le second ne reprend pas la main tout seul',
      'oublié : sa page le dit, et efface sa clé',
      'le téléphone revient seul, sans QR ni Start',
      'plus aucun téléphone gardé ni QR : plus rien n’écoute',
      'aucune clé au journal',
      'garde-fou de mise en page',
    ])
      assert.match(result, new RegExp(`OK +${step.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`), step);
  } finally {
    removeTempDir(dir);
  }
});

test('volume de la borne au téléphone : barre touchée et glissée, clavier, Muet, en partie, sans sortie audio, retour d’Android, de bout en bout', { skip: (electron ? false : 'Electron sous Windows requis') || withoutInternal(), timeout: 200_000 }, () => {
  // Démonstration interne du volume au téléphone : la vraie page du téléphone hors écran ; le volume
  // de la borne simulé avec son vrai calcul (volumeAt, volumeAfter), le son de Windows jamais touché.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-telephone-volume-'));
  try {
    const env: NodeJS.ProcessEnv = { ...process.env, CYBERPINBALL_HORS_ECRAN: '1', CYBERPINBALL_RESEAU: 'simule', CP_TELECOMMANDE_OUT: dir, CP_TELECOMMANDE_CAPTURES: '0', CYBERPINBALL_LANGUE: 'fr' };
    delete env.ELECTRON_RUN_AS_NODE;
    delete env.CYBERPINBALL_A_L_ECRAN;
    const run = runElectron(electron!, [path.join(DEMOS, 'demo-telephone-volume.cjs'), `--user-data-dir=${path.join(dir, 'chromium')}`], { dir, env, timeout: 180_000, cwd: REPO_ROOT });
    const result = fs.existsSync(path.join(dir, 'resultat.txt')) ? fs.readFileSync(path.join(dir, 'resultat.txt'), 'utf8') : `${run.stdout}\n${run.stderr}`;
    assert.equal(run.status, 0, result);
    assert.doesNotMatch(result, /ÉCHEC/, result);
    for (const step of [
      'au menu : le bouton du volume est dans la barre du haut',
      'la réglette montre le niveau de la borne (50 %)',
      'la réglette n’a plus de boutons Volume − / +',
      'la barre est une réglette (slider) pour les lecteurs d’écran',
      'toucher la barre à 80 % : la borne y va',
      'la seconde sortie suit du même écart',
      'glisser : le niveau part à la borne pendant le geste, sans rafale',
      'doigt levé à 20 % : la borne est à 20 %',
      'le dernier niveau est bien arrivé',
      'glisser vers la droite : 70 %',
      'au clavier, flèche droite : +5 %',
      'Muet : « Son coupé », comme la pastille de la borne',
      'son coupé, toucher la barre : le son revient au niveau touché',
      'le retour d’Android replie la réglette',
      'pendant une partie : la barre glissée baisse le son du flipper',
      'sans sortie audio : la réglette dit pourquoi',
      'sans sortie audio : la barre et Muet sont grisés',
      'sans sortie audio : toucher la barre n’envoie rien',
      'réglé avec un bémol : la réglette dit que Windows n’a pas pris le réglage partout',
      'avec le bémol, la barre et Muet restent utilisables',
      'la note disparaît quand le réglage a pris partout',
      'au navigateur : le bouton du volume est dans la barre du haut',
      'au navigateur : toucher le haut-parleur ouvre la réglette',
      'au navigateur : la barre touchée arrive à la borne',
      'petit Android (320 × 568) : la barre du haut et la réglette tiennent dans la largeur',
      'garde-fou de mise en page',
    ])
      assert.match(result, new RegExp(`OK +${step.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`), step);
  } finally {
    removeTempDir(dir);
  }
});

test('captures pour un rapport au téléphone : écrans de la borne, photo, retrait, rapport, échec, en partie, de bout en bout', { skip: (electron ? false : 'Electron sous Windows requis') || withoutInternal(), timeout: 200_000 }, () => {
  // interne/demos/demo-telephone-captures.cjs : la vraie page du téléphone hors écran, la vraie
  // capture de la borne (report-captures.ts) sur des fenêtres hors écran, jamais le vrai bureau.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-telephone-captures-'));
  try {
    const env: NodeJS.ProcessEnv = { ...process.env, CYBERPINBALL_HORS_ECRAN: '1', CYBERPINBALL_RESEAU: 'simule', CP_TELECOMMANDE_OUT: dir, CP_TELECOMMANDE_CAPTURES: '0', CYBERPINBALL_LANGUE: 'fr' };
    delete env.ELECTRON_RUN_AS_NODE;
    delete env.CYBERPINBALL_A_L_ECRAN;
    const run = runElectron(electron!, [path.join(DEMOS, 'demo-telephone-captures.cjs'), `--user-data-dir=${path.join(dir, 'chromium')}`], { dir, env, timeout: 180_000, cwd: REPO_ROOT });
    const result = fs.existsSync(path.join(dir, 'resultat.txt')) ? fs.readFileSync(path.join(dir, 'resultat.txt'), 'utf8') : `${run.stdout}\n${run.stderr}`;
    assert.equal(run.status, 0, result);
    assert.doesNotMatch(result, /ÉCHEC/, result);
    for (const step of [
      'le menu ⋮ propose « Captures pour un rapport »',
      'un appui capture playfield, fronton, DMD et topper',
      'les quatre vignettes sont dessinées',
      'chaque capture tient dans sa part des pièces jointes',
      'la photo arrive redessinée au téléphone, 1920 pixels au plus',
      'rien ne reste sur le disque de la borne une fois la photo lue',
      '✕ retire une capture',
      'capturer à nouveau remplace la série, sans doublon',
      'le formulaire de la borne reçoit les quatre captures',
      'la feuille dit qu’elles sont jointes au rapport ouvert',
      'une capture impossible est dite au téléphone',
      'en partie : capturer les écrans',
      'petit Android (320 × 568) : les vignettes tiennent dans la largeur',
      '« Tout retirer » vide la réserve',
      'console du téléphone sans erreur',
      'garde-fou de mise en page',
    ])
      assert.match(result, new RegExp(`OK +${step.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`), step);
  } finally {
    removeTempDir(dir);
  }
});

test('accès direct aux menus depuis le téléphone : l’écran de la borne à toucher, tous les menus, la roue, le mode invité, une partie, de bout en bout', { skip: (electron ? false : 'Electron sous Windows requis') || withoutInternal(), timeout: 290_000 }, () => {
  // interne/demos/demo-telephone-menus.cjs : la vraie gestion des tables hors écran, la vraie page du
  // téléphone ; la vue Écran (entrées touchées, repère qui suit les flippers), la vue Menus (une
  // rubrique sur le téléphone, une entrée ouverte à la borne), les refus (rang dépassé, menu inconnu,
  // chemin), la roue, le mode invité, une opération en cours, une partie et ses réglages, les petits
  // écrans, la borne coupée.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-telephone-menus-'));
  try {
    const env: NodeJS.ProcessEnv = { ...process.env, CYBERPINBALL_HORS_ECRAN: '1', CYBERPINBALL_RESEAU: 'simule', CP_TELECOMMANDE_OUT: dir, CP_TELECOMMANDE_CAPTURES: '0', CYBERPINBALL_LANGUE: 'fr' };
    delete env.ELECTRON_RUN_AS_NODE;
    delete env.CYBERPINBALL_A_L_ECRAN;
    const run = runElectron(electron!, [path.join(DEMOS, 'demo-telephone-menus.cjs'), `--user-data-dir=${path.join(dir, 'chromium')}`], { dir, env, timeout: 270_000, cwd: REPO_ROOT });
    const result = fs.existsSync(path.join(dir, 'resultat.txt')) ? fs.readFileSync(path.join(dir, 'resultat.txt'), 'utf8') : `${run.stdout}\n${run.stderr}`;
    assert.equal(run.status, 0, result);
    assert.doesNotMatch(result, /ÉCHEC/, result);
    assert.ok((result.match(/^OK /gm) ?? []).length >= 45, result);
    for (const step of [
      'la vue Écran montre les entrées de l’écran de la borne, dans son ordre',
      'le choix courant de la borne est marqué sur le téléphone',
      'toucher une entrée fait ce que fait un clic à la borne',
      'un flipper à la borne déplace le repère du téléphone',
      'Menus reprend exactement les entrées du menu système de la borne',
      'la borne ne bouge pas quand on parcourt les rubriques',
      'Menus : une entrée s’ouvre directement à la borne',
      'un rang d’un écran dépassé est ignoré',
      'un chemin à la place d’un identifiant : refusé',
      'toucher une table la choisit sur la roue',
      'la toucher encore fait Start',
      'mode invité : les menus sont verrouillés, avec la raison',
      'mode invité : le téléphone n’ouvre pas le menu système',
      'opération en cours : la liste le dit',
      'partie : les réglages en partie s’ouvrent du téléphone',
      'Menus grisé pendant la partie, avec sa raison',
      'les boutons du téléphone pilotent les réglages en partie',
      'mode invité : réglages en partie grisés, avec la raison',
      'petit Android (320 × 568) : rien ne déborde',
      'borne coupée : la page le dit',
      'aucune clé au journal',
      'garde-fou de mise en page',
    ])
      assert.match(result, new RegExp(`OK +${step.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`), step);
  } finally {
    removeTempDir(dir);
  }
});

test('classements au téléphone : la table de la borne, les portées et les périodes comme à la borne, les indisponibles grisés, de bout en bout', { skip: (electron ? false : 'Electron sous Windows requis') || withoutInternal(), timeout: 290_000 }, () => {
  // interne/demos/demo-telephone-scores.cjs : le vrai tableau des scores (table-scores.ts,
  // table-rankings.ts, scoreboard-menu.ts) sur un réseau simulé, la vraie page du téléphone ; la
  // table choisie ou lancée à la borne, une autre de la liste, les portées et les périodes, les
  // drapeaux et les pastilles servis par la borne, les classements indisponibles grisés avec leur
  // raison, hors ligne, le mode invité, une partie, les refus, les petits écrans, la borne coupée.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-telephone-scores-'));
  try {
    const env: NodeJS.ProcessEnv = { ...process.env, CYBERPINBALL_HORS_ECRAN: '1', CYBERPINBALL_RESEAU: 'simule', CP_TELECOMMANDE_OUT: dir, CP_TELECOMMANDE_CAPTURES: '0', CYBERPINBALL_LANGUE: 'fr' };
    delete env.ELECTRON_RUN_AS_NODE;
    delete env.CYBERPINBALL_A_L_ECRAN;
    const run = runElectron(electron!, [path.join(DEMOS, 'demo-telephone-scores.cjs'), `--user-data-dir=${path.join(dir, 'chromium')}`], { dir, env, timeout: 270_000, cwd: REPO_ROOT });
    const result = fs.existsSync(path.join(dir, 'resultat.txt')) ? fs.readFileSync(path.join(dir, 'resultat.txt'), 'utf8') : `${run.stdout}\n${run.stderr}`;
    assert.equal(run.status, 0, result);
    assert.doesNotMatch(result, /ÉCHEC/, result);
    assert.ok((result.match(/^OK /gm) ?? []).length >= 40, result);
    for (const step of [
      'la table choisie à la borne s’ouvre par défaut',
      'cette borne, tout temps : exactement le tableau de la borne',
      'mondial : exactement le classement de la borne',
      'drapeaux et pastilles s’affichent, servis par la borne',
      'un ami en partie : la marque de présence sur sa pastille',
      'le téléphone ne reçoit ni clé de joueur, ni chemin, ni fichier de table',
      'la borne ne sert qu’une pastille sous un jeton connu',
      'national, pays non choisi : grisé, avec sa raison',
      'hors ligne : les scores déjà reçus, et la note le dit',
      'partage coupé : amis, national et mondial grisés, avec leur raison',
      'la roue tourne à la borne : la page suit la table choisie',
      'une table choisie au téléphone reste, même quand la roue tourne',
      'une table sans partie : ce que dit la borne',
      'une portée inconnue : demande refusée',
      'mode invité : les classements restent consultables',
      'pendant une partie : la vue Scores reste, sur la table lancée',
      'petit Android (320 × 568), mondial : rien ne déborde',
      'petit Android, mondial : garde-fou de mise en page',
      'la vue Scores quittée, la borne ne relit plus les classements',
      'borne coupée : la page le dit',
      'aucune clé au journal',
    ])
      assert.match(result, new RegExp(`OK +${step.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`), step);
  } finally {
    removeTempDir(dir);
  }
});

test('réseau : seuls social-net.ts, phone-remote.ts et le serveur du Juke-box écoutent ; la télécommande, seulement sur le réseau local réel', () => {
  const src = path.join(REPO_ROOT, 'app', 'src');
  const listeners = fs
    .readdirSync(src)
    .filter((f) => f.endsWith('.ts') && /createServer\(|\.listen\(/.test(fs.readFileSync(path.join(src, f), 'utf8')))
    .sort();
  assert.deepEqual(listeners, ['jukebox-media-worker.ts', 'phone-remote.ts', 'social-net.ts']);
  // Serveur des morceaux du Juke-box : cette machine seulement, port libre choisi par le système.
  const jukebox = fs.readFileSync(path.join(src, 'jukebox-media-worker.ts'), 'utf8');
  assert.deepEqual([...jukebox.matchAll(/\.listen\(([^,]+), ([^,]+),/g)].map((m) => [m[1], m[2]]), [['0', "'127.0.0.1'"]]);
  const remote = fs.readFileSync(path.join(src, 'phone-remote.ts'), 'utf8');
  // Une seule écoute, à l'hôte de remoteListenHost ; toute connexion hors du réseau local coupée avant lecture.
  assert.deepEqual([...remote.matchAll(/\.listen\(([^,]+), ([^,]+),/g)].map((m) => [m[1], m[2]]), [['port', 'remoteListenHost(mode)']]);
  // Port fixe (REMOTE_PORT) sur le réseau local réel seulement : un port libre pendant un essai.
  assert.match(remote, /const wanted = opts\.port \?\? \(mode === 'lan' \? REMOTE_PORT : 0\);/);
  assert.match(remote, /on\('connection', \(socket\) => \{[\s\S]{0,200}isLocalNetworkAddress\(socket\.remoteAddress\)/);
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { phoneRemoteMode, remoteListenHost } = require(path.join(REPO_ROOT, 'app', 'dist', 'phone-remote.js')) as {
    phoneRemoteMode(env: NodeJS.ProcessEnv): string;
    remoteListenHost(mode: string): string;
  };
  assert.equal(phoneRemoteMode({}), 'lan', 'usage normal : le réseau local');
  for (const env of [{ CYBERPINBALL_RESEAU: 'simule' }, { CYBERPINBALL_AUTOPILOT: 'Digit1' }, { CYBERPINBALL_DISPLAYS: 'x.json' }, { CYBERPINBALL_CAPTURE: 'tmp' }]) assert.equal(phoneRemoteMode(env), 'loopback', JSON.stringify(env));
  assert.equal(phoneRemoteMode({ CYBERPINBALL_RESEAU: 'non' }), 'off');
  assert.equal(remoteListenHost('loopback'), '127.0.0.1');
  // Sans règle du pare-feu de Cyber Pinball, rien n'écoute sur le réseau (Windows afficherait son invite).
  assert.match(remote, /if \(state !== 'allowed'\) \{[\s\S]{0,1000}return;/);
});

test('chiffrement : jamais par node:crypto côté borne (Electron, avec BoringSSL, n’a pas ChaCha20-Poly1305)', () => {
  for (const file of [path.join(REPO_ROOT, 'packages', 'core', 'src', 'remote.ts'), path.join(REPO_ROOT, 'app', 'src', 'phone-remote.ts')]) {
    const code = fs.readFileSync(file, 'utf8').split('\n').filter((line) => !/^\s*(\/\/|\*|\/\*)/.test(line)).join('\n');
    assert.doesNotMatch(code, /createCipheriv|createDecipheriv/, path.basename(file));
  }
});

/**
 * Ce que copie scripts/fabriquer.mjs dans l'application : les paires copyTree(path.join(repo, …),
 * path.join(stage, …)) écrites en chaînes, en chemins relatifs au dépôt et à l'application.
 */
function copiedTrees(): { from: string; to: string }[] {
  const script = fs.readFileSync(path.join(REPO_ROOT, 'scripts', 'fabriquer.mjs'), 'utf8');
  const parts = (args: string) => [...args.matchAll(/'([^']+)'/g)].map((m) => m[1]!).join('/');
  return [...script.matchAll(/copyTree\(path\.join\(repo, ((?:'[^']+'(?:, )?)+)\), path\.join\(stage, ((?:'[^']+'(?:, )?)+)\)/g)].map((m) => ({ from: parts(m[1]!), to: parts(m[2]!) }));
}

test('livraison : chaque fichier servi au téléphone est dans l’application fabriquée et dans le paquet de mise à jour légère', () => {
  const script = fs.readFileSync(path.join(REPO_ROOT, 'scripts', 'fabriquer.mjs'), 'utf8');
  // Le paquet léger (CyberPinball-application.zip) est le dossier de l'application tel quel, que
  // maj-legere.ts met à la place de l'ancien : ce qui est dans l'application est dans le paquet.
  assert.match(script, /windowsTar\(\), \['-a', '-c', '-f', zip, '-C', stage, \.\.\.fs\.readdirSync\(stage\)\]/, 'le paquet léger doit rester tout le dossier de l’application');
  const trees = copiedTrees();
  assert.ok(trees.some((t) => t.from === 'app/renderer' && t.to === 'renderer'), 'app/renderer copié tel quel en renderer');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { PHONE_FILES } = require(path.join(REPO_ROOT, 'app', 'dist', 'phone-remote.js')) as { PHONE_FILES: Record<string, string> };
  const renderer = path.join(REPO_ROOT, 'app', 'renderer');
  const tracked = new Set(
    require('node:child_process')
      .execFileSync('git', ['ls-files', '-z', 'app/renderer'], { cwd: REPO_ROOT, encoding: 'utf8' })
      .split('\0')
      .filter(Boolean),
  );
  assert.ok(Object.keys(PHONE_FILES).length > 5);
  for (const [url, file] of Object.entries(PHONE_FILES)) {
    const full = path.resolve(renderer, file);
    const rel = path.relative(path.join(REPO_ROOT, 'app'), full).split(path.sep).join('/');
    // Hors du renderer (../ressources/icone.png, 0.1.9-essai.61) : servi depuis le dépôt, absent de la borne.
    assert.ok(trees.some((t) => rel.startsWith(`${t.from.replace(/^app\//, '')}/`)), `${url} → ${file} : hors de ce que fabriquer.mjs copie`);
    assert.ok(!path.relative(renderer, full).startsWith('..'), `${url} → ${file} : la page du téléphone ne sert que app/renderer`);
    assert.ok(fs.existsSync(full), `${url} → ${file} : fichier absent`);
    assert.ok(tracked.has(`app/${rel}`), `${url} → app/${rel} : pas versionné, absent d’une autre copie du dépôt`);
  }
  // Chaque image que nomme le CSS de la page (la marque de la barre du haut, l'icône du raccourci) est
  // servie par la borne : sinon, une pastille vide au téléphone.
  const css = fs.readFileSync(path.join(renderer, 'telephone', 'telephone.css'), 'utf8');
  const urls = [...css.matchAll(/url\(['"]?([^'")]+)['"]?\)/g)].map((m) => m[1]!).filter((u) => !u.startsWith('data:'));
  assert.ok(urls.includes('icone-180.png'), 'la marque de la barre du haut est l’icône de Cyber Pinball');
  for (const u of urls) assert.ok(PHONE_FILES[`/${u}`], `telephone.css nomme ${u}, que la borne ne sert pas`);
  // Les icônes du raccourci : opaques (l'iPhone noircit la transparence), aux tailles annoncées par la page.
  const html = fs.readFileSync(path.join(renderer, 'telephone', 'telephone.html'), 'utf8');
  for (const [rel, size] of [['apple-touch-icon', 180], ['icon', 192]] as const) {
    const link = new RegExp(`<link rel="${rel}"[^>]*sizes="${size}x${size}" href="([^"]+)"`).exec(html);
    assert.ok(link, `<link rel="${rel}" sizes="${size}x${size}">`);
    assert.equal(PHONE_FILES[`/${link[1]}`], `telephone/${link[1]}`, `${link[1]} servi par la borne`);
    const png = fs.readFileSync(path.join(renderer, 'telephone', link[1]!));
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [size, size], `${link[1]} : ${size} × ${size}`);
    assert.equal(png[25], 6, `${link[1]} : RGBA`);
    const raw = require('node:zlib').inflateSync(Buffer.concat(pngChunks(png, 'IDAT'))) as Buffer;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) assert.equal(raw[y * (size * 4 + 1) + 1 + x * 4 + 3], 255, `${link[1]} : opaque (${x}, ${y})`);
  }
});

function pngChunks(png: Buffer, type: string): Buffer[] {
  const out: Buffer[] = [];
  for (let at = 8; at < png.length; ) {
    const length = png.readUInt32BE(at);
    if (png.toString('ascii', at + 4, at + 8) === type) out.push(png.subarray(at + 8, at + 8 + length));
    at += 12 + length;
  }
  return out;
}

test('livraison : tout ce que l’application lit dans app/ressources est copié par scripts/fabriquer.mjs', () => {
  // Même défaut que l'icône du téléphone (0.1.9-essai.61) : app/ressources n'est copié que par
  // morceaux. Chaque sous-dossier ou fichier qu'un module lit à l'exécution doit en faire partie.
  const trees = copiedTrees();
  const read: string[] = [];
  for (const dir of [path.join(REPO_ROOT, 'app', 'src'), path.join(REPO_ROOT, 'app', 'renderer')]) {
    for (const entry of fs.readdirSync(dir, { recursive: true }) as string[]) {
      if (!/\.(ts|js|cjs|mjs|html)$/.test(entry) || /\.test\.ts$/.test(entry)) continue;
      const code = fs.readFileSync(path.join(dir, entry), 'utf8');
      for (const m of code.matchAll(/'ressources',\s*'([^']+)'|ressources[\/]([\w.-]+)/g)) read.push(`${entry} → ressources/${m[1] ?? m[2]}`);
    }
  }
  assert.ok(read.length > 0, 'au moins le modèle de Vision 3D');
  for (const line of read) {
    const target = line.split(' → ')[1]!;
    assert.ok(trees.some((t) => target === t.to || target.startsWith(`${t.to}/`)), `${line} : absent de l’application fabriquée`);
  }
});
