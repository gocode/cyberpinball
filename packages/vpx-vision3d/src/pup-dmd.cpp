// license:GPLv3+
//
// L'écran DMD d'un PuP-Pack sur le DMD réel (bêta) : PIN2DMD, ZeDMD. Plugin « CyberPinballDmd » (dmd-suivi.cpp).
//
// Le plugin PUP ne publie pas l'image de son écran : il dessine par DrawImage dans le rendu annexe « PUP » (Render) que
// VPX appelle pour chaque fenêtre. Ce module se place devant lui et lui donne un contexte de rendu dont DrawImage
// revient ici : chaque image dessinée est rejouée sur un tampon à la taille du DMD réel (pup-dmd-raster.h), puis envoyée
// au dmdserver (pup-dmd-envoi.h), qui seul tient le matériel et rend l'afficheur à la table quand PUP se tait.
//
// Deux cas, jamais en même temps :
// - la fenêtre « Visual Pinball Score View » existe : VPX appelle notre rendu (id « CyberPinballDmd.Pup », priorité
//   réglée au-dessus de celle de PUP, que Cyber Pinball coupe : jamais deux appels de Render) ; il transmet chaque
//   DrawImage à la vraie fenêtre ET le copie, et rend ce que PUP a rendu (VPX essaie le rendu suivant si rien n'est dessiné) ;
// - aucune fenêtre (poste sans écran de rôle DMD : [ScoreView] Output = OUTPUT_DISABLED, VPX n'appelle alors plus aucun
//   rendu annexe de cette fenêtre) : le Render de PUP est appelé d'ici, une fois par image de VPX (OnPrepareFrame,
//   le fil que PUP attend), avec un contexte entièrement logiciel qui ne dessine nulle part.
//
// Réglages ([Plugin.CyberPinballDmd], écrits par Cyber Pinball : packages/core/src/pupdmd.ts) :
//   PupDmd : 1, fonction active (0 : aucun rendu annexe, aucun envoi, ce module ne fait rien) ;
//   PupDmdWidth, PupDmdHeight : taille du DMD réel ; PupDmdRoot : écran de PUP qui a le DMD (1, 4:1, ou 5, FullDMD 16:9),
//   pour la forme de la surface quand il n'y a pas de fenêtre ; PupDmdFit : 0 recadrer, 1 bandes (écran hors forme de DMD) ;
//   PupDmdPort : port du dmdserver ; PupDmdDump : fichier où écrire l'image rastérisée (PPM, banc).
// Fermeture : l'envoi s'arrête à OnGameEnd, avant tout déchargement ; sans dmdserver rien ne part.

#define _CRT_SECURE_NO_WARNINGS
#define NOMINMAX // std::min et std::max du rastériseur
#include "pup-dmd-envoi.h"

#include <windows.h>

#include <chrono>
#include <cstdio>
#include <cstring>
#include <string>

#include "pup-dmd.h"
#include "pup-dmd-raster.h"

namespace cyberpinball::pupdmd
{

namespace
{

MSGPI_INT_VAL_SETTING(reglageActif, "PupDmd", "PuP-Pack on the real DMD", "1: sends the PuP-Pack DMD screen to the real DMD through dmdserver (beta)", true, 0, 1, 0);
MSGPI_INT_VAL_SETTING(reglageLargeur, "PupDmdWidth", "Real DMD width", "Width in dots of the real DMD", true, 32, 256, 128);
MSGPI_INT_VAL_SETTING(reglageHauteur, "PupDmdHeight", "Real DMD height", "Height in dots of the real DMD", true, 16, 64, 32);
MSGPI_INT_VAL_SETTING(reglageRacine, "PupDmdRoot", "PUP DMD screen", "1: DMD screen of the pack (4:1); 5: FullDMD screen (16:9)", true, 1, 5, 1);
MSGPI_INT_VAL_SETTING(reglageCadrage, "PupDmdFit", "Fit", "Screen not shaped like a DMD: 0 crops to the central band, 1 shows it whole between black bars", true, 0, 1, 0);
MSGPI_INT_VAL_SETTING(reglagePort, "PupDmdPort", "dmdserver port", "TCP port of dmdserver on this computer", true, 1024, 65535, 6789);
MSGPI_STRING_VAL_SETTING(reglageDump, "PupDmdDump", "Dump file", "Test bench: file where the last image is written (PPM), empty for none", true, "", 1024);

Contexte ctxt;
unsigned int idAnnexe = 0;
AncillaryRendererDef pup {};
bool pupTrouve = false;
double pupCherchePA = -10.0;
bool enPartie = false;
Rastre rastre;
Envoi envoi;
bool envoiDemarre = false;

// Contexte de la fenêtre en cours de rendu (cas fenêtre) ; nullptr dans le cas logiciel.
VPXRenderContext2D* dehors = nullptr;
bool rasterise = false;
bool dansRendu = false;

double derniereFenetre = -10.0; // dernier rendu demandé par VPX pour la fenêtre
double dernierRaster = -10.0;
double dernierDirect = -10.0;
double ditA = -10.0;
double debutA = 0.0;
double dumpA = -10.0;
int appelsFenetre = 0, appelsDirects = 0, imagesRejouees = 0, imagesPoussees = 0, rendusVides = 0, formatsInconnus = 0;
int imagesDitesDetail = 0;
DWORD filFenetre = 0, filDirect = 0;

double maintenant()
{
   return std::chrono::duration<double>(std::chrono::steady_clock::now().time_since_epoch()).count();
}

template <typename... Args> void journal(const char* fmt, Args... args)
{
   if (!ctxt.journal)
      return;
   char ligne[320];
   std::snprintf(ligne, sizeof(ligne), fmt, args...);
   ctxt.journal(ligne);
}

bool convertir(VPXTexture t, Texture& out)
{
   VPXPluginAPI* api = ctxt.vpx ? *ctxt.vpx : nullptr;
   if (!api || !api->GetTextureInfo || !t)
      return false;
   const VPXTextureInfo* info = api->GetTextureInfo(t);
   if (!info || !info->data || !info->width || !info->height)
      return false;
   out.largeur = info->width;
   out.hauteur = info->height;
   out.pixels = info->data;
   switch (info->format)
   {
   case VPXTEXFMT_BW32F: out.format = Format::Gris32F; return true;
   case VPXTEXFMT_sRGB8: out.format = Format::Rvb8; return true;
   case VPXTEXFMT_sRGBA8: out.format = Format::Rvba8; return true;
   case VPXTEXFMT_sRGB565: out.format = Format::Rvb565; return true;
   }
   formatsInconnus++;
   return false;
}

void MSGPIAPI imageTee(VPXRenderContext2D* ctx, VPXTexture texture, float tr, float tg, float tb, float a, float tx, float ty, float tw, float th, float px, float py, float rot, float x, float y, float w, float h)
{
   if (dehors)
   {
      dehors->srcWidth = ctx->srcWidth;
      dehors->srcHeight = ctx->srcHeight;
      dehors->DrawImage(dehors, texture, tr, tg, tb, a, tx, ty, tw, th, px, py, rot, x, y, w, h);
   }
   if (!rasterise)
      return;
   Texture t;
   if (!convertir(texture, t))
      return;
   if (imagesDitesDetail < 6)
   {
      imagesDitesDetail++;
      journal("pup-dmd image fmt=%d tex=%ux%u teinte=%.2f,%.2f,%.2f a=%.2f tex=%.0f,%.0f,%.0f,%.0f rot=%.1f dest=%.1f,%.1f,%.1f,%.1f source=%.0fx%.0f", static_cast<int>(t.format), t.largeur, t.hauteur, tr, tg, tb, a, tx, ty, tw, th, rot, x,
         y, w, h, ctx->srcWidth, ctx->srcHeight);
   }
   imagesRejouees++;
   rastre.image(ctx->srcWidth, ctx->srcHeight, t, tr, tg, tb, a, tx, ty, tw, th, px, py, rot, x, y, w, h);
}

void MSGPIAPI afficheurTee(VPXRenderContext2D* ctx, VPXDisplayRenderStyle style, VPXTexture glass, float gr, float gg, float gb, float rough, float gx, float gy, float gw, float gh, float ar, float ag, float ab, VPXTexture disp,
   float dr, float dg, float db, float bright, float alpha, float pl, float pt, float pr, float pb, float x, float y, float w, float h)
{
   if (!dehors)
      return;
   dehors->srcWidth = ctx->srcWidth;
   dehors->srcHeight = ctx->srcHeight;
   dehors->DrawDisplay(dehors, style, glass, gr, gg, gb, rough, gx, gy, gw, gh, ar, ag, ab, disp, dr, dg, db, bright, alpha, pl, pt, pr, pb, x, y, w, h);
}

void MSGPIAPI segmentsTee(VPXRenderContext2D* ctx, VPXSegDisplayRenderStyle style, VPXSegDisplayHint hint, VPXTexture glass, float gr, float gg, float gb, float rough, float gx, float gy, float gw, float gh, float ar, float ag,
   float ab, SegElementType type, const float* state, float dr, float dg, float db, float bright, float alpha, float pl, float pt, float pr, float pb, float x, float y, float w, float h)
{
   if (!dehors)
      return;
   dehors->srcWidth = ctx->srcWidth;
   dehors->srcHeight = ctx->srcHeight;
   dehors->DrawSegDisplay(dehors, style, hint, glass, gr, gg, gb, rough, gx, gy, gw, gh, ar, ag, ab, type, state, dr, dg, db, bright, alpha, pl, pt, pr, pb, x, y, w, h);
}

/** Le rendu annexe de PUP, cherché une fois par seconde tant qu'il manque (les plugins se chargent dans un ordre quelconque). */
bool trouverPup(double t)
{
   if (pupTrouve)
      return true;
   if (t - pupCherchePA < 1.0)
      return false;
   pupCherchePA = t;
   AncillaryRendererDef entrees[16] {};
   GetAncillaryRendererMsg m { VPXWINDOW_ScoreView, 16, 0, entrees };
   ctxt.msg->BroadcastMsg(ctxt.endpoint, idAnnexe, &m);
   for (unsigned int i = 0; i < m.count && i < 16; i++)
      if (entrees[i].id && std::strcmp(entrees[i].id, "PUP") == 0 && entrees[i].Render)
      {
         pup = entrees[i];
         pupTrouve = true;
         journal("pup-dmd rendu PUP trouve");
      }
   return pupTrouve;
}

void ecrireDump()
{
   if (!reglageDump_Val[0])
      return;
   FILE* f = std::fopen(reglageDump_Val, "wb");
   if (!f)
      return;
   const std::vector<uint8_t>& rvb = rastre.fin();
   std::fprintf(f, "P6\n%d %d\n255\n", rastre.largeur(), rastre.hauteur());
   std::fwrite(rvb.data(), 1, rvb.size(), f);
   std::fclose(f);
}

/**
 * Un appel du Render de PUP avec un contexte dont DrawImage revient ici. `reel` : le contexte de la vraie fenêtre (tee),
 * ou nullptr (rendu logiciel, `base` est alors un contexte posé par ce module).
 */
int rendre(VPXRenderContext2D* base, VPXRenderContext2D* reel, double t)
{
   if (dansRendu)
      return 0;
   dansRendu = true;
   VPXRenderContext2D dedans = *base;
   dedans.DrawImage = imageTee;
   dedans.DrawDisplay = afficheurTee;
   dedans.DrawSegDisplay = segmentsTee;
   dehors = reel;
   // 30 images par seconde au plus sur le DMD réel : le reste du temps, PUP dessine sans rejeu.
   rasterise = enPartie && t - dernierRaster >= 0.030;
   if (rasterise)
      rastre.debut();
   imagesDitesDetail = imagesDitesDetail; // le détail des premières images est dit par imageTee
   const int rendu = pup.Render(&dedans, pup.context);
   base->srcWidth = dedans.srcWidth;
   base->srcHeight = dedans.srcHeight;
   if (rasterise)
   {
      dernierRaster = t;
      if (rastre.dessines() > 0)
      {
         envoi.pousser(rastre.fin(), rastre.largeur(), rastre.hauteur());
         imagesPoussees++;
         if (reglageDump_Val[0] && t - dumpA >= 1.0)
         {
            dumpA = t;
            ecrireDump();
         }
      }
      else
         rendusVides++;
   }
   dehors = nullptr;
   rasterise = false;
   dansRendu = false;
   if (t - ditA >= 2.0)
   {
      ditA = t;
      journal("pup-dmd t=%.2f fenetre=%d directs=%d rejouees=%d poussees=%d vides=%d inconnus=%d envoyees=%d connecte=%d source=%.0fx%.0f sortie=%.0fx%.0f", t - debutA, appelsFenetre, appelsDirects, imagesRejouees, imagesPoussees,
         rendusVides, formatsInconnus, envoi.envoyees(), envoi.connecte() ? 1 : 0, base->srcWidth, base->srcHeight, base->outWidth, base->outHeight);
   }
   return rendu;
}

int MSGPIAPI rendreFenetre(VPXRenderContext2D* ctx, void*)
{
   if (!ctx || !ctx->is2D || ctx->window != VPXWINDOW_ScoreView)
      return 0;
   const double t = maintenant();
   derniereFenetre = t;
   appelsFenetre++;
   if (!filFenetre)
   {
      filFenetre = GetCurrentThreadId();
      journal("pup-dmd rendu de la fenetre sur le fil %lu, sortie %.0fx%.0f", static_cast<unsigned long>(filFenetre), ctx->outWidth, ctx->outHeight);
   }
   if (!trouverPup(t))
      return 0;
   return rendre(ctx, ctx, t);
}

} // namespace

bool actif()
{
   return reglageActif_Val != 0;
}

void charger(const Contexte& contexte)
{
   ctxt = contexte;
   ctxt.msg->RegisterSetting(ctxt.endpoint, &reglageActif);
   ctxt.msg->RegisterSetting(ctxt.endpoint, &reglageLargeur);
   ctxt.msg->RegisterSetting(ctxt.endpoint, &reglageHauteur);
   ctxt.msg->RegisterSetting(ctxt.endpoint, &reglageRacine);
   ctxt.msg->RegisterSetting(ctxt.endpoint, &reglageCadrage);
   ctxt.msg->RegisterSetting(ctxt.endpoint, &reglagePort);
   ctxt.msg->RegisterSetting(ctxt.endpoint, &reglageDump);
   idAnnexe = ctxt.msg->GetMsgID(VPXPI_NAMESPACE, VPXPI_MSG_GET_AUX_RENDERER);
}

void decharger()
{
   envoi.arreter();
   envoiDemarre = false;
   if (idAnnexe)
      ctxt.msg->ReleaseMsgID(idAnnexe);
   idAnnexe = 0;
   ctxt = Contexte {};
}

void debutPartie()
{
   enPartie = true;
   debutA = maintenant();
   derniereFenetre = dernierRaster = dernierDirect = ditA = dumpA = -10.0;
   appelsFenetre = appelsDirects = imagesRejouees = imagesPoussees = rendusVides = formatsInconnus = imagesDitesDetail = 0;
   filFenetre = filDirect = 0;
   if (!actif())
      return;
   rastre.regler(reglageLargeur_Val, reglageHauteur_Val, reglageCadrage_Val == 1 ? Cadrage::Bandes : Cadrage::Recadrer);
   envoi.demarrer(reglagePort_Val);
   envoiDemarre = true;
   journal("pup-dmd debut dmd=%dx%d racine=%d cadrage=%d port=%d", static_cast<int>(reglageLargeur_Val), static_cast<int>(reglageHauteur_Val), static_cast<int>(reglageRacine_Val), static_cast<int>(reglageCadrage_Val),
      static_cast<int>(reglagePort_Val));
}

void finPartie()
{
   enPartie = false;
   if (envoiDemarre)
   {
      envoi.arreter();
      envoiDemarre = false;
      journal("pup-dmd fin fenetre=%d directs=%d rejouees=%d poussees=%d envoyees=%d connexions=%d", appelsFenetre, appelsDirects, imagesRejouees, imagesPoussees, envoi.envoyees(), envoi.connexions());
   }
}

void imagePrete(double t)
{
   if (!actif() || !enPartie || !envoiDemarre)
      return;
   // Une fenêtre ScoreView est rendue : c'est elle qui fait dessiner PUP (rendreFenetre).
   // Les deux premières secondes : la fenêtre peut ne pas être encore rendue, on lui laisse le temps.
   if (t - derniereFenetre < 0.5 || t - debutA < 2.0)
      return;
   if (t - dernierDirect < 0.030 || !trouverPup(t))
      return;
   dernierDirect = t;
   // Surface de PUP pour l'écran réglé : 4:1 (écran 1) ou 16:9 (écran 5, FullDMD). PUP la corrige lui-même s'il la connaît.
   VPXRenderContext2D soft {};
   soft.window = VPXWINDOW_ScoreView;
   soft.is2D = 1;
   soft.outWidth = reglageRacine_Val == 5 ? 1280.f : 1024.f;
   soft.outHeight = reglageRacine_Val == 5 ? 720.f : 256.f;
   soft.srcWidth = soft.outWidth;
   soft.srcHeight = soft.outHeight;
   soft.DrawImage = imageTee;
   soft.DrawDisplay = afficheurTee;
   soft.DrawSegDisplay = segmentsTee;
   appelsDirects++;
   if (!filDirect)
   {
      filDirect = GetCurrentThreadId();
      journal("pup-dmd rendu sans fenetre sur le fil %lu", static_cast<unsigned long>(filDirect));
   }
   rendre(&soft, nullptr, t);
}

void rendreAnnexe(GetAncillaryRendererMsg* msg)
{
   if (!msg || !actif() || msg->window != VPXWINDOW_ScoreView)
      return;
   static AncillaryRendererDef def { "CyberPinballDmd.Pup", "PuP-Pack DMD on the real DMD (Cyber Pinball)", "Lets PUP draw the Score View window and copies its image to the real DMD", nullptr, rendreFenetre };
   if (msg->count < msg->maxEntryCount && msg->entries)
      msg->entries[msg->count] = def;
   msg->count++;
}

} // namespace cyberpinball::pupdmd
