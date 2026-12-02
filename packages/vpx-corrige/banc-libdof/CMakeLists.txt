# Banc de la libdof corrigée : trois de ses fichiers, tels que les correctifs les laissent (scripts/vpx-corrige.mjs).
cmake_minimum_required(VERSION 3.20)
project(banc_libdof CXX)
set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

if(NOT LIBDOF_SRC)
  message(FATAL_ERROR "LIBDOF_SRC : le dossier des sources de libdof corrigées")
endif()

add_executable(banc-libdof
  banc.cpp
  ${LIBDOF_SRC}/src/pinballsupport/AlarmHandler.cpp
  ${LIBDOF_SRC}/src/Logger.cpp
  ${LIBDOF_SRC}/src/Config.cpp
)
target_include_directories(banc-libdof PRIVATE ${LIBDOF_SRC}/src ${LIBDOF_SRC}/include)
if(MSVC)
  target_compile_options(banc-libdof PRIVATE /utf-8)
endif()
