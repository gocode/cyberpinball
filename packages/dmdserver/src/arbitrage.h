// Qui a l'afficheur du dmdserver (serveur-tcp.h) : arbitre pur, sans réseau ni libdmdutil, à horloge injectée
// (banc : packages/dmdserver/test/banc-arbitrage.cpp).
//
// Deux sortes de clients :
// - la table : le front-end ou VPX (DMDUtil). Le client le plus récent a l'afficheur (les autres sont ignorés) ;
// - la « superposition PUP » : l'écran DMD d'un PuP-Pack, envoyé par le plugin CyberPinballDmd de VPX
//   (disconnectOthers = 2 dans l'en-tête DMDStream). Elle garde l'afficheur tant qu'elle envoie des images et le
//   rend à la table `delai` secondes après la dernière (ou dès que son client s'en va). Elle ne fait jamais partir un
//   autre client (le disconnectOthers de VPX ne la ferme pas non plus) et ne noircit pas l'écran en partant.
// La table n'envoie qu'aux changements : le serveur garde sa dernière image (Garder) et la rejoue au retour de l'afficheur.

#pragma once

#include <algorithm>
#include <cstdint>
#include <vector>

namespace serveur
{

enum class Decision
{
  Appliquer, // à l'afficheur
  Garder,    // la superposition l'a : mémoriser seulement (c'est la dernière image de la table)
  Ignorer,   // client qui n'a pas l'afficheur
};

class Arbitre
{
 public:
  explicit Arbitre(double delai = 1.0) : m_delai(delai) {}

  /** Une connexion acceptée : la table la plus récente a l'afficheur, jusqu'à sa première image si c'est une superposition. */
  void Arrive(uint32_t id)
  {
    m_clients.push_back({id, false});
    m_precedent = m_table;
    m_table = id;
  }

  /**
   * Un client part. true : c'était la superposition active, la table retrouve l'afficheur (à rejouer, sans noircir).
   * `etaitCourant` dit si c'était la table courante (à noircir comme avant, si rien ne l'en empêche).
   */
  bool Part(uint32_t id, bool* etaitCourant = nullptr)
  {
    const bool courant = id == m_table && !EstSuperposition(id);
    if (etaitCourant) *etaitCourant = courant;
    const bool rendue = id == m_superposition && m_superpositionActive;
    m_clients.erase(std::remove_if(m_clients.begin(), m_clients.end(), [id](const Client& c) { return c.id == id; }), m_clients.end());
    if (id == m_superposition)
    {
      m_superposition = 0;
      m_superpositionActive = false;
    }
    if (id == m_table) m_table = DerniereTable();
    if (id == m_precedent) m_precedent = 0;
    return rendue;
  }

  /** Une image du client `id` à l'instant `t` (secondes) : ce que le serveur en fait. */
  Decision Image(uint32_t id, bool superposition, double t)
  {
    if (superposition)
    {
      Marquer(id);
      m_superposition = id;
      m_superpositionActive = true;
      m_derniere = t;
      return Decision::Appliquer;
    }
    if (id == m_table)
    {
      m_precedent = 0; // le dernier arrivé est bien une table : l'ancienne est remplacée
      return Active(t) ? Decision::Garder : Decision::Appliquer;
    }
    // Entre l'arrivée d'un client et sa première image, on ne sait pas si c'est une superposition : la table
    // d'avant n'est pas perdue (mémorisée, sans toucher à l'afficheur).
    if (id == m_precedent) return Decision::Garder;
    return Decision::Ignorer;
  }

  /** Le moment de rendre l'afficheur est venu (la superposition se tait) : true une seule fois, il faut rejouer la table. */
  bool Rendre(double t)
  {
    if (!m_superpositionActive || t - m_derniere < m_delai) return false;
    m_superpositionActive = false;
    return true;
  }

  /** La superposition garde l'afficheur à l'instant t. */
  bool Active(double t) const { return m_superpositionActive && t - m_derniere < m_delai; }

  /** Le client `id` est la table courante : celui dont les images vont à l'afficheur et dont le disconnectOthers vaut. */
  bool Courant(uint32_t id) const { return id == m_table && !EstSuperposition(id); }

  bool EstSuperposition(uint32_t id) const
  {
    for (const Client& c : m_clients)
      if (c.id == id) return c.superposition;
    return false;
  }

 private:
  struct Client
  {
    uint32_t id;
    bool superposition;
  };

  /** `id` s'est déclaré superposition : il n'est plus la table, la précédente la redevient. */
  void Marquer(uint32_t id)
  {
    for (Client& c : m_clients)
      if (c.id == id) c.superposition = true;
    if (m_table == id) m_table = m_precedent != 0 ? m_precedent : DerniereTable();
    if (m_precedent == id) m_precedent = 0;
  }

  uint32_t DerniereTable() const
  {
    for (auto it = m_clients.rbegin(); it != m_clients.rend(); ++it)
      if (!it->superposition) return it->id;
    return 0;
  }

  double m_delai;
  std::vector<Client> m_clients;
  uint32_t m_table = 0;
  uint32_t m_precedent = 0; // la table d'avant le dernier arrivé, tant qu'on ne sait pas si c'en est une
  uint32_t m_superposition = 0;
  bool m_superpositionActive = false;
  double m_derniere = 0.0;
};

}  // namespace serveur
