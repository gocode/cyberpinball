// Le fil d'une installation, plan et copie (install-plan.ts) : la demande en workerData, le résultat en un
// message. Un échec du calcul remonte au processus principal par l'événement « error ». Regroupé
// dans son propre fichier à la fabrication (paquet-application.mjs, SEPARATE_SCRIPTS).

// La garde des liens physiques d'abord, comme tout point d'entrée.
import './hardlink-guard';
import { parentPort, workerData } from 'node:worker_threads';
import { setLanguage } from '@cyberpinball/core';
import { runPlanJob, type PlanJob } from './install-plan';

const job = workerData as PlanJob;
parentPort!.postMessage({ started: true });
setLanguage(job.language);
parentPort!.postMessage({ result: runPlanJob(job, (progress) => parentPort!.postMessage({ progress })) });
