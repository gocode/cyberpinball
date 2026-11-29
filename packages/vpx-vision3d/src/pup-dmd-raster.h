// license:GPLv3+
//
// Rastériseur logiciel de l'écran DMD d'un PuP-Pack (plugin « CyberPinballDmd », pup-dmd.cpp).
//
// Le plugin PUP ne publie pas l'image de son écran : il l'assemble en appelant DrawImage du contexte de rendu que VPX
// lui donne. Le plugin de Cyber Pinball lui donne un contexte dont DrawImage lui revient, et rejoue ici chaque appel
// vers un tampon à la taille du DMD réel (128x32, 192x64, 256x64…) : teinte, alpha, rotation autour du pivot,
// sous-échantillonnage (une grande image réduite en 128x32 n'est pas prise un point sur quinze), puis RVB 24 bits.
//
// Mise en page de l'écran de PUP (surface source srcWidth × srcHeight) sur le DMD :
// - écran de forme DMD (de 2,5:1 à 8:1 : l'écran 1 de PUP, 4:1) : mis à l'échelle sur tout le DMD ;
// - autre forme (l'écran 5, FullDMD, 16:9) : « recadrer » garde la bande centrale de la forme du DMD (la même bande que
//   centeredDmdBand de dmdscreen.ts), « bandes » montre l'écran entier, proportions gardées, entre deux bandes noires.
//
// Aucune dépendance à VPX ni à Windows : banc dans test/banc-pup-dmd.cpp. Les textures sont lues par leurs pixels
// (VPXTextureInfo) sur le fil qui rend, l'API de VPX n'étant pas sûre entre fils ; le rastériseur ne les garde pas.

#pragma once

#include <algorithm>
#include <cmath>
#include <cstdint>
#include <vector>

namespace cyberpinball::pupdmd
{

enum class Format
{
   Gris32F, // un flottant par point, 0 à 1 (VPXTEXFMT_BW32F)
   Rvb8,    // trois octets (VPXTEXFMT_sRGB8)
   Rvba8,   // quatre octets, alpha non prémultiplié (VPXTEXFMT_sRGBA8)
   Rvb565,  // deux octets, rouge dans les bits hauts (VPXTEXFMT_sRGB565)
};

struct Texture
{
   unsigned largeur = 0, hauteur = 0;
   Format format = Format::Rvb8;
   const void* pixels = nullptr;
};

enum class Cadrage
{
   Recadrer = 0, // écran hors forme de DMD : la bande centrale
   Bandes = 1,   // écran hors forme de DMD : entier, entre deux bandes noires
};

class Rastre
{
public:
   /** Taille du DMD réel ; le tampon est remis à zéro. */
   void regler(int largeur, int hauteur, Cadrage cadrage)
   {
      m_l = std::max(1, largeur);
      m_h = std::max(1, hauteur);
      m_cadrage = cadrage;
      m_acc.assign(static_cast<size_t>(m_l) * m_h * 3, 0.f);
      m_sortie.assign(static_cast<size_t>(m_l) * m_h * 3, 0);
      m_dessine = 0;
   }

   int largeur() const { return m_l; }
   int hauteur() const { return m_h; }

   /** Début d'une image : tampon noir. */
   void debut()
   {
      std::fill(m_acc.begin(), m_acc.end(), 0.f);
      m_dessine = 0;
      m_srcL = m_srcH = 0.f;
   }

   /** Nombre de DrawImage rejoués depuis debut() qui ont couvert au moins un point. */
   int dessines() const { return m_dessine; }

   /**
    * Un DrawImage de VPX (VPXPlugin.h) : la région tex* de la texture, teintée (tr, tg, tb) et d'opacité a, tournée de
    * rot degrés (sens des aiguilles d'une montre à l'écran) autour du pivot (en points de texture), dans le
    * rectangle x, y, w, h de la surface source (srcL × srcH).
    */
   void image(float srcL, float srcH, const Texture& tex, float tr, float tg, float tb, float a, float texX, float texY, float texL, float texH, float pivotX, float pivotY, float rot, float x, float y, float w,
      float h)
   {
      if (!tex.pixels || tex.largeur == 0 || tex.hauteur == 0 || srcL <= 0.f || srcH <= 0.f || w == 0.f || h == 0.f || texL == 0.f || texH == 0.f || a <= 0.f)
         return;
      mettreEnPage(srcL, srcH);
      // Pivot de la texture ramené dans le rectangle de destination.
      const float px = x + (pivotX - texX) / texL * w, py = y + (pivotY - texY) / texH * h;
      const float rad = rot * 3.14159265358979f / 180.f;
      const float cs = std::cos(rad), sn = std::sin(rad);
      // Boîte englobante du rectangle tourné, en points du DMD.
      float minX = 1e30f, minY = 1e30f, maxX = -1e30f, maxY = -1e30f;
      for (int i = 0; i < 4; i++)
      {
         const float cx = x + ((i & 1) ? w : 0.f), cy = y + ((i & 2) ? h : 0.f);
         const float dx = cx - px, dy = cy - py;
         const float u = px + dx * cs - dy * sn, v = py + dx * sn + dy * cs;
         const float X = m_ox + u * m_ex, Y = m_oy + v * m_ey;
         minX = std::min(minX, X);
         maxX = std::max(maxX, X);
         minY = std::min(minY, Y);
         maxY = std::max(maxY, Y);
      }
      const int x0 = std::max(0, static_cast<int>(std::floor(minX))), x1 = std::min(m_l, static_cast<int>(std::ceil(maxX)));
      const int y0 = std::max(0, static_cast<int>(std::floor(minY))), y1 = std::min(m_h, static_cast<int>(std::ceil(maxY)));
      if (x1 <= x0 || y1 <= y0)
         return;
      // Sous-échantillonnage : autant de points par point du DMD que de points de texture qu'il recouvre (au plus 4 × 4).
      const float recouvreX = std::fabs(texL / w) / m_ex, recouvreY = std::fabs(texH / h) / m_ey;
      const int n = std::clamp(static_cast<int>(std::ceil(std::max(recouvreX, recouvreY))), 1, 4);
      const float inv = 1.f / static_cast<float>(n * n);
      const float cr = cs, sr = -sn; // rotation inverse
      bool couvert = false;
      for (int Y = y0; Y < y1; Y++)
         for (int X = x0; X < x1; X++)
         {
            float sr_ = 0.f, sg = 0.f, sb = 0.f, sa = 0.f;
            for (int j = 0; j < n; j++)
               for (int i = 0; i < n; i++)
               {
                  const float u = (static_cast<float>(X) + (static_cast<float>(i) + 0.5f) / static_cast<float>(n) - m_ox) / m_ex;
                  const float v = (static_cast<float>(Y) + (static_cast<float>(j) + 0.5f) / static_cast<float>(n) - m_oy) / m_ey;
                  const float dx = u - px, dy = v - py;
                  const float ru = px + dx * cr - dy * sr, rv = py + dx * sr + dy * cr;
                  float fx = (ru - x) / w, fy = (rv - y) / h;
                  if (fx < 0.f || fx >= 1.f || fy < 0.f || fy >= 1.f)
                     continue;
                  float r, g, b, al;
                  if (!texel(tex, texX + fx * texL, texY + fy * texH, r, g, b, al))
                     continue;
                  const float oa = al * a;
                  sr_ += r * tr * oa;
                  sg += g * tg * oa;
                  sb += b * tb * oa;
                  sa += oa;
               }
            if (sa <= 0.f)
               continue;
            couvert = true;
            float* p = &m_acc[(static_cast<size_t>(Y) * m_l + X) * 3];
            const float A = std::min(1.f, sa * inv), k = 1.f - A;
            p[0] = sr_ * inv + p[0] * k;
            p[1] = sg * inv + p[1] * k;
            p[2] = sb * inv + p[2] * k;
         }
      if (couvert)
         m_dessine++;
   }

   /** Fin d'image : le tampon en RVB 24 bits (largeur × hauteur × 3), valable jusqu'à la prochaine image. */
   const std::vector<uint8_t>& fin()
   {
      for (size_t i = 0; i < m_acc.size(); i++)
         m_sortie[i] = static_cast<uint8_t>(std::lround(std::clamp(m_acc[i], 0.f, 1.f) * 255.f));
      return m_sortie;
   }

   /** Où l'écran de PUP tombe sur le DMD : décalage et échelle (essais). */
   void miseEnPage(float srcL, float srcH, float& ox, float& oy, float& ex, float& ey)
   {
      mettreEnPage(srcL, srcH);
      ox = m_ox;
      oy = m_oy;
      ex = m_ex;
      ey = m_ey;
   }

private:
   /** Passage des points de la surface source (srcL × srcH) aux points du DMD : X = ox + u × ex. */
   void mettreEnPage(float srcL, float srcH)
   {
      if (srcL == m_srcL && srcH == m_srcH)
         return;
      m_srcL = srcL;
      m_srcH = srcH;
      const float forme = srcL / srcH;
      const float dmd = static_cast<float>(m_l) / static_cast<float>(m_h);
      if (forme >= 2.5f && forme <= 8.f)
      {
         m_ox = m_oy = 0.f;
         m_ex = m_l / srcL;
         m_ey = m_h / srcH;
      }
      else if (m_cadrage == Cadrage::Bandes)
      {
         const float e = std::min(m_l / srcL, m_h / srcH);
         m_ex = m_ey = e;
         m_ox = (m_l - srcL * e) * 0.5f;
         m_oy = (m_h - srcH * e) * 0.5f;
      }
      else
      {
         // La bande de la forme du DMD, au milieu de l'écran, sur toute sa largeur (ou toute sa hauteur si l'écran est plus bas).
         float bl = srcL, bh = srcL / dmd;
         if (bh > srcH)
         {
            bh = srcH;
            bl = srcH * dmd;
         }
         const float bx = (srcL - bl) * 0.5f, by = (srcH - bh) * 0.5f;
         m_ex = m_l / bl;
         m_ey = m_h / bh;
         m_ox = -bx * m_ex;
         m_oy = -by * m_ey;
      }
   }

   static bool texel(const Texture& t, float tx, float ty, float& r, float& g, float& b, float& a)
   {
      const int ix = static_cast<int>(std::floor(tx)), iy = static_cast<int>(std::floor(ty));
      if (ix < 0 || iy < 0 || ix >= static_cast<int>(t.largeur) || iy >= static_cast<int>(t.hauteur))
         return false;
      const size_t i = static_cast<size_t>(iy) * t.largeur + ix;
      switch (t.format)
      {
      case Format::Gris32F:
         r = g = b = std::clamp(static_cast<const float*>(t.pixels)[i], 0.f, 1.f);
         a = 1.f;
         return true;
      case Format::Rvb8:
      {
         const uint8_t* p = static_cast<const uint8_t*>(t.pixels) + i * 3;
         r = p[0] / 255.f;
         g = p[1] / 255.f;
         b = p[2] / 255.f;
         a = 1.f;
         return true;
      }
      case Format::Rvba8:
      {
         const uint8_t* p = static_cast<const uint8_t*>(t.pixels) + i * 4;
         r = p[0] / 255.f;
         g = p[1] / 255.f;
         b = p[2] / 255.f;
         a = p[3] / 255.f;
         return true;
      }
      case Format::Rvb565:
      {
         const uint16_t v = static_cast<const uint16_t*>(t.pixels)[i];
         r = ((v >> 11) & 31) / 31.f;
         g = ((v >> 5) & 63) / 63.f;
         b = (v & 31) / 31.f;
         a = 1.f;
         return true;
      }
      }
      return false;
   }

   int m_l = 128, m_h = 32;
   Cadrage m_cadrage = Cadrage::Recadrer;
   std::vector<float> m_acc;
   std::vector<uint8_t> m_sortie;
   int m_dessine = 0;
   float m_srcL = 0.f, m_srcH = 0.f;
   float m_ox = 0.f, m_oy = 0.f, m_ex = 1.f, m_ey = 1.f;
};

} // namespace cyberpinball::pupdmd
