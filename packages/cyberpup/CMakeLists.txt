# Cyber Pup : lecteur des PuP-Packs de Future Pinball, sans PinUP Player (src/cyberpup.cpp).
# Sert d'hôte au plugin PuP de notre VPX corrigé, chargé tel quel depuis son dossier de plugins.
# Construction : node scripts/cyberpup.mjs (MSVC, Visual Studio 2022 Build Tools), contre les sources de VPX corrigé
# (VPX_SRC : vpxCorrigeSrcDir() de scripts/vpx-corrige.mjs) : le pont COM et le bus des plugins viennent de là.
cmake_minimum_required(VERSION 3.20)
project(cyberpup CXX)

if(NOT VPX_SRC)
  message(FATAL_ERROR "VPX_SRC : dossier des sources de VPX corrigé (node scripts/cyberpup.mjs le donne)")
endif()
if(NOT EXISTS "${VPX_SRC}/src/core/DynamicScript.cpp")
  message(FATAL_ERROR "VPX_SRC=${VPX_SRC} : src/core/DynamicScript.cpp introuvable")
endif()

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
# CRT partagé, comme le plugin : il libère des chaînes que l'hôte lui passe, et l'inverse.
set(CMAKE_MSVC_RUNTIME_LIBRARY "MultiThreadedDLL")

if(NOT CYBERPUP_VERSION)
  set(CYBERPUP_VERSION "0.0.0")
endif()

add_compile_options(/utf-8 /W3 /EHsc /Zi)
# Symboles gardés à côté de l'exe (jamais publiés) : un minidump de plantage se relit à la ligne près.
add_link_options(/DEBUG /OPT:REF /OPT:ICF /MAP)
add_compile_definitions(NOMINMAX _CRT_SECURE_NO_WARNINGS PLOG_CHAR_IS_UTF8 "CYBERPUP_VERSION=\"${CYBERPUP_VERSION}\"")

add_executable(cyberpup
  src/cyberpup.cpp
  "${VPX_SRC}/src/core/DynamicScript.cpp"
  "${VPX_SRC}/plugins/plugins/MsgPluginManager.cpp")
# shim avant les sources de VPX : son core/stdafx.h remplace celui de VPX.
target_include_directories(cyberpup PRIVATE
  shim
  "${VPX_SRC}/src"
  "${VPX_SRC}/plugins"
  "${VPX_SRC}/third-party/include")
target_compile_options(cyberpup PRIVATE "/FI${CMAKE_CURRENT_SOURCE_DIR}/shim/plog-chemin.h")
target_link_libraries(cyberpup PRIVATE ole32 oleaut32 user32 gdi32 winmm advapi32 dbghelp)
