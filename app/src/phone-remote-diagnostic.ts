// Télécommande du téléphone : pourquoi un téléphone n'arrive pas (rapport -Owwrmu4_s, 19/12/2026).
// Le QR code avait été affiché sept fois sans qu'aucun téléphone arrive, et le journal ne disait rien :
// les refus de la borne (adresse hors du réseau local, en-tête Host inconnu, origine) étaient muets.
// Ici, chaque refus laisse une ligne au journal, une seule par adresse et par cause ; une page servie
// sans liaison ensuite se note aussi (20 s) ; et un QR affiché 90 s sans aucune requête d'un téléphone
// fait afficher l'aide sur le bloc du QR (même Wi-Fi, pas de 4G, pas de Wi-Fi invité, pas d'isolation
// des appareils). Rien ici n'ouvre de réseau : le module ne fait que compter et écrire au journal ; les
// adresses y passent telles quelles, l'anonymisation des rapports (techsheet.ts, anonymizer) les masque.

/** Une page servie sans liaison ouverte ensuite dans ce délai est notée au journal. */
export const PAGE_WITHOUT_LINK_MS = 20_000;
/** Un QR affiché aussi longtemps sans requête d'un téléphone : l'aide s'affiche. */
export const QR_HELP_MS = 90_000;
/** Adresses et causes déjà journalisées, au plus (un réseau qui balaie la borne ne remplit pas la mémoire). */
const REMEMBERED_MAX = 200;

/** Pourquoi une requête ou une liaison est refusée. */
export type RemoteRefusal =
  | { cause: 'outside' }
  | { cause: 'host'; host: string }
  | { cause: 'port'; port: number; listening: number }
  | { cause: 'notready' }
  | { cause: 'method'; method: string }
  | { cause: 'path'; path: string }
  | { cause: 'origin'; origin: string; host: string }
  | { cause: 'full' };

/** L'adresse d'une requête, telle qu'on la journalise : sans le préfixe IPv6 d'une IPv4 (::ffff:). */
export function cleanAddress(address: string | undefined): string {
  return address ? address.replace(/^::ffff:/i, '') : 'inconnue'; // i18n-ignore : journal
}

/** Texte venu du réseau (en-tête Host, origine) : court, sans caractère de contrôle, pour le journal. */
export function cleanText(value: unknown, max = 60): string {
  const text = String(value ?? '').replace(/\p{Cc}/gu, '?');
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

/** La phrase de la cause, pour le journal (sans l'adresse). */
export function refusalText(r: RemoteRefusal): string {
  switch (r.cause) {
    case 'outside':
      return "adresse hors du réseau local : le téléphone n'est pas sur le même réseau que la borne (4G, Wi-Fi invité, autre box)"; // i18n-ignore : journal
    case 'host':
      return `en-tête Host « ${cleanText(r.host)} » : ni une adresse de la borne ni son nom .local`; // i18n-ignore : journal
    case 'port':
      return `port ${r.port} demandé, la borne écoute sur le ${r.listening}`; // i18n-ignore : journal
    case 'notready':
      return "la borne n'écoute pas encore"; // i18n-ignore : journal
    case 'method':
      return `méthode ${cleanText(r.method, 12)} non permise`; // i18n-ignore : journal
    case 'path':
      return `chemin « ${cleanText(r.path)} » inconnu pour une liaison`; // i18n-ignore : journal
    case 'origin':
      return `origine « ${cleanText(r.origin)} » différente de la page (${cleanText(r.host)})`; // i18n-ignore : journal
    case 'full':
      return 'trop de liaisons ouvertes'; // i18n-ignore : journal
  }
}

export interface RemoteDiagnosticOptions {
  log: (line: string) => void;
  now?: () => number;
  pageMs?: number;
  helpMs?: number;
}

export function createRemoteDiagnostic(opts: RemoteDiagnosticOptions) {
  const now = opts.now ?? Date.now;
  const pageMs = opts.pageMs ?? PAGE_WITHOUT_LINK_MS;
  const helpMs = opts.helpMs ?? QR_HELP_MS;
  /** Une ligne par adresse et par cause : « adresse|cause ». */
  const said = new Set<string>();
  /** Pages servies, par adresse, et l'heure ; retirées dès qu'une liaison s'ouvre ou qu'elles sont notées. */
  const pages = new Map<string, number>();
  let qrSince: number | undefined;
  let heard = false;
  let helped = false;

  function once(key: string, line: string): void {
    if (said.has(key)) return;
    if (said.size >= REMEMBERED_MAX) said.clear();
    said.add(key);
    opts.log(line);
  }

  return {
    /** Une requête (ou une connexion) d'un téléphone est arrivée : l'aide du QR n'a plus lieu d'être. */
    heard(): void {
      heard = true;
    },
    /** Une requête refusée : sa ligne de journal, une fois par adresse et par cause. */
    refused(address: string | undefined, why: RemoteRefusal): void {
      // Une adresse d'Internet qui frappe n'est pas le téléphone du joueur : l'aide du QR reste due.
      if (why.cause !== 'outside') heard = true;
      const from = cleanAddress(address);
      once(`${from}|${why.cause}`, `Télécommande : requête de ${from} refusée, ${refusalText(why)}.`); // i18n-ignore : journal
    },
    /** La page du téléphone est servie à `address` : une liaison doit suivre. */
    pageServed(address: string | undefined): void {
      heard = true;
      const from = cleanAddress(address);
      if (!pages.has(from)) pages.set(from, now());
    },
    /** Une liaison s'ouvre depuis `address` : la page a rempli son rôle. */
    linked(address: string | undefined): void {
      heard = true;
      pages.delete(cleanAddress(address));
    },
    /** Le bloc du QR est affiché : l'horloge de l'aide part au premier affichage. */
    qrShown(): void {
      qrSince ??= now();
    },
    /** Le QR n'est plus affiché (téléphone connecté, écoute arrêtée) : tout repart de zéro. */
    reset(): void {
      qrSince = undefined;
      heard = false;
      helped = false;
      pages.clear();
      said.clear();
    },
    /** À chaque battement : les pages restées sans liaison, puis l'aide du QR. */
    tick(): void {
      const t = now();
      for (const [from, at] of pages) {
        if (t - at < pageMs) continue;
        pages.delete(from);
        once(`${from}|page`, `Télécommande : ${from} a ouvert la page du téléphone mais aucune liaison ne s'est ouverte en ${Math.round(pageMs / 1000)} s (page sans JavaScript, navigateur ou réseau qui bloque la liaison WebSocket).`); // i18n-ignore : journal
      }
      if (!helped && !heard && qrSince !== undefined && t - qrSince >= helpMs) {
        helped = true;
        opts.log(`Télécommande : QR code affiché depuis ${Math.round(helpMs / 1000)} s sans aucune requête d'un téléphone (même Wi-Fi que la borne ? ni 4G, ni Wi-Fi invité, ni isolation des appareils sur la box).`); // i18n-ignore : journal
      }
    },
    /** L'aide s'affiche sur le bloc du QR : 90 s sans requête, et tant qu'aucun téléphone ne s'est fait entendre. */
    helpDue(): boolean {
      return helped && !heard;
    },
  };
}

export type RemoteDiagnostic = ReturnType<typeof createRemoteDiagnostic>;
