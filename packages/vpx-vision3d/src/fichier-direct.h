// license:GPLv3+
//
// Réglages changés pendant la partie : Cyber Pinball les écrit dans un fichier dont VPX reçoit le chemin par une variable
// d'environnement, et le plugin le relit. « <fichier>.pret », écrit par le plugin à son chargement, dit à l'application
// que ce VPX l'écoute. Commun au son (son-direct.cpp) et au score sur le PuP-Pack (pup-dmd.cpp).

#pragma once

#define WIN32_LEAN_AND_MEAN
#include <windows.h>

#include <cstdio>
#include <string>

namespace cyberpinball::direct
{

/** Temps minimal entre deux lectures du fichier. */
constexpr ULONGLONG RELECTURE_MS = 100;

/** Une variable d'environnement de VPX, vide si elle manque (en wchar_t : un chemin peut avoir des accents). */
inline std::wstring variable(const wchar_t* nom)
{
   const DWORD n = GetEnvironmentVariableW(nom, nullptr, 0);
   if (n == 0)
      return {};
   std::wstring valeur(n, L'\0');
   const DWORD ecrit = GetEnvironmentVariableW(nom, valeur.data(), n);
   valeur.resize(ecrit < n ? ecrit : 0);
   return valeur;
}

/** Le contenu du fichier de réglage, sans gêner son remplacement par l'application. */
inline std::string contenu(const std::wstring& fichier)
{
   const HANDLE h = CreateFileW(fichier.c_str(), GENERIC_READ, FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE, nullptr, OPEN_EXISTING, FILE_ATTRIBUTE_NORMAL, nullptr);
   if (h == INVALID_HANDLE_VALUE)
      return {};
   char tampon[256];
   DWORD n = 0;
   const BOOL ok = ReadFile(h, tampon, sizeof(tampon) - 1, &n, nullptr);
   CloseHandle(h);
   return ok ? std::string(tampon, n) : std::string {};
}

/** La marque « <fichier>.pret » : « pid <pid de VPX> », puis `suite` (des lignes entières). */
inline void direPret(const std::wstring& fichier, const std::string& suite)
{
   const std::wstring marque = fichier + L".pret";
   FILE* f = nullptr;
   if (_wfopen_s(&f, marque.c_str(), L"wb") != 0 || !f)
      return;
   std::fprintf(f, "pid %lu\n%s", GetCurrentProcessId(), suite.c_str());
   std::fclose(f);
}

} // namespace cyberpinball::direct
