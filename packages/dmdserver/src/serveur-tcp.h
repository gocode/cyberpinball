// Serveur réseau de cyberpinball-dmdserver : reçoit les images du front-end et de VPX (DMDServer = 1) et
// les passe à libdmdutil.
//
// Remplace DMDUtil::DMDServer de la DLL de VPX 10.8.1-5436 (libdmdutil 3485e2e, src/DMDServer.cpp), inutilisable
// sous Windows : ses sockets sont non bloquants, et il compare l'erreur de sockpp (WSAGetLastError : 10035,
// WSAEWOULDBLOCK) à EWOULDBLOCK (140 dans errno.h de MSVC). D'où, relevé avec la vraie DLL :
//   - le fil d'acceptation, qui devait dormir 100 ms quand personne n'arrive, tourne à vide et écrit
//     « Error accepting connection » sans arrêt (plus de 100 000 lignes en quelques secondes, un cœur occupé) ;
//   - chaque client est déconnecté dès que rien n'est encore arrivé sur sa connexion : aucune image ne
//     passe, ni du front-end ni de VPX.
// Même protocole (en-tête DMDStream de 25 octets, Paths + Update pour les modes Data et SerumCommand, RGB16,
// RGB24 ; le client le plus récent a l'afficheur ; disconnectOthers ; écran noirci au départ du client
// courant sans image gardée), même appels à libdmdutil (QueueUpdate, UpdateRGB16Data, UpdateRGB24Data),
// mais sockets bloquants : chaque fil attend ses octets sans tourner.
//
// En plus (arbitrage.h) : la « superposition PUP » (disconnectOthers = 2 dans l'en-tête), l'écran DMD d'un
// PuP-Pack que le plugin CyberPinballDmd de VPX envoie, garde l'afficheur tant qu'elle envoie des images et le rend
// à la table environ une seconde après la dernière. La table n'envoie qu'aux changements : sa dernière image est
// gardée et rejouée à ce moment-là.

#pragma once

#define WIN32_LEAN_AND_MEAN
#include <winsock2.h>
#include <ws2tcpip.h>

#include <algorithm>
#include <atomic>
#include <chrono>
#include <condition_variable>
#include <cstdint>
#include <cstdio>
#include <cstring>
#include <memory>
#include <mutex>
#include <string>
#include <thread>
#include <vector>

#include "DMDUtil/DMD.h"
#include "arbitrage.h"

namespace serveur
{

constexpr int kMaxWidth = 256;  // DMDSERVER_MAX_WIDTH
constexpr int kMaxHeight = 64;  // DMDSERVER_MAX_HEIGHT
constexpr uint8_t kDisconnectOthers = 1;  // le client demande l'afficheur pour lui seul
constexpr uint8_t kSuperposition = 2;     // superposition PUP (arbitrage.h)

class TcpServer
{
 public:
  explicit TcpServer(DMDUtil::DMD* dmd) : m_dmd(dmd) {}
  ~TcpServer() { Stop(); }

  /** Écoute addr:port ; false (raison sur la sortie d'erreur) si l'adresse est invalide ou le port pris. */
  bool Start(const char* addr, int port)
  {
    WSADATA wsa;
    if (WSAStartup(MAKEWORD(2, 2), &wsa) != 0)
    {
      fprintf(stderr, "Serveur du DMD : Winsock indisponible.\n");
      return false;
    }
    m_wsa = true;
    addrinfo hints{};
    hints.ai_family = AF_INET;
    hints.ai_socktype = SOCK_STREAM;
    hints.ai_protocol = IPPROTO_TCP;
    addrinfo* found = nullptr;
    std::string service = std::to_string(port);
    if (getaddrinfo(addr && *addr ? addr : "127.0.0.1", service.c_str(), &hints, &found) != 0 || !found)
    {
      fprintf(stderr, "Serveur du DMD : adresse %s invalide.\n", addr ? addr : "");
      return false;
    }
    SOCKET s = socket(found->ai_family, found->ai_socktype, found->ai_protocol);
    BOOL exclusive = TRUE;
    if (s != INVALID_SOCKET) setsockopt(s, SOL_SOCKET, SO_EXCLUSIVEADDRUSE, reinterpret_cast<const char*>(&exclusive), sizeof(exclusive));
    bool ok = s != INVALID_SOCKET && bind(s, found->ai_addr, static_cast<int>(found->ai_addrlen)) == 0 && listen(s, SOMAXCONN) == 0;
    freeaddrinfo(found);
    if (!ok)
    {
      fprintf(stderr, "Serveur du DMD : ecoute impossible sur %s:%d (erreur %d).\n", addr ? addr : "", port, WSAGetLastError());
      if (s != INVALID_SOCKET) closesocket(s);
      return false;
    }
    m_listener = s;
    m_running = true;
    m_accept = std::thread([this]() { AcceptLoop(); });
    m_veille = std::thread([this]() { VeilleSuperposition(); });
    return true;
  }

  bool IsRunning() const { return m_running.load(); }

  /** Ferme l'écoute et toutes les connexions, puis attend la fin de leurs fils. */
  void Stop()
  {
    if (m_running.exchange(false))
    {
      closesocket(m_listener);
      m_listener = INVALID_SOCKET;
    }
    if (m_accept.joinable()) m_accept.join();
    if (m_veille.joinable()) m_veille.join();
    {
      std::unique_lock<std::mutex> lock(m_mutex);
      for (auto& c : m_clients) shutdown(c.second, SD_BOTH);
      m_done.wait(lock, [this]() { return m_threads == 0; });
    }
    if (m_wsa)
    {
      WSACleanup();
      m_wsa = false;
    }
  }

 private:
  void AcceptLoop()
  {
    uint32_t next = 0;
    while (m_running.load())
    {
      SOCKET client = accept(m_listener, nullptr, nullptr);
      if (client == INVALID_SOCKET)
      {
        if (!m_running.load()) break;
        std::this_thread::sleep_for(std::chrono::milliseconds(100));
        continue;
      }
      BOOL noDelay = TRUE;
      setsockopt(client, IPPROTO_TCP, TCP_NODELAY, reinterpret_cast<const char*>(&noDelay), sizeof(noDelay));
      uint32_t id = ++next;
      {
        std::lock_guard<std::mutex> lock(m_mutex);
        m_clients.emplace_back(id, client);
        m_arbitre.Arrive(id);  // le client le plus récent a l'afficheur (une superposition ne le garde pas)
        m_threads++;
      }
      std::thread([this, client, id]() { Client(client, id); }).detach();
    }
  }

  /** len octets, ou false (connexion fermée, erreur). */
  static bool ReadAll(SOCKET s, void* buffer, int len)
  {
    char* p = static_cast<char*>(buffer);
    while (len > 0)
    {
      int n = recv(s, p, len, 0);
      if (n <= 0) return false;
      p += n;
      len -= n;
    }
    return true;
  }

  static double Maintenant() { return std::chrono::duration<double>(std::chrono::steady_clock::now().time_since_epoch()).count(); }

  /** Dernière image de la table (rejouée quand la superposition rend l'afficheur). */
  struct ImageTable
  {
    enum class Genre { Aucune, Update, Rgb16, Rgb24 } genre = Genre::Aucune;
    bool buffered = false;
    uint16_t width = 0, height = 0;
    std::vector<uint8_t> pixels;
    std::shared_ptr<DMDUtil::DMD::Update> update;
    std::string rom;
  };

  /** Envoie une image RVB à libdmdutil ; un seul fil à la fois (le fil de veille rejoue pendant que les clients écrivent). */
  void AfficherRgb(bool rgb24, const uint8_t* pixels, uint16_t width, uint16_t height, bool buffered)
  {
    std::lock_guard<std::mutex> lock(m_afficheur);
    if (rgb24)
      m_dmd->UpdateRGB24Data(pixels, width, height, buffered);
    else
      m_dmd->UpdateRGB16Data(reinterpret_cast<const uint16_t*>(pixels), width, height, buffered);
  }

  /** La table retrouve l'afficheur : sa dernière image, ou un écran noir si elle n'en a pas envoyé. À appeler avec m_mutex. */
  void Rejouer()
  {
    ImageTable& image = m_derniere;
    switch (image.genre)
    {
      case ImageTable::Genre::Update:
      {
        std::lock_guard<std::mutex> lock(m_afficheur);
        m_dmd->SetRomName(image.rom.c_str());
        m_dmd->QueueUpdate(std::make_shared<DMDUtil::DMD::Update>(*image.update), image.buffered);
        break;
      }
      case ImageTable::Genre::Rgb16:
      case ImageTable::Genre::Rgb24:
        AfficherRgb(image.genre == ImageTable::Genre::Rgb24, image.pixels.data(), image.width, image.height, image.buffered);
        break;
      case ImageTable::Genre::Aucune:
      {
        std::vector<uint8_t> noir(128 * 32 * 3, 0);
        AfficherRgb(true, noir.data(), 128, 32, true);
        break;
      }
    }
  }

  /** Rend l'afficheur à la table quand la superposition PUP se tait. */
  void VeilleSuperposition()
  {
    while (m_running.load())
    {
      std::this_thread::sleep_for(std::chrono::milliseconds(50));
      std::lock_guard<std::mutex> lock(m_mutex);
      if (m_arbitre.Rendre(Maintenant()))
      {
        fprintf(stderr, "Serveur du DMD : la superposition PuP se tait, l'afficheur revient a la table.\n");
        fflush(stderr);
        Rejouer();
      }
    }
  }

  void Client(SOCKET s, uint32_t id)
  {
    fprintf(stderr, "Serveur du DMD : client %u connecte.\n", id);
    fflush(stderr);
    std::vector<uint8_t> buffer(std::max<size_t>(sizeof(DMDUtil::DMD::Update), kMaxWidth * kMaxHeight * 3));
    DMDUtil::DMD::StreamHeader header;
    bool buffered = false;
    bool blockedLogged = false;
    bool overlayLogged = false;
    while (m_running.load())
    {
      if (!ReadAll(s, &header, sizeof(header))) break;
      header.convertToHostByteOrder();
      if (strncmp(header.header, "DMDStream", sizeof(header.header)) != 0 || header.version != 1) continue;
      buffered = header.buffered == 1;
      const bool overlay = header.disconnectOthers == kSuperposition;
      Decision decision;
      bool current;
      {
        std::lock_guard<std::mutex> lock(m_mutex);
        decision = m_arbitre.Image(id, overlay, Maintenant());
        current = m_arbitre.Courant(id) || overlay;
        if (overlay && !overlayLogged)
        {
          overlayLogged = true;
          fprintf(stderr, "Serveur du DMD : client %u : superposition PuP (l'ecran DMD du pack garde l'afficheur).\n", id);
          fflush(stderr);
        }
      }
      if (decision != Decision::Ignorer && !overlay && header.disconnectOthers == kDisconnectOthers) DisconnectOthers(id);
      if (!current && !blockedLogged)
      {
        fprintf(stderr, "Serveur du DMD : client %u en attente, un client plus recent a l'afficheur.\n", id);
        fflush(stderr);
        blockedLogged = true;
      }
      if (current) blockedLogged = false;
      bool ok = true;
      switch (header.mode)
      {
        case DMDUtil::DMD::Mode::Data:
        case DMDUtil::DMD::Mode::SerumCommand:
        {
          DMDUtil::DMD::PathsHeader paths;
          if (!ReadAll(s, &paths, sizeof(paths)) || !ReadAll(s, buffer.data(), sizeof(DMDUtil::DMD::Update)))
          {
            ok = false;
            break;
          }
          if (decision == Decision::Ignorer || overlay || strncmp(paths.header, "Paths", sizeof(paths.header)) != 0) break;
          auto update = std::make_shared<DMDUtil::DMD::Update>();
          memcpy(update.get(), buffer.data(), sizeof(DMDUtil::DMD::Update));
          update->convertToHostByteOrder();
          if (update->width > kMaxWidth || update->height > kMaxHeight) break;
          paths.name[sizeof(paths.name) - 1] = 0;
          {
            std::lock_guard<std::mutex> lock(m_mutex);
            m_derniere.genre = ImageTable::Genre::Update;
            m_derniere.buffered = buffered;
            m_derniere.update = std::make_shared<DMDUtil::DMD::Update>(*update);
            m_derniere.rom = paths.name;
          }
          if (decision == Decision::Appliquer)
          {
            std::lock_guard<std::mutex> lock(m_afficheur);
            m_dmd->SetRomName(paths.name);
            m_dmd->QueueUpdate(update, buffered);
          }
          break;
        }
        case DMDUtil::DMD::Mode::RGB16:
        case DMDUtil::DMD::Mode::RGB24:
        {
          const bool rgb24 = header.mode == DMDUtil::DMD::Mode::RGB24;
          const size_t expected = static_cast<size_t>(header.width) * header.height * (rgb24 ? 3 : 2);
          if (header.length > buffer.size() || header.width > kMaxWidth || header.height > kMaxHeight)
          {
            // Paquet impossible : la suite du flux ne se lit plus, la connexion est fermée.
            fprintf(stderr, "Serveur du DMD : client %u, image refusee (%ux%u, %u octets).\n", id, header.width, header.height, header.length);
            ok = false;
            break;
          }
          if (!ReadAll(s, buffer.data(), static_cast<int>(header.length)))
          {
            ok = false;
            break;
          }
          if (decision == Decision::Ignorer || header.length != expected) break;
          if (!rgb24)
          {
            uint16_t* pixels = reinterpret_cast<uint16_t*>(buffer.data());
            for (size_t i = 0; i < header.length / 2; i++) pixels[i] = ntohs(pixels[i]);
          }
          if (!overlay)
          {
            // La table : sa dernière image est gardée (rejouée au retour de l'afficheur).
            std::lock_guard<std::mutex> lock(m_mutex);
            m_derniere.genre = rgb24 ? ImageTable::Genre::Rgb24 : ImageTable::Genre::Rgb16;
            m_derniere.buffered = buffered;
            m_derniere.width = static_cast<uint16_t>(header.width);
            m_derniere.height = static_cast<uint16_t>(header.height);
            m_derniere.pixels.assign(buffer.begin(), buffer.begin() + header.length);
            m_derniere.update.reset();
          }
          if (decision == Decision::Appliquer) AfficherRgb(rgb24, buffer.data(), static_cast<uint16_t>(header.width), static_cast<uint16_t>(header.height), buffered);
          break;
        }
        default:
          break;  // les autres modes ne passent pas par le réseau (comme DMDServer)
      }
      if (!ok) break;
    }

    std::lock_guard<std::mutex> lock(m_mutex);
    // Le client courant s'en va sans image gardée : écran noirci, comme DMDServer (pas sous la superposition PuP, et
    // jamais pour le départ d'une superposition : la table retrouve l'afficheur, avec sa dernière image).
    bool courant = false;
    const bool rendue = m_arbitre.Part(id, &courant);
    if (courant)
    {
      m_derniere = ImageTable {};
      if (!m_arbitre.Active(Maintenant()) && !buffered && !m_dmd->QueueBuffer())
      {
        m_dmd->SetRomName("");
        std::vector<uint8_t> black(128 * 32 * 3, 0);
        AfficherRgb(true, black.data(), 128, 32, true);
      }
    }
    if (rendue) Rejouer();
    m_clients.erase(std::remove_if(m_clients.begin(), m_clients.end(), [id](const auto& c) { return c.first == id; }), m_clients.end());
    closesocket(s);
    fprintf(stderr, "Serveur du DMD : client %u parti.\n", id);
    fflush(stderr);
    if (--m_threads == 0) m_done.notify_all();
  }

  /** Le client courant demande l'afficheur pour lui seul (VPX au début d'une partie) : les autres sont fermés. */
  void DisconnectOthers(uint32_t id)
  {
    std::lock_guard<std::mutex> lock(m_mutex);
    for (auto& c : m_clients)
      if (c.first != id && !m_arbitre.EstSuperposition(c.first)) shutdown(c.second, SD_BOTH);
  }

  DMDUtil::DMD* m_dmd;
  bool m_wsa = false;
  SOCKET m_listener = INVALID_SOCKET;
  std::atomic<bool> m_running{false};
  std::thread m_accept;
  std::thread m_veille;
  std::mutex m_mutex;     // clients, arbitre, dernière image de la table
  std::mutex m_afficheur; // appels à libdmdutil (toujours après m_mutex quand les deux sont pris)
  Arbitre m_arbitre;
  ImageTable m_derniere;
  std::condition_variable m_done;
  std::vector<std::pair<uint32_t, SOCKET>> m_clients;
  int m_threads = 0;
};

}  // namespace serveur
