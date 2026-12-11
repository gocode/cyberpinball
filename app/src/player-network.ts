// Le réseau des bornes du joueur actif : une seule identité en ligne à la fois par borne, et aucune avant le choix.
// Retour d'essai (10/12/2026) : les deux profils d'une borne se voyaient en ligne, jusque sur « Qui joue ? ». Le réseau
// démarrait avec le dernier profil avant que le joueur ait choisi, et restait annoncé tant que « Qui joue ? » était là.
// Règle : le réseau tourne seulement quand le choix du joueur est fait ; dès que « Qui joue ? » revient, il s'arrête
// (la liaison tombe, la balise du réseau local se tait, les amis voient le départ) ; un changement de profil l'arrête
// (dispose des services) puis le relance pour le profil choisi.

export interface PlayerNetworkHost {
  /** « Qui joue ? » demandé ou ouvert : le joueur n'a pas (encore) choisi. */
  choosing(): boolean;
  /** Démarre le réseau du joueur actif (et ce qui en dépend). */
  start(): Promise<void>;
  /** Arrête le réseau du joueur actif. */
  stop(): Promise<void>;
}

export interface PlayerNetwork {
  /** Met le réseau d'accord avec l'état du choix : le démarre ou l'arrête au besoin. Sans effet s'il est déjà d'accord. */
  sync(): Promise<void>;
  /** Les services du joueur viennent d'être refaits (changement de profil) : l'ancien réseau est arrêté, rien ne tourne encore. */
  renewed(): void;
  /** Un réseau tourne pour le joueur actif. */
  running(): boolean;
}

export function createPlayerNetwork(host: PlayerNetworkHost): PlayerNetwork {
  let on = false;
  let working = false;
  let again = false;

  async function sync(): Promise<void> {
    if (working) {
      again = true;
      return;
    }
    working = true;
    try {
      do {
        again = false;
        const wanted = !host.choosing();
        if (wanted && !on) {
          on = true;
          await host.start();
        } else if (!wanted && on) {
          on = false;
          await host.stop();
        }
      } while (again);
    } finally {
      working = false;
    }
  }

  return {
    sync,
    renewed: () => {
      on = false;
    },
    running: () => on,
  };
}
