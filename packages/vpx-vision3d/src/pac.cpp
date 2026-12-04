// license:GPLv3+
//
// Plugin VPX « CyberPinballPac » : colorise le DMD avec un fichier .pac, par pin2color64.dll (composant de l'équipe
// PIN2DMD, livré à côté de ce plugin ; son code n'est pas ici). Seule son interface de plugin de colorisation est
// appelée, la même que dmd-extensions documente. Les .pac ne sont ni lus, ni convertis par Cyber Pinball.
//
// Sur le modèle du plugin VNI de VPX (plugins/vni/vni.cpp) : quand PinMAME annonce sa ROM et que la table a un
// pin2dmd.pac pour elle (src/pac-recherche.h), le plugin lit les images d'identification du DMD, les fait coloriser
// et publie une source RVB qui remplace celle de PinMAME (fenêtre du DMD, scène, DMD réel par DMDUtil). Sans .pac, ou
// quand une colorisation Serum ou .pal existe, il ne fait rien.
//
// Tous les appels à pin2color viennent d'un seul fil, celui de la colorisation : chargement, réglages, images, données
// de la console, fermeture. Une ROM que la DLL refuse (réponse négative) : fermée aussitôt, jamais d'image demandée
// (elle rendrait un pointeur quelconque).
//
// Réglages ([Plugin.CyberPinballPac]) :
//   PacPath : dossier commun à toutes les tables qui contient <rom>\pin2dmd.pac (<racine>\pinmame\altcolor, dmd.ts).

#define _CRT_SECURE_NO_WARNINGS
#define WIN32_LEAN_AND_MEAN
#define NOMINMAX
#include <windows.h>

#include <atomic>
#include <chrono>
#include <cstdint>
#include <cstring>
#include <deque>
#include <future>
#include <mutex>
#include <string>
#include <thread>
#include <vector>

#include "MsgPlugin.h"
#include "VPXPlugin.h"
#include "ControllerPlugin.h"
#include "LoggingPlugin.h"
#include "vpx-compat.h"
#include "pac-recherche.h"

using namespace cyberpinball;
namespace fs = std::filesystem;

LPI_USE();
LPI_IMPLEMENT

namespace {

// PinMAMEPlugin.h (vpinball/pinmame, BSD-3) : ce que le plugin en utilise.
constexpr char PINMAME_ESPACE[] = "PinMAME";
constexpr char PINMAME_PREFIXE[] = "pinmame::";
constexpr char PINMAME_CONSOLE[] = "OnConsoleData";
constexpr char PINMAME_ETAT[] = "GetMachineState";

struct DonneesConsole
{
   uint32_t size;
   uint8_t* data;
};

struct EtatMachine
{
   int version;
   const char* game;
   const char* rom;
   uint64_t hardwareGen;
};

constexpr char FICHIER_DLL[] = "pin2color64.dll";

// --- L'interface de plugin de colorisation de pin2color ------------------------------------------

/** tPMoptions (DmdDevice.h de PinMAME) : couleurs du DMD, sans effet sur un .pac, et « colorize ». */
struct Options
{
   int v[19];
};

struct Pin2Color
{
   HMODULE module = nullptr;
   unsigned char(__cdecl* open)() = nullptr;
   unsigned char(__cdecl* close)() = nullptr;
   const char*(__cdecl* version)() = nullptr;
   void(__cdecl* altColorPath)(const char*) = nullptr;
   int(__cdecl* gameSettings)(const char*, uint64_t, Options*) = nullptr;
   uint8_t*(__cdecl* rendu4)(uint16_t, uint16_t, uint8_t*) = nullptr;
   uint8_t*(__cdecl* rendu16)(uint16_t, uint16_t, uint8_t*) = nullptr;
   void(__cdecl* console)(uint8_t) = nullptr;
};

template <class F> bool trouver(HMODULE m, const char* nom, F& f)
{
   f = reinterpret_cast<F>(GetProcAddress(m, nom));
   return f != nullptr;
}

/** pin2color64.dll à côté de ce plugin : jamais cherchée ailleurs. */
bool charger(Pin2Color& p, std::string& erreur)
{
   HMODULE moi = nullptr;
   wchar_t chemin[MAX_PATH * 2] {};
   if (!GetModuleHandleExW(GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_UNCHANGED_REFCOUNT, reinterpret_cast<LPCWSTR>(&charger), &moi)
      || !GetModuleFileNameW(moi, chemin, MAX_PATH * 2))
   {
      erreur = "plugin folder not found";
      return false;
   }
   const fs::path dll = fs::path(chemin).parent_path() / FICHIER_DLL;
   // Sans la boîte de Windows quand une DLL qu'elle importe manque (msvcr120.dll).
   DWORD avant = 0;
   SetThreadErrorMode(SEM_FAILCRITICALERRORS, &avant);
   p.module = LoadLibraryExW(dll.c_str(), nullptr, LOAD_LIBRARY_SEARCH_DLL_LOAD_DIR | LOAD_LIBRARY_SEARCH_DEFAULT_DIRS);
   const DWORD code = p.module ? 0 : GetLastError();
   SetThreadErrorMode(avant, nullptr);
   if (!p.module)
   {
      // Le message finit dans vpinball.log : il doit suffire à dire ce qui manque.
      erreur = "pin2color64.dll not loaded (error " + std::to_string(code)
         + (code == ERROR_MOD_NOT_FOUND ? ", Microsoft Visual C++ 2013 runtime msvcr120.dll missing?)" : ")");
      return false;
   }
   if (trouver(p.module, "Open", p.open) && trouver(p.module, "Close", p.close) && trouver(p.module, "Get_Version", p.version)
      && trouver(p.module, "PM_AltColorPath", p.altColorPath) && trouver(p.module, "PM_GameSettings", p.gameSettings)
      && trouver(p.module, "Render_4_Shades", p.rendu4) && trouver(p.module, "Render_16_Shades", p.rendu16) && trouver(p.module, "Console_Data", p.console))
      return true;
   erreur = "pin2color64.dll: unexpected version, a function is missing";
   FreeLibrary(p.module);
   p = {};
   return false;
}

/** UTF-8 (VPX 10.9) ou page de codes de Windows (VPX 10.8.1) : le texte reçu de VPX, en chemin. */
fs::path chemin(const char* texte)
{
   if (!texte || !*texte)
      return {};
   for (const UINT page : { static_cast<UINT>(CP_UTF8), static_cast<UINT>(CP_ACP) })
   {
      const DWORD drapeaux = page == CP_UTF8 ? MB_ERR_INVALID_CHARS : 0;
      const int n = MultiByteToWideChar(page, drapeaux, texte, -1, nullptr, 0);
      if (n <= 1)
         continue;
      std::wstring w(n - 1, L'\0');
      MultiByteToWideChar(page, drapeaux, texte, -1, w.data(), n);
      return fs::path(w);
   }
   return {};
}

std::string utf8(const fs::path& p)
{
   const std::u8string u = p.u8string();
   return std::string(u.begin(), u.end());
}

/** Le chemin dans la page de codes de Windows, sans caractère perdu ; au besoin son nom court ; vide : illisible. */
std::string ansi(const fs::path& p)
{
   const auto convertir = [](const std::wstring& w) -> std::string {
      BOOL perdu = FALSE;
      const UINT page = GetACP();
      const bool unicode = page == CP_UTF8;
      const int n = WideCharToMultiByte(page, unicode ? 0 : WC_NO_BEST_FIT_CHARS, w.c_str(), -1, nullptr, 0, nullptr, unicode ? nullptr : &perdu);
      if (n <= 1 || perdu || n >= MAX_PATH - 40) // la DLL ajoute \<rom>\pin2dmd.pac dans ses tampons
         return {};
      std::string s(n - 1, '\0');
      WideCharToMultiByte(page, unicode ? 0 : WC_NO_BEST_FIT_CHARS, w.c_str(), -1, s.data(), n, nullptr, nullptr);
      return s;
   };
   std::string s = convertir(p.wstring());
   if (!s.empty())
      return s;
   wchar_t court[MAX_PATH] {};
   const DWORD n = GetShortPathNameW(p.c_str(), court, MAX_PATH);
   return n > 0 && n < MAX_PATH ? convertir(court) : std::string();
}

// --- État --------------------------------------------------------------------------------------

const MsgPluginAPI* msgApi = nullptr;
VPXPluginAPI* vpxApi = nullptr;
uint32_t endpointId = 0;
unsigned int getVpxApiId = 0, controleursChangesId = 0, getControleursId = 0, sourcesChangeesId = 0, getSourcesId = 0, consoleId = 0, etatMachineId = 0;

MSGPI_STRING_VAL_SETTING(dossierPac, "PacPath", "PAC Path", "Folder shared by all tables that contains <rom>\\pin2dmd.pac colorization files", true, "", 1024);

std::string romCourante;

std::atomic<bool> enMarche { false };
std::thread fil;
std::mutex verrouSource; // dmd : écrit par le fil principal, lu par le fil de colorisation
DisplaySrcId dmd {};
bool dmdTrouve = false;
std::mutex verrouImage; // image rendue : écrite par le fil de colorisation, lue par VPX
std::vector<uint8_t> image, publiee;
pac::Taille tailleImage;
unsigned int numeroImage = 0, numeroPublie = 0;
std::mutex verrouConsole;
std::deque<uint8_t> octetsConsole;

/** La colorisation : tout ce qui touche pin2color, du chargement à la fermeture. */
void coloriser(std::string base, std::string rom, uint64_t materiel, std::promise<std::string> pret)
{
   Pin2Color p;
   std::string erreur;
   if (!charger(p, erreur))
   {
      pret.set_value(erreur);
      return;
   }
   p.open();
   p.altColorPath(base.c_str());
   // Réglages de couleurs par défaut de PinMAME, colorisation demandée (10e valeur).
   Options options { { 255, 88, 32, 67, 33, 20, 0, 0, 50, 1, 225, 15, 193, 6, 0, 214, 251, 241, 255 } };
   const int mode = p.gameSettings(rom.c_str(), materiel, &options);
   if (mode < 0)
   {
      p.close();
      FreeLibrary(p.module);
      pret.set_value("pin2color refused the .pac file of " + rom + " (answer " + std::to_string(mode) + ")");
      return;
   }
   const char* version = p.version();
   pret.set_value({});
   LPI_LOGI("PAC colorization of %s ready (pin2color %s, mode %d)", rom.c_str(), version ? version : "?", mode);

   unsigned int derniere = 0;
   bool premiere = true;
   std::vector<uint8_t> trame;
   while (enMarche)
   {
      std::this_thread::sleep_for(std::chrono::microseconds(8000));
      std::deque<uint8_t> octets;
      {
         std::lock_guard<std::mutex> v(verrouConsole);
         octets.swap(octetsConsole);
      }
      for (const uint8_t o : octets)
         p.console(o);
      unsigned int largeur = 0, hauteur = 0;
      bool seizeTeintes = false;
      {
         std::lock_guard<std::mutex> v(verrouSource);
         if (!dmdTrouve)
            continue;
         const DisplayFrame f = vpx::identificationDe(dmd);
         if (!f.frame || (!premiere && f.frameId == derniere))
            continue;
         derniere = f.frameId;
         premiere = false;
         largeur = dmd.width;
         hauteur = dmd.height;
         seizeTeintes = dmd.identifyFormat == CTLPI_DISPLAY_ID_FORMAT_BITPLANE4;
         const uint8_t* octetsImage = static_cast<const uint8_t*>(f.frame);
         trame.assign(octetsImage, octetsImage + static_cast<size_t>(largeur) * hauteur);
      }
      const uint8_t* rendu = (seizeTeintes ? p.rendu16 : p.rendu4)(static_cast<uint16_t>(largeur), static_cast<uint16_t>(hauteur), trame.data());
      if (!rendu)
         continue;
      const pac::Taille t = pac::tailleRendue(mode, largeur, hauteur);
      bool nouvelle = false;
      {
         std::lock_guard<std::mutex> v(verrouImage);
         nouvelle = t.largeur != tailleImage.largeur || t.hauteur != tailleImage.hauteur;
         tailleImage = t;
         image.assign(rendu, rendu + static_cast<size_t>(t.largeur) * t.hauteur * 3); // copiée aussitôt : le tampon est à la DLL
         numeroImage++;
      }
      // La source apparaît (ou change de taille) : VPX relit la liste, sur son fil principal.
      if (nouvelle)
         msgApi->RunOnMainThread(endpointId, 0, [](void*) { msgApi->BroadcastMsg(endpointId, sourcesChangeesId, nullptr); }, nullptr);
   }
   p.close();
   FreeLibrary(p.module);
}

DisplayFrame MSGPIAPI imageRendue(const vpx::ArgImage)
{
   std::lock_guard<std::mutex> v(verrouImage);
   if (image.empty())
      return { 0, nullptr };
   // VPX lit hors du verrou : une copie qui ne change que d'un appel à l'autre.
   if (numeroPublie != numeroImage || publiee.size() != image.size())
   {
      if (publiee.size() != image.size())
         publiee.resize(image.size());
      std::memcpy(publiee.data(), image.data(), image.size());
      numeroPublie = numeroImage;
   }
   return { numeroPublie, publiee.data() };
}

void MSGPIAPI donnerSources(const unsigned int, void*, void* data)
{
   if (!enMarche || !dmdTrouve)
      return;
   pac::Taille t;
   {
      std::lock_guard<std::mutex> v(verrouImage);
      if (image.empty())
         return;
      t = tailleImage;
   }
   auto& msg = *static_cast<GetDisplaySrcMsg*>(data);
   if (msg.count < msg.maxEntryCount && msg.entries)
   {
      DisplaySrcId& s = msg.entries[msg.count];
      s = {};
      s.id = { { endpointId, 0 } };
      vpx::completerSource(s);
      s.overrideId = dmd.id;
      s.width = t.largeur;
      s.height = t.hauteur;
      s.hardware = CTLPI_DISPLAY_HARDWARE_RGB_LED;
      s.frameFormat = CTLPI_DISPLAY_FORMAT_SRGB888;
      s.GetRenderFrame = &imageRendue;
   }
   msg.count++;
}

/** Le DMD de PinMAME à coloriser : la première source d'un autre plugin avec ses images d'identification. */
void MSGPIAPI chercherDmd(const unsigned int, void*, void*)
{
   if (!enMarche)
      return;
   GetDisplaySrcMsg msg {};
   msgApi->BroadcastMsg(endpointId, getSourcesId, &msg);
   std::vector<DisplaySrcId> sources(msg.count);
   if (msg.count)
   {
      msg = {};
      msg.maxEntryCount = static_cast<unsigned int>(sources.size());
      msg.entries = sources.data();
      msgApi->BroadcastMsg(endpointId, getSourcesId, &msg);
      if (msg.count < sources.size())
         sources.resize(msg.count);
   }
   std::lock_guard<std::mutex> v(verrouSource);
   dmdTrouve = false;
   for (const DisplaySrcId& s : sources)
      if (s.id.endpointId != endpointId && s.GetIdentifyFrame && s.width >= 128 && s.width <= 256 && s.height <= 64)
      {
         dmd = s;
         dmdTrouve = true;
         break;
      }
}

void MSGPIAPI recevoirConsole(const unsigned int, void*, void* data)
{
   const auto* msg = static_cast<const DonneesConsole*>(data);
   if (!enMarche || !msg || !msg->data)
      return;
   std::lock_guard<std::mutex> v(verrouConsole);
   if (octetsConsole.size() < 4096)
      octetsConsole.insert(octetsConsole.end(), msg->data, msg->data + msg->size);
}

void arreter()
{
   const bool tournait = enMarche.exchange(false);
   if (fil.joinable())
      fil.join();
   {
      std::lock_guard<std::mutex> v(verrouConsole);
      octetsConsole.clear();
   }
   bool publiait = false;
   {
      std::lock_guard<std::mutex> v(verrouImage);
      publiait = !image.empty();
      image.clear();
      tailleImage = {};
   }
   dmdTrouve = false;
   if (tournait && publiait)
      msgApi->BroadcastMsg(endpointId, sourcesChangeesId, nullptr);
}

void demarrer(const std::string& rom)
{
   VPXTableInfo table {};
   if (vpxApi)
      vpxApi->GetTableInfo(&table);
   const fs::path fichierTable = chemin(table.path);
   const std::wstring nom(rom.begin(), rom.end()); // noms de ROM : ASCII
   const pac::Colorisation c = pac::chercher(fichierTable.parent_path(), nom, chemin(dossierPac_Val));
   if (!c.autre.empty())
   {
      LPI_LOGI("PAC colorization not used for %s: %s comes first", rom.c_str(), utf8(c.autre).c_str());
      return;
   }
   if (c.base.empty())
      return;
   const std::string base = ansi(c.base);
   if (base.empty())
   {
      LPI_LOGE("PAC colorization of %s: pin2color cannot read this folder name (%s)", rom.c_str(), utf8(c.base).c_str());
      return;
   }
   EtatMachine etat {};
   etat.version = 1;
   msgApi->BroadcastMsg(endpointId, etatMachineId, &etat);
   LPI_LOGI("PAC colorization of %s: %s", rom.c_str(), utf8(c.base / nom / pac::FICHIER_PAC).c_str());
   std::promise<std::string> pret;
   std::future<std::string> attente = pret.get_future();
   enMarche = true;
   fil = std::thread(coloriser, base, rom, etat.hardwareGen, std::move(pret));
   const std::string erreur = attente.get();
   if (!erreur.empty())
   {
      LPI_LOGE("PAC colorization of %s failed: %s", rom.c_str(), erreur.c_str());
      arreter();
      return;
   }
   chercherDmd(0, nullptr, nullptr);
}

void MSGPIAPI controleursChanges(const unsigned int, void*, void*)
{
   GetControllersMsg msg {};
   msgApi->BroadcastMsg(endpointId, getControleursId, &msg);
   std::vector<ControllerDef> controleurs(msg.count);
   if (msg.count)
   {
      msg = {};
      msg.maxEntryCount = static_cast<unsigned int>(controleurs.size());
      msg.entries = controleurs.data();
      msgApi->BroadcastMsg(endpointId, getControleursId, &msg);
      if (msg.count < controleurs.size())
         controleurs.resize(msg.count);
   }
   std::string rom;
   const size_t n = std::strlen(PINMAME_PREFIXE);
   for (const ControllerDef& c : controleurs)
      if (c.gameId && std::strncmp(c.gameId, PINMAME_PREFIXE, n) == 0 && c.gameId[n])
      {
         rom = c.gameId + n;
         break;
      }
   if (rom == romCourante)
      return;
   arreter();
   romCourante = rom;
   if (!rom.empty() && rom.find_first_of("\\/:") == std::string::npos)
      demarrer(rom);
}

} // namespace

MSGPI_EXPORT void MSGPIAPI CyberPinballPacPluginLoad(const uint32_t sessionId, const MsgPluginAPI* api)
{
   msgApi = api;
   endpointId = sessionId;
   LPISetup(endpointId, msgApi);
   msgApi->RegisterSetting(endpointId, &dossierPac);
   msgApi->BroadcastMsg(endpointId, getVpxApiId = msgApi->GetMsgID(VPXPI_NAMESPACE, VPXPI_MSG_GET_API), &vpxApi);
   msgApi->SubscribeMsg(endpointId, sourcesChangeesId = msgApi->GetMsgID(CTLPI_NAMESPACE, CTLPI_DISPLAY_ON_SRC_CHG_MSG), chercherDmd, nullptr);
   msgApi->SubscribeMsg(endpointId, getSourcesId = msgApi->GetMsgID(CTLPI_NAMESPACE, CTLPI_DISPLAY_GET_SRC_MSG), donnerSources, nullptr);
   msgApi->SubscribeMsg(endpointId, consoleId = msgApi->GetMsgID(PINMAME_ESPACE, PINMAME_CONSOLE), recevoirConsole, nullptr);
   etatMachineId = msgApi->GetMsgID(PINMAME_ESPACE, PINMAME_ETAT);
   getControleursId = msgApi->GetMsgID(CTLPI_NAMESPACE, CTLPI_CONTROLLERS_GET_MSG);
   msgApi->SubscribeMsg(endpointId, controleursChangesId = msgApi->GetMsgID(CTLPI_NAMESPACE, CTLPI_CONTROLLERS_ON_CHG_MSG), controleursChanges, nullptr);
   controleursChanges(controleursChangesId, nullptr, nullptr);
}

MSGPI_EXPORT void MSGPIAPI CyberPinballPacPluginUnload()
{
   arreter();
   romCourante.clear();
   msgApi->UnsubscribeMsg(getSourcesId, donnerSources, nullptr);
   msgApi->UnsubscribeMsg(sourcesChangeesId, chercherDmd, nullptr);
   msgApi->UnsubscribeMsg(consoleId, recevoirConsole, nullptr);
   msgApi->UnsubscribeMsg(controleursChangesId, controleursChanges, nullptr);
   for (const unsigned int id : { getVpxApiId, controleursChangesId, getControleursId, sourcesChangeesId, getSourcesId, consoleId, etatMachineId })
      msgApi->ReleaseMsgID(id);
   msgApi->FlushPendingCallbacks(endpointId);
   vpxApi = nullptr;
   msgApi = nullptr;
}
