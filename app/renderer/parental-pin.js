/* Saisie locale. Le processus principal ne transmet que le chiffre actif et les cases masquées. */
(() => {
  const root = document.getElementById('parental-pin');
  const make = (tag, className, text) => {
    const node = document.createElement(tag);
    node.className = className;
    if (text) node.textContent = text;
    return node;
  };
  const panel = make('section', 'parental-pin-panel');
  const title = make('h2', 'parental-pin-title');
  const digits = make('div', 'parental-pin-digits');
  const boxes = Array.from({ length: 4 }, () => make('span', 'parental-pin-digit'));
  const status = make('p', 'parental-pin-status');
  const hint = make('p', 'parental-pin-hint');
  digits.append(...boxes);
  status.setAttribute('aria-live', 'polite');
  const help = make('p', 'parental-pin-help');
  panel.append(title, digits, status, help, hint);
  root.append(panel);
  let portrait;
  window.CyberParentalPin = (view) => {
    root.hidden = !view;
    if (!view) {
      boxes.forEach((box) => { box.textContent = ''; });
      return;
    }
    // Le PIN des profils prend la taille de ses maquettes (profils.css) ; le contrôle parental garde la sienne.
    panel.classList.toggle('parental-pin-profile', !!view.profile);
    title.textContent = view.title;
    // Le PIN d'un profil (pin-entry.ts) montre à qui il est ; le contrôle parental n'a ni avatar ni aide.
    portrait?.remove();
    portrait = view.avatar && avatarNode(view.avatar, 'parental-pin-avatar');
    if (portrait) panel.prepend(portrait);
    help.textContent = view.help || '';
    help.hidden = !view.help;
    hint.textContent = view.hint;
    status.textContent = view.status || '';
    for (const [index, box] of boxes.entries()) {
      box.textContent = view.digits[index];
      box.classList.toggle('parental-pin-current', index === view.index);
    }
  };
})();
