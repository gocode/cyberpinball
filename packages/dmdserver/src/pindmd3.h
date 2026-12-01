// Sortie PinDMD v3 de cyberpinball-dmdserver.
//
// Pourquoi : le dmdutil64.dll de VPX 10.8.1-5436 (libdmdutil 3485e2e) n'a aucun PinDMD3 (ni le fichier
// src/devices/PinDMD3.cpp, ni l'option ENABLE_PINDMD3 de libdmdutil amont) : la carte reste noire en partie
// comme dans le front-end, alors qu'elle marche avec Popper et dmdext (Freezy). Le serveur la pilote donc
// lui-même, comme il pilote le PIN2DMD (src/pin2dmd.h) : branchée comme un RGB24DMD de libdmdutil, chaque
// image (front-end ou VPX) arrive par Update.
//
// Le PinDMD v3 est un pont série USB (port COM). Le protocole est celui de PinDMD3.cpp de libdmdutil amont
// (branche master) et de LibDmd/Output/PinDmd3/PinDmd3.cs de dmd-extensions (Freezy) ; ce fichier le reprend
// sans libserialport, par l'API série de Windows :
//   - 8 176 000 bauds (PINDMD3_BAUD_RATE), 8 bits, sans parité, 1 bit d'arrêt, sans contrôle de flux ;
//     les délais de lecture et d'écriture de la bibliothèque sont de 100 ms ;
//   - identification : envoyer 42 42, attendre 100 ms, lire jusqu'à 100 octets ; octets 0 et 1 : largeur et
//     hauteur annoncées, à partir de l'octet 2 jusqu'au premier zéro : le firmware, de la forme
//     « rev-vpin-<chiffres>[R] » (sans tenir compte de la casse) ;
//   - avec un port désigné, la bibliothèque fait confiance au port sans contrôler le firmware ; sans port,
//     elle essaie tous les ports série dans l'ordre et ne garde que celui dont le firmware est valide ;
//   - initialisation : envoyer 43 13 55 DB 5C 94 4E 00 00 43, attendre 100 ms, lire 20 octets (ignorés) ;
//   - une image : 02, puis 128 × 32 × 3 octets RGB24 (ligne par ligne, de haut en bas), puis 02 :
//     12 290 octets en une écriture ; aucune correction de couleur ;
//   - à la fermeture : la même trame, toute noire.
// Cet afficheur est un 128 × 32 : toute autre taille d'image est ramenée à celle-ci (pin2dmd::Fit).

#pragma once

#define WIN32_LEAN_AND_MEAN
#include <windows.h>

#include <atomic>
#include <cctype>
#include <condition_variable>
#include <cstdarg>
#include <cstdint>
#include <cstdio>
#include <cstring>
#include <mutex>
#include <string>
#include <thread>
#include <vector>

#include "DMDUtil/RGB24DMD.h"
#include "pin2dmd.h"

namespace pindmd3
{

constexpr int kWidth = 128;
constexpr int kHeight = 32;
constexpr DWORD kBaud = 8176000;
constexpr uint8_t kCommandRgb24 = 0x02;
constexpr DWORD kTimeoutMs = 100;
constexpr size_t kFrameSize = static_cast<size_t>(kWidth) * kHeight * 3 + 2;

inline std::string Say(const char* format, ...)
{
  char buffer[512];
  va_list args;
  va_start(args, format);
  vsnprintf(buffer, sizeof(buffer), format, args);
  va_end(args);
  return buffer;
}

// ---------------------------------------------------------------------------------------------------------
// Trames et réponses (sans matériel : testées telles quelles).

/** Une image RGB24 de 128 × 32 vers la trame du port : 02, les points, 02. out : kFrameSize octets. */
inline void BuildFrame(const uint8_t* rgb, uint8_t* out)
{
  out[0] = kCommandRgb24;
  memcpy(out + 1, rgb, kFrameSize - 2);
  out[kFrameSize - 1] = kCommandRgb24;
}

/** La trame noire envoyée en quittant : les deux octets de commande, des zéros entre eux. */
inline void BuildBlackFrame(uint8_t* out)
{
  memset(out, 0, kFrameSize);
  out[0] = kCommandRgb24;
  out[kFrameSize - 1] = kCommandRgb24;
}

/** Le firmware lu dans la réponse à 42 42 : de l'octet 2 au premier zéro (63 caractères au plus). */
inline std::string FirmwareFrom(const uint8_t* reply, int count)
{
  std::string firmware;
  for (int i = 2; i < count && reply[i] != 0 && firmware.size() < 63; i++) firmware.push_back(static_cast<char>(reply[i]));
  return firmware;
}

/** « rev-vpin-<chiffres>[R] », sans tenir compte de la casse (IsValidFirmware de libdmdutil, regex de Freezy). */
inline bool ValidFirmware(const std::string& firmware)
{
  static const char prefix[] = "rev-vpin-";
  const size_t length = sizeof(prefix) - 1;
  if (firmware.size() <= length) return false;
  for (size_t i = 0; i < length; i++)
    if (std::tolower(static_cast<unsigned char>(firmware[i])) != prefix[i]) return false;
  size_t p = length;
  if (!std::isdigit(static_cast<unsigned char>(firmware[p]))) return false;
  while (p < firmware.size() && std::isdigit(static_cast<unsigned char>(firmware[p]))) p++;
  if (p < firmware.size() && (firmware[p] == 'R' || firmware[p] == 'r')) p++;
  return p == firmware.size();
}

// ---------------------------------------------------------------------------------------------------------
// Port série.

struct Port
{
  HANDLE handle = INVALID_HANDLE_VALUE;
  std::string name;      // « COM3 »
  std::string firmware;  // lu à l'identification (peut être vide avec un port désigné)
  int announcedWidth = 0;
  int announcedHeight = 0;
};

inline void ClosePort(Port& port)
{
  if (port.handle != INVALID_HANDLE_VALUE)
  {
    PurgeComm(port.handle, PURGE_RXCLEAR | PURGE_TXCLEAR);
    CloseHandle(port.handle);
  }
  port = Port{};
}

/** Écrit tout le tampon ; le nombre d'octets partis (moins que demandé : délai dépassé), -1 si l'écriture échoue. */
inline int WriteAll(HANDLE handle, const void* data, size_t size)
{
  DWORD written = 0;
  if (!WriteFile(handle, data, static_cast<DWORD>(size), &written, nullptr)) return -1;
  return static_cast<int>(written);
}

/** Ouvre un port (« COM3 ») réglé comme PinDMD3::Open ; false : why dit pourquoi, avec le code de Windows. */
inline bool OpenSerial(const std::string& name, Port& port, std::string& why)
{
  const std::string path = "\\\\.\\" + name;
  HANDLE handle = CreateFileA(path.c_str(), GENERIC_READ | GENERIC_WRITE, 0, nullptr, OPEN_EXISTING, 0, nullptr);
  if (handle == INVALID_HANDLE_VALUE)
  {
    const DWORD error = GetLastError();
    why = error == ERROR_ACCESS_DENIED ? Say("PinDMD3 : %s est deja ouvert par un autre programme (Popper, dmdext, un autre front-end...), erreur 5.", name.c_str())
                                       : Say("PinDMD3 : %s ne s'ouvre pas (erreur %lu).", name.c_str(), error);
    return false;
  }
  DCB dcb{};
  dcb.DCBlength = sizeof(dcb);
  if (!GetCommState(handle, &dcb))
  {
    why = Say("PinDMD3 : %s n'est pas un port serie (erreur %lu).", name.c_str(), GetLastError());
    CloseHandle(handle);
    return false;
  }
  dcb.BaudRate = kBaud;
  dcb.ByteSize = 8;
  dcb.Parity = NOPARITY;
  dcb.StopBits = ONESTOPBIT;
  dcb.fBinary = TRUE;
  dcb.fParity = FALSE;
  dcb.fOutxCtsFlow = FALSE;
  dcb.fOutxDsrFlow = FALSE;
  dcb.fDsrSensitivity = FALSE;
  dcb.fOutX = FALSE;
  dcb.fInX = FALSE;
  dcb.fNull = FALSE;
  dcb.fAbortOnError = FALSE;
  dcb.fDtrControl = DTR_CONTROL_ENABLE;
  dcb.fRtsControl = RTS_CONTROL_ENABLE;
  if (!SetCommState(handle, &dcb))
  {
    why = Say("PinDMD3 : %s refuse le reglage serie 8176000 bauds 8N1 (erreur %lu).", name.c_str(), GetLastError());
    CloseHandle(handle);
    return false;
  }
  COMMTIMEOUTS timeouts{};
  timeouts.ReadTotalTimeoutConstant = kTimeoutMs;  // comme sp_blocking_read(..., 100) : tout lu, ou 100 ms
  timeouts.WriteTotalTimeoutConstant = 250;        // une image fait 12 290 octets : un peu plus que les 100 ms de la bibliothèque
  SetCommTimeouts(handle, &timeouts);
  PurgeComm(handle, PURGE_RXCLEAR | PURGE_TXCLEAR);
  port.handle = handle;
  port.name = name;
  return true;
}

/**
 * Identifie le PinDMD3 sur le port ouvert (42 42, lecture du firmware), puis l'initialise (43 13 55…).
 * checkFirmware : sans « rev-vpin-… », ce n'est pas un PinDMD3 (balayage des ports) ; false : on fait confiance.
 */
inline bool Identify(Port& port, bool checkFirmware, std::string& why)
{
  const uint8_t identify[2] = {0x42, 0x42};
  WriteAll(port.handle, identify, sizeof(identify));
  Sleep(100);
  uint8_t reply[100] = {};
  DWORD got = 0;
  ReadFile(port.handle, reply, sizeof(reply), &got, nullptr);
  port.firmware = FirmwareFrom(reply, static_cast<int>(got));
  if (got > 1)
  {
    port.announcedWidth = reply[0];
    port.announcedHeight = reply[1];
  }
  if (checkFirmware && !ValidFirmware(port.firmware))
  {
    why = got == 0 ? Say("PinDMD3 : %s ne repond pas a l'identification (42 42).", port.name.c_str())
                   : Say("PinDMD3 : %s repond, mais ce n'est pas un firmware PinDMD3 (\"%s\").", port.name.c_str(), port.firmware.c_str());
    return false;
  }
  const uint8_t init[10] = {0x43, 0x13, 0x55, 0xdb, 0x5c, 0x94, 0x4e, 0x00, 0x00, 0x43};
  WriteAll(port.handle, init, sizeof(init));
  Sleep(100);
  uint8_t initReply[20] = {};
  DWORD initGot = 0;
  ReadFile(port.handle, initReply, sizeof(initReply), &initGot, nullptr);
  return true;
}

/** Les ports série présents (COM1 à COM255), dans l'ordre. */
inline std::vector<std::string> ListPorts()
{
  std::vector<std::string> ports;
  for (int n = 1; n <= 255; n++)
  {
    const std::string name = "COM" + std::to_string(n);
    char target[256];
    if (QueryDosDeviceA(name.c_str(), target, sizeof(target)) != 0) ports.push_back(name);
  }
  return ports;
}

/**
 * Ouvre le PinDMD3 : device désigné (« COM3 »), ou, vide, le premier port série dont le firmware est
 * « rev-vpin-… ». false : why dit pourquoi (une ligne par port essayé, sans rien garder d'ouvert).
 */
inline bool OpenPinDmd3(const std::string& device, Port& port, std::string& why)
{
  if (!device.empty())
  {
    Port candidate;
    if (!OpenSerial(device, candidate, why)) return false;
    Identify(candidate, false, why);
    if (candidate.firmware.empty())
      fprintf(stderr, "PinDMD3 : %s ne donne aucun firmware (42 42 sans reponse) ; port garde tel que designe, comme le fait libdmdutil.\n", device.c_str());
    port = candidate;
    return true;
  }
  const std::vector<std::string> ports = ListPorts();
  if (ports.empty())
  {
    why = "PinDMD3 : aucun port serie (COM) sur ce poste : le pilote du PinDMD3 manque ou il est debranche.";
    return false;
  }
  std::string reasons;
  for (const std::string& name : ports)
  {
    Port candidate;
    std::string reason;
    if (OpenSerial(name, candidate, reason) && Identify(candidate, true, reason))
    {
      port = candidate;
      return true;
    }
    ClosePort(candidate);
    Sleep(100);  // sinon l'essai suivant échoue (comme PinDMD3::Open)
    if (!reasons.empty()) reasons += " ";
    reasons += reason;
  }
  why = Say("PinDMD3 : aucun port serie ne repond comme un PinDMD3 (%zu essayes). %s", ports.size(), reasons.c_str());
  return false;
}

// ---------------------------------------------------------------------------------------------------------
// L'afficheur, vu par libdmdutil comme un RGB24DMD.

class Output : public DMDUtil::RGB24DMD
{
 public:
  /** testFile : essai sans carte (--pindmd3-essai) ; chaque trame s'ajoute à ce fichier au lieu de partir sur le port. */
  Output(const Port& port, std::string testFile = {}) : DMDUtil::RGB24DMD(kWidth, kHeight), m_port(port), m_testFile(std::move(testFile))
  {
    m_latest.resize(kFrameSize - 2);
    m_shown.resize(kFrameSize - 2);
    m_frame.resize(kFrameSize);
    m_sender = std::thread([this]() { SendLoop(); });
  }

  ~Output() override
  {
    {
      std::lock_guard<std::mutex> lock(m_mutex);
      m_stop = true;
    }
    m_wake.notify_all();
    if (m_sender.joinable()) m_sender.join();
    if (m_port.handle != INVALID_HANDLE_VALUE)
    {
      BuildBlackFrame(m_frame.data());
      WriteAll(m_port.handle, m_frame.data(), m_frame.size());
      ClosePort(m_port);
    }
  }

  void Update(uint8_t* pRGB24Data, uint16_t width = 0, uint16_t height = 0) override
  {
    if (!pRGB24Data) return;
    {
      std::lock_guard<std::mutex> lock(m_mutex);
      pin2dmd::Fit(pRGB24Data, width ? width : kWidth, height ? height : kHeight, m_latest.data(), kWidth, kHeight);
      m_fresh = true;
    }
    m_wake.notify_one();
  }

  /** Le port ne répond plus (câble débranché) : le serveur s'arrête, Cyber Pinball le relance et la recherche reprend. */
  bool Lost() const { return m_lost.load(); }

 private:
  void SendLoop()
  {
    bool anything = false;
    int failures = 0;
    int silent = 0;
    for (;;)
    {
      {
        std::unique_lock<std::mutex> lock(m_mutex);
        m_wake.wait(lock, [this]() { return m_stop || m_fresh; });
        if (m_stop) return;
        m_fresh = false;
        if (anything && m_latest == m_shown) continue;
        m_shown = m_latest;
      }
      BuildFrame(m_shown.data(), m_frame.data());
      const int written = Transfer();
      anything = true;
      if (written == static_cast<int>(m_frame.size()))
      {
        if (failures == 0 && silent == 0 && !m_first)
        {
          fprintf(stderr, "PinDMD3 : premiere image envoyee.\n");
          fflush(stderr);
          m_first = true;
        }
        else if (silent > 0)
        {
          fprintf(stderr, "PinDMD3 : communication retablie apres %d images.\n", silent);
          fflush(stderr);
        }
        failures = 0;
        silent = 0;
        continue;
      }
      if (written < 0)
      {
        if (++failures >= 5)
        {
          fprintf(stderr, "PinDMD3 : ecriture en echec sur %s (erreur %lu), carte perdue.\n", m_port.name.c_str(), GetLastError());
          fflush(stderr);
          m_lost = true;
          return;
        }
      }
      else if (++silent == 20)
      {
        // Comme PINDMD3_MAX_NO_RESPONSE : la carte ne prend plus rien (délai d'écriture dépassé 20 fois de suite).
        fprintf(stderr, "PinDMD3 : la carte ne prend plus les images sur %s (delai d'ecriture depasse 20 fois de suite).\n", m_port.name.c_str());
        fflush(stderr);
      }
    }
  }

  /** Octets partis (la trame entière : 12 290), moins : délai dépassé, -1 : échec ; ou ajouté au fichier d'essai. */
  int Transfer()
  {
    if (m_testFile.empty()) return WriteAll(m_port.handle, m_frame.data(), m_frame.size());
    FILE* f = fopen(m_testFile.c_str(), "ab");
    if (!f) return -1;
    const size_t written = fwrite(m_frame.data(), 1, m_frame.size(), f);
    fclose(f);
    return static_cast<int>(written);
  }

  Port m_port;
  std::string m_testFile;
  std::vector<uint8_t> m_latest;
  std::vector<uint8_t> m_shown;
  std::vector<uint8_t> m_frame;
  std::mutex m_mutex;
  std::condition_variable m_wake;
  bool m_fresh = false;
  bool m_stop = false;
  bool m_first = false;
  std::atomic<bool> m_lost{false};
  std::thread m_sender;
};

}  // namespace pindmd3
