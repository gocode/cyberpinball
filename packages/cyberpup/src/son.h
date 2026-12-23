// Cyber Pup : sortie du son. Le plugin PuP envoie le son de ses vidéos et de ses sons (PuPSound, banque SSF) en flux
// (CTLPI_AUDIO_ON_UPDATE_MSG) : chaque message ajoute des échantillons à un flux, un message sans données le ferme.
// Ici, les flux sont mélangés (rééchantillonnés à 48 kHz, volume de chaque flux) et joués par waveOut sur une sortie
// choisie (son-sorties.h), sinon la sortie par défaut. Deux mélanges : vidéos et musique du pack au fronton, sons
// PuPSound (banque SSF : bruits mécaniques des tables PinEvent V2, bille et flippers compris) au plateau quand le son
// de Future Pinball y est séparé (Masters of the Universe, borne, 22/12/2026). Hors écran (--muet) : rien n'est
// ouvert, les échantillons sont seulement comptés, ce qui prouve que le son arrive.
#pragma once

#include <windows.h>
#include <mmsystem.h>
#include <algorithm>
#include <atomic>
#include <cmath>
#include <cstdint>
#include <deque>
#include <map>
#include <mutex>
#include <string>
#include <thread>
#include <vector>

namespace cyberpup
{

// Numéros de flux de la banque de sons du plugin PuP (PUPSoundBank::m_nextStreamId) ; ceux des vidéos partent de 0.
constexpr uint32_t kSoundBankStreamBase = 0x40000000;

// Sortie waveOut dont l'identifiant Windows (celui de l'étape « Son ») est `endpointId` ; WAVE_MAPPER (sortie par
// défaut) si elle est absente ou si rien n'est demandé.
inline UINT WaveOutOf(const std::wstring& endpointId, bool* found = nullptr)
{
   constexpr UINT kQueryId = 0x0800 + 17, kQueryIdSize = 0x0800 + 18; // DRV_QUERYFUNCTIONINSTANCEID(SIZE), mmddk.h
   if (found)
      *found = false;
   if (endpointId.empty())
      return WAVE_MAPPER;
   const UINT n = waveOutGetNumDevs();
   for (UINT i = 0; i < n; i++)
   {
      const HWAVEOUT dev = reinterpret_cast<HWAVEOUT>(static_cast<UINT_PTR>(i));
      ULONG size = 0;
      if (waveOutMessage(dev, kQueryIdSize, reinterpret_cast<DWORD_PTR>(&size), 0) != MMSYSERR_NOERROR || size < sizeof(wchar_t))
         continue;
      std::wstring id(size / sizeof(wchar_t), L'\0');
      if (waveOutMessage(dev, kQueryId, reinterpret_cast<DWORD_PTR>(id.data()), size) != MMSYSERR_NOERROR)
         continue;
      id.resize(wcslen(id.c_str()));
      if (_wcsicmp(id.c_str(), endpointId.c_str()) == 0)
      {
         if (found)
            *found = true;
         return i;
      }
   }
   return WAVE_MAPPER;
}

class Mixer
{
public:
   static constexpr int kRate = 48000;
   static constexpr int kChunkFrames = 960; // 20 ms
   static constexpr int kChunks = 4;

   // Ajoute des échantillons à un flux (format du plugin : mono ou stéréo, int16 ou float).
   void Push(uint64_t stream, bool stereo, bool isFloat, double rate, float volume, const uint8_t* data, size_t bytes)
   {
      const size_t sampleBytes = isFloat ? 4 : 2;
      const size_t channels = stereo ? 2 : 1;
      const size_t frames = bytes / (sampleBytes * channels);
      std::lock_guard lock(m_mutex);
      Stream& s = m_streams[stream];
      s.rate = rate > 0 ? rate : kRate;
      s.volume = volume;
      for (size_t i = 0; i < frames; i++)
      {
         float l, r;
         if (isFloat)
         {
            const float* f = reinterpret_cast<const float*>(data) + i * channels;
            l = f[0];
            r = stereo ? f[1] : f[0];
         }
         else
         {
            const int16_t* p = reinterpret_cast<const int16_t*>(data) + i * channels;
            l = p[0] / 32768.f;
            r = (stereo ? p[1] : p[0]) / 32768.f;
         }
         s.frames.push_back({ l, r });
      }
      // Plus de 2 s d'avance (sortie bloquée, flux sans fin) : le plus ancien part, le son reste calé sur l'image.
      const size_t max = static_cast<size_t>(s.rate * 2);
      if (s.frames.size() > max)
         s.frames.erase(s.frames.begin(), s.frames.begin() + static_cast<std::ptrdiff_t>(s.frames.size() - max));
      m_received += frames;
      m_maxStreams = std::max(m_maxStreams, static_cast<int>(m_streams.size()));
   }

   void Close(uint64_t stream)
   {
      std::lock_guard lock(m_mutex);
      m_streams.erase(stream);
   }

   // muet : pas de sortie (essais hors écran) ; les échantillons sont comptés quand même.
   bool Start(bool muted, UINT device = WAVE_MAPPER)
   {
      if (muted)
         return true;
      WAVEFORMATEX fmt {};
      fmt.wFormatTag = WAVE_FORMAT_PCM;
      fmt.nChannels = 2;
      fmt.nSamplesPerSec = kRate;
      fmt.wBitsPerSample = 16;
      fmt.nBlockAlign = 4;
      fmt.nAvgBytesPerSec = kRate * 4;
      m_event = CreateEventW(nullptr, FALSE, FALSE, nullptr);
      if (waveOutOpen(&m_wave, device, &fmt, reinterpret_cast<DWORD_PTR>(m_event), 0, CALLBACK_EVENT) != MMSYSERR_NOERROR)
      {
         CloseHandle(m_event);
         m_event = nullptr;
         m_wave = nullptr;
         return false;
      }
      for (int i = 0; i < kChunks; i++)
      {
         m_buffers[i].assign(kChunkFrames * 2, 0);
         m_headers[i] = {};
         m_headers[i].lpData = reinterpret_cast<LPSTR>(m_buffers[i].data());
         m_headers[i].dwBufferLength = kChunkFrames * 4;
         waveOutPrepareHeader(m_wave, &m_headers[i], sizeof(WAVEHDR));
      }
      m_running = true;
      m_thread = std::thread([this] { Run(); });
      return true;
   }

   void Stop()
   {
      m_running = false;
      if (m_thread.joinable())
      {
         SetEvent(m_event);
         m_thread.join();
      }
      if (m_wave)
      {
         waveOutReset(m_wave);
         for (int i = 0; i < kChunks; i++)
            waveOutUnprepareHeader(m_wave, &m_headers[i], sizeof(WAVEHDR));
         waveOutClose(m_wave);
         m_wave = nullptr;
      }
      if (m_event)
         CloseHandle(m_event);
      m_event = nullptr;
   }

   // Part du volume de tous les flux (bruits= du réglage de Future Pinball, pour la sortie du plateau).
   void SetGain(float gain) { m_gain = std::clamp(gain, 0.f, 1.f); }
   uint64_t Received() const { return m_received; }
   int MaxStreams() const { return m_maxStreams; }
   bool Playing() const { return m_wave != nullptr; }

private:
   struct Frame { float l, r; };
   struct Stream
   {
      std::deque<Frame> frames;
      double rate = kRate;
      double pos = 0.0;
      float volume = 1.f;
   };

   void Mix(int16_t* out, int frames)
   {
      std::vector<float> acc(static_cast<size_t>(frames) * 2, 0.f);
      {
         std::lock_guard lock(m_mutex);
         const float gain = m_gain;
         for (auto& [id, s] : m_streams)
         {
            const double step = s.rate / kRate;
            const float volume = s.volume * gain;
            for (int i = 0; i < frames && s.frames.size() >= 2; i++)
            {
               const size_t k = static_cast<size_t>(s.pos);
               if (k + 1 >= s.frames.size())
                  break;
               const float t = static_cast<float>(s.pos - k);
               const Frame& a = s.frames[k];
               const Frame& b = s.frames[k + 1];
               acc[2 * i] += (a.l + (b.l - a.l) * t) * volume;
               acc[2 * i + 1] += (a.r + (b.r - a.r) * t) * volume;
               s.pos += step;
            }
            const size_t used = static_cast<size_t>(s.pos);
            if (used > 0)
            {
               const size_t drop = std::min(used, s.frames.size());
               s.frames.erase(s.frames.begin(), s.frames.begin() + static_cast<std::ptrdiff_t>(drop));
               s.pos -= static_cast<double>(drop);
            }
         }
      }
      for (size_t i = 0; i < acc.size(); i++)
         out[i] = static_cast<int16_t>(std::lround(std::clamp(acc[i], -1.f, 1.f) * 32767.f));
   }

   void Run()
   {
      // Le processus est sous la normale (Future Pinball d'abord) : le son seul reste prioritaire, pour ne pas craquer.
      SetThreadPriority(GetCurrentThread(), THREAD_PRIORITY_TIME_CRITICAL);
      for (int i = 0; i < kChunks; i++)
      {
         Mix(m_buffers[i].data(), kChunkFrames);
         waveOutWrite(m_wave, &m_headers[i], sizeof(WAVEHDR));
      }
      while (m_running)
      {
         WaitForSingleObject(m_event, 100);
         for (int i = 0; i < kChunks && m_running; i++)
            if (m_headers[i].dwFlags & WHDR_DONE)
            {
               Mix(m_buffers[i].data(), kChunkFrames);
               waveOutWrite(m_wave, &m_headers[i], sizeof(WAVEHDR));
            }
      }
   }

   std::mutex m_mutex;
   std::map<uint64_t, Stream> m_streams;
   std::atomic<uint64_t> m_received { 0 };
   std::atomic<float> m_gain { 1.f };
   int m_maxStreams = 0;
   HWAVEOUT m_wave = nullptr;
   HANDLE m_event = nullptr;
   WAVEHDR m_headers[kChunks] {};
   std::vector<int16_t> m_buffers[kChunks];
   std::atomic<bool> m_running { false };
   std::thread m_thread;
};

} // namespace cyberpup
