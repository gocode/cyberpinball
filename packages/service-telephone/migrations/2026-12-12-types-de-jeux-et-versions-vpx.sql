-- Types de jeux et versions de VPX dans les lots de statistiques (option « tables » de la borne) : deux colonnes, rangées dans la
-- ligne du lot (aucune écriture de plus par envoi). Additive : les lignes existantes gardent NULL (« la borne ne le comptait pas »,
-- jamais « zéro »).
-- À appliquer AVANT de déployer le Worker (son INSERT nomme ces colonnes). NON rejouable : SQLite n'a pas ADD COLUMN IF NOT EXISTS ;
-- une base neuve créée par schema.sql les a déjà, la migration ne s'y applique pas.
ALTER TABLE stats_lots ADD COLUMN gt TEXT;
ALTER TABLE stats_lots ADD COLUMN vx TEXT;
