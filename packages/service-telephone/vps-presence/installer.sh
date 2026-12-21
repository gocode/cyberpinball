#!/bin/sh
# Installe le service cp-presence sur le VPS. A LANCER SEULEMENT APRES ACCORD EXPLICITE DU PROPRIETAIRE, en root
# (sudo sh vps-presence/installer.sh), depuis le dossier packages/service-telephone copie tel quel sur le VPS (l'arbre est reproduit dans /opt/cp-presence,
# les imports relatifs restent donc ceux du depot). Rejouable. Ne touche ni a la boutique, ni a Caddy, ni aux autres services. Ne cree AUCUN secret.
# Retour arriere : voir « Retirer » dans services/presence.md.
set -eu
[ "$(id -u)" = 0 ] || { echo "a lancer avec sudo"; exit 1; }
ici="$(cd "$(dirname "$0")" && pwd)"
racine="$(dirname "$ici")"
getent passwd cppresence >/dev/null || adduser --system --group --home /var/lib/cp-presence --no-create-home --shell /usr/sbin/nologin cppresence
install -d -o cppresence -g cppresence -m 0750 /var/lib/cp-presence
install -d -o root -g root -m 0755 /opt/cp-presence /opt/cp-presence/vps-presence /opt/cp-presence/catalogue-vps /opt/cp-presence/vps-stats
install -m 0644 "$ici/base.mjs" "$ici/service.mjs" "$ici/serveur.mjs" "$ici/sauvegarde.mjs" /opt/cp-presence/vps-presence/
install -m 0644 "$racine/statistiques.mjs" "$racine/schema.sql" /opt/cp-presence/
install -m 0644 "$racine/catalogue-vps/base.mjs" /opt/cp-presence/catalogue-vps/
install -m 0644 "$racine/vps-stats/lecture-stats.mjs" /opt/cp-presence/vps-stats/
install -d -o cppresence -g cppresence -m 0750 /etc/cp-presence
[ -e /etc/cp-presence/presence.env ] || install -o cppresence -g cppresence -m 0600 "$ici/presence.env.exemple" /etc/cp-presence/presence.env
install -m 0644 "$ici/cp-presence.service" "$ici/cp-presence-sauvegarde.service" "$ici/cp-presence-sauvegarde.timer" /etc/systemd/system/
systemctl daemon-reload
echo "installe (rien n'est active). Reste : bloc Caddy (Caddyfile.bloc) + DNS « presence » en orange, puis : systemctl enable --now cp-presence.service ; systemctl enable --now cp-presence-sauvegarde.timer"
