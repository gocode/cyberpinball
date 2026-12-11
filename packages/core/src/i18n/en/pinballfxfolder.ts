// Catalogue anglais : Pinball FX depuis un dossier du jeu choisi à la main (packages/core/src/pinballfx-folder.ts,
// app/src/pinballfx-folder-ui.ts, branchements dans app/src/library.ts et app/src/frontend.ts).
// Clé : le texte français tel qu'il est passé à t() ou tn(). Les textes communs avec Pinball FX3 sont dans pinballfx3folder.ts.
export const messages: Record<string, string> = {
  // packages/core/src/pinballfx-folder.ts
  '« {dir} » : pas de « {exe} » ici. Choisis le dossier qui contient l’exécutable de {game}.': '"{dir}": no "{exe}" here. Choose the folder that holds the {game} executable.',
  '« {dir} » : l’exécutable est là, mais aucun contenu du jeu dans {paks} : copie incomplète ?': '"{dir}": the executable is there, but there’s no game content in {paks}: incomplete copy?',
  'pas de « {exe} » ici': 'no "{exe}" here',
  'aucun contenu du jeu dans {paks}': 'no game content in {paks}',
  '{game} a été lancé depuis le dossier choisi ({dir}), par son exécutable. S’il exige sa boutique, il refuse de s’ouvrir ainsi : « Oublier ce dossier » (Ajouter une table > Tables de {game}) revient au jeu de Steam ou d’Epic. Sinon, vérifie que le mode borne est activé dans le jeu et que la table est achetée sur ton compte.':
    '{game} was started from the chosen folder ({dir}), from its executable. If it requires its store, it refuses to open this way: "Forget this folder" (Add a table > {game} tables) goes back to the Steam or Epic game. Otherwise, check that cabinet mode is enabled in the game and that the table is bought on your account.',
  // app/src/frontend.ts
  '{game} est introuvable sur ce PC. Menu système > Tables > Ajouter une table > « Tables de {game} » : l’installer avec Steam ou Epic, ou choisir le dossier du jeu.':
    '{game} can’t be found on this PC. System menu > Tables > Add a table > "{game} tables": install it with Steam or Epic, or choose the game folder.',
  // app/src/library.ts
  'Introuvable sur ce PC : l’installer avec {store}, ou choisir le dossier du jeu': 'Not found on this PC: install it with {store}, or choose the game folder',
  'Ni Steam ni Epic sur ce PC : choisir le dossier du jeu, ou installer l’un des deux puis {game}': 'Neither Steam nor Epic on this PC: choose the game folder, or install one of them then {game}',
  'Dossier de Pinball FX': 'Pinball FX folder',
  'Dossier de Pinball FX Midnight': 'Pinball FX Midnight folder',
  'Dossier choisi à la main : {dir}': 'Folder chosen by hand: {dir}',
  // app/src/pinballfx-folder-ui.ts
  'Dossier choisi à la main, copie d’Epic · les parties se lancent par son exécutable': 'Folder chosen by hand, Epic copy · games start from its executable',
  'Installé par Epic · les parties se lancent par son exécutable': 'Installed by Epic · games start from its executable',
  'Téléchargement en cours dans Steam : ses tables se lancent une fois le jeu installé': 'Downloading in Steam: its tables start once the game is installed',
  'Ni dans Steam, ni dans Epic, ni dans un dossier choisi : l’installer, ou choisir le dossier du jeu.': 'Neither in Steam, in Epic nor in a chosen folder: install it, or choose the game folder.',
  'Celui de « {exe} », pour lancer une copie hors de Steam (Epic, autre disque) par son exécutable': 'The one with "{exe}", to start a copy outside Steam (Epic, another drive) from its executable',
  'Revenir au jeu installé par {store}': 'Go back to the game installed by {store}',
  'Dossier oublié : les parties passent de nouveau par {store}.': 'Folder forgotten: games go through {store} again.',
  'Les parties se lancent par « {exe} », sans passer par Steam ; si le jeu exige sa boutique, c’est lui qui refusera de s’ouvrir.': 'Games start from "{exe}", without going through Steam; if the game requires its store, it’s the game that will refuse to open.',
  // DOFLinx (doflinx.ts, doflinx-run.ts)
  '{file} introuvable dans {dir} : DOFLinx ne saura pas quel jeu suivre.': '{file} not found in {dir}: DOFLinx won’t know which game to follow.',
  'Dans {file}, ajoute « {process} » à la ligne {key}=, puis relance DOFLinx.': 'In {file}, add "{process}" to the {key}= line, then restart DOFLinx.',
  'Copie {dll} (dossier de DOFLinx) dans {dir}.': 'Copy {dll} (from the DOFLinx folder) into {dir}.',
  'Déjà lancé : Cyber Pinball le laisse tourner': 'Already running: Cyber Pinball leaves it running',
  'Lancé avant chaque partie, fermé après': 'Started before each game, closed afterwards',
  'ses réglages pour ce jeu ne sont pas documentés : rien n’est vérifié': 'its settings for this game aren’t documented: nothing is checked',
  'sa configuration pour ce jeu est en place ; active aussi DOFLinx dans les réglages du jeu (onglet Cabinet)': 'its setup for this game is in place; also turn DOFLinx on in the game’s settings (Cabinet tab)',
  'DOFLinx : à régler': 'DOFLinx: to set up',
};
