// Fluidité de l'écran des tables, relevée par le rendu du plateau pendant le défilement
// (renderer/cadence-ecran.js) et écrite au journal (21/11/2026) : les mesures de la roue venaient
// d'un PC de développement, celles-ci viennent de chaque borne. Une ligne par minute d'activité au
// plus, et une en quittant l'écran des tables.

/** Ce que le rendu envoie (cadence-ecran.js) ; tout est relu et borné : il vient d'une page. */
export interface ScreenPace {
  frames: number;
  slow: number;
  worst: number;
  seconds: number;
  usual: number;
  width: number;
  height: number;
}

const num = (v: unknown, max: number): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.min(v, max) : 0);
const fr = (v: number, digits = 0) => v.toLocaleString('fr-FR', { maximumFractionDigits: digits }); // i18n-ignore : journal en français

/** Ligne du journal ; undefined si le relevé est vide ou illisible. */
export function screenPaceLine(raw: unknown): string | undefined {
  const p = (raw ?? {}) as Partial<Record<keyof ScreenPace, unknown>>;
  const frames = Math.round(num(p.frames, 1e7));
  if (!frames) return undefined;
  const slow = Math.round(num(p.slow, frames));
  const worst = Math.round(num(p.worst, 1e6));
  const seconds = num(p.seconds, 1e6);
  const usual = num(p.usual, 1000);
  const hz = usual > 0 ? Math.round(1000 / usual) : 0;
  const width = Math.round(num(p.width, 1e5));
  const height = Math.round(num(p.height, 1e5));
  const share = Math.round((slow / frames) * 1000) / 10;
  return `Fluidité de l'écran des tables : ${fr(frames)} images en ${fr(seconds, 1)} s de défilement, ${fr(slow)} lentes (plus de 25 ms, ${fr(share, 1)} %), la plus longue ${fr(worst)} ms ; rythme habituel ${fr(usual, 1)} ms${hz ? ` (${hz} Hz)` : ''} ; plateau ${width} × ${height}.`; // i18n-ignore : journal
}

/**
 * Fluidité d'une fenêtre pendant le chargement d'une table (13/12/2026) : la vidéo et la musique du
 * chargement s'arrêtaient quelques secondes quand VPX ouvrait ses fenêtres. La ligne dit les arrêts
 * de plus de 100 ms (à quelle seconde du chargement, combien de temps) et le temps où la page s'est
 * crue cachée (recouverte) ; elle ne demande rien à la borne : le rendu compte ses images.
 */
export function loadingPaceLine(raw: unknown): string | undefined {
  const p = (raw ?? {}) as Record<string, unknown>;
  const frames = Math.round(num(p.frames, 1e7));
  const seconds = num(p.seconds, 1e6);
  // Un chargement de moins d'une seconde, ou une page qui n'a rien dessiné : rien à dire.
  if (!frames || seconds < 1) return undefined;
  const role = typeof p.role === 'string' && /^[a-z0-9-]{1,24}$/i.test(p.role) ? p.role : 'fenêtre'; // i18n-ignore : journal
  const list = (v: unknown): { at: number; ms: number }[] =>
    Array.isArray(v) ? v.slice(0, 8).map((e) => ({ at: num((e as { at?: unknown })?.at, 1e6), ms: num((e as { ms?: unknown })?.ms, 1e6) })) : [];
  const stalls = list(p.stalls);
  const hidden = list(p.hidden);
  const at = (e: { at: number; ms: number }) => `${fr(e.ms)} ms à ${fr(e.at / 1000, 1)} s`; // i18n-ignore : journal
  const stallCount = Math.round(num(p.stallCount, 1e7));
  const hiddenCount = Math.round(num(p.hiddenCount, 1e7));
  const stalled = stallCount ? `${fr(stallCount)} arrêt(s) de plus de 100 ms (${stalls.map(at).join(' ; ')}${stallCount > stalls.length ? ' ; …' : ''})` : 'aucun arrêt de plus de 100 ms'; // i18n-ignore : journal
  const covered = hiddenCount ? ` ; page crue cachée ${fr(hiddenCount)} fois, ${fr(num(p.hiddenMs, 1e7))} ms en tout (${hidden.map(at).join(' ; ')})` : ''; // i18n-ignore : journal
  // Vidéos et musiques dont le temps n'avançait plus alors qu'elles devaient jouer (renderer/cadence-ecran.js).
  const text = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/[^\p{L}\p{N} .:@_()+-]/gu, '').slice(0, max) : '');
  const mediaList = Array.isArray(p.media) ? p.media.slice(0, 8) : [];
  const mediaCount = Math.round(num(p.mediaCount, 1e5));
  const media = mediaList.length
    ? ` ; lecteurs figés : ${mediaList // i18n-ignore : journal
        .map((m) => {
          const e = (m ?? {}) as Record<string, unknown>;
          return `${text(e.name, 48) || '?'} ${fr(num(e.ms, 1e6))} ms à ${fr(num(e.at, 1e6) / 1000, 1)} s (prêt ${Math.round(num(e.ready, 4))}/4, réseau ${Math.round(num(e.net, 3))}, avance en tampon ${fr(num(e.buffered, 1e5), 1)} s${text(e.events, 120) ? `, événements ${text(e.events, 120)}` : ''})`; // i18n-ignore : journal
        })
        .join(' ; ')}${mediaCount > mediaList.length ? ' ; …' : ''}`
    : ''; // i18n-ignore : journal
  const width = Math.round(num(p.width, 1e5));
  const height = Math.round(num(p.height, 1e5));
  return `Fluidité du chargement (${role}) : ${fr(frames)} images en ${fr(seconds, 1)} s, la plus longue ${fr(Math.round(num(p.worst, 1e6)))} ms ; ${stalled}${covered}${media} ; ${width} × ${height}.`; // i18n-ignore : journal
}
