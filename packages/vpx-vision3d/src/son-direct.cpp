// license:GPLv3+
//
// VPX 10.8.1 applique le gain d'une source de son ([Player] AudioSource.PUP.Gain) tel qu'il l'a lu au lancement :
// rien ne le change en partie. Mais chaque morceau de son d'un plugin passe par le message AudioUpdate, avec son
// niveau, et VPX réapplique ce niveau à chaque morceau (player.cpp, OnAudioUpdated). Ce module s'abonne avant lui
// et multiplie le niveau du PuP-Pack et de la ROM (PinMAME, ou AltSound) par le facteur que Cyber Pinball écrit
// pendant la partie, un par source.
//
// Échange avec l'application (app/src/table-mix.ts), par le fichier nommé dans CYBERPINBALL_SON_DIRECT :
//   <fichier>       écrit par l'application : « pid <pid de VPX> » puis une ligne « <source> <facteur> » ;
//   <fichier>.pret  écrit ici au chargement : « pid <pid> » puis « sources <sources> », la preuve que ce VPX
//                   entend leurs réglages.
//
// Le facteur porte aussi ce que le gain du .ini ne dit pas à VPX, qui le borne à 2 et enlève le réglage à zéro : le
// vrai silence (0) et 200 % (quatre fois l'amplitude).
//
// Journal, dans toutes les parties : une ligne au premier son de chaque source, une à chaque changement de facteur.
// Une source sans réglage (lecteur Windows Media, plugin inconnu) y est dite « sans reglage ».

#include "son-direct.h"

#include <charconv>
#include <cmath>
#include <cstdio>
#include <iterator>
#include <string>
#include <string_view>

#include "ControllerPlugin.h"
#include "fichier-direct.h"
#include "vpx-compat.h"

namespace cyberpinball::sondirect
{
namespace
{

constexpr float FACTEUR_MAX = 4000.f; // un gain enregistré à 0,001 (0 %) monté à 200 %, soit une amplitude de 4
/** Les identifiants des plugins de VPX dont le son se règle (packages/core/src/table-mix.ts, GAIN_SOURCES). */
/** VPMU : le son d'une machine Stern SPIKE 2 jouée par le plugin VPMU de VPX 10.9 (la ROM d'une table VPMU). */
constexpr std::string_view SOURCES[] = { "PUP", "PinMAME", "AltSound", "VPMU" };
constexpr size_t NB_SOURCES = std::size(SOURCES);

Contexte ctx;
std::wstring fichier;
unsigned int onAudioUpdateId = 0;
bool abonne = false;
ULONGLONG lu = 0;
float facteurs[NB_SOURCES] = { 1.f, 1.f, 1.f, 1.f };
bool sonRecu[NB_SOURCES] = {};
/** Les sources sans réglage déjà dites dans le journal ; au-delà, elles ne le sont plus. */
uint32_t autres[8] = {};
size_t nbAutres = 0;

void ecrireJournal(const char* ligne)
{
   if (ctx.journal)
      ctx.journal(ligne);
}

/** Le facteur écrit pour cette source ; 1 sans ligne à son nom ou avec une valeur illisible. */
float facteurEcrit(std::string_view texte, std::string_view source)
{
   while (!texte.empty())
   {
      const size_t fin = texte.find('\n');
      std::string_view ligne = texte.substr(0, fin);
      texte = fin == std::string_view::npos ? std::string_view {} : texte.substr(fin + 1);
      if (!ligne.empty() && ligne.back() == '\r')
         ligne.remove_suffix(1);
      if (ligne.size() <= source.size() + 1 || ligne.substr(0, source.size()) != source || ligne[source.size()] != ' ')
         continue;
      // from_chars : point décimal quelle que soit la langue du poste.
      float f = 0.f;
      const std::from_chars_result r = std::from_chars(ligne.data() + source.size() + 1, ligne.data() + ligne.size(), f);
      if (r.ec == std::errc {} && std::isfinite(f) && f >= 0.f && f <= FACTEUR_MAX)
         return f;
   }
   return 1.f;
}

void relire()
{
   const ULONGLONG maintenant = GetTickCount64();
   if (lu != 0 && maintenant - lu < direct::RELECTURE_MS)
      return;
   lu = maintenant;
   const std::string texte = direct::contenu(fichier);
   unsigned long pid = 0;
   // Le fichier d'une autre partie (pid différent) ne compte pas.
   const bool aNous = sscanf_s(texte.c_str(), "pid %lu", &pid) == 1 && pid == GetCurrentProcessId();
   for (size_t i = 0; i < NB_SOURCES; i++)
   {
      const float lue = aNous ? facteurEcrit(texte, SOURCES[i]) : 1.f;
      if (lue == facteurs[i])
         continue;
      facteurs[i] = lue;
      char ligne[64];
      std::snprintf(ligne, sizeof(ligne), "son %s facteur=%.4f", SOURCES[i].data(), lue);
      ecrireJournal(ligne);
   }
}

void direAutre(const uint32_t endpoint, const char* const nom, const float volume)
{
   for (size_t i = 0; i < nbAutres; i++)
      if (autres[i] == endpoint)
         return;
   if (nbAutres == std::size(autres))
      return;
   autres[nbAutres++] = endpoint;
   char ligne[128];
   std::snprintf(ligne, sizeof(ligne), "son %.48s recu volume=%.4f sans reglage", nom, volume);
   ecrireJournal(ligne);
}

void MSGPIAPI onAudioUpdate(const unsigned int, void*, void* donnees)
{
   AudioUpdateMsg* const son = static_cast<AudioUpdateMsg*>(donnees);
   if (!son || !son->buffer || son->bufferSize == 0)
      return;
   MsgEndpointInfo source {};
   ctx.msg->GetEndpointInfo(son->sourceId.endpointId, &source);
   if (!source.id)
      return;
   size_t i = 0;
   while (i < NB_SOURCES && SOURCES[i] != source.id)
      i++;
   if (i == NB_SOURCES)
   {
      direAutre(son->sourceId.endpointId, source.id, son->volume);
      return;
   }
   relire();
   if (!sonRecu[i])
   {
      sonRecu[i] = true;
      char ligne[96];
      std::snprintf(ligne, sizeof(ligne), "son %s recu volume=%.4f facteur=%.4f", SOURCES[i].data(), son->volume, facteurs[i]);
      ecrireJournal(ligne);
   }
   son->volume *= facteurs[i];
}

void direPret()
{
   std::string sources = "sources";
   for (const std::string_view source : SOURCES)
      sources.append(" ").append(source);
   direct::direPret(fichier, sources + "\n");
}

} // namespace

void charger(const Contexte& contexte)
{
   ctx = contexte;
   fichier = direct::variable(L"CYBERPINBALL_SON_DIRECT");
   lu = 0;
   nbAutres = 0;
   for (size_t i = 0; i < NB_SOURCES; i++)
   {
      facteurs[i] = 1.f;
      sonRecu[i] = false;
   }
   if (fichier.empty() || !ctx.msg)
      return;
   onAudioUpdateId = ctx.msg->GetMsgID(CTLPI_NAMESPACE, CTLPI_AUDIO_ON_UPDATE_MSG);
   ctx.msg->SubscribeMsg(ctx.endpoint, onAudioUpdateId, onAudioUpdate, nullptr);
   abonne = true;
   direPret();
}

void decharger()
{
   if (abonne)
   {
      ctx.msg->UnsubscribeMsg(onAudioUpdateId, onAudioUpdate, nullptr);
      ctx.msg->ReleaseMsgID(onAudioUpdateId);
      abonne = false;
   }
   ctx = Contexte {};
}

} // namespace cyberpinball::sondirect
