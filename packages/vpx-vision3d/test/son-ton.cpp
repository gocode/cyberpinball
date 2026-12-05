// Plugin de banc seulement (scripts/banc-son-pup.mjs), jamais livré : chaque morceau de son du PuP-Pack est remplacé
// par un son pur à 997 Hz, d'amplitude 0,25. Dans le fichier son de VPX, son niveau se mesure alors seul, quels que
// soient les autres sons de la table, et suit le niveau que VPX applique à la source (src/son-direct.cpp).

#define WIN32_LEAN_AND_MEAN
#include <windows.h>

#include <cmath>
#include <cstdint>
#include <string_view>

#include "ControllerPlugin.h"
#include "vpx-compat.h"

namespace
{

const MsgPluginAPI* api = nullptr;
uint32_t endpoint = 0;
unsigned int onAudioUpdateId = 0;
double phase = 0.;

void MSGPIAPI onAudioUpdate(const unsigned int, void*, void* donnees)
{
   AudioUpdateMsg* const son = static_cast<AudioUpdateMsg*>(donnees);
   if (!son || !son->buffer || son->bufferSize == 0)
      return;
   MsgEndpointInfo source {};
   api->GetEndpointInfo(son->sourceId.endpointId, &source);
   if (!source.id || std::string_view(source.id) != "PUP")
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
   onAudioUpdateId = api->GetMsgID(CTLPI_NAMESPACE, CTLPI_AUDIO_ON_UPDATE_MSG);
   api->SubscribeMsg(endpoint, onAudioUpdateId, onAudioUpdate, nullptr);
}

MSGPI_EXPORT void MSGPIAPI BancSonTonPluginUnload()
{
   api->UnsubscribeMsg(onAudioUpdateId, onAudioUpdate, nullptr);
   api->ReleaseMsgID(onAudioUpdateId);
}
