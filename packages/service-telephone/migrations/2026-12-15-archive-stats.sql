-- Accusé d'archivage des statistiques en direct : le VPS (service cp-stats) écrit ici, par la route signée
-- POST /api/archive/stats, jusqu'où il a archivé le détail (minute epoch, fin exclue). purgeStats n'efface le détail à la
-- minute / à l'heure que jusque-là, avec un plafond de 7 jours quoi qu'il arrive.
-- Sans effet sur les données existantes : à appliquer AVANT de déployer le Worker. Rejouable.
CREATE TABLE IF NOT EXISTS stats_archive_accuse (
  cle TEXT PRIMARY KEY,
  jusqua INTEGER NOT NULL,
  at INTEGER NOT NULL
) WITHOUT ROWID;
