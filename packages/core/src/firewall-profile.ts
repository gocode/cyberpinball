// Le profil du réseau actif et l'état du pare-feu de Cyber Pinball (issue 20 du 10/12/2026).
//
// Constat : l'invite « Autoriser l'accès » de Windows crée ses règles pour CyberPinball.exe sur un
// seul profil, celui du réseau du moment (souvent Public : Windows classe un Wi-Fi neuf en public).
// Cyber exigeait les trois profils (domaine, privé, public) : « partiel », télécommande
// indisponible, alors que le réseau réellement utilisé était autorisé. Désormais l'état se juge sur
// le profil du réseau actif (celui de la carte qui porte l'adresse du QR) ; « partiel » ne veut
// plus dire que « autorisé ailleurs, pas ici ». Sans profil lisible, on exige le privé et le public
// (le domaine ne compte plus : un PC hors domaine n'en a jamais). Une règle bloquante ne compte que
// sur les profils qu'elle couvre.

import { t } from './i18n';
import type { FirewallRead, FirewallState } from './firewall';
import { psQuote } from './firewall';

/** Profils du pare-feu, en bits (NetSecurity) : domaine, privé, public. */
export const PROFILE_DOMAIN = 1;
export const PROFILE_PRIVATE = 2;
export const PROFILE_PUBLIC = 4;
const PROFILES_OF_HOME = PROFILE_PRIVATE | PROFILE_PUBLIC;

/** NetConnectionProfile.NetworkCategory (0 public, 1 privé, 2 domaine) en bit de profil ; undefined si illisible. */
export function networkProfileBit(category: unknown): number | undefined {
  return category === 0 ? PROFILE_PUBLIC : category === 1 ? PROFILE_PRIVATE : category === 2 ? PROFILE_DOMAIN : undefined;
}

/**
 * Lignes PowerShell qui posent `$n` : la catégorie du réseau de la carte qui porte cette adresse
 * (Get-NetConnectionProfile), $null si elle n'est pas lisible. Sans adresse : $null.
 */
export function networkProfileScript(lanAddress: string | undefined): string[] {
  if (!lanAddress) return ['$n = $null'];
  return [
    '$n = $null',
    `try { $i = @(Get-NetIPAddress -IPAddress ${psQuote(lanAddress)} -ErrorAction Stop)[0].InterfaceIndex; $n = [int]@(Get-NetConnectionProfile -InterfaceIndex $i -ErrorAction Stop)[0].NetworkCategory } catch { $n = $null }`,
  ];
}

/** L'état de Cyber Pinball, et ce qui l'explique (pour dire la vérité à l'écran). */
export interface FirewallDetail {
  state: FirewallState;
  /** Profil du réseau actif (bit), undefined s'il est illisible. */
  active: number | undefined;
  /** Profils où une règle d'autorisation active couvre Cyber Pinball. */
  allowed: number;
  /** Profils où une règle bloquante active le couvre. */
  blocked: number;
}

const sameProgram = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

export function appFirewallDetail(read: FirewallRead, exe: string): FirewallDetail {
  const mine = read.rules.filter((r) => r.inbound && r.enabled && sameProgram(r.program, exe));
  const blocked = mine.filter((r) => r.block).reduce((p, r) => p | r.profiles, 0);
  const allowed = mine.filter((r) => r.allow).reduce((p, r) => p | r.profiles, 0);
  const active = read.activeProfile;
  const out = (state: FirewallState): FirewallDetail => ({ state, active, allowed, blocked });
  if (active) {
    if (blocked & active) return out('blocked');
    if (allowed & active) return out('allowed');
  } else {
    if (blocked) return out('blocked');
    if ((allowed & PROFILES_OF_HOME) === PROFILES_OF_HOME) return out('allowed');
  }
  return out(allowed ? 'partial' : 'missing');
}

/** « privé », « public », « domaine » : les profils d'un masque, pour une phrase. */
export function profilesText(mask: number): string {
  const names: string[] = [];
  if (mask & PROFILE_PRIVATE) names.push(t('privé'));
  if (mask & PROFILE_PUBLIC) names.push(t('public'));
  if (mask & PROFILE_DOMAIN) names.push(t('domaine'));
  return names.join(', ');
}

/**
 * Pourquoi la télécommande (ou le réseau des bornes) n'a pas le pare-feu : l'état réel et le profil.
 * Vide quand tout est en ordre.
 */
export function firewallStateText(d: FirewallDetail | undefined): string {
  if (!d || d.state === 'allowed') return '';
  switch (d.state) {
    case 'partial':
      return d.active
        ? t('Cyber Pinball n’est autorisé que sur le réseau {allowed}, ton réseau est {active}', { allowed: profilesText(d.allowed), active: profilesText(d.active) })
        : t('Cyber Pinball n’est autorisé que sur certains réseaux (privé ou public)');
    case 'blocked':
      return d.active && d.blocked & d.active
        ? t('Une règle de Windows bloque Cyber Pinball sur ton réseau ({active})', { active: profilesText(d.active) })
        : t('Une règle de Windows bloque Cyber Pinball : son invite « Autoriser l’accès » est restée sans réponse');
    case 'other-program':
      return t('La règle vise un autre emplacement de Cyber Pinball');
    case 'missing':
      return t('Aucune règle n’autorise Cyber Pinball : Windows bloque les bornes qui t’appellent');
    default:
      return t('L’état du pare-feu de Windows est illisible');
  }
}
