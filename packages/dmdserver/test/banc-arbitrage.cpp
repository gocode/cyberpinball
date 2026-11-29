// Banc de l'arbitre de l'afficheur du dmdserver (src/arbitrage.h), logique pure, horloge injectée.
// Lancé par packages/core/src/test/pup-dmd-arbitrage.test.ts ; sortie : une ligne « ok » ou « ECHEC : … » par cas.

#include <cstdio>
#include <cstdlib>

#include "../src/arbitrage.h"

using serveur::Arbitre;
using serveur::Decision;

static int echecs = 0;

#define VERIFIE(cas, condition)                                \
  do                                                           \
  {                                                            \
    if (condition)                                             \
      std::printf("ok %s\n", cas);                             \
    else                                                       \
    {                                                          \
      std::printf("ECHEC : %s (ligne %d)\n", cas, __LINE__);   \
      echecs++;                                                \
    }                                                          \
  } while (0)

int main()
{
  {
    // Avant : le client le plus récent a l'afficheur, les autres sont ignorés.
    Arbitre a;
    a.Arrive(1);
    VERIFIE("un seul client : appliqué", a.Image(1, false, 0.0) == Decision::Appliquer);
    a.Arrive(2);
    VERIFIE("le plus récent a l'afficheur", a.Image(2, false, 0.1) == Decision::Appliquer);
    VERIFIE("l'ancien est ignoré (une fois le nouveau connu)", a.Image(1, false, 0.2) == Decision::Ignorer);
    bool courant = false;
    a.Part(2, &courant);
    VERIFIE("le départ du courant se sait (écran noirci par le serveur)", courant);
    VERIFIE("l'ancien redevient courant", a.Courant(1));
  }
  {
    // La superposition garde l'afficheur tant qu'elle envoie, le rend ~1 s après.
    Arbitre a(1.0);
    a.Arrive(1);
    a.Image(1, false, 0.0);
    a.Arrive(2); // la superposition arrive : avant sa première image, la table d'avant n'est pas perdue
    VERIFIE("image de la table entre l'arrivée et la première image de la superposition : gardée", a.Image(1, false, 0.01) == Decision::Garder);
    VERIFIE("la superposition prend l'afficheur", a.Image(2, true, 0.02) == Decision::Appliquer);
    VERIFIE("la table redevient la table", a.Courant(1) && !a.Courant(2));
    VERIFIE("la superposition ne compte pas pour une table", a.EstSuperposition(2));
    VERIFIE("image de la table pendant la superposition : gardée, pas appliquée", a.Image(1, false, 0.5) == Decision::Garder);
    VERIFIE("la superposition continue", a.Image(2, true, 1.2) == Decision::Appliquer);
    VERIFIE("trop tôt pour rendre l'afficheur", !a.Rendre(2.0));
    VERIFIE("la table est encore gardée à 2,1 s", a.Image(1, false, 2.1) == Decision::Garder);
    VERIFIE("une seconde sans image : l'afficheur est rendu", a.Rendre(2.3));
    VERIFIE("rendu une seule fois", !a.Rendre(2.4));
    VERIFIE("la table s'affiche de nouveau", a.Image(1, false, 2.5) == Decision::Appliquer);
    VERIFIE("la superposition reprend l'afficheur dès son image suivante", a.Image(2, true, 3.0) == Decision::Appliquer);
    VERIFIE("et rend de nouveau", a.Rendre(4.1));
  }
  {
    // Le client de superposition part : l'afficheur revient tout de suite à la table, sans noircir.
    Arbitre a;
    a.Arrive(1);
    a.Image(1, false, 0.0);
    a.Arrive(2);
    a.Image(2, true, 0.1);
    bool courant = true;
    const bool rendue = a.Part(2, &courant);
    VERIFIE("départ de la superposition active : afficheur rendu", rendue);
    VERIFIE("son départ ne noircit pas l'écran", !courant);
    VERIFIE("la table est appliquée", a.Image(1, false, 0.2) == Decision::Appliquer);
  }
  {
    // Une superposition sans table : elle seule parle, et le départ de la table pendant ce temps ne la gêne pas.
    Arbitre a;
    a.Arrive(1);
    a.Image(1, false, 0.0);
    a.Arrive(2);
    a.Image(2, true, 0.1);
    bool courant = false;
    a.Part(1, &courant);
    VERIFIE("la table part pendant la superposition", courant);
    VERIFIE("la superposition garde l'afficheur", a.Image(2, true, 0.3) == Decision::Appliquer);
    VERIFIE("sans table, rien à rejouer mais l'afficheur est rendu", a.Rendre(1.5));
  }
  {
    // Une table qui arrive pendant la superposition (le front-end revient) prend la table mais pas l'afficheur.
    Arbitre a;
    a.Arrive(1);
    a.Image(1, false, 0.0);
    a.Arrive(2);
    a.Image(2, true, 0.1);
    a.Arrive(3);
    VERIFIE("une nouvelle table pendant la superposition est gardée", a.Image(3, false, 0.2) == Decision::Garder);
    VERIFIE("l'ancienne table est remplacée", a.Image(1, false, 0.3) == Decision::Ignorer);
    VERIFIE("la superposition garde l'afficheur", a.Image(2, true, 0.4) == Decision::Appliquer);
    VERIFIE("la nouvelle table l'a ensuite", a.Rendre(1.5) && a.Image(3, false, 1.6) == Decision::Appliquer);
  }
  {
    // Un client qui n'a jamais été vu est ignoré.
    Arbitre a;
    VERIFIE("client inconnu ignoré", a.Image(9, false, 0.0) == Decision::Ignorer);
  }
  std::printf(echecs ? "ECHEC : %d cas\n" : "tout va bien\n", echecs);
  return echecs ? 1 : 0;
}
