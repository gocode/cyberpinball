-- Migration du 15/12/2026 : rattrapage des PC de dépôt. Les comptes créés avant la table cat_depots_pc (14/12/2026)
-- n'y ont aucune ligne : le service refuse alors tout dépôt ("pc-depot") et la borne ne retrouve jamais le droit
-- de publier. Pour chaque compte sans PC de dépôt, on y inscrit les PC que son invitation a ouverts. C'est sûr : ces
-- PC ne sont que ceux où le créateur invité a lui-même saisi sa clé d'invitation (personnelle, un nombre limité de
-- PC), et le compte n'a pu être créé que depuis l'un d'eux ; aucun PC étranger n'entre. Le créateur peut ensuite
-- restreindre le droit à un seul PC (la récupération par clé d'accès, "ce PC seul dépose"). Un compte dont
-- l'invitation n'a ouvert aucun PC reste sans ligne : la console le signale ("sans PC de dépôt").
-- Rejouable sans rien changer (INSERT OR IGNORE, seulement les comptes sans ligne). Application, depuis
-- packages/service-telephone, après une sauvegarde D1 :
--   npx wrangler d1 execute cyberpinball-retours --remote --file migrations/2026-12-15-catalogue-depots-rattrapage.sql
-- Ce n'est PAS dans schema.sql : rejouée à chaque mise en ligne, elle rendrait le droit à un PC que son joueur a oublié.

INSERT OR IGNORE INTO cat_depots_pc (compte, borne, at)
SELECT c.id, p.borne, c.cree
FROM cat_comptes c
JOIN cat_invitations_pc p ON p.invitation = c.invitation
WHERE NOT EXISTS (SELECT 1 FROM cat_depots_pc d WHERE d.compte = c.id);
