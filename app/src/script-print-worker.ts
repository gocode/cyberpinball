// Le fil qui calcule l'empreinte du script joué à côté d'une table (script-print.ts) : une demande en
// message, la réponse en message. À part du fil principal : relire le script d'un .vpx et refaire le
// correctif prend jusqu'à une seconde sur une borne. Regroupé dans son propre fichier à la fabrication
// (paquet-application.mjs, SEPARATE_SCRIPTS).

// La garde des liens physiques d'abord, comme dans les autres fils.
import './hardlink-guard';
import { parentPort } from 'node:worker_threads';
import { scriptPrintOf, type ScriptPrintAnswer, type ScriptPrintRequest } from './script-print';

parentPort!.on('message', (request: ScriptPrintRequest) => {
  let answer: ScriptPrintAnswer;
  try {
    answer = { id: request.id, print: scriptPrintOf(request.vpx, request.vbs) ?? null };
  } catch {
    answer = { id: request.id, print: null, failed: true };
  }
  parentPort!.postMessage(answer);
});
