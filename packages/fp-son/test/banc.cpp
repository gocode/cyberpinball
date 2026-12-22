// Banc du mandataire de fmod (src/fmod_proxy.cpp), sans carte son ni fenêtre : le mandataire charge deux copies d'un
// FAUX fmod (fmod_factice.cpp) qui écrivent leurs appels dans des fichiers ; chaque scénario vérifie où est parti chaque
// appel que Future Pinball fait (par les mêmes noms décorés _FSOUND_xxx@N que dans son tableau d'imports).
// Usage : banc-fp-son.exe <fmod.dll du mandataire> <fmod-factice.dll> <dossier de travail>
// Sortie : une ligne « OK <scénario> » ou « ECHEC <scénario> : <détail> » par vérification ; code 1 au premier échec.

#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <cstdio>
#include <string>
#include <vector>

namespace {

int gFailures = 0;
std::string gScenario;

void check(bool ok, const std::string& what) {
  if (ok) return;
  ++gFailures;
  printf("ECHEC %s : %s\n", gScenario.c_str(), what.c_str());
}

std::string read(const std::wstring& file) {
  FILE* f = nullptr;
  std::string all;
  if (_wfopen_s(&f, file.c_str(), L"rb") != 0 || !f) return all;
  char buf[4096]; size_t n;
  while ((n = fread(buf, 1, sizeof buf, f)) > 0) all.append(buf, n);
  fclose(f);
  return all;
}
bool has(const std::string& s, const char* sub) { return s.find(sub) != std::string::npos; }
size_t index(const std::string& s, const char* sub) { return s.find(sub); }

void writeFile(const std::wstring& file, const std::string& text) {
  FILE* f = nullptr;
  if (_wfopen_s(&f, file.c_str(), L"wb") == 0 && f) { fwrite(text.data(), 1, text.size(), f); fclose(f); }
}

typedef signed char (__stdcall* tI1)(int);
typedef signed char (__stdcall* tII)(int, int);
typedef signed char (__stdcall* tP)(void*);
typedef int (__stdcall* tI3)(int, int, unsigned);
typedef void (__stdcall* tV)();
typedef void* (__stdcall* tSO)(const char*, unsigned, int, int);
typedef void* (__stdcall* tSL)(int, const char*, unsigned, int, int);
typedef int (__stdcall* tPlay)(int, void*, void*, signed char);
typedef int (__stdcall* tSP)(int, void*);
typedef signed char (__stdcall* tSPaused)(int, signed char);

struct Api {
  HMODULE h = nullptr;
  tI1 SetOutput, SetDriver, SetMixer, StopSound, IsPlaying; tP SetHWND; tII SetVolume; tSPaused SetPaused;
  signed char (__stdcall* Init)(int, int, unsigned);
  tV Close, Update; tSO StreamOpen; tSL SampleLoad; tPlay PlayEx, StreamPlayEx; tSP StreamPlay;
};

template <class T> void bind(HMODULE h, const char* name, T& fn) { fn = reinterpret_cast<T>(GetProcAddress(h, name)); }

bool load(const std::wstring& dir, Api& a) {
  a.h = LoadLibraryExW((dir + L"\\fmod.dll").c_str(), nullptr, LOAD_WITH_ALTERED_SEARCH_PATH);
  if (!a.h) return false;
  bind(a.h, "_FSOUND_SetOutput@4", a.SetOutput); bind(a.h, "_FSOUND_SetDriver@4", a.SetDriver); bind(a.h, "_FSOUND_SetMixer@4", a.SetMixer);
  bind(a.h, "_FSOUND_StopSound@4", a.StopSound); bind(a.h, "_FSOUND_IsPlaying@4", a.IsPlaying); bind(a.h, "_FSOUND_SetHWND@4", a.SetHWND);
  bind(a.h, "_FSOUND_SetVolume@8", a.SetVolume); bind(a.h, "_FSOUND_SetPaused@8", a.SetPaused); bind(a.h, "_FSOUND_Init@12", a.Init);
  bind(a.h, "_FSOUND_Close@0", a.Close); bind(a.h, "_FSOUND_Update@0", a.Update); bind(a.h, "_FSOUND_Stream_Open@16", a.StreamOpen);
  bind(a.h, "_FSOUND_Sample_Load@20", a.SampleLoad); bind(a.h, "_FSOUND_PlaySoundEx@16", a.PlayEx); bind(a.h, "_FSOUND_Stream_PlayEx@16", a.StreamPlayEx);
  bind(a.h, "_FSOUND_Stream_Play@8", a.StreamPlay);
  return a.SetOutput && a.SetDriver && a.SetMixer && a.StopSound && a.IsPlaying && a.SetHWND && a.SetVolume && a.SetPaused && a.Init && a.Close &&
         a.Update && a.StreamOpen && a.SampleLoad && a.PlayEx && a.StreamPlayEx && a.StreamPlay;
}

std::wstring gProxy, gFake, gWork;

struct Setup { const char* ini = nullptr; bool plateau = true, fronton = true; };

/** Un dossier de jeu : le mandataire en fmod.dll, les deux copies du (faux) fmod, le fichier de réglages. */
std::wstring folder(const char* name, const Setup& s) {
  std::wstring wn(name, name + strlen(name));
  std::wstring dir = gWork + L"\\" + wn;
  CreateDirectoryW(dir.c_str(), nullptr);
  for (const wchar_t* f : {L"fmod.dll", L"fmod-plateau.dll", L"fmod-fronton.dll", L"fake-plateau.log", L"fake-fronton.log", L"cyberpinball-fmod.log", L"cyberpinball-fmod.ini"}) DeleteFileW((dir + L"\\" + f).c_str());
  CopyFileW(gProxy.c_str(), (dir + L"\\fmod.dll").c_str(), FALSE);
  if (s.plateau) CopyFileW(gFake.c_str(), (dir + L"\\fmod-plateau.dll").c_str(), FALSE);
  if (s.fronton) CopyFileW(gFake.c_str(), (dir + L"\\fmod-fronton.dll").c_str(), FALSE);
  if (s.ini) writeFile(dir + L"\\cyberpinball-fmod.ini", s.ini);
  return dir;
}

/** Ce que Future Pinball fait au démarrage du son (trace relevée sur la table d'essai). */
signed char fpStart(Api& a, int driver = 0) {
  a.SetHWND(nullptr); a.SetOutput(2); a.SetDriver(driver);
  return a.Init(44100, 32, 0);
}

constexpr int kTag = 0x40000000;
const char* const kBoth = "[son]\r\nplateau=Haut-parleurs (Carte \xC3\xA9)\r\nfronton=Casque (Carte B)\r\n";

void scenarioSplit(const std::wstring& root) {
  gScenario = "separation";
  std::wstring dir = folder("separation", {kBoth});
  Api a; if (!(load(dir, a))) { check(false, "mandataire non chargé"); return; }
  check(fpStart(a) == 1, "Init réussi");
  void* sample = a.SampleLoad(0, "bruit", 0x8130, 0, 100);
  void* stream = a.StreamOpen("musique", 0x4000a130, 0, 100);
  int c1 = a.PlayEx(-1, sample, nullptr, 0);
  int c2 = a.StreamPlay(-1, stream);
  check(c1 == 4096, "canal d'un échantillon : numéro de fmod tel quel");
  check((c2 & kTag) != 0 && (c2 & ~kTag) == 4096, "canal d'un flux : marqué (bit 30) ; sinon il serait confondu avec celui d'un échantillon");
  int c3 = a.StreamPlayEx(c2, stream, nullptr, 0);
  check((c3 & kTag) != 0, "relecture d'un flux sur son canal : toujours le fronton");
  a.SetVolume(c2, 100); a.SetVolume(c1, 50); a.SetVolume(-3, 7); a.SetPaused(-3, 1); a.StopSound(-3); a.IsPlaying(c2);
  a.Close();
  std::string p = read(dir + L"\\fake-plateau.log"), f = read(dir + L"\\fake-fronton.log"), j = read(dir + L"\\cyberpinball-fmod.log");
  check(has(p, "SetOutput 2") && has(f, "SetOutput 2"), "la sortie DirectSound demandée par le jeu va aux deux copies");
  check(has(p, "Init driver=1 ") && has(f, "Init driver=2 "), "plateau sur le pilote 1 (nom avec accent), fronton sur le pilote 2");
  check(has(p, "Sample_Load") && has(p, "PlaySoundEx ch=-1"), "les échantillons jouent sur le plateau");
  check(!has(p, "Stream_") && !has(p, "mode=0x4000a130"), "aucun flux sur le plateau");
  check(has(f, "Stream_Open musique") && has(f, "Stream_Play ch=-1") && has(f, "Stream_PlayEx ch=4096"), "les flux (musique) jouent sur le fronton, canal sans le marquage");
  check(!has(f, "Sample_Load") && !has(f, "PlaySoundEx"), "aucun échantillon sur le fronton");
  check(has(f, "SetVolume ch=4096 v=100") && !has(p, "v=100"), "le volume d'un canal de flux va au fronton seulement");
  check(has(p, "SetVolume ch=4096 v=50") && !has(f, "v=50"), "le volume d'un canal d'échantillon va au plateau seulement");
  check(has(p, "SetVolume ch=-3 v=7") && has(f, "SetVolume ch=-3 v=7"), "tous les canaux : les deux copies");
  check(has(p, "SetPaused ch=-3 p=1") && has(f, "SetPaused ch=-3 p=1"), "pause générale : les deux copies");
  check(has(p, "StopSound ch=-3") && has(f, "StopSound ch=-3"), "arrêt général : les deux copies");
  check(has(f, "IsPlaying ch=4096") && !has(p, "IsPlaying"), "IsPlaying d'un canal de flux : le fronton");
  check(has(p, "Close") && has(f, "Close"), "fermeture des deux copies");
  check(has(j, "Son : bruits m\xC3\xA9" "caniques (\xC3\xA9" "chantillons) -> plateau [1] Haut-parleurs (Carte \xC3\xA9)"), "journal : où vont les bruits");
  check(has(j, "Son : musique (flux) -> fronton [2] Casque (Carte B)"), "journal : où va la musique");
  (void)root;
}

/** Équilibre : bruits= et musique= réduisent le volume que le jeu demande, par copie ; sans réglage, rien n'est touché. */
void scenarioBalance() {
  gScenario = "equilibre";
  std::wstring dir = folder("equilibre", {"[son]\r\nplateau=Haut-parleurs (Carte \xC3\xA9)\r\nfronton=Casque (Carte B)\r\nbruits=50\r\nmusique=80\r\n"});
  Api a; if (!load(dir, a)) { check(false, "mandataire non chargé"); return; }
  check(fpStart(a) == 1, "Init réussi");
  void* sample = a.SampleLoad(0, "bruit", 0x8130, 0, 100);
  void* stream = a.StreamOpen("musique", 0x4000a130, 0, 100);
  int c1 = a.PlayEx(-1, sample, nullptr, 0);
  int c2 = a.StreamPlay(-1, stream);
  a.SetVolume(c1, 200); a.SetVolume(c2, 100); a.SetVolume(-3, 255);
  a.Close();
  std::string p = read(dir + L"\\fake-plateau.log"), f = read(dir + L"\\fake-fronton.log"), j = read(dir + L"\\cyberpinball-fmod.log");
  check(has(p, "SetVolume ch=4096 v=127"), "niveau de départ d'un bruit : 255 réduit de moitié");
  check(has(f, "SetVolume ch=4096 v=204"), "niveau de départ de la musique : 255 à 80 %");
  check(has(p, "SetVolume ch=4096 v=100"), "bruit réglé à 200 par le jeu : 100 sur le plateau");
  check(has(f, "SetVolume ch=4096 v=80"), "musique réglée à 100 par le jeu : 80 sur le fronton");
  check(has(p, "SetVolume ch=-3 v=127") && has(f, "SetVolume ch=-3 v=204"), "tous les canaux : chaque copie son équilibre");
  check(has(j, "\xC3\xA9quilibre : bruits m\xC3\xA9" "caniques \xC3\xA0 50 % du volume du jeu, musique \xC3\xA0 80 %"), "journal : l'équilibre appliqué");
  // Aucun départ à plein volume : le canal part en pause, son niveau est réglé, puis il est lancé (avant : 255 jusqu'au réglage).
  check(has(p, "PlaySoundEx ch=-1 paused=1") && !has(p, "PlaySoundEx ch=-1 paused=0"), "bruit : parti en pause quand son niveau de départ est réglé");
  check(has(f, "Stream_PlayEx ch=-1 paused=1") && !has(f, "Stream_Play ch="), "musique : partie en pause quand son niveau de départ est réglé");
  check(index(p, "PlaySoundEx") < index(p, "SetVolume ch=4096 v=127") && index(p, "SetVolume ch=4096 v=127") < index(p, "SetPaused ch=4096 p=0"), "bruit : niveau réglé AVANT le lancement");
  check(index(f, "Stream_PlayEx") < index(f, "SetVolume ch=4096 v=204") && index(f, "SetVolume ch=4096 v=204") < index(f, "SetPaused ch=4096 p=0"), "musique : niveau réglé AVANT le lancement");
}

/** Un jeu qui demande le départ en pause le garde : le mandataire règle le niveau mais ne lance pas. */
void scenarioBalancePaused() {
  gScenario = "equilibre-pause";
  std::wstring dir = folder("equilibre-pause", {"[son]\r\nplateau=Haut-parleurs (Carte \xC3\xA9)\r\nfronton=Casque (Carte B)\r\nbruits=50\r\n"});
  Api a; if (!load(dir, a)) { check(false, "mandataire non chargé"); return; }
  check(fpStart(a) == 1, "Init réussi");
  void* sample = a.SampleLoad(0, "bruit", 0x8130, 0, 100);
  a.PlayEx(-1, sample, nullptr, 1);
  a.Close();
  std::string p = read(dir + L"\\fake-plateau.log");
  check(has(p, "SetVolume ch=4096 v=127") && !has(p, "SetPaused ch=4096 p=0"), "départ demandé en pause : niveau réglé, pas lancé");
}

void scenarioNoSettings() {
  gScenario = "sans-reglage";
  std::wstring dir = folder("sans-reglage", {});
  Api a; if (!load(dir, a)) { check(false, "mandataire non chargé"); return; }
  check(fpStart(a, 1) == 1, "Init réussi");
  void* stream = a.StreamOpen("musique", 0x4000a130, 0, 100);
  int c = a.StreamPlay(-1, stream);
  check(c == 4096, "aucun marquage : le comportement d'origine de fmod");
  std::string p = read(dir + L"\\fake-plateau.log"), j = read(dir + L"\\cyberpinball-fmod.log");
  check(has(p, "SetDriver 1") && has(p, "Init driver=1 "), "le pilote du jeu est gardé");
  check(has(p, "Stream_Open musique"), "tout sur l'unique copie");
  check(!has(read(dir + L"\\fake-fronton.log"), "Init"), "la copie du fronton n'est jamais démarrée");
  check(has(j, "pas de r\xC3\xA9glage de s\xC3\xA9" "paration"), "journal : pas de séparation demandée");
}

void scenarioSameOutput() {
  gScenario = "meme-sortie";
  std::wstring dir = folder("meme-sortie", {"[son]\r\nplateau=Casque (Carte B)\r\nfronton=Casque (Carte B)\r\n"});
  Api a; if (!load(dir, a)) { check(false, "mandataire non chargé"); return; }
  check(fpStart(a) == 1, "Init réussi");
  int c = a.StreamPlay(-1, a.StreamOpen("musique", 0x4000a130, 0, 100));
  check(c == 4096, "une seule copie : canaux d'origine");
  check(!has(read(dir + L"\\fake-fronton.log"), "Init"), "la copie du fronton n'est pas démarrée");
  check(has(read(dir + L"\\fake-plateau.log"), "Init driver=2 "), "la sortie commune est celle du réglage");
  check(has(read(dir + L"\\cyberpinball-fmod.log"), "une seule copie de fmod"), "journal : même sortie");
}

void scenarioMissingBackglassCopy() {
  gScenario = "copie-fronton-absente";
  std::wstring dir = folder("copie-fronton-absente", {kBoth, true, false});
  Api a; if (!load(dir, a)) { check(false, "mandataire non chargé"); return; }
  check(fpStart(a) == 1, "Init réussi malgré la copie absente");
  int c = a.StreamPlay(-1, a.StreamOpen("musique", 0x4000a130, 0, 100));
  check(c == 4096, "repli : une seule copie");
  check(has(read(dir + L"\\fake-plateau.log"), "Stream_Open musique"), "la musique joue quand même, sur la seule copie");
  check(has(read(dir + L"\\cyberpinball-fmod.log"), "fmod-fronton.dll absent"), "journal : copie absente");
}

void scenarioMissingPlayfieldCopy() {
  gScenario = "copie-plateau-absente";
  std::wstring dir = folder("copie-plateau-absente", {kBoth, false, true});
  Api a; if (!load(dir, a)) { check(false, "mandataire non chargé"); return; }
  check(fpStart(a) == 0, "Init échoue proprement (rend faux)");
  check(a.SampleLoad(0, "x", 0, 0, 0) == nullptr && a.StreamOpen("x", 0, 0, 0) == nullptr, "aucun appel dans le vide : pas de plantage");
  a.Update(); a.Close();
  check(has(read(dir + L"\\cyberpinball-fmod.log"), "ERREUR fmod-plateau.dll absent"), "journal : erreur dite");
}

void scenarioBackglassInitFails() {
  gScenario = "fronton-echoue";
  SetEnvironmentVariableA("FAKE_FMOD_FAIL", "fronton");
  std::wstring dir = folder("fronton-echoue", {kBoth});
  Api a; if (!load(dir, a)) { check(false, "mandataire non chargé"); return; }
  check(fpStart(a) == 1, "Init réussi : le plateau a démarré");
  int c = a.StreamPlay(-1, a.StreamOpen("musique", 0x4000a130, 0, 100));
  check(c == 4096, "repli : canaux d'origine");
  check(has(read(dir + L"\\fake-plateau.log"), "Stream_Open musique"), "la musique est sur le plateau");
  check(has(read(dir + L"\\cyberpinball-fmod.log"), "le fronton n'a pas d\xC3\xA9" "marr\xC3\xA9"), "journal : le fronton n'a pas démarré");
  SetEnvironmentVariableA("FAKE_FMOD_FAIL", nullptr);
}

void scenarioUnknownBackglass() {
  gScenario = "fronton-inconnu";
  std::wstring dir = folder("fronton-inconnu", {"[son]\r\nplateau=Haut-parleurs (Carte \xC3\xA9)\r\nfronton=Enceinte qui n'existe pas\r\n"});
  Api a; if (!load(dir, a)) { check(false, "mandataire non chargé"); return; }
  check(fpStart(a, 0) == 1, "Init réussi");
  std::string f = read(dir + L"\\fake-fronton.log"), j = read(dir + L"\\cyberpinball-fmod.log");
  check(has(f, "Init driver=0 "), "le fronton retombe sur le pilote du jeu");
  check(has(j, "introuvable parmi les pilotes"), "journal : sortie introuvable");
}

void scenarioCaseInsensitive() {
  gScenario = "nom-sans-casse";
  std::wstring dir = folder("nom-sans-casse", {"[son]\r\nplateau=haut-parleurs (carte \xC3\xA9)\r\nfronton=CASQUE (CARTE B)\r\n"});
  Api a; if (!load(dir, a)) { check(false, "mandataire non chargé"); return; }
  fpStart(a);
  check(has(read(dir + L"\\fake-plateau.log"), "Init driver=1 ") && has(read(dir + L"\\fake-fronton.log"), "Init driver=2 "), "noms trouvés sans tenir compte de la casse");
}

}  // namespace

int main(int argc, char** argv) {
  if (argc < 4) { printf("usage : banc-fp-son <fmod.dll du mandataire> <fmod-factice.dll> <dossier de travail>\n"); return 2; }
  auto wide = [](const char* s) { int n = MultiByteToWideChar(CP_UTF8, 0, s, -1, nullptr, 0); std::wstring w(n, 0); MultiByteToWideChar(CP_UTF8, 0, s, -1, &w[0], n); w.resize(n - 1); return w; };
  gProxy = wide(argv[1]); gFake = wide(argv[2]); gWork = wide(argv[3]);
  CreateDirectoryW(gWork.c_str(), nullptr);
  scenarioSplit(gWork);
  scenarioBalance();
  scenarioBalancePaused();
  scenarioNoSettings();
  scenarioSameOutput();
  scenarioMissingBackglassCopy();
  scenarioMissingPlayfieldCopy();
  scenarioBackglassInitFails();
  scenarioUnknownBackglass();
  scenarioCaseInsensitive();
  if (gFailures) { printf("%d vérification(s) en échec\n", gFailures); fflush(stdout); TerminateProcess(GetCurrentProcess(), 1); }
  printf("OK %d scénarios\n", 10);
  fflush(stdout);
  TerminateProcess(GetCurrentProcess(), 0);  // le mandataire garde un fil de bilan : on ne décharge pas ses DLL
  return 0;
}
