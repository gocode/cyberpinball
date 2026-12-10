// Captures pour un rapport, au téléphone (app/src/report-captures.ts à la borne) : sur une borne sans
// clavier, une impression d'écran est difficile à faire puis à retrouver. Le menu ⋮ ouvre la feuille
// « Captures pour un rapport » :
//   - « Capturer les écrans de la borne » : playfield, fronton, DMD et topper, d'un appui, au menu
//     comme en partie ;
//   - « Photo pour le rapport » : l'appareil photo ou la galerie du téléphone ; la photo est redessinée
//     ici (droite, 1920 pixels au plus, sans EXIF ni position) puis part par l'envoi de fichier (to: 'shot') ;
//   - les vignettes, chacune retirée par ✕ ; « Signaler un problème » ouvre le formulaire à la borne.
// La borne les garde deux heures et les joint d'elle-même au prochain rapport.
//
// Chargé avant telephone.js : send, openSheet et startUpload sont les siens, appelés
// seulement quand la page vit.

'use strict';

/** Côté le plus long d'une photo envoyée : la borne la réduit encore pour qu'elle tienne. */
const SHOT_PHOTO_SIDE = 1920;
/** Une capture des écrans sans réponse au-delà : la feuille cesse de l'attendre. */
const SHOTS_WAIT_MS = 20000;

/** Dernier état reçu de la borne : { items: [{ id, label, kind, size, w, h, d }], joined, draft }. */
let shots = { items: [], joined: 0, draft: false };
/** Une capture des écrans demandée, pas encore arrivée. */
let shotsWaiting = false;
let shotsWaitTimer;
/** La feuille des captures est ouverte : elle se redessine à chaque état reçu. */
let shotsShown = false;
/** Un mot sous le titre (échec d'une capture, photo illisible), jusqu'à la prochaine ouverture. */
let shotsNote = '';

const shotEl = (id) => document.getElementById(id);

/** L'entrée du menu ⋮, dans tous les modes. */
function shotsMenuItem() {
  const n = shots.items.length;
  return { id: 'shots', label: n ? t('Captures pour un rapport ({n})', { n }) : t('Captures pour un rapport'), run: () => openShots() };
}

function shotsMessage(m) {
  shots = { items: Array.isArray(m.items) ? m.items.filter((i) => i && typeof i.id === 'string' && typeof i.d === 'string') : [], joined: Number(m.joined) || 0, draft: m.draft === true };
  if (shotsWaiting && shots.items.some((i) => i.kind === 'screen')) shotsStopWaiting();
  if (shotsShown) openShots(true);
}

function shotsFailed(text) {
  shotsStopWaiting();
  shotsNote = typeof text === 'string' && text ? text : t('La borne n’a pas pu capturer ses écrans.');
  openShots(true);
}

function shotsStopWaiting() {
  shotsWaiting = false;
  clearTimeout(shotsWaitTimer);
}

function captureScreens() {
  shotsNote = '';
  if (!send({ t: 'shots' })) return shotsFailed(t('La liaison avec la borne a été coupée.'));
  shotsWaiting = true;
  clearTimeout(shotsWaitTimer);
  shotsWaitTimer = setTimeout(() => shotsFailed(t('La borne ne répond pas : réessaie dans un instant.')), SHOTS_WAIT_MS);
  if (navigator.vibrate) navigator.vibrate(15);
  openShots(true);
}

/** La feuille ; `again` : redessinée en place (un état reçu), sans rien remettre à zéro. */
function openShots(again) {
  if (!again) shotsNote = '';
  const n = shots.items.length;
  const items = [
    { id: 'shots-screens', label: shotsWaiting ? t('Capture en cours…') : n && shots.items.some((i) => i.kind === 'screen') ? t('Capturer à nouveau les écrans') : t('Capturer les écrans de la borne'), current: !n, run: () => (shotsWaiting ? openShots(true) : captureScreens()) },
    { id: 'shots-photo', label: t('Photo pour le rapport'), run: () => shotEl('shot-input').click() },
    // Le formulaire s'ouvre à la borne (le rapport commencé, s'il y en a un) ; on y écrit au clavier du téléphone. Au menu seulement.
    ...(mode === 'menu' ? [{ id: 'shots-report', label: shots.draft ? t('Reprendre ton rapport') : t('Signaler un problème'), current: n > 0, run: () => send({ t: 'shots-report' }) }] : []),
    ...(n ? [{ id: 'shots-drop', label: n > 1 ? t('Tout retirer') : t('Retirer la capture'), danger: true, run: () => send({ t: 'shots-drop' }) }] : []),
  ];
  const text = [
    shotsNote,
    n
      ? shots.draft
        ? tn(n, '{n} capture en attente, gardée 2 heures : elle rejoindra ton rapport en cours.', '{n} captures en attente, gardées 2 heures : elles rejoindront ton rapport en cours.')
        : tn(n, '{n} capture en attente, gardée 2 heures : elle sera jointe d’elle-même au prochain rapport.', '{n} captures en attente, gardées 2 heures : elles seront jointes d’elles-mêmes au prochain rapport.')
      : shots.joined
        ? tn(shots.joined, '{n} capture jointe au rapport ouvert à la borne.', '{n} captures jointes au rapport ouvert à la borne.')
        : shots.draft
          ? t('Capture les écrans de la borne (playfield, fronton, DMD, topper) ou prends une photo : elles rejoindront ton rapport en cours.')
          : t('Capture les écrans de la borne (playfield, fronton, DMD, topper) ou prends une photo : elles seront jointes d’elles-mêmes au prochain rapport.'),
  ]
    .filter(Boolean)
    .join('\n');
  const top = n || shotsWaiting ? [shotsGrid()] : [];
  shotsShown = true;
  openSheet(t('Captures pour un rapport'), items, { text, top, opener: shotEl('top-more'), onClose: () => (shotsShown = false) });
}

/** Les vignettes, chacune avec son ✕ (le retrait part à la borne, la feuille suit son état). */
function shotsGrid() {
  const grid = document.createElement('div');
  grid.className = 'shots-grid';
  for (const it of shots.items) {
    const fig = document.createElement('figure');
    fig.className = 'shot';
    // La page n'accepte que ses propres images (img-src 'self') : la vignette est dessinée, comme le miroir.
    const img = document.createElement('canvas');
    img.className = 'shot-img';
    // Ses proportions d'abord (le cadre ne saute pas), sa vraie taille une fois dessinée.
    const w = Number(it.w) || 16;
    const h = Number(it.h) || 9;
    const k = 360 / Math.max(w, h, 1);
    img.width = Math.max(1, Math.round(w * k));
    img.height = Math.max(1, Math.round(h * k));
    img.setAttribute('role', 'img');
    img.setAttribute('aria-label', it.label);
    void drawThumb(img, it.d);
    // Chrome peut vider un canevas (page en arrière-plan, mémoire graphique reprise) : il le redit, on redessine.
    img.addEventListener('contextrestored', () => void drawThumb(img, it.d));
    // La légende et son ✕ sur une même ligne : le texte s'arrête avant le bouton.
    const cap = document.createElement('figcaption');
    const name = document.createElement('span');
    name.className = 'shot-name';
    name.textContent = it.label;
    const drop = document.createElement('button');
    drop.type = 'button';
    drop.className = 'shot-drop';
    drop.setAttribute('aria-label', t('Retirer {name}', { name: it.label }));
    drop.append(cyberIcon('close'));
    drop.addEventListener('click', () => send({ t: 'shots-drop', id: it.id }));
    cap.append(name, drop);
    fig.append(img, cap);
    grid.append(fig);
  }
  if (shotsWaiting) {
    const wait = document.createElement('figure');
    wait.className = 'shot waiting';
    wait.setAttribute('aria-label', t('Capture en cours…'));
    wait.append(cyberIcon('screens'));
    grid.append(wait);
  }
  return grid;
}

/** Une vignette (JPEG en base64) dans son canevas, à sa vraie taille. */
async function drawThumb(canvas, data) {
  try {
    const raw = atob(data);
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/jpeg' }));
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    canvas.getContext('2d').drawImage(bitmap, 0, 0);
    bitmap.close?.();
  } catch {
    // Vignette illisible : le cadre reste vide, la légende dit ce que c'est.
  }
}

/** Une photo du téléphone, redessinée : droite (selon son EXIF), réduite, sans métadonnées. */
async function redrawPhoto(file) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    return undefined;
  }
  const scale = Math.min(1, SHOT_PHOTO_SIDE / Math.max(bitmap.width, bitmap.height, 1));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob ?? undefined), 'image/jpeg', 0.85));
}

async function sendPhoto(file) {
  if (!file) return;
  const blob = await redrawPhoto(file);
  if (!blob) {
    shotsNote = t('Cette image ne se lit pas sur ce téléphone : prends-en une autre.');
    return openShots(true);
  }
  startUpload(new File([blob], 'photo.jpg', { type: 'image/jpeg' }), 'shot'); // i18n-ignore : nom de fichier, refait par la borne
}

shotEl('shot-input').addEventListener('change', () => {
  const file = shotEl('shot-input').files?.[0];
  shotEl('shot-input').value = '';
  void sendPhoto(file);
});
