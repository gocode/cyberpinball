// license:GPLv3+
//
// Le volume du PuP-Pack et de la ROM réglé en direct (packages/core/src/table-mix.ts) : interface de son-direct.cpp pour le
// plugin « CyberPinballDmd » (dmd-suivi.cpp), qui ne fait que l'appeler.

#pragma once

#include <cstdint>

#include "MsgPlugin.h"

namespace cyberpinball::sondirect
{

struct Contexte
{
   const MsgPluginAPI* msg = nullptr;
   uint32_t endpoint = 0;
   /** Journal du plugin (une ligne par appel), ou nullptr. */
   void (*journal)(const char* ligne) = nullptr;
};

/**
 * Chargement du plugin. À faire au chargement : VPX charge les plugins avant que son lecteur ne s'abonne aux sons,
 * et les abonnés sont appelés dans leur ordre d'abonnement ; le niveau changé ici est donc celui que VPX joue.
 * Sans la variable d'environnement CYBERPINBALL_SON_DIRECT (partie lancée hors de Cyber Pinball) : rien.
 */
void charger(const Contexte& contexte);
void decharger();

} // namespace cyberpinball::sondirect
