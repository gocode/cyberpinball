// Cyber Pup : inclus de force (/FI) avant plog. Hors de la configuration de VPX, plog en UTF-8 trouve deux conversions
// pour écrire un std::filesystem::path (MsgPluginManager.cpp) : celle-ci tranche.
#pragma once
#include <sstream>
#include <filesystem>
namespace plog { namespace detail {
inline void operator<<(std::ostringstream& stream, const std::filesystem::path& data) { static_cast<std::ostream&>(stream) << data.string(); }
} }
