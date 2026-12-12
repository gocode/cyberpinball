// Banc du rastériseur de l'écran DMD d'un PuP-Pack (src/pup-dmd-raster.h), sans VPX : contexte de rendu factice qui
// rejoue des DrawImage (images 4:1 et 16:9). Lancé par packages/core/src/test/pup-dmd-raster.test.ts ;
// sortie : une ligne « ok » ou « ECHEC : … » par cas, puis « tout va bien ».

#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <vector>

#include "../src/pup-dmd-raster.h"
#include "../src/pup-score-geom.h"

using namespace cyberpinball::pupdmd;

static int echecs = 0;

#define VERIFIE(cas, condition)                              \
   do                                                        \
   {                                                         \
      if (condition)                                         \
         std::printf("ok %s\n", cas);                        \
      else                                                   \
      {                                                      \
         std::printf("ECHEC : %s (ligne %d)\n", cas, __LINE__); \
         echecs++;                                           \
      }                                                      \
   } while (0)

static std::vector<uint8_t> uni(unsigned l, unsigned h, uint8_t r, uint8_t g, uint8_t b)
{
   std::vector<uint8_t> v(static_cast<size_t>(l) * h * 3);
   for (size_t i = 0; i < v.size(); i += 3)
   {
      v[i] = r;
      v[i + 1] = g;
      v[i + 2] = b;
   }
   return v;
}

static const uint8_t* point(const std::vector<uint8_t>& s, int l, int x, int y) { return &s[(static_cast<size_t>(y) * l + x) * 3]; }

int main()
{
   {
      // Écran 4:1 (1024x256) mis à l'échelle sur tout un DMD 128x32 : un aplat rouge couvre tout.
      Rastre r;
      r.regler(128, 32, Cadrage::Recadrer);
      r.debut();
      auto rouge = uni(64, 16, 255, 0, 0);
      Texture t { 64, 16, Format::Rvb8, rouge.data() };
      r.image(1024, 256, t, 1, 1, 1, 1, 0, 0, 64, 16, 0, 0, 0, 0, 0, 1024, 256);
      const auto& s = r.fin();
      VERIFIE("4:1 : tout le DMD est rouge", point(s, 128, 0, 0)[0] == 255 && point(s, 128, 127, 31)[0] == 255 && point(s, 128, 64, 16)[1] == 0);
      VERIFIE("4:1 : un dessin compté", r.dessines() == 1);
   }
   {
      // Moitié gauche seulement : la moitié gauche du DMD.
      Rastre r;
      r.regler(128, 32, Cadrage::Recadrer);
      r.debut();
      auto vert = uni(8, 8, 0, 255, 0);
      Texture t { 8, 8, Format::Rvb8, vert.data() };
      r.image(1024, 256, t, 1, 1, 1, 1, 0, 0, 8, 8, 0, 0, 0, 0, 0, 512, 256);
      const auto& s = r.fin();
      VERIFIE("4:1 : moitié gauche verte", point(s, 128, 10, 10)[1] == 255 && point(s, 128, 100, 10)[1] == 0);
   }
   {
      // Teinte et alpha : blanc teinté bleu à moitié d'opacité sur fond noir.
      Rastre r;
      r.regler(128, 32, Cadrage::Recadrer);
      r.debut();
      auto blanc = uni(4, 4, 255, 255, 255);
      Texture t { 4, 4, Format::Rvb8, blanc.data() };
      r.image(1024, 256, t, 0, 0, 1, 0.5f, 0, 0, 4, 4, 0, 0, 0, 0, 0, 1024, 256);
      const auto& s = r.fin();
      const uint8_t* p = point(s, 128, 50, 10);
      VERIFIE("teinte bleue, alpha 0,5", p[0] == 0 && p[1] == 0 && p[2] >= 126 && p[2] <= 129);
   }
   {
      // Alpha de la texture (RVBA) : demi-transparent sur un fond déjà dessiné.
      Rastre r;
      r.regler(128, 32, Cadrage::Recadrer);
      r.debut();
      auto fond = uni(4, 4, 200, 0, 0);
      Texture tf { 4, 4, Format::Rvb8, fond.data() };
      r.image(1024, 256, tf, 1, 1, 1, 1, 0, 0, 4, 4, 0, 0, 0, 0, 0, 1024, 256);
      std::vector<uint8_t> dessus(4 * 4 * 4);
      for (size_t i = 0; i < dessus.size(); i += 4)
      {
         dessus[i] = 0;
         dessus[i + 1] = 0;
         dessus[i + 2] = 200;
         dessus[i + 3] = 128;
      }
      Texture td { 4, 4, Format::Rvba8, dessus.data() };
      r.image(1024, 256, td, 1, 1, 1, 1, 0, 0, 4, 4, 0, 0, 0, 0, 0, 1024, 256);
      const uint8_t* p = point(r.fin(), 128, 20, 20);
      VERIFIE("alpha de la texture : mélange rouge et bleu", p[0] > 90 && p[0] < 110 && p[2] > 90 && p[2] < 110);
   }
   {
      // Gris 32 bits flottants et 565.
      Rastre r;
      r.regler(128, 32, Cadrage::Recadrer);
      r.debut();
      std::vector<float> g(4 * 4, 0.5f);
      Texture t { 4, 4, Format::Gris32F, g.data() };
      r.image(1024, 256, t, 1, 1, 1, 1, 0, 0, 4, 4, 0, 0, 0, 0, 0, 1024, 256);
      const uint8_t* p = point(r.fin(), 128, 5, 5);
      VERIFIE("gris 32 bits à 0,5", p[0] >= 127 && p[0] <= 128 && p[0] == p[1] && p[1] == p[2]);
      r.debut();
      std::vector<uint16_t> c(4 * 4, static_cast<uint16_t>(31 << 11));
      Texture t5 { 4, 4, Format::Rvb565, c.data() };
      r.image(1024, 256, t5, 1, 1, 1, 1, 0, 0, 4, 4, 0, 0, 0, 0, 0, 1024, 256);
      p = point(r.fin(), 128, 5, 5);
      VERIFIE("565 rouge pur", p[0] == 255 && p[1] == 0 && p[2] == 0);
   }
   {
      // Sous-échantillonnage : damier à blocs de 2 points sur 1 024 × 256 → gris moyen sur 128 × 32, pas un point sur huit.
      Rastre r;
      r.regler(128, 32, Cadrage::Recadrer);
      r.debut();
      std::vector<uint8_t> d(1024 * 256 * 3);
      for (unsigned y = 0; y < 256; y++)
         for (unsigned x = 0; x < 1024; x++)
         {
            const uint8_t v = (((x >> 1) + (y >> 1)) & 1) ? 255 : 0;
            uint8_t* p = &d[(static_cast<size_t>(y) * 1024 + x) * 3];
            p[0] = p[1] = p[2] = v;
         }
      Texture t { 1024, 256, Format::Rvb8, d.data() };
      r.image(1024, 256, t, 1, 1, 1, 1, 0, 0, 1024, 256, 0, 0, 0, 0, 0, 1024, 256);
      const auto& s = r.fin();
      int loin = 0;
      for (int y = 0; y < 32; y++)
         for (int x = 0; x < 128; x++)
         {
            const int v = point(s, 128, x, y)[0];
            if (v < 90 || v > 165)
               loin++;
         }
      VERIFIE("damier fin : gris moyen, pas un point sur huit", loin == 0);
   }
   {
      // Rotation de 90° (sens des aiguilles) autour du centre d'un carré : un rectangle large devient haut.
      Rastre r;
      r.regler(128, 128, Cadrage::Recadrer); // DMD carré : surface source carrée, pas de forme 4:1
      r.debut();
      auto b = uni(4, 4, 255, 255, 255);
      Texture t { 4, 4, Format::Rvb8, b.data() };
      // La surface source est carrée (128 × 128) : forme 1:1, hors forme de DMD, « recadrer » = tout (DMD carré).
      r.image(128, 128, t, 1, 1, 1, 1, 0, 0, 4, 4, 2, 2, 90, 44, 54, 40, 20); // rectangle 40 × 20 centré en (64, 64)
      const auto& s = r.fin();
      VERIFIE("rotation 90° : devenu haut", point(s, 128, 64, 50)[0] == 255 && point(s, 128, 64, 78)[0] == 255 && point(s, 128, 45, 64)[0] == 0);
   }
   {
      // 16:9 (1280 × 720) sur 128 × 32 : « recadrer » garde la bande centrale (1280 × 320 : de y = 200 à 520).
      Rastre r;
      r.regler(128, 32, Cadrage::Recadrer);
      r.debut();
      auto jaune = uni(4, 4, 255, 255, 0);
      Texture t { 4, 4, Format::Rvb8, jaune.data() };
      // Un rectangle jaune sur y = 200..520 : tout le DMD ; un autre en haut de l'écran (0..100) : rien.
      r.image(1280, 720, t, 1, 1, 1, 1, 0, 0, 4, 4, 0, 0, 0, 0, 200, 1280, 320);
      auto s = r.fin();
      VERIFIE("16:9 recadré : la bande centrale remplit le DMD", point(s, 128, 5, 1)[0] == 255 && point(s, 128, 120, 30)[0] == 255);
      r.debut();
      r.image(1280, 720, t, 1, 1, 1, 1, 0, 0, 4, 4, 0, 0, 0, 0, 0, 1280, 100);
      VERIFIE("16:9 recadré : le haut de l'écran est hors DMD", r.dessines() == 0);
   }
   {
      // 16:9 en bandes : l'écran entier, proportions gardées, entre deux bandes noires (DMD 128 × 32, écran 1280 × 720 :
      // échelle 32/720, largeur 57 points au milieu).
      Rastre r;
      r.regler(128, 32, Cadrage::Bandes);
      r.debut();
      auto jaune = uni(4, 4, 255, 255, 0);
      Texture t { 4, 4, Format::Rvb8, jaune.data() };
      r.image(1280, 720, t, 1, 1, 1, 1, 0, 0, 4, 4, 0, 0, 0, 0, 0, 1280, 720);
      const auto& s = r.fin();
      VERIFIE("16:9 en bandes : centre jaune, bords noirs", point(s, 128, 64, 16)[0] == 255 && point(s, 128, 5, 16)[0] == 0 && point(s, 128, 122, 16)[0] == 0);
   }
   {
      // Un DMD de 256 × 64 : mêmes règles.
      Rastre r;
      r.regler(256, 64, Cadrage::Recadrer);
      r.debut();
      auto b = uni(4, 4, 10, 20, 30);
      Texture t { 4, 4, Format::Rvb8, b.data() };
      r.image(1024, 256, t, 1, 1, 1, 1, 0, 0, 4, 4, 0, 0, 0, 0, 0, 1024, 256);
      const auto& s = r.fin();
      VERIFIE("256 × 64 : taille du tampon", s.size() == 256 * 64 * 3 && point(s, 256, 255, 63)[2] == 30);
   }
   {
      // Entrées dégénérées : sans plantage, sans effet.
      Rastre r;
      r.regler(128, 32, Cadrage::Recadrer);
      r.debut();
      Texture vide {};
      r.image(1024, 256, vide, 1, 1, 1, 1, 0, 0, 4, 4, 0, 0, 0, 0, 0, 1024, 256);
      auto b = uni(4, 4, 255, 255, 255);
      Texture t { 4, 4, Format::Rvb8, b.data() };
      r.image(1024, 256, t, 1, 1, 1, 0, 0, 0, 4, 4, 0, 0, 0, 0, 0, 1024, 256);  // opacité nulle
      r.image(1024, 256, t, 1, 1, 1, 1, 0, 0, 4, 4, 0, 0, 0, 2000, 0, 100, 100); // hors écran
      VERIFIE("entrées dégénérées sans effet", r.dessines() == 0);
   }
   {
      // Le score par-dessus le pack (pup-score-geom.h) : le rectangle donné par Cyber Pinball, en millièmes de la fenêtre.
      cyberpinball::pupscore::Rectangle r;
      VERIFIE("score : rectangle lu", cyberpinball::pupscore::lire("20,540,970,960", r) && r.gauche == 0.02f && r.haut == 0.54f && r.droite == 0.97f && r.bas == 0.96f);
      cyberpinball::pupscore::Rectangle intact { 0.1f, 0.2f, 0.3f, 0.4f };
      bool refus = true;
      for (const char* mauvais : { "", "1,2,3", "0,0,1000", "a,b,c,d", "600,0,500,1000", "0,0,1001,1000", "0,0,10,1000", "0,0,1000,1000x", "-1,0,1000,1000" })
         refus = refus && !cyberpinball::pupscore::lire(mauvais, intact);
      VERIFIE("score : textes refusés, rectangle intact", refus && intact.gauche == 0.1f && intact.bas == 0.4f);
      VERIFIE("score : absence de variable", !cyberpinball::pupscore::lire(nullptr, intact));
      // Le rendu des scores dessine un DMD 128 × 32 sur toute sa surface : il tient dans le rectangle du score, sur la surface
      // 1920 × 1080 de PUP.
      float X, Y, L, H;
      cyberpinball::pupscore::lire("20,540,970,960", r);
      cyberpinball::pupscore::ramener(r, 128.f, 32.f, 1920.f, 1080.f, 0.f, 0.f, 128.f, 32.f, X, Y, L, H);
      VERIFIE("score : surface entière du rendu des scores = le rectangle", std::fabs(X - 38.4f) < 0.01f && std::fabs(Y - 583.2f) < 0.01f && std::fabs(L - 1824.f) < 0.01f && std::fabs(H - 453.6f) < 0.01f);
      cyberpinball::pupscore::ramener(r, 128.f, 32.f, 1920.f, 1080.f, 64.f, 16.f, 32.f, 8.f, X, Y, L, H);
      VERIFIE("score : un morceau garde sa place relative", std::fabs(X - (38.4f + 0.5f * 1824.f)) < 0.01f && std::fabs(Y - (583.2f + 0.5f * 453.6f)) < 0.01f && std::fabs(L - 456.f) < 0.01f && std::fabs(H - 113.4f) < 0.01f);
      // Un afficheur (DrawDisplay, DrawSegDisplay) : VPX compte ses y depuis le bas et le dessine à pupH - (Y + H) du haut.
      // Le score voulu de 54 à 96 % de la hauteur doit y tomber, pas à sa place en miroir.
      cyberpinball::pupscore::ramenerAfficheur(r, 128.f, 32.f, 1920.f, 1080.f, 0.f, 0.f, 128.f, 32.f, X, Y, L, H);
      VERIFIE("score : afficheur dessiné à la hauteur voulue, pas en miroir",
         std::fabs(X - 38.4f) < 0.01f && std::fabs((1080.f - (Y + H)) - 583.2f) < 0.01f && std::fabs(L - 1824.f) < 0.01f && std::fabs(H - 453.6f) < 0.01f);
      // Un morceau posé en bas de la surface des scores (y = 0) reste en bas du rectangle du score.
      cyberpinball::pupscore::ramenerAfficheur(r, 128.f, 32.f, 1920.f, 1080.f, 0.f, 0.f, 128.f, 8.f, X, Y, L, H);
      VERIFIE("score : un morceau d'afficheur garde son sens", std::fabs((1080.f - Y) - 0.96f * 1080.f) < 0.01f && std::fabs(H - 113.4f) < 0.01f);
      // Surface de PUP différente (4:1, 1024 × 256) : mêmes fractions.
      cyberpinball::pupscore::ramener(r, 1.f, 1.f, 1024.f, 256.f, 0.f, 0.f, 1.f, 1.f, X, Y, L, H);
      VERIFIE("score : surface de PUP quelconque", std::fabs(X - 20.48f) < 0.01f && std::fabs(L - 972.8f) < 0.01f && std::fabs(Y - 138.24f) < 0.01f);
      // Surface sans taille : pas de division par zéro.
      cyberpinball::pupscore::ramener(r, 0.f, 0.f, 100.f, 100.f, 0.f, 0.f, 1.f, 1.f, X, Y, L, H);
      VERIFIE("score : surface sans taille", std::isfinite(X) && std::isfinite(L));
   }
   {
      // Le réglage changé pendant la partie : le fichier écrit par Cyber Pinball (packages/core/src/dmdpupscore.ts).
      using namespace cyberpinball::pupscore;
      Montre montre = Montre::Pack;
      Rectangle zone;
      bool lue = false;
      VERIFIE("direct : mode et rectangle", lireDirect("pid 42\nmode both\nzone 100,200,600,700\n", 42, montre, zone, lue) && montre == Montre::LesDeux && lue && zone.gauche == 0.1f && zone.bas == 0.7f);
      VERIFIE("direct : fichier d'une autre partie, rien ne bouge", !lireDirect("pid 43\nmode score\nzone 0,0,1000,1000\n", 42, montre, zone, lue) && montre == Montre::LesDeux && zone.gauche == 0.1f);
      VERIFIE("direct : fichier absent ou coupé, rien ne bouge", !lireDirect("", 42, montre, zone, lue) && !lireDirect("mode score\n", 42, montre, zone, lue) && montre == Montre::LesDeux);
      VERIFIE("direct : rectangle refusé, l'ancien reste", lireDirect("pid 42\r\nmode score\r\nzone 0,0,10,10\r\n", 42, montre, zone, lue) && montre == Montre::Score && lue && zone.gauche == 0.1f);
      VERIFIE("direct : mode inconnu, l'ancien reste", lireDirect("pid 42\nmode autre\n", 42, montre, zone, lue) && montre == Montre::Score);
      bool jamais = false;
      VERIFIE("direct : pack seul, sans rectangle", lireDirect("pid 42\nmode pack\n", 42, montre, zone, jamais) && montre == Montre::Pack && !jamais);
   }
   std::printf(echecs ? "ECHEC : %d cas\n" : "tout va bien\n", echecs);
   return echecs ? 1 : 0;
}
