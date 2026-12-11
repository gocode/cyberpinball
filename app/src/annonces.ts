// Annonces différées : la seule porte par laquelle une annonce ou un écran qui s'ouvre tout seul, après un délai ou
// à la fin d'un travail de fond, prend la roue du joueur (statistiques d'usage, écran du pare-feu après une mise à
// jour…). Deux règles, partout les mêmes :
//  - côté joueur : jamais en pleine saisie, l'annonce attend que la roue soit au repos (ANNOUNCE_QUIET_MS sans entrée) ;
//  - côté essais : sous CYBERPINBALL_AUTOPILOT elle est coupée (une annonce minutée tombait en pleine combinaison de
//    touches d'un test et le faisait échouer, selon la charge de la machine) ; un test qui veut la voir la demande
//    avec CYBERPINBALL_ANNONCES=1.
// La garde annonces.test.ts refuse tout contournement : une nouvelle annonce différée passe par ici ou ne passe pas.

/** Temps sans aucune entrée avant que l'annonce ose s'afficher : jamais par-dessus une navigation ou une combinaison de flips. */
export const ANNOUNCE_QUIET_MS = 8_000;

/** Les annonces différées sont-elles permises ? Oui en jeu réel ; sous autopilote, seulement sur demande (CYBERPINBALL_ANNONCES=1). */
export function announcementsAllowed(env: NodeJS.ProcessEnv = process.env): boolean {
  return !env.CYBERPINBALL_AUTOPILOT || env.CYBERPINBALL_ANNONCES === '1';
}

/**
 * L'annonce unique : elle attend `firstDelayMs` (20 s) après le départ puis que la roue soit au repos (showNotice refuse
 * hors de la roue, idleFor dit depuis combien de temps personne n'a touché à rien), et réessaie toutes les 15 s, 40 fois au plus.
 */
export function createAnnouncer(ctx: {
  announced: () => boolean;
  markAnnounced: () => void;
  showNotice: (title: string, lines: string[]) => boolean;
  idleFor: () => number;
  title: () => string;
  lines: () => string[];
  /** Pour les tests : l'environnement lu par la porte (process.env par défaut), planificateur et délais. */
  env?: NodeJS.ProcessEnv;
  schedule?: (fn: () => void, ms: number) => unknown;
  cancel?: (handle: unknown) => void;
  firstDelayMs?: number;
  retryMs?: number;
}) {
  const schedule = ctx.schedule ?? ((fn, ms) => { const h = setTimeout(fn, ms); h.unref?.(); return h; });
  const cancel = ctx.cancel ?? ((h) => clearTimeout(h as NodeJS.Timeout));
  let handle: unknown;
  return {
    start(): void {
      if (!announcementsAllowed(ctx.env) || ctx.announced()) return;
      let tries = 0;
      const attempt = () => {
        tries += 1;
        if (ctx.idleFor() >= ANNOUNCE_QUIET_MS && ctx.showNotice(ctx.title(), ctx.lines())) return void ctx.markAnnounced();
        if (tries < 40) handle = schedule(attempt, ctx.retryMs ?? 15_000);
      };
      handle = schedule(attempt, ctx.firstDelayMs ?? 20_000);
    },
    stop(): void {
      if (handle !== undefined) cancel(handle);
    },
  };
}
