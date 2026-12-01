// Catalogue anglais : exclusion de VPX de l'analyse de Defender (defender.ts, defender-menu.ts, health.ts).
// Clé : le texte français tel qu'il est passé à t() ou tn().
export const messages: Record<string, string> = {
  // Constat de la table
  'L’antivirus de Windows ralentit cette table': 'Windows antivirus is slowing this table down',
  'L’antivirus {name} ralentit cette table': 'The {name} antivirus is slowing this table down',
  'Un antivirus ralentit cette table': 'An antivirus is slowing this table down',
  'Pendant ces arrêts, VPX attendait dans {module} ({share} % des relevés) : l’antivirus analyse le code que le script de la table compile pendant la partie.':
    'During these stops, VPX was waiting in {module} ({share}% of samples): the antivirus scans the code the table script compiles during the game.',
  'Pendant ces arrêts, VPX attendait dans {module} ({share} % des relevés) : Defender analyse le code que le script de la table compile pendant la partie.':
    'During these stops, VPX was waiting in {module} ({share}% of samples): Defender scans the code the table script compiles during the game.',
  'Cyber Pinball ne change pas les réglages de {name} : exclus VPX de son analyse dans ses réglages, ou réponds-lui que tu fais confiance à ce dossier.':
    'Cyber Pinball does not change the settings of {name}: exclude VPX from its scans in its settings, or tell it you trust this folder.',
  'Cyber Pinball ne change pas les réglages d’un autre antivirus : exclus VPX de son analyse dans ses réglages.':
    'Cyber Pinball does not change the settings of another antivirus: exclude VPX from its scans in its settings.',
  'L’exclusion posée n’a rien changé à cette partie : retire-la.': 'The exclusion did not change anything in this game: remove it.',
  'Exclure VPX de l’analyse de Defender': 'Exclude VPX from Defender scans',
  'Retirer l’exclusion de VPX': 'Remove the VPX exclusion',
  // Avant le Oui
  'Defender n’analysera plus ce que fait VPX, dont les scripts des tables. N’installe que des tables de sources sûres. Tu pourras retirer l’exclusion dans Santé.':
    'Defender will no longer scan what VPX does, including table scripts. Only install tables from trusted sources. You can remove the exclusion in Health.',
  'La demande de Windows se valide au clavier de la borne (Alt+O pour Oui) : la télécommande du téléphone montre cet écran, mais ne peut pas répondre à la place du clavier.':
    'Windows\' prompt is answered on the cabinet keyboard (Alt+O for Yes): the phone remote shows this screen but cannot answer in place of the keyboard.',
  // Proposition
  'Defender a ralenti {table} ({n} à-coups). Exclure VPX de son analyse ?': 'Defender slowed down {table} ({n} stutters). Exclude VPX from its scans?',
  'L’antivirus de Windows ralentit la table': 'Windows antivirus is slowing the table down',
  'Oui, exclure VPX': 'Yes, exclude VPX',
  'Plus tard': 'Later',
  'Je te le reproposerai après quelques parties touchées': 'I will offer it again after a few affected games',
  'Ne plus proposer': 'Do not offer again',
  'Seul le constat reste dans Santé': 'Only the finding stays in Health',
  'Ce que ça change': 'What this changes',
  // Écran de Defender
  'Defender': 'Defender',
  'Quand le script d’une table compile du code pendant la partie, l’antivirus de Windows l’analyse et peut arrêter l’image. Cyber Pinball le mesure : il ne regarde jamais quels antivirus sont installés.':
    'When a table script compiles code during the game, Windows antivirus scans it and can stall the picture. Cyber Pinball measures it: it never looks at which antiviruses are installed.',
  'Defender a ralenti {table}': 'Defender slowed down {table}',
  '{n} à-coup à la dernière partie touchée': '{n} stutter in the last affected game',
  '{n} à-coups à la dernière partie touchée': '{n} stutters in the last affected game',
  'Retirer l’exclusion': 'Remove the exclusion',
  'Defender analysera de nouveau VPX et les scripts des tables. {hint}': 'Defender will scan VPX and table scripts again. {hint}',
  'VPX est exclu de l’analyse de Defender': 'VPX is excluded from Defender scans',
  'La prochaine partie mesurée dira si Defender ralentissait bien la table.': 'The next measured game will tell whether Defender was really slowing the table down.',
  'L’exclusion est retirée': 'The exclusion is removed',
  'Defender : {error}': 'Defender: {error}',
  'VPX n’est pas exclu de l’analyse de Defender': 'VPX is not excluded from Defender scans',
  'L’exclusion posée vise une autre version de VPX': 'The exclusion applies to another version of VPX',
  'VPX est exclu de l’analyse de Defender : la partie suivante a confirmé que ça marche': 'VPX is excluded from Defender scans: the next game confirmed it works',
  'VPX est exclu, mais Defender a encore ralenti une partie : l’exclusion ne sert à rien ici': 'VPX is excluded, but Defender still slowed a game down: the exclusion is useless here',
  'VPX est exclu de l’analyse de Defender : la prochaine partie mesurée le confirmera': 'VPX is excluded from Defender scans: the next measured game will confirm it',
  // Santé
  'Voir l’exclusion de VPX': 'See the VPX exclusion',
  'À poser si Defender ralentit des tables : Cyber Pinball le mesure à chaque partie': 'Set it if Defender slows tables down: Cyber Pinball measures it every game',
  '{table} : {n} à-coup à la dernière partie touchée': '{table}: {n} stutter in the last affected game',
  '{table} : {n} à-coups à la dernière partie touchée': '{table}: {n} stutters in the last affected game',
  'La partie suivante a confirmé que ça marche': 'The next game confirmed it works',
  'La prochaine partie mesurée le confirmera': 'The next measured game will confirm it',
  'L’exclusion de VPX ne sert à rien ici': 'The VPX exclusion is useless here',
  'Defender a encore ralenti une partie : retire-la': 'Defender still slowed a game down: remove it',
  'L’exclusion de VPX vise une autre version': 'The VPX exclusion applies to another version',
  'Une seule autorisation la remplace par celle de la version installée': 'One authorization replaces it with the installed version\'s',
  'Defender ralentit des tables': 'Defender is slowing tables down',
};
