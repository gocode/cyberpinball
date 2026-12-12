// license:GPLv3+
//
// Géométrie du score dessiné par-dessus l'écran DMD d'un PuP-Pack (pup-dmd.cpp), sans VPX : lire le rectangle donné par
// Cyber Pinball et ramener un rectangle de la surface du rendu des scores dans celui de la surface de PUP.
//
// Cyber Pinball (app/src/dmd-score.ts) passe le rectangle du score par la variable d'environnement de VPX
// CYBERPINBALL_PUP_SCORE : « gauche,haut,droite,bas » en millièmes de la fenêtre du DMD (« 20,540,970,960 »).

#pragma once

#include <cstdlib>

namespace cyberpinball::pupscore
{

/** Le rectangle du score, en fractions de la fenêtre (0 à 1). */
struct Rectangle
{
   float gauche = 0.f, haut = 0.f, droite = 1.f, bas = 1.f;
   float largeur() const { return droite - gauche; }
   float hauteur() const { return bas - haut; }
};

/** « 20,540,970,960 » : quatre entiers en millièmes ; faux (et `sortie` intacte) si le texte ne tient pas debout. */
inline bool lire(const char* texte, Rectangle& sortie)
{
   if (!texte || !*texte)
      return false;
   long v[4] = {};
   const char* p = texte;
   for (int i = 0; i < 4; i++)
   {
      char* fin = nullptr;
      v[i] = std::strtol(p, &fin, 10);
      if (fin == p)
         return false;
      p = fin;
      while (*p == ' ')
         p++;
      if (i < 3)
      {
         if (*p != ',')
            return false;
         p++;
      }
   }
   if (*p)
      return false;
   if (v[0] < 0 || v[1] < 0 || v[2] > 1000 || v[3] > 1000 || v[2] - v[0] < 40 || v[3] - v[1] < 40)
      return false;
   sortie = { v[0] / 1000.f, v[1] / 1000.f, v[2] / 1000.f, v[3] / 1000.f };
   return true;
}

/**
 * Un rectangle (x, y, l, h) de la surface du rendu des scores (srcL × srcH) vers celle de PUP (pupL × pupH) : la surface
 * du rendu des scores tient dans le rectangle du score.
 */
inline void ramener(const Rectangle& r, float srcL, float srcH, float pupL, float pupH, float x, float y, float l, float h, float& X, float& Y, float& L, float& H)
{
   const float sl = srcL > 0.f ? srcL : 1.f;
   const float sh = srcH > 0.f ? srcH : 1.f;
   X = (r.gauche + x / sl * r.largeur()) * pupL;
   Y = (r.haut + y / sh * r.hauteur()) * pupH;
   L = l / sl * r.largeur() * pupL;
   H = h / sh * r.hauteur() * pupH;
}

} // namespace cyberpinball::pupscore
