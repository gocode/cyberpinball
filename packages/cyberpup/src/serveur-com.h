// Cyber Pup : l'objet que la table de Future Pinball crée (PinUpPlayer.PinDisplay, par l'iCOM de BAM ou CreateObject).
// La classe est déclarée en cours d'exécution (CoRegisterClassObject, serveur hors processus) : la table, en 32 bits,
// parle à Cyber Pup, en 64 bits, par COM. Chaque objet est celui du plugin PuP de VPX (SetCOMObjectOverride), servi par
// le pont COM de VPX (DynamicDispatch), dans une enveloppe qui :
//  - enregistre chaque appel avec ses arguments (--enregistrer : une ligne JSON par appel, rejouée par le banc) ;
//  - répond sans erreur à un nom que le moteur ne connaît pas (la table continue ; « non pris en charge » au journal) ;
//  - attribue à l'appel en cours les « not implemented » que le moteur écrit dans son journal ;
//  - attrape une faute du moteur pendant un appel (la table reçoit une erreur, Cyber Pup continue).
#pragma once

#include <windows.h>
#include <oleauto.h>
#include <algorithm>
#include <chrono>
#include <cstdio>
#include <map>
#include <mutex>
#include <string>

#include "journal.h"

namespace cyberpup
{

inline std::string Utf8(const wchar_t* w)
{
   if (!w)
      return {};
   const int n = WideCharToMultiByte(CP_UTF8, 0, w, -1, nullptr, 0, nullptr, nullptr);
   std::string s(n > 0 ? n - 1 : 0, '\0');
   if (n > 1)
      WideCharToMultiByte(CP_UTF8, 0, w, -1, s.data(), n, nullptr, nullptr);
   return s;
}

inline std::string VariantJson(const VARIANT& v)
{
   const VARIANT* p = &v;
   if (p->vt == (VT_BYREF | VT_VARIANT) && p->pvarVal)
      p = p->pvarVal;
   VARIANT copy;
   VariantInit(&copy);
   switch (p->vt & ~VT_BYREF)
   {
   case VT_EMPTY: return "null";
   case VT_NULL: return "null";
   case VT_BSTR: return JsonText(Utf8((p->vt & VT_BYREF) ? *p->pbstrVal : p->bstrVal));
   case VT_BOOL: return ((p->vt & VT_BYREF) ? *p->pboolVal : p->boolVal) ? "true" : "false";
   case VT_I1: case VT_I2: case VT_I4: case VT_I8: case VT_INT:
   case VT_UI1: case VT_UI2: case VT_UI4: case VT_UI8: case VT_UINT:
   case VT_R4: case VT_R8: case VT_CY: case VT_DECIMAL:
      if (SUCCEEDED(VariantChangeType(&copy, const_cast<VARIANT*>(p), 0, VT_R8)))
      {
         char buf[48];
         const double d = copy.dblVal;
         if (d == static_cast<double>(static_cast<long long>(d)))
            snprintf(buf, sizeof(buf), "%lld", static_cast<long long>(d));
         else
            snprintf(buf, sizeof(buf), "%.17g", d);
         return buf;
      }
      return "null";
   default:
   {
      char buf[32];
      snprintf(buf, sizeof(buf), "{\"vt\":%u}", static_cast<unsigned>(p->vt));
      return buf;
   }
   }
}

class CallRecorder
{
public:
   bool Open(const std::wstring& file)
   {
      m_file = _wfopen(file.c_str(), L"wb");
      m_start = std::chrono::steady_clock::now();
      return m_file != nullptr;
   }
   void Close()
   {
      if (m_file)
         fclose(m_file);
      m_file = nullptr;
   }
   void Write(int object, const std::string& name, WORD flags, const DISPPARAMS* p, HRESULT hr, const VARIANT* result)
   {
      if (!m_file)
         return;
      const double t = std::chrono::duration<double>(std::chrono::steady_clock::now() - m_start).count();
      std::string line = "{\"t\":" + std::to_string(t) + ",\"objet\":" + std::to_string(object) + ",\"nom\":" + JsonText(name);
      line += std::string(",\"type\":\"") + ((flags & DISPATCH_PROPERTYPUT) ? "ecrire" : (flags & DISPATCH_METHOD) ? "appel" : "lire") + "\"";
      line += ",\"args\":[";
      // Les arguments de DISPPARAMS sont rangés du dernier au premier.
      for (UINT i = 0; p && i < p->cArgs; i++)
         line += (i ? "," : "") + VariantJson(p->rgvarg[p->cArgs - 1 - i]);
      line += "]";
      char hrText[16];
      snprintf(hrText, sizeof(hrText), "0x%08lx", static_cast<unsigned long>(hr));
      line += std::string(",\"hr\":\"") + hrText + "\"";
      if (result && result->vt != VT_EMPTY)
         line += ",\"resultat\":" + VariantJson(*result);
      line += "}\n";
      std::lock_guard lock(m_mutex);
      fputs(line.c_str(), m_file);
      fflush(m_file);
   }

private:
   FILE* m_file = nullptr;
   std::mutex m_mutex;
   std::chrono::steady_clock::time_point m_start;
};

inline CallRecorder g_recorder;
// Nom de l'appel COM en cours (fil de COM, celui du moteur) : un « not implemented » du moteur lui est attribué.
inline std::string g_currentCall;
inline int g_calls = 0, g_objects = 0;

// Temps de réponse à la table : Future Pinball attend chaque appel, sa physique comprise. Un appel lent fait saccader
// la bille (borne, 22/12/2026) : le plus long et le nombre d'appels au-delà de 4 ms sont dits en fin de partie.
inline double g_callMaxMs = 0.0;
inline int g_callSlow = 0;
inline std::string g_callMaxName;
// Chaque appel lent est nommé au journal (au plus 40 lignes) : 105 ms sur 1 à 5 appels par partie au 4e essai.
struct CallTimer
{
   const std::string& name;
   std::chrono::steady_clock::time_point start = std::chrono::steady_clock::now();
   explicit CallTimer(const std::string& n) : name(n) { }
   ~CallTimer()
   {
      const double ms = std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - start).count();
      if (ms > g_callMaxMs)
      {
         g_callMaxMs = ms;
         g_callMaxName = name;
      }
      if (ms > 4.0 && ++g_callSlow <= 40)
         PLOGW << "appel lent de la table : " << name << " " << ms << " ms";
   }
};

// Appel du moteur sous garde : une faute d'accès du plugin devient une erreur rendue à la table.
inline HRESULT GuardedInvoke(IDispatch* inner, DISPID id, REFIID riid, LCID l, WORD flags, DISPPARAMS* p, VARIANT* res, EXCEPINFO* e, UINT* a, DWORD* code)
{
   __try
   {
      return inner->Invoke(id, riid, l, flags, p, res, e, a);
   }
   __except (EXCEPTION_EXECUTE_HANDLER)
   {
      *code = GetExceptionCode();
      return DISP_E_EXCEPTION;
   }
}

class TableObject final : public IDispatch
{
public:
   TableObject(IDispatch* inner, int number) : m_inner(inner), m_number(number) { }
   ~TableObject() { m_inner->Release(); }

   HRESULT STDMETHODCALLTYPE QueryInterface(REFIID riid, void** ppv) override
   {
      if (riid == IID_IUnknown || riid == IID_IDispatch)
      {
         *ppv = static_cast<IDispatch*>(this);
         AddRef();
         return S_OK;
      }
      *ppv = nullptr;
      return E_NOINTERFACE;
   }
   ULONG STDMETHODCALLTYPE AddRef() override { return InterlockedIncrement(&m_ref); }
   ULONG STDMETHODCALLTYPE Release() override
   {
      const ULONG r = InterlockedDecrement(&m_ref);
      if (r == 0)
         delete this;
      return r;
   }
   HRESULT STDMETHODCALLTYPE GetTypeInfoCount(UINT* n) override { return m_inner->GetTypeInfoCount(n); }
   HRESULT STDMETHODCALLTYPE GetTypeInfo(UINT i, LCID l, ITypeInfo** t) override { return m_inner->GetTypeInfo(i, l, t); }

   HRESULT STDMETHODCALLTYPE GetIDsOfNames(REFIID riid, LPOLESTR* names, UINT n, LCID l, DISPID* ids) override
   {
      HRESULT hr = m_inner->GetIDsOfNames(riid, names, n, l, ids);
      const std::string name = Utf8(names[0]);
      if (hr == DISP_E_UNKNOWNNAME && n >= 1)
      {
         // Nom inconnu du moteur : un numéro à nous ; l'appel répondra sans erreur.
         auto it = m_unknownIds.find(name);
         if (it == m_unknownIds.end())
            it = m_unknownIds.emplace(name, kUnknownBase + static_cast<DISPID>(m_unknownIds.size())).first;
         ids[0] = it->second;
         for (UINT i = 1; i < n; i++)
            ids[i] = DISPID_UNKNOWN;
         hr = S_OK;
      }
      if (SUCCEEDED(hr))
         m_names[ids[0]] = name;
      return hr;
   }

   HRESULT STDMETHODCALLTYPE Invoke(DISPID id, REFIID riid, LCID l, WORD flags, DISPPARAMS* p, VARIANT* res, EXCEPINFO* e, UINT* a) override
   {
      g_calls++;
      const auto it = m_names.find(id);
      const std::string name = it != m_names.end() ? it->second : "#" + std::to_string(id);
      const CallTimer timer(name);
      HRESULT hr;
      if (id >= kUnknownBase && id < kUnknownBase + 0x10000)
      {
         g_events.Unsupported(name, "nom inconnu du moteur PuP : appel ignoré");
         if (res)
            VariantInit(res);
         hr = S_OK;
      }
      else
      {
         g_currentCall = name;
         DWORD code = 0;
         hr = GuardedInvoke(m_inner, id, riid, l, flags, p, res, e, a, &code);
         g_currentCall.clear();
         if (code != 0)
         {
            char buf[64];
            snprintf(buf, sizeof(buf), "faute 0x%08lx dans le moteur", static_cast<unsigned long>(code));
            g_events.Emit("erreur", "\"fonction\":" + JsonText(name) + ",\"message\":" + JsonText(buf));
         }
      }
      g_recorder.Write(m_number, name, flags, p, hr, res);
      return hr;
   }

private:
   static constexpr DISPID kUnknownBase = 0x7E000000;
   ULONG m_ref = 1;
   IDispatch* m_inner;
   int m_number;
   std::map<DISPID, std::string> m_names;
   std::map<std::string, DISPID> m_unknownIds;
};

// Fabrique : un objet du moteur par CreateObject de la table.
template <typename CreateFn>
class TableObjectFactory final : public IClassFactory
{
public:
   explicit TableObjectFactory(CreateFn create) : m_create(create) { }
   HRESULT STDMETHODCALLTYPE QueryInterface(REFIID riid, void** ppv) override
   {
      if (riid == IID_IUnknown || riid == IID_IClassFactory)
      {
         *ppv = static_cast<IClassFactory*>(this);
         return S_OK;
      }
      *ppv = nullptr;
      return E_NOINTERFACE;
   }
   ULONG STDMETHODCALLTYPE AddRef() override { return 2; }
   ULONG STDMETHODCALLTYPE Release() override { return 1; }
   HRESULT STDMETHODCALLTYPE LockServer(BOOL) override { return S_OK; }
   HRESULT STDMETHODCALLTYPE CreateInstance(IUnknown* outer, REFIID riid, void** ppv) override
   {
      *ppv = nullptr;
      if (outer)
         return CLASS_E_NOAGGREGATION;
      IDispatch* inner = m_create();
      if (!inner)
         return E_FAIL;
      TableObject* obj = new TableObject(inner, ++g_objects);
      const HRESULT hr = obj->QueryInterface(riid, ppv);
      obj->Release();
      g_events.Emit("objet", "\"numero\":" + std::to_string(g_objects));
      return hr;
   }

private:
   CreateFn m_create;
};

} // namespace cyberpup
