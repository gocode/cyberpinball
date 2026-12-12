// Les scripts de la console partagent un même espace de noms : un identifiant déclaré deux fois empêche
// tout un fichier de se charger (l'onglet Invitations resté vide, 12/12/2026).
import { test } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

test('console d’administration : aucun nom déclaré deux fois entre ses scripts', () => {
  const dir = path.resolve(import.meta.dirname, '..', 'interne', 'gestion-retours');
  const files = [...fs.readFileSync(path.join(dir, 'index.html'), 'utf8').matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]);
  // Mis bout à bout, comme le navigateur les voit : la compilation seule, rien n'est exécuté.
  new vm.Script(files.map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n;\n'));
});
