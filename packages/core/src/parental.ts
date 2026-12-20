import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { writeFileAtomic } from './atomicwrite';
import { loadCollections } from './collections';
import { MAIN_PROFILE_ID, profileDir } from './profiles';

export interface ParentalSettings {
  enabled: boolean;
  hidden: boolean;
  idleMinutes: number;
  tables: string[];
  collections: string[];
}

export type ParentalScope = { kind: 'table' | 'collection'; id: string } | { kind: 'settings' };
/**
 * `guest` : PIN juste, mais donné depuis un profil Enfant ou Invité (ou le mode invité), où il n'ouvre rien ;
 * `locked` : contrôle parental illisible, sans PIN, ou reverrouillé (changement de joueur) pendant la vérification.
 */
export type PinResult = 'ok' | 'incorrect' | 'wait' | 'busy' | 'locked' | 'storage' | 'guest';
type Credential = { salt: string; hash: string };
/**
 * `members` : les tables de chaque collection protégée, gardées avec le réglage de la borne (portée machine) pour que la
 * protection ne dépende d'aucun profil : le joueur actif n'a pas forcément la collection du principal. Absent : à reconstruire
 * (premier lancement après la mise à jour) depuis les collections du profil principal.
 */
type Saved = ParentalSettings & { version: 1; credential?: Credential; failures: number; blockedUntil: number; members?: Record<string, string[]> };
type Group = { id: string; tables: readonly { id: string }[] };

export const PARENTAL_TIMEOUTS = [2, 5, 15, 30] as const;
export const PARENTAL_FILE = 'controle-parental.json';
const PIN = /^[0-9]{4}$/;
const initial: Saved = { version: 1, enabled: false, hidden: false, idleMinutes: 5, tables: [], collections: [], failures: 0, blockedUntil: 0 };
const key = (id: string) => id.replaceAll('\\', '/').toLowerCase();
/** Le dossier d'une table reste stable quand l'installation remplace le VPX par une nouvelle version. */
export function parentalTableKey(id: string): string {
  const normalized = key(id);
  const slash = normalized.lastIndexOf('/');
  if (slash < 0) return normalized;
  return normalized.slice(0, slash + 1);
}

function ids(raw: unknown): string[] {
  if (!Array.isArray(raw) || !raw.every((item) => typeof item === 'string' && item.length > 0 && item.length < 1000)) {
    throw new Error('Invalid parental item identifiers');
  }
  return [...new Set(raw.map(key))];
}

function load(file: string): Saved {
  const raw = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')) as Partial<Saved>;
  const credential = raw?.credential;
  if (raw?.version !== 1 || typeof raw.enabled !== 'boolean' || typeof raw.hidden !== 'boolean' ||
      !PARENTAL_TIMEOUTS.some((n) => n === raw.idleMinutes) ||
      !Number.isSafeInteger(raw.failures) || raw.failures! < 0 || raw.failures! > 5 ||
      !Number.isSafeInteger(raw.blockedUntil) || raw.blockedUntil! < 0 ||
      (raw.enabled && !credential) ||
      (credential && (typeof credential.salt !== 'string' || !/^[0-9a-f]{32}$/.test(credential.salt) ||
        typeof credential.hash !== 'string' || !/^[0-9a-f]{64}$/.test(credential.hash)))) throw new Error('Invalid parental settings');
  return { ...raw, tables: ids(raw.tables), collections: ids(raw.collections), members: memberLists(raw.members) } as Saved;
}

/** Les membres gardés : tout ce qui est mal formé est ignoré (la liste se reconstruit), jamais une erreur qui ouvrirait ou fermerait tout. */
function memberLists(raw: unknown): Record<string, string[]> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: Record<string, string[]> = {};
  for (const [id, list] of Object.entries(raw)) {
    if (!Array.isArray(list) || !list.every((item) => typeof item === 'string' && item.length > 0 && item.length < 1000)) return undefined;
    out[key(id)] = tableKeys(list as string[]);
  }
  return out;
}

const isMine = (id: string) => key(id).startsWith('mine:');

function tableKeys(list: readonly string[]): string[] {
  return [...new Set(list.map(parentalTableKey))];
}

function derive(pin: string, salt: string): Promise<Buffer> {
  return new Promise((resolve, reject) => scrypt(pin, Buffer.from(salt, 'hex'), 32, (err, bytes) => err ? reject(err) : resolve(bytes)));
}

export interface ParentalHost {
  dataDir: string;
  /** Les collections du joueur actif. Elles ne suffisent pas : un autre profil n'a pas la collection du principal (`members`). */
  groups(): readonly Group[];
  /** Le joueur actif est le profil principal : seul lui met à jour les membres gardés (les collections des autres profils n'y touchent pas). Absent : oui. */
  master?(): boolean;
  now?(): number;
}

export class ParentalControl {
  private readonly file: string;
  private saved = { ...initial };
  private grant?: { scope: ParentalScope; collection: string | undefined; touched: number };
  private context: { guest: boolean; collection?: string } = { guest: false };
  private checking = false;
  private membership?: { groups: readonly Group[]; saved: Saved; master: boolean; ids: Set<string> };
  private epoch = 0;
  readonly damaged: boolean;

  constructor(private readonly host: ParentalHost) {
    this.file = path.join(host.dataDir, PARENTAL_FILE);
    try {
      this.saved = load(this.file);
      this.damaged = false;
    } catch (error) {
      this.damaged = (error as NodeJS.ErrnoException).code !== 'ENOENT';
    }
    if (!this.damaged && this.saved.collections.length && !this.saved.members) this.migrate();
  }

  /**
   * Premier lancement après la mise à jour : les membres des collections protégées n'étaient pas gardés. Le seul endroit
   * qui lit les collections du profil principal (par `profileDir`, le chemin prévu au registre des fichiers) ; ensuite
   * `remember` les tient à jour quand le principal modifie ou protège une collection.
   */
  private migrate(): void {
    const own = loadCollections(profileDir(this.host.dataDir, MAIN_PROFILE_ID)).mine;
    const members: Record<string, string[]> = {};
    for (const id of this.saved.collections) members[id] = tableKeys(own.find((entry) => key(entry.id) === id)?.tables ?? []);
    this.keep(members);
  }

  /**
   * Garde, avec le réglage de la borne, les tables de chaque collection protégée telles que le profil principal les voit :
   * un autre profil n'a pas ses collections personnelles, et la protection ne doit dépendre d'aucun profil. Appelé quand le
   * principal protège une collection ou en modifie une ; une table retirée d'une collection protégée est donc libérée partout.
   * Les autres profils n'y touchent pas (une collection de même nom chez eux n'est pas la protégée).
   */
  remember(): void {
    if (this.damaged || !this.saved.collections.length || !this.isMaster()) return;
    const groups = this.host.groups();
    const members: Record<string, string[]> = {};
    for (const id of this.saved.collections) members[id] = tableKeys(groups.find((group) => key(group.id) === id)?.tables.map((entry) => entry.id) ?? []);
    this.keep(members);
  }

  private isMaster(): boolean { return this.host.master?.() !== false; }

  private keep(members: Record<string, string[]>): void {
    const old = this.saved.members;
    if (old && Object.keys(members).length === Object.keys(old).length && Object.entries(members).every(([id, list]) => old[id]?.length === list.length && old[id]!.every((item, i) => item === list[i]))) return;
    try {
      this.save({ ...this.saved, members });
    } catch {
      this.saved = { ...this.saved, members };
    }
  }

  private now(): number { return this.host.now?.() ?? Date.now(); }

  get enabled(): boolean { return this.damaged || this.saved.enabled; }
  get granted(): boolean { return this.currentScope() !== undefined; }
  get hasPin(): boolean { return Boolean(this.saved.credential); }
  get waitingSeconds(): number { return Math.max(0, Math.ceil((this.saved.blockedUntil - this.now()) / 1000)); }
  get settings(): ParentalSettings {
    const { enabled, hidden, idleMinutes, tables, collections } = this.saved;
    return { enabled, hidden, idleMinutes, tables: [...tables], collections: [...collections] };
  }

  private save(next: Saved): void {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    writeFileAtomic(this.file, JSON.stringify(next, null, 2) + '\n');
    this.saved = next;
  }

  lock(): boolean {
    this.epoch++;
    const changed = this.grant !== undefined;
    this.grant = undefined;
    return changed;
  }

  sync(guest: boolean, collection: string | undefined): boolean {
    const old = this.context;
    this.context = { guest, collection };
    if (old.guest !== guest || (old.collection !== collection && this.grant && this.grant.collection !== collection)) {
      return this.lock();
    }
    return this.expire();
  }

  expire(): boolean {
    return this.grant && this.now() - this.grant.touched >= this.saved.idleMinutes * 60_000 ? this.lock() : false;
  }

  touch(): void {
    if (!this.expire() && this.grant) this.grant.touched = this.now();
  }

  /** Les tables d'une collection : celles du joueur actif, plus celles que la borne a gardées (la collection du principal chez un autre profil). */
  private members(collection: string): readonly { id: string }[] {
    const kept = this.saved.members?.[key(collection)];
    // Une collection personnelle est celle du principal : la même enseigne chez un autre profil n'est pas la protégée.
    if (kept && isMine(collection) && !this.isMaster()) return kept.map((id) => ({ id }));
    const active = this.host.groups().find((group) => group.id === collection)?.tables ?? [];
    return kept ? [...active, ...kept.map((id) => ({ id }))] : active;
  }

  collectionConfigured(id: string): boolean { return this.damaged || this.saved.collections.includes(key(id)); }

  collectionProtected(id: string): boolean {
    return this.enabled && this.collectionConfigured(id);
  }

  tableProtected(id: string): boolean {
    if (!this.enabled) return false;
    const table = key(id);
    if (this.damaged || this.saved.tables.includes(table) || this.saved.tables.includes(parentalTableKey(id))) return true;
    if (!this.saved.collections.length) return false;
    const groups = this.host.groups();
    const master = this.isMaster();
    if (this.membership?.groups !== groups || this.membership.saved !== this.saved || this.membership.master !== master) {
      const own = (group: Group) => master || !isMine(group.id) || !this.saved.members?.[key(group.id)];
      const members = groups.filter((group) => this.saved.collections.includes(key(group.id)) && own(group)).flatMap((group) => group.tables.map((entry) => parentalTableKey(entry.id)));
      // Les tables gardées pour la borne comptent aussi, quel que soit le profil qui joue.
      const kept = this.saved.collections.flatMap((id) => this.saved.members?.[id] ?? []);
      this.membership = { groups, saved: this.saved, master, ids: new Set([...members, ...kept]) };
    }
    return this.membership.ids.has(parentalTableKey(table));
  }

  private currentScope(): ParentalScope | undefined {
    this.expire();
    return this.context.guest ? undefined : this.grant?.scope;
  }

  collectionAllowed(id: string): boolean {
    if (!this.collectionProtected(id)) return true;
    const scope = this.currentScope();
    return scope?.kind === 'collection' && scope.id === id;
  }

  memberOf(collection: string, id: string): boolean {
    const target = parentalTableKey(id);
    return this.members(collection).some((entry) => parentalTableKey(entry.id) === target);
  }

  tableAllowed(id: string): boolean {
    if (!this.tableProtected(id)) return true;
    const scope = this.currentScope();
    const target = key(id);
    if (scope?.kind === 'table') return key(scope.id) === target;
    return scope?.kind === 'collection' && this.memberOf(scope.id, target);
  }

  /** Le PIN du profil principal a été donné pour les réglages (il tient jusqu'au reverrouillage ou à l'inactivité). */
  get settingsGranted(): boolean { return this.currentScope()?.kind === 'settings'; }

  get canConfigure(): boolean {
    return !this.damaged && !this.context.guest && (!this.hasPin || this.currentScope()?.kind === 'settings');
  }

  /** Pourquoi le PIN du profil principal ne peut pas être vérifié du tout ; undefined : il peut l'être. */
  get unavailable(): 'damaged' | 'no-pin' | undefined {
    return this.damaged ? 'damaged' : !this.saved.credential ? 'no-pin' : undefined;
  }

  /**
   * Compare le PIN, compte l'erreur ou remet le compte à zéro : la même chose quel que soit le joueur qui le donne
   * (un Enfant qui rend la borne au principal donne le même PIN juste que lui). Ce qu'il ouvre se décide après.
   */
  private async verify(pin: string, credential: Credential): Promise<PinResult> {
    const actual = await derive(pin, credential.salt);
    if (timingSafeEqual(actual, Buffer.from(credential.hash, 'hex'))) {
      if (this.saved.failures || this.saved.blockedUntil) this.save({ ...this.saved, failures: 0, blockedUntil: 0 });
      return 'ok';
    }
    const failures = this.saved.failures + 1;
    // Après cinq erreurs, les suivantes restent temporisées jusqu'au succès, même après relance.
    const blockedUntil = failures >= 5 ? this.now() + 60_000 : 0;
    this.save({ ...this.saved, failures: Math.min(5, failures), blockedUntil });
    return 'incorrect';
  }

  async unlock(scope: ParentalScope, pin: string): Promise<PinResult> {
    const credential = this.saved.credential;
    if (this.damaged || !credential) return 'locked';
    if (this.waitingSeconds) return 'wait';
    if (this.checking) return 'busy';
    if (!PIN.test(pin)) return 'incorrect';
    const generation = this.epoch;
    this.checking = true;
    try {
      const result = await this.verify(pin, credential);
      if (result !== 'ok') return result;
      // Juste, mais rien à ouvrir : un Enfant ou un Invité joue (currentScope l'ignorerait), ou le joueur a changé entre-temps.
      if (this.context.guest) return 'guest';
      if (generation !== this.epoch) return 'locked';
      this.grant = {
        scope, touched: this.now(),
        collection: scope.kind === 'collection' ? scope.id : this.context.collection,
      };
      return 'ok';
    } catch {
      return 'storage';
    } finally { this.checking = false; }
  }

  /**
   * Vérifie le PIN du profil principal sans rien ouvrir : mêmes essais comptés, même blocage après cinq erreurs.
   * Quel que soit le joueur actif : depuis un Enfant ou un Invité, « Qui joue ? » rend la borne au principal avec son PIN.
   */
  async confirm(pin: string): Promise<PinResult> {
    const credential = this.saved.credential;
    if (this.damaged || !credential) return 'locked';
    if (this.waitingSeconds) return 'wait';
    if (this.checking) return 'busy';
    if (!PIN.test(pin)) return 'incorrect';
    this.checking = true;
    try {
      return await this.verify(pin, credential);
    } catch {
      return 'storage';
    } finally { this.checking = false; }
  }

  async setPin(pin: string, confirmation: string): Promise<PinResult> {
    if (!this.canConfigure) return 'locked';
    if (this.checking) return 'busy';
    if (!PIN.test(pin) || pin !== confirmation) return 'incorrect';
    const generation = this.epoch;
    this.checking = true;
    try {
      const salt = randomBytes(16).toString('hex');
      const hash = (await derive(pin, salt)).toString('hex');
      if (generation !== this.epoch || !this.canConfigure) return 'locked';
      this.save({ ...this.saved, credential: { salt, hash }, failures: 0, blockedUntil: 0 });
      this.grant = { scope: { kind: 'settings' }, collection: this.context.collection, touched: this.now() };
      return 'ok';
    } catch {
      return 'storage';
    } finally { this.checking = false; }
  }

  /**
   * Retire le PIN du profil principal : la borne redevient ouverte (« Qui joue ? » ne le demande plus) et la protection
   * se coupe, puisqu'elle n'a plus de PIN pour s'ouvrir. Les listes protégées restent, pour un PIN choisi plus tard.
   * Seulement depuis les réglages déjà ouverts par le PIN (canConfigure).
   */
  clearPin(): PinResult {
    if (!this.canConfigure || !this.hasPin) return 'locked';
    if (this.checking) return 'busy';
    try {
      const { credential: _removed, ...rest } = this.saved;
      this.save({ ...rest, enabled: false, failures: 0, blockedUntil: 0 });
      this.grant = undefined;
      return 'ok';
    } catch {
      return 'storage';
    }
  }

  configure(settings: ParentalSettings): boolean {
    if (!this.canConfigure || this.checking || (settings.enabled && !this.hasPin) ||
        !PARENTAL_TIMEOUTS.some((minutes) => minutes === settings.idleMinutes)) return false;
    try {
      this.save({ ...this.saved, ...settings, collections: ids(settings.collections), tables: ids(settings.tables) });
      this.remember();
      this.touch();
      return true;
    } catch { return false; }
  }
}
