// Plugin de banc seulement (scripts/banc-son-pup.mjs), jamais livré : chaque morceau de son d'une source (le
// PuP-Pack, ou celle que nomme CYBERPINBALL_BANC_SOURCE, PinMAME pour la ROM) est remplacé par un son pur à 997 Hz, d'amplitude 0,25. Dans le fichier son de VPX, son niveau se mesure alors seul, quels que
// soient les autres sons de la table, et suit le niveau que VPX applique à la source (src/son-direct.cpp).

#define WIN32_LEAN_AND_MEAN
#include <windows.h>

#include <cmath>
#include <cstdio>
#include <cstdint>
#include <cstring>
#include <string_view>

#include "ControllerPlugin.h"
#include "vpx-compat.h"

namespace
{

const MsgPluginAPI* api = nullptr;
uint32_t endpoint = 0;
unsigned int onAudioUpdateId = 0;
double phase = 0.;
char sourceVisee[32] = "PUP";

// Sur un bureau Windows caché, aucune fenêtre n'a le focus : VPX reste en pause et PinMAME, calé sur le temps de la
// partie, ne produit aucun son. La table d'import de VPX est détournée : sans focus, la fenêtre du plateau le reçoit.
using Fenetre = void*;
Fenetre (*focusReel)() = nullptr;

Fenetre focusDuPlateau()
{
   if (const Fenetre f = focusReel())
      return f;
   const HMODULE sdl = GetModuleHandleA("SDL364.dll");
   const auto fenetres = reinterpret_cast<Fenetre* (*)(int*)>(GetProcAddress(sdl, "SDL_GetWindows"));
   const auto titre = reinterpret_cast<const char* (*)(Fenetre)>(GetProcAddress(sdl, "SDL_GetWindowTitle"));
   const auto liberer = reinterpret_cast<void (*)(void*)>(GetProcAddress(sdl, "SDL_free"));
   if (!fenetres || !titre || !liberer)
      return nullptr;
   int n = 0;
   Fenetre* const liste = fenetres(&n);
   Fenetre plateau = nullptr;
   for (int i = 0; liste && i < n; i++)
      if (std::string_view(titre(liste[i])) == "Visual Pinball Player")
         plateau = liste[i];
   liberer(liste);
   return plateau;
}

/** Remplace, dans la table d'import de l'exécutable, la fonction nommée ; l'ancienne adresse, ou nul. */
void* detourner(const char* nom, void* remplacant)
{
   const auto base = reinterpret_cast<uint8_t*>(GetModuleHandleW(nullptr));
   const auto nt = reinterpret_cast<IMAGE_NT_HEADERS*>(base + reinterpret_cast<IMAGE_DOS_HEADER*>(base)->e_lfanew);
   const IMAGE_DATA_DIRECTORY& imports = nt->OptionalHeader.DataDirectory[IMAGE_DIRECTORY_ENTRY_IMPORT];
   for (auto d = reinterpret_cast<IMAGE_IMPORT_DESCRIPTOR*>(base + imports.VirtualAddress); d->Name; d++)
   {
      auto noms = reinterpret_cast<IMAGE_THUNK_DATA*>(base + d->OriginalFirstThunk);
      auto adresses = reinterpret_cast<IMAGE_THUNK_DATA*>(base + d->FirstThunk);
      for (; noms->u1.AddressOfData; noms++, adresses++)
      {
         if (IMAGE_SNAP_BY_ORDINAL(noms->u1.Ordinal))
            continue;
         if (std::strcmp(reinterpret_cast<IMAGE_IMPORT_BY_NAME*>(base + noms->u1.AddressOfData)->Name, nom) != 0)
            continue;
         DWORD avant = 0;
         if (!VirtualProtect(&adresses->u1.Function, sizeof(void*), PAGE_READWRITE, &avant))
            return nullptr;
         void* const ancienne = reinterpret_cast<void*>(adresses->u1.Function);
         adresses->u1.Function = reinterpret_cast<ULONGLONG>(remplacant);
         VirtualProtect(&adresses->u1.Function, sizeof(void*), avant, &avant);
         return ancienne;
      }
   }
   return nullptr;
}

void MSGPIAPI onAudioUpdate(const unsigned int, void*, void* donnees)
{
   AudioUpdateMsg* const son = static_cast<AudioUpdateMsg*>(donnees);
   if (!son || !son->buffer || son->bufferSize == 0)
      return;
   MsgEndpointInfo source {};
   api->GetEndpointInfo(son->sourceId.endpointId, &source);
   if (!source.id || std::string_view(source.id) != sourceVisee)
      return;
   const bool flottant = son->sampleFormat == CTLPI_AUDIO_FORMAT_SAMPLE_FLOAT;
   const unsigned canaux = son->channelFormat == CTLPI_AUDIO_FORMAT_CHANNEL_MONO ? 1 : 2;
   const unsigned images = son->bufferSize / ((flottant ? 4 : 2) * canaux);
   for (unsigned i = 0; i < images; i++)
   {
      const float v = static_cast<float>(0.25 * std::sin(phase));
      phase = std::fmod(phase + 6.283185307179586 * 997. / son->sampleRate, 6.283185307179586);
      for (unsigned c = 0; c < canaux; c++)
      {
         if (flottant)
            reinterpret_cast<float*>(son->buffer)[i * canaux + c] = v;
         else
            reinterpret_cast<int16_t*>(son->buffer)[i * canaux + c] = static_cast<int16_t>(v * 32767.f);
      }
   }
}

} // namespace

MSGPI_EXPORT void MSGPIAPI BancSonTonPluginLoad(const uint32_t sessionId, const MsgPluginAPI* msgApi)
{
   api = msgApi;
   endpoint = sessionId;
   focusReel = reinterpret_cast<Fenetre (*)()>(detourner("SDL_GetKeyboardFocus", reinterpret_cast<void*>(&focusDuPlateau)));
   char nom[sizeof(sourceVisee)] = {};
   const DWORD n = GetEnvironmentVariableA("CYBERPINBALL_BANC_SOURCE", nom, sizeof(nom));
   if (n > 0 && n < sizeof(nom))
      memcpy(sourceVisee, nom, sizeof(nom));
   onAudioUpdateId = api->GetMsgID(CTLPI_NAMESPACE, CTLPI_AUDIO_ON_UPDATE_MSG);
   api->SubscribeMsg(endpoint, onAudioUpdateId, onAudioUpdate, nullptr);
}

MSGPI_EXPORT void MSGPIAPI BancSonTonPluginUnload()
{
   if (focusReel)
      detourner("SDL_GetKeyboardFocus", reinterpret_cast<void*>(focusReel));
   api->UnsubscribeMsg(onAudioUpdateId, onAudioUpdate, nullptr);
   api->ReleaseMsgID(onAudioUpdateId);
}
