// Le fil du relevé des tables (table-survey.ts) : la demande en workerData, le résultat en un
// message. Un échec remonte au processus principal par l'événement « error ». Regroupé dans son
// propre fichier à la fabrication (paquet-application.mjs, SEPARATE_SCRIPTS).

// La garde des liens physiques d'abord : le relevé peut garder un script lu (cache\scripts.json).
import './hardlink-guard';
import { parentPort, workerData } from 'node:worker_threads';
import { setLanguage } from '@cyberpinball/core';
import { runSurvey, type SurveyRequest } from './table-survey';

const request = workerData as SurveyRequest;
setLanguage(request.language);
void runSurvey(request).then(
  (result) => parentPort!.postMessage(result),
  (error: unknown) => {
    // Relancée hors de la promesse : le processus principal la reçoit (« error ») et reprend le relevé.
    setImmediate(() => {
      throw error;
    });
  },
);
