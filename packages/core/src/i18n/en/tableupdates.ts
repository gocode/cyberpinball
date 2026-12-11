// Catalogue anglais : mises à jour des tables (05/12/2026) — app/src/table-updates.ts, ses pastilles
// (library.ts), la ligne du menu en partie (dmdplace.ts) et sa Nouveauté (news.ts).
// Clé : le texte français tel qu'il est passé à t() ou tn().
export const messages: Record<string, string> = {
  // app/src/library.ts
  '{n} table a une nouvelle version chez VPS': '{n} table has a new version on VPS',
  '{n} tables ont une nouvelle version chez VPS': '{n} tables have a new version on VPS',
  'Tout est à jour · {n} table à confirmer': 'Everything is up to date · {n} table to confirm',
  'Tout est à jour · {n} tables à confirmer': 'Everything is up to date · {n} tables to confirm',
  'Nouvelles versions des tables installées, comparées à la base VPS': 'New versions of installed tables, compared with the VPS database',
  'Mise à jour disponible': 'Update available',
  // app/src/table-updates.ts
  'Base VPS injoignable': 'VPS database unreachable',
  '{n} table à confirmer': '{n} table to confirm',
  '{n} tables à confirmer': '{n} tables to confirm',
  '{n} version possible chez VPS : choisis la tienne une fois': '{n} possible version on VPS: pick yours once',
  '{n} versions possibles chez VPS : choisis la tienne une fois': '{n} possible versions on VPS: pick yours once',
  'À confirmer': 'To confirm',
  'Toutes tes tables sont à jour': 'All your tables are up to date',
  'Comparées à la base VPS à chaque nouvelle version de la base.': 'Compared with the VPS database whenever the database changes.',
  'Aucune table reliée à la base VPS': 'No table linked to the VPS database',
  'Les tables installées depuis le catalogue, ou reconnues dans la base VPS, sont suivies ici.': 'Tables installed from the catalog, or recognised in the VPS database, are followed here.',
  'Dernier essai : {reason}': 'Last attempt: {reason}',
  'Une petite requête : la base n’est téléchargée que si elle a changé': 'One small request: the database is only downloaded if it has changed',
  'Vérification de la base VPS…': 'Checking the VPS database…',
  '{n} mise à jour disponible': '{n} update available',
  '{n} mises à jour disponibles': '{n} updates available',
  'Chaque table est comparée à la base VPS, sans requête par table. Rien n’est téléchargé d’office : valider ouvre la table, puis ce qu’il faut pour sa nouvelle version.':
    'Each table is compared with the VPS database, with no request per table. Nothing is downloaded automatically: confirming opens the table, then what its new version takes.',
  'Version inconnue': 'Unknown version',
  'Publiée le {date}': 'Released on {date}',
  'Chez VPS': 'On VPS',
  'Mise à jour le {date}': 'Updated on {date}',
  'Pourquoi': 'Why',
  'Récupérer la nouvelle version': 'Get the new version',
  'Ce qu’il faut pour cette version : rien n’est téléchargé sans toi': 'What this version takes: nothing is downloaded without you',
  'Ce n’est pas ma version': 'That’s not my version',
  'J’ai cette version': 'I have this version',
  'Ta table est déjà à jour (la version écrite dans le fichier n’a pas été changée par son auteur) : elle sort de la liste jusqu’à une version plus récente': 'Your table is already up to date (its author did not change the version written inside the file): it leaves the list until a newer version comes out',
  'Ta table est déjà à jour : elle sort de la liste des mises à jour jusqu’à une version plus récente': 'Your table is already up to date: it leaves the updates list until a newer version comes out',
  'Tout marquer à jour': 'Mark all as up to date',
  'Tu as déjà la dernière version de cette table : elle sort de la liste jusqu’à une version plus récente': 'You already have the latest version of this table: it leaves the list until a newer version comes out',
  'Tu as déjà la dernière version de ces {n} tables : elles sortent de la liste jusqu’à une version plus récente': 'You already have the latest version of these {n} tables: they leave the list until a newer version comes out',
  'Cyber Pinball ne peut pas vérifier ce qui est installé : il compare à la version que tu dis avoir. Marque tout seulement si tu as déjà les dernières versions. Une version plus récente chez VPS remettra la table dans la liste.': 'Cyber Pinball cannot check what is installed: it compares with the version you say you have. Only mark everything if you already have the latest versions. A newer version on VPS puts the table back in the list.',
  'Oui, marquer cette table à jour': 'Yes, mark this table as up to date',
  'Oui, marquer ces {n} tables à jour': 'Yes, mark these {n} tables as up to date',
  'Choisir parmi les versions de ce jeu chez VPS': 'Choose from this game’s versions on VPS',
  'Probable': 'Likely',
  'Aucune de ces versions': 'None of these versions',
  'Cette table ne sera plus comparée': 'This table will no longer be compared',
  'Quelle version est installée ?': 'Which version is installed?',
  'Plusieurs versions de {game} existent chez VPS. Choisis celle de ta table une fois : ses mises à jour seront ensuite signalées.':
    'Several versions of {game} exist on VPS. Pick your table’s version once: its updates will then be flagged.',
  // packages/core/src/dmdplace.ts (menu en partie)
  'à la fin de la partie': 'at the end of the game',
  'L’écran de mise à jour de cette table s’ouvrira à la fin de la partie. Rien n’est téléchargé sans toi.':
    'This table’s update screen will open at the end of the game. Nothing is downloaded without you.',
  // packages/core/src/systemsearch.ts
  'nouvelle version vps mettre à jour récente': 'new version vps update recent',
  // packages/core/src/news.ts
  'Tes tables à jour': 'Your tables up to date',
  'Une pastille signale les tables dont une nouvelle version est sortie chez VPS, sans rien télécharger.':
    'A dot flags the tables with a new version out on VPS, without downloading anything.',
  'Chaque table est reconnue une fois, d’après son auteur et sa version ; ensuite, la base VPS n’est relue qu’au plus deux fois par jour.':
    'Each table is recognised once, from its author and version; after that, the VPS database is read again at most twice a day.',
  'La pastille mène de l’engrenage à « Tables › Mises à jour des tables » ; elle se voit aussi dans « Toutes les tables », sur la fiche et en partie.':
    'The dot leads from the gear to “Tables › Table updates”; it also shows in “All tables”, on the table’s sheet and in game.',
  'Une fois la liste vue, la pastille s’éteint, même sans rien installer ; seule une version plus récente la rallume. Rien n’est téléchargé sans toi.':
    'Once you have seen the list, the dot goes out, even if you install nothing; only a newer version brings it back. Nothing is downloaded without you.',
  'Menu système › Tables › Mises à jour des tables': 'System menu › Tables › Table updates',
};
