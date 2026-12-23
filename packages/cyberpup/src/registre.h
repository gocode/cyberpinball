// Cyber Pup : le nom de l'objet que la table demande. CreateObject("PinUpPlayer.PinDisplay") lit le CLSID de ce nom dans
// le registre, puis active cette classe. Le temps de la partie, le nom est écrit dans HKCU\Software\Classes (qui passe
// avant HKLM, et que les vues 32 et 64 bits partagent pour les noms) vers un CLSID propre à Cyber Pup, inscrit nulle part
// et servi seulement par la classe déclarée en cours d'exécution (CoRegisterClassObject). Une marque (valeur CyberPup =
// numéro du processus) le signe ; il est retiré à la fin. Un reste d'une partie interrompue (marque d'un processus qui ne
// tourne plus) est retiré par --reparer, et au démarrage suivant. Jamais rien sous HKLM, jamais de serveur inscrit
// (LocalServer32) : hors partie, le nom redevient celui de PinUP Player, ou n'existe plus.
//
// Pourquoi pas le CLSID de PinUP Player : Future Pinball est en 32 bits, et quand PinUP Player est inscrit en 32 bits
// (HKCR\WOW6432Node\CLSID\{88919FAC…}\LocalServer32), Windows active pour un client 32 bits le serveur inscrit, pas la
// classe déclarée par Cyber Pup (64 bits) : la table recevait PinUP 1.5 et sa boîte « version incorrecte » (essai sur
// une borne, 22/12/2026). Un client 64 bits, lui, recevait bien Cyber Pup.
#pragma once

#include <windows.h>
#include <string>

namespace cyberpup
{

inline const wchar_t* kProgId = L"PinUpPlayer.PinDisplay";
inline const wchar_t* kProgIdKey = L"Software\\Classes\\PinUpPlayer.PinDisplay";
// Le CLSID de PinUP Player : aussi déclaré, pour un client qui le demanderait directement quand PinUP n'est pas installé.
inline const CLSID kPinUpClsid = { 0x88919FAC, 0x00B2, 0x4AA8, { 0xB1, 0xC7, 0x52, 0xAD, 0x65, 0xC4, 0x76, 0xD3 } };
// Le CLSID propre à Cyber Pup, vers lequel le nom pointe pendant la partie.
inline const wchar_t* kClsidText = L"{E3B3786D-0527-46D5-9669-8D09D14EB718}";
inline const CLSID kClsid = { 0xE3B3786D, 0x0527, 0x46D5, { 0x96, 0x69, 0x8D, 0x09, 0xD1, 0x4E, 0xB7, 0x18 } };

enum class ProgIdState
{
   Written,     // nom écrit par Cyber Pup pour cette partie (aucun PinUP Player connu)
   Masked,      // nom écrit par Cyber Pup par-dessus celui de PinUP Player installé, pour cette partie
   Foreign,     // un nom posé par quelqu'un d'autre dans HKCU : laissé tel quel, la table n'aura pas Cyber Pup
   Failed,      // impossible de l'écrire
};

inline bool OurProgId(ProgIdState s) { return s == ProgIdState::Written || s == ProgIdState::Masked; }

// Numéro du processus noté dans la marque, 0 sans marque.
inline DWORD MarkerPid()
{
   DWORD pid = 0, size = sizeof(pid);
   if (RegGetValueW(HKEY_CURRENT_USER, kProgIdKey, L"CyberPup", RRF_RT_REG_DWORD, nullptr, &pid, &size) != ERROR_SUCCESS)
      return 0;
   return pid;
}

inline bool UserKeyExists()
{
   HKEY key = nullptr;
   if (RegOpenKeyExW(HKEY_CURRENT_USER, kProgIdKey, 0, KEY_READ, &key) != ERROR_SUCCESS)
      return false;
   RegCloseKey(key);
   return true;
}

inline bool ProcessAlive(DWORD pid)
{
   HANDLE h = OpenProcess(SYNCHRONIZE, FALSE, pid);
   if (!h)
      return false;
   const bool alive = WaitForSingleObject(h, 0) == WAIT_TIMEOUT;
   CloseHandle(h);
   return alive;
}

// Retire le nom s'il porte la marque de Cyber Pup (et seulement alors) ; keepPid : processus encore vivant à garder.
inline bool RemoveOurProgId(DWORD keepPid = 0)
{
   const DWORD pid = MarkerPid();
   if (pid == 0)
      return false;
   if (pid != keepPid && pid != GetCurrentProcessId() && ProcessAlive(pid))
      return false; // un autre Cyber Pup tourne
   return RegDeleteTreeW(HKEY_CURRENT_USER, kProgIdKey) == ERROR_SUCCESS;
}

inline ProgIdState EnsureProgId()
{
   // Reste d'une partie interrompue : il est à nous, on le reprend.
   if (MarkerPid() != 0 && !ProcessAlive(MarkerPid()))
      RemoveOurProgId();
   if (MarkerPid() == 0 && UserKeyExists())
      return ProgIdState::Foreign;
   // Le nom tel que la machine le connaît sans nous (HKLM) : PinUP Player installé ou non.
   bool installed = false;
   if (MarkerPid() == 0)
   {
      CLSID clsid;
      installed = SUCCEEDED(CLSIDFromProgID(kProgId, &clsid));
   }
   HKEY key = nullptr;
   if (RegCreateKeyExW(HKEY_CURRENT_USER, kProgIdKey, 0, nullptr, 0, KEY_SET_VALUE, nullptr, &key, nullptr) != ERROR_SUCCESS)
      return ProgIdState::Failed;
   const DWORD pid = GetCurrentProcessId();
   RegSetValueExW(key, L"CyberPup", 0, REG_DWORD, reinterpret_cast<const BYTE*>(&pid), sizeof(pid));
   RegCloseKey(key);
   const std::wstring sub = std::wstring(kProgIdKey) + L"\\CLSID";
   if (RegSetKeyValueW(HKEY_CURRENT_USER, sub.c_str(), nullptr, REG_SZ, kClsidText, static_cast<DWORD>((wcslen(kClsidText) + 1) * sizeof(wchar_t))) != ERROR_SUCCESS)
   {
      RemoveOurProgId();
      return ProgIdState::Failed;
   }
   // Contrôle : le nom mène bien à Cyber Pup (une politique qui ignorerait HKCU le ferait mentir).
   CLSID check;
   if (FAILED(CLSIDFromProgID(kProgId, &check)) || !IsEqualCLSID(check, kClsid))
   {
      RemoveOurProgId();
      return ProgIdState::Failed;
   }
   return installed ? ProgIdState::Masked : ProgIdState::Written;
}

inline const char* ProgIdStateName(ProgIdState s)
{
   switch (s)
   {
   case ProgIdState::Written: return "ecrit";
   case ProgIdState::Masked: return "masque-pinup";
   case ProgIdState::Foreign: return "cle-etrangere";
   default: return "echec";
   }
}

} // namespace cyberpup
