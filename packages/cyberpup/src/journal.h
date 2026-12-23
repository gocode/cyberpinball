// Cyber Pup : journal des événements, une ligne JSON par événement sur la sortie standard (lue par Cyber Pinball,
// app/src/cyberpup-launch.ts) ; le détail va dans cyberpup.log (plog). Les fonctions que le moteur ne sait pas
// faire sont dites une fois chacune, avec un compteur rendu à la fin : la partie continue.
#pragma once

#include <cstdio>
#include <map>
#include <mutex>
#include <string>

namespace cyberpup
{

inline std::string JsonText(const std::string& s)
{
   std::string out = "\"";
   for (const unsigned char c : s)
   {
      switch (c)
      {
      case '"': out += "\\\""; break;
      case '\\': out += "\\\\"; break;
      case '\n': out += "\\n"; break;
      case '\r': out += "\\r"; break;
      case '\t': out += "\\t"; break;
      default:
         if (c < 0x20)
         {
            char buf[8];
            snprintf(buf, sizeof(buf), "\\u%04x", c);
            out += buf;
         }
         else
            out += static_cast<char>(c);
      }
   }
   return out + "\"";
}

class Events
{
public:
   // Une ligne : {"evt":"<nom>", <champs déjà en JSON>}
   void Emit(const std::string& evt, const std::string& fields = "")
   {
      std::lock_guard lock(m_mutex);
      std::string line = "{\"evt\":" + JsonText(evt) + (fields.empty() ? "" : "," + fields) + "}\n";
      fputs(line.c_str(), stdout);
      fflush(stdout);
   }

   // Fonction non prise en charge : dite la première fois seulement, comptée ensuite.
   void Unsupported(const std::string& function, const std::string& message)
   {
      bool first;
      {
         std::lock_guard lock(m_mutex);
         int& n = m_unsupported[function];
         first = n == 0;
         n++;
      }
      if (first)
         Emit("non-pris-en-charge", "\"fonction\":" + JsonText(function) + ",\"message\":" + JsonText(message));
   }

   std::string UnsupportedJson()
   {
      std::lock_guard lock(m_mutex);
      std::string out = "{";
      for (const auto& [name, n] : m_unsupported)
         out += (out.size() > 1 ? "," : "") + JsonText(name) + ":" + std::to_string(n);
      return out + "}";
   }

private:
   std::mutex m_mutex;
   std::map<std::string, int> m_unsupported;
};

inline Events g_events;

} // namespace cyberpup
