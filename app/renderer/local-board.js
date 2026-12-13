// Jouer à plusieurs sur le fronton (app/src/local-board.ts) : la bande pendant la bille, le grand
// tableau entre deux billes. Mis en page sur 1 920 px de large (la cote des maquettes), puis mis à
// l'échelle de l'écran.
'use strict';
(() => {
  const stage = document.getElementById('stage');

  const el = (tag, className, ...children) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    node.append(...children.filter((c) => c !== undefined && c !== null && c !== ''));
    return node;
  };

  /** La pastille d'un joueur ; un invité n'a que son icône. */
  function face(who, size) {
    if (who.avatar) return avatarNode(who.avatar, `av s${size}`);
    return el('span', `avatar av guest s${size}`, cyberIcon('guest'));
  }

  function band(view) {
    const { me } = view;
    const num = el('div', 'b-num', el('strong', '', me.score), me.gap ? el('span', 'b-gap', me.gap) : undefined);
    const mine = el('div', 'b-me', face(me.who, 112), el('div', 'b-who', el('b', 'ell', me.who.name), el('span', '', me.ball)), num);
    const others = view.others.map((o) => el('div', `b-autre${o.lead ? ' lead' : ''}`, face(o.who, 60), el('div', '', el('span', 'b-nom', o.who.name), el('strong', '', o.score))));
    return el('section', `bande n${view.n}${view.overtake ? ' tete' : ''}`, mine, ...others);
  }

  function row(r) {
    const name = el('span', 't-nom', el('b', 'ell', r.who.name), r.turn ? el('em', '', r.turn) : r.note ? el('span', '', r.note) : undefined);
    return el('li', `${r.turn ? 'tour' : ''}${r.lead ? ' lead' : ''}`, el('span', 't-num', String(r.num)), face(r.who, 76), name, el('strong', '', r.score ?? ''));
  }

  function panel(view) {
    const { hero } = view;
    const left = el('div', 't-hero', el('span', 't-ring', face(hero.who, 236)), el('span', 't-kicker', hero.kicker), el('b', 't-grand ell', hero.who.name), el('span', 't-bille', hero.sub));
    const body = el('div', 't-corps');
    if (view.need) {
      body.append(el('div', 't-defi', el('span', '', view.need.before), el('strong', '', view.need.value), el('span', '', view.need.after)));
      const mini = [...view.rows].sort((a, b) => b.points - a.points).map((r) => el('li', r.lead ? 'lead' : '', face(r.who, 60), el('b', '', r.who.name), el('strong', '', r.score)));
      body.append(el('ol', 't-mini', ...mini));
    } else body.append(el('ol', `t-liste${view.two ? ' deux' : ''}`, ...view.rows.map(row)));
    const foot = [];
    if (view.gaps) foot.push(el('span', '', view.gaps.label), ...view.gaps.items.map((g) => el('span', 't-ecart', el('strong', '', g.value), el('span', '', g.by))));
    if (view.duel) {
      const [a, b] = view.duel.who;
      foot.push(el('span', 't-duel', el('span', '', view.duel.label), face(a, 56), el('strong', '', String(view.duel.wins[0])), el('i', '', '–'), el('strong', '', String(view.duel.wins[1])), face(b, 56)));
    }
    if (view.rematch) foot.push(el('span', 't-revanche', cyberIcon('restart'), el('span', 't-rtext', el('span', '', view.rematch.text), el('small', '', view.rematch.hint))));
    return el('section', 'tableau', left, body, foot.length ? el('footer', 't-pied', ...foot) : undefined);
  }

  let last;
  function render(state) {
    const view = state?.view;
    if (!view) return stage.replaceChildren();
    const node = view.mode === 'band' ? band(view) : panel(view);
    stage.replaceChildren(node);
    // Un écran plus étroit ou plus bas que la maquette (topper) : tout est réduit, jamais coupé.
    const scale = Math.min(innerWidth / 1920, innerWidth / (node.offsetWidth + 40), innerHeight / (node.offsetHeight + 56));
    stage.style.width = `${innerWidth / scale}px`;
    stage.style.height = `${innerHeight / scale}px`;
    stage.style.transform = `scale(${scale})`;
  }

  window.addEventListener('resize', () => render(last));
  window.cyberNotice?.onState((state) => {
    last = state;
    render(state);
  });
  // Pour les démonstrations : ce que montre le fronton.
  window.cyberEtat = () => ({ fronton: stage.innerText.replace(/\s+/g, ' ').trim() });
})();
