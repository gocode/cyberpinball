// Banc de la libdof corrigée de Cyber Pinball, compilé par scripts/vpx-corrige.mjs avec les sources corrigées : la
// construction échoue si un fondu traîne, ou si un avertissement ou une erreur de libdof n'arrive pas au journal.
// À repasser tel quel sur toute nouvelle version de libdof.
#include "DOF/Config.h"
#include "Logger.h"
#include "pinballsupport/Action.h"
#include "pinballsupport/AlarmHandler.h"

#include <chrono>
#include <cstdio>
#include <string>
#include <thread>
#include <utility>
#include <vector>

namespace
{

using Clock = std::chrono::steady_clock;

int failures = 0;

void Check(bool ok, const std::string& what)
{
   std::printf("%s %s\n", ok ? "ok    " : "ÉCHEC ", what.c_str());
   if (!ok)
      ++failures;
}

// Comme FadeEffect::FadingStep : un pas toutes les 30 ms, l'alarme réenregistrée pendant son propre appel. Un fondu de
// 600 ms fait 20 pas, le premier tout de suite : le dernier tombe après 570 ms.
struct Fade
{
   explicit Fade(DOF::AlarmHandler& handler)
      : alarms(handler)
      , callback(this, &Fade::Step)
   {
   }

   void Start()
   {
      start = Clock::now();
      Step();
   }

   void Step()
   {
      if (++steps < 20)
         alarms.RegisterIntervalAlarm(30, callback);
      else
      {
         alarms.UnregisterIntervalAlarm(callback);
         done = true;
         end = Clock::now();
      }
   }

   long long Duration() const { return done ? std::chrono::duration_cast<std::chrono::milliseconds>(end - start).count() : -1; }

   DOF::AlarmHandler& alarms;
   DOF::Action callback;
   int steps = 0;
   bool done = false;
   Clock::time_point start;
   Clock::time_point end;
};

void RunUntil(DOF::AlarmHandler& alarms, const Fade& fade, Clock::time_point limit)
{
   while (!fade.done && Clock::now() < limit)
   {
      const auto next = alarms.GetNextAlarmTime();
      while (Clock::now() < next && Clock::now() < limit)
         std::this_thread::yield();
      alarms.ExecuteAlarms(Clock::now());
   }
}

// Un fondu seul, puis deux fondus décalés de 15 ms qui se déplacent l'un l'autre dans la liste des alarmes.
void CheckFades(int count)
{
   DOF::AlarmHandler alarms;
   Fade first(alarms);
   Fade second(alarms);
   const auto limit = Clock::now() + std::chrono::seconds(5);
   first.Start();
   if (count == 2)
   {
      std::this_thread::sleep_for(std::chrono::milliseconds(15));
      second.Start();
   }
   RunUntil(alarms, first, limit);
   if (count == 2)
      RunUntil(alarms, second, limit);

   const auto check = [](const char* name, const Fade& fade)
   {
      const long long ms = fade.Duration();
      Check(ms >= 560 && ms < 850, std::string(name) + " de 600 ms : 20 pas en " + std::to_string(ms) + " ms (570 attendues)");
   };
   check(count == 1 ? "fondu seul" : "premier de deux fondus", first);
   if (count == 2)
      check("second de deux fondus", second);
}

std::vector<std::pair<DOF_LogLevel, std::string>> lines;

void LIBDOFCALLBACK Capture(DOF_LogLevel level, const char* format, va_list args)
{
   char text[1024];
   std::vsnprintf(text, sizeof text, format, args);
   lines.emplace_back(level, text);
}

bool Got(size_t count, DOF_LogLevel level, const std::string& text) { return lines.size() == count && lines.back().first == level && lines.back().second == text; }

void CheckLog()
{
   DOF::Config* config = DOF::Config::GetInstance();
   config->SetLogCallback(&Capture);

   DOF::Log(DOF_LogLevel_WARN, "carte %d absente", 2);
   Check(Got(1, DOF_LogLevel_INFO, "Warning: carte 2 absente"), "au niveau par défaut, un avertissement arrive (en INFO, que le plugin écrit)");
   DOF::Log(DOF_LogLevel_ERROR, "%s", "écriture refusée à 100%");
   Check(Got(2, DOF_LogLevel_ERROR, "écriture refusée à 100%"), "au niveau par défaut, une erreur arrive");
   DOF::Log(DOF_LogLevel_INFO, "ligne %s", "ordinaire");
   Check(Got(3, DOF_LogLevel_INFO, "ligne ordinaire"), "une information passe telle quelle");
   DOF::Log(DOF_LogLevel_DEBUG, "détail");
   Check(lines.size() == 3, "un détail de mise au point reste dehors au niveau par défaut");

   lines.clear();
   for (int i = 0; i < 100; ++i)
      DOF::Log(DOF_LogLevel_ERROR, "même erreur en boucle");
   Check(lines.size() == 5, "une erreur répétée 100 fois : " + std::to_string(lines.size()) + " lignes (5 attendues)");
   std::this_thread::sleep_for(std::chrono::milliseconds(10100));
   DOF::Log(DOF_LogLevel_ERROR, "même erreur en boucle");
   Check(Got(6, DOF_LogLevel_ERROR, "même erreur en boucle (95 identical lines left out)"), "dix secondes plus tard, elle revient avec le nombre de lignes passées");

   lines.clear();
   config->SetLogLevel(DOF_LogLevel_ERROR);
   DOF::Log(DOF_LogLevel_INFO, "information");
   DOF::Log(DOF_LogLevel_WARN, "avertissement");
   DOF::Log(DOF_LogLevel_ERROR, "erreur seule");
   Check(Got(1, DOF_LogLevel_ERROR, "erreur seule"), "au niveau ERROR, seules les erreurs passent");

   lines.clear();
   config->SetLogLevel(DOF_LogLevel_DEBUG);
   DOF::Log(DOF_LogLevel_DEBUG, "détail %d", 7);
   Check(Got(1, DOF_LogLevel_DEBUG, "détail 7"), "au niveau DEBUG, les détails passent");
   config->SetLogCallback(nullptr);
}

}

int main()
{
   std::setvbuf(stdout, nullptr, _IONBF, 0);
   CheckFades(1);
   CheckFades(2);
   CheckLog();
   if (failures)
      std::printf("banc de libdof : %d échec(s)\n", failures);
   return failures ? 1 : 0;
}
