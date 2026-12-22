// Faux fmod 3.7 pour le banc du mandataire (banc.cpp) : mêmes noms exportés que le vrai (_FSOUND_xxx@N), aucune carte son.
// Chaque copie (fmod-plateau.dll, fmod-fronton.dll, ou fmod.dll) reconnaît son rôle à son nom de fichier et écrit
// chaque appel dans fake-<rôle>.log à côté d'elle ; le banc relit ces fichiers. Comme le vrai fmod, toutes les copies
// rendent le MÊME numéro de canal (4096) : c'est ce qui oblige le mandataire à marquer les canaux du fronton.
// FAKE_FMOD_FAIL=<rôle> : l'initialisation de cette copie échoue (essai de repli).

#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <cstdio>
#include <cstdarg>
#include <string>

namespace {
std::wstring gDir;
std::string gRole = "?";
int gDriver = 0;
long gStreams = 0;

void note(const char* fmt, ...) {
  char line[512];
  va_list ap; va_start(ap, fmt); _vsnprintf_s(line, sizeof line, _TRUNCATE, fmt, ap); va_end(ap);
  std::wstring file = gDir + L"fake-" + std::wstring(gRole.begin(), gRole.end()) + L".log";
  FILE* f = nullptr;
  if (_wfopen_s(&f, file.c_str(), L"ab") == 0 && f) { fprintf(f, "%s\n", line); fclose(f); }
}
const char* kDrivers[] = {"Sortie principale", "Haut-parleurs (Carte \xC3\xA9)", "Casque (Carte B)"};
}  // namespace

#define FK(ret, name, bytes, params) \
  extern "C" ret __stdcall Fk_##name params; \
  __pragma(comment(linker, "/EXPORT:_FSOUND_" #name "@" #bytes "=_Fk_" #name "@" #bytes)) \
  extern "C" ret __stdcall Fk_##name params

FK(signed char, SetOutput, 4, (int o)) { note("SetOutput %d", o); return 1; }
FK(signed char, SetDriver, 4, (int d)) { gDriver = d; note("SetDriver %d", d); return 1; }
FK(signed char, SetMixer, 4, (int m)) { note("SetMixer %d", m); return 1; }
FK(signed char, SetHWND, 4, (void* h)) { note("SetHWND %d", h ? 1 : 0); return 1; }
FK(signed char, Init, 12, (int rate, int ch, unsigned flags)) {
  char fail[64] = {};
  GetEnvironmentVariableA("FAKE_FMOD_FAIL", fail, sizeof fail);
  bool ko = gRole == fail;
  note("Init driver=%d rate=%d ch=%d flags=%u %s", gDriver, rate, ch, flags, ko ? "ECHEC" : "ok");
  return ko ? 0 : 1;
}
FK(void, Close, 0, ()) { note("Close"); }
FK(void, Update, 0, ()) {}
FK(int, GetNumDrivers, 0, ()) { return 3; }
FK(const char*, GetDriverName, 4, (int i)) { return i >= 0 && i < 3 ? kDrivers[i] : nullptr; }
FK(void*, Stream_Open, 16, (const char* name, unsigned mode, int, int)) { note("Stream_Open %s mode=0x%x", name ? name : "?", mode); return reinterpret_cast<void*>(static_cast<size_t>(0x1000 + ++gStreams)); }
FK(int, Stream_Play, 8, (int ch, void*)) { note("Stream_Play ch=%d", ch); return 4096; }
FK(int, Stream_PlayEx, 16, (int ch, void*, void*, signed char paused)) { note("Stream_PlayEx ch=%d paused=%d", ch, paused); return 4096; }
FK(signed char, Stream_Stop, 4, (void*)) { note("Stream_Stop"); return 1; }
FK(signed char, Stream_Close, 4, (void*)) { note("Stream_Close"); return 1; }
FK(signed char, Stream_SetMode, 8, (void*, unsigned)) { note("Stream_SetMode"); return 1; }
FK(int, Stream_GetLengthMs, 4, (void*)) { return 5000; }
FK(void*, Sample_Load, 20, (int, const char* name, unsigned mode, int, int)) { note("Sample_Load %s mode=0x%x", name ? name : "?", mode); return reinterpret_cast<void*>(static_cast<size_t>(0x2000)); }
FK(void, Sample_Free, 4, (void*)) { note("Sample_Free"); }
FK(unsigned, Sample_GetLength, 4, (void*)) { return 44100; }
FK(signed char, Sample_GetDefaults, 20, (void*, int* f, int* v, int* p, int* r)) { if (f) *f = 44100; if (v) *v = 255; if (p) *p = 128; if (r) *r = 0; return 1; }
FK(int, PlaySoundEx, 16, (int ch, void*, void*, signed char paused)) { note("PlaySoundEx ch=%d paused=%d", ch, paused); return 4096; }
FK(signed char, SetPaused, 8, (int ch, signed char p)) { note("SetPaused ch=%d p=%d", ch, p); return 1; }
FK(signed char, SetVolume, 8, (int ch, int v)) { note("SetVolume ch=%d v=%d", ch, v); return 1; }
FK(signed char, SetFrequency, 8, (int ch, int f)) { note("SetFrequency ch=%d f=%d", ch, f); return 1; }
FK(int, GetFrequency, 4, (int ch)) { note("GetFrequency ch=%d", ch); return 44100; }
FK(signed char, IsPlaying, 4, (int ch)) { note("IsPlaying ch=%d", ch); return 1; }
FK(signed char, StopSound, 4, (int ch)) { note("StopSound ch=%d", ch); return 1; }

BOOL APIENTRY DllMain(HMODULE self, DWORD reason, LPVOID) {
  if (reason == DLL_PROCESS_ATTACH) {
    DisableThreadLibraryCalls(self);
    wchar_t path[MAX_PATH] = {};
    GetModuleFileNameW(self, path, MAX_PATH);
    std::wstring p = path;
    gDir = p.substr(0, p.find_last_of(L"\\/") + 1);
    std::wstring name = p.substr(p.find_last_of(L"\\/") + 1);
    gRole = name.find(L"fronton") != std::wstring::npos ? "fronton" : name.find(L"plateau") != std::wstring::npos ? "plateau" : "autre";
  }
  return TRUE;
}
