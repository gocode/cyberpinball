# Mandataire de fmod pour Future Pinball (src/fmod_proxy.cpp) : musique au fronton, bruits mécaniques au plateau.
# Construit par scripts/fp-son.mjs (npm run fp-son, et la fabrication de l'application) :
#   cmake -S packages/fp-son -B build/fp-son -A Win32 && cmake --build build/fp-son --config Release
# Future Pinball est un exécutable 32 bits : le mandataire l'est aussi. Exécution C++ liée en statique (/MT) :
# rien à installer sur la borne.
cmake_minimum_required(VERSION 3.20)
project(cyberpinball_fp_son LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_MSVC_RUNTIME_LIBRARY "MultiThreaded$<$<CONFIG:Debug>:Debug>")

add_library(fmod_proxy SHARED src/fmod_proxy.cpp)
set_target_properties(fmod_proxy PROPERTIES OUTPUT_NAME fmod)
target_compile_options(fmod_proxy PRIVATE /W4 /utf-8 /permissive-)
target_compile_definitions(fmod_proxy PRIVATE _CRT_SECURE_NO_WARNINGS)

# Banc (scripts/banc-fp-son.test.mjs) : un faux fmod qui écrit ses appels dans des fichiers, et le programme qui rejoue
# ce que Future Pinball fait. Aucune carte son, aucune fenêtre.
add_library(fmod_factice SHARED test/fmod_factice.cpp)
set_target_properties(fmod_factice PROPERTIES OUTPUT_NAME fmod-factice)
target_compile_options(fmod_factice PRIVATE /W4 /utf-8 /permissive-)
target_compile_definitions(fmod_factice PRIVATE _CRT_SECURE_NO_WARNINGS)
add_executable(banc-fp-son test/banc.cpp)
target_compile_options(banc-fp-son PRIVATE /W4 /utf-8 /permissive-)
target_compile_definitions(banc-fp-son PRIVATE _CRT_SECURE_NO_WARNINGS)
