// Cyber Pup : en-tête minimal qui remplace core/stdafx.h de VPX pour compiler DynamicScript.cpp (pont IDispatch des
// classes de plugin) et MsgPluginManager.cpp (bus des plugins) hors de VPX. Les sources de VPX restent dans l'arbre
// de construction de VPX corrigé : rien n'est copié dans le dépôt.
#pragma once

#define WIN32_LEAN_AND_MEAN
#ifndef NOMINMAX
#define NOMINMAX
#endif
#include <windows.h>
#include <oleauto.h>
#include <string>
#include <vector>
#include <sstream>
#include <algorithm>
#include <cassert>
#include <plog/Log.h>

using std::string;
using std::wstring;
using namespace std::string_literals;
using namespace std::string_view_literals;
#define USES_CONVERSION
inline void ShowError(const char* const sz) { PLOGE << sz; }
inline void ShowError(const string& sz) { ShowError(sz.c_str()); }

inline string MakeString(const WCHAR* const wz, const UINT codepage = CP_ACP)
{
   if (!wz) return {};
   const int n = WideCharToMultiByte(codepage, 0, wz, -1, nullptr, 0, nullptr, nullptr);
   string s(n > 0 ? n - 1 : 0, '\0');
   if (n > 1) WideCharToMultiByte(codepage, 0, wz, -1, s.data(), n, nullptr, nullptr);
   return s;
}
inline string lowerCase(string s)
{
   std::transform(s.begin(), s.end(), s.begin(), [](unsigned char c) { return static_cast<char>(::tolower(c)); });
   return s;
}
