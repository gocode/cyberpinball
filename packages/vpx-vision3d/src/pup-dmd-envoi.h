// license:GPLv3+
//
// Envoi des images de l'écran DMD d'un PuP-Pack au dmdserver (plugin « CyberPinballDmd », pup-dmd.cpp).
//
// Protocole DMDStream de libdmdutil, comme app/src/dmd-server.ts et packages/core/src/dmdserver.ts : un en-tête de 25
// octets sans remplissage (« DMDStream », version 1, mode RGB24 = 2, largeur, hauteur, buffered, disconnectOthers,
// longueur ; nombres dans l'ordre du réseau), puis largeur × hauteur × 3 octets RVB. Le champ disconnectOthers vaut
// ici 2 : « superposition PUP » (packages/dmdserver/src/arbitrage.h). Le serveur ne garde l'afficheur à ce client que
// tant qu'il envoie des images, et le rend à la table environ une seconde après la dernière.
//
// L'envoi se fait dans un fil à part : le fil des images de VPX ne fait que poser la dernière image (pousser) ; la
// connexion (relancée une fois par seconde si le serveur manque), l'écriture et les attentes sont dans l'autre fil.
// Une image identique à la précédente n'est renvoyée qu'au bout de 250 ms (le serveur doit la sentir vivante), une
// nouvelle au plus tous les 33 ms (30 images par seconde).

#pragma once

#define WIN32_LEAN_AND_MEAN
#include <winsock2.h>
#include <ws2tcpip.h>

#include <atomic>
#include <chrono>
#include <condition_variable>
#include <cstdint>
#include <cstring>
#include <mutex>
#include <thread>
#include <vector>

namespace cyberpinball::pupdmd
{

#pragma pack(push, 1)
struct EnteteDmdStream
{
   char entete[10];
   uint8_t version;
   uint32_t mode;
   uint16_t largeur;
   uint16_t hauteur;
   uint8_t buffered;
   uint8_t disconnectOthers;
   uint32_t longueur;
};
#pragma pack(pop)
static_assert(sizeof(EnteteDmdStream) == 25, "en-tête DMDStream : 25 octets");

/** Valeur de disconnectOthers qui désigne un client « superposition PUP » (arbitrage du serveur). */
constexpr uint8_t CLIENT_SUPERPOSITION = 2;

/** L'en-tête d'une image RVB24 de superposition. */
inline EnteteDmdStream enteteSuperposition(int largeur, int hauteur)
{
   EnteteDmdStream e {};
   std::memcpy(e.entete, "DMDStream", 9);
   e.version = 1;
   e.mode = htonl(2); // DMD::Mode::RGB24
   e.largeur = htons(static_cast<u_short>(largeur));
   e.hauteur = htons(static_cast<u_short>(hauteur));
   e.buffered = 0;
   e.disconnectOthers = CLIENT_SUPERPOSITION;
   e.longueur = htonl(static_cast<u_long>(largeur * hauteur * 3));
   return e;
}

class Envoi
{
public:
   ~Envoi() { arreter(); }

   void demarrer(int port)
   {
      arreter();
      m_port = port;
      m_actif = true;
      m_fil = std::thread([this]() { boucle(); });
   }

   /** Ferme la connexion et attend la fin du fil (fin de partie, déchargement). */
   void arreter()
   {
      {
         std::lock_guard<std::mutex> verrou(m_mutex);
         m_actif = false;
      }
      m_cond.notify_all();
      if (m_fil.joinable())
         m_fil.join();
      m_nouvelle = false;
   }

   /** La dernière image du rastériseur (copiée) ; la précédente, pas encore envoyée, est perdue. */
   void pousser(const std::vector<uint8_t>& rvb, int largeur, int hauteur)
   {
      {
         std::lock_guard<std::mutex> verrou(m_mutex);
         if (!m_actif)
            return;
         m_image = rvb;
         m_l = largeur;
         m_h = hauteur;
         m_nouvelle = true;
      }
      m_cond.notify_one();
   }

   int envoyees() const { return m_envoyees.load(); }
   int connexions() const { return m_connexions.load(); }
   bool connecte() const { return m_connecte.load(); }

private:
   static double maintenant() { return std::chrono::duration<double>(std::chrono::steady_clock::now().time_since_epoch()).count(); }

   SOCKET ouvrir()
   {
      SOCKET s = socket(AF_INET, SOCK_STREAM, IPPROTO_TCP);
      if (s == INVALID_SOCKET)
         return s;
      sockaddr_in a {};
      a.sin_family = AF_INET;
      a.sin_port = htons(static_cast<u_short>(m_port));
      inet_pton(AF_INET, "127.0.0.1", &a.sin_addr);
      BOOL sansDelai = TRUE;
      setsockopt(s, IPPROTO_TCP, TCP_NODELAY, reinterpret_cast<const char*>(&sansDelai), sizeof(sansDelai));
      const DWORD delai = 300;
      setsockopt(s, SOL_SOCKET, SO_SNDTIMEO, reinterpret_cast<const char*>(&delai), sizeof(delai));
      if (connect(s, reinterpret_cast<sockaddr*>(&a), sizeof(a)) != 0)
      {
         closesocket(s);
         return INVALID_SOCKET;
      }
      return s;
   }

   static bool ecrire(SOCKET s, const void* donnees, int n)
   {
      const char* p = static_cast<const char*>(donnees);
      while (n > 0)
      {
         const int k = send(s, p, n, 0);
         if (k <= 0)
            return false;
         p += k;
         n -= k;
      }
      return true;
   }

   void boucle()
   {
      WSADATA wsa;
      if (WSAStartup(MAKEWORD(2, 2), &wsa) != 0)
         return;
      SOCKET s = INVALID_SOCKET;
      double tentativeA = -10.0, envoyeeA = -10.0;
      std::vector<uint8_t> derniere;
      int dl = 0, dh = 0;
      for (;;)
      {
         std::vector<uint8_t> image;
         int l = 0, h = 0;
         {
            std::unique_lock<std::mutex> verrou(m_mutex);
            m_cond.wait_for(verrou, std::chrono::milliseconds(50), [this]() { return !m_actif || m_nouvelle; });
            if (!m_actif)
               break;
            if (!m_nouvelle)
               continue;
            image.swap(m_image);
            l = m_l;
            h = m_h;
            m_nouvelle = false;
         }
         const double t = maintenant();
         const bool pareille = l == dl && h == dh && image == derniere;
         if (t - envoyeeA < (pareille ? 0.25 : 0.033))
            continue;
         if (s == INVALID_SOCKET)
         {
            if (t - tentativeA < 1.0)
               continue;
            tentativeA = t;
            s = ouvrir();
            if (s == INVALID_SOCKET)
               continue;
            m_connexions++;
            m_connecte = true;
         }
         const EnteteDmdStream e = enteteSuperposition(l, h);
         if (!ecrire(s, &e, sizeof(e)) || !ecrire(s, image.data(), static_cast<int>(image.size())))
         {
            closesocket(s);
            s = INVALID_SOCKET;
            m_connecte = false;
            continue;
         }
         envoyeeA = t;
         m_envoyees++;
         derniere = std::move(image);
         dl = l;
         dh = h;
      }
      if (s != INVALID_SOCKET)
         closesocket(s);
      m_connecte = false;
      WSACleanup();
   }

   std::mutex m_mutex;
   std::condition_variable m_cond;
   std::thread m_fil;
   bool m_actif = false;
   bool m_nouvelle = false;
   std::vector<uint8_t> m_image;
   int m_l = 0, m_h = 0;
   int m_port = 6789;
   std::atomic<int> m_envoyees { 0 };
   std::atomic<int> m_connexions { 0 };
   std::atomic<bool> m_connecte { false };
};

} // namespace cyberpinball::pupdmd
