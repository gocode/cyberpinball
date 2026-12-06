// Une page de règles (table-rules.ts) : sa source en bas, une feuille de règles qui se réduit pour
// tenir. Dessinée dans le livret (library.js) et pendant la partie (in-game-rules.js).
// libEl vient de la page, t() de i18n.js.

/** Source d'une page : le site ou la table, l'adresse, la langue du texte. */
function helpSource(h) {
  const foot = libEl('p', 'help-source');
  foot.append(libEl('span', 'help-source-name', h.source));
  if (h.english) foot.append(libEl('span', 'help-source-lang', t('en anglais')));
  if (h.url) foot.append(libEl('span', 'help-source-url', h.url.replace(/^https?:\/\//, '')));
  return foot;
}

/** Page d'une feuille de règles : ses parties, la taille du texte réduite jusqu'à ce qu'elles tiennent. */
function renderRuleText(h) {
  const box = libEl('article', 'rule-text');
  const head = libEl('header', 'rule-head');
  head.append(libEl('h2', '', h.title));
  if (h.parts > 1) head.append(libEl('span', 'rule-part', t('{part} sur {parts}', { part: h.part, parts: h.parts })));
  const body = libEl('div', 'rule-body');
  for (const block of h.blocks) {
    if (block.heading) body.append(libEl(block.level > 2 ? 'h4' : 'h3', '', block.more ? t('{heading} (suite)', { heading: block.heading }) : block.heading));
    for (const line of block.lines) {
      const bullet = line.startsWith('• ');
      body.append(libEl('p', bullet ? 'rule-bullet' : '', bullet ? line.slice(2) : line));
    }
  }
  box.append(head, body, helpSource(h));
  requestAnimationFrame(() => fitRuleText(body));
  return box;
}

/** Réduit le texte tant qu'il déborde, sans passer sous 20 px à 1080 (1,86vmin). */
function fitRuleText(body) {
  if (!body.isConnected) return;
  const floor = (Math.min(innerWidth, innerHeight) * 1.86) / 100;
  // En colonnes (écran en largeur), le surplus part à droite ; sinon, en bas.
  const over = () => body.scrollHeight > body.clientHeight + 1 || body.scrollWidth > body.clientWidth + 1;
  body.style.fontSize = '';
  let size = parseFloat(getComputedStyle(body).fontSize);
  while (over() && size > floor) {
    size = Math.max(floor, size * 0.94);
    body.style.fontSize = `${size}px`;
  }
  body.classList.toggle('rule-overflows', over());
  // Police pas encore chargée (fenêtre neuve, comme en pleine partie) : à remesurer avec elle.
  if (document.fonts.status === 'loading') document.fonts.ready.then(() => fitRuleText(body));
}
