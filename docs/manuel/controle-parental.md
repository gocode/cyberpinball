[English](../manual/parental-controls.md) · Français · [Sommaire du manuel](../manuel.md)

## Contrôle parental

Facultatif, désactivé au départ : Menu système > Ma borne > Contrôle parental.
Tu y choisis un code PIN à quatre chiffres, puis tu protèges des collections entières ou des tables une par une.
- **Saisie du code** : sur la borne, les flippers font défiler le chiffre de 0 à 9, Valider confirme un chiffre, Retour annule.
  Après cinq erreurs, il faut attendre une minute entre les essais, même après un redémarrage.
  Le code n'est jamais stocké en clair (empreinte scrypt avec un sel aléatoire).
- **Ce qui est protégé** : une collection protégée couvre toutes ses tables, aussi dans Toutes, Favoris, Récentes ou une autre collection.
  La protection d'une table suit son dossier quand tu remplaces son fichier de jeu.
- **Déverrouillage** : un code correct ouvre la table ou la collection demandée jusqu'à un changement de collection, un verrouillage manuel (« Reverrouiller maintenant »), le mode invité, un redémarrage ou le délai d'inactivité choisi (2, 5, 15 ou 30 minutes).
  Une partie en cours n'est jamais interrompue par un reverrouillage.
- **Ce que voit l'enfant** : les tables protégées n'apparaissent pas dans la Table surprise ni dans le défilement au repos, et leurs médias et leur chargement laissent place aux visuels de la borne tant qu'elles sont verrouillées.
  Un réglage les masque complètement de la roue (« Collections protégées : masquées »), ou les laisse avec un cadenas.
- **Mode invité** : il garde ses restrictions et ne peut pas ouvrir les éléments protégés (voir [Mode invité](mode-invite.md#mode-invité)).
- **Téléphone** : il continue de piloter les éléments ordinaires, mais ni les éléments protégés ni le menu du contrôle parental, qui se règle seulement sur la borne.
- **Supprimer le code PIN** : Paramètres du contrôle parental > Supprimer le code PIN.
  Sans PIN, « Qui joue ? » ouvre le profil principal sans rien demander.
  Si un profil Enfant existe, l'écran de confirmation te prévient qu'il pourra passer sur le profil principal.
- **Profils** : ce PIN est aussi celui du profil principal (voir [Profils de la borne](profils-de-la-borne.md)) ; il s'affiche à la bonne taille sur un plateau 4K.
- **Code perdu ou fichier illisible** : ferme Cyber Pinball, garde une copie de `controle-parental.json` (dossier des données), retire-le, relance, choisis un nouveau code et remets tes protections.
- **Limite** : la protection ne s'applique qu'aux accès depuis Cyber Pinball ; limite aussi l'accès à Windows, à Steam et aux autres front-ends.

Merci à lechable472-cloud pour cette fonction (voir [Crédits de la communauté](credits-de-la-communaute.md#crédits-de-la-communauté)).
