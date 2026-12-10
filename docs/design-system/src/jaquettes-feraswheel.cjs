// Jaquettes des jeux de Feraswheel (10/12/2026). Chaque jaquette est faite du « Wheel Image.png » que l'auteur
// publie dans les « Pinup Files » de son jeu (feraswheel.itch.io) : la roue, centrée, sur son propre fond
// flouté et assombri. Sources et auteur : app/renderer/jeux-images/CREDITS.md. Les originaux ne sont pas
// versionnés : un sous-dossier par jeu (noms ci-dessous) contenant « Wheel Image.png », puis
//   npx electron docs/design-system/src/jaquettes-feraswheel.cjs <dossier>
// Rendu hors écran, aucune fenêtre.

const fs = require('node:fs');
const path = require('node:path');
const { app, BrowserWindow } = require('electron');

const OUT = path.resolve(__dirname, '..', '..', '..', 'app', 'renderer', 'jeux-images');
const WIDTH = 968;
const HEIGHT = 484;
const IDS = ['vp-precision-driving', 'vp-fallin-ballin', 'vp-stack-tower', 'vp-bakers-drop', 'shifting-lanes', 'vp-flappy-bird'];

const dataUrl = (file) => `data:image/png;base64,${fs.readFileSync(file).toString('base64')}`;

app.commandLine.appendSwitch('force-device-scale-factor', '1');
app.on('window-all-closed', () => {});

app.whenReady().then(async () => {
  const source = process.argv.at(-1);
  if (!source || !fs.existsSync(path.join(source, IDS[0], 'Wheel Image.png'))) throw new Error('Dossier des originaux attendu en dernier argument.');
  fs.mkdirSync(OUT, { recursive: true });
  const win = new BrowserWindow({ show: false, width: 200, height: 200, webPreferences: { offscreen: true } });
  await win.loadURL('about:blank');
  for (const id of IDS) {
    const data = dataUrl(path.join(source, id, 'Wheel Image.png'));
    const webp = await win.webContents.executeJavaScript(`(async () => {
      const img = new Image();
      img.src = ${JSON.stringify(data)};
      await img.decode();
      const c = document.createElement('canvas');
      c.width = ${WIDTH}; c.height = ${HEIGHT};
      const g = c.getContext('2d');
      g.imageSmoothingQuality = 'high';
      // Fond : la roue agrandie, floue, assombrie (les bords transparents de l'image y laissent du noir).
      g.fillStyle = '#05070b'; g.fillRect(0, 0, c.width, c.height);
      g.filter = 'blur(26px) brightness(0.55) saturate(1.2)';
      const big = c.width * 0.9;
      g.drawImage(img, (c.width - big) / 2, (c.height - big) / 2, big, big);
      g.filter = 'none';
      // La roue, entière, au centre.
      const size = c.height - 20;
      g.shadowColor = 'rgba(0,0,0,0.55)'; g.shadowBlur = 24;
      g.drawImage(img, (c.width - size) / 2, 10, size, size);
      g.shadowBlur = 0;
      const v = g.createRadialGradient(c.width / 2, c.height / 2, c.height * 0.55, c.width / 2, c.height / 2, c.width * 0.62);
      v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.38)');
      g.fillStyle = v; g.fillRect(0, 0, c.width, c.height);
      return c.toDataURL('image/webp', 0.9).split(',')[1];
    })()`);
    fs.writeFileSync(path.join(OUT, `${id}.webp`), Buffer.from(webp, 'base64'));
    console.log(`${id} : ${Buffer.from(webp, 'base64').length} octets`);
  }
  win.destroy();
  app.exit(0);
}).catch((error) => {
  console.error(error);
  app.exit(1);
});
