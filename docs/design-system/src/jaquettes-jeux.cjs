// Jaquettes des jeux du catalogue (05/12/2026, demande : « une vraie image représentant chacun des jeux »).
// Chaque jaquette est un recadrage d'une image publiée par l'auteur du jeu sous une licence libre ; sources,
// auteurs et licences : app/renderer/jeux-images/CREDITS.md. Les originaux ne sont pas versionnés : les mettre
// dans un dossier (un sous-dossier par jeu, noms ci-dessous) et lancer
//   npx electron docs/design-system/src/jaquettes-jeux.cjs <dossier>
// Rendu hors écran, aucune fenêtre.

const fs = require('node:fs');
const path = require('node:path');
const { app, BrowserWindow } = require('electron');

const OUT = path.resolve(__dirname, '..', '..', '..', 'app', 'renderer', 'jeux-images');
const WIDTH = 968;
const HEIGHT = 484;

// [x, y, largeur] dans l'original ; la hauteur suit (2:1). La fiche rogne encore un peu haut et bas.
// Open Surge : une composition, le héros de la bannière du jeu (sans son slogan) à droite d'une capture floutée.
const COVERS = [
  { id: 'pixel-wheels', file: 'pixel-wheels/2-rocket.png', crop: [500, 380, 1000] },
  { id: 'caveexpress', file: 'caveexpress/950x500.png', crop: [0, 0, 950] },
  { id: 'open-surge', file: 'open-surge/capture-1.png', crop: [0, 165, 900], blur: 5, hero: 'open-surge/banniere.png' },
  { id: 'gunroar', file: 'gunroar/boss.jpg', crop: [54, 172, 457] },
  { id: 'torus-trooper', file: 'torus-trooper/shooting.jpg', crop: [0, 78, 640] },
];

const dataUrl = (file) => `data:image/${file.endsWith('.png') ? 'png' : 'jpeg'};base64,${fs.readFileSync(file).toString('base64')}`;

app.commandLine.appendSwitch('force-device-scale-factor', '1');
app.on('window-all-closed', () => {});

app.whenReady().then(async () => {
  const source = process.argv.at(-1);
  if (!source || !fs.existsSync(path.join(source, COVERS[0].file))) throw new Error('Dossier des originaux attendu en dernier argument.');
  fs.mkdirSync(OUT, { recursive: true });
  const win = new BrowserWindow({ show: false, width: 200, height: 200, webPreferences: { offscreen: true } });
  await win.loadURL('about:blank');
  for (const cover of COVERS) {
    const data = dataUrl(path.join(source, cover.file));
    const hero = cover.hero ? dataUrl(path.join(source, cover.hero)) : null;
    const webp = await win.webContents.executeJavaScript(`(async () => {
      const img = new Image();
      img.src = ${JSON.stringify(data)};
      await img.decode();
      const c = document.createElement('canvas');
      c.width = ${WIDTH}; c.height = ${HEIGHT};
      const g = c.getContext('2d');
      g.imageSmoothingQuality = 'high';
      const [x, y, w] = ${JSON.stringify(cover.crop)};
      const blur = ${cover.blur ?? 0};
      g.filter = blur ? 'blur(' + blur + 'px)' : 'none';
      // Débordement du flou : l'image est dessinée un peu plus grande que le cadre.
      g.drawImage(img, x, y, w, w / 2, -2 * blur, -blur, c.width + 4 * blur, c.height + 2 * blur);
      g.filter = 'none';
      if (${JSON.stringify(hero)}) g.drawImage(await cutout(${JSON.stringify(hero)}), 440, 0);
      async function cutout(src) {
        const banner = new Image();
        banner.src = src;
        await banner.decode();
        const k = c.height / banner.height;
        const part = document.createElement('canvas');
        part.width = Math.ceil(520 * k); part.height = c.height;
        const p = part.getContext('2d');
        p.imageSmoothingQuality = 'high';
        p.scale(k, k);
        // Le masque, en pixels de la bannière : le contour passe entre le héros et le slogan, puis les bords
        // qui ne montrent que le décor flou se fondent dans la capture.
        p.filter = 'blur(3px)';
        p.beginPath();
        p.moveTo(-8, -8); p.lineTo(404, -8); p.lineTo(404, 232); p.lineTo(424, 262); p.lineTo(427, 298);
        p.lineTo(466, 326); p.lineTo(528, 334); p.lineTo(528, 508); p.lineTo(-8, 508); p.closePath(); p.fill();
        p.filter = 'none';
        p.globalCompositeOperation = 'destination-out';
        const erase = (x0, x1, y, height) => {
          const fade = p.createLinearGradient(x0, 0, x1, 0);
          fade.addColorStop(0, 'rgba(0,0,0,0)'); fade.addColorStop(1, '#000');
          p.fillStyle = fade; p.fillRect(x0, y, 540 - x0, height);
        };
        p.filter = 'blur(9px)';
        erase(334, 402, -10, 200);
        p.filter = 'none';
        erase(458, 518, 322, 190);
        const left = p.createLinearGradient(0, 0, 95, 0);
        left.addColorStop(0, '#000'); left.addColorStop(1, 'rgba(0,0,0,0)');
        p.fillStyle = left; p.fillRect(-10, -10, 106, 520);
        p.globalCompositeOperation = 'source-in';
        p.drawImage(banner, 0, 0);
        return part;
      }
      // Les bords à peine assombris : la jaquette se détache de la tuile sans perdre ses couleurs.
      const v = g.createRadialGradient(c.width / 2, c.height / 2, c.height * 0.55, c.width / 2, c.height / 2, c.width * 0.62);
      v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.38)');
      g.fillStyle = v; g.fillRect(0, 0, c.width, c.height);
      return c.toDataURL('image/webp', 0.9).split(',')[1];
    })()`);
    fs.writeFileSync(path.join(OUT, `${cover.id}.webp`), Buffer.from(webp, 'base64'));
    console.log(`${cover.id} : ${Buffer.from(webp, 'base64').length} octets`);
  }
  win.destroy();
  app.exit(0);
}).catch((error) => {
  console.error(error);
  app.exit(1);
});
