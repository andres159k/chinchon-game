import type {
  Card,
  MeldCard,
  MeldSubmission,
  MeldType,
  Rank,
  Suit,
  ValidationResult,
} from './types';

export const SUITS: Suit[] = ['hearts', 'diamonds', 'clubs', 'spades'];
export const RANKS: Rank[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];

const ok: ValidationResult = { valid: true };
const fail = (reason: string): ValidationResult => ({ valid: false, reason });

export function getCardPoints(card: Card): number {
  if (card.isMono) return 25;
  if (!card.rank) return 0;
  if (card.rank === 1) return 1;
  if (card.rank >= 11) return 10;
  return card.rank;
}

/** Secuencia circular: 12,4 -> [12,13,1,2,3,4] (Q-K-A-2-3-4). */
export function getCircularWindow(startRank: Rank, length: number): Rank[] {
  const seq: Rank[] = [];
  for (let i = 0; i < length; i++) {
    seq.push(((((startRank - 1 + i) % 13) + 13) % 13 + 1) as Rank);
  }
  return seq;
}

/** Trío o cuarteto. Con 1 mazo no se repite palo; con 2 mazos se permiten hasta 2 copias. */
export function validateSet(cards: Card[], deckCount: 1 | 2 = 1): ValidationResult {
  if (cards.length < 3 || cards.length > 4) {
    return fail('Un trío o cuarteto debe tener 3 o 4 cartas.');
  }

  const naturals = cards.filter((c) => !c.isMono);
  if (naturals.length === 0) return ok; // declaración validada al bajar

  const targetRank = naturals[0].rank;
  if (!targetRank) return fail('Carta natural sin número.');

  const suitCounts = new Map<Suit, number>();
  for (const card of naturals) {
    if (card.rank !== targetRank) {
      return fail('Todas las cartas naturales deben tener el mismo número.');
    }
    if (!card.suit) return fail('Carta natural sin palo.');
    const count = suitCounts.get(card.suit) ?? 0;
    const maxPerSuit = deckCount === 2 ? 2 : 1;
    if (count >= maxPerSuit) {
      return fail(
        deckCount === 1
          ? 'No se puede repetir el mismo palo en el trío/cuarteto con 1 mazo.'
          : 'Máximo 2 copias del mismo palo en el trío/cuarteto con 2 mazos.'
      );
    }
    suitCounts.set(card.suit, count + 1);
  }

  return ok;
}

/** Primera ventana circular válida para la escalera, o null. */
export function findRunWindow(
  cards: Card[],
  deckCount: 1 | 2 = 1
): Rank[] | null {
  const length = cards.length;
  if (length < 3 || length > 13) return null;

  const naturals = cards.filter((c) => !c.isMono);
  if (naturals.length === 0) return null;

  const targetSuit = naturals[0].suit;
  if (!targetSuit) return null;

  const rankCounts = new Map<Rank, number>();
  // En escaleras no se repite rango aunque haya 2 mazos: una escalera avanza de 1 en 1.
  const maxPerRank = 1;
  for (const card of naturals) {
    if (card.suit !== targetSuit || !card.rank) return null;
    const count = rankCounts.get(card.rank) ?? 0;
    if (count >= maxPerRank) return null;
    rankCounts.set(card.rank, count + 1);
  }

  const monoCount = cards.length - naturals.length;
  for (let start = 1; start <= 13; start++) {
    const window = getCircularWindow(start as Rank, length);
    if (![...rankCounts.keys()].every((rank) => window.includes(rank))) continue;
    const missing = length - rankCounts.size;
    if (monoCount >= missing) return window;
  }
  return null;
}

/** Escalera de 3 a 13 cartas del mismo palo, con paso circular por el As y monos ilimitados. */
export function validateRun(cards: Card[], deckCount: 1 | 2 = 1): ValidationResult {
  const length = cards.length;
  if (length < 3) return fail('Una escalera requiere al menos 3 cartas.');
  if (length > 13) {
    return fail('Una escalera no puede tener más de 13 cartas (el As se repite).');
  }

  if (cards.every((c) => c.isMono)) return ok; // declaración validada al bajar

  const targetSuit = cards.find((c) => !c.isMono)?.suit;
  if (!targetSuit) return fail('Carta natural sin palo.');
  if (cards.some((c) => !c.isMono && c.suit !== targetSuit)) {
    return fail('Todas las cartas naturales de la escalera deben ser del mismo palo.');
  }

  return findRunWindow(cards, deckCount)
    ? ok
    : fail('Las cartas no forman una secuencia consecutiva válida con los monos disponibles.');
}

export function validateMeld(
  type: MeldType,
  cards: Card[],
  deckCount: 1 | 2 = 1
): ValidationResult {
  return type === 'set' ? validateSet(cards, deckCount) : validateRun(cards, deckCount);
}

export interface AssignResult {
  ok: boolean;
  cards?: MeldCard[];
  reason?: string;
}

/**
 * Asigna a cada mono la carta natural que representa, para poder rescatarlo después.
 * En combinaciones solo con monos hace falta la declaración del jugador.
 */
export function assignMonoRoles(
  submission: MeldSubmission,
  deckCount: 1 | 2 = 1
): AssignResult {
  const { type, cards } = submission;
  const check = validateMeld(type, cards, deckCount);
  if (!check.valid) return { ok: false, reason: check.reason };

  const naturals = cards.filter((c) => !c.isMono);

  if (type === 'set') {
    const targetRank = naturals[0]?.rank ?? submission.declaredRank;
    if (!targetRank) {
      return {
        ok: false,
        reason: 'Si bajas solo monos en un trío/cuarteto, declara el número que representan.',
      };
    }
    return {
      ok: true,
      cards: cards.map((c) => ({
        ...c,
        monoAs: c.isMono ? { rank: targetRank } : undefined,
      })),
    };
  }

  const suit = naturals[0]?.suit ?? submission.declaredSuit;
  if (!suit) {
    return {
      ok: false,
      reason: 'Si bajas solo monos en una escalera, declara el palo que representan.',
    };
  }

  const window =
    findRunWindow(cards, deckCount) ??
    (naturals.length === 0
      ? getCircularWindow(submission.declaredStartRank ?? 1, cards.length)
      : null);
  if (!window) {
    return { ok: false, reason: 'No se pudo asignar la posición de los monos en la escalera.' };
  }

  const occupied = new Set(naturals.map((c) => c.rank));
  let cursor = 0;
  return {
    ok: true,
    cards: cards.map((c) => {
      if (!c.isMono) return { ...c, monoAs: undefined };
      while (occupied.has(window[cursor])) cursor++;
      const rank = window[cursor++];
      return { ...c, monoAs: { rank, suit } };
    }),
  };
}

/** Recalcula las posiciones de los monos tras comerciar o rescatar. */
export function reassignMeldCards(
  cards: MeldCard[],
  type: MeldType,
  deckCount: 1 | 2 = 1,
  hint?: { rank?: Rank; suit?: Suit }
): MeldCard[] {
  const hasNatural = cards.some((c) => !c.isMono);
  const currentMono = cards.find((c) => c.isMono)?.monoAs;
  const submission: MeldSubmission = {
    type,
    cards,
    declaredRank: hasNatural ? undefined : (hint?.rank ?? currentMono?.rank),
    declaredSuit: hasNatural ? undefined : (hint?.suit ?? currentMono?.suit),
    declaredStartRank:
      !hasNatural && type === 'run' ? (hint?.rank ?? currentMono?.rank) : undefined,
  };
  const result = assignMonoRoles(submission, deckCount);
  return result.ok && result.cards ? result.cards : cards;
}
