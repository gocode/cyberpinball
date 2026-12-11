// La clé d'accès d'un compte de créateur (Windows Hello : visage, empreinte ou code PIN).
//
// Une clé d'accès reste liée au site qui l'a demandée ; la même doit servir plus tard au portail web.
// La cérémonie se fait donc dans une page de ce domaine, que la borne fournit elle-même : sa session est
// à part, une seule adresse y répond, et rien d'autre ne sort sur le réseau. La page n'a ni pont vers
// l'application ni témoin ; elle rend les trois champs publics de l'inscription, jamais la clé privée,
// que Windows garde.

import { randomUUID } from 'node:crypto';
import { app, BrowserWindow, session } from 'electron';
import { frontMove, t, type FrontMove, type PasskeyRegistration } from '@cyberpinball/core';
import type { PasskeyRequest } from './creator-catalog';
import { createWindow, OFFSCREEN } from './offscreen';

/** Sous-domaine du service : une clé créée ici vaut pour tout le domaine demandé. */
const PAGE_HOST = 't.cyberpinball.com';
const PAGE = `https://${PAGE_HOST}/cle-acces`;
/** Le temps de choisir et de toucher le lecteur ; au-delà, la demande s'annule. */
const CEREMONY_MS = 120_000;

const escape = (text: string) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

const page = () => /* i18n-ignore : gabarit HTML, ses textes passent par t() */ `<!doctype html><meta charset="utf-8"><title>Cyber Pinball</title>
<style>html,body{height:100%;margin:0;background:#030807;color:#eef7f3;font:600 22px/1.45 "Segoe UI",sans-serif}body{display:grid;place-items:center;text-align:center;border:1px solid #1f5a4c;box-sizing:border-box;padding:24px}p{margin:6px 0;font-weight:400;font-size:17px;color:#a9c2ba}</style>
<div>${escape(t('Windows te demande de confirmer'))}<p>${escape(t('Visage, empreinte ou code PIN'))}</p></div>`;

/** Exécuté dans la page : rend l'inscription, ou le nom de l'erreur du navigateur. */
function ceremony(request: PasskeyRequest, userId: string): string {
  const data = JSON.stringify({ ...request, userId, timeout: CEREMONY_MS });
  return `(async () => {
    const d = ${data};
    const bytes = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
    const text = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\\+/g, '-').replace(/\\//g, '_').replace(/=+$/, '');
    try {
      const c = await navigator.credentials.create({ publicKey: {
        rp: { id: d.domaine, name: 'Cyber Pinball' },
        user: { id: new TextEncoder().encode(d.userId), name: d.nom, displayName: d.nom },
        challenge: bytes(d.defi),
        pubKeyCredParams: [-8, -7, -257].map((alg) => ({ type: 'public-key', alg })),
        authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
        attestation: 'none',
        timeout: d.timeout,
      } });
      return { ok: { id: text(c.rawId), client: text(c.response.clientDataJSON), attestation: text(c.response.attestationObject) } };
    } catch (e) { return { erreur: String(e && e.name || e) }; }
  })()`;
}

/** Essais hors écran seulement : un authentificateur simulé, pour ne rien demander à Windows. */
async function simulateAuthenticator(win: BrowserWindow): Promise<void> {
  const cdp = win.webContents.debugger;
  cdp.attach('1.3');
  await cdp.sendCommand('WebAuthn.enable', { enableUI: false });
  await cdp.sendCommand('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
}

/**
 * Devant le menu, mais jamais devant la boîte de Windows Hello : elle prend le premier plan, la
 * fenêtre lui cède son « toujours au-dessus » et le reprend avec le focus. Une autre fenêtre de la
 * borne qui prend le focus (le fronton cliqué) le lui rend.
 */
function keepInFront(win: BrowserWindow): void {
  let yielded = false;
  const apply = (move: FrontMove) => {
    if (win.isDestroyed() || OFFSCREEN || move === 'keep') return;
    yielded = move === 'yield';
    win.setAlwaysOnTop(!yielded, 'screen-saver');
    if (move !== 'raise') return;
    win.moveTop();
    if (!win.isFocused()) win.focus();
  };
  const otherFocused = (_e: Electron.Event, other: BrowserWindow) => {
    if (other !== win) setImmediate(() => apply('raise'));
  };
  app.on('browser-window-focus', otherFocused);
  win.on('blur', () => setImmediate(() => apply(frontMove('blur', Boolean(BrowserWindow.getFocusedWindow()), yielded))));
  win.on('focus', () => apply(frontMove('focus', true, yielded)));
  win.once('closed', () => app.off('browser-window-focus', otherFocused));
}

export interface PasskeyHost {
  /** Où montrer la fenêtre : le centre du playfield. */
  center(): { x: number; y: number };
  /** La fenêtre se ferme : le menu reprend le premier plan. */
  closed(): void;
  log(line: string): void;
}

/** Demande une clé d'accès à Windows ; undefined si le joueur renonce ou si Windows ne le permet pas. */
export async function createPasskey(request: PasskeyRequest, host: PasskeyHost): Promise<PasskeyRegistration | undefined> {
  // Le domaine vient du service : jamais un autre que celui de la page.
  if (PAGE_HOST !== request.domaine && !(request.domaine.includes('.') && PAGE_HOST.endsWith(`.${request.domaine}`))) {
    host.log(`Catalogue : domaine de clé d’accès inattendu (${request.domaine}).`); // i18n-ignore : journal
    return undefined;
  }
  const own = session.fromPartition(`cle-acces-${randomUUID()}`);
  own.protocol.handle('https', (req) => (req.url === PAGE ? new Response(page(), { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'" } }) : new Response('', { status: 404 })));
  const width = 520;
  const height = 220;
  const { x, y } = host.center();
  const win = createWindow({
    title: 'Cyber Pinball',
    show: false,
    frame: false,
    resizable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    backgroundColor: '#030807',
    width,
    height,
    x: Math.round(x - width / 2),
    y: Math.round(y - height / 2),
    webPreferences: { session: own, sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false },
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  const gone = new Promise<{ erreur: string }>((resolve) => win.once('closed', () => resolve({ erreur: 'closed' })));
  try {
    await win.loadURL(PAGE);
    if (OFFSCREEN) await simulateAuthenticator(win);
    else {
      keepInFront(win);
      win.setAlwaysOnTop(true, 'screen-saver');
      win.show();
      win.focus();
    }
    const result = (await Promise.race([win.webContents.executeJavaScript(ceremony(request, randomUUID()), true), gone])) as { ok?: PasskeyRegistration; erreur?: string };
    if (!result.ok) host.log(`Catalogue : clé d’accès non créée (${result.erreur}).`); // i18n-ignore : journal
    return result.ok;
  } catch (error) {
    host.log(`Catalogue : clé d’accès impossible (${(error as Error).message}).`); // i18n-ignore : journal
    return undefined;
  } finally {
    if (!win.isDestroyed()) win.destroy();
    host.closed();
  }
}
