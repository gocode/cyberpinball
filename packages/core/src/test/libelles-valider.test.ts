// La navigation du front-end se fait aux boutons de l'interface, Précédent, Suivant, Valider et
// Retour (buttons.ts, navigationKeys) : sur la borne de référence, Valider et Retour sont les
// MagnaSave. « Start » et « Exit » ne nomment donc que les boutons physiques du jeu, là où ce sont
// eux qui agissent. Les aides disaient « Start : valider » (relevé le 05/12/2026 à la rubrique Jeux).
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';
import { EN_PARTS } from '../i18n/en';
import { interfaceSources, REPO_ROOT } from './i18n-scan';

const BUTTON = /\b(Start|Exit|START|EXIT)\b/;

/** Les seuls textes qui nomment Start ou Exit, rangés par la raison qui le justifie. */
const PHYSICAL: Record<string, string[]> = {
  'en jeu, VPX ou le jeu lit ses propres boutons': [
    '{keys} ou Retour : arrêter · en partie, appui long sur Exit : quitter {game}',
    'La machine Stern ne démarre pas. Appuie sur Exit pour quitter la table.',
    'Appui long sur Exit : {game} fermé, retour au front-end.',
    'Pour revenir à Cyber Pinball : maintiens Exit {seconds} s',
    'Dans le jeu : icône de borne à côté du profil, « Activer », puis la rotation du plateau et les écrans du fronton et du DMD. Cyber Pinball ne peut pas le faire à sa place : ces réglages sont chiffrés. Ferme ensuite le jeu (Exit tenu) et relance la table.',
    'En partie, les deux MagnaSave ensemble ouvrent le menu de BAM pour régler la vue : les flippers changent la valeur, les MagnaSave choisissent la ligne, Start valide et Exit le ferme. BAM enregistre lui-même la vue de la table.',
    'Intensité de la vue 3D : {v}. Bouge la tête pour juger ; Start pour la suivante.',
    '{lead} · Appuie sur Start',
    'Attends « Pars ! » pour appuyer sur Start',
    'Appuie sur Start une fois par joueur.',
    'Appuie sur Start : les autres joueurs sont ajoutés tout seuls.',
    'S’il manque un joueur, appuie sur Start.',
    'Parti avec « Jouer » et deux appuis sur Start ? « Qui a joué ? » s’affiche après la partie, et le bilan se corrige.',
    '{why} ; chacun appuie sur Start à « Pars ! », et son score compte s’il entre au tableau d’honneur',
    'Ce que VPX reçoit en partie : flippers, Start, crédit, lanceur…',
    'Crédit + Start',
    'Appuie sur Crédit et Start en même temps',
    'Tu tiens Crédit : ajoute Start.',
    'Tu tiens Start : ajoute Crédit.',
    'Boutons Crédit et Start de la borne',
    'Maintenir Exit 1 s',
    'Start ; valider dans le menu de VPX',
    'Les flippers posent la page sur le plateau ou sur le backglass, les MagnaSave la tournent, Start ou Exit reprennent la partie.',
    '{n} s de son seulement après Start{where}',
  ],
  'jeu lancé de la grille Jeux (dont Diapason) ou application ouverte : boutons du jeu': [
    'Start',
    'Exit',
    'Start et Lanceur',
    'Exit, appui bref',
    'Exit maintenu 1 s',
    'Exit maintenu quitte le jeu et ramène la roue.',
    'Exit maintenu 1 s pour revenir ici',
    'Exit maintenu : abandonner · Exit : pause',
    'Exit met le morceau en pause et l’abandonne : il garde ce rôle. Choisis un autre bouton.',
    'En jeu, tes boutons de navigation parcourent ses menus et reviennent en arrière ; Exit maintenu 1 s le ferme.',
    'Le site s’ouvre en plein écran dans Microsoft Edge et ton compte y reste connecté. Les boutons de la borne le pilotent, ton téléphone sert de pavé tactile et de clavier, Exit tenu le ferme.',
  ],
  'appui long sur le bouton Start depuis Windows (relance)': [
    'Relance par Start',
    'Relance par Start : oui',
    'Relance par Start : non',
    'Borne dédiée, lancement au démarrage, relance par Start, mode invité',
    'Borne dédiée, lancement au démarrage, relance par Start', // avec les profils locaux : le mode invité est passé dans « Profils de la borne » (Communauté)
    'Start doit être un bouton de joystick (Pinscape, encodeur en mode manette) : relève-le dans l’étape « Boutons »',
    'Appui long ({seconds} s) sur Start : rouvre Cyber Pinball fermé, ou le front-end depuis le bureau Windows',
    'Désactivée : Start ne rouvre pas Cyber Pinball depuis Windows',
    'Libère tous les écrans du PC ; un appui long sur Start, {keys} ou le bouton de Cyber Pinball dans la barre des tâches ramène le front-end',
  ],
  'relevé des boutons : les boutons physiques et les rôles qu’ils prennent': [
    'Boutons relevés : flippers, Start, Exit sur {main} ; {n} bouton facultatif',
    'Boutons relevés : flippers, Start, Exit sur {main} ; {n} boutons facultatifs',
    'Mêmes boutons que flippers, Start et Exit du jeu',
    'mêmes boutons que flippers, Start et Exit du jeu',
    'Flippers : Maj gauche / Maj droite · Start : 1 · Exit : Échap · 1 crédit : 5 · Lanceur : Entrée.',
    'Les flippers et Start sont indispensables : sans eux, on ne peut ni choisir une table ni jouer.',
    'Chaque bouton de la borne, du jeu comme de l’interface, reprend la touche que les encodeurs envoient d’office*',
    'Les flippers, Start et Exit du jeu servent en attendant.',
    'Interface : précédent, suivant, valider, retour sur les flippers, Start et Exit.',
    'Valider, Start',
  ],
  'réglages rapides de la roue : sans MagnaSave, le geste se fait sur les boutons physiques Crédit et Start (wheel-chord.ts)': [
    'Sur la roue, appuie brièvement sur les deux MagnaSave en même temps (Crédit et Start sur une borne sans MagnaSave) : présentation, scores, ordre des tables, logos animés, volumes des vidéos, de la musique et du lancement se règlent aux flippers et à Valider.',
  ],
  'partie à plusieurs : Start fait entrer un joueur de plus, sur la table': [
    'Appuie sur Start',
    'Appuie sur Start pour entrer',
  ],
  'inscription du DMD, et réglage « Start » de WLED : pas des boutons de la borne': [
    'Le cadre de lampes s’allume, la bille traverse l’afficheur, la marque, puis PRESS START',
    'Cyber Pinball dessine l’afficheur en continu : titre, records, PRESS START, horloge, crédits (Valider : média seul)',
    'WLED range 170 LED par univers*',
    '« {name} » : Start {start}, {n} LED',
    'Dans WLED, LED Preferences, le « Start » de chaque bande : {list} ({n} LED en tout).',
  ],
};

const allowed = Object.values(PHYSICAL).flat();
/** Une entrée finie par « * » est le début d'un texte trop long pour être recopié. */
const matches = (entry: string, key: string) => (entry.endsWith('*') ? key.startsWith(entry.slice(0, -1)) : key === entry);
const listed = (key: string) => allowed.some((entry) => matches(entry, key));
const catalog = Object.values(EN_PARTS).flatMap((part) => Object.entries(part));

test('boutons : aucun texte n’annonce Start ou Exit pour naviguer (Valider et Retour)', () => {
  const wrong = [...new Set(catalog.map(([key]) => key).filter((key) => BUTTON.test(key) && !listed(key)))];
  assert.deepEqual(
    wrong,
    [],
    '\nNavigation (roue, menus, fiches, messages) : écris « Valider » et « Retour ».\nSi c’est bien le bouton physique Start ou Exit qui agit, ajoute le texte à PHYSICAL avec sa raison.\n' + wrong.join('\n'),
  );
});

test('boutons : la liste des textes physiques ne garde rien de périmé', () => {
  const stale = allowed.filter((entry) => !catalog.some(([key]) => matches(entry, key)));
  assert.deepEqual(stale, [], `\nTextes disparus, à retirer de PHYSICAL :\n${stale.join('\n')}`);
});

test('boutons : en anglais non plus, « Valider » et « Retour » ne deviennent pas Start ou Exit', () => {
  const wrong = catalog.filter(([key, value]) => /\b(Valider|Retour)\b/.test(key) && !BUTTON.test(key) && /\b(Start|Exit|START|EXIT)\b/.test(value));
  assert.deepEqual(wrong.map(([key, value]) => `${key} → ${value}`), []);
});

test('boutons : aucun nom de bouton écrit en dur sans passer par t()', () => {
  const hard = /\b(key|tag|cab)\s*:\s*(?:[^,{}'\n]*\?[^:\n]*:\s*)?['`](Start|Exit|Valider|Retour)\b/;
  const found = interfaceSources().flatMap((file) =>
    fs
      .readFileSync(path.join(REPO_ROOT, file), 'utf8')
      .split('\n')
      .flatMap((line, i) => (hard.test(line) ? [`${file}:${i + 1} ${line.trim()}`] : [])),
  );
  assert.deepEqual(found, []);
});
