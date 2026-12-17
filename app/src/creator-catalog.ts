// L'avant-première du Catalogue des créateurs vue de la borne (phase 0) :
// ouvrir ce PC avec une clé d'invitation, lire le sommaire signé réservé aux invités, créer
// son compte de créateur. Tout ce qui vient du service et qui compte (l'invitation, le sommaire) est
// signé par l'équipe et revérifié à chaque lecture, depuis le fichier comme depuis le réseau.
// La clé saisie ne quitte pas la borne : seule son empreinte part, et elle n'est pas gardée.
//
// <données>\catalogue-avant-premiere.json ; « catalogue.json », lui, garde le souhait d'être prévenu.

import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  CREATOR_PHONE_PAGE,
  CREATOR_TERMS_VERSION,
  cleanSupportLink,
  createPhoneToken,
  createRecoveryCodes,
  creatorPhoneDigest,
  fetchTextPatiently,
  FEEDBACK_KEYS,
  inviteKeyDigest,
  language,
  normalizeInviteKey,
  parseCatalogAccess,
  readPreviewIndex,
  recoveryCodeDigest,
  recoveryProof,
  signCatalog,
  writeFileAtomic,
  type CatalogAccess,
  type CatalogIndex,
  type CatalogOp,
  type OwnWork,
  type PackHit,
  type ReviewsAnswer,
  type WorkReaction,
  type WorkSheet,
  type PasskeyRegistration,
  type PlayerKey,
  type SignedBody,
  type WorkState,
} from '@cyberpinball/core';

export const CREATOR_CATALOG_FILE = 'catalogue-avant-premiere.json';
/** Sans un octet pendant ce délai, la demande s'arrête ; une lecture lente mais vivante va au bout. */
const IDLE_MS = 15_000;

export type CatalogRefusal =
  /** Service injoignable, ou pas encore à jour. */
  | 'offline'
  /** Clé mal formée ou inconnue. */
  | 'key'
  | 'revoked'
  | 'expired'
  /** Déjà ouverte sur autant de PC qu'elle le permet. */
  | 'pcs'
  /** Nom de créateur déjà pris. */
  | 'name'
  /** Un compte existe déjà pour cette invitation ou ce joueur. */
  | 'account'
  /** Clé d'accès refusée par le service. */
  | 'passkey'
  /** QR code de l'inscription par téléphone : terminé, remplacé, ou trop vieux. */
  | 'stale'
  /** Récupération : code (ou clé rendue) inconnu, déjà utilisé, ou trop d'essais manqués. */
  | 'code'
  | 'used'
  | 'tries'
  /** Dépôt : ce PC n'est pas celui du compte, trop de créations en attente, création introuvable. */
  | 'device'
  | 'full'
  | 'gone'
  /** Commentaire sans pseudo en ligne ; cinq commentaires déjà écrits dans l'heure. */
  | 'who'
  | 'pace'
  /** Galerie : image refusée par le service (format, métadonnées), quota d'images du compte atteint. */
  | 'image'
  | 'quota'
  /** Pack : son détail est refusé, disparu du service, ou le quota de packs du compte est atteint. */
  | 'pack'
  | 'refused';

export type CatalogResult<T = object> = ({ ok: true } & T) | { ok: false; why: CatalogRefusal };

/** Ce que la clé d'accès doit signer : le défi du service, et le site auquel elle restera liée. */
export interface PasskeyRequest {
  defi: string;
  domaine: string;
  nom: string;
}

/** Une inscription par téléphone en cours. */
export interface PhoneSignup {
  nom: string;
  /** Ce QR code retrouve un compte : avec un code de récupération, ou la clé rendue par l'équipe. */
  reprise?: RecoveryWay;
  /** Adresse du QR code. */
  url: string;
  /** Empreinte de son jeton : le nom de cette inscription pour le service. */
  jeton: string;
  /** Heure de la borne où elle prend fin. */
  until: number;
}

/** Où en est le téléphone : pas encore là, page ouverte, clé créée, codes gardés, « Ce n'est pas moi », ou fini. */
export type PhoneStep = 'attente' | 'ouvert' | 'cle' | 'gardes' | 'fini' | 'refus';

/** Comment le compte se retrouve : un des dix codes, ou la clé que l'équipe rend. */
export type RecoveryWay = 'code' | 'cle';

export interface CreatorCatalogOptions {
  dataDir: string;
  key(): PlayerKey | undefined;
  /** Le pseudo et le pays qui signent un commentaire ; absent : on ne commente pas. */
  who?(): { name: string; country?: string } | undefined;
  /** Le service ; undefined : réseau simulé ou coupé, tout répond « injoignable ». */
  origin?: string;
  /** Clé publique de l'équipe ; une autre seulement pour les essais. */
  signKey?: string;
  /** Chiffre et relit les codes gardés en attendant que le joueur les note (safeStorage de Windows). */
  seal?: { hide(text: string): string; show(sealed: string): string };
  log(line: string): void;
}

interface Saved {
  v: 1;
  /** Clé publique du joueur pour qui ce PC est ouvert : un autre compte repris ici n'en hérite pas. */
  pk: string;
  /** Absent : ce PC retrouve un compte, ou lit un Catalogue ouvert à tous (`index` signé avec `ouvert`), sans invitation. */
  access?: { invitation: { pc: number; doc: SignedBody }; compte?: CatalogAccess['compte'] };
  index?: SignedBody;
  /** Créations retirées depuis ce sommaire : le service les nomme, la borne ne les montre plus. */
  retirees?: string[];
  /** Où ce PC a fait créer la clé d'accès du compte ; absent : compte créé ailleurs. */
  where?: 'phone' | 'pc';
  /**
   * Compte demandé, codes pas encore notés par le joueur. Écrit avant l'envoi : ni une réponse perdue ni un
   * arrêt ne fait perdre les codes. La même demande se renvoie telle quelle jusqu'à une réponse (le service la
   * reconnaît à sa clé d'accès et à ses codes) ; `created` : il a répondu oui.
   */
  pending?: { nom: string; cred: PasskeyRegistration; codes: string; created?: boolean; reprise?: RecoveryWay };
}

const REASONS: Record<string, CatalogRefusal> = { pseudo: 'who', rythme: 'pace', commentaire: 'gone', cle: 'key', revoquee: 'revoked', expiree: 'expired', pc: 'pcs', nom: 'name', compte: 'account', 'cle-acces': 'passkey', perime: 'stale', nombre: 'stale', code: 'code', utilise: 'used', essais: 'tries', 'pc-depot': 'device', trop: 'full', creation: 'gone', image: 'image', metadonnees: 'image', empreinte: 'image', 'quota-images': 'quota', poids: 'image', taille: 'image', pack: 'pack', 'quota-packs': 'pack' };

export function createCreatorCatalog(opts: CreatorCatalogOptions) {
  const file = path.join(opts.dataDir, CREATOR_CATALOG_FILE);
  const signKey = opts.signKey ?? FEEDBACK_KEYS.sign;
  let saved: Saved | undefined = load();
  let lastT = 0;
  /** La preuve acceptée, le temps de créer la clé d'accès neuve. */
  let recovery: { nom: string; way: RecoveryWay } | undefined;

  function load(): Saved | undefined {
    try {
      const raw = JSON.parse(fs.readFileSync(file, 'utf8')) as Saved;
      return raw?.v === 1 && typeof raw.pk === 'string' && (raw.access || raw.pending || raw.index) ? raw : undefined;
    } catch {
      return undefined;
    }
  }

  function keep(next: Saved | undefined): void {
    saved = next;
    try {
      if (next) writeFileAtomic(file, `${JSON.stringify(next, null, 2)}\n`);
      else fs.rmSync(file, { force: true });
    } catch (error) {
      opts.log(`Catalogue : avant-première non enregistrée (${(error as Error).message}).`); // i18n-ignore : journal
    }
  }

  /** L'invitation de ce PC, sa signature revérifiée ; undefined : pas invité. */
  function access(): CatalogAccess | undefined {
    return saved && saved.pk === opts.key()?.publicKey ? parseCatalogAccess(saved.access, signKey) : undefined;
  }

  /** Le sommaire signé : à l'invité, ou à tout PC quand le Catalogue est ouvert (`ouvert` est signé avec lui). */
  function signedIndex(): CatalogIndex | undefined {
    if (!saved?.index || saved.pk !== opts.key()?.publicKey) return undefined;
    const read = readPreviewIndex(saved.index, signKey);
    return read && (read.ouvert || access()) ? read : undefined;
  }

  /** Le Catalogue est ouvert à tous : lu et installable sans clé d'invitation (sommaire signé, jamais un simple drapeau). */
  function open(): boolean {
    return signedIndex()?.ouvert === true;
  }

  function index(): CatalogIndex | undefined {
    const read = signedIndex();
    const gone = new Set(saved?.retirees ?? []);
    return read && gone.size ? { ...read, oeuvres: read.oeuvres.filter((o) => !gone.has(o.id)) } : read;
  }

  async function call(route: string, op: CatalogOp, extra?: Record<string, string>): Promise<{ status: number; json: Record<string, unknown> } | undefined> {
    const key = opts.key();
    if (!key || !opts.origin) return undefined;
    lastT = Math.max(Date.now(), lastT + 1);
    try {
      // Un seul essai : la signature ne sert qu'une fois (anti-rejeu).
      const res = await fetchTextPatiently(`${opts.origin.replace(/\/+$/, '')}/api/catalogue/${route}`, {
        attempts: 1,
        idleMs: IDLE_MS,
        init: { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(extra ? { ...signCatalog(key, op, lastT), ...extra } : signCatalog(key, op, lastT)) },
      });
      let json: unknown;
      try {
        json = JSON.parse(res.text);
      } catch {
        json = {};
      }
      return { status: res.status, json: json && typeof json === 'object' ? (json as Record<string, unknown>) : {} };
    } catch (error) {
      opts.log(`Catalogue : service injoignable (${(error as Error).message}).`); // i18n-ignore : journal
      return undefined;
    }
  }

  function refusal(r: { status: number; json: Record<string, unknown> } | undefined): { ok: false; why: CatalogRefusal } {
    const word = typeof r?.json.erreur === 'string' ? r.json.erreur : '';
    const why = !r || r.status >= 500 || (r.status === 429 && word !== 'essais' && word !== 'rythme') || (r.status === 404 && word !== 'cle' && word !== 'perime' && word !== 'code' && word !== 'creation' && word !== 'commentaire' && word !== 'image' && word !== 'pack') ? 'offline' : (REASONS[word] ?? 'refused');
    if (r) opts.log(`Catalogue : refusé par le service (HTTP ${r.status} ${word}).`); // i18n-ignore : journal
    return { ok: false, why };
  }

  /**
   * Où ce PC a fait créer la clé du compte, pour la copie gardée ici. Le droit de déposer, lui, est celui du service :
   * s'il dit que ce PC dépose (`depot`) et que la copie manque (compte créé avant qu'elle existe, écriture perdue
   * dans une course), elle est refaite ; jamais défaite sur un simple « non », qu'une réponse lente peut dire.
   */
  function whereAfter(json: Record<string, unknown>, pk: string): { where?: 'phone' | 'pc' } {
    const had = saved?.pk === pk ? saved.where : undefined;
    const where = had ?? (json.depot === true ? 'pc' : undefined);
    return where ? { where } : {};
  }

  /** Garde une réponse du service ; faux si l'invitation n'est pas signée par l'équipe. */
  function accept(json: Record<string, unknown>): boolean {
    const got = parseCatalogAccess(json, signKey);
    const pk = opts.key()?.publicKey;
    if (!got || !pk) return false;
    const known = signedIndex();
    const fresh = readPreviewIndex(json.index, signKey);
    // Un sommaire plus ancien que celui de la borne est laissé : il ferait réapparaître ce qui a été retiré.
    const doc = fresh && fresh.numero >= (known?.numero ?? 0) ? (json.index as SignedBody) : known ? saved?.index : undefined;
    const retirees = Array.isArray(json.retirees) ? json.retirees.filter((id): id is string => typeof id === 'string') : saved?.pk === pk ? saved.retirees : undefined;
    keep({ v: 1, pk, ...(retirees?.length ? { retirees } : {}), access: { invitation: { pc: got.pc, doc: got.doc }, ...(got.compte ? { compte: got.compte } : {}) }, ...(doc ? { index: { b: doc.b, s: doc.s } } : {}), ...(got.compte ? whereAfter(json, pk) : {}), ...(saved?.pk === pk && saved.pending ? { pending: saved.pending } : {}) });
    return true;
  }

  /**
   * Garde la réponse « ouvert » du service pour un PC sans invitation (ou dont l'invitation n'a plus cours) :
   * seulement si le sommaire signé le dit. Les créations retirées depuis restent masquées.
   */
  function acceptOpen(json: Record<string, unknown>): boolean {
    const pk = opts.key()?.publicKey;
    if (!pk || json.ouvert !== true) return false;
    const known = signedIndex();
    const fresh = readPreviewIndex(json.index, signKey);
    const doc = fresh && fresh.numero >= (known?.numero ?? 0) ? (json.index as SignedBody) : known ? saved?.index : undefined;
    if (!doc || readPreviewIndex(doc, signKey)?.ouvert !== true) return false;
    const retirees = Array.isArray(json.retirees) ? json.retirees.filter((id): id is string => typeof id === 'string') : saved?.pk === pk ? saved.retirees : undefined;
    keep({ v: 1, pk, ...(retirees?.length ? { retirees } : {}), index: { b: doc.b, s: doc.s }, ...(saved?.pk === pk && saved.pending?.reprise ? { pending: saved.pending } : {}) });
    return true;
  }

  /** Le Catalogue a refermé : ce PC non invité n'en garde rien (une récupération de compte en cours reste). */
  function closeOpening(): void {
    if (access() || !saved) return;
    keep(saved.pending?.reprise ? { v: 1, pk: saved.pk, pending: saved.pending } : undefined);
  }

  /**
   * PC sans invitation : le Catalogue est-il ouvert à tous ? Une demande signée, au service seul ; hors réseau,
   * la borne garde ce qu'elle savait.
   */
  async function checkOpening(): Promise<boolean> {
    if (access() || !opts.key()) return open();
    const r = await call('avant-premiere', { op: 'cat-etat', n: signedIndex()?.numero ?? 0 });
    if (r?.status === 200) return acceptOpen(r.json) || (closeOpening(), false);
    if (r && (r.status === 403 || r.status === 410)) closeOpening();
    return open();
  }

  /** Ouvre ce PC avec la clé saisie, puis lit le sommaire. */
  async function activate(typed: string): Promise<CatalogResult> {
    const key = normalizeInviteKey(typed);
    if (!key) return { ok: false, why: 'key' };
    const r = await call('invitation', { op: 'cat-activer', cle: inviteKeyDigest(key) });
    if (r?.status !== 200) return refusal(r);
    if (!accept(r.json)) return { ok: false, why: 'refused' };
    await refresh();
    return { ok: true };
  }

  /**
   * Relit l'invitation et le sommaire. Une invitation révoquée, ou inconnue du service, referme ce PC ;
   * sans réseau, la borne garde ce qu'elle a déjà.
   */
  async function refresh(): Promise<CatalogResult> {
    if (!access()) return (await checkOpening()) ? { ok: true } : { ok: false, why: 'key' };
    const r = await call('avant-premiere', { op: 'cat-etat', n: index()?.numero ?? 0 });
    // Invitation révoquée pendant que le Catalogue est ouvert : ce PC y garde la lecture, plus le dépôt.
    if (r?.status === 200) return accept(r.json) || acceptOpen(r.json) ? { ok: true } : { ok: false, why: 'refused' };
    const no = refusal(r);
    if ((r?.status === 410 && no.why === 'revoked') || (r?.status === 403 && r.json.erreur === 'invitation')) {
      keep(undefined);
      return { ok: false, why: 'revoked' };
    }
    return no;
  }

  /**
   * Crée le compte de créateur : le défi du service, la clé d'accès (`passkey` : Windows Hello ; undefined
   * si le joueur renonce), puis l'envoi. Rend les codes de récupération, gardés jusqu'à codesKept().
   */
  async function createAccount(nom: string, passkey: (request: PasskeyRequest) => Promise<PasskeyRegistration | undefined>): Promise<CatalogResult<{ codes: string[] }> | { ok: false; why: 'cancelled' }> {
    const asked = await call('compte/defi', { op: 'cat-defi' });
    if (asked?.status !== 200 || typeof asked.json.defi !== 'string' || typeof asked.json.domaine !== 'string') return refusal(asked);
    const cred = await passkey({ defi: asked.json.defi, domaine: asked.json.domaine, nom });
    if (!cred) return { ok: false, why: 'cancelled' };
    if (!saved) return { ok: false, why: 'revoked' };
    const codes = createRecoveryCodes();
    keep({ ...saved, pending: { nom, cred, codes: (opts.seal?.hide ?? String)(codes.join(' ')) } });
    return resumeAccount();
  }

  // ─── Retrouver un compte : la preuve, puis une clé d'accès neuve ───────────────────────────────

  /** Envoie l'empreinte du code (ou de la clé rendue) : le nom du compte, et de quelle preuve il s'agit. */
  async function recover(typed: string): Promise<CatalogResult<{ nom: string; way: RecoveryWay }>> {
    const proof = recoveryProof(typed);
    if (!proof) return { ok: false, why: 'code' };
    const r = await call('compte/recuperer', { op: 'cat-recup', ...proof });
    if (r?.status !== 200) return refusal(r);
    recovery = { nom: String(r.json.nom), way: r.json.moyen === 'cle' ? 'cle' : 'code' };
    return { ok: true, ...recovery };
  }

  /** La clé d'accès neuve faite sur ce PC ; un compte rendu par l'équipe reçoit aussi dix codes neufs. */
  async function recoverAccount(passkey: (request: PasskeyRequest) => Promise<PasskeyRegistration | undefined>): Promise<CatalogResult<{ codes: string[] }> | { ok: false; why: 'cancelled' }> {
    const pk = opts.key()?.publicKey;
    if (!recovery || !pk) return { ok: false, why: 'stale' };
    const { nom, way } = recovery;
    const asked = await call('compte/recuperer/defi', { op: 'cat-recup-defi' });
    if (asked?.status !== 200 || typeof asked.json.defi !== 'string' || typeof asked.json.domaine !== 'string') return refusal(asked);
    const cred = await passkey({ defi: asked.json.defi, domaine: asked.json.domaine, nom });
    if (!cred) return { ok: false, why: 'cancelled' };
    const codes = way === 'cle' ? createRecoveryCodes() : [];
    keep({ ...(saved?.pk === pk ? saved : { v: 1, pk }), pending: { nom, cred, codes: (opts.seal?.hide ?? String)(codes.join(' ')), reprise: way } });
    return resumeAccount();
  }

  /** Le même QR code que pour créer le compte, suivi et validé par les mêmes demandes. */
  async function recoverPhone(): Promise<CatalogResult<{ signup: PhoneSignup }>> {
    if (!recovery) return { ok: false, why: 'stale' };
    const token = createPhoneToken();
    const jeton = creatorPhoneDigest(token);
    const r = await call('compte/recuperer/telephone', { op: 'cat-recup-tel', jeton, lang: language() });
    if (r?.status !== 201) return refusal(r);
    return { ok: true, signup: { nom: recovery.nom, reprise: recovery.way, url: CREATOR_PHONE_PAGE + token, jeton, until: Date.now() + (Number(r.json.reste) || 0) } };
  }

  /** La demande en attente de ce joueur ; une création n'a de sens qu'avec son invitation. */
  function waitingRequest(): Saved['pending'] {
    const pending = saved && saved.pk === opts.key()?.publicKey ? saved.pending : undefined;
    return pending && (pending.reprise || access()) ? pending : undefined;
  }

  /** La demande en attente, ou les codes à garder, viennent d'une récupération. */
  const recovering = (): boolean => Boolean(waitingRequest()?.reprise);

  /** Les codes d'un compte créé, tant que le joueur n'a pas dit les avoir gardés. */
  function pendingCodes(): string[] | undefined {
    const pending = waitingRequest();
    if (!pending) return undefined;
    try {
      return (opts.seal?.show ?? String)(pending.codes).split(' ').filter(Boolean);
    } catch (error) {
      opts.log(`Catalogue : codes illisibles (${(error as Error).message}).`); // i18n-ignore : journal
      return undefined;
    }
  }

  /** Où en est la création du compte : envoi à reprendre, ou codes à montrer. */
  function pending(): 'send' | 'codes' | undefined {
    const asked = waitingRequest();
    if (!asked) return undefined;
    return asked.created ? (pendingCodes()?.length ? 'codes' : undefined) : 'send';
  }

  /** Envoie, ou renvoie, la demande en attente. Sans réponse claire du service, elle reste à reprendre. */
  async function resumeAccount(): Promise<CatalogResult<{ codes: string[] }>> {
    const asked = saved?.pending;
    const codes = pendingCodes();
    if (!asked || !codes) {
      if (saved) keep({ ...saved, pending: undefined });
      return { ok: false, why: 'refused' };
    }
    const send = () =>
      asked.reprise
        ? call('compte/recuperer/cle', { op: 'cat-recup-cle', cred: asked.cred, ...(codes.length ? { codes: codes.map(recoveryCodeDigest) } : {}) })
        : call('compte', { op: 'cat-compte', nom: asked.nom, lang: language(), cred: asked.cred, codes: codes.map(recoveryCodeDigest), conditions: CREATOR_TERMS_VERSION });
    const unclear = (r: Awaited<ReturnType<typeof send>>) => !r || r.status >= 500 || r.status === 429;
    let r = await send();
    if (unclear(r)) r = await send();
    if (r?.status === 201) {
      // Retrouvé avec un code : aucun code neuf à garder.
      if (saved) keep({ ...saved, where: 'pc', pending: codes.length ? { ...asked, created: true } : undefined });
      if (!accept(r.json)) await refresh();
      return { ok: true, codes };
    }
    if (!unclear(r) && saved) keep({ ...saved, pending: undefined });
    return refusal(r);
  }

  /** Le joueur a gardé ses codes : la borne les oublie. */
  function codesKept(): void {
    if (saved) keep({ ...saved, pending: undefined });
  }

  // ─── Publier une création ──────────────────────────────────────────────────────────────────────

  async function works(route: string, op: CatalogOp): Promise<CatalogResult<{ works: OwnWork[]; id?: string }>> {
    const r = await call(route, op);
    if (!r || (r.status !== 200 && r.status !== 201) || !Array.isArray(r.json.creations)) return refusal(r);
    return { ok: true, works: r.json.creations as OwnWork[], ...(typeof r.json.id === 'string' ? { id: r.json.id } : {}) };
  }

  const myWorks = () => works('compte/creations', { op: 'cat-creations' });
  /** Le lien de soutien du créateur (https) ; `null` l'ôte. Il rejoint le sommaire à sa prochaine publication par l'équipe. */
  async function setSupport(lien: string | null): Promise<CatalogResult<{ lien: string | null }>> {
    if (lien !== null && cleanSupportLink(lien) === undefined) return { ok: false, why: 'refused' };
    const r = await call('compte/soutien', { op: 'cat-soutien', lien });
    if (r?.status !== 200) return refusal(r);
    return { ok: true, lien: typeof r.json.soutien === 'string' ? r.json.soutien : null };
  }
  /** Le lien de soutien déjà enregistré pour ce compte (le service le rend avec la liste des créations). */
  async function mySupport(): Promise<CatalogResult<{ lien: string | null }>> {
    const r = await call('compte/creations', { op: 'cat-creations' });
    if (!r || r.status !== 200) return refusal(r);
    return { ok: true, lien: typeof r.json.soutien === 'string' ? r.json.soutien : null };
  }
  /** Envoie la fiche à contrôler. Renvoyée telle quelle après une réponse perdue : la même création. */
  const deposit = (fiche: WorkSheet) => works('compte/creations/deposer', { op: 'cat-depot', fiche });
  const withdraw = (id: string) => works('compte/creations/retirer', { op: 'cat-retirer', id });
  /** La fiche en cours d'une de ses créations (la modification en attente si elle existe), pour la reprendre. */
  async function readWork(id: string): Promise<CatalogResult<{ etat: WorkState; fiche: WorkSheet; modification: boolean }>> {
    const r = await call('compte/creations/lire', { op: 'cat-creation', id });
    if (r?.status !== 200 || !r.json.fiche || typeof r.json.etat !== 'string') return refusal(r);
    return { ok: true, etat: r.json.etat as WorkState, fiche: r.json.fiche as WorkSheet, modification: r.json.modification === true };
  }
  /** Remplace la fiche d'une de ses créations, à n'importe quel état sauf retirée : en contrôle sur place, publiée en attente du contrôle. */
  const modify = (id: string, fiche: WorkSheet) => works('compte/creations/modifier', { op: 'cat-modifier', id, fiche });

  // ---------- La galerie ----------

  /** Envoie une image préparée (prepareGalleryImage) et sa miniature ; le service rend son identifiant. */
  async function sendImage(image: { data: Buffer; sha256: string }, mini: { data: Buffer; sha256: string }): Promise<CatalogResult<{ id: string }>> {
    const r = await call('compte/images/envoyer', { op: 'cat-image-envoi', sha256: image.sha256, mini: mini.sha256 }, { d: image.data.toString('base64'), m: mini.data.toString('base64') });
    if (!r || (r.status !== 200 && r.status !== 201) || typeof r.json.id !== 'string') return refusal(r);
    return { ok: true, id: r.json.id };
  }

  /** Retire une image envoyée qui n'est dans aucune création. */
  async function removeImage(id: string): Promise<CatalogResult> {
    const r = await call('compte/images/retirer', { op: 'cat-image-retirer', id });
    return r?.status === 200 ? { ok: true } : refusal(r);
  }

  /** Les octets d'une image de la galerie (v : l'image ou sa miniature), réservés aux PC invités. */
  async function readImage(id: string, v: 'g' | 'm'): Promise<CatalogResult<{ bytes: Buffer; type: string }>> {
    const key = opts.key();
    if (!key || !opts.origin) return { ok: false, why: 'offline' };
    lastT = Math.max(Date.now(), lastT + 1);
    try {
      const res = await fetch(`${opts.origin.replace(/\/+$/, '')}/api/catalogue/images`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(signCatalog(key, { op: 'cat-image', id, vue: v }, lastT)),
        signal: AbortSignal.timeout(30_000),
      });
      const type = res.headers.get('content-type') ?? '';
      if (res.ok && /^image\/(jpeg|png|gif|webp)$/.test(type)) return { ok: true, bytes: Buffer.from(await res.arrayBuffer()), type };
      let json: unknown;
      try {
        json = JSON.parse(await res.text());
      } catch {
        json = {};
      }
      return refusal({ status: res.status, json: json && typeof json === 'object' ? (json as Record<string, unknown>) : {} });
    } catch (error) {
      opts.log(`Catalogue : image injoignable (${(error as Error).message}).`); // i18n-ignore : journal
      return { ok: false, why: 'offline' };
    }
  }

  // ---------- Les packs ----------

  /** Envoie le détail d'un pack (packDetailText) avant la fiche qui en porte l'empreinte ; renvoyé tel quel, c'est le même détail. */
  async function sendPack(texte: string, empreinte: string, nombre: number): Promise<CatalogResult> {
    const r = await call('compte/packs/envoyer', { op: 'cat-pack-depot', empreinte, nombre }, { detail: texte });
    if (r && (r.status === 200 || r.status === 201)) return { ok: true };
    const refused = refusal(r);
    // « empreinte », « poids » et « taille » sont des mots d'image pour le reste du service : ici c'est le détail du pack.
    return refused.why === 'image' ? { ok: false, why: 'pack' } : refused;
  }

  /** Le détail du pack d'une création (le texte exact : la fiche signée en porte l'empreinte, que l'appelant vérifie). */
  async function readPack(id: string): Promise<CatalogResult<{ detail: string }>> {
    const r = await call('pack', { op: 'cat-pack', id });
    if (!r || r.status !== 200 || typeof r.json.detail !== 'string') return refusal(r);
    return { ok: true, detail: r.json.detail };
  }

  /** Les packs publiés dont les noms de fichiers répondent à ces mots (déjà rendus comparables, searchWords). */
  async function searchPacks(mots: string[]): Promise<CatalogResult<{ packs: PackHit[] }>> {
    const r = await call('recherche', { op: 'cat-recherche', mots });
    if (!r || r.status !== 200 || !Array.isArray(r.json.packs)) return refusal(r);
    const packs: PackHit[] = [];
    for (const p of r.json.packs as Partial<PackHit>[]) {
      if (!p || typeof p.id !== 'string' || !Array.isArray(p.trouves) || !Array.isArray(p.noms) || !Number.isSafeInteger(p.nombre)) continue;
      packs.push({ id: p.id, trouves: p.trouves.filter((w): w is string => typeof w === 'string').slice(0, 6), noms: p.noms.filter((n): n is string => typeof n === 'string').map((n) => n.slice(0, 200)).slice(0, 3), nombre: p.nombre! });
    }
    return { ok: true, packs };
  }

  // ---------- Votes et commentaires ----------

  async function review(route: string, op: CatalogOp): Promise<CatalogResult<ReviewsAnswer>> {
    const r = await call(route, op);
    if (!r || r.status !== 200 || !r.json.resumes) return refusal(r);
    return { ok: true, ...(r.json as unknown as ReviewsAnswer) };
  }

  const reviews = (id?: string) => review('avis', { op: 'cat-avis', ...(id ? { id } : {}) });
  const react = (id: string, sorte: WorkReaction | null) => review('avis/reagir', { op: 'cat-reagir', id, sorte });
  async function comment(id: string, texte: string, parent?: string): Promise<CatalogResult<ReviewsAnswer>> {
    const qui = opts.who?.();
    return review('avis/commenter', { op: 'cat-commenter', id, texte, ...(parent ? { parent } : {}), lang: language(), qui: qui ?? { name: '' } });
  }
  const hideComment = (commentaire: string) => review('avis/masquer', { op: 'cat-masquer', commentaire });
  const reportComment = (commentaire: string) => review('avis/signaler', { op: 'cat-signaler', commentaire });

  // ─── Le compte créé avec un téléphone : la borne montre le QR code, suit, puis valide ───────────────

  async function phoneStart(nom: string): Promise<CatalogResult<{ signup: PhoneSignup }>> {
    const token = createPhoneToken();
    const jeton = creatorPhoneDigest(token);
    const r = await call('compte/telephone', { op: 'cat-tel-ouvrir', jeton, nom, lang: language(), conditions: CREATOR_TERMS_VERSION });
    if (r?.status !== 201) return refusal(r);
    return { ok: true, signup: { nom, url: CREATOR_PHONE_PAGE + token, jeton, until: Date.now() + (Number(r.json.reste) || 0) } };
  }

  /** `number` : celui que les deux écrans montrent, une fois les codes gardés. */
  async function phoneState(signup: PhoneSignup): Promise<CatalogResult<{ step: PhoneStep; until: number; number?: string }>> {
    const r = await call('compte/telephone/etat', { op: 'cat-tel-etat', jeton: signup.jeton });
    if (r?.status !== 200) return refusal(r);
    return { ok: true, step: r.json.etat as PhoneStep, until: Date.now() + (Number(r.json.reste) || 0), ...(typeof r.json.nombre === 'string' ? { number: r.json.nombre } : {}) };
  }

  /** Le joueur a vu le même nombre : le compte se crée. Une réponse perdue se redemande, le service la redonne. */
  async function phoneConfirm(signup: PhoneSignup, number: string): Promise<CatalogResult> {
    const send = () => call('compte/telephone/valider', { op: 'cat-tel-valider', jeton: signup.jeton, nombre: number });
    const r = (await send()) ?? (await send());
    if (r?.status === 201 && !accept(r.json)) await refresh();
    // Un compte retrouvé existait déjà : seul un oui du service dit que la clé a changé.
    if (signup.reprise && r?.status !== 201) return refusal(r);
    // Toujours rien : l'invitation relue dit si le compte existe.
    if (!r) await refresh();
    if (!access()?.compte) return r?.status === 201 ? { ok: false, why: 'offline' } : refusal(r);
    if (saved && (!r || r.status === 201)) keep({ ...saved, where: 'phone' });
    return { ok: true };
  }

  async function phoneCancel(signup: PhoneSignup): Promise<void> {
    await call('compte/telephone/annuler', { op: 'cat-tel-annuler', jeton: signup.jeton });
  }

  /** Où est la clé d'accès du compte, si ce PC le sait. */
  const keyPlace = (): 'phone' | 'pc' | undefined => (access()?.compte ? saved?.where : undefined);

  /**
   * Le compte de créateur de ce joueur. `here` : créé ou retrouvé depuis ce PC, « Supprimer mon compte » l'efface
   * alors aussi ; ouvert ici avec la seule clé d'invitation, il reste.
   */
  function ownAccount(): { id: string; nom: string; here: boolean } | undefined {
    const compte = access()?.compte;
    return compte ? { id: compte.id, nom: compte.nom, here: Boolean(saved?.where) } : undefined;
  }

  return { ownAccount, access, index, open, checkOpening, setSupport, mySupport, activate, refresh, createAccount, resumeAccount, pending, pendingCodes, codesKept, recover, recoverAccount, recoverPhone, recovering, phoneStart, phoneState, phoneConfirm, phoneCancel, keyPlace, myWorks, deposit, withdraw, readWork, modify, sendImage, removeImage, readImage, sendPack, readPack, searchPacks, reviews, react, comment, hideComment, reportComment };
}

export type CreatorCatalog = ReturnType<typeof createCreatorCatalog>;
