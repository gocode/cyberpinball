// La page qui fabrique le fronton d'une table qui n'en a pas (app/src/made-backglass.ts) : le logo de
// la table sur son plateau flouté et assombri. Paramètres : ?fond=<adresse cyber-media>&video=1&logo=<adresse>&titre=….
// window.frontonPret : promesse résolue quand tout est dessiné (true) ou qu'un média a manqué (false, le reste est dessiné).
const params = new URLSearchParams(location.search);

function wait(el, ok, ko) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(false), 8000);
    el.addEventListener(ok, () => (clearTimeout(timer), resolve(true)), { once: true });
    el.addEventListener(ko, () => (clearTimeout(timer), resolve(false)), { once: true });
  });
}

async function fond() {
  const src = params.get('fond');
  if (!src) return true;
  const box = document.getElementById('fond');
  if (params.get('video') === '1') {
    const video = document.createElement('video');
    video.muted = true;
    video.preload = 'auto';
    video.src = src;
    box.append(video);
    if (!(await wait(video, 'loadeddata', 'error'))) return (video.remove(), false);
    // Une image prise un peu après le début : les premières sont souvent noires (fondu d'entrée).
    video.currentTime = Math.min(3, (video.duration || 0) / 3);
    return wait(video, 'seeked', 'error');
  }
  const img = document.createElement('img');
  img.src = src;
  box.append(img);
  const ok = await wait(img, 'load', 'error');
  if (!ok) img.remove();
  return ok;
}

async function logo() {
  const box = document.getElementById('logo');
  const src = params.get('logo');
  if (src) {
    const img = document.createElement('img');
    img.src = src;
    box.append(img);
    if (await wait(img, 'load', 'error')) return true;
    img.remove();
  }
  const h = document.createElement('h1');
  h.textContent = params.get('titre') ?? '';
  box.append(h);
  return !src;
}

window.frontonPret = Promise.all([fond(), logo(), document.fonts.ready]).then(([a, b]) => a && b);
