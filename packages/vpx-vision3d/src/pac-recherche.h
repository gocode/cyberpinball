// license:GPLv3+
//
// Plugin « CyberPinballPac » : ce qu'il décide sans VPX ni DLL (essayé par test/banc-pac.cpp) :
// quel .pac colorise la partie, quand une autre colorisation passe devant, taille de l'image rendue,
// et chemins que pin2color (chemins « ANSI » de Windows) sait lire.

#pragma once

#include <algorithm>
#include <filesystem>
#include <string>
#include <system_error>
#include <vector>

namespace cyberpinball::pac {

namespace fs = std::filesystem;

/** Le seul nom de fichier que pin2color ouvre, dans un dossier au nom de la ROM. */
constexpr wchar_t FICHIER_PAC[] = L"pin2dmd.pac";

struct Colorisation
{
   fs::path base;  // dossier donné à pin2color : il lit <base>\<rom>\pin2dmd.pac ; vide : rien à charger
   fs::path autre; // colorisation Serum ou .pal qui passe devant (VPX la charge lui-même) ; vide : aucune
};

inline bool estFichier(const fs::path& p)
{
   std::error_code e;
   return fs::is_regular_file(p, e);
}

/** Les dossiers d'une ROM que lisent les plugins de couleurs de VPX (serum.cpp, vni.cpp), plus le dossier global. */
inline std::vector<fs::path> dossiersDeLaRom(const fs::path& dossierTable, const std::wstring& rom, const fs::path& global)
{
   std::vector<fs::path> d;
   if (!dossierTable.empty())
   {
      d.push_back(dossierTable / L"serum" / rom);
      d.push_back(dossierTable / L"vni" / rom);
      d.push_back(dossierTable / L"pinmame" / L"altcolor" / rom);
   }
   if (!global.empty())
      d.push_back(global / rom);
   return d;
}

/**
 * Ce que le plugin charge pour cette table. Serum (.cRZ, .cROMc) et PIN2DMD « classique » (.pal) passent devant : VPX
 * les colorise lui-même, et deux plugins ne peuvent pas recoloriser le même DMD. Sinon, le .pac : à côté de la table
 * (vni\<rom>, puis pinmame\altcolor\<rom>), puis dans le dossier global.
 */
inline Colorisation chercher(const fs::path& dossierTable, const std::wstring& rom, const fs::path& global)
{
   Colorisation c;
   if (rom.empty())
      return c;
   for (const fs::path& d : dossiersDeLaRom(dossierTable, rom, global))
      for (const std::wstring& nom : { rom + L".cROMc", rom + L".cRZ", rom + L".pal", std::wstring(L"pin2dmd.pal") })
         if (estFichier(d / nom))
         {
            c.autre = d / nom;
            return c;
         }
   for (const fs::path& d : dossiersDeLaRom(dossierTable, rom, global))
      if (d.parent_path().filename() != L"serum" && estFichier(d / FICHIER_PAC))
      {
         c.base = d.parent_path();
         break;
      }
   return c;
}

struct Taille
{
   unsigned int largeur = 0, hauteur = 0;
};

/**
 * Taille de l'image que rend pin2color selon la réponse de PM_GameSettings (3 : 192×64 ; 4 : 256×64 ; 1 : 128×32) et la
 * taille du DMD de la ROM. Jamais plus grande que ce que la DLL a pu écrire.
 */
inline Taille tailleRendue(int mode, unsigned int largeur, unsigned int hauteur)
{
   if (mode == 3)
      return { 192, 64 };
   if (mode == 4)
      return { 256, 64 };
   if (mode == 1)
      return { 128, std::min(hauteur, 32u) };
   return { largeur, hauteur };
}

} // namespace cyberpinball::pac
