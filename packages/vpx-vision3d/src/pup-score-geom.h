// license:GPLv3+
//
// Géométrie du score dessiné par-dessus l'écran DMD d'un PuP-Pack (pup-dmd.cpp), sans VPX : lire le rectangle donné par
// Cyber Pinball et ramener un rectangle de la surface du rendu des scores dans celui de la surface de PUP.
//
// Cyber Pinball (app/src/dmd-score.ts) passe le rectangle du score par la variable d'environnement de VPX
// CYBERPINBALL_PUP_SCORE : « gauche,haut,droite,bas » en millièmes de la fenêtre du DMD (« 20,540,970,960 »), et ce que
// la fenêtre montre par CYBERPINBALL_PUP_SCORE_MODE. Les deux changent pendant la partie par le fichier nommé dans
// CYBERPINBALL_PUP_SCORE_DIRECT (fichier-direct.h) : « pid <pid de VPX> », « mode both|pack|score », « zone g,h,d,b ».

#pragma once

#include <cstdlib>
#include <string>
#include <string_view>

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

/** Ce que montre la fenêtre du DMD : le PuP-Pack et le score dessus, le pack seul, ou le score seul. */
enum class Montre
{
   LesDeux,
   Pack,
   Score
};

inline const char* nom(Montre m)
{
   return m == Montre::LesDeux ? "both" : m == Montre::Pack ? "pack" : "score";
}

/** « both », « pack » ou « score » ; faux (et `sortie` intacte) pour tout autre mot. */
inline bool lireMontre(std::string_view mot, Montre& sortie)
{
   for (const Montre m : { Montre::LesDeux, Montre::Pack, Montre::Score })
      if (mot == nom(m))
      {
         sortie = m;
         return true;
      }
   return false;
}

/**
 * Le réglage écrit par Cyber Pinball pendant la partie. Faux, rien n'est touché : fichier absent, ou écrit pour un autre
 * VPX (pid). Une ligne illisible laisse la valeur en place.
 */
inline bool lireDirect(std::string_view texte, unsigned long pid, Montre& montre, Rectangle& zone, bool& zoneLue)
{
   bool aNous = false;
   for (bool premiere = true; !texte.empty(); premiere = false)
   {
      const size_t fin = texte.find('\n');
      std::string_view ligne = texte.substr(0, fin);
      texte = fin == std::string_view::npos ? std::string_view {} : texte.substr(fin + 1);
      if (!ligne.empty() && ligne.back() == '\r')
         ligne.remove_suffix(1);
      if (premiere)
      {
         if (ligne.substr(0, 4) != "pid " || std::strtoul(std::string(ligne.substr(4)).c_str(), nullptr, 10) != pid)
            return false;
         aNous = true;
      }
      else if (ligne.substr(0, 5) == "mode ")
         lireMontre(ligne.substr(5), montre);
      else if (ligne.substr(0, 5) == "zone ")
         zoneLue = lire(std::string(ligne.substr(5)).c_str(), zone) || zoneLue;
   }
   return aNous;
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

/**
 * La même chose pour un afficheur (DrawDisplay, DrawSegDisplay) : VPX y compte les y depuis le BAS de la surface, alors
 * que DrawImage les compte depuis le haut (Renderer::DrawMatrixDisplay : 1 - y / srcHeight ; B2SRenderer pose ses
 * afficheurs à srcHeight - (y + h)). Le rendu des scores centre les siens, rien ne s'y voit ; avec ramener(), un score
 * voulu en bas du pack sortait en haut, cadre du pack vide (The Big Lebowski, 12/12/2026).
 */
inline void ramenerAfficheur(const Rectangle& r, float srcL, float srcH, float pupL, float pupH, float x, float y, float l, float h, float& X, float& Y, float& L, float& H)
{
   const Rectangle retourne { r.gauche, 1.f - r.bas, r.droite, 1.f - r.haut };
   ramener(retourne, srcL, srcH, pupL, pupH, x, y, l, h, X, Y, L, H);
}

} // namespace cyberpinball::pupscore
