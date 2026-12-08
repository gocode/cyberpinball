// Saisie d'un PIN de profil aux flippers, sur l'écran de saisie du contrôle parental
// (app/renderer/parental-pin.js) : les flippers changent le chiffre, Valider passe au suivant,
// Retour corrige le précédent et, au premier, abandonne.

import { t, type AvatarView } from '@cyberpinball/core';
import type { PinView } from './parental-menu';

export interface PinKeys {
  previous: string[];
  next: string[];
  confirm: string[];
  exit: string[];
}

export interface PinRequest {
  title: string;
  help?: string;
  avatar?: AvatarView;
  /** Ce que nomme Retour au premier chiffre. */
  cancelLabel: string;
  /** Le PIN saisi ; un texte rendu : l'erreur à montrer, la saisie recommence. */
  submit(pin: string): Promise<string | undefined>;
}

export interface PinEntry {
  readonly active: boolean;
  ask(request: PinRequest): void;
  close(): void;
  input(code: string, repeated: boolean): void;
  release(code: string): void;
  view(): (PinView & { profile: true; help?: string; avatar?: AvatarView }) | undefined;
}

export function createPinEntry(host: { keys(): PinKeys; changed(): void }): PinEntry {
  let current: { request: PinRequest; digits: number[]; digit: number; status?: string; busy: boolean } | undefined;
  const pressed = new Set<string>();

  const start = (request: PinRequest, status?: string) => {
    current = { request, digits: [], digit: 0, busy: false, ...(status ? { status } : {}) };
  };

  async function send(entry: NonNullable<typeof current>): Promise<void> {
    entry.busy = true;
    host.changed();
    const error = await entry.request.submit(entry.digits.join(''));
    // submit a pu ouvrir une autre saisie (la confirmation) : elle reste.
    if (current !== entry) return host.changed();
    if (error) start(entry.request, error);
    else current = undefined;
    host.changed();
  }

  return {
    get active() {
      return current !== undefined;
    },
    ask(request) {
      pressed.clear();
      start(request);
      host.changed();
    },
    close() {
      current = undefined;
      host.changed();
    },
    release(code) {
      pressed.delete(code);
    },
    input(code, repeated) {
      const entry = current;
      // La touche qui a ouvert la saisie, encore tenue, ne compte pas.
      if (!entry || entry.busy || repeated || pressed.has(code)) return;
      pressed.add(code);
      const keys = host.keys();
      if (keys.exit.includes(code)) {
        if (!entry.digits.length) current = undefined;
        else entry.digit = entry.digits.pop()!;
      } else if (keys.previous.includes(code)) entry.digit = (entry.digit + 9) % 10;
      else if (keys.next.includes(code)) entry.digit = (entry.digit + 1) % 10;
      else if (keys.confirm.includes(code)) {
        entry.digits.push(entry.digit);
        entry.digit = 0;
        delete entry.status;
        if (entry.digits.length === 4) return void send(entry);
      }
      host.changed();
    },
    view() {
      if (!current) return undefined;
      const { request, digits, digit, busy, status } = current;
      const index = busy ? -1 : digits.length;
      return {
        profile: true,
        title: request.title,
        index,
        digits: [0, 1, 2, 3].map((n) => (busy || n < digits.length ? '●' : n === index ? String(digit) : '—')),
        hint: digits.length
          ? t('Flippers : chiffre · Valider : chiffre suivant · Retour : corriger')
          : t('Flippers : chiffre · Valider : chiffre suivant · Retour : {screen}', { screen: request.cancelLabel }),
        ...(busy ? { status: t('Vérification en cours…') } : status ? { status } : {}),
        ...(request.help ? { help: request.help } : {}),
        ...(request.avatar ? { avatar: request.avatar } : {}),
      };
    },
  };
}
