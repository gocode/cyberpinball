// Cyber Pup : lecteur des PuP-Packs de Future Pinball, sans PinUP Player.
//
// Cyber Pinball le lance avec Future Pinball quand la table a un PuP-Pack et que PinUP Player manque ou est trop
// ancien pour lui (app/src/cyberpup-launch.ts). Il charge tel quel le plugin PuP de notre VPX corrigé, lui sert
// d'hôte à la place de VPX (bus de messages, textures, rendu 2D, son, API de script), et publie l'objet que la
// table crée (PinUpPlayer.PinDisplay) comme un serveur COM hors processus (serveur-com.h, registre.h).
//
// Modules : journal.h (événements JSON sur la sortie standard), serveur-com.h (objet de la table, enregistreur
// d'appels), registre.h (nom de l'objet pour la partie), ecrans.h (fenêtres des écrans), son.h (mélange et sortie).
//
// Arrêt : une ligne « stop » ou la fin de l'entrée standard (Cyber Pinball fermé), ou --duree.
//
// Usage :
//   cyberpup.exe --plugin <dossier de plugin-pup64.dll> --table <table .fpt>
//                [--ecran fronton|dmd|topper=x,y,l,h]... [--journal <dossier>] [--enregistrer <appels.jsonl>]
//                [--hors-ecran] [--muet] [--images <dossier>] [--duree <s>]
//                [--son-reglages <cyberpinball-fmod.ini du jeu>]   (sans lui : son non séparé, tout sur la sortie par défaut)
//   cyberpup.exe --reparer      retire le nom de l'objet laissé par une partie interrompue
//   cyberpup.exe --version

#include "core/stdafx.h"
#include "core/DynamicScript.h"
#include "plugins/MsgPluginManager.h"
#include "plugins/VPXPlugin.h"
#include "plugins/LoggingPlugin.h"
#include "plugins/ScriptablePlugin.h"
#include "plugins/ControllerPlugin.h"
#include <plog/Initializers/RollingFileInitializer.h>
#include <atomic>
#include <chrono>
#include <condition_variable>
#include <cstdio>
#include <filesystem>
#include <iostream>
#include <map>
#include <memory>
#include <thread>

#include "journal.h"
#include "serveur-com.h"
#include "registre.h"
#include "ecrans.h"
#include "son.h"
#include "son-sorties.h"
#include "plantage.h"

namespace fs = std::filesystem;
using Clock = std::chrono::steady_clock;
using namespace cyberpup;

namespace
{

MsgPI::MsgPluginManager* g_mgr = nullptr;
std::shared_ptr<MsgPI::MsgPlugin> g_host;
VPXPluginAPI g_vpxApi {};
LoggingPluginAPI g_logApi {};
ScriptablePluginAPI g_scriptApi {};
DynamicTypeLibrary g_typeLib;
std::map<string, const ScriptClassDef*> g_overrides;
string g_tablePath, g_vpxPath, g_prefPath;
Clock::time_point g_start;
Mixer g_mixer;     // vidéos et musique du pack (fronton)
Mixer g_soundBank; // sons PuPSound, quand le son du jeu est séparé (plateau)
SoundSettings g_soundSettings; // --son-reglages (vide : son du jeu non séparé)
bool g_muted = false;
// Où vont les sons PuPSound : décidé au démarrage par le fil qui cherche la sortie du plateau (StartSoundBank).
enum class SoundBankRoute { Pending, Playfield, Pack };
std::atomic<SoundBankRoute> g_soundBankRoute { SoundBankRoute::Pack };
std::mutex g_soundBankMutex;
std::condition_variable g_soundBankDecided;
std::thread g_soundBankResolver;
bool g_soundBankLate = false;
std::atomic<bool> g_stop { false };
DWORD g_mainThread = 0;

Surface g_surfaces[] = {
   { "fronton", L"PUPSCREEN2", VPXWINDOW_Backglass },
   { "dmd", L"PUPSCREEN5", VPXWINDOW_ScoreView },
   { "topper", L"PUPSCREEN0", VPXWINDOW_Topper },
};

///////////////////////////////////////////////////////////////////////////////
// Textures

int BytesPerPixel(VPXTextureFormat f)
{
   switch (f)
   {
   case VPXTEXFMT_sRGB8: return 3;
   case VPXTEXFMT_sRGB565: return 2;
   default: return 4;
   }
}

void MSGPIAPI UpdateTexture(VPXTexture* texture, int width, int height, VPXTextureFormat format, const void* image)
{
   HostTexture* t = static_cast<HostTexture*>(*texture);
   if (t == nullptr)
   {
      t = new HostTexture();
      *texture = t;
   }
   const size_t size = static_cast<size_t>(width) * height * BytesPerPixel(format);
   std::lock_guard lock(g_textureMutex); // jamais pendant qu'un écran lit cette texture (ecrans.h)
   t->data.resize(size);
   if (image)
      memcpy(t->data.data(), image, size);
   t->info.width = width;
   t->info.height = height;
   t->info.format = format;
   t->info.data = t->data.data();
   t->generation = g_textureGeneration++;
}

VPXTextureInfo* MSGPIAPI GetTextureInfo(VPXTexture texture) { return texture ? &static_cast<HostTexture*>(texture)->info : nullptr; }
void MSGPIAPI DeleteTexture(VPXTexture texture) { RetireTexture(static_cast<HostTexture*>(texture)); }
VPXTexture MSGPIAPI CreateTexture(uint8_t*, int)
{
   // Le plugin PuP ne s'en sert pas (ses images passent par UpdateTexture) : dit une fois si cela change.
   g_events.Unsupported("CreateTexture", "texture en données encodées");
   return nullptr;
}

///////////////////////////////////////////////////////////////////////////////
// API de VPX servie au plugin

void MSGPIAPI GetVpxInfo(VPXInfo* info)
{
   info->path = g_vpxPath.c_str();
   info->prefPath = g_prefPath.c_str();
}

void MSGPIAPI GetTableInfo(VPXTableInfo* info)
{
   info->path = g_tablePath.c_str();
   info->tableWidth = 1000.f;
   info->tableHeight = 2000.f;
}

double MSGPIAPI GetGameTime() { return std::chrono::duration<double>(Clock::now() - g_start).count(); }
unsigned int MSGPIAPI PushNotification(const char* msg, const int) { PLOGI << "notification : " << msg; return 0; }
void MSGPIAPI UpdateNotification(const unsigned int, const char*, const int) { }
void MSGPIAPI DisableStaticPrerendering(const int) { }
void MSGPIAPI GetActiveViewSetup(VPXViewSetupDef*) { }
void MSGPIAPI SetActiveViewSetup(VPXViewSetupDef*) { }
void MSGPIAPI GetInputState(VPXInputState*) { }
void MSGPIAPI SetInputState(VPXInputState*) { }

bool IsUnsupportedMessage(const char* message)
{
   string m = lowerCase(message ? message : "");
   return m.find("not implemented") != string::npos || m.find("not supported") != string::npos || m.find("unsupported") != string::npos;
}

// Nom court d'une fonction du plugin : « PUP::PUPPinDisplay::setWidth » donne « setWidth ».
string ShortFunc(const char* func)
{
   string f = func ? func : "";
   const size_t p = f.rfind("::");
   return p == string::npos ? f : f.substr(p + 2);
}

void MSGPIAPI PluginLog(const char* source, const char* func, int line, unsigned int level, const char* message)
{
   const plog::Severity sev = level >= LPI_LVL_ERROR ? plog::error : level >= LPI_LVL_WARN ? plog::warning : level >= LPI_LVL_INFO ? plog::info : plog::debug;
   PLOG(sev) << "[" << (source ? source : "?") << "] " << (func ? func : "") << " : " << (message ? message : "");
   if (IsUnsupportedMessage(message))
   {
      // Attribué à l'appel de la table en cours ; à défaut, à la fonction du plugin.
      const string name = !g_currentCall.empty() ? g_currentCall : ShortFunc(func);
      g_events.Unsupported(name.empty() ? "?" : name, message ? message : "");
   }
}

void MSGPIAPI RegisterScriptClass(ScriptClassDef* classDef) { g_typeLib.RegisterScriptClass(classDef); }
void MSGPIAPI RegisterScriptTypeAlias(const char* name, const char* aliasedType) { g_typeLib.RegisterScriptTypeAlias(name, aliasedType); }
void MSGPIAPI RegisterScriptArray(ScriptArrayDef* arrayDef) { g_typeLib.RegisterScriptArray(arrayDef); }
void MSGPIAPI SubmitTypeLibrary(const unsigned int) { g_typeLib.ResolveAllClasses(); }
void MSGPIAPI UnregisterScriptClass(ScriptClassDef* classDef) { g_typeLib.UnregisterScriptClass(classDef); }
void MSGPIAPI UnregisterScriptTypeAlias(const char* name) { g_typeLib.UnregisterScriptTypeAlias(name); }
void MSGPIAPI UnregisterScriptArray(ScriptArrayDef* arrayDef) { g_typeLib.UnregisterScriptArray(arrayDef); }
void MSGPIAPI OnScriptError(unsigned int type, const char* message)
{
   PLOGE << "erreur de script du plugin (" << type << ") : " << message;
   g_events.Emit("erreur", "\"fonction\":" + JsonText(g_currentCall) + ",\"message\":" + JsonText(message ? message : ""));
}
ScriptClassDef* MSGPIAPI GetClassDef(const char* typeName) { return g_typeLib.ResolveClass(typeName); }
void MSGPIAPI SetCOMObjectOverride(const char* className, const ScriptClassDef* classDef)
{
   PLOGI << "le plugin remplace l'objet COM " << className << (classDef ? "" : " (retiré)");
   if (classDef)
      g_overrides[lowerCase(className)] = classDef;
   else
      g_overrides.erase(lowerCase(className));
}

void MSGPIAPI OnGetVpxApi(const unsigned int, void*, void* msgData) { *static_cast<VPXPluginAPI**>(msgData) = &g_vpxApi; }
void MSGPIAPI OnGetLogApi(const unsigned int, void*, void* msgData) { *static_cast<LoggingPluginAPI**>(msgData) = &g_logApi; }
void MSGPIAPI OnGetScriptApi(const unsigned int, void*, void* msgData) { *static_cast<ScriptablePluginAPI**>(msgData) = &g_scriptApi; }

// La sortie du plateau des sons PuPSound (son du jeu séparé, plateau= du réglage) se cherche au démarrage, dans un fil
// à part : MMDevice puis waveOut prennent jusqu'à 26 ms. Cherchée au premier son, elle retenait le fil principal, celui
// qui répond à la table (premier PuPSound 17 ms, fil principal occupé 26 ms au lieu d'environ 7, MOTU, borne, 22/12/2026).
void ResolvePlayfield(SoundSettings s)
{
   const auto t0 = Clock::now();
   bool found = false;
   const UINT device = WaveOutByName(s.playfield, &found);
   SoundBankRoute route = SoundBankRoute::Pack;
   if (found && g_soundBank.Start(false, device))
   {
      g_soundBank.SetGain(static_cast<float>(s.noisePct) / 100.f);
      route = SoundBankRoute::Playfield;
   }
   const double ms = std::chrono::duration<double, std::milli>(Clock::now() - t0).count();
   if (route == SoundBankRoute::Playfield)
      PLOGI << "sons PuPSound : plateau (" << Utf8(s.playfield.c_str()) << ", bruits " << s.noisePct << " %), réglage " << Utf8(s.file.c_str()) << ", sortie trouvée en " << ms << " ms au démarrage";
   else
      PLOGW << "sons PuPSound : sortie du plateau " << (found ? "impossible à ouvrir" : "introuvable") << " (" << Utf8(s.playfield.c_str()) << ") : sur la sortie du pack";
   {
      std::lock_guard lock(g_soundBankMutex);
      g_soundBankRoute = route;
   }
   g_soundBankDecided.notify_all();
}

void StartSoundBank(const SoundSettings& s)
{
   if (s.playfield.empty())
      PLOGI << "sons PuPSound : sur la sortie du pack (son du jeu non séparé" << (s.file.empty() ? ", aucun réglage" : "") << ")";
   else if (g_muted)
      PLOGI << "sons PuPSound : muets (--muet)";
   else
   {
      g_soundBankRoute = SoundBankRoute::Pending;
      g_soundBankResolver = std::thread(ResolvePlayfield, s);
   }
}

// Le mélange des sons PuPSound : celui du plateau quand sa sortie est ouverte, sinon celui du fronton. Jamais de
// recherche ici (fil principal) : au pire, si le premier son arrive avant la fin de la recherche (en pratique, elle
// finit pendant le chargement de la table), une attente de 50 ms au plus, puis la sortie du pack pour ce son.
Mixer* SoundBankMixer()
{
   SoundBankRoute route = g_soundBankRoute.load();
   if (route == SoundBankRoute::Pending)
   {
      std::unique_lock lock(g_soundBankMutex);
      g_soundBankDecided.wait_for(lock, std::chrono::milliseconds(50), [] { return g_soundBankRoute.load() != SoundBankRoute::Pending; });
      route = g_soundBankRoute.load();
      if (route == SoundBankRoute::Pending && !g_soundBankLate)
      {
         g_soundBankLate = true;
         PLOGW << "sons PuPSound : premier son avant la sortie du plateau, sur la sortie du pack en attendant";
      }
   }
   return route == SoundBankRoute::Playfield ? &g_soundBank : &g_mixer;
}

void StopSoundBank()
{
   if (g_soundBankResolver.joinable())
      g_soundBankResolver.join();
   g_soundBank.Stop();
}

void MSGPIAPI OnAudioUpdate(const unsigned int, void*, void* msgData)
{
   const AudioUpdateMsg* msg = static_cast<const AudioUpdateMsg*>(msgData);
   if (!msg)
      return;
   Mixer& mixer = msg->streamId.resId >= kSoundBankStreamBase ? *SoundBankMixer() : g_mixer;
   if (msg->buffer == nullptr)
      mixer.Close(msg->streamId.id);
   else
      mixer.Push(msg->streamId.id, msg->channelFormat == CTLPI_AUDIO_FORMAT_CHANNEL_STEREO, msg->sampleFormat == CTLPI_AUDIO_FORMAT_SAMPLE_FLOAT,
         msg->sampleRate, msg->volume, msg->buffer, msg->bufferSize);
}

IDispatch* CreatePinDisplay()
{
   const auto it = g_overrides.find("pinupplayer.pindisplay");
   if (it == g_overrides.end() || it->second->CreateObject == nullptr)
   {
      PLOGE << "aucun plugin ne fournit PinUpPlayer.PinDisplay";
      return nullptr;
   }
   void* native = it->second->CreateObject();
   if (!native)
      return nullptr;
   DynamicDispatch* dd = new DynamicDispatch(&g_typeLib, it->second, native);
   PSC_RELEASE(it->second, native);
   return dd;
}

///////////////////////////////////////////////////////////////////////////////
// Arguments

struct Options
{
   fs::path pluginDir, table, journalDir, record, images, soundSettings;
   std::map<string, Rect> screens;
   bool offscreen = false, muted = false, repair = false, version = false;
   double duration = 0.0;
   string error;
};

bool ParseRect(const wchar_t* text, Rect& r) { return swscanf(text, L"%d,%d,%d,%d", &r.x, &r.y, &r.w, &r.h) == 4 && r.w > 0 && r.h > 0; }

Options ParseArgs(int argc, wchar_t** argv)
{
   Options o;
   for (int i = 1; i < argc; i++)
   {
      const std::wstring a = argv[i];
      const bool hasValue = i + 1 < argc;
      if (a == L"--plugin" && hasValue)
         o.pluginDir = argv[++i];
      else if (a == L"--table" && hasValue)
         o.table = argv[++i];
      else if (a == L"--journal" && hasValue)
         o.journalDir = argv[++i];
      else if (a == L"--enregistrer" && hasValue)
         o.record = argv[++i];
      else if (a == L"--images" && hasValue)
         o.images = argv[++i];
      else if (a == L"--son-reglages" && hasValue)
         o.soundSettings = argv[++i];
      else if (a == L"--duree" && hasValue)
         o.duration = _wtof(argv[++i]);
      else if (a == L"--ecran" && hasValue)
      {
         const std::wstring v = argv[++i];
         const size_t eq = v.find(L'=');
         Rect r;
         if (eq == std::wstring::npos || !ParseRect(v.c_str() + eq + 1, r))
            o.error = "--ecran attend <rôle>=x,y,l,h";
         else
            o.screens[Utf8(v.substr(0, eq).c_str())] = r;
      }
      else if (a == L"--hors-ecran")
         o.offscreen = true;
      else if (a == L"--muet")
         o.muted = true;
      else if (a == L"--reparer")
         o.repair = true;
      else if (a == L"--version")
         o.version = true;
      else
         o.error = "argument inconnu : " + Utf8(a.c_str());
   }
   if (!o.repair && !o.version && o.error.empty() && (o.pluginDir.empty() || o.table.empty()))
      o.error = "--plugin et --table sont nécessaires";
   return o;
}

// Fin de l'entrée standard (Cyber Pinball fermé) ou ligne « stop » : arrêt propre.
void WatchStdin()
{
   std::thread([]
      {
         string line;
         while (std::getline(std::cin, line))
            if (line.rfind("stop", 0) == 0)
               break;
         g_stop = true;
         PostThreadMessageW(g_mainThread, WM_NULL, 0, 0);
      }).detach();
}

} // namespace

int wmain(int argc, wchar_t** argv)
{
   SetConsoleOutputCP(CP_UTF8);
   const Options opt = ParseArgs(argc, argv);
   if (opt.version)
   {
      printf("cyberpup %s\n", CYBERPUP_VERSION);
      return 0;
   }
   if (!opt.error.empty())
   {
      g_events.Emit("erreur", "\"message\":" + JsonText(opt.error));
      return 2;
   }
   if (opt.repair)
   {
      const bool removed = RemoveOurProgId();
      g_events.Emit("reparer", string("\"retire\":") + (removed ? "true" : "false"));
      return 0;
   }

   const fs::path journalDir = opt.journalDir.empty() ? fs::temp_directory_path() / "cyberpup" : opt.journalDir;
   std::error_code ec;
   fs::create_directories(journalDir, ec);
   if (!opt.images.empty())
      fs::create_directories(opt.images, ec);
   plog::init(plog::debug, (journalDir / "cyberpup.log").string().c_str(), 5 * 1024 * 1024, 2);
   InstallCrashFilter(journalDir);
   g_crashCall = &g_currentCall;
   PLOGI << "Cyber Pup " << CYBERPUP_VERSION << " : table " << opt.table.string();
   g_tablePath = opt.table.string();
   g_vpxPath = opt.pluginDir.string();
   g_prefPath = journalDir.string();
   g_mainThread = GetCurrentThreadId();
   if (!opt.record.empty() && !g_recorder.Open(opt.record.wstring()))
      g_events.Emit("erreur", "\"message\":" + JsonText("enregistrement impossible : " + opt.record.string()));

   CoInitializeEx(nullptr, COINIT_APARTMENTTHREADED);
   // Future Pinball passe d'abord : ses fils (physique, rendu) prennent le processeur avant nos écrans et le décodage
   // des vidéos du plugin. Le son garde un fil prioritaire (son.h) pour ne pas craquer.
   SetPriorityClass(GetCurrentProcess(), BELOW_NORMAL_PRIORITY_CLASS);

   g_vpxApi.GetVpxInfo = GetVpxInfo;
   g_vpxApi.GetTableInfo = GetTableInfo;
   g_vpxApi.PushNotification = PushNotification;
   g_vpxApi.UpdateNotification = UpdateNotification;
   g_vpxApi.DisableStaticPrerendering = DisableStaticPrerendering;
   g_vpxApi.GetActiveViewSetup = GetActiveViewSetup;
   g_vpxApi.SetActiveViewSetup = SetActiveViewSetup;
   g_vpxApi.GetInputState = GetInputState;
   g_vpxApi.SetInputState = SetInputState;
   g_vpxApi.GetGameTime = GetGameTime;
   g_vpxApi.CreateTexture = CreateTexture;
   g_vpxApi.UpdateTexture = UpdateTexture;
   g_vpxApi.GetTextureInfo = GetTextureInfo;
   g_vpxApi.DeleteTexture = DeleteTexture;
   g_logApi.Log = PluginLog;
   g_scriptApi.RegisterScriptClass = RegisterScriptClass;
   g_scriptApi.RegisterScriptTypeAlias = RegisterScriptTypeAlias;
   g_scriptApi.RegisterScriptArrayType = RegisterScriptArray;
   g_scriptApi.SubmitTypeLibrary = SubmitTypeLibrary;
   g_scriptApi.SetCOMObjectOverride = SetCOMObjectOverride;
   g_scriptApi.OnError = OnScriptError;
   g_scriptApi.GetClassDef = GetClassDef;
   g_scriptApi.UnregisterScriptClass = UnregisterScriptClass;
   g_scriptApi.UnregisterScriptTypeAlias = UnregisterScriptTypeAlias;
   g_scriptApi.UnregisterScriptArrayType = UnregisterScriptArray;

   // Jamais détruit : des fils du plugin (son, vidéo) peuvent encore l'appeler pendant la sortie du processus ; détruit
   // avec les statiques, il faisait tomber Cyber Pup après le bilan (GetMsgID sur un gestionnaire libéré, 22/12/2026).
   MsgPI::MsgPluginManager& mgr = *new MsgPI::MsgPluginManager();
   g_mgr = &mgr;
   mgr.UpdateAPIThread();
   mgr.SetSettingsHandler([](const std::string& id, MsgPI::MsgPluginManager::SettingAction action, MsgSettingDef* def)
      {
         // Valeurs par défaut : pas de dossier PinUP global, le pack est cherché dans <dossier de la table>\pupvideos.
         if (action != MsgPI::MsgPluginManager::SettingAction::Load)
            return;
         switch (def->type)
         {
         case MSGPI_SETTING_TYPE_FLOAT: def->floatDef.Set(def->floatDef.defVal); break;
         case MSGPI_SETTING_TYPE_INT: def->intDef.Set(def->intDef.defVal); break;
         case MSGPI_SETTING_TYPE_BOOL: def->boolDef.Set(def->boolDef.defVal); break;
         case MSGPI_SETTING_TYPE_STRING: def->stringDef.Set(def->stringDef.defVal); break;
         }
      });
   const MsgPluginAPI& api = mgr.GetMsgAPI();
   g_host = mgr.RegisterPlugin("vpx", "VPX", "Cyber Pup", "", "", "", [](const uint32_t, const MsgPluginAPI*) { }, []() { });
   g_host->Load(&api);
   const unsigned int getVpxApiId = api.GetMsgID(VPXPI_NAMESPACE, VPXPI_MSG_GET_API);
   const unsigned int getLogApiId = api.GetMsgID(LOGPI_NAMESPACE, LOGPI_MSG_GET_API);
   const unsigned int getScriptApiId = api.GetMsgID(SCRIPTPI_NAMESPACE, SCRIPTPI_MSG_GET_API);
   const unsigned int gameStartId = api.GetMsgID(VPXPI_NAMESPACE, VPXPI_EVT_ON_GAME_START);
   const unsigned int gameEndId = api.GetMsgID(VPXPI_NAMESPACE, VPXPI_EVT_ON_GAME_END);
   const unsigned int prepareFrameId = api.GetMsgID(VPXPI_NAMESPACE, VPXPI_EVT_ON_PREPARE_FRAME);
   const unsigned int getAuxId = api.GetMsgID(VPXPI_NAMESPACE, VPXPI_MSG_GET_AUX_RENDERER);
   const unsigned int audioUpdateId = api.GetMsgID(CTLPI_NAMESPACE, CTLPI_AUDIO_ON_UPDATE_MSG);
   api.SubscribeMsg(g_host->m_endpointId, getVpxApiId, OnGetVpxApi, nullptr);
   api.SubscribeMsg(g_host->m_endpointId, getLogApiId, OnGetLogApi, nullptr);
   api.SubscribeMsg(g_host->m_endpointId, getScriptApiId, OnGetScriptApi, nullptr);
   api.SubscribeMsg(g_host->m_endpointId, audioUpdateId, OnAudioUpdate, nullptr);

   // Le plugin et ses DLL (ffmpeg, SDL3, libpupdmd) sont chargés depuis leur dossier.
   SetDllDirectoryW(opt.pluginDir.c_str());
   HMODULE module = LoadLibraryW((opt.pluginDir / L"plugin-pup64.dll").c_str());
   auto load = module ? reinterpret_cast<MsgPI::msgpi_load_plugin>(GetProcAddress(module, "PUPPluginLoad")) : nullptr;
   auto unload = module ? reinterpret_cast<MsgPI::msgpi_unload_plugin>(GetProcAddress(module, "PUPPluginUnload")) : nullptr;
   if (!load || !unload)
   {
      g_events.Emit("erreur", "\"message\":" + JsonText("plugin-pup64.dll introuvable ou non chargeable (" + std::to_string(GetLastError()) + ")"));
      return 3;
   }
   auto pup = mgr.RegisterPlugin("PUP", "PinUP", "PinUP Player", "", "", "", load, unload);
   api.BroadcastMsg(g_host->m_endpointId, gameStartId, nullptr);
   pup->Load(&api);
   g_start = Clock::now();

   // Écrans : seuls ceux que Cyber Pinball donne, et que le plugin sait remplir.
   string screensJson;
   for (Surface& s : g_surfaces)
   {
      const auto it = opt.screens.find(s.Role());
      if (it == opt.screens.end())
         continue;
      s.Configure(it->second, opt.offscreen);
      AncillaryRendererDef entries[8] {};
      GetAncillaryRendererMsg msg { s.Window(), 8, 0, entries };
      api.BroadcastMsg(g_host->m_endpointId, getAuxId, &msg);
      s.SetRenderers(std::vector<AncillaryRendererDef>(entries, entries + std::min(msg.count, 8u)));
      screensJson += (screensJson.empty() ? "" : ",") + JsonText(s.Role()) + ":" + std::to_string(s.RendererCount());
   }

   // Fronton : la sortie du réglage du jeu quand Cyber Pinball le donne, sinon la sortie par défaut (celle du jeu).
   // Plateau (sons PuPSound) : cherché en même temps dans un fil à part, bien avant le premier appel de la table.
   g_muted = opt.muted;
   UINT backglassOut = WAVE_MAPPER;
   if (!opt.soundSettings.empty())
      g_soundSettings = ReadSoundSettings(opt.soundSettings);
   StartSoundBank(g_soundSettings);
   if (!opt.soundSettings.empty())
   {
      bool found = false;
      if (!g_soundSettings.backglass.empty())
         backglassOut = WaveOutByName(g_soundSettings.backglass, &found);
      PLOGI << "son du pack : " << (g_soundSettings.file.empty() ? "réglage illisible (" + opt.soundSettings.string() + "), sortie par défaut"
         : g_soundSettings.backglass.empty() ? string("sortie par défaut (son du jeu non séparé)")
         : found ? "fronton (" + Utf8(g_soundSettings.backglass.c_str()) + ")" : "fronton introuvable (" + Utf8(g_soundSettings.backglass.c_str()) + "), sortie par défaut");
   }
   const bool soundOk = g_mixer.Start(opt.muted, backglassOut);
   if (!soundOk)
      g_events.Emit("erreur", "\"message\":" + JsonText("sortie du son indisponible : le pack joue sans son"));

   const ProgIdState progId = EnsureProgId();
   g_crashRemoveProgId = OurProgId(progId);
   if (!OurProgId(progId))
      g_events.Emit("erreur", "\"message\":" + JsonText(string("nom PinUpPlayer.PinDisplay : ") + ProgIdStateName(progId)));
   PLOGI << "nom PinUpPlayer.PinDisplay : " << ProgIdStateName(progId);

   auto factoryFn = [] { return CreatePinDisplay(); };
   static TableObjectFactory<decltype(factoryFn)> factory(factoryFn);
   DWORD cookie = 0, pinUpCookie = 0;
   const HRESULT hr = CoRegisterClassObject(kClsid, &factory, CLSCTX_LOCAL_SERVER, REGCLS_MULTIPLEUSE, &cookie);
   // Le CLSID de PinUP Player aussi, seulement quand PinUP n'est pas installé (sinon un client 32 bits l'aurait quand même).
   if (SUCCEEDED(hr) && progId == ProgIdState::Written)
      CoRegisterClassObject(kPinUpClsid, &factory, CLSCTX_LOCAL_SERVER, REGCLS_MULTIPLEUSE, &pinUpCookie);
   char hrText[16];
   snprintf(hrText, sizeof(hrText), "0x%08lx", static_cast<unsigned long>(hr));
   g_events.Emit("pret", string("\"version\":") + JsonText(CYBERPUP_VERSION) + ",\"pid\":" + std::to_string(GetCurrentProcessId()) + ",\"com\":" + JsonText(hrText)
      + ",\"nom\":" + JsonText(ProgIdStateName(progId)) + ",\"ecrans\":{" + screensJson + "},\"son\":" + (g_mixer.Playing() ? "true" : "false"));
   if (FAILED(hr))
   {
      RemoveOurProgId();
      g_mixer.Stop();
      StopSoundBank();
      return 4;
   }
   WatchStdin();

   uint64_t frames = 0;
   int shot = 0;
   // Plus long travail du fil principal entre deux tours de messages : un appel de la table arrivé pendant ce temps
   // attend autant (la bille avec lui).
   double loopMaxMs = 0.0;
   auto nextShot = Clock::now() + std::chrono::seconds(2);
   while (!g_stop && (opt.duration <= 0.0 || GetGameTime() < opt.duration))
   {
      MsgWaitForMultipleObjects(0, nullptr, FALSE, 16, QS_ALLINPUT);
      MSG m;
      while (PeekMessageW(&m, nullptr, 0, 0, PM_REMOVE))
      {
         TranslateMessage(&m);
         DispatchMessageW(&m);
      }
      const auto workStart = Clock::now();
      mgr.ProcessAsyncCallbacks();
      api.BroadcastMsg(g_host->m_endpointId, prepareFrameId, nullptr);
      // Textures supprimées qu'aucun fil de rendu ne peut plus lire (la liste de chaque écran est refaite à chaque
      // image, l'ancienne ne sert qu'à comparer).
      CollectTextures(g_surfaces);
      for (Surface& s : g_surfaces)
      {
         const bool wasShown = s.Shown();
         s.Frame();
         if (!wasShown && s.Shown())
            g_events.Emit("ecran", "\"role\":" + JsonText(s.Role()) + ",\"titre\":" + JsonText(Utf8(s.Title()))
               + ",\"largeur\":" + std::to_string(s.Width()) + ",\"hauteur\":" + std::to_string(s.Height()));
      }
      loopMaxMs = (std::max)(loopMaxMs, std::chrono::duration<double, std::milli>(Clock::now() - workStart).count());
      frames++;
      if (!opt.images.empty() && Clock::now() >= nextShot)
      {
         nextShot += std::chrono::seconds(2);
         shot++;
         for (const Surface& s : g_surfaces)
            if (s.Enabled() && s.LitPixels() > 0)
               s.SaveBmp(opt.images / (string(s.Role()) + "-" + std::to_string(shot) + ".bmp"));
      }
   }

   string lit;
   for (const Surface& s : g_surfaces)
      if (s.Enabled())
         lit += (lit.empty() ? "" : ",") + JsonText(s.Role()) + ":{\"allumes\":" + std::to_string(s.LitPixels()) + ",\"total\":" + std::to_string(s.Width() * s.Height())
            + ",\"ouvert\":" + (s.Shown() ? "true" : "false") + ",\"rendus\":" + std::to_string(s.Rasterized()) + "}";
   CoRevokeClassObject(cookie);
   if (pinUpCookie)
      CoRevokeClassObject(pinUpCookie);
   if (OurProgId(progId))
      RemoveOurProgId();
   api.BroadcastMsg(g_host->m_endpointId, gameEndId, nullptr);
   pup->Unload();
   g_mixer.Stop();
   StopSoundBank();
   for (Surface& s : g_surfaces)
      s.Close();
   g_recorder.Close();
   PLOGI << "réponse à la table : " << g_callMaxMs << " ms au plus (" << g_callMaxName << "), " << g_callSlow << " appels au-delà de 4 ms ; fil principal occupé " << loopMaxMs << " ms au plus";
   g_events.Emit("fin", "\"images\":" + std::to_string(frames) + ",\"objets\":" + std::to_string(g_objects) + ",\"appels\":" + std::to_string(g_calls)
      + ",\"ecrans\":{" + lit + "},\"son\":{\"echantillons\":" + std::to_string(g_mixer.Received() + g_soundBank.Received()) + ",\"plateau\":" + (g_soundBankRoute == SoundBankRoute::Playfield ? "true" : "false") + ",\"flux\":" + std::to_string(g_mixer.MaxStreams())
      + "},\"reponse\":{\"max_ms\":" + std::to_string(static_cast<int>(g_callMaxMs + 0.5)) + ",\"lentes\":" + std::to_string(g_callSlow)
      + ",\"boucle_max_ms\":" + std::to_string(static_cast<int>(loopMaxMs + 0.5)) + "},\"non_pris_en_charge\":" + g_events.UnsupportedJson());
   CoUninitialize();
   return 0;
}
