#!/bin/sh
# Installe cp-quotas (alerte des quotas Cloudflare) sur le VPS. A LANCER SEULEMENT APRES ACCORD EXPLICITE DU PROPRIETAIRE, en root
# (sudo sh installer-quotas.sh), depuis le dossier qui contient les fichiers. Rejouable. Ne touche ni a la boutique, ni a Caddy,
# ni aux autres services. Ne cree AUCUN secret : jeton et adresse de ping se posent a la main ensuite (services/quotas.md).
# Retour arriere : voir « Retirer » dans services/quotas.md.
set -eu
[ "$(id -u)" = 0 ] || { echo "a lancer avec sudo"; exit 1; }
getent passwd cpquotas >/dev/null || adduser --system --group --home /var/lib/cp-quotas --no-create-home --shell /usr/sbin/nologin cpquotas
install -d -o cpquotas -g cpquotas -m 0750 /var/lib/cp-quotas
install -d -o root -g root -m 0755 /opt/cp-quotas
install -m 0644 quotas.mjs /opt/cp-quotas/
install -d -o cpquotas -g cpquotas -m 0750 /etc/cp-quotas
[ -e /etc/cp-quotas/quotas.env ] || install -o cpquotas -g cpquotas -m 0600 quotas.env.exemple /etc/cp-quotas/quotas.env
install -m 0644 cp-quotas.service cp-quotas.timer /etc/systemd/system/
systemctl daemon-reload
echo "installe (rien d'active). Reste : jeton et ping dans /etc/cp-quotas/quotas.env, essai « verifier », puis : systemctl enable --now cp-quotas.timer"
