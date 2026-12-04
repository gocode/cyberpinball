// Volume de la borne au téléphone : le bouton haut-parleur de la barre du haut ouvre une réglette
// (le niveau, glissé au doigt, et Muet). Elle règle le son de Windows comme les boutons de volume de
// la borne (app/src/cabinet-volume.ts) : au menu, pendant une partie, dans le Juke-box et dans les
// applications ouvertes à la borne. La pastille de la borne montre chaque réglage.
//
// La barre se glisse ou se touche à l'endroit voulu : le niveau part à la borne pendant le geste
// (« set », au plus un envoi par VOLUME_SEND_MS, le dernier toujours), sans boutons Volume − / +.
// Au clavier (lecteur d'écran), les flèches avancent de 5 %.
//
// Les touches de volume du téléphone ne peuvent pas servir : le navigateur les garde pour le son du
// téléphone et n'en dit rien à la page.
//
// Chargé avant telephone.js : send est le sien, appelé seulement quand la page vit.

'use strict';

/** La réglette se replie seule après ce temps sans geste. */
const VOLUME_IDLE_MS = 6000;
/** Pendant un glissement, un niveau part au plus tous les VOLUME_SEND_MS : Windows et la pastille suivent sans rafale. */
const VOLUME_SEND_MS = 70;
/** Pas des flèches du clavier, comme les boutons de la borne. */
const VOLUME_KEY_STEP = 5;

/** Dernier état reçu de la borne : { percent, muted }, ou { none: raison }. */
let volumeLevel;
let volumeIdle;
/** Le doigt sur la barre : le niveau montré est le sien, pas celui des réponses de la borne. */
let volumeDragging = false;
/** Niveau voulu au téléphone, montré tant que la borne n'a pas répondu à son dernier envoi. */
let volumeLocal;
/** Niveau en attente d'envoi, et l'heure du dernier envoi. */
let volumeWanted;
let volumeSendTimer;
let volumeLastSent = 0;
/** Envois sans réponse encore : la borne répond à chacun, dans l'ordre. */
let volumeInFlight = 0;

const volEl = (id) => document.getElementById(id);

function volumeOpen() {
  return !volEl('volume').hidden;
}

function volumeShow(open) {
  volEl('volume').hidden = !open;
  volEl('top-volume').setAttribute('aria-expanded', String(open));
  clearTimeout(volumeIdle);
  if (!open) return volumeStopDrag();
  volumeAwake();
  // Le niveau peut avoir changé à la borne (ses boutons, Windows) : relu à chaque ouverture.
  volumeInFlight = 0;
  volumeLocal = undefined;
  volumeSend({ t: 'vol', c: 'read' });
}

/** Un geste garde la réglette ouverte. */
function volumeAwake() {
  clearTimeout(volumeIdle);
  volumeIdle = setTimeout(() => volumeShow(false), VOLUME_IDLE_MS);
}

function volumeSend(message) {
  volumeInFlight++;
  send(message);
}

function volumeDisabled() {
  return !volumeLevel || Boolean(volumeLevel.none);
}

/** Le niveau voulu : montré aussitôt, envoyé à la borne au rythme de VOLUME_SEND_MS. */
function volumeSet(percent) {
  percent = Math.max(0, Math.min(100, Math.round(percent)));
  volumeAwake();
  volumeLocal = percent;
  volumeWanted = percent;
  volumeRender();
  const wait = VOLUME_SEND_MS - (Date.now() - volumeLastSent);
  if (wait <= 0) volumeFlush();
  else if (!volumeSendTimer) volumeSendTimer = setTimeout(volumeFlush, wait);
}

function volumeFlush() {
  clearTimeout(volumeSendTimer);
  volumeSendTimer = undefined;
  if (volumeWanted === undefined) return;
  volumeLastSent = Date.now();
  volumeSend({ t: 'vol', c: 'set', p: volumeWanted });
  volumeWanted = undefined;
}

/** Fin du geste : le dernier niveau part tout de suite. */
function volumeStopDrag() {
  if (!volumeDragging) return;
  volumeDragging = false;
  volEl('volume-track').classList.remove('dragging');
  volumeFlush();
  volumeRender();
}

/** Le niveau sous le doigt, d'après la barre visible (le pouce déborde de part et d'autre). */
function volumeAt(e) {
  const r = volEl('volume-rail').getBoundingClientRect();
  return r.width > 0 ? ((e.clientX - r.left) / r.width) * 100 : 0;
}

function volumeRender() {
  const v = volumeLevel;
  const none = Boolean(v?.none);
  // Pendant le geste et jusqu'à la dernière réponse, la barre suit le doigt : le son revient comme sous Volume +.
  const local = !none && volumeLocal !== undefined && (volumeDragging || volumeInFlight > 0);
  const muted = Boolean(v && !none && !local && v.muted);
  const percent = local ? volumeLocal : v && !none ? v.percent : 0;
  const track = volEl('volume-track');
  volEl('top-volume').replaceChildren(cyberIcon(muted ? 'volume-mute' : 'sound'));
  volEl('volume').classList.toggle('muted', muted);
  volEl('volume-fill').style.width = `${percent}%`;
  volEl('volume-thumb').style.left = `${percent}%`;
  track.setAttribute('aria-valuenow', String(percent));
  track.setAttribute('aria-valuetext', muted ? t('Son coupé') : `${percent} %`);
  track.setAttribute('aria-disabled', String(none || !v));
  track.tabIndex = none || !v ? -1 : 0;
  volEl('volume-value').textContent = !v ? '…' : none ? '' : muted ? t('Son coupé') : `${percent} %`;
  volEl('volume-mute').setAttribute('aria-label', muted ? t('Rétablir le son') : t('Couper le son'));
  volEl('volume-mute').setAttribute('aria-pressed', String(muted));
  volEl('volume-mute').disabled = none;
  // La réglette dit toujours pourquoi le son ne bouge pas : rien à régler (none), ou réglé avec un bémol (note).
  const note = none ? v.none : v?.note || '';
  volEl('volume-note').hidden = !note;
  volEl('volume-note').textContent = note;
}

/** Message « volume » de la borne. */
function volumeMessage(m) {
  volumeLevel = typeof m.none === 'string' ? { none: m.none } : { percent: Math.max(0, Math.min(100, Number(m.percent) || 0)), muted: m.muted === true, note: typeof m.note === 'string' ? m.note : '' };
  if (volumeInFlight > 0) volumeInFlight--;
  // La dernière réponse arrivée, doigt levé : la barre montre ce que Windows a vraiment pris.
  if (!volumeDragging && volumeInFlight === 0 && volumeWanted === undefined) volumeLocal = undefined;
  volumeRender();
}

{
  const track = volEl('volume-track');
  volEl('top-volume').setAttribute('aria-label', t('Volume de la borne'));
  volEl('volume').setAttribute('aria-label', t('Volume de la borne'));
  track.setAttribute('aria-label', t('Volume de la borne'));
  volEl('volume-mute').replaceChildren(cyberIcon('volume-mute'));
  volumeRender();
  volEl('top-volume').addEventListener('click', () => volumeShow(!volumeOpen()));
  // Glisser, ou toucher à l'endroit voulu.
  track.addEventListener('pointerdown', (e) => {
    if (volumeDisabled()) return;
    e.preventDefault();
    track.setPointerCapture?.(e.pointerId);
    volumeDragging = true;
    track.classList.add('dragging');
    volumeSet(volumeAt(e));
  });
  track.addEventListener('pointermove', (e) => {
    if (volumeDragging) volumeSet(volumeAt(e));
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) track.addEventListener(type, volumeStopDrag);
  // Au clavier (lecteur d'écran) : les flèches de 5 %, Début et Fin aux bouts.
  track.addEventListener('keydown', (e) => {
    if (volumeDisabled()) return;
    const now = Number(track.getAttribute('aria-valuenow')) || 0;
    const to = { ArrowLeft: now - VOLUME_KEY_STEP, ArrowDown: now - VOLUME_KEY_STEP, ArrowRight: now + VOLUME_KEY_STEP, ArrowUp: now + VOLUME_KEY_STEP, PageDown: now - 2 * VOLUME_KEY_STEP, PageUp: now + 2 * VOLUME_KEY_STEP, Home: 0, End: 100 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    volumeSet(to);
  });
  volEl('volume-mute').addEventListener('click', () => {
    volumeAwake();
    volumeSend({ t: 'vol', c: 'mute' });
  });
  // Le téléphone en veille, ou la page quittée : la réglette se replie, un geste en cours s'arrête.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) volumeShow(false);
  });
}
