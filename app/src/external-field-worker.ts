// Le fil qui lit le champ ayant le clavier dans la fenêtre d'un autre programme (external-field.ts) :
// une demande (le processus d'Edge) en message, la réponse en message. À part du fil principal : un
// Edge figé fait attendre UI Automation, jamais la borne. Regroupé dans son propre fichier à la
// fabrication (paquet-application.mjs, SEPARATE_SCRIPTS).

import { parentPort } from 'node:worker_threads';
import { focusedFieldOf } from '@cyberpinball/win-displays';

parentPort!.on('message', (request: { id: number; pid: number }) => {
  let kind: ReturnType<typeof focusedFieldOf>;
  try {
    kind = focusedFieldOf(request.pid);
  } catch {
    kind = undefined;
  }
  parentPort!.postMessage({ id: request.id, kind: kind ?? null });
});
