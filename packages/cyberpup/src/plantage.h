// Cyber Pup : un plantage (dans le plugin PuP ou chez nous) ne passe jamais sous silence. Le filtre d'exceptions écrit
// un minidump dans le dossier du journal (cyberpup-<pid>.dmp), dit l'événement {"evt":"plantage","code":…,"adresse":
// "module+décalage","appel":…} sur la sortie (Cyber Pinball le met au journal de la partie), retire le nom
// PinUpPlayer.PinDisplay s'il l'avait écrit, puis laisse le processus se terminer. La table, elle, continue sans pack.
#pragma once

#include <windows.h>
#include <dbghelp.h>
#include <cstdio>
#include <filesystem>
#include <string>

#include "journal.h"
#include "registre.h"

namespace cyberpup
{

inline std::filesystem::path g_crashDir;
inline const std::string* g_crashCall = nullptr; // appel de la table en cours (g_currentCall, serveur-com.h)
inline bool g_crashRemoveProgId = false;

inline std::string CrashAddress(void* address)
{
   HMODULE module = nullptr;
   char name[MAX_PATH] = "?";
   if (GetModuleHandleExA(GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_UNCHANGED_REFCOUNT, static_cast<LPCSTR>(address), &module) && module)
   {
      char full[MAX_PATH];
      if (GetModuleFileNameA(module, full, MAX_PATH))
      {
         const char* slash = strrchr(full, '\\');
         snprintf(name, sizeof(name), "%s", slash ? slash + 1 : full);
      }
   }
   char text[MAX_PATH + 32];
   snprintf(text, sizeof(text), "%s+0x%llx", name, static_cast<unsigned long long>(reinterpret_cast<uintptr_t>(address) - reinterpret_cast<uintptr_t>(module)));
   return text;
}

inline LONG WINAPI CrashFilter(EXCEPTION_POINTERS* info)
{
   static volatile LONG once = 0;
   if (InterlockedExchange(&once, 1))
      return EXCEPTION_CONTINUE_SEARCH;
   char code[16];
   snprintf(code, sizeof(code), "0x%08lX", info->ExceptionRecord->ExceptionCode);
   const std::string address = CrashAddress(info->ExceptionRecord->ExceptionAddress);
   // D'abord dire le plantage et rendre le nom, sans verrou (le fil fautif peut tenir celui de g_events) ; le dump
   // vient ensuite, écrit depuis un autre fil (MiniDumpWriteDump depuis le fil fautif peut lui-même tomber).
   const char* call = g_crashCall && !g_crashCall->empty() ? g_crashCall->c_str() : nullptr;
   std::string line = "{\"evt\":\"plantage\",\"code\":" + JsonText(code) + ",\"adresse\":" + JsonText(address) + ",\"fil\":" + std::to_string(GetCurrentThreadId())
      + (call ? ",\"appel\":" + JsonText(call) : std::string()) + "}\n";
   const HANDLE out = GetStdHandle(STD_OUTPUT_HANDLE);
   DWORD written = 0;
   WriteFile(out, line.data(), static_cast<DWORD>(line.size()), &written, nullptr);
   if (g_crashRemoveProgId)
      RemoveOurProgId(GetCurrentProcessId());
   if (!g_crashDir.empty())
   {
      struct Job { EXCEPTION_POINTERS* info; DWORD thread; std::filesystem::path path; bool ok; } job { info, GetCurrentThreadId(), g_crashDir / ("cyberpup-" + std::to_string(GetCurrentProcessId()) + ".dmp"), false };
      const HANDLE worker = CreateThread(nullptr, 0, [](LPVOID p) -> DWORD {
            Job& j = *static_cast<Job*>(p);
            HANDLE file = CreateFileW(j.path.c_str(), GENERIC_WRITE, 0, nullptr, CREATE_ALWAYS, FILE_ATTRIBUTE_NORMAL, nullptr);
            if (file == INVALID_HANDLE_VALUE)
               return 0;
            MINIDUMP_EXCEPTION_INFORMATION mei { j.thread, j.info, FALSE };
            j.ok = MiniDumpWriteDump(GetCurrentProcess(), GetCurrentProcessId(), file, static_cast<MINIDUMP_TYPE>(MiniDumpWithThreadInfo | MiniDumpWithIndirectlyReferencedMemory), &mei, nullptr, nullptr);
            CloseHandle(file);
            return 0;
         }, &job, 0, nullptr);
      if (worker)
      {
         WaitForSingleObject(worker, 20000);
         CloseHandle(worker);
      }
      if (job.ok)
      {
         line = "{\"evt\":\"plantage-dump\",\"dump\":" + JsonText(job.path.filename().string()) + "}\n";
         WriteFile(out, line.data(), static_cast<DWORD>(line.size()), &written, nullptr);
      }
   }
   return EXCEPTION_EXECUTE_HANDLER;
}

inline void InstallCrashFilter(const std::filesystem::path& dir)
{
   g_crashDir = dir;
   SetUnhandledExceptionFilter(CrashFilter);
}

} // namespace cyberpup
