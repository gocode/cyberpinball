// Règles du jeu en partie (in-game-rules.ts) : dans la fenêtre du menu en partie de l'écran choisi,
// plateau (tourné vers le joueur) ou backglass, une page des règles de la table et, en bas, ce que
// font les boutons. Les pages sont celles du livret (rules-page.js, guide.js). t() vient de i18n.js.

function libEl(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = text;
  return node;
}

/** Page déjà dessinée (son contenu et la place) : la même n'est pas refaite. */
let rulesDrawn;

/** Une carte de règles (une image) et sa source, ou la page du livret. */
function rulesNodes(view) {
  const h = view.page;
  if (!h) return [libEl('p', 'rules-empty', view.empty)];
  if (h.kind === 'guide') return [renderGuidePage(h, view.shot?.n)];
  if (h.kind === 'text') return [renderRuleText(h)];
  if (h.kind !== 'media') return [];
  const media = libEl('img', 'rules-media');
  media.alt = '';
  media.src = h.page.url;
  const card = libEl('figure', 'rules-card');
  card.append(media, libEl('figcaption', 'help-caption', h.source));
  return [card];
}

/** `view` : ce que cet écran montre des règles ; undefined : il ne couvre rien. `b` : la place de l'écran. */
function renderRules(view, b) {
  const zone = document.getElementById('rules-zone');
  const stage = document.getElementById('rules-stage');
  zone.hidden = !view;
  if (!view) {
    stage.replaceChildren();
    rulesDrawn = undefined;
    return;
  }
  const w = view.zone.width * b.width;
  const h = view.zone.height * b.height;
  zone.style.left = `${b.x + view.zone.x * b.width}px`;
  zone.style.top = `${b.y + view.zone.y * b.height}px`;
  zone.style.width = `${w}px`;
  zone.style.height = `${h}px`;
  // Cadre vu du joueur : couché quand le plateau l'est.
  const r = ((view.rotation % 360) + 360) % 360;
  const quarter = r === 90 || r === 270;
  const turn = document.getElementById('rules-turn');
  turn.style.setProperty('--w', `${quarter ? h : w}px`);
  turn.style.setProperty('--h', `${quarter ? w : h}px`);
  turn.style.setProperty('--turn', `${r}deg`);
  document.getElementById('rules-help').replaceChildren(
    ...view.help.map((line) => {
      const li = libEl('li', 'rules-key');
      li.append(libEl('b', '', line.button), libEl('span', '', line.action));
      return li;
    }),
  );
  const counter = document.getElementById('rules-counter');
  counter.hidden = !view.counter;
  counter.textContent = view.counter ?? '';
  // Après le bas de page : sa hauteur fixe la place de la page, que le texte et le guide mesurent.
  const drawn = JSON.stringify([view.page ?? view.empty, view.shot?.n, w, h, r]);
  if (drawn === rulesDrawn) return;
  rulesDrawn = drawn;
  stage.replaceChildren(...rulesNodes(view));
}
