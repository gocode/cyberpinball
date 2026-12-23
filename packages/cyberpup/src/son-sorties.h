// Cyber Pup : sur quelle sortie jouer. Cyber Pinball sépare le son de Future Pinball par son mandataire de fmod, réglé
// par cyberpinball-fmod.ini dans le dossier du jeu (plateau=, fronton= : noms Windows des sorties ; bruits= : part du
// volume des bruits mécaniques). Cyber Pup lit le même fichier : les sons PuPSound du pack (banque SSF, bruits
// mécaniques des tables PinEvent V2) vont au plateau avec les bruits du jeu, ses vidéos et sa musique au fronton.
// Sans ce fichier (son non séparé) : tout sur la sortie par défaut, comme le jeu.
#pragma once

#include <windows.h>
#include <mmdeviceapi.h>
#include <propsys.h>
#include <tlhelp32.h>

#include <filesystem>
#include <fstream>
#include <sstream>
#include <string>

#include "son.h"

namespace cyberpup
{

struct SoundSettings
{
   std::wstring file;               // fichier lu (vide : aucun)
   std::wstring playfield, backglass; // noms Windows des sorties (vides : non séparé)
   int noisePct = 100;
};

inline std::wstring Widen(const std::string& s)
{
   if (s.empty())
      return {};
   const int n = MultiByteToWideChar(CP_UTF8, 0, s.data(), static_cast<int>(s.size()), nullptr, 0);
   std::wstring w(static_cast<size_t>(n), L'\0');
   MultiByteToWideChar(CP_UTF8, 0, s.data(), static_cast<int>(s.size()), w.data(), n);
   return w;
}

// Même lecture que le mandataire de fmod (UTF-8, clé=valeur, BOM toléré).
inline SoundSettings ReadSoundSettings(const std::filesystem::path& file)
{
   SoundSettings s;
   std::ifstream in(file, std::ios::binary);
   if (!in)
      return s;
   s.file = file.wstring();
   std::stringstream all;
   all << in.rdbuf();
   std::string text = all.str();
   if (text.compare(0, 3, "\xEF\xBB\xBF") == 0)
      text.erase(0, 3);
   std::istringstream lines(text);
   std::string line;
   while (std::getline(lines, line))
   {
      while (!line.empty() && (line.back() == '\r' || line.back() == ' '))
         line.pop_back();
      const size_t eq = line.find('=');
      if (eq == std::string::npos || line[0] == ';' || line[0] == '[')
         continue;
      const std::string key = line.substr(0, eq), value = line.substr(eq + 1);
      if (key == "plateau")
         s.playfield = Widen(value);
      else if (key == "fronton")
         s.backglass = Widen(value);
      else if (key == "bruits")
         s.noisePct = std::clamp(atoi(value.c_str()), 0, 100);
   }
   return s;
}

// Le fichier de réglages du jeu en cours : à côté de « Future Pinball.exe » (le client de Cyber Pup). Vide : pas trouvé.
inline std::filesystem::path RunningGameSettings()
{
   const HANDLE snap = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
   if (snap == INVALID_HANDLE_VALUE)
      return {};
   std::filesystem::path found;
   PROCESSENTRY32W e { sizeof(e) };
   for (BOOL ok = Process32FirstW(snap, &e); ok && found.empty(); ok = Process32NextW(snap, &e))
   {
      if (_wcsicmp(e.szExeFile, L"Future Pinball.exe") != 0)
         continue;
      const HANDLE p = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, FALSE, e.th32ProcessID);
      if (!p)
         continue;
      wchar_t exe[MAX_PATH * 2];
      DWORD size = static_cast<DWORD>(std::size(exe));
      if (QueryFullProcessImageNameW(p, 0, exe, &size))
      {
         const std::filesystem::path ini = std::filesystem::path(exe).parent_path() / L"cyberpinball-fmod.ini";
         std::error_code ec;
         if (std::filesystem::exists(ini, ec))
            found = ini;
      }
      CloseHandle(p);
   }
   CloseHandle(snap);
   return found;
}

// Identifiant Windows de la sortie de ce nom (PKEY_Device_FriendlyName, celui que fmod lit aussi). Vide : absente.
inline std::wstring EndpointIdByName(const std::wstring& name)
{
   if (name.empty())
      return {};
   static const PROPERTYKEY kFriendlyName { { 0xa45c254e, 0xdf1c, 0x4efd, { 0x80, 0x20, 0x67, 0xd1, 0x46, 0xa8, 0x50, 0xe0 } }, 14 };
   std::wstring id;
   // Appelé aussi depuis le fil du son du plugin : COM y est peut-être absent (sans effet s'il y est déjà).
   const HRESULT com = CoInitializeEx(nullptr, COINIT_MULTITHREADED);
   struct ComScope { HRESULT hr; ~ComScope() { if (SUCCEEDED(hr)) CoUninitialize(); } } comScope { com };
   IMMDeviceEnumerator* enumerator = nullptr;
   if (FAILED(CoCreateInstance(__uuidof(MMDeviceEnumerator), nullptr, CLSCTX_ALL, __uuidof(IMMDeviceEnumerator), reinterpret_cast<void**>(&enumerator))))
      return {};
   IMMDeviceCollection* devices = nullptr;
   UINT count = 0;
   if (SUCCEEDED(enumerator->EnumAudioEndpoints(eRender, DEVICE_STATE_ACTIVE, &devices)) && SUCCEEDED(devices->GetCount(&count)))
   {
      for (UINT i = 0; i < count && id.empty(); i++)
      {
         IMMDevice* device = nullptr;
         if (FAILED(devices->Item(i, &device)))
            continue;
         IPropertyStore* props = nullptr;
         if (SUCCEEDED(device->OpenPropertyStore(STGM_READ, &props)))
         {
            PROPVARIANT v;
            PropVariantInit(&v);
            if (SUCCEEDED(props->GetValue(kFriendlyName, &v)) && v.vt == VT_LPWSTR && _wcsicmp(v.pwszVal, name.c_str()) == 0)
            {
               LPWSTR text = nullptr;
               if (SUCCEEDED(device->GetId(&text)))
               {
                  id = text;
                  CoTaskMemFree(text);
               }
            }
            PropVariantClear(&v);
            props->Release();
         }
         device->Release();
      }
   }
   if (devices)
      devices->Release();
   enumerator->Release();
   return id;
}

// Sortie waveOut de la sortie Windows de ce nom ; WAVE_MAPPER (sortie par défaut) si le nom est vide ou absent.
inline UINT WaveOutByName(const std::wstring& name, bool* found = nullptr)
{
   return WaveOutOf(EndpointIdByName(name), found);
}

} // namespace cyberpup
