// Mandataire de fmod 3.74 pour Future Pinball : sépare les sons sur deux sorties de la borne.
//
// Future Pinball (32 bits) importe 22 fonctions de « fmod.dll » (2007) et fmod 3.7 n'a qu'UNE sortie par processus.
// Ce fichier prend la place de fmod.dll dans le dossier du jeu et charge DEUX copies du vrai fmod, sous deux noms
// (fmod-plateau.dll, fmod-fronton.dll : deux modules, donc deux états globaux indépendants) :
//   - les flux (FSOUND_Stream_*), qui sont la musique du jeu, vont à la copie initialisée sur la sortie du FRONTON ;
//   - les échantillons (FSOUND_Sample_*, FSOUND_PlaySoundEx), qui sont les bruits mécaniques (flippers, bumpers,
//     bille, solénoïdes), vont à la copie initialisée sur la sortie du PLATEAU.
// Les numéros de canal rendus par la copie du fronton sont marqués (bit 30) pour que les appels suivants
// (volume, pause, arrêt) retrouvent la bonne copie.
//
// Réglages : cyberpinball-fmod.ini à côté de la DLL (posé par Cyber Pinball au lancement de la partie) :
//   plateau=<nom du pilote DirectSound>   fronton=<nom du pilote DirectSound>   journal=<fichier>
//   essai=silence  (aucun son : sortie NOSOUND, pour tracer les appels sur un PC de développement)
//   bruits=<0 à 100>  musique=<0 à 100>  (équilibre : part, en pour cent, du volume que le jeu demande, appliquée aux
//   bruits mécaniques (échantillons, copie du plateau) et à la musique (flux, copie du fronton) ; absent = 100, rien
//   n'est touché. C'est le volume DANS le jeu qui change : jamais le volume de la sortie de Windows.)
// Sans fichier, ou si une copie manque ou échoue : une seule copie, le comportement d'origine de fmod.
// Journal (lignes « Son : … ») : où partent la musique et les sons mécaniques.

#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <cstdio>
#include <cstdlib>
#include <cstdarg>
#include <cstring>
#include <cwchar>
#include <string>
#include <vector>

namespace {

constexpr int kTag = 0x40000000;   // canal de la copie du fronton
constexpr int kAll = -3;           // FSOUND_ALL
constexpr unsigned kLoadMemory = 0x00008000; // FSOUND_LOADMEMORY (fmod 3.7)

typedef signed char (__stdcall* tSetOutput)(int);
typedef signed char (__stdcall* tSetDriver)(int);
typedef signed char (__stdcall* tSetMixer)(int);
typedef signed char (__stdcall* tSetHWND)(void*);
typedef signed char (__stdcall* tInit)(int, int, unsigned);
typedef void (__stdcall* tVoid)();
typedef int (__stdcall* tGetNum)();
typedef const char* (__stdcall* tGetName)(int);
typedef void* (__stdcall* tStreamOpen)(const char*, unsigned, int, int);
typedef int (__stdcall* tStreamPlay)(int, void*);
typedef int (__stdcall* tStreamPlayEx)(int, void*, void*, signed char);
typedef signed char (__stdcall* tStreamStop)(void*);
typedef signed char (__stdcall* tStreamClose)(void*);
typedef signed char (__stdcall* tStreamSetMode)(void*, unsigned);
typedef int (__stdcall* tStreamGetLengthMs)(void*);
typedef void* (__stdcall* tSampleLoad)(int, const char*, unsigned, int, int);
typedef void (__stdcall* tSampleFree)(void*);
typedef unsigned (__stdcall* tSampleGetLength)(void*);
typedef signed char (__stdcall* tSampleGetDefaults)(void*, int*, int*, int*, int*);
typedef int (__stdcall* tPlayEx)(int, void*, void*, signed char);
typedef signed char (__stdcall* tSetPaused)(int, signed char);
typedef signed char (__stdcall* tSetVolume)(int, int);
typedef signed char (__stdcall* tSetFrequency)(int, int);
typedef int (__stdcall* tGetFrequency)(int);
typedef signed char (__stdcall* tIsPlaying)(int);
typedef signed char (__stdcall* tStopSound)(int);

struct Fm {
  HMODULE h = nullptr;
  const char* role = "";
  tSetOutput SetOutput = nullptr; tSetDriver SetDriver = nullptr; tSetMixer SetMixer = nullptr; tSetHWND SetHWND = nullptr;
  tInit Init = nullptr; tVoid Close = nullptr; tVoid Update = nullptr; tGetNum GetNumDrivers = nullptr; tGetName GetDriverName = nullptr;
  tStreamOpen StreamOpen = nullptr; tStreamPlay StreamPlay = nullptr; tStreamPlayEx StreamPlayEx = nullptr;
  tStreamStop StreamStop = nullptr; tStreamClose StreamClose = nullptr; tStreamSetMode StreamSetMode = nullptr; tStreamGetLengthMs StreamGetLengthMs = nullptr;
  tSampleLoad SampleLoad = nullptr; tSampleFree SampleFree = nullptr; tSampleGetLength SampleGetLength = nullptr; tSampleGetDefaults SampleGetDefaults = nullptr;
  tPlayEx PlayEx = nullptr; tSetPaused SetPaused = nullptr; tSetVolume SetVolume = nullptr; tSetFrequency SetFrequency = nullptr;
  tGetFrequency GetFrequency = nullptr; tIsPlaying IsPlaying = nullptr; tStopSound StopSound = nullptr;
  bool ok = false;      // chargée
  bool inited = false;  // FSOUND_Init réussi
  int driver = -1;      // pilote choisi (indice DirectSound)
  std::string driverName;
};

Fm gP, gF;                 // plateau (échantillons), fronton (flux)
bool gSplit = false;       // deux copies actives
bool gConfigured = false;  // un fichier de réglages avec les deux sorties
bool gSilent = false;        // essai : sortie NOSOUND, rien n'est joué (journal des appels seulement)
std::string gWantP, gWantF;
int gNoisePct = 100, gMusicPct = 100;  // équilibre (réglages bruits= et musique=), appliqué seulement quand le son est séparé
std::wstring gDir, gLogPath;
int gFpOutput = -1, gFpDriver = 0, gFpMixer = -1;
void* gHwnd = nullptr;
CRITICAL_SECTION gLock;
bool gLockReady = false;
volatile LONG gStreamsOpened, gSamplesLoaded, gSamplePlays, gStreamPlays;
LONG gShownStreams, gShownSamples, gShownPlays, gShownSPlays;
HANDLE gThread = nullptr;
volatile bool gStop = false;

std::string narrow(const std::wstring& w) {
  if (w.empty()) return {};
  int n = WideCharToMultiByte(CP_UTF8, 0, w.c_str(), (int)w.size(), nullptr, 0, nullptr, nullptr);
  std::string s(n, 0);
  WideCharToMultiByte(CP_UTF8, 0, w.c_str(), (int)w.size(), &s[0], n, nullptr, nullptr);
  return s;
}

void logf(const char* fmt, ...) {
  if (!gLockReady || gLogPath.empty()) return;
  char line[1024];
  va_list ap; va_start(ap, fmt); _vsnprintf_s(line, sizeof line, _TRUNCATE, fmt, ap); va_end(ap);
  SYSTEMTIME t; GetLocalTime(&t);
  EnterCriticalSection(&gLock);
  FILE* f = nullptr;
  if (_wfopen_s(&f, gLogPath.c_str(), L"ab") == 0 && f) {
    fprintf(f, "%02d:%02d:%02d.%03d %s\r\n", t.wHour, t.wMinute, t.wSecond, t.wMilliseconds, line);
    fclose(f);
  }
  LeaveCriticalSection(&gLock);
}

template <class T> void get(HMODULE h, const char* name, T& fn) { fn = reinterpret_cast<T>(GetProcAddress(h, name)); }

bool loadFm(Fm& f, const std::wstring& file, const char* role) {
  f.role = role;
  f.h = LoadLibraryExW(file.c_str(), nullptr, LOAD_WITH_ALTERED_SEARCH_PATH);
  if (!f.h) return false;
  get(f.h, "_FSOUND_SetOutput@4", f.SetOutput); get(f.h, "_FSOUND_SetDriver@4", f.SetDriver); get(f.h, "_FSOUND_SetMixer@4", f.SetMixer);
  get(f.h, "_FSOUND_SetHWND@4", f.SetHWND); get(f.h, "_FSOUND_Init@12", f.Init); get(f.h, "_FSOUND_Close@0", f.Close);
  get(f.h, "_FSOUND_Update@0", f.Update); get(f.h, "_FSOUND_GetNumDrivers@0", f.GetNumDrivers); get(f.h, "_FSOUND_GetDriverName@4", f.GetDriverName);
  get(f.h, "_FSOUND_Stream_Open@16", f.StreamOpen); get(f.h, "_FSOUND_Stream_Play@8", f.StreamPlay); get(f.h, "_FSOUND_Stream_PlayEx@16", f.StreamPlayEx);
  get(f.h, "_FSOUND_Stream_Stop@4", f.StreamStop); get(f.h, "_FSOUND_Stream_Close@4", f.StreamClose); get(f.h, "_FSOUND_Stream_SetMode@8", f.StreamSetMode);
  get(f.h, "_FSOUND_Stream_GetLengthMs@4", f.StreamGetLengthMs);
  get(f.h, "_FSOUND_Sample_Load@20", f.SampleLoad); get(f.h, "_FSOUND_Sample_Free@4", f.SampleFree); get(f.h, "_FSOUND_Sample_GetLength@4", f.SampleGetLength);
  get(f.h, "_FSOUND_Sample_GetDefaults@20", f.SampleGetDefaults);
  get(f.h, "_FSOUND_PlaySoundEx@16", f.PlayEx); get(f.h, "_FSOUND_SetPaused@8", f.SetPaused); get(f.h, "_FSOUND_SetVolume@8", f.SetVolume);
  get(f.h, "_FSOUND_SetFrequency@8", f.SetFrequency); get(f.h, "_FSOUND_GetFrequency@4", f.GetFrequency); get(f.h, "_FSOUND_IsPlaying@4", f.IsPlaying);
  get(f.h, "_FSOUND_StopSound@4", f.StopSound);
  f.ok = f.SetOutput && f.SetDriver && f.SetMixer && f.SetHWND && f.Init && f.Close && f.Update && f.GetNumDrivers && f.GetDriverName &&
         f.StreamOpen && f.StreamPlay && f.StreamPlayEx && f.StreamStop && f.StreamClose && f.StreamSetMode && f.SampleLoad && f.SampleFree &&
         f.PlayEx && f.SetPaused && f.SetVolume && f.SetFrequency && f.GetFrequency && f.IsPlaying && f.StopSound;
  return f.ok;
}

std::string lower(std::string s) { for (auto& c : s) c = (char)tolower((unsigned char)c); return s; }

/** Indice du pilote DirectSound qui porte ce nom : exact, puis sans la casse, puis contenu l'un dans l'autre. */
int findDriver(Fm& f, const std::string& want) {
  if (want.empty()) return -1;
  int n = f.GetNumDrivers();
  std::string w = lower(want);
  for (int pass = 0; pass < 3; ++pass)
    for (int i = 0; i < n; ++i) {
      const char* nm = f.GetDriverName(i);
      if (!nm) continue;
      std::string d = lower(nm);
      if (pass == 0 ? std::string(nm) == want : pass == 1 ? d == w : (d.find(w) != std::string::npos || w.find(d) != std::string::npos && d.size() > 6)) return i;
    }
  return -1;
}

/** Réglages (UTF-8, `clé=valeur`, section [son]) : lus à la main, GetPrivateProfileString lirait l'ANSI et casserait les accents. */
std::string readIni(const wchar_t* wkey) {
  std::string key = narrow(wkey);
  std::wstring ini = gDir + L"cyberpinball-fmod.ini";
  FILE* f = nullptr;
  if (_wfopen_s(&f, ini.c_str(), L"rb") != 0 || !f) return {};
  std::string all;
  char buf[4096]; size_t n;
  while ((n = fread(buf, 1, sizeof buf, f)) > 0) all.append(buf, n);
  fclose(f);
  if (all.compare(0, 3, "\xEF\xBB\xBF") == 0) all.erase(0, 3);
  size_t pos = 0;
  while (pos <= all.size()) {
    size_t end = all.find('\n', pos);
    if (end == std::string::npos) end = all.size();
    std::string line = all.substr(pos, end - pos);
    pos = end + 1;
    while (!line.empty() && (line.back() == '\r' || line.back() == ' ')) line.pop_back();
    size_t eq = line.find('=');
    if (eq == std::string::npos || line[0] == ';' || line[0] == '[') continue;
    if (line.substr(0, eq) == key) return line.substr(eq + 1);
  }
  return {};
}

DWORD WINAPI summaryThread(LPVOID) {
  while (!gStop) {
    for (int i = 0; i < 20 && !gStop; ++i) Sleep(250);
    if (gShownStreams != gStreamsOpened || gShownSamples != gSamplesLoaded || gShownPlays != gStreamPlays || gShownSPlays != gSamplePlays) {
      gShownStreams = gStreamsOpened; gShownSamples = gSamplesLoaded; gShownPlays = gStreamPlays; gShownSPlays = gSamplePlays;
      logf("Son : bilan : %ld flux ouverts, %ld lectures de flux (%s) ; %ld échantillons chargés, %ld lectures (%s)",
           gStreamsOpened, gStreamPlays, gSplit ? "fronton" : "sortie unique", gSamplesLoaded, gSamplePlays, gSplit ? "plateau" : "sortie unique");
    }
  }
  return 0;
}

/** Volume de fmod (0 à 255) réduit à `pct` % ; au-dessus de 100 % on ne monte pas (255 est le plafond de fmod 3.7). */
inline int scaled(int v, int pct) {
  if (pct >= 100 || v < 0) return v;
  return (int)((long long)v * pct / 100);
}

/** Faut-il régler le niveau de départ du canal (équilibre sous 100 %) ? Alors il part EN PAUSE : sans cela, fmod le joue à 255 jusqu'au réglage. */
inline bool tuneStart(int pct) { return gSplit && pct < 100; }

/** Le niveau de départ d'un canal parti en pause (tuneStart) : fmod le met à 255, le jeu ne le règle pas toujours ensuite ; on le règle, puis on le lance (sauf si le jeu l'avait demandé en pause). */
inline void applyStart(Fm& f, int ch, int pct, signed char paused) {
  if (ch < 0) return;
  f.SetVolume(ch, scaled(255, pct));
  if (!paused) f.SetPaused(ch, 0);
}

/** Entier de 0 à 100 d'un réglage ; 100 si absent ou illisible. */
int readPercent(const wchar_t* key) {
  std::string v = readIni(key);
  if (v.empty()) return 100;
  char* end = nullptr;
  long n = strtol(v.c_str(), &end, 10);
  if (end == v.c_str() || n < 0 || n > 100) return 100;
  return (int)n;
}

inline Fm& forChannel(int& ch) {
  if (gSplit && ch >= 0 && (ch & kTag)) { ch &= ~kTag; return gF; }
  return gP;
}

}  // namespace

bool boot();

#define EXPORT(name, impl, bytes) __pragma(comment(linker, "/EXPORT:_FSOUND_" name "@" #bytes "=_" #impl "@" #bytes))

extern "C" {

signed char __stdcall Px_SetOutput(int o) {
  if (!boot()) return 0;
  gFpOutput = o;
  logf("Son : FP demande la sortie %d (DirectSound = 2)", o);
  if (gSilent) o = 0;  // FSOUND_OUTPUT_NOSOUND
  signed char r = gP.SetOutput(o);
  if (gSplit) gF.SetOutput(o);
  return r;
}
EXPORT("SetOutput", Px_SetOutput, 4)

signed char __stdcall Px_SetDriver(int d) {
  if (!boot()) return 0;
  gFpDriver = d;
  logf("Son : FP demande le pilote %d", d);
  if (!gSplit) return gP.SetDriver(d);
  return 1;  // posé par Init, sur chaque copie
}
EXPORT("SetDriver", Px_SetDriver, 4)

signed char __stdcall Px_SetMixer(int m) {
  if (!boot()) return 0;
  gFpMixer = m;
  signed char r = gP.SetMixer(m);
  if (gSplit) gF.SetMixer(m);
  return r;
}
EXPORT("SetMixer", Px_SetMixer, 4)

signed char __stdcall Px_SetHWND(void* h) {
  if (!boot()) return 0;
  gHwnd = h;
  logf("Son : FP donne sa fenêtre au son (0x%p)", h);
  signed char r = gP.SetHWND(h);
  if (gSplit) gF.SetHWND(h);
  return r;
}
EXPORT("SetHWND", Px_SetHWND, 4)

signed char __stdcall Px_Init(int rate, int ch, unsigned flags) {
  if (!boot()) return 0;
  logf("Son : FP initialise fmod (%d Hz, %d voix, drapeaux 0x%x)", rate, ch, flags);
  if (!gSplit) {
    signed char r = gP.Init(rate, ch, flags);
    gP.inited = r != 0;
    logf("Son : sortie unique (pilote %d), initialisation %s", gFpDriver, r ? "réussie" : "ÉCHOUÉE");
    return r;
  }
  // Pilotes : liste du plateau (les deux copies voient les mêmes), puis choix par le nom.
  int n = gP.GetNumDrivers();
  for (int i = 0; i < n; ++i) logf("Son : pilote DirectSound [%d] %s", i, gP.GetDriverName(i) ? gP.GetDriverName(i) : "?");
  int dp = findDriver(gP, gWantP), df = findDriver(gP, gWantF);
  if (dp < 0) logf("Son : sortie du plateau \"%s\" introuvable parmi les pilotes : pilote demandé par le jeu (%d)", gWantP.c_str(), gFpDriver);
  if (df < 0) logf("Son : sortie du fronton \"%s\" introuvable parmi les pilotes : pilote demandé par le jeu (%d)", gWantF.c_str(), gFpDriver);
  if (dp < 0) dp = gFpDriver;
  if (df < 0) df = gFpDriver;
  gP.SetDriver(dp);
  signed char r = gP.Init(rate, ch, flags);
  gP.inited = r != 0;
  if (!gP.inited) {  // même le plateau échoue : le choix du jeu, comme sans mandataire
    gP.SetDriver(gFpDriver);
    r = gP.Init(rate, ch, flags);
    gP.inited = r != 0;
    logf("Son : le plateau n'a pas démarré sur le pilote %d : retour au pilote du jeu (%d), %s", dp, gFpDriver, r ? "réussi" : "ÉCHOUÉ");
    gSplit = false;
    return r;
  }
  gP.driver = dp; gP.driverName = gP.GetDriverName(dp) ? gP.GetDriverName(dp) : "";
  if (df == dp && !gSilent) {  // une seule sortie pour les deux rôles : une seule copie suffit
    logf("Son : plateau et fronton sur la même sortie [%d] %s : une seule copie de fmod", dp, gP.driverName.c_str());
    gSplit = false;
    return r;
  }
  gF.SetDriver(df);
  signed char rf = gF.Init(rate, ch, flags);
  gF.inited = rf != 0;
  if (!gF.inited) {
    logf("Son : le fronton n'a pas démarré sur le pilote %d : tout le son reste sur le plateau (repli)", df);
    gSplit = false;
    return r;
  }
  gF.driver = df; gF.driverName = gF.GetDriverName(df) ? gF.GetDriverName(df) : "";
  logf("Son : bruits mécaniques (échantillons) -> plateau [%d] %s", gP.driver, gP.driverName.c_str());
  logf("Son : musique (flux) -> fronton [%d] %s", gF.driver, gF.driverName.c_str());
  return r;
}
EXPORT("Init", Px_Init, 12)

void __stdcall Px_Close() {
  if (!boot()) return;
  logf("Son : bilan final : %ld flux ouverts, %ld lectures de flux ; %ld échantillons chargés, %ld lectures", gStreamsOpened, gStreamPlays, gSamplesLoaded, gSamplePlays);
  if (gSplit && gF.inited) gF.Close();
  gF.inited = false;
  gP.Close();
  gP.inited = false;
}
EXPORT("Close", Px_Close, 0)

void __stdcall Px_Update() {
  if (!boot()) return;
  gP.Update();
  if (gSplit && gF.inited) gF.Update();
}
EXPORT("Update", Px_Update, 0)

void* __stdcall Px_StreamOpen(const char* name, unsigned mode, int offset, int length) {
  if (!boot()) return nullptr;
  Fm& f = gSplit ? gF : gP;
  void* s = f.StreamOpen(name, mode, offset, length);
  LONG n = InterlockedIncrement(&gStreamsOpened);
  if (n <= 40) {
    int ms = s && f.StreamGetLengthMs ? f.StreamGetLengthMs(s) : -1;
    if (mode & kLoadMemory) logf("Son : flux #%ld ouvert depuis la mémoire (%d octets, %d ms, mode 0x%x) -> %s", n, length, ms, mode, f.role);
    else logf("Son : flux #%ld ouvert \"%.200s\" (%d ms, mode 0x%x) -> %s", n, name ? name : "?", ms, mode, f.role);
  }
  return s;
}
EXPORT("Stream_Open", Px_StreamOpen, 16)

int __stdcall Px_StreamPlay(int ch, void* s) {
  if (!boot()) return 0;
  Fm& f = gSplit ? gF : gP;
  if (gSplit && ch >= 0) ch &= ~kTag;
  const bool tune = tuneStart(gMusicPct);
  int r = tune ? f.StreamPlayEx(ch, s, nullptr, 1) : f.StreamPlay(ch, s);
  if (tune) applyStart(f, r, gMusicPct, 0);
  InterlockedIncrement(&gStreamPlays);
  return (gSplit && r >= 0) ? (r | kTag) : r;
}
EXPORT("Stream_Play", Px_StreamPlay, 8)

int __stdcall Px_StreamPlayEx(int ch, void* s, void* dsp, signed char paused) {
  if (!boot()) return 0;
  Fm& f = gSplit ? gF : gP;
  if (gSplit && ch >= 0) ch &= ~kTag;
  const bool tune = tuneStart(gMusicPct);
  int r = f.StreamPlayEx(ch, s, dsp, tune ? 1 : paused);
  if (tune) applyStart(f, r, gMusicPct, paused);
  InterlockedIncrement(&gStreamPlays);
  return (gSplit && r >= 0) ? (r | kTag) : r;
}
EXPORT("Stream_PlayEx", Px_StreamPlayEx, 16)

signed char __stdcall Px_StreamStop(void* s) {
  if (!boot()) return 0; return (gSplit ? gF : gP).StreamStop(s); }
EXPORT("Stream_Stop", Px_StreamStop, 4)
signed char __stdcall Px_StreamClose(void* s) {
  if (!boot()) return 0; return (gSplit ? gF : gP).StreamClose(s); }
EXPORT("Stream_Close", Px_StreamClose, 4)
signed char __stdcall Px_StreamSetMode(void* s, unsigned m) {
  if (!boot()) return 0; return (gSplit ? gF : gP).StreamSetMode(s, m); }
EXPORT("Stream_SetMode", Px_StreamSetMode, 8)

void* __stdcall Px_SampleLoad(int index, const char* name, unsigned mode, int offset, int length) {
  if (!boot()) return nullptr;
  void* s = gP.SampleLoad(index, name, mode, offset, length);
  LONG n = InterlockedIncrement(&gSamplesLoaded);
  if (n <= 400 && s) {
    unsigned len = gP.SampleGetLength ? gP.SampleGetLength(s) : 0;  // en échantillons
    int freq = 0, vol = 0, pan = 0, pri = 0;
    if (gP.SampleGetDefaults) gP.SampleGetDefaults(s, &freq, &vol, &pan, &pri);
    double sec = freq > 0 ? (double)len / freq : -1;
    if (mode & kLoadMemory) logf("Son : échantillon #%ld depuis la mémoire (%d octets, %.2f s, mode 0x%x) -> %s", n, length, sec, mode, gP.role);
    else logf("Son : échantillon #%ld \"%.200s\" (%.2f s, mode 0x%x) -> %s", n, name ? name : "?", sec, mode, gP.role);
  }
  return s;
}
EXPORT("Sample_Load", Px_SampleLoad, 20)

void __stdcall Px_SampleFree(void* s) {
  if (!boot()) return; gP.SampleFree(s); }
EXPORT("Sample_Free", Px_SampleFree, 4)

int __stdcall Px_PlaySoundEx(int ch, void* s, void* dsp, signed char paused) {
  if (!boot()) return 0;
  InterlockedIncrement(&gSamplePlays);
  if (gSplit && ch >= 0) ch &= ~kTag;
  const bool tune = tuneStart(gNoisePct);
  int r = gP.PlayEx(ch, s, dsp, tune ? 1 : paused);
  if (tune) applyStart(gP, r, gNoisePct, paused);
  return r;
}
EXPORT("PlaySoundEx", Px_PlaySoundEx, 16)

signed char __stdcall Px_SetPaused(int ch, signed char p) {
  if (!boot()) return 0;
  if (gSplit && ch == kAll) { signed char a = gP.SetPaused(ch, p); signed char b = gF.SetPaused(ch, p); return a && b; }
  Fm& f = forChannel(ch);
  return f.SetPaused(ch, p);
}
EXPORT("SetPaused", Px_SetPaused, 8)

signed char __stdcall Px_SetVolume(int ch, int v) {
  if (!boot()) return 0;
  if (gSplit && ch == kAll) { signed char a = gP.SetVolume(ch, scaled(v, gNoisePct)); signed char b = gF.SetVolume(ch, scaled(v, gMusicPct)); return a && b; }
  const bool music = gSplit && ch >= 0 && (ch & kTag);
  Fm& f = forChannel(ch);
  return f.SetVolume(ch, gSplit ? scaled(v, music ? gMusicPct : gNoisePct) : v);
}
EXPORT("SetVolume", Px_SetVolume, 8)

signed char __stdcall Px_SetFrequency(int ch, int fr) {
  if (!boot()) return 0; Fm& f = forChannel(ch); return f.SetFrequency(ch, fr); }
EXPORT("SetFrequency", Px_SetFrequency, 8)
int __stdcall Px_GetFrequency(int ch) {
  if (!boot()) return 0; Fm& f = forChannel(ch); return f.GetFrequency(ch); }
EXPORT("GetFrequency", Px_GetFrequency, 4)
signed char __stdcall Px_IsPlaying(int ch) {
  if (!boot()) return 0; Fm& f = forChannel(ch); return f.IsPlaying(ch); }
EXPORT("IsPlaying", Px_IsPlaying, 4)

signed char __stdcall Px_StopSound(int ch) {
  if (!boot()) return 0;
  if (gSplit && ch == kAll) { signed char a = gP.StopSound(ch); signed char b = gF.StopSound(ch); return a && b; }
  Fm& f = forChannel(ch);
  return f.StopSound(ch);
}
EXPORT("StopSound", Px_StopSound, 4)

}  // extern "C"

static INIT_ONCE gBootOnce = INIT_ONCE_STATIC_INIT;
static BOOL CALLBACK bootOnce(PINIT_ONCE, PVOID, PVOID*);
bool boot() { InitOnceExecuteOnce(&gBootOnce, bootOnce, nullptr, nullptr); return gP.ok; }

/** Lecture des réglages et chargement des copies de fmod : au premier appel du jeu, jamais dans DllMain (verrou du chargeur). */
static BOOL CALLBACK bootOnce(PINIT_ONCE, PVOID, PVOID*) {
  std::string log = readIni(L"journal");
  if (!log.empty()) {
    int n = MultiByteToWideChar(CP_UTF8, 0, log.c_str(), -1, nullptr, 0);
    std::wstring w(n, 0);
    MultiByteToWideChar(CP_UTF8, 0, log.c_str(), -1, &w[0], n);
    w.resize(wcslen(w.c_str()));
    gLogPath = w;
  } else {
    gLogPath = gDir + L"cyberpinball-fmod.log";
  }
  DeleteFileW(gLogPath.c_str());
  { FILE* f = nullptr; if (_wfopen_s(&f, gLogPath.c_str(), L"wb") == 0 && f) { fwrite("\xEF\xBB\xBF", 1, 3, f); fclose(f); } }
  gWantP = readIni(L"plateau");
  gWantF = readIni(L"fronton");
  gSilent = readIni(L"essai") == "silence";
  if (gSilent) logf("Son : essai en silence (sortie NOSOUND) : seul le journal des appels est écrit");
  gConfigured = !gWantP.empty() && !gWantF.empty();
  if (!loadFm(gP, gDir + L"fmod-plateau.dll", "plateau")) {
    logf("Son : ERREUR fmod-plateau.dll absent ou incomplet (%lu) : le jeu ne pourra pas jouer de son", GetLastError());
    return TRUE;
  }
  if (gConfigured) {
    if (loadFm(gF, gDir + L"fmod-fronton.dll", "fronton")) {
      gSplit = true;
      gNoisePct = readPercent(L"bruits");
      gMusicPct = readPercent(L"musique");
      logf("Son : séparation demandée : plateau \"%s\", fronton \"%s\"", gWantP.c_str(), gWantF.c_str());
      logf("Son : équilibre : bruits mécaniques à %d %% du volume du jeu, musique à %d %%", gNoisePct, gMusicPct);
    }
    else logf("Son : fmod-fronton.dll absent ou incomplet (%lu) : tout le son sur une seule sortie (repli)", GetLastError());
  } else {
    logf("Son : pas de réglage de séparation (cyberpinball-fmod.ini) : tout le son sur une seule sortie");
  }
  gThread = CreateThread(nullptr, 0, summaryThread, nullptr, 0, nullptr);
  return TRUE;
}

BOOL APIENTRY DllMain(HMODULE self, DWORD reason, LPVOID) {
  if (reason == DLL_PROCESS_ATTACH) {
    DisableThreadLibraryCalls(self);
    InitializeCriticalSection(&gLock);
    gLockReady = true;
    wchar_t path[MAX_PATH] = {};
    GetModuleFileNameW(self, path, MAX_PATH);
    gDir = path;
    gDir.resize(gDir.find_last_of(L"\\/") + 1);
  } else if (reason == DLL_PROCESS_DETACH) {
    gStop = true;
  }
  return TRUE;
}
