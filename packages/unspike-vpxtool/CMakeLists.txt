cmake_minimum_required(VERSION 3.20)
project(unspike-vpxtool CXX)

# unspike-vpxtool : la préparation des tables d'UnSpike sans sa fenêtre (patch, verify, script), compilée
# des sources de sa version 1.1.0 (vendor\, licence MIT). Ni dynarmic ni le moteur : rien ne s'exécute ici.

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(SRC ${CMAKE_CURRENT_SOURCE_DIR}/vendor)

# Les données d'UnSpike sont compilées dans l'outil, comme chez lui.
function(s2_embed src var header)
    set_property(DIRECTORY APPEND PROPERTY CMAKE_CONFIGURE_DEPENDS ${SRC}/${src})
    file(READ ${SRC}/${src} hex HEX)
    string(REGEX REPLACE "([0-9a-f][0-9a-f])" "0x\\1," hex "${hex}")
    file(WRITE ${CMAKE_BINARY_DIR}/generated/${header}
         "#pragma once\nstatic const unsigned char ${var}[] = {${hex}};\n")
endfunction()
s2_embed(compat/roms.ini kCompatIni compat_ini.h)
s2_embed(compat/wizard.ini kWizardIni wizard_ini.h)
file(GLOB S2_VPX_MAPS RELATIVE ${SRC} ${SRC}/compat/vpx/*.json)
set(S2_MAPS_EMBED "#pragma once\n")
foreach(m ${S2_VPX_MAPS})
    get_filename_component(stem ${m} NAME)
    string(REGEX REPLACE "\\..*$" "" stem ${stem})
    s2_embed(${m} kMap_${stem} map_${stem}.h)
    string(APPEND S2_MAPS_EMBED "#include \"map_${stem}.h\"\n")
endforeach()
file(WRITE ${CMAKE_BINARY_DIR}/generated/maps_embed.h "${S2_MAPS_EMBED}")
s2_embed(compat/vpx/UnSpike.vbs kUnSpikeVbs unspike_vbs.h)
s2_embed(compat/vpx/revisions.ini kRevisionsIni revisions_ini.h)

add_executable(unspike-vpxtool
    vendor/src/vpx/vpxtool.cpp vendor/src/vpx/vpxfile.cpp vendor/src/vpx/inflate.cpp vendor/src/vpx/patch_table.cpp
    vendor/src/vpx/patch_shadow.cpp vendor/src/vpx/patch_godzilla.cpp vendor/src/vpx/patch_beatles.cpp
    vendor/src/vpx/patch_metallica.cpp vendor/src/vpx/patch_turtles.cpp)
target_include_directories(unspike-vpxtool PRIVATE vendor/src ${CMAKE_BINARY_DIR}/generated)
target_link_libraries(unspike-vpxtool PRIVATE ole32)
if(MSVC)
    target_compile_options(unspike-vpxtool PRIVATE /W3 /EHsc /permissive- /utf-8)
    target_compile_definitions(unspike-vpxtool PRIVATE NOMINMAX UNICODE _UNICODE _CRT_SECURE_NO_WARNINGS)
    # Aucune bibliothèque Visual C++ à installer chez le joueur.
    set_property(TARGET unspike-vpxtool PROPERTY MSVC_RUNTIME_LIBRARY "MultiThreaded")
endif()
