// license:GPLv3+
//
// Banc du plugin CyberPinballPac, sans VPX ni écran.
//   banc-pac                                  : la recherche des fichiers (src/pac-recherche.h) ;
//   banc-pac <plugin.dll> <fichier.pac> <rom> : le plugin chargé, VPX et PinMAME simulés, pin2color64.dll à côté de la
//     DLL, le .pac copié dans une table de travail (dossier temporaire au nom accentué) ; sur un bureau Windows
//     invisible (une boîte de message de la DLL n'atteindrait pas l'écran).
// Sortie : 0 si tout passe, 1 sinon (une ligne par contrôle).

#define _CRT_SECURE_NO_WARNINGS
#define WIN32_LEAN_AND_MEAN
#define NOMINMAX
#include <windows.h>

#include <cstdarg>
#include <cstdio>
#include <fstream>
#include <map>
#include <set>
#include <string>
#include <vector>

#include "MsgPlugin.h"
#include "VPXPlugin.h"
#include "ControllerPlugin.h"
#include "LoggingPlugin.h"
#include "vpx-compat.h"
#include "pac-recherche.h"

using namespace cyberpinball;
namespace fs = std::filesystem;

namespace {

int echecs = 0;

void controle(bool ok, const char* nom)
{
   std::printf("%s %s\n", ok ? "ok  " : "ECHEC", nom);
   if (!ok)
      echecs++;
}

void poser(const fs::path& f)
{
   fs::create_directories(f.parent_path());
   std::ofstream(f) << "x";
}

void bancRecherche(const fs::path& travail)
{
   const fs::path table = travail / L"table", global = travail / L"global";
   controle(pac::chercher(table, L"mb_106b", global).base.empty(), "rien : aucun .pac");
   poser(global / L"mb_106b" / L"pin2dmd.pac");
   controle(pac::chercher(table, L"mb_106b", global).base == global, "le .pac du dossier global");
   poser(table / L"pinmame" / L"altcolor" / L"mb_106b" / L"pin2dmd.pac");
   controle(pac::chercher(table, L"mb_106b", global).base == table / L"pinmame" / L"altcolor", "pinmame\\altcolor de la table avant le global");
   poser(table / L"vni" / L"mb_106b" / L"PIN2DMD.PAC");
   controle(pac::chercher(table, L"mb_106b", global).base == table / L"vni", "vni de la table d'abord, sans egard a la casse");
   poser(table / L"vni" / L"mb_106b" / L"mb_106b.pac");
   controle(pac::chercher(table, L"mm_109c", global).base.empty(), "une autre ROM : rien");
   poser(global / L"mb_106b" / L"pin2dmd.pal");
   const pac::Colorisation pal = pac::chercher(table, L"mb_106b", global);
   controle(pal.base.empty() && !pal.autre.empty(), "un .pal passe devant");
   fs::remove(global / L"mb_106b" / L"pin2dmd.pal");
   poser(table / L"serum" / L"mb_106b" / L"mb_106b.cRZ");
   controle(pac::chercher(table, L"mb_106b", global).base.empty(), "Serum passe devant");
   controle(pac::tailleRendue(1, 128, 32).hauteur == 32 && pac::tailleRendue(3, 128, 32).largeur == 192 && pac::tailleRendue(4, 128, 32).largeur == 256
         && pac::tailleRendue(1, 128, 16).hauteur == 16 && pac::tailleRendue(0, 192, 64).largeur == 192,
      "taille de l'image rendue selon la reponse de pin2color");
}

// --- VPX et PinMAME simulés ------------------------------------------------------------------

std::map<std::string, unsigned int> ids;
struct Abonne
{
   uint32_t endpoint;
   msgpi_msg_callback cb;
};
std::map<unsigned int, std::vector<Abonne>> abonnes;
std::vector<std::pair<msgpi_timer_callback, void*>> enAttente;
CRITICAL_SECTION verrou;
std::string cheminTable, dossierGlobal, journal;
std::string jeu;

unsigned int MSGPIAPI getMsgID(const char* ns, const char* nom)
{
   const std::string cle = std::string(ns) + "." + nom;
   const auto it = ids.find(cle);
   if (it != ids.end())
      return it->second;
   const unsigned int id = static_cast<unsigned int>(ids.size()) + 1;
   ids[cle] = id;
   return id;
}
void MSGPIAPI subscribeMsg(const uint32_t endpoint, const unsigned int id, const msgpi_msg_callback cb, void*) { abonnes[id].push_back({ endpoint, cb }); }
void MSGPIAPI unsubscribeMsg(const unsigned int id, const msgpi_msg_callback cb, void*)
{
   std::erase_if(abonnes[id], [cb](const Abonne& a) { return a.cb == cb; });
}
void MSGPIAPI broadcastMsg(const uint32_t, const unsigned int id, void* data)
{
   for (const Abonne& a : std::vector<Abonne>(abonnes[id]))
      a.cb(id, nullptr, data);
}
void MSGPIAPI releaseMsgID(const unsigned int) {}
void MSGPIAPI getEndpointInfo(const uint32_t, MsgEndpointInfo* info) { info->id = "CyberPinballPac"; }
void MSGPIAPI registerSetting(const uint32_t, MsgSettingDef* def)
{
   if (std::string(def->propId) == "PacPath")
      def->stringDef.Set(dossierGlobal.c_str());
}
void MSGPIAPI runOnMainThread(const uint32_t, const double, const msgpi_timer_callback cb, void* data)
{
   EnterCriticalSection(&verrou);
   enAttente.push_back({ cb, data });
   LeaveCriticalSection(&verrou);
}
void MSGPIAPI flushPendingCallbacks(const uint32_t)
{
   EnterCriticalSection(&verrou);
   enAttente.clear();
   LeaveCriticalSection(&verrou);
}

void filPrincipal()
{
   EnterCriticalSection(&verrou);
   std::vector<std::pair<msgpi_timer_callback, void*>> a;
   a.swap(enAttente);
   LeaveCriticalSection(&verrou);
   for (const auto& [cb, data] : a)
      cb(data);
}

void MSGPIAPI getTableInfo(VPXTableInfo* info) { info->path = cheminTable.c_str(); }
VPXPluginAPI vpxSimule {};
LoggingPluginAPI journalSimule {};

void MSGPIAPI donnerApiVpx(const unsigned int, void*, void* data) { *static_cast<VPXPluginAPI**>(data) = &vpxSimule; }
void MSGPIAPI donnerApiJournal(const unsigned int, void*, void* data) { *static_cast<LoggingPluginAPI**>(data) = &journalSimule; }
void MSGPIAPI ecrireJournal(const char*, const char*, int, unsigned int, const char* message)
{
   journal += message;
   journal += '\n';
   std::printf("  journal: %s\n", message);
}

std::vector<uint8_t> trame(128 * 32);
unsigned int numeroTrame = 0;
#if CYBERPINBALL_VPX_API >= 100900
DisplayFrame MSGPIAPI identification(void*) { return { numeroTrame, trame.data() }; }
DisplayFrame MSGPIAPI rouge(void*) { return { numeroTrame, trame.data() }; }
#else
DisplayFrame MSGPIAPI identification(const CtlResId) { return { numeroTrame, trame.data() }; }
DisplayFrame MSGPIAPI rouge(const CtlResId) { return { numeroTrame, trame.data() }; }
#endif

void MSGPIAPI donnerControleurs(const unsigned int, void*, void* data)
{
   auto* msg = static_cast<GetControllersMsg*>(data);
   if (jeu.empty())
      return;
   if (msg->count < msg->maxEntryCount)
   {
      msg->entries[msg->count] = {};
      msg->entries[msg->count].endpointId = 2;
      msg->entries[msg->count].gameId = jeu.c_str();
   }
   msg->count++;
}

void MSGPIAPI donnerDmd(const unsigned int, void*, void* data)
{
   auto* msg = static_cast<GetDisplaySrcMsg*>(data);
   if (msg->count < msg->maxEntryCount)
   {
      DisplaySrcId& s = msg->entries[msg->count];
      s = {};
      s.id = { { 2, 0 } };
      s.width = 128;
      s.height = 32;
      s.frameFormat = CTLPI_DISPLAY_FORMAT_LUM32F;
      s.GetRenderFrame = rouge;
      s.identifyFormat = CTLPI_DISPLAY_ID_FORMAT_BITPLANE2;
      s.GetIdentifyFrame = identification;
   }
   msg->count++;
}

/** La source publiée par le plugin (endpoint 1), s'il y en a une. */
bool sourceDuPlugin(DisplaySrcId& s)
{
   DisplaySrcId entrees[8] {};
   GetDisplaySrcMsg msg {};
   msg.maxEntryCount = 8;
   msg.entries = entrees;
   broadcastMsg(2, getMsgID(CTLPI_NAMESPACE, CTLPI_DISPLAY_GET_SRC_MSG), &msg);
   for (unsigned int i = 0; i < msg.count && i < 8; i++)
      if (entrees[i].id.endpointId == 1)
      {
         s = entrees[i];
         return true;
      }
   return false;
}

using Load = void(MSGPIAPI*)(const uint32_t, const MsgPluginAPI*);
using Unload = void(MSGPIAPI*)();

void bancPlugin(const fs::path& travail, const fs::path& dll, const fs::path& fichierPac, const std::string& rom)
{
   const fs::path table = travail / L"Table d'essai é";
   fs::create_directories(table / L"vni" / std::wstring(rom.begin(), rom.end()));
   fs::copy_file(fichierPac, table / L"vni" / std::wstring(rom.begin(), rom.end()) / L"pin2dmd.pac", fs::copy_options::overwrite_existing);
   std::ofstream(table / L"essai.vpx") << "x";
   const std::u8string u = (table / L"essai.vpx").u8string();
   cheminTable.assign(u.begin(), u.end());

   HMODULE m = LoadLibraryW(dll.c_str());
   controle(m != nullptr, "plugin charge");
   if (!m)
      return;
   const auto load = reinterpret_cast<Load>(GetProcAddress(m, "CyberPinballPacPluginLoad"));
   const auto unload = reinterpret_cast<Unload>(GetProcAddress(m, "CyberPinballPacPluginUnload"));
   controle(load && unload, "points d'entree");
   if (!load || !unload)
      return;

   MsgPluginAPI api {};
   vpx::marquerVersion(api);
   api.GetEndpointInfo = getEndpointInfo;
   api.GetMsgID = getMsgID;
   api.SubscribeMsg = subscribeMsg;
   api.UnsubscribeMsg = unsubscribeMsg;
   api.BroadcastMsg = broadcastMsg;
   api.ReleaseMsgID = releaseMsgID;
   api.RegisterSetting = registerSetting;
   api.RunOnMainThread = runOnMainThread;
   api.FlushPendingCallbacks = flushPendingCallbacks;
   vpx::marquerVersion(vpxSimule);
   vpxSimule.GetTableInfo = getTableInfo;
   vpx::marquerVersion(journalSimule);
   journalSimule.Log = ecrireJournal;
   subscribeMsg(2, getMsgID(VPXPI_NAMESPACE, VPXPI_MSG_GET_API), donnerApiVpx, nullptr);
   subscribeMsg(2, getMsgID(LOGPI_NAMESPACE, LOGPI_MSG_GET_API), donnerApiJournal, nullptr);
   subscribeMsg(2, getMsgID(CTLPI_NAMESPACE, CTLPI_CONTROLLERS_GET_MSG), donnerControleurs, nullptr);
   subscribeMsg(2, getMsgID(CTLPI_NAMESPACE, CTLPI_DISPLAY_GET_SRC_MSG), donnerDmd, nullptr);

   for (int i = 0; i < 128 * 32; i++)
      trame[i] = static_cast<uint8_t>((i % 128) * 4 / 128);
   load(1, &api);
   DisplaySrcId s {};
   controle(!sourceDuPlugin(s), "sans jeu : aucune source");
   jeu = "pinmame::" + rom;
   const unsigned int changes = getMsgID(CTLPI_NAMESPACE, CTLPI_CONTROLLERS_ON_CHG_MSG);
   // Deux parties de suite : la DLL est refermée puis rechargée.
   for (int partie = 1; partie <= 2; partie++)
   {
      broadcastMsg(2, changes, nullptr);
      bool publiee = false;
      for (int i = 0; i < 300 && !publiee; i++)
      {
         numeroTrame++;
         Sleep(10);
         filPrincipal();
         publiee = sourceDuPlugin(s);
      }
      controle(publiee, partie == 1 ? "source coloree publiee" : "source coloree publiee a la partie suivante");
      if (publiee)
      {
         controle(s.width == 128 && s.height == 32 && s.frameFormat == CTLPI_DISPLAY_FORMAT_SRGB888 && s.overrideId.endpointId == 2, "128x32 RVB, a la place du DMD de PinMAME");
         const DisplayFrame f = vpx::imageDe(s);
         std::set<uint32_t> couleurs;
         const uint8_t* p = static_cast<const uint8_t*>(f.frame);
         for (int i = 0; p && i < 128 * 32; i++)
            couleurs.insert(static_cast<uint32_t>(p[i * 3] << 16 | p[i * 3 + 1] << 8 | p[i * 3 + 2]));
         controle(couleurs.size() >= 2, "image coloree par pin2color");
      }
      const std::string avant = jeu;
      jeu.clear();
      broadcastMsg(2, changes, nullptr);
      controle(!sourceDuPlugin(s), "fin de partie : source retiree");
      jeu = avant;
   }
   // Une ROM sans .pac : rien. Un .pac qui n'est pas le sien : refusé sans planter.
   jeu = "pinmame::afm_113b";
   fs::create_directories(table / L"vni" / L"afm_113b");
   broadcastMsg(2, changes, nullptr);
   controle(!sourceDuPlugin(s), "ROM sans .pac : rien");
   jeu.clear();
   broadcastMsg(2, changes, nullptr);
   std::ofstream(table / L"vni" / L"afm_113b" / L"pin2dmd.pac") << "pas un pac";
   journal.clear();
   jeu = "pinmame::afm_113b";
   broadcastMsg(2, changes, nullptr);
   for (int i = 0; i < 20; i++)
   {
      numeroTrame++;
      Sleep(10);
      filPrincipal();
   }
   controle(!sourceDuPlugin(s) && journal.find("failed") != std::string::npos, "faux .pac : refuse, dit au journal, aucune image");
   unload();
   FreeLibrary(m);
   controle(true, "plugin decharge");
}

} // namespace

int wmain(int argc, wchar_t** argv)
{
   setvbuf(stdout, nullptr, _IONBF, 0);
   InitializeCriticalSection(&verrou);
   const bool enfant = argc >= 2 && std::wstring(argv[1]) == L"--enfant";
   if (argc >= 4 && !enfant)
   {
      SetHandleInformation(GetStdHandle(STD_OUTPUT_HANDLE), HANDLE_FLAG_INHERIT, HANDLE_FLAG_INHERIT);
      wchar_t nom[64], moi[MAX_PATH];
      swprintf(nom, 64, L"banc-pac-%lu", GetCurrentProcessId());
      const HDESK bureau = CreateDesktopW(nom, nullptr, nullptr, 0, GENERIC_ALL, nullptr);
      if (!bureau)
         return 1;
      GetModuleFileNameW(nullptr, moi, MAX_PATH);
      std::wstring commande = L"\"" + std::wstring(moi) + L"\" --enfant";
      for (int i = 1; i < argc; i++)
         commande += L" \"" + std::wstring(argv[i]) + L"\"";
      STARTUPINFOW si {};
      si.cb = sizeof(si);
      si.lpDesktop = nom;
      si.dwFlags = STARTF_USESTDHANDLES;
      si.hStdOutput = GetStdHandle(STD_OUTPUT_HANDLE);
      si.hStdError = si.hStdOutput;
      PROCESS_INFORMATION pi {};
      DWORD code = 1;
      if (CreateProcessW(nullptr, commande.data(), nullptr, nullptr, TRUE, CREATE_NO_WINDOW, nullptr, nullptr, &si, &pi))
      {
         if (WaitForSingleObject(pi.hProcess, 30000) == WAIT_TIMEOUT)
         {
            std::printf("ECHEC bloque apres 30 s\n");
            TerminateProcess(pi.hProcess, 9);
            WaitForSingleObject(pi.hProcess, 5000);
         }
         GetExitCodeProcess(pi.hProcess, &code);
         CloseHandle(pi.hThread);
         CloseHandle(pi.hProcess);
      }
      CloseDesktop(bureau);
      if (code != 0)
         std::printf("ECHEC code de sortie %lu\n", code);
      return code == 0 ? 0 : 1;
   }
   const fs::path travail = fs::temp_directory_path() / (L"banc-pac-" + std::to_wstring(GetCurrentProcessId()));
   fs::remove_all(travail);
   if (enfant && argc >= 5)
   {
      const std::wstring rom = argv[4];
      try
      {
         bancPlugin(travail, fs::absolute(argv[2]), argv[3], std::string(rom.begin(), rom.end()));
      }
      catch (const std::exception& x)
      {
         std::printf("exception : %s\n", x.what());
         echecs++;
      }
   }
   else
      bancRecherche(travail);
   std::error_code e;
   fs::remove_all(travail, e);
   std::printf(echecs ? "%d echec(s)\n" : "tout va bien\n", echecs);
   return echecs ? 1 : 0;
}
