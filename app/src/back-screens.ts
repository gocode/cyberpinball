// Écrans « avec retour » à construction stable (index de recherche, system-index.ts). Un écran qui prend
// son retour en paramètre (`build(back)`) s'ouvre avec la même fonction tant que le retour est le même :
// openCustom et la garde de l'index comparent l'identité, une fermeture neuve à chaque appel casse le
// retour sur l'écran. Mémorisé par retour (WeakMap : un retour oublié libère son écran).

import type { Built } from './library';

/** `make(back)` en construction stable : `screens(back)` rend toujours la même fonction pour un même `back`. */
export function backScreens(make: (back: () => void) => Built): (back: () => void) => () => Built {
  const known = new WeakMap<() => void, () => Built>();
  return (back) => {
    let screen = known.get(back);
    if (!screen) {
      screen = () => make(back);
      known.set(back, screen);
    }
    return screen;
  };
}
