// license:GPLv3+
//
// Fausse Kinect20.dll pour les essais de la Vision 3D sans capteur (CYBERPINBALL_KINECT2_DLL) :
// GetDefaultKinectSensor et les interfaces COM du SDK 2.0, méthodes au même rang que dans Kinect.h
// (les rangs jamais appelés restent vides : un rang faux plante l'essai). Un corps suivi, tête à
// 1,2 m dans l'axe ; après 40 images, la tête passe 10 cm vers la droite du joueur.
//
// Comme le vrai capteur : une image pas relâchée bloque les suivantes.
//   KINECT2_FACTICE_MUET      aucune image (capteur débranché, port USB 2)
//   KINECT_FACTICE_REPERAGE   images sans corps avant que la tête soit repérée
// FacticeObjets() : objets rendus et pas encore relâchés (fuites à l'arrêt).

#include <windows.h>

#include <cstdint>
#include <cstdlib>
#include <cstring>

#define KINECT_EXPORT extern "C" __declspec(dllexport)

namespace {

constexpr int32_t KO = static_cast<int32_t>(0x80004005);
constexpr int32_t EN_ATTENTE = static_cast<int32_t>(0x8000000A); // E_PENDING

struct Vector4 { float x, y, z, w; };
struct Joint { int32_t type; float x, y, z; int32_t etat; };
static_assert(sizeof(Joint) == 20, "Joint : 20 octets");

struct Objet
{
   void* const* table;
   int32_t refs;
};

int32_t objets = 0;
uint32_t images = 0;
bool ouvert = false;

uint32_t __stdcall Relacher(Objet* o)
{
   if (o->refs <= 0)
      return 0;
   --objets;
   return static_cast<uint32_t>(--o->refs);
}

void Rendre(Objet* o, void** sortie)
{
   ++o->refs;
   ++objets;
   *sortie = o;
}

int32_t __stdcall Corps_GetJoints(Objet*, uint32_t capacite, Joint* joints)
{
   if (capacite != 25)
      return KO;
   std::memset(joints, 0, sizeof(Joint) * capacite);
   const char* reperage = std::getenv("KINECT_FACTICE_REPERAGE");
   const uint32_t vues = images - (reperage ? std::strtoul(reperage, nullptr, 10) : 0);
   joints[3] = { 3, vues > 40 ? 0.10f : 0.f, 0.f, 1.2f, 2 }; // JointType_Head, suivie
   return 0;
}

int32_t __stdcall CorpsSuivi_IsTracked(Objet*, uint8_t* suivi)
{
   const char* reperage = std::getenv("KINECT_FACTICE_REPERAGE");
   *suivi = images > (reperage ? std::strtoul(reperage, nullptr, 10) : 0) ? 1 : 0;
   return 0;
}
int32_t __stdcall CorpsVide_IsTracked(Objet*, uint8_t* suivi) { *suivi = 0; return 0; }

void* const tableCorpsSuivi[16] = { nullptr, nullptr, (void*)&Relacher, (void*)&Corps_GetJoints, nullptr, nullptr, nullptr, nullptr, nullptr, nullptr, nullptr, nullptr, nullptr, nullptr, nullptr, (void*)&CorpsSuivi_IsTracked };
void* const tableCorpsVide[16] = { nullptr, nullptr, (void*)&Relacher, nullptr, nullptr, nullptr, nullptr, nullptr, nullptr, nullptr, nullptr, nullptr, nullptr, nullptr, nullptr, (void*)&CorpsVide_IsTracked };

Objet corps[6] = { { tableCorpsVide, 0 }, { tableCorpsVide, 0 }, { tableCorpsSuivi, 0 }, { tableCorpsVide, 0 }, { tableCorpsVide, 0 }, { tableCorpsVide, 0 } };

int32_t __stdcall Image_CorpsRafraichis(Objet*, uint32_t capacite, Objet** sortie)
{
   if (capacite != 6)
      return KO;
   // Les places vides sont créées ; les autres, rafraîchies sans nouvelle référence.
   for (uint32_t i = 0; i < capacite; i++)
      if (!sortie[i])
         Rendre(&corps[i], reinterpret_cast<void**>(&sortie[i]));
      else if (sortie[i] != &corps[i])
         return KO;
   return 0;
}
int32_t __stdcall Image_Sol(Objet*, Vector4* sol) { *sol = { 0.f, 1.f, 0.f, 1.1f }; return 0; }

void* const tableImage[5] = { nullptr, nullptr, (void*)&Relacher, (void*)&Image_CorpsRafraichis, (void*)&Image_Sol };
Objet image = { tableImage, 0 };

int32_t __stdcall Lecteur_Derniere(Objet*, void** sortie)
{
   static DWORD derniere = 0;
   const DWORD maintenant = GetTickCount();
   if (!ouvert || std::getenv("KINECT2_FACTICE_MUET") || image.refs > 0 || maintenant - derniere < 10)
      return EN_ATTENTE;
   derniere = maintenant;
   ++images;
   Rendre(&image, sortie);
   return 0;
}

void* const tableLecteur[7] = { nullptr, nullptr, (void*)&Relacher, nullptr, nullptr, nullptr, (void*)&Lecteur_Derniere };
Objet lecteur = { tableLecteur, 0 };

int32_t __stdcall Source_Lecteur(Objet*, void** sortie) { Rendre(&lecteur, sortie); return 0; }
void* const tableSource[9] = { nullptr, nullptr, (void*)&Relacher, nullptr, nullptr, nullptr, nullptr, nullptr, (void*)&Source_Lecteur };
Objet source = { tableSource, 0 };

int32_t __stdcall Capteur_Ouvrir(Objet*) { ouvert = true; images = 0; return 0; }
int32_t __stdcall Capteur_Fermer(Objet*) { ouvert = false; return 0; }
int32_t __stdcall Capteur_Source(Objet*, void** sortie) { Rendre(&source, sortie); return 0; }
void* const tableCapteur[13] = { nullptr, nullptr, (void*)&Relacher, nullptr, nullptr, nullptr, (void*)&Capteur_Ouvrir, (void*)&Capteur_Fermer, nullptr, nullptr, nullptr, nullptr, (void*)&Capteur_Source };
Objet capteur = { tableCapteur, 0 };

}

KINECT_EXPORT int32_t __stdcall GetDefaultKinectSensor(void** sortie)
{
   Rendre(&capteur, sortie);
   return 0;
}
KINECT_EXPORT int32_t __stdcall FacticeObjets() { return objets; }
KINECT_EXPORT int32_t __stdcall FacticeOuvert() { return ouvert ? 1 : 0; }
