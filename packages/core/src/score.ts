// Ce qui peut être un score, d'où qu'il vienne (mémoire d'une ROM, relevé en direct, autre borne).
//
// Une place de mémoire jamais écrite, ou effacée, ne contient que des octets FF. Lus comme un entier,
// ils font un nombre énorme (18 446 744 073 709 551 615 sur huit octets, 4 294 967 295 sur quatre),
// pris pour le score d'une partie que personne n'avait jouée (rapport du 03/12/2026, Stern SAM).

/** Aucun flipper n'atteint le million de milliards : au-delà, la mémoire a été mal lue. */
export const SCORE_LIMIT = 1e15;

/** Quatre, cinq ou six octets FF lus comme un entier (au-delà, la limite les écarte déjà). */
const ERASED_VALUES: ReadonlySet<number> = new Set([2 ** 32 - 1, 2 ** 40 - 1, 2 ** 48 - 1]);

/** Un score à garder : un entier positif, sous la limite, qui n'est pas de la mémoire effacée. */
export const isScore = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v > 0 && v < SCORE_LIMIT && !ERASED_VALUES.has(v);

/** Des octets tous à FF, sur deux au moins : une place jamais écrite, pas un nombre. */
export const isErased = (bytes: ArrayLike<number>): boolean => bytes.length > 1 && Array.from(bytes).every((b) => b === 0xff);
