// Fabrique video-essai.webm, la vidéo des bancs Chromium (packages/core/src/test/video-essai.ts) : 4 s, 640 × 360,
// VP9, un fond qui change de teinte, un bloc qui défile et un peu de grain. À relancer seulement pour la changer :
//   npx electron packages/core/test-medias/fabriquer-video-essai.cjs
// Jamais pendant un test : l'enregistrement se fait en temps réel et échoue sur un poste chargé.
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

function record() {
  return new Promise((resolve, reject) => {
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 360;
    const g = canvas.getContext('2d');
    let t = 0;
    let on = true;
    (function draw() {
      t++;
      g.fillStyle = 'hsl(' + (t * 3 % 360) + ',80%,50%)';
      g.fillRect(0, 0, 640, 360);
      g.fillStyle = '#fff';
      g.fillRect((t * 8) % 640, 120, 80, 120);
      for (let i = 0; i < 400; i++) { g.fillStyle = i % 2 ? '#000' : '#fff'; g.fillRect(Math.random() * 640, Math.random() * 360, 3, 3); }
      if (on) requestAnimationFrame(draw);
    })();
    const rec = new MediaRecorder(canvas.captureStream(30), { mimeType: 'video/webm;codecs=vp9', videoBitsPerSecond: 600000 });
    const parts = [];
    rec.ondataavailable = (e) => parts.push(e.data);
    rec.onerror = (e) => reject(String(e.error));
    rec.onstop = () => {
      on = false;
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(',')[1]);
      reader.readAsDataURL(new Blob(parts, { type: 'video/webm' }));
    };
    rec.start(250);
    setTimeout(() => rec.stop(), 4000);
  });
}

app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, skipTaskbar: true, focusable: false, width: 640, height: 360, webPreferences: { offscreen: true, backgroundThrottling: false } });
  await win.loadURL('data:text/html,<body></body>');
  const b64 = await win.webContents.executeJavaScript('(' + record.toString() + ')()');
  const file = path.join(__dirname, 'video-essai.webm');
  fs.writeFileSync(file, Buffer.from(b64, 'base64'));
  console.log(file + ' : ' + fs.statSync(file).size + ' octets');
  app.exit(0);
});
