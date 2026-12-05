// Catalogue anglais : compte YouTube du Juke-box (connexion dans Microsoft Edge, playlists du compte, recherche, lien tapé au clavier). Clé : le texte français tel qu'il est passé à t() ou tn().
export const messages: Record<string, string> = {
  // packages/core/src/youtube-account.ts
  'Vidéos « J’aime »': 'Liked videos',
  'À regarder plus tard': 'Watch later',

  // app/src/youtube-account.ts
  'Compte YouTube': 'YouTube account',
  'Connexion pas vérifiée : Edge n’a pas pu être relu. Rouvre « Compte YouTube » pour réessayer.': 'Sign-in not checked: Edge could not be read. Reopen “YouTube account” to try again.',

  // packages/core/src/youtube-account.ts (bandeau de « Récupérer »)
  'Google refuse la connexion dans le navigateur intégré. Ta connexion YouTube sert aux recherches du Juke-box ; ici, tu navigues sans compte.': 'Google refuses sign-in in the built-in browser. Your YouTube sign-in is used for Juke-box searches; here you browse without an account.',
  'Google refuse la connexion dans le navigateur intégré. Ta connexion YouTube du Juke-box n’est pas encore vérifiée : vois « Compte YouTube ».': 'Google refuses sign-in in the built-in browser. Your Juke-box YouTube sign-in is not checked yet: see “YouTube account”.',
  'Ta connexion YouTube sert aux recherches du Juke-box ; ici, tu navigues sans compte.': 'Your YouTube sign-in is used for Juke-box searches; here you browse without an account.',
  'Connexion YouTube du Juke-box pas encore vérifiée ; ici, tu navigues sans compte.': 'Juke-box YouTube sign-in not checked yet; here you browse without an account.',

  // app/src/catalog.ts, app/src/jukebox-menu.ts
  'connexion pas vérifiée': 'sign-in not checked',
  'À vérifier': 'To check',
  'Connexion pas vérifiée': 'Sign-in not checked',
  'Morceaux et playlists, avec ton compte': 'Tracks and playlists, with your account',
  'Morceaux et playlists, avec ou sans compte': 'Tracks and playlists, with or without an account',
  'Trouvé par la recherche': 'Found by the search',
  'Retour aux résultats': 'Back to results',

  // app/src/jukebox-search.ts
  'Morceaux et playlists à chercher': 'Tracks and playlists to look for',
  'Un artiste, un titre, un genre : tape-le sur le téléphone, puis Envoyer.': 'An artist, a title, a genre: type it on the phone, then Send.',
  'Un artiste, un titre, un genre, une ambiance.': 'An artist, a title, a genre, a mood.',
  'déjà sur la borne': 'already on the cabinet',
  'Playlist YouTube': 'YouTube playlist',
  'Recherche faite avec ton compte YouTube': 'Searched with your YouTube account',
  'Recherche sans compte YouTube': 'Searched without a YouTube account',
  'Recherche des morceaux…': 'Looking for tracks…',
  'Recherche des playlists…': 'Looking for playlists…',
  'YouTube répond en quelques secondes. Rien n’est téléchargé.': 'YouTube answers within a few seconds. Nothing is downloaded.',
  'Recherche impossible': 'Search failed',
  'Aucun morceau trouvé': 'No track found',
  'Aucune playlist trouvée': 'No playlist found',
  'Essaie avec d’autres mots.': 'Try other words.',
  'Montrer': 'Show',
  'Nouvelle recherche': 'New search',
  'Morceaux et playlists': 'Tracks and playlists',
  'ajouter': 'add',
  'importer': 'import',

  // app/src/catalog.ts
  'YouTube (Juke-box)': 'YouTube (Juke-box)',

  // app/src/library.ts
  'Effacer encore une fois pour retirer le début du lien': 'Delete once more to remove the start of the link',

  // app/src/jukebox-menu.ts
  'Taper ou coller un lien': 'Type or paste a link',
  'Au clavier, un lien entier ou l’identifiant ; au téléphone, colle le lien': 'On the keyboard, a whole link or the ID; on the phone, paste the link',
  'Mes playlists YouTube': 'My YouTube playlists',
  'Chercher sur YouTube': 'Search YouTube',
  'Colle un lien entier avec Ctrl+V, ou tape l’identifiant d’une vidéo ou d’une playlist (PL…, OLAK5uy_…). Dans YouTube : Partager, puis Copier le lien.': 'Paste a whole link with Ctrl+V, or type the ID of a video or a playlist (PL…, OLAK5uy_…). In YouTube: Share, then Copy link.',
  'Lien d’un morceau, d’une vidéo ou d’une playlist': 'Link to a song, a video or a playlist',
  'Tes playlists, privées comprises': 'Your playlists, private ones included',
  'Lecture de tes playlists…': 'Reading your playlists…',
  'Playlist personnelle': 'Personal playlist',
  'Playlist de ton compte YouTube': 'Playlist from your YouTube account',
  'Lien tapé ou collé au clavier': 'Link typed or pasted on the keyboard',

  // Connexion dans Microsoft Edge (packages/core/src/youtube-account.ts, app/src/youtube-account.ts)
  'Google refuse la connexion dans le navigateur intégré : connecte-toi dans Microsoft Edge (gestion du Juke-box > « Compte YouTube » > « Se connecter à YouTube »).':
    'Google refuses sign-in in the built-in browser: sign in with Microsoft Edge (Juke-box management > “YouTube account” > “Sign in to YouTube”).',
  'Microsoft Edge est introuvable sur ce PC : il sert à se connecter à YouTube. Installe-le depuis microsoft.com/edge, puis réessaie.':
    'Microsoft Edge cannot be found on this PC: it is used to sign in to YouTube. Install it from microsoft.com/edge, then try again.',
  'Compte YouTube pas connecté': 'YouTube account not signed in',
  'YouTube ne reconnaît plus la connexion : reconnecte-toi dans Edge': 'YouTube no longer recognises the sign-in: sign in again in Edge',
  'Edge refermé sans connexion à YouTube : rien n’a été gardé.': 'Edge closed without a YouTube sign-in: nothing was kept.',
  'Playlist personnelle de ton compte YouTube : connecte le compte (Gestion du Juke-box, Compte YouTube)': 'Personal playlist of your YouTube account: sign the account in (Juke-box management, YouTube account)',
  'Playlist privée : connecte le compte YouTube qui la possède, ou rends-la publique ou non répertoriée': 'Private playlist: sign in the YouTube account that owns it, or make it public or unlisted',

  // app/src/jukebox-menu.ts : écrans du compte
  'Connexion en cours dans Microsoft Edge': 'Signing in with Microsoft Edge',
  'Vérification de la connexion…': 'Checking the sign-in…',
  'Connecté : tes playlists privées, « J’aime » et « À regarder plus tard » sont accessibles': 'Signed in: your private playlists, “Liked videos” and “Watch later” are available',
  'Pas connecté : tes playlists privées, « J’aime » et « À regarder plus tard » restent inaccessibles': 'Not signed in: your private playlists, “Liked videos” and “Watch later” stay out of reach',
  'Pas de connexion à YouTube': 'No YouTube sign-in',
  'Compte YouTube connecté': 'YouTube account signed in',
  'Se reconnecter': 'Sign in again',
  'Rouvre Microsoft Edge, si YouTube ne reconnaît plus la connexion ou pour changer de compte': 'Opens Microsoft Edge again, if YouTube no longer recognises the sign-in or to switch accounts',
  'Se déconnecter': 'Sign out',
  'Efface la connexion gardée par Cyber Pinball (le profil d’Edge du Juke-box)': 'Erases the sign-in kept by Cyber Pinball (the Juke-box’s Edge profile)',
  'Se connecter à YouTube': 'Sign in to YouTube',
  'Microsoft Edge s’ouvre sur l’écran des navigateurs : connecte-toi, puis ferme-le': 'Microsoft Edge opens on the browser screen: sign in, then close it',
  'La connexion se fait dans Microsoft Edge, comme sur n’importe quel PC : Cyber Pinball ne voit jamais ton mot de passe et ne garde que la connexion.':
    'You sign in with Microsoft Edge, as on any PC: Cyber Pinball never sees your password and only keeps the sign-in.',
  'Déconnecté : la connexion gardée par Cyber Pinball est effacée.': 'Signed out: the sign-in kept by Cyber Pinball is erased.',
  'Edge est ouvert sur l’écran « {screen} ».': 'Edge is open on the “{screen}” screen.',
  'Edge est ouvert sur l’écran des navigateurs.': 'Edge is open on the browser screen.',
  'Fermeture d’Edge et lecture de la connexion…': 'Closing Edge and reading the sign-in…',
  'Connecte-toi à YouTube avec ton compte Google, puis ferme Edge.': 'Sign in to YouTube with your Google account, then close Edge.',
  'Au téléphone': 'On the phone',
  'Le pavé tactile est la souris d’Edge, le clavier y tape.': 'The touchpad is Edge’s mouse, the keyboard types into it.',
  'Avec les boutons de la borne': 'With the cabinet buttons',
  'Flippers : champ précédent ou suivant · Valider : Entrée · Retour : fermer Edge': 'Flippers: previous or next field · Confirm: Enter · Back: close Edge',
  'J’ai fini': 'I’m done',
  'Ferme Edge et garde la connexion': 'Closes Edge and keeps the sign-in',
  'Ramener Edge devant': 'Bring Edge to the front',
  'Dans Microsoft Edge': 'With Microsoft Edge',
  'Compte YouTube connecté.': 'YouTube account signed in.',
  'Avec la connexion gardée, en lecture seule. Rien n’est téléchargé.': 'With the kept sign-in, read-only. Nothing is downloaded.',

  'Compte YouTube pas connecté : « Compte YouTube », puis « Se connecter à YouTube »': 'YouTube account not signed in: “YouTube account”, then “Sign in to YouTube”',
  'Privées, « J’aime » et « À regarder plus tard » comprises': 'Private ones, “Liked videos” and “Watch later” included',

  // app/src/library.ts : la télécommande dans Edge
  'Connexion à YouTube': 'YouTube sign-in',
  'J’ai fini : fermer Edge': 'I’m done: close Edge',

  // app/src/catalog.ts, app/src/acquire-window.ts
  'connecté dans Edge': 'signed in with Edge',
  'Ses playlists, ou se déconnecter': 'Its playlists, or sign out',
  'Se connecter dans Microsoft Edge, sur l’écran des navigateurs': 'Sign in with Microsoft Edge, on the browser screen',
  'Compte YouTube (Juke-box)': 'YouTube account (Juke-box)',
  'Tes playlists YouTube, privées comprises : connecte-toi dans Microsoft Edge, depuis le compte YouTube du Juke-box.': 'Your YouTube playlists, private ones included: sign in with Microsoft Edge, from the Juke-box YouTube account.',
};
