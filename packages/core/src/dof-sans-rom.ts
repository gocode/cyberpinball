// Ce que fera le DOF d'une table sans ROM PinMAME. Le plugin DOF de VPX ne démarre que pour une ROM, mais
// Cyber Pinball relaie ces tables à la configuration DOF de la borne quand elle a une ligne à leur nom, et
// joue sinon ses effets sur les bandes de LED : l'ancien avis « les LED resteront éteintes » était devenu faux.

import { dofRomNumbers, type DofSetup } from './dof';
import type { Finding, ScriptFacts } from './doctor';
import { t } from './i18n';

/** Undefined : la configuration DOF de la borne connaît la table (ligne à son nom B2S), rien à annoncer. */
export function romlessDofFinding(script: ScriptFacts, dof: DofSetup): Finding | undefined {
  if (script.b2sName && dofRomNumbers(dof.ini, script.b2sName).length) return undefined;
  return {
    code: 'dofNoPinmame',
    severity: 'info',
    title: t('DOF limité sur cette table'),
    detail: t('La table n’utilise pas de ROM PinMAME et ta configuration DOF n’a pas de ligne à son nom : les contacteurs resteront au repos. Seules les bandes de LED peuvent réagir, avec les effets de Cyber Pinball (réglage « Effets LED des tables sans ROM »).'),
  };
}
