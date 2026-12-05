// Page des règles d'une table sans fiche en français (table-rules.ts) : la proposer. La demande part
// d'un MagnaSave (F6) ou du bouton à la souris, jamais de Valider, qui tourne les pages.
function renderRuleRequest(h) {
  const box = libEl('article', 'rule-text rule-request');
  const head = libEl('header', 'rule-head');
  head.append(libEl('h2', '', t('Fiche en français')));
  const body = libEl('div', 'rule-request-body');
  body.append(libEl('p', 'rule-request-lead', t('Pas encore de fiche en français pour {title}.', { title: h.title })));
  if (h.requested) {
    body.append(libEl('p', '', t('Tu l’as demandée : elle apparaîtra ici une fois écrite.')));
  } else {
    body.append(libEl('p', '', t('But du jeu, tirs prioritaires, multiballs et astuces : demande-la, elle sera écrite pour toutes les bornes.')));
    body.append(libEl('p', 'rule-request-key', t('Appuie sur MagnaSave (F6 au clavier) pour la demander.')));
  }
  box.append(head, body);
  return box;
}
