// Catalogue des créateurs, phase 0 : l'avant-première sur
// invitation. Le format commun à la console de l'équipe (qui fabrique et signe), au service
// (packages/service-telephone/catalogue.mjs, qui garde et rend) et à la borne (qui vérifie) :
// - la clé d'invitation, CPCAT-XXXX-XXXX-XXXX-XXXX : seize signes sans O, 0, I ni 1 (80 bits) ;
//   le service n'en reçoit jamais que l'empreinte ;
// - l'invitation et l'index d'avant-première, signés par la clé d'administration, chacun sous son
//   préfixe : une signature de l'un ne vaut jamais pour l'autre ;
// - les codes de récupération du compte, fabriqués sur la borne, dont seules les empreintes partent.
//
// Ce module ne parle pas au réseau et n'écrit rien : voir app/src/creator-catalog.ts.

import * as crypto from 'node:crypto';
import { readWorkSheet, type WorkSheet } from './creator-work';
import { FEEDBACK_KEYS, FEEDBACK_PREFIX, type SignedBody } from './feedback';
import { signText, verifyText, type PlayerKey } from './sharing';

/** Documents signés par l'administration : ce préfixe, puis le texte du document (les mêmes que catalogue.mjs). */
export const CATALOG_INVITATION_PREFIX = 'cyberpinball:catalogue-invitation:v1\n';
export const CATALOG_INDEX_PREFIX = 'cyberpinball:catalogue-index:v1\n';
export const CATALOG_RETURN_PREFIX = 'cyberpinball:catalogue-rendre:v1\n';
/** Durée de la clé de récupération que l'équipe rend (le service en accepte sept jours au plus). */
export const RETURN_HOURS = 48;
export const CATALOG_PREVIEW_CHANNEL = 'avant-premiere';
/** Créations publiées qu'il faut pour ouvrir le Catalogue à tous (décision du 16/12/2026) ; le service le vérifie aussi (CAT_OPEN_MIN). */
export const CATALOG_OPEN_MIN = 5;
/** Version des conditions des créateurs que l'écran fait accepter ; à augmenter quand leur texte change. */
export const CREATOR_TERMS_VERSION = 1;
/** Durée d'une invitation et nombre de PC qu'elle ouvre, sauf autre choix de l'équipe. */
export const INVITE_DAYS = 30;
export const INVITE_PC = 3;
export const RECOVERY_CODES = 10;

/** Les signes d'une clé : 32, sans ceux qui se confondent (O et 0, I et 1). */
export const CATALOG_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const INVITE_MARK = 'CPCAT';
/** Signes tirés au sort d'une clé d'invitation, sans « CPCAT » ni tirets. */
export const INVITE_LENGTH = 16;

const DAY_MS = 86_400_000;
const CONTROL = /\p{Cc}/u;
const HEX64 = /^[0-9a-f]{64}$/;

// ---------- Les clés et les codes ----------

/** `n` signes de l'alphabet, au hasard : 32 signes, donc cinq bits par octet tiré, sans biais. */
function randomSigns(n: number): string {
  return [...crypto.randomBytes(n)].map((b) => CATALOG_ALPHABET[b & 31]).join('');
}

const groups = (signs: string): string => signs.match(/.{1,4}/g)?.join('-') ?? '';

export function createInviteKey(): string {
  let signs = randomSigns(INVITE_LENGTH);
  // Jamais « CPCAT » en tête des signes tirés : tapé en entier, il se confondrait avec la marque.
  while (signs.startsWith(INVITE_MARK)) signs = randomSigns(INVITE_LENGTH);
  return inviteKeyText(signs);
}

/**
 * Les signes d'une clé tels qu'on les tape ou les colle : minuscules, espaces, tirets et « CPCAT »
 * retirés, seize au plus. Un message entier collé rend la clé qu'il contient.
 */
export function inviteKeySigns(typed: string): string {
  const text = typed.toUpperCase();
  const whole = /CPCAT((?:[\s-]*[A-HJ-NP-Z2-9]){16})(?![A-Z0-9])/.exec(text);
  const signs = whole ? whole[1]! : text.replace(/^\s*CPCAT/, '');
  return [...signs].filter((c) => CATALOG_ALPHABET.includes(c)).slice(0, INVITE_LENGTH).join('');
}

/** La clé affichée pendant la saisie : « CPCAT-7KQ4-M2 ». */
export function inviteKeyText(signs: string): string {
  return `${INVITE_MARK}-${groups(signs)}`;
}

/** La clé entière et bien formée, ou undefined. */
export function normalizeInviteKey(typed: string): string | undefined {
  const signs = inviteKeySigns(typed);
  return signs.length === INVITE_LENGTH ? inviteKeyText(signs) : undefined;
}

const digest = (domain: string, text: string): string => crypto.createHash('sha256').update(`${domain}\n${text}`, 'utf8').digest('hex');

/** Ce que le service garde d'une clé : elle ne s'en retrouve pas (80 bits au hasard). */
export function inviteKeyDigest(key: string): string {
  return digest('cyberpinball:catalogue-cle:v1', key);
}

/** Dix codes de récupération « XXXX-XXXX-XXXX-XXXX », montrés une seule fois. */
export function createRecoveryCodes(): string[] {
  const codes = new Set<string>();
  while (codes.size < RECOVERY_CODES) codes.add(groups(randomSigns(16)));
  return [...codes];
}

export function recoveryCodeDigest(code: string): string {
  return digest('cyberpinball:catalogue-recuperation:v1', code);
}

/**
 * Ce que la borne envoie pour retrouver un compte : la même saisie, lue comme un code de récupération et comme la
 * clé que l'équipe rend. undefined si elle n'a pas les seize signes.
 */
export function recoveryProof(typed: string): { code: string; cle: string } | undefined {
  const signs = inviteKeySigns(typed);
  return signs.length === INVITE_LENGTH ? { code: recoveryCodeDigest(groups(signs)), cle: inviteKeyDigest(inviteKeyText(signs)) } : undefined;
}

/** Page du téléphone qui crée la clé d'accès (packages/service-telephone/public/createur.html) ; le jeton est dans le fragment. */
/** Le registre des créateurs sur son propre service (VPS). PAS encore l'adresse par défaut de la borne : tant que le DNS et le service ne sont pas en place (et la bascule faite), la borne appelle le Worker, qui la renvoie ici (308). */
export const CREATOR_CATALOG_ORIGIN = 'https://catalogue.cyberpinball.com';
export const CREATOR_PHONE_PAGE = 'https://t.cyberpinball.com/createur#';

/** Jeton d'un QR code d'inscription : au hasard, neuf à chaque fois. */
export function createPhoneToken(): string {
  return crypto.randomBytes(16).toString('base64url');
}

export function creatorPhoneDigest(token: string): string {
  return digest('cyberpinball:catalogue-telephone:v1', token);
}

/** Nom public d'un créateur, comme dans ses crédits : 2 à 40 signes (même règle que cleanCreatorName du service). */
export function cleanCreatorName(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const s = value.normalize('NFC').replace(/\s+/g, ' ').trim();
  return s.length < 2 || s.length > 40 || CONTROL.test(s) || !/[\p{L}\p{N}]/u.test(s) ? undefined : s;
}

// ---------- L'invitation ----------

export interface CatalogInvitation {
  id: string;
  /** Empreinte de la clé (inviteKeyDigest). */
  cle: string;
  nom: string;
  expire: number;
  /** Nombre de PC au plus. */
  pc: number;
}

function signDocument(privatePem: string, prefix: string, body: object): SignedBody {
  const b = JSON.stringify(body);
  return { b, s: crypto.sign(null, Buffer.from(prefix + b, 'utf8'), crypto.createPrivateKey(privatePem)).toString('base64') };
}

function readDocument(doc: unknown, prefix: string, publicKey: string): Record<string, unknown> | undefined {
  const d = doc as Partial<SignedBody> | undefined;
  if (typeof d?.b !== 'string' || typeof d.s !== 'string' || !verifyText(prefix + d.b, d.s, publicKey)) return undefined;
  try {
    const body: unknown = JSON.parse(d.b);
    return body && typeof body === 'object' && !Array.isArray(body) && (body as { v?: unknown }).v === 1 ? (body as Record<string, unknown>) : undefined;
  } catch {
    return undefined;
  }
}

/** Nouvelle invitation, signée par la clé d'administration. `key` ne sort d'ici que vers l'équipe, jamais vers le service. */
export function createInvitation(privatePem: string, who: { nom: string; days?: number; pc?: number }, now = Date.now()): { key: string; invitation: CatalogInvitation; doc: SignedBody } {
  const nom = cleanCreatorName(who.nom);
  if (!nom) throw new Error('nom de créateur invalide'); // i18n-ignore : console de l'équipe
  const key = createInviteKey();
  const invitation: CatalogInvitation = {
    id: `i_${crypto.randomBytes(8).toString('base64url').slice(0, 10)}`,
    cle: inviteKeyDigest(key),
    nom,
    expire: now + (who.days ?? INVITE_DAYS) * DAY_MS,
    pc: who.pc ?? INVITE_PC,
  };
  return { key, invitation, doc: signDocument(privatePem, CATALOG_INVITATION_PREFIX, { v: 1, ...invitation }) };
}

/** L'invitation d'un document signé ; undefined si la signature n'est pas celle de l'administration. */
export function readInvitation(doc: unknown, publicKey: string = FEEDBACK_KEYS.sign): CatalogInvitation | undefined {
  const d = readDocument(doc, CATALOG_INVITATION_PREFIX, publicKey);
  const nom = cleanCreatorName(d?.nom);
  if (!d || !nom || typeof d.id !== 'string' || typeof d.cle !== 'string' || !HEX64.test(d.cle)) return undefined;
  if (!Number.isSafeInteger(d.expire) || !Number.isInteger(d.pc)) return undefined;
  return { id: d.id, cle: d.cle, nom, expire: d.expire as number, pc: d.pc as number };
}

/** « Rendre le compte » : une clé neuve, à usage unique et de courte durée, signée par la clé d'administration. */
export function createAccountReturn(privatePem: string, compte: string, now = Date.now(), hours = RETURN_HOURS): { key: string; expire: number; doc: SignedBody } {
  const key = createInviteKey();
  const expire = now + hours * 3_600_000;
  return { key, expire, doc: signDocument(privatePem, CATALOG_RETURN_PREFIX, { v: 1, compte, cle: inviteKeyDigest(key), expire }) };
}

// ---------- L'index d'avant-première ----------

export interface CatalogCreator {
  id: string;
  nom: string;
  /** Lien de soutien, présent seulement si le créateur l'a activé (§ 14, point 9) : adresse https de son choix. */
  soutien?: string;
}

/** Adresse du lien de soutien d'un créateur : https seulement, sans identifiant ni signe de contrôle, 200 signes au plus. */
export function cleanSupportLink(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length > 200 || CONTROL.test(value)) return undefined;
  try {
    const url = new URL(value.trim());
    return url.protocol === 'https:' && !url.username && !url.password && url.hostname.includes('.') ? url.href : undefined;
  } catch {
    return undefined;
  }
}

/** Un créateur qui a au moins une création publiée dans l'index, pour la page Crédits. */
export interface PublishedCreator {
  nom: string;
  /** Nombre de créations publiées. */
  creations: number;
  soutien?: string;
}

/** Les créateurs de l'index qui ont au moins une création publiée, par ordre alphabétique, avec leur lien de soutien s'ils l'ont activé. */
export function publishedCreators(index: CatalogIndex | undefined): PublishedCreator[] {
  if (!index) return [];
  const counts = new Map<string, number>();
  for (const work of index.oeuvres) counts.set(work.createur, (counts.get(work.createur) ?? 0) + 1);
  return index.createurs
    .filter((creator) => counts.has(creator.id))
    .map((creator): PublishedCreator => ({ nom: creator.nom, creations: counts.get(creator.id)!, ...(creator.soutien ? { soutien: creator.soutien } : {}) }))
    .sort((a, b) => a.nom.localeCompare(b.nom, undefined, { sensitivity: 'base' }));
}

/** Une création de l'index. `fiche` : ses parties et leurs adresses ; sans elle, elle se voit sans s'installer. */
export interface CatalogWork {
  id: string;
  titre: string;
  /** Identifiant de son créateur, dans le même index. */
  createur: string;
  fiche?: WorkSheet;
}

export interface CatalogIndex {
  /** Croissant : une borne refuse un index plus ancien que le sien. */
  numero: number;
  /** Signé avec l'index : le Catalogue est ouvert à tous, une borne le lit et l'installe sans clé d'invitation. */
  ouvert: boolean;
  createurs: CatalogCreator[];
  oeuvres: CatalogWork[];
}

/** Signe un index. Les œuvres sont gardées telles quelles : des champs ajoutés plus tard ne se perdent pas. */
export function signPreviewIndex(privatePem: string, index: { numero: number; createurs: readonly CatalogCreator[]; oeuvres: readonly object[]; ouvert?: boolean }): SignedBody {
  return signDocument(privatePem, CATALOG_INDEX_PREFIX, { v: 1, canal: CATALOG_PREVIEW_CHANNEL, numero: index.numero, ...(index.ouvert ? { ouvert: true } : {}), createurs: index.createurs, oeuvres: index.oeuvres });
}

const WORK_ID = /^[A-Za-z0-9_-]{3,40}$/;

/** L'index d'un document signé, chaque entrée vérifiée ; undefined si la signature ou le canal ne convient pas. */
export function readPreviewIndex(doc: unknown, publicKey: string = FEEDBACK_KEYS.sign): CatalogIndex | undefined {
  const d = readDocument(doc, CATALOG_INDEX_PREFIX, publicKey);
  if (!d || d.canal !== CATALOG_PREVIEW_CHANNEL || !Number.isSafeInteger(d.numero) || (d.numero as number) < 1 || !Array.isArray(d.createurs) || !Array.isArray(d.oeuvres)) return undefined;
  const createurs: CatalogCreator[] = [];
  for (const raw of d.createurs as Partial<CatalogCreator>[]) {
    const nom = cleanCreatorName(raw?.nom);
    const soutien = cleanSupportLink(raw?.soutien);
    if (nom && typeof raw.id === 'string' && WORK_ID.test(raw.id)) createurs.push({ id: raw.id, nom, ...(soutien ? { soutien } : {}) });
  }
  const known = new Set(createurs.map((c) => c.id));
  const oeuvres: CatalogWork[] = [];
  for (const raw of d.oeuvres as Partial<CatalogWork>[]) {
    const titre = typeof raw?.titre === 'string' ? raw.titre.replace(/\s+/g, ' ').trim() : '';
    if (titre && titre.length <= 120 && !CONTROL.test(titre) && typeof raw.id === 'string' && WORK_ID.test(raw.id) && typeof raw.createur === 'string' && known.has(raw.createur)) {
      const read = raw.fiche === undefined ? undefined : readWorkSheet(raw.fiche, true);
      oeuvres.push({ id: raw.id, titre, createur: raw.createur, ...(read && 'sheet' in read ? { fiche: read.sheet } : {}) });
    }
  }
  return { numero: d.numero as number, ouvert: d.ouvert === true, createurs, oeuvres };
}

// ---------- La borne et le service ----------

/** Inscription d'une clé d'accès, telle que la rend navigator.credentials.create (base64url). */
export interface PasskeyRegistration {
  id: string;
  client: string;
  attestation: string;
}

export type CatalogOp =
  | { op: 'cat-activer'; cle: string }
  /** Où en est l'invitation ; `n` : le numéro de l'index déjà connu. */
  | { op: 'cat-etat'; n: number }
  | { op: 'cat-defi' }
  | { op: 'cat-compte'; nom: string; lang: string; cred: PasskeyRegistration; codes: string[]; conditions: number }
  /** Retrouver un compte : les empreintes de recoveryProof. */
  | { op: 'cat-recup'; code: string; cle: string }
  | { op: 'cat-recup-defi' }
  /** `codes` : dix codes neufs, demandés quand le compte est rendu par l'équipe. */
  | { op: 'cat-recup-cle'; cred: PasskeyRegistration; codes?: string[] }
  | { op: 'cat-recup-tel'; jeton: string; lang: string }
  /** Le compte créé avec un téléphone ; `jeton` : l'empreinte de celui du QR code (creatorPhoneDigest). */
  | { op: 'cat-tel-ouvrir'; jeton: string; nom: string; lang: string; conditions: number }
  | { op: 'cat-tel-etat' | 'cat-tel-annuler'; jeton: string }
  | { op: 'cat-tel-valider'; jeton: string; nombre: string }
  /** Le créateur, depuis le PC de son compte : publier une création, suivre les siennes, en retirer une. */
  | { op: 'cat-depot'; fiche: WorkSheet }
  | { op: 'cat-creations' }
  | { op: 'cat-retirer'; id: string }
  /** Modifier une création déjà déposée (catalogue-modifs.mjs) : lire sa fiche en cours, la remplacer. */
  | { op: 'cat-creation'; id: string }
  | { op: 'cat-modifier'; id: string; fiche: WorkSheet }
  /** Un pack (catalogue-packs.mjs) : déposer son détail (l'empreinte est signée, le texte suit), le relire, chercher dans les noms de ses fichiers. */
  | { op: 'cat-pack-depot'; empreinte: string; nombre: number }
  | { op: 'cat-pack'; id: string }
  | { op: 'cat-recherche'; mots: string[] }
  /** Le lien de soutien du créateur (https), ou `null` pour l'ôter. */
  | { op: 'cat-soutien'; lien: string | null }
  /** La galerie (catalogue-images.mjs) : envoyer une image et sa miniature (leurs empreintes sont signées, les octets suivent), en retirer une, la lire. */
  | { op: 'cat-image-envoi'; sha256: string; mini: string }
  | { op: 'cat-image-retirer'; id: string }
  | { op: 'cat-image'; id: string; vue: 'g' | 'm' }
  /** Votes et commentaires (catalogue-avis.mjs) ; `id` : une création, ses commentaires avec. */
  | { op: 'cat-avis'; id?: string }
  | { op: 'cat-reagir'; id: string; sorte: WorkReaction | null }
  | { op: 'cat-commenter'; id: string; texte: string; parent?: string; lang: string; qui: { name: string; country?: string } }
  | { op: 'cat-masquer' | 'cat-signaler'; commentaire: string };

export const WORK_REACTIONS = ['jaime', 'jadore', 'bravo', 'drole'] as const;
export type WorkReaction = (typeof WORK_REACTIONS)[number];
export const WORK_COMMENT_MAX = 1000;

/** Les votes et le nombre de commentaires d'une création, et la réaction de ce PC. */
export interface WorkReviews {
  reactions: Partial<Record<WorkReaction, number>>;
  commentaires: number;
  moi?: WorkReaction;
}

export interface WorkComment {
  id: string;
  nom: string;
  pays?: string;
  texte: string;
  /** La version de la création quand il a été écrit. */
  version: string;
  at: number;
  /** Réponse à ce commentaire ; une seule profondeur. */
  parent?: string;
  /** Écrit par le créateur de la création. */
  auteur?: boolean;
  mien?: boolean;
  /** Masqué : seul son auteur le voit encore, avec la raison. */
  masque?: 'auteur' | 'signalements' | 'moderation';
}

/** La réponse du service : les compteurs, et pour une création demandée ses commentaires. */
export interface ReviewsAnswer {
  resumes: Record<string, WorkReviews>;
  commentaires?: WorkComment[];
  /** Ce PC est celui du créateur : il peut masquer les commentaires de cette création. */
  auteur?: boolean;
}

/** Où en est une création. */
export type WorkState = 'a_controler' | 'publiee' | 'refusee' | 'retiree';

/** Une création telle que son créateur la suit. */
export interface OwnWork {
  id: string;
  titre: string;
  version: string;
  etat: WorkState;
  motif?: string;
  depose: number;
  /** Une modification de ce créateur attend le contrôle ; la version publiée reste en ligne en attendant. */
  modification?: boolean;
  /** Motif donné par l'équipe quand elle a refusé la dernière modification (la version publiée reste en ligne). */
  motifModification?: string;
  /** L'équipe a modifié cette création (date) : rien de public, le créateur le sait seulement ici. */
  equipe?: number;
}

/** Une création telle que la console de l'équipe la reçoit. */
export interface SubmittedWork {
  id: string;
  etat: WorkState;
  compte: string;
  createur: string;
  /** Nom invité et profil contacté : à rapprocher du nom que le créateur s'est choisi. */
  invite: string;
  profil: string;
  motif?: string;
  depose: number;
  fiche: WorkSheet;
  /** Modification d'une création publiée, en attente de contrôle : la fiche en ligne reste `fiche`. */
  revision?: WorkSheet;
  revisionDepose?: number;
  /** La fiche que la console a relue en dernier, et quand : la différence avec la fiche en cours dit ce qui a changé. */
  vue?: WorkSheet;
  vueLe?: number;
  /** Dernière modification du créateur, et de l'équipe. */
  modifie?: number;
  equipe?: number;
}

/** Corps signé d'une requête de la borne (POST /api/catalogue/…), comme signFeedback. */
export function signCatalog(key: PlayerKey, op: CatalogOp, now = Date.now()): SignedBody {
  const b = JSON.stringify({ v: 1, ...op, pk: key.publicKey, t: now });
  return { b, s: signText(FEEDBACK_PREFIX + b, key) };
}

/** Ce qu'une borne invitée sait de son invitation et de son compte. */
export interface CatalogAccess {
  invitation: CatalogInvitation;
  /** Le document signé de l'invitation, revérifié à chaque lecture. */
  doc: SignedBody;
  /** PC déjà ouverts par cette clé. */
  pc: number;
  compte?: { id: string; nom: string; etat: string };
}

/** La réponse du service sur l'invitation ; undefined si le document n'est pas signé par l'équipe. */
export function parseCatalogAccess(raw: unknown, publicKey: string = FEEDBACK_KEYS.sign): CatalogAccess | undefined {
  const r = raw as { invitation?: { pc?: unknown; doc?: SignedBody }; compte?: { id?: unknown; nom?: unknown; etat?: unknown } } | undefined;
  const doc = r?.invitation?.doc;
  const invitation = readInvitation(doc, publicKey);
  if (!doc || !invitation) return undefined;
  const pc = Number.isInteger(r!.invitation!.pc) ? (r!.invitation!.pc as number) : 1;
  const c = r!.compte;
  const nom = cleanCreatorName(c?.nom);
  return { invitation, doc: { b: doc.b, s: doc.s }, pc, ...(c && nom && typeof c.id === 'string' && typeof c.etat === 'string' ? { compte: { id: c.id, nom, etat: c.etat } } : {}) };
}

// ---------- La console ----------

export interface InvitationRow {
  id: string;
  nom: string;
  profil: string;
  expire: number;
  pc: number;
  pcMax: number;
  cree: number;
  revoquee: number | null;
  /** `rendu` : jusqu'à quand vaut la clé rendue, pas encore saisie. */
  compte?: { id: string; nom: string; etat: string; cree: number; rendu?: number };
}

export type InvitationState = 'attente' | 'ouverte' | 'compte' | 'expiree' | 'revoquee';

/** Où en est un invité : clé pas encore saisie, PC ouvert, compte créé, clé périmée ou révoquée. */
export function invitationState(row: Pick<InvitationRow, 'revoquee' | 'compte' | 'expire' | 'pc'>, now = Date.now()): InvitationState {
  if (row.revoquee) return 'revoquee';
  if (row.compte) return 'compte';
  // Un PC déjà ouvert le reste après la date : seul le compte ne peut plus être créé.
  if (row.expire <= now) return 'expiree';
  return row.pc > 0 ? 'ouverte' : 'attente';
}
