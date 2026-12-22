// Catalogue anglais : autres versions de VPX (autres-vpx.ts, autres-vpx-menu.ts, fiche et installation d'une table).
// Clé : le texte français tel qu'il est passé à t() ou tn().
export const messages: Record<string, string> = {
  // Ce que Cyber Pinball ne fait pas pour une table jouée avec un autre VPX
  'réalité virtuelle': 'virtual reality',
  'réglage de l’affichage en partie': 'in-game display adjustment',
  'partie entre amis': 'games with friends',
  'Vision 3D': '3D vision',
  'réglages de VPX de Cyber Pinball (écrans, DMD réel, boutons)': 'Cyber Pinball’s VPX settings (screens, real DMD, buttons)',
  'préparation des PuP-Packs': 'PuP-Pack preparation',
  'Pas de {limits} pour ces tables.': 'No {limits} for these tables.',
  // Copie de VPX gérée par Cyber Pinball (vpx-gere.ts)
  '{vpx} n’a pas pu être installé : {reason}': '{vpx} could not be installed: {reason}',
  '{vpx} ne trouve pas {list}': '{vpx} cannot find {list}',
  'Ces composants s’inscrivent dans Windows pour chaque architecture, et cette version de VPX est en {bits} bits. Installe-les en {bits} bits (VPinMAME, B2S Server) : sans eux, la table se lance sans ROM ni fond.':
    'These components are registered in Windows for each architecture, and this VPX version is {bits}-bit. Install them in {bits}-bit (VPinMAME, B2S Server): without them the table starts with no ROM or backglass.',
  // Exécutable proposé
  'Ce n’est pas l’exécutable de VPX (VPinballX64.exe, VPinballX.exe…).': 'This is not the VPX executable (VPinballX64.exe, VPinballX.exe…).',
  'Fichier illisible.': 'Unreadable file.',
  'Version de VPX introuvable dans ce fichier : seul VPX 10 se lance depuis Cyber Pinball.': 'No VPX version found in this file: only VPX 10 can be launched from Cyber Pinball.',
  'C’est la version que Cyber Pinball utilise déjà : ses tables n’y perdraient que les fonctions de Cyber Pinball.':
    'This is the version Cyber Pinball already uses: its tables would only lose Cyber Pinball’s features.',
  '{own} lit les mêmes tables : elles se jouent avec lui, avec toutes ses fonctions.': '{own} reads the same tables: they are played with it, with all its features.',
  // Partie refusée
  '{vpx} introuvable': '{vpx} not found',
  'Il a été déplacé ou désinstallé. Pour jouer cette table avec le VPX de Cyber Pinball : Gérer la table, puis « Jouée avec {vpx} ».':
    'It was moved or uninstalled. To play this table with Cyber Pinball’s VPX: Manage table, then “Played with {vpx}”.',
  'Réglage de l’affichage impossible avec {vpx}': 'Display adjustment not available with {vpx}',
  'Cette table est jouée avec {vpx}, réglé hors de Cyber Pinball : son affichage se règle dans ce VPX.': 'This table is played with {vpx}, set up outside Cyber Pinball: its display is adjusted in that VPX.',
  'Partie entre amis impossible avec {vpx}': 'Game with friends not available with {vpx}',
  'Une partie entre amis se joue avec le VPX de Cyber Pinball : Gérer la table, puis « Jouée avec {vpx} », pour le choisir.':
    'Games with friends are played with Cyber Pinball’s VPX: Manage table, then “Played with {vpx}”, to choose it.',
  // Menu système > Ma borne > Émulateurs > VPX > Autres versions de VPX
  'Autres versions de VPX': 'Other VPX versions',
  '{exe} · {tables} (Valider : retirer)': '{exe} · {tables} (Confirm: remove)',
  'aucune table': 'no table',
  'Ajouter {vpx}': 'Add {vpx}',
  'Trouvé sur ce PC : {exe}': 'Found on this PC: {exe}',
  'Ajouter un autre VPX…': 'Add another VPX…',
  'Choisir son exécutable (VPinballX64.exe…) sur ce PC': 'Choose its executable (VPinballX64.exe…) on this PC',
  'Un VPX déjà installé sur ce PC, pour les tables qui tournent mieux avec lui : il se choisit dans la fiche de chaque table (Gérer la table, « Jouée avec ») et quand une table s’installe.':
    'A VPX already installed on this PC, for the tables that run better with it: it is chosen on each table’s sheet (Manage table, “Played with”) and when a table is installed.',
  'Cyber Pinball le lance avec ses propres réglages (écrans, fronton, DMD). {limits}': 'Cyber Pinball launches it with its own settings (screens, backglass, DMD). {limits}',
  'Retirer {vpx} ?': 'Remove {vpx}?',
  'La table qui l’a choisi sera jouée avec le VPX de Cyber Pinball ; elle le retrouvera s’il est ajouté de nouveau. Rien n’est effacé de ce PC.':
    'The table that chose it will be played with Cyber Pinball’s VPX; it will get it back if it is added again. Nothing is deleted from this PC.',
  'Les {n} tables qui l’ont choisi seront jouées avec le VPX de Cyber Pinball ; elles le retrouveront s’il est ajouté de nouveau. Rien n’est effacé de ce PC.':
    'The {n} tables that chose it will be played with Cyber Pinball’s VPX; they will get it back if it is added again. Nothing is deleted from this PC.',
  'Aucune table ne l’a choisi. Rien n’est effacé de ce PC.': 'No table chose it. Nothing is deleted from this PC.',
  'Autre VPX : choisir son exécutable': 'Other VPX: choose its executable',
  'Ajout d’une autre version de VPX': 'Adding another VPX version',
  'Exécutable de VPX': 'VPX executable',
  'Ce VPX ne peut pas être ajouté': 'This VPX cannot be added',
  'Aucune : toutes les tables sont jouées avec le VPX de Cyber Pinball': 'None: all tables are played with Cyber Pinball’s VPX',
  'Recherche des VPX installés sur ce PC…': 'Looking for VPX installed on this PC…',
  // Fiche de la table et plan d'installation
  'VPX {version} de Cyber Pinball': 'Cyber Pinball’s VPX {version}',
  'VPX de Cyber Pinball': 'Cyber Pinball’s VPX',
  'Jouée avec {vpx}': 'Played with {vpx}',
  '{limits} (Valider : choisir)': '{limits} (Confirm: choose)',
  'Avec toutes les fonctions de Cyber Pinball (Valider : choisir)': 'With all of Cyber Pinball’s features (Confirm: choose)',
  'VPX de cette table': 'This table’s VPX',
  'Le VPX qui joue cette table. Un autre VPX est lancé avec ses propres réglages (écrans, fronton, DMD). {limits}':
    'The VPX that plays this table. Another VPX is launched with its own settings (screens, backglass, DMD). {limits}',
  'Le VPX qui jouera cette table. Un autre VPX est lancé avec ses propres réglages (écrans, fronton, DMD). {limits}':
    'The VPX that will play this table. Another VPX is launched with its own settings (screens, backglass, DMD). {limits}',
  'Avec toutes les fonctions de Cyber Pinball': 'With all of Cyber Pinball’s features',
  'Avec toutes les fonctions de Cyber Pinball · choix actuel': 'With all of Cyber Pinball’s features · current choice',
  '{exe} · choix actuel': '{exe} · current choice',
  'Changer le VPX': 'Change the VPX',
  // Table enregistrée par un VPX plus récent (vpx-format.ts) : médecin, Santé de la borne, installation, partie refusée
  'Table enregistrée par VPX {table}': 'Table saved with VPX {table}',
  '{vpx} ne sait pas ouvrir une table enregistrée par VPX {table} : la partie échouerait.': '{vpx} cannot open a table saved with VPX {table}: the game would fail.',
  '{vpx} sait la jouer : Gérer la table, puis « Jouée avec », pour le choisir.': '{vpx} can play it: Manage table, then “Played with”, to choose it.',
  'Ajoute un VPX {table} ou plus récent (Menu système > Ma borne > Émulateurs > VPX > Autres versions de VPX), puis choisis-le dans Gérer la table, « Jouée avec ».':
    'Add a VPX {table} or newer (System menu > My cabinet > Emulators > VPX > Other VPX versions), then choose it in Manage table, “Played with”.',
  '{vpx} ne peut pas ouvrir cette table': '{vpx} cannot open this table',
  'Elle a été enregistrée par VPX {table}, plus récent.': 'It was saved with VPX {table}, a newer version.',
  'La jouer avec {vpx}': 'Play it with {vpx}',
  'Table enregistrée par VPX {table}, que ce VPX ne sait pas ouvrir : le script n’a pas pu être lu.': 'Table saved with VPX {table}, which this VPX cannot open: the script could not be read.',
  // Menu système > Ma borne > Émulateurs > VPX > « VPX d’essai (bêta) » (vpx-essai-menu.ts)
  'VPX d’essai (bêta)': 'Trial VPX (beta)',
  'VPX {number} (bêta {build})': 'VPX {number} (beta {build})',
  'VPX {number} (bêta)': 'VPX {number} (beta)',
  'VPX {number} de Cyber Pinball': 'Cyber Pinball’s VPX {number}',
  'Mode d’essai : {vpx}': 'Trial mode: {vpx}',
  'Retour à {vpx}': 'Back to {vpx}',
  'Cyber Pinball redémarre pour lancer les parties avec cette version.': 'Cyber Pinball restarts to launch games with this version.',
  'Pas de racine Cyber Pinball : rien à installer.': 'No Cyber Pinball root folder: nothing to install.',
  'Toutes les fonctions de Cyber Pinball, réglages habituels': 'All Cyber Pinball features, usual settings',
  'Toutes les fonctions de Cyber Pinball · choix actuel': 'All Cyber Pinball features · current choice',
  'Réglages de VPX à part · choix actuel': 'Separate VPX settings · current choice',
  'Installé à côté · réglages de VPX à part': 'Installed alongside · separate VPX settings',
  'À télécharger ({size} Mo)': 'To download ({size} MB)',
  'Installation de {vpx}…': 'Installing {vpx}…',
  '{vpx} non installé': '{vpx} not installed',
  'Attention, préversion de VPX : certaines tables ou fonctions de Cyber Pinball peuvent mal marcher avec elle.':
    'Warning, VPX pre-release: some tables or Cyber Pinball features may not work well with it.',
  'Les scores faits avec elle comptent comme les autres : classements, ligue et défis. Tu reviens quand tu veux au VPX de Cyber Pinball, ici même.':
    'Scores made with it count like any others: rankings, league and challenges. You can go back to Cyber Pinball’s VPX at any time, right here.',
  'Elle a ses propres réglages et scores locaux ; tables, médias et ROM restent partagés. Dis-nous ce que tu constates.':
    'It has its own settings and local scores; tables, media and ROMs are shared. Tell us what you notice.',
  'Elle part d’une copie de tes réglages de la {number}. Ce que tu régleras avec elle ne changera rien à la {number}.': 'It starts from a copy of your {number} settings. What you set with it changes nothing in {number}.',
  'Quels réglages pour la bêta ?': 'Which settings for the beta?',
  'La bêta a ses réglages de VPX et de table, séparés de ceux de la {number}. Quel que soit ton choix, la {number} n’est pas touchée et aucun score ne change.': 'The beta has its own VPX and table settings, separate from {number}. Whatever you choose, {number} is left untouched and no score changes.',
  'Garder ceux de la bêta': 'Keep the beta settings',
  'Rien ne change. Ce que tu as réglé depuis avec la {number} ne sera pas dans la bêta.': 'Nothing changes. What you have set since with {number} will not be in the beta.',
  'Reprendre ceux de la {number}': 'Copy the {number} settings',
  'Recopie tes réglages actuels de VPX et de table. Ceux que tu as faits avec la bêta sont remplacés, sans retour possible ici.': 'Copies your current VPX and table settings. Those you made with the beta are replaced, with no way back from here.',
  'Reprise des réglages…': 'Copying settings…',
  'Réglages non repris': 'Settings not copied',
  'Parties lancées avec {vpx}': 'Games launched with {vpx}',
  // Porte de téléchargement (installer/src/series.ts) : la version de la même série prise quand la sienne n'est plus en ligne
  'GitHub est injoignable : vérifie ta connexion à Internet.': 'GitHub cannot be reached: check your Internet connection.',
  'GitHub limite les recherches de version pour le moment : réessaie après {hour}.': 'GitHub is limiting version lookups for now: try again after {hour}.',
  'GitHub limite les recherches de version pour le moment : réessaie dans une heure.': 'GitHub is limiting version lookups for now: try again in an hour.',
  'GitHub ne donne pas la liste des versions (HTTP {status}).': 'GitHub does not give the list of versions (HTTP {status}).',
  'GitHub ne donne pas la liste des versions (réponse illisible).': 'GitHub does not give the list of versions (unreadable answer).',
  '{name} n’a pas de série de versions de secours.': '{name} has no series of replacement versions.',
  'Aucune version de {name} avec empreinte vérifiable n’est en ligne pour le moment.': 'No version of {name} with a verifiable checksum is online right now.',
  '{vpx} installé à la place': '{vpx} installed instead',
  '{old} n’est plus en ligne chez les auteurs de VPX : c’est la {new}, de la même série, qui est installée.': '{old} is no longer online at the VPX authors: the {new}, from the same series, is installed instead.',
  // Choix du VPX de Cyber Pinball ou du VPX d'essai, table par table (vpx-par-table.ts)
  'VPX d’essai {version} (bêta)': 'Trial VPX {version} (beta)',
  'Jouée avec {vpx} (réglage de la borne)': 'Played with {vpx} (cabinet setting)',
  'Préversion de VPX, ses propres réglages · choix actuel': 'Prerelease VPX, its own settings · current choice',
  'Préversion de VPX, ses propres réglages': 'Prerelease VPX, its own settings',
  'Préversion de VPX : ses propres réglages (Valider : choisir)': 'Prerelease VPX: its own settings (Confirm: choose)',
  'Le mode d’essai de la borne s’applique : {vpx}': 'The cabinet’s trial mode applies: {vpx}',
  'Le VPX de Cyber Pinball (mode d’essai de la borne éteint)': 'Cyber Pinball’s VPX (the cabinet’s trial mode is off)',
  'choix actuel': 'current choice',
  'Le VPX qui jouera cette table : celui de Cyber Pinball, ou le VPX d’essai (préversion), qui a ses propres réglages. Les scores comptent avec l’un comme avec l’autre.': 'The VPX that will play this table: Cyber Pinball’s, or the trial VPX (prerelease), which has its own settings. Scores count with either one.',
  'Le VPX qui joue cette table : celui de Cyber Pinball, ou le VPX d’essai (préversion), qui a ses propres réglages. Les scores comptent avec l’un comme avec l’autre.': 'The VPX that plays this table: Cyber Pinball’s, or the trial VPX (prerelease), which has its own settings. Scores count with either one.',
  // Table UnSpike : le VPX d'essai ne démarre pas la machine Stern
  'Table UnSpike : la machine Stern ne démarre pas, jouée avec le VPX de Cyber Pinball': 'UnSpike table: the Stern machine does not start, played with Cyber Pinball’s VPX',
  'Le VPX de Cyber Pinball : UnSpike ne démarre pas avec le VPX d’essai': 'Cyber Pinball’s VPX: UnSpike does not start with the trial VPX',
  'Jouée avec {vpx} (UnSpike ne démarre pas avec le VPX d’essai)': 'Played with {vpx} (UnSpike does not start with the trial VPX)',
  'VPX d’essai : table UnSpike': 'Trial VPX: UnSpike table',
  'Avec le VPX d’essai {vpx}, la machine Stern de cette table ne démarre pas : la table ne finirait jamais de charger. Elle se joue donc toujours avec le VPX de Cyber Pinball, qui la joue très bien.': 'With the trial VPX {vpx}, this table’s Stern machine does not start: the table would never finish loading. So it always plays with Cyber Pinball’s VPX, which plays it very well.',
  'Recommandé pour cette table': 'Recommended for this table',
  'La machine Stern ne démarre pas. Appuie sur Exit pour quitter la table.': 'The Stern machine does not start. Press Exit to leave the table.',
  'La fenêtre de jeu et « {title} » se disputent le premier plan : Cyber Pinball cesse de la reprendre pendant 10 s.': 'The game window and "{title}" are fighting over the foreground: Cyber Pinball stops retaking it for 10 s.',
};
