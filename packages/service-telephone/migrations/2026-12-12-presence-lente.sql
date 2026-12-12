-- Battements des bornes toutes les 15 minutes (ev.p = 15) : une table à part, pour que le service compte une borne une seule fois
-- sans toucher à stats_presence (les bornes déjà installées battent encore toutes les 3 minutes).
-- Sans effet sur les données existantes : à appliquer AVANT de déployer le Worker. Rejouable.
CREATE TABLE IF NOT EXISTS stats_presence_lente (
  m INTEGER NOT NULL,
  country TEXT NOT NULL,
  ver TEXT NOT NULL,
  n INTEGER NOT NULL,
  PRIMARY KEY (m, country, ver)
) WITHOUT ROWID;
