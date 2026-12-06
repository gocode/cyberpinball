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

#include "son-direct.h"

#define WIN32_LEAN_AND_MEAN
#include <windows.h>

#include <charconv>
#include <cmath>
#include <cstdio>
#include <iterator>
#include <string>
#include <string_view>

#include "ControllerPlugin.h"
#include "vpx-compat.h"

namespace cyberpinball::sondirect
{
namespace
{

constexpr ULONGLONG RELECTURE_MS = 100;
constexpr float FACTEUR_MAX = 4000.f; // un gain enregistré à 0,001 monté à 200 % : 2000
/** Les identifiants des plugins de VPX dont le son se règle (packages/core/src/table-mix.ts, GAIN_SOURCES). */
constexpr std::string_view SOURCES[] = { "PUP", "PinMAME", "AltSound" };
constexpr size_t NB_SOURCES = std::size(SOURCES);

Contexte ctx;
std::wstring fichier;
unsigned int onAudioUpdateId = 0;
bool abonne = false;
ULONGLONG lu = 0;
float facteurs[NB_SOURCES] = { 1.f, 1.f, 1.f };
bool sonRecu[NB_SOURCES] = {};

void ecrireJournal(const char* ligne)
{
   if (ctx.journal)
      ctx.journal(ligne);
}

std::wstring variable(const wchar_t* nom)
{
   const DWORD n = GetEnvironmentVariableW(nom, nullptr, 0);
   if (n == 0)
      return {};
   std::wstring valeur(n, L'\0');
   const DWORD ecrit = GetEnvironmentVariableW(nom, valeur.data(), n);
   valeur.resize(ecrit < n ? ecrit : 0);
   return valeur;
}

/** Le contenu du fichier de réglage, sans gêner son remplacement par l'application. */
std::string contenu()
{
   const HANDLE h = CreateFileW(fichier.c_str(), GENERIC_READ, FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE, nullptr, OPEN_EXISTING, FILE_ATTRIBUTE_NORMAL, nullptr);
   if (h == INVALID_HANDLE_VALUE)
      return {};
   char tampon[256];
   DWORD n = 0;
   const BOOL ok = ReadFile(h, tampon, sizeof(tampon) - 1, &n, nullptr);
   CloseHandle(h);
   return ok ? std::string(tampon, n) : std::string {};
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
   if (lu != 0 && maintenant - lu < RELECTURE_MS)
      return;
   lu = maintenant;
   const std::string texte = contenu();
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
      return;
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
   const std::wstring marque = fichier + L".pret";
   FILE* f = nullptr;
   if (_wfopen_s(&f, marque.c_str(), L"wb") != 0 || !f)
      return;
   std::fprintf(f, "pid %lu\nsources", GetCurrentProcessId());
   for (const std::string_view source : SOURCES)
      std::fprintf(f, " %s", source.data());
   std::fprintf(f, "\n");
   std::fclose(f);
}

} // namespace

void charger(const Contexte& contexte)
{
   ctx = contexte;
   fichier = variable(L"CYBERPINBALL_SON_DIRECT");
   lu = 0;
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
