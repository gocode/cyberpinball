// license:GPLv3+
//
// L'écran DMD d'un PuP-Pack sur le DMD réel (bêta) : interface de pup-dmd.cpp pour le plugin « CyberPinballDmd »
// (dmd-suivi.cpp), qui ne fait que l'appeler.

#pragma once

#include <cstdint>

#include "MsgPlugin.h"
#include "VPXPlugin.h"

namespace cyberpinball::pupdmd
{

struct Contexte
{
   const MsgPluginAPI* msg = nullptr;
   uint32_t endpoint = 0;
   /** L'API de VPX (lue à chaque appel : elle est connue après le chargement). */
   VPXPluginAPI* const* vpx = nullptr;
   /** Journal du plugin (une ligne par appel), ou nullptr. */
   void (*journal)(const char* ligne) = nullptr;
};

/** Chargement du plugin : réglages [Plugin.CyberPinballDmd] PupDmd* et identifiant des messages. */
void charger(const Contexte& contexte);
void decharger();

/** Début et fin d'une partie (OnGameStart, OnGameEnd) : la fin coupe l'envoi au dmdserver. */
void debutPartie();
void finPartie();

/** Une fois par image de VPX, sur son fil principal (OnPrepareFrame) : le rendu sans fenêtre ScoreView. */
void imagePrete(double t);

/** Répond à GetAuxRenderer : le rendu qui fait dessiner PUP pour la fenêtre ScoreView et en copie l'image. */
void rendreAnnexe(GetAncillaryRendererMsg* msg);

/** Réglage PupDmd = 1. */
bool actif();

/** Le score de la table est dessiné par-dessus le pack (variable d'environnement CYBERPINBALL_PUP_SCORE, pup-score-geom.h). */
bool scoreActif();

} // namespace cyberpinball::pupdmd
