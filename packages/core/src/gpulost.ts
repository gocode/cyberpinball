// La carte graphique perdue par Windows pendant une partie (rapports d'un joueur du 23/12/2026, RTX 3080 Ti et
// GTX 1050 : Star Trek TNG deux fois, Die Hard Trilogy, puis Indiana Jones). Le moteur de rendu de VPX écrit alors
// « BGFX FATAL 4: Device is lost … DXGI_ERROR_DEVICE_REMOVED (DXGI_ERROR_DEVICE_HUNG) » et s'arrête par abort() :
// Windows ne garde que 0xC0000409, qui ne dit rien au joueur. Ici, la règle qui reconnaît ce cas dans le journal,
// pour toute table, et le conseil de pilote qui va avec les cartes de la borne.

import { t } from './i18n';

const LOST = /\bBGFX FATAL\b.*\bDevice is lost\b|\bDXGI_ERROR_(?:DEVICE_(?:REMOVED|HUNG|RESET)|DRIVER_INTERNAL_ERROR)\b/;

/**
 * La raison donnée par Windows (« DXGI_ERROR_DEVICE_HUNG », la plus précise de la ligne), ou « Device is lost » sans
 * elle ; undefined quand la carte n'a pas été perdue. Seul le dernier lancement du journal compte : VPX y ajoute les
 * parties l'une après l'autre.
 */
export function vpxDeviceLost(lines: readonly string[]): string | undefined {
  const start = lines.findLastIndex((l) => /\bStarting VPX\b|\bLoadGameFromFilename\b/.test(l));
  const line = lines.slice(start + 1).findLast((l) => LOST.test(l));
  if (line === undefined) return undefined;
  return line.match(/\bDXGI_ERROR_[A-Z_]+/g)?.at(-1) ?? 'Device is lost';
}

/** Dernière série de pilotes NVIDIA qui gère les GeForce GTX 750, 900 et 10 (retirées de la série 590, décembre 2025). */
export const NVIDIA_LEGACY_BRANCH = 580;

/**
 * La première carte de la borne que les pilotes NVIDIA récents ne gèrent plus (« GeForce GTX 1050 »). Une seule suffit :
 * toutes les GeForce d'un PC partagent le même pilote, et une vieille carte sert souvent au fronton ou au topper.
 */
export function legacyNvidiaCard(names: readonly string[]): string | undefined {
  return names.find((n) => /\bGeForce (?:GTX? )?(?:745|750|9\d\d|10\d\d)(?:M|MX)?\b/i.test(n))?.replace(/^NVIDIA\s+/i, '');
}

/**
 * Le conseil pour un pilote ancien, quand « installe le pilote récent » priverait d'image une carte de la borne ;
 * undefined pour une carte d'un autre fabricant, ou quand toutes sont encore gérées.
 */
export function legacyDriverAdvice(gpu: string, gpus: readonly string[]): string | undefined {
  const legacy = /\b(?:NVIDIA|GeForce)\b/i.test(gpu) ? legacyNvidiaCard(gpus) : undefined;
  return legacy && t('Plus de deux ans : installe un pilote NVIDIA de la série {branch}, la dernière qui gère ta {gpu}.', { branch: NVIDIA_LEGACY_BRANCH, gpu: legacy });
}

/** Les phrases de l'écran d'arrêt : ce qui s'est passé, puis quoi essayer, dans l'ordre. */
export function deviceLostLines(reason: string, gpus: readonly string[] = []): string[] {
  const legacy = legacyNvidiaCard(gpus);
  return [
    t('Windows a perdu le contact avec la carte graphique pendant que VPX dessinait la table ({reason}). Si d’autres tables s’arrêtent ainsi, la table n’est pas en cause.', { reason }),
    t('À essayer, dans l’ordre : installer un autre pilote de la carte graphique (installation propre), couper l’overclocking et les surcouches, puis vérifier la température de la carte.'),
    ...(legacy ? [t('Prends un pilote NVIDIA de la série {branch} : c’est la dernière qui gère ta {gpu}.', { branch: NVIDIA_LEGACY_BRANCH, gpu: legacy })] : []),
  ];
}
