#!/bin/sh
# Installe le service du registre du Catalogue sur le VPS (Debian). A lancer en root, depuis le dossier packages/service-telephone copie sur le serveur.
# Ne touche ni au DNS, ni au Caddyfile : le bloc de Caddyfile.bloc s'ajoute a la main (puis `systemctl reload caddy`).
set -eu
SRC="${1:?usage: installer.sh <dossier service-telephone>}"
id cpcatalogue >/dev/null 2>&1 || useradd --system --home /var/lib/cp-catalogue --shell /usr/sbin/nologin cpcatalogue
install -d -o cpcatalogue -g cpcatalogue -m 750 /var/lib/cp-catalogue
install -d -o root -g root -m 755 /opt/cp-catalogue/catalogue-vps
install -d -o root -g cpcatalogue -m 750 /etc/cp-catalogue
install -m 644 "$SRC/catalogue.mjs" "$SRC/catalogue-avis.mjs" "$SRC/catalogue-images.mjs" "$SRC/catalogue-packs.mjs" "$SRC/catalogue-modifs.mjs" "$SRC/schema.sql" /opt/cp-catalogue/
# serveur.mjs importe ../catalogue.mjs et ../schema.sql : meme arborescence que le depot.
install -m 644 "$SRC"/catalogue-vps/*.mjs /opt/cp-catalogue/catalogue-vps/
[ -f /etc/cp-catalogue/catalogue.env ] || install -m 640 -o root -g cpcatalogue "$SRC/catalogue-vps/catalogue.env.exemple" /etc/cp-catalogue/catalogue.env
install -m 644 "$SRC"/catalogue-vps/cp-catalogue*.service "$SRC"/catalogue-vps/cp-catalogue*.timer /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now cp-catalogue.service cp-catalogue-sauvegarde.timer
sleep 2
curl -fsS http://127.0.0.1:8098/sante && echo
