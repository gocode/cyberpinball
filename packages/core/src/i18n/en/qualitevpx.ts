// Catalogue anglais : pré-réglages de qualité de VPX (app/src/qualite-vpx.ts, Menu système > Ma borne > Émulateurs > VPX).
// Clé : le texte français tel qu'il est passé à t() ou tn().
export const messages: Record<string, string> = {
  'Pré-réglages': 'Presets',
  Auto: 'Auto',
  'Choix actuel': 'Current choice',
  Performance: 'Performance',
  'Équilibré': 'Balanced',
  'Qualité': 'Quality',
  Ultra: 'Ultra',
  'Personnalisé': 'Custom',
  'Auto · actuellement {mode}': 'Auto · currently {mode}',
  'Auto · choisi à la prochaine partie': 'Auto · chosen at the next game',
  'Actuellement : {mode}': 'Currently: {mode}',
  'Choisi d’après la carte graphique et le playfield, puis ajusté après chaque partie d’après le temps de rendu.':
    'Chosen from the graphics card and the playfield, then adjusted after each game from the rendering time.',
  'Léger': 'Light',
  'Le plus fluide : comme Performance, avec l’image calculée à 75 % puis agrandie et des textures plus légères. Moins net : pour une carte graphique qui sature, sur un écran 4K ou une table lourde.':
    'The smoothest: like Performance, with the image computed at 75% then scaled up, and lighter textures. Less sharp: for a graphics card that is maxed out, on a 4K screen or a heavy table.',
  'Anticrénelage rapide, reflets fixes, sans ombrage ni halo. Petite carte graphique, ou grand écran à haute fréquence.':
    'Fast anti-aliasing, static reflections, no shading or glow. Small graphics card, or a large screen at a high refresh rate.',
  'Anticrénelage standard et image affinée, reflets des billes, ombrage fixe. Convient à la plupart des bornes.':
    'Standard anti-aliasing and a sharpened image, ball reflections, static shading. Suits most cabinets.',
  'Comme Équilibré, avec les reflets et l’ombrage qui suivent ce qui bouge. Carte graphique puissante.':
    'Like Balanced, with reflections and shading that follow what moves. Powerful graphics card.',
  'Image calculée en plus haute définition puis réduite : la plus belle, la plus coûteuse. Très grosse carte graphique.':
    'Image computed at a higher resolution then scaled down: the most beautiful, the most demanding. Very large graphics card.',
  'Tes propres réglages (Réglages de VPX) : Cyber Pinball n’y touche pas. Choisis un mode pour reprendre.':
    'Your own settings (VPX settings): Cyber Pinball leaves them alone. Choose a mode to switch back.',
  'Qualité de l’image et fluidité de VPX en un choix, pour toutes les tables ; une table peut garder son propre mode (Par table). Les réglages un par un restent dans Réglages de VPX ; en changer un te fait passer en Personnalisé.':
    'VPX image quality and smoothness in one choice, for every table; a table can keep its own mode (Per table). The individual settings stay in VPX settings; changing one of them switches you to Custom.',
  // Pré-réglage par table (app/src/qualite-vpx-table.ts) : fiche de la table, réglages en partie, Par table.
  'Pré-réglage de VPX':
    'VPX preset',
  'Comme la borne':
    'Same as the cabinet',
  'Comme la borne · {mode}':
    'Same as the cabinet · {mode}',
  'Comme la borne (Auto) · {mode} pour cette table':
    'Same as the cabinet (Auto) · {mode} for this table',
  'Auto pour cette table':
    'Auto for this table',
  'Le choix de Ma borne > Émulateurs > VPX > Pré-réglages, comme les autres tables : {mode}':
    'The choice in My cabinet > Emulators > VPX > Presets, like the other tables: {mode}',
  'Ajusté d’après les parties de cette table seule : plus léger si la carte graphique sature, plus beau quand elle a de la marge.':
    'Adjusted from the games of this table alone: lighter if the graphics card is maxed out, more beautiful when it has headroom.',
  'Tes propres réglages (Réglages de VPX, et Réglages de cette table) : aucun pré-réglage pour cette table.':
    'Your own settings (VPX settings, and Settings for this table): no preset for this table.',
  'Le mode de VPX pour cette table seule ; les autres tables gardent le choix de la borne. Il s’applique à chaque lancement de la table (à la partie suivante si elle est en cours). Prochaine partie : {mode}.':
    'The VPX mode for this table only; the other tables keep the cabinet’s choice. It applies every time the table is launched (at the next game if one is under way). Next game: {mode}.',
  'Les tables qui ne suivent pas le pré-réglage de la borne : un mode choisi pour elles, ou appris par le mode Auto. Choisis-en une pour la changer.':
    'The tables that do not follow the cabinet’s preset: a mode chosen for them, or learnt by Auto mode. Choose one to change it.',
  'Toutes les tables suivent le pré-réglage de la borne. Un mode pour une table seule se choisit sur sa fiche (Pré-réglage de VPX), ou dans les réglages en partie.':
    'Every table follows the cabinet’s preset. A mode for a single table is chosen on its page (VPX preset), or in the in-game settings.',
  '{n} table avec son propre mode':
    '{n} table with its own mode',
  '{n} tables avec leur propre mode':
    '{n} tables with their own mode',
  'Toutes les tables suivent la borne':
    'Every table follows the cabinet',
  'Retenu pour cette table : il s’applique à sa prochaine partie.':
    'Kept for this table: it applies to its next game.',
};
