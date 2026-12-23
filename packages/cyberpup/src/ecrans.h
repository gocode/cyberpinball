// Cyber Pup : les écrans. Chaque fenêtre de VPX que le plugin PuP sait remplir (fronton, DMD, topper) devient une
// surface à la taille de l'écran que Cyber Pinball lui donne (--ecran <rôle>=x,y,l,h, d'après la configuration du
// joueur : rien n'est écrit en dur). Le plugin y dessine par DrawImage ; le dessin est gardé en liste, et l'image n'est
// recalculée que si la liste ou une texture a changé. Le rendu est logiciel, par bandes, sur un fil propre à chaque
// écran : le fil principal, celui qui répond à la table, ne dessine jamais.
//
// Une fenêtre ne s'ouvre qu'au premier dessin du pack : un écran que le pack ne remplit pas n'est jamais ouvert (pas
// de fenêtre noire). Elle porte le titre que PinUP Player donne aux siennes (PUPSCREEN2 fronton, PUPSCREEN5 DMD,
// PUPSCREEN0 topper) : Cyber Pinball la suit pendant la partie comme celles de PinUP (place, premier plan).
// Hors écran (--hors-ecran) : les fenêtres sont créées loin de tout moniteur, sans activation ni barre des tâches.
#pragma once

#include <windows.h>
#include <algorithm>
#include <atomic>
#include <chrono>
#include <cmath>
#include <condition_variable>
#include <filesystem>
#include <fstream>
#include <mutex>
#include <numeric>
#include <string>
#include <thread>
#include <vector>

#include "plugins/VPXPlugin.h"

namespace cyberpup
{

struct HostTexture
{
   VPXTextureInfo info {};
   std::vector<uint8_t> data;
   uint64_t generation = 0;
};

inline std::atomic<uint64_t> g_textureGeneration { 1 };

// Le plugin met à jour et supprime ses textures depuis ses propres fils (décodage des vidéos), pendant que les fils de
// rendu des écrans les copient. Règle : toute écriture (UpdateTexture) et toute copie se font sous g_textureMutex ;
// une texture supprimée est vidée tout de suite, mais n'est libérée qu'une fois qu'aucune liste de dessin capable de
// la citer n'attend plus son fil de rendu (numéro d'image : g_frameEpoch).
inline std::mutex g_textureMutex;
inline constexpr uint64_t kNoEpoch = ~0ull;
inline std::atomic<uint64_t> g_frameEpoch { 1 };
struct RetiredTexture
{
   HostTexture* texture;
   uint64_t epoch;
};
inline std::vector<RetiredTexture> g_textureGraveyard;

inline void RetireTexture(HostTexture* t)
{
   if (!t)
      return;
   std::lock_guard lock(g_textureMutex);
   t->info = {};
   t->data.clear();
   g_textureGraveyard.push_back({ t, g_frameEpoch.load() });
}

// Une image du fil principal commence ; libère ce qui a été retiré avant la plus ancienne liste encore à lire.
inline void CollectTextures(uint64_t oldestInUse)
{
   std::vector<HostTexture*> dead;
   {
      std::lock_guard lock(g_textureMutex);
      auto keep = std::partition(g_textureGraveyard.begin(), g_textureGraveyard.end(), [&](const RetiredTexture& r) { return r.epoch + 1 >= oldestInUse; });
      for (auto it = keep; it != g_textureGraveyard.end(); ++it)
         dead.push_back(it->texture);
      g_textureGraveyard.erase(keep, g_textureGraveyard.end());
   }
   for (HostTexture* t : dead)
      delete t;
   g_frameEpoch++;
}

struct DrawCmd
{
   const HostTexture* texture;
   uint64_t generation;
   float tint[3], alpha;
   float tex[4], pivot[2], rotation, dst[4];
   float pad; // 16 flottants : aucun octet de remplissage, la comparaison octet à octet est sûre
   bool operator==(const DrawCmd& o) const { return memcmp(this, &o, sizeof(DrawCmd)) == 0; }
};

struct Rect
{
   int x = 0, y = 0, w = 0, h = 0;
};

class Surface
{
public:
   Surface(const char* role, const wchar_t* title, VPXWindowId window) : m_role(role), m_title(title), m_window(window) { }

   const char* Role() const { return m_role; }
   const wchar_t* Title() const { return m_title; }
   VPXWindowId Window() const { return m_window; }
   bool Enabled() const { return m_rect.w > 0 && m_rect.h > 0; }
   int Width() const { return m_rect.w; }
   int Height() const { return m_rect.h; }
   bool Shown() const { return m_hwnd != nullptr && m_shown; }
   uint64_t Frames() const { return m_frames; }
   uint64_t Rasterized() const { return m_rasterized; }
   // Image la plus ancienne que le fil de rendu peut encore lire : une texture retirée n'est libérée qu'après.
   uint64_t OldestEpochInUse() const { return (std::min)(m_pendingEpoch.load(), m_runningEpoch.load()); }

   ~Surface()
   {
      // Close() arrête le fil de rendu ; un fil encore là à la sortie du processus (sortie d'erreur) est abandonné.
      if (m_worker.joinable())
         m_worker.detach();
   }

   void Configure(const Rect& rect, bool offscreen)
   {
      m_rect = rect;
      m_offscreen = offscreen;
      std::lock_guard lock(m_pixelMutex);
      m_pixRect = rect;
      m_pixels.assign(static_cast<size_t>(rect.w) * rect.h, 0xFF000000u);
   }

   void SetRenderers(std::vector<AncillaryRendererDef> renderers) { m_renderers = std::move(renderers); }
   size_t RendererCount() const { return m_renderers.size(); }

   // Une image : le plugin dessine (liste), puis rendu si quelque chose a changé, puis affichage.
   // Rend vrai quand le pack a dessiné quelque chose sur cet écran.
   bool Frame()
   {
      if (!Enabled() || m_renderers.empty())
         return false;
      // Fenêtre posée ailleurs, à une autre taille (le suivi des fenêtres de Cyber Pinball la met sur l'écran de son
      // rôle) : l'image est refaite à la nouvelle taille, jamais étirée ni tronquée.
      if (m_resizeW > 0 && m_resizeH > 0 && (m_resizeW != m_rect.w || m_resizeH != m_rect.h))
      {
         Configure(Rect { m_rect.x, m_rect.y, m_resizeW, m_resizeH }, m_offscreen);
         m_lastCmds.clear();
      }
      m_cmds.clear();
      VPXRenderContext2D ctx {};
      ctx.window = m_window;
      ctx.srcWidth = ctx.outWidth = static_cast<float>(m_rect.w);
      ctx.srcHeight = ctx.outHeight = static_cast<float>(m_rect.h);
      ctx.is2D = 1;
      ctx.DrawImage = DrawImage;
      ctx.DrawDisplay = DrawDisplay;
      ctx.DrawSegDisplay = DrawSegDisplay;
      ctx.rendererData = this;
      bool drawn = false;
      for (const auto& r : m_renderers)
         if (r.Render(&ctx, r.context))
         {
            drawn = true;
            break; // le premier qui dessine prend la fenêtre, comme dans VPX
         }
      m_frames++;
      if (!drawn || m_cmds.empty())
         return false;
      if (!m_hwnd)
         Open();
      if (m_cmds != m_lastCmds)
      {
         Submit();
         m_lastCmds = m_cmds;
      }
      return true;
   }

   // Repeint la fenêtre (WM_PAINT) avec la dernière image.
   // Montre la dernière image (fil de rendu après chaque image, WM_PAINT sur le fil principal).
   void Present()
   {
      const HWND hwnd = m_hwnd;
      if (!hwnd)
         return;
      std::lock_guard lock(m_pixelMutex);
      if (m_pixels.empty())
         return;
      HDC dc = GetDC(hwnd);
      BITMAPINFO bi {};
      bi.bmiHeader.biSize = sizeof(BITMAPINFOHEADER);
      bi.bmiHeader.biWidth = m_pixRect.w;
      bi.bmiHeader.biHeight = -m_pixRect.h;
      bi.bmiHeader.biPlanes = 1;
      bi.bmiHeader.biBitCount = 32;
      SetDIBitsToDevice(dc, 0, 0, m_pixRect.w, m_pixRect.h, 0, 0, 0, m_pixRect.h, m_pixels.data(), &bi, DIB_RGB_COLORS);
      ReleaseDC(hwnd, dc);
   }

   void Close()
   {
      if (m_worker.joinable())
      {
         {
            std::lock_guard lock(m_jobMutex);
            m_quit = true;
         }
         m_jobCv.notify_all();
         m_worker.join();
      }
      if (m_hwnd)
         DestroyWindow(m_hwnd);
      m_hwnd = nullptr;
   }

   int LitPixels() const
   {
      std::lock_guard lock(m_pixelMutex);
      return static_cast<int>(std::count_if(m_pixels.begin(), m_pixels.end(), [](uint32_t p) { return (p & 0x00FFFFFFu) > 0x00080808u; }));
   }

   void SaveBmp(const std::filesystem::path& file) const
   {
      std::lock_guard lock(m_pixelMutex);
      const Rect r = m_pixRect;
      const int rowBytes = r.w * 4;
      BITMAPFILEHEADER fh {};
      BITMAPINFOHEADER ih {};
      fh.bfType = 0x4D42;
      fh.bfOffBits = sizeof(fh) + sizeof(ih);
      fh.bfSize = fh.bfOffBits + rowBytes * r.h;
      ih.biSize = sizeof(ih);
      ih.biWidth = r.w;
      ih.biHeight = -r.h;
      ih.biPlanes = 1;
      ih.biBitCount = 32;
      std::ofstream out(file, std::ios::binary);
      out.write(reinterpret_cast<const char*>(&fh), sizeof(fh));
      out.write(reinterpret_cast<const char*>(&ih), sizeof(ih));
      out.write(reinterpret_cast<const char*>(m_pixels.data()), static_cast<std::streamsize>(rowBytes) * r.h);
   }

private:
   static LRESULT CALLBACK WndProc(HWND hwnd, UINT msg, WPARAM wp, LPARAM lp)
   {
      Surface* s = reinterpret_cast<Surface*>(GetWindowLongPtrW(hwnd, GWLP_USERDATA));
      switch (msg)
      {
      case WM_PAINT:
      {
         PAINTSTRUCT ps;
         BeginPaint(hwnd, &ps);
         EndPaint(hwnd, &ps);
         if (s)
            s->Present();
         return 0;
      }
      case WM_SIZE:
         if (s && wp != SIZE_MINIMIZED)
         {
            s->m_resizeW = LOWORD(lp);
            s->m_resizeH = HIWORD(lp);
         }
         break;
      case WM_MOUSEACTIVATE: return MA_NOACTIVATE;
      case WM_ERASEBKGND: return 1;
      case WM_CLOSE: return 0; // fermée par Cyber Pup seulement
      }
      return DefWindowProcW(hwnd, msg, wp, lp);
   }

   void Open()
   {
      static bool registered = false;
      if (!registered)
      {
         WNDCLASSEXW wc { sizeof(wc) };
         wc.lpfnWndProc = WndProc;
         wc.hInstance = GetModuleHandleW(nullptr);
         wc.hCursor = nullptr;
         wc.hbrBackground = static_cast<HBRUSH>(GetStockObject(BLACK_BRUSH));
         wc.lpszClassName = L"CyberPupScreen";
         RegisterClassExW(&wc);
         registered = true;
      }
      // Hors écran : loin de tout moniteur, jamais au premier plan.
      const int x = m_offscreen ? -32000 : m_rect.x;
      const int y = m_offscreen ? -32000 : m_rect.y;
      const DWORD ex = WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW | (m_offscreen ? 0 : WS_EX_TOPMOST);
      m_hwnd = CreateWindowExW(ex, L"CyberPupScreen", m_title, WS_POPUP, x, y, m_rect.w, m_rect.h, nullptr, nullptr, GetModuleHandleW(nullptr), nullptr);
      if (!m_hwnd)
         return;
      SetWindowLongPtrW(m_hwnd, GWLP_USERDATA, reinterpret_cast<LONG_PTR>(this));
      ShowWindow(m_hwnd, SW_SHOWNOACTIVATE);
      m_shown = true;
   }

   // Le fil principal répond aux appels de la table (COM, appartement unique) : il ne dessine jamais. Future Pinball
   // attend chaque appel, sa physique comprise ; un rendu de 1920 × 1080 sur ce fil figeait la bille à chaque image
   // (borne, 22/12/2026). Il remet la liste au fil de rendu de l'écran et repart aussitôt ; une liste pas encore prise
   // est remplacée par la nouvelle (jamais de retard qui s'accumule).
   void Submit()
   {
      {
         std::lock_guard lock(m_jobMutex);
         m_job = m_cmds;
         m_jobRect = m_rect;
         m_hasJob = true;
         m_pendingEpoch = g_frameEpoch.load();
      }
      if (!m_worker.joinable())
         m_worker = std::thread([this] { Worker(); });
      m_jobCv.notify_one();
   }

   struct Snapshot
   {
      const HostTexture* key = nullptr;
      int w = 0, h = 0;
      std::vector<uint8_t> data;
   };

   void Worker()
   {
      SetThreadPriority(GetCurrentThread(), THREAD_PRIORITY_BELOW_NORMAL);
      std::vector<DrawCmd> job;
      Rect rect;
      auto last = std::chrono::steady_clock::now() - std::chrono::seconds(1);
      for (;;)
      {
         {
            std::unique_lock lock(m_jobMutex);
            m_jobCv.wait(lock, [this] { return m_hasJob || m_quit; });
            if (m_quit)
               return;
            job.swap(m_job);
            rect = m_jobRect;
            m_hasJob = false;
            m_runningEpoch = m_pendingEpoch.load();
            m_pendingEpoch = kNoEpoch;
         }
         Snap(job);
         m_runningEpoch = kNoEpoch; // les textures sont copiées : plus rien n'est lu chez le plugin
         Rasterize(job, rect);
         {
            std::lock_guard lock(m_pixelMutex);
            m_pixels.swap(m_back);
            m_pixRect = rect;
         }
         m_rasterized++;
         Present();
         // Au plus 30 images par seconde et par écran (les vidéos des packs en ont 30) : le reste du processeur est
         // pour Future Pinball.
         const auto next = last + std::chrono::milliseconds(33);
         last = std::chrono::steady_clock::now();
         if (last < next)
         {
            std::this_thread::sleep_for(next - last);
            last = next;
         }
      }
   }

   // Copie des textures citées, sous le verrou, le temps d'un memcpy : le plugin n'attend jamais un rendu.
   void Snap(const std::vector<DrawCmd>& job)
   {
      size_t used = 0;
      std::lock_guard lock(g_textureMutex);
      for (const DrawCmd& c : job)
      {
         if (std::any_of(m_snaps.begin(), m_snaps.begin() + used, [&](const Snapshot& s) { return s.key == c.texture; }))
            continue;
         if (used == m_snaps.size())
            m_snaps.emplace_back();
         Snapshot& s = m_snaps[used++];
         const HostTexture* t = c.texture;
         s.key = t;
         s.w = s.h = 0;
         const int tw = static_cast<int>(t->info.width), th = static_cast<int>(t->info.height);
         // Texture vidée (supprimée depuis), d'un autre format, ou plus petite que ses dimensions : rien à lire.
         if (t->info.format != VPXTEXFMT_sRGBA8 || tw <= 0 || th <= 0 || t->data.size() < static_cast<size_t>(tw) * th * 4)
            continue;
         s.w = tw;
         s.h = th;
         s.data.assign(t->data.begin(), t->data.begin() + static_cast<size_t>(tw) * th * 4);
      }
      m_snapCount = used;
   }

   const Snapshot* FindSnap(const HostTexture* t) const
   {
      for (size_t i = 0; i < m_snapCount; i++)
         if (m_snaps[i].key == t)
            return m_snaps[i].w > 0 ? &m_snaps[i] : nullptr;
      return nullptr;
   }

   void Rasterize(const std::vector<DrawCmd>& job, const Rect& rect)
   {
      m_back.resize(static_cast<size_t>(rect.w) * rect.h);
      constexpr int kBand = 64;
      const int bands = (rect.h + kBand - 1) / kBand;
      // Peu de fils, jamais tous les cœurs : Future Pinball joue à côté, et sa physique ne doit jamais attendre un
      // processeur pris par nos écrans (bille qui saccade sur la borne avec std::execution::par, 22/12/2026).
      std::atomic<int> next { 0 };
      auto work = [&]
      {
         for (int band = next++; band < bands; band = next++)
         {
            const int y0 = band * kBand, y1 = std::min(rect.h, y0 + kBand);
            std::fill(m_back.begin() + static_cast<size_t>(y0) * rect.w, m_back.begin() + static_cast<size_t>(y1) * rect.w, 0xFF000000u);
            for (const DrawCmd& c : job)
               if (const Snapshot* s = FindSnap(c.texture))
                  Draw(c, *s, rect, y0, y1);
         }
      };
      std::vector<std::thread> helpers;
      for (int i = 1; i < RasterThreads(); i++)
         helpers.emplace_back(work);
      work();
      for (std::thread& t : helpers)
         t.join();
   }

   // Fils de rendu d'un écran : un quart des processeurs logiques, entre 1 et 3.
   static int RasterThreads()
   {
      static const int n = std::clamp(static_cast<int>(std::thread::hardware_concurrency()) / 4, 1, 3);
      return n;
   }

   void Draw(const DrawCmd& c, const Snapshot& t, const Rect& rect, int bandY0, int bandY1)
   {
      const float srcX = c.dst[0], srcY = c.dst[1], srcW = c.dst[2], srcH = c.dst[3];
      const float texX = c.tex[0], texY = c.tex[1], texW = c.tex[2], texH = c.tex[3];
      const int x0 = std::max(0, static_cast<int>(std::floor(srcX))), x1 = std::min(rect.w, static_cast<int>(std::ceil(srcX + srcW)));
      const int y0 = std::max(bandY0, static_cast<int>(std::floor(srcY))), y1 = std::min(bandY1, static_cast<int>(std::ceil(srcY + srcH)));
      if (x0 >= x1 || y0 >= y1)
         return;
      const int tw = t.w, th = t.h;
      const uint8_t* const tp = t.data.data();
      const bool plain = c.rotation == 0.f;
      const bool opaqueTint = c.tint[0] == 1.f && c.tint[1] == 1.f && c.tint[2] == 1.f && c.alpha >= 1.f;
      const float rad = c.rotation * 3.14159265f / 180.f, cs = std::cos(-rad), sn = std::sin(-rad);
      // Sans rotation : colonnes de la texture calculées une fois par commande.
      std::vector<int> cols;
      if (plain)
      {
         cols.resize(static_cast<size_t>(x1 - x0));
         for (int x = x0; x < x1; x++)
            cols[x - x0] = static_cast<int>(texX + ((x + 0.5f) - srcX) / srcW * texW);
      }
      for (int y = y0; y < y1; y++)
      {
         uint32_t* row = &m_back[static_cast<size_t>(y) * rect.w];
         const float py = y + 0.5f;
         const float vRow = texY + (py - srcY) / srcH * texH;
         for (int x = x0; x < x1; x++)
         {
            int tu, tv;
            if (plain)
            {
               tu = cols[x - x0];
               tv = static_cast<int>(vRow);
            }
            else
            {
               const float u = texX + ((x + 0.5f) - srcX) / srcW * texW;
               const float du = u - (texX + c.pivot[0]), dv = vRow - (texY + c.pivot[1]);
               tu = static_cast<int>(texX + c.pivot[0] + du * cs - dv * sn);
               tv = static_cast<int>(texY + c.pivot[1] + du * sn + dv * cs);
            }
            if (tu < 0 || tv < 0 || tu >= tw || tv >= th)
               continue;
            const uint8_t* p = tp + (static_cast<size_t>(tv) * tw + tu) * 4;
            if (opaqueTint && p[3] == 255)
            {
               row[x] = 0xFF000000u | (p[0] << 16) | (p[1] << 8) | p[2];
               continue;
            }
            const float a = c.alpha * p[3] / 255.f;
            if (a <= 0.f)
               continue;
            uint32_t& d = row[x];
            const float dr = static_cast<float>((d >> 16) & 255), dg = static_cast<float>((d >> 8) & 255), db = static_cast<float>(d & 255);
            const int r = static_cast<int>(p[0] * c.tint[0] * a + dr * (1.f - a));
            const int g = static_cast<int>(p[1] * c.tint[1] * a + dg * (1.f - a));
            const int b = static_cast<int>(p[2] * c.tint[2] * a + db * (1.f - a));
            d = 0xFF000000u | (std::min(r, 255) << 16) | (std::min(g, 255) << 8) | std::min(b, 255);
         }
      }
   }

   static void MSGPIAPI DrawImage(VPXRenderContext2D* ctx, VPXTexture texture, const float tintR, const float tintG, const float tintB, const float alpha,
      const float texX, const float texY, const float texW, const float texH, const float pivotX, const float pivotY, const float rotation,
      const float srcX, const float srcY, const float srcW, const float srcH)
   {
      Surface* s = static_cast<Surface*>(ctx->rendererData);
      const HostTexture* t = static_cast<const HostTexture*>(texture);
      if (!s || !t || t->info.format != VPXTEXFMT_sRGBA8 || texW == 0.f || texH == 0.f || srcW == 0.f || srcH == 0.f)
         return;
      DrawCmd c {};
      c.texture = t;
      c.generation = t->generation;
      c.tint[0] = tintR;
      c.tint[1] = tintG;
      c.tint[2] = tintB;
      c.alpha = alpha;
      c.tex[0] = texX;
      c.tex[1] = texY;
      c.tex[2] = texW;
      c.tex[3] = texH;
      c.pivot[0] = pivotX;
      c.pivot[1] = pivotY;
      c.rotation = rotation;
      // Repère de la surface (srcWidth = outWidth : l'écran est dessiné à sa taille réelle).
      c.dst[0] = srcX;
      c.dst[1] = srcY;
      c.dst[2] = srcW;
      c.dst[3] = srcH;
      s->m_cmds.push_back(c);
   }

   static void MSGPIAPI DrawDisplay(VPXRenderContext2D*, VPXDisplayRenderStyle, VPXTexture, const float, const float, const float, const float, const float, const float, const float,
      const float, const float, const float, const float, VPXTexture, const float, const float, const float, const float, const float, const float, const float, const float, const float,
      const float, const float, const float, const float)
   {
   }

   static void MSGPIAPI DrawSegDisplay(VPXRenderContext2D*, VPXSegDisplayRenderStyle, VPXSegDisplayHint, VPXTexture, const float, const float, const float, const float, const float,
      const float, const float, const float, const float, const float, const float, SegElementType, const float*, const float, const float, const float, const float, const float,
      const float, const float, const float, const float, const float, const float, const float, const float)
   {
   }

   const char* m_role;
   const wchar_t* m_title;
   VPXWindowId m_window;
   Rect m_rect;
   bool m_offscreen = false;
   HWND m_hwnd = nullptr;
   bool m_shown = false;
   int m_resizeW = 0, m_resizeH = 0; // taille de la fenêtre donnée par WM_SIZE, prise à l'image suivante
   std::vector<AncillaryRendererDef> m_renderers;
   std::vector<DrawCmd> m_cmds, m_lastCmds; // fil principal
   uint64_t m_frames = 0;
   std::atomic<uint64_t> m_rasterized { 0 };

   // Remise au fil de rendu.
   std::mutex m_jobMutex;
   std::condition_variable m_jobCv;
   std::vector<DrawCmd> m_job;
   Rect m_jobRect;
   bool m_hasJob = false, m_quit = false;
   std::atomic<uint64_t> m_pendingEpoch { kNoEpoch }, m_runningEpoch { kNoEpoch };
   std::thread m_worker;

   // Fil de rendu seul.
   std::vector<Snapshot> m_snaps;
   size_t m_snapCount = 0;
   std::vector<uint32_t> m_back;

   // Dernière image, montrée par le fil de rendu et par WM_PAINT.
   mutable std::mutex m_pixelMutex;
   Rect m_pixRect;
   std::vector<uint32_t> m_pixels;
};

// Textures retirées libérables : celles qu'aucun fil de rendu ne peut plus lire.
template <size_t N> void CollectTextures(const Surface (&surfaces)[N])
{
   uint64_t oldest = kNoEpoch;
   for (const Surface& s : surfaces)
      oldest = (std::min)(oldest, s.OldestEpochInUse());
   CollectTextures(oldest);
}

} // namespace cyberpup
