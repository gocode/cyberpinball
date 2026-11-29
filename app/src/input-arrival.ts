// Au démarrage, au bout de combien de temps le clavier et les boutons arrivent-ils chez nous ?
//
// Un joueur (0.2.4, cartes DudesCab) et une autre borne ont le même symptôme : les boutons ne répondent pas
// pendant un moment après le lancement, puis tout marche. Rien n'était noté : on ne pouvait pas
// mesurer ce moment. Le journal dit maintenant, une fois chacun, quand le premier appui du clavier
// et du joystick est arrivé à une fenêtre de Cyber Pinball, et quand un appui du joystick est perdu
// (aucune fenêtre active, premier plan à qui) : une ligne par tenant du premier plan, jamais une
// par appui. Aucun import d'electron : testé seul (premier-plan-demarrage.test.ts).

/** Au plus autant de tenants du premier plan signalés : le reste n'apprendrait rien de plus. */
const MAX_HOLDERS_REPORTED = 8;

type Log = (line: string) => void;

let keyboardSeen = false;
let buttonSeen = false;
let lost = 0;
let recovered = 0;
const reportedBack = new Set<string>();
const reportedLost = new Set<string>();

function seconds(): string {
  return process.uptime().toFixed(1);
}

/** Premier appui du clavier arrivé à une fenêtre de Cyber Pinball (key-input.ts). */
export function keyboardArrived(log: Log = (line) => console.log(line)): void {
  if (keyboardSeen) return;
  keyboardSeen = true;
  log(`Démarrage : premier appui du clavier reçu ${seconds()} s après le lancement.`); // i18n-ignore : journal
}

/**
 * Un appui du joystick remis à une fenêtre. `recoveredFrom` : aucune fenêtre n'était active, le
 * premier plan était au bureau (joystick-input.ts) : l'appui est remis quand même.
 */
export function buttonDelivered(recoveredFrom?: string, log: Log = (line) => console.log(line)): void {
  if (recoveredFrom) {
    recovered++;
    if (!reportedBack.has(recoveredFrom) && reportedBack.size < MAX_HOLDERS_REPORTED) {
      reportedBack.add(recoveredFrom);
      log(`Joystick : aucune fenêtre de Cyber Pinball active, premier plan à ${recoveredFrom} ; l'appui est remis au front-end et le premier plan repris (${seconds()} s après le lancement).`); // i18n-ignore : journal
    }
  }
  if (buttonSeen) return;
  buttonSeen = true;
  const before = lost ? ` (${lost} appui(s) perdu(s) avant)` : ''; // i18n-ignore : journal
  log(`Démarrage : premier appui du joystick remis à une fenêtre ${seconds()} s après le lancement${before}.`); // i18n-ignore : journal
}

/** Un appui du joystick qu'une fenêtre aurait pris, jeté : aucune fenêtre active et le premier plan n'est pas au bureau. */
export function buttonLost(holder: string, log: Log = (line) => console.warn(line)): void {
  lost++;
  if (reportedLost.has(holder) || reportedLost.size >= MAX_HOLDERS_REPORTED) return;
  reportedLost.add(holder);
  log(`Joystick : appui du joystick perdu : aucune fenêtre de Cyber Pinball active, premier plan à ${holder} (${seconds()} s après le lancement).`); // i18n-ignore : journal
}

/** Pour les essais : le compte des appuis perdus et repris. */
export function arrivalCounts(): { lost: number; recovered: number } {
  return { lost, recovered };
}
