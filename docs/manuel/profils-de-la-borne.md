[English](../manual/cabinet-profiles.md) · Français · [Sommaire du manuel](../manuel.md)

## Profils de la borne

À plusieurs sur la même borne, chaque joueur garde ses scores, ses favoris et son niveau.
Les profils se gèrent dans Menu système > Communauté > Profils de la borne.
Tant que tu n'ajoutes personne, rien ne change : pas de « Qui joue ? », et ta carte de joueur comme tes scores restent ceux d'avant.
Tes réglages, tes scores, ton niveau, tes favoris, ton compte en ligne, tes amis et ton contrôle parental sont déjà dans le profil principal.

### Les quatre rôles

- **Principal** : le premier profil, unique.
  Lui seul crée un profil, en supprime un ou change son rôle, et il détient le code PIN.
  Il décide aussi si un autre profil peut se mettre en ligne, changer de nom et de portrait, ou choisir son PIN.
  S'il le permet, les autres peuvent ajouter un profil, toujours de rôle Enfant.
- **Adulte** : il joue, a ses scores, ses favoris, son niveau, et règle sa propre expérience.
  Il ouvre le Menu système et les médaillons de la roue qui ne sont pas des tables (Communauté, Juke-box, Jeux, Applications, Arène, Collections).
  Les réglages de la borne (écrans, commandes, VPX, démarrage, ajout de tables) et la gestion des profils ne s'ouvrent qu'au profil principal, ou à un Adulte qui donne le PIN du profil principal ; le PIN donné ne vaut que jusqu'au changement de joueur.
- **Enfant** : il joue avec des restrictions que choisit le profil principal (voir plus bas).
  Il n'a jamais de PIN, n'ouvre jamais le Menu système et ne publie aucun score en ligne.
- **Invité** : le [mode invité](mode-invite.md), qui est un profil comme les autres, avec les mêmes limites qu'avant.

### Qui joue ?

Dès qu'il existe un second profil, « Qui joue ? » s'affiche au démarrage.
Tant que tu n'as pas choisi ton profil, aucun écran ne montre de table (plateau, fond, DMD, topper) : tu vois seulement le logo Cyber Pinball, et rien de ta bibliothèque n'est lu avant ton choix.
Pour changer de joueur : la carte en haut de l'écran, « Changer de profil » en tête de Communauté, ou « Changer de joueur » dans « Quitter ou éteindre ».
Le tableau des scores montre alors « La famille », les joueurs de la borne entre eux.
Si un code PIN protège la borne, il est demandé pour reprendre le profil principal.
Un code refusé dit toujours pourquoi : code faux, trop d'essais (avec les secondes qui restent) ou vérification déjà en cours.
On sort aussi du mode invité par « Qui joue ? », en choisissant un profil.

### Le code PIN

Le PIN est celui du [contrôle parental](controle-parental.md) : un seul code à retenir, avec les mêmes essais limités.
Il se crée, se change et se retire seulement depuis le profil principal.
Tant qu'aucun PIN n'existe, la borne n'est pas protégée : un profil Adulte entre dans les réglages et la gestion des profils sans rien demander, avec le rappel « Aucun PIN du profil principal : la borne n'est pas protégée ».
Dès qu'un PIN existe, l'Adulte doit le donner ; l'Enfant et l'Invité restent refusés.
La section du PIN dit à un Adulte de passer sur le profil principal pour le choisir.

### Restrictions d'un profil Enfant

Dans Profils et contrôle parental > Restrictions, le profil principal choisit pour chaque Enfant :
- les tables permises, une à une ou par collection ; le contrôle parental peut aussi masquer des tables par profil ;
- le réseau : aucun (tout est coupé), amis seulement ou complet ;
- le Juke-box, YouTube dans le Juke-box, Edge et les applications ;
- le délai du PIN.

Les rubriques et médaillons fermés restent visibles, grisés, avec un cadenas.
En valider un explique pourquoi, ce qui reste ouvert, et propose « Ouvrir avec le PIN du profil principal » pour cette fois seulement ; tout se referme au changement de joueur ou après l'inactivité.
Un profil Enfant qui n'a pas le droit de jouer une table reste affiché dans le choix des joueurs d'une partie à plusieurs, avec la raison.

### Une identité en ligne par profil

Un profil ajouté peut avoir sa propre identité en ligne : ses amis, ses messages, son niveau et ses classements, à part des tiens.
Il prend le nom et le portrait du profil.
Tant que tu ne le mets pas en ligne, il ne se connecte à rien, et un seul profil de la borne est en ligne à la fois.
Les scores d'un Enfant, d'un invité et d'un profil jamais mis en ligne ne partent pas au classement mondial.

Voir aussi [Jouer à plusieurs sur la borne](jouer-a-plusieurs-sur-la-borne.md) et [Mon compte](mon-compte.md).
