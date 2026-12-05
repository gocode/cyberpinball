// Jaquette de Diapason : une image du vrai jeu, tirée de la démonstration de son accueil (des volumes
// frappés par un joueur fantôme). Quelques instants superposés (le plus clair l'emporte) montrent
// plusieurs volumes et plusieurs frappes à la fois. Rendu hors écran, aucune fenêtre :
//   npx electron docs/design-system/src/jaquette-diapason.cjs

const fs = require('node:fs');
const path = require('node:path');
const { app, BrowserWindow } = require('electron');

const RENDERER = path.resolve(__dirname, '..', '..', '..', 'app', 'renderer');
const OUT = path.join(RENDERER, 'jeux-images', 'diapason.webp');
const WIDTH = 968;
const HEIGHT = 484;
/** Hauteur du playfield rendu, et le haut du cadre gardé : de l'horizon à la ligne de frappe. */
const SCENE = 640;
const TOP = 92;
/** Instants de la démonstration (secondes), chacun juste après une frappe d'un autre couloir. */
const INSTANTS = [9.25, 9.86, 10.65, 14.24];

app.commandLine.appendSwitch('force-device-scale-factor', '1');
app.on('window-all-closed', () => {});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, width: WIDTH, height: SCENE, useContentSize: true, enableLargerThanScreen: true, frame: false, webPreferences: { offscreen: true } });
  await win.loadFile(path.join(RENDERER, 'rythme.html'), { query: { role: 'piste' } });
  win.setContentSize(WIDTH, SCENE);
  await sleep(1500);
  // Les menus de l'accueil, par-dessus la scène, ne sont pas dans l'image.
  await win.webContents.executeJavaScript("document.getElementById('calque').style.display = 'none'; 0");
  await sleep(800);
  const frames = [];
  for (const t of INSTANTS) {
    await win.webContents.executeJavaScript(`window.rythmeDemo.figer(); window.rythmeDemo.aller(${t}); 0`);
    await sleep(300);
    frames.push((await win.webContents.capturePage()).toDataURL());
  }
  const webp = await win.webContents.executeJavaScript(`(async () => {
    const c = document.createElement('canvas');
    c.width = ${WIDTH}; c.height = ${HEIGHT};
    const g = c.getContext('2d');
    for (const [i, src] of ${JSON.stringify(frames)}.entries()) {
      const img = new Image();
      img.src = src;
      await img.decode();
      g.globalCompositeOperation = i ? 'lighten' : 'source-over';
      g.drawImage(img, 0, ${TOP}, ${WIDTH}, ${HEIGHT}, 0, 0, ${WIDTH}, ${HEIGHT});
    }
    // Un peu de lumière en plus : la tuile est petite, les cordes sont fines.
    const plain = await createImageBitmap(c);
    g.globalCompositeOperation = 'lighter';
    g.filter = 'blur(6px) brightness(0.85)';
    g.drawImage(plain, 0, 0);
    return c.toDataURL('image/webp', 0.92).split(',')[1];
  })()`);
  fs.writeFileSync(OUT, Buffer.from(webp, 'base64'));
  console.log(`diapason : ${Buffer.from(webp, 'base64').length} octets`);
  win.destroy();
  app.exit(0);
}).catch((error) => {
  console.error(error);
  app.exit(1);
});
