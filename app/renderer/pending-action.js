// Action validée qui n'a pas fini (app/src/pending-action.ts) : la page le montre, au même endroit sur
// tous les écrans de Cyber Pinball qui dessinent eux-mêmes leur contenu.
//
// - L'élément validé est connu (`pending.target` = la valeur de son `data-pending-id`) : un petit
//   anneau tourne en fin de ligne et la ligne s'éteint un peu ; rien ne bouge, rien ne se superpose.
// - Sinon : une pastille discrète dans le coin bas droit, au-dessus du bandeau d'aide.
//
// Aucun média du joueur n'est dessiné par ces pages (écrans de réglages, de l'assistant et des
// écrans pleins du front-end) : l'indicateur n'y recouvre rien. Les écrans qui montrent un média
// choisi par le joueur (chargement, plateau) n'appellent pas CyberPending.

window.CyberPending = (() => {
  function spinner() {
    const ring = document.createElement('span');
    ring.className = 'cp-spin';
    ring.setAttribute('aria-hidden', 'true');
    return ring;
  }

  /** Retire ce que `mark` a posé : une page qui met à jour son dessin sur place appelle `clear` d'abord. */
  function clear(root) {
    root.querySelectorAll('.cp-chip').forEach((node) => node.remove());
    root.querySelectorAll('.cp-spin').forEach((node) => node.remove());
    root.querySelectorAll('.cp-target').forEach((node) => {
      node.classList.remove('cp-target');
      node.removeAttribute('aria-busy');
    });
  }

  /**
   * À appeler une fois l'écran dessiné. `pending` : { label, target? } de l'état reçu, ou rien.
   * @param {HTMLElement} root       ce qui vient d'être dessiné
   * @param {{label: string, target?: string} | undefined} pending
   */
  function mark(root, pending) {
    clear(root);
    if (!pending) return;
    const target =
      pending.target === undefined
        ? undefined
        : [...root.querySelectorAll('[data-pending-id]')].find((node) => node.dataset.pendingId === pending.target);
    if (target) {
      target.classList.add('cp-target');
      target.setAttribute('aria-busy', 'true');
      // L'anneau est posé en absolu, au bord de la ligne : il ne change pas sa mise en page.
      if (getComputedStyle(target).position === 'static') target.style.position = 'relative';
      target.append(spinner());
      return;
    }
    const chip = document.createElement('div');
    chip.className = 'cp-chip';
    chip.setAttribute('role', 'status');
    const text = document.createElement('span');
    text.textContent = pending.label;
    chip.append(spinner(), text);
    root.append(chip);
  }

  return { mark, clear };
})();
