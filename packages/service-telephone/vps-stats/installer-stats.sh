#!/bin/sh
# Installe le service cp-stats (archive des statistiques) sur le VPS. A LANCER SEULEMENT APRES ACCORD EXPLICITE DU PROPRIETAIRE, en root
# (sudo sh installer-stats.sh), depuis le dossier qui contient les fichiers. Rejouable. Ne touche ni a la boutique, ni a Caddy,
# ni aux sauvegardes. Ne cree AUCUN secret : jeton, rclone.conf et cle publique du Worker se posent a la main ensuite (fiche).
# Retour arriere : voir « Retirer » dans services/stats.md.
set -eu
[ "$(id -u)" = 0 ] || { echo "a lancer avec sudo"; exit 1; }
getent passwd cpstats >/dev/null || adduser --system --group --home /var/lib/cp-stats --no-create-home --shell /usr/sbin/nologin cpstats
install -d -o cpstats -g cpstats -m 0750 /var/lib/cp-stats
install -d -o root -g root -m 0755 /opt/cp-stats
install -m 0644 cp-stats.mjs archive-stats.mjs lecture-stats.mjs /opt/cp-stats/
install -d -o cpstats -g cpstats -m 0750 /etc/cp-stats
[ -e /etc/cp-stats/stats.env ] || install -o cpstats -g cpstats -m 0600 stats.env.exemple /etc/cp-stats/stats.env
install -m 0644 cp-stats.service cp-stats.timer cp-stats-lecture.service /etc/systemd/system/
systemctl daemon-reload
echo "installe (le service de lecture par la console n'est PAS active : voir « Lecture par la console » dans services/stats.md). Reste : cle (generer-cle), jeton, rclone.conf, cle publique au Worker (fiche), puis : systemctl enable --now cp-stats.timer"
