// license:GPLv3+
//
// VPX 10.8.1 applique le gain d'une source de son ([Player] AudioSource.PUP.Gain) tel qu'il l'a lu au lancement :
// rien ne le change en partie. Mais chaque morceau de son d'un plugin passe par le message AudioUpdate, avec son
// niveau, et VPX réapplique ce niveau à chaque morceau (player.cpp, OnAudioUpdated). Ce module s'abonne avant lui
// et multiplie le niveau du PuP-Pack par le facteur que Cyber Pinball écrit pendant la partie.
//
// Échange avec l'application (app/src/table-mix.ts), par le fichier nommé dans CYBERPINBALL_SON_DIRECT :
//   <fichier>       écrit par l'application : « pid <pid de VPX> » puis « PUP <facteur> » ;
//   <fichier>.pret  écrit ici au chargement : « pid <pid> », la preuve que ce VPX entend les réglages.

#include "son-direct.h"

#define WIN32_LEAN_AND_MEAN
#include <windows.h>

#include <charconv>
#include <cmath>
#include <cstdio>
#include <cstring>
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

Contexte ctx;
std::wstring fichier;
unsigned int onAudioUpdateId = 0;
bool abonne = false;
ULONGLONG lu = 0;
float facteur = 1.f;
bool sonRecu = false;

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

void relire()
{
   const ULONGLONG maintenant = GetTickCount64();
   if (lu != 0 && maintenant - lu < RELECTURE_MS)
      return;
   lu = maintenant;
   const std::string texte = contenu();
   unsigned long pid = 0;
   char valeur[32] = {};
   float lue = 1.f;
   // Le fichier d'une autre partie (pid différent) ne compte pas.
   if (sscanf_s(texte.c_str(), "pid %lu PUP %31s", &pid, valeur, static_cast<unsigned>(sizeof(valeur))) == 2 && pid == GetCurrentProcessId())
   {
      // from_chars : point décimal quelle que soit la langue du poste.
      float f = 0.f;
      const std::from_chars_result r = std::from_chars(valeur, valeur + std::strlen(valeur), f);
      if (r.ec == std::errc {} && std::isfinite(f) && f >= 0.f && f <= FACTEUR_MAX)
         lue = f;
   }
   if (lue != facteur)
   {
      facteur = lue;
      char ligne[64];
      std::snprintf(ligne, sizeof(ligne), "son PUP facteur=%.4f", facteur);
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
   if (!source.id || std::string_view(source.id) != "PUP")
      return;
   relire();
   if (!sonRecu)
   {
      sonRecu = true;
      char ligne[96];
      std::snprintf(ligne, sizeof(ligne), "son PUP recu volume=%.4f facteur=%.4f", son->volume, facteur);
      ecrireJournal(ligne);
   }
   son->volume *= facteur;
}

void direPret()
{
   const std::wstring marque = fichier + L".pret";
   FILE* f = nullptr;
   if (_wfopen_s(&f, marque.c_str(), L"wb") != 0 || !f)
      return;
   std::fprintf(f, "pid %lu\n", GetCurrentProcessId());
   std::fclose(f);
}

} // namespace

void charger(const Contexte& contexte)
{
   ctx = contexte;
   fichier = variable(L"CYBERPINBALL_SON_DIRECT");
   lu = 0;
   facteur = 1.f;
   sonRecu = false;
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
