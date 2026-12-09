import type {
  Card,
  MeldCard,
  MeldSubmission,
  MeldType,
  Rank,
  Suit,
  TableMeld,
  ValidationResult,
} from './types';

export const SUITS: Suit[] = ['hearts', 'diamonds', 'clubs', 'spades'];
export const RANKS: Rank[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];

const ok: ValidationResult = { valid: true };
const fail = (reason: string): ValidationResult => ({ valid: false, reason });

/** En la ronda N, el rango N es comodín además de los monos. */
export function isWild(card: Card, wildRank?: Rank): boolean {
  return card.isMono || (wildRank !== undefined && !card.isMono && card.rank === wildRank);
}

export function getCardPoints(card: Card, wildRank?: Rank): number {
  if (isWild(card, wildRank)) return 25;
  if (!card.rank) return 0;
  if (card.rank === 1) return 1;
  if (card.rank >= 11) return 10;
  return card.rank;
}

export function rankLabel(rank: Rank): string {
  if (rank === 1) return 'A';
  if (rank === 11) return 'J';
  if (rank === 12) return 'Q';
  if (rank === 13) return 'K';
  return String(rank);
}

export const SUIT_SYMBOL: Record<Suit, string> = {
  hearts: '♥',
  diamonds: '♦',
  clubs: '♣',
  spades: '♠',
};

/** Secuencia circular: 12,4 -> [12,13,1,2,3,4] (Q-K-A-2-3-4). */
export function getCircularWindow(startRank: Rank, length: number): Rank[] {
  const seq: Rank[] = [];
  for (let i = 0; i < length; i++) {
    seq.push(((((startRank - 1 + i) % 13) + 13) % 13 + 1) as Rank);
  }
  return seq;
}

/** Trío o cuarteto. Con 1 mazo no se repite palo; con 2 se permiten hasta 2 copias. */
export function validateSet(
  cards: Card[],
  deckCount: 1 | 2 = 1,
  wildRank?: Rank
): ValidationResult {
  if (cards.length < 3 || cards.length > 4) {
    return fail('Un trío o cuarteto debe tener 3 o 4 cartas.');
  }

  const naturals = cards.filter((c) => !isWild(c, wildRank));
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
  deckCount: 1 | 2 = 1,
  wildRank?: Rank
): Rank[] | null {
  const length = cards.length;
  if (length < 3 || length > 13) return null;

  const naturals = cards.filter((c) => !isWild(c, wildRank));
  if (naturals.length === 0) return null;

  const targetSuit = naturals[0].suit;
  if (!targetSuit) return null;

  const rankCounts = new Map<Rank, number>();
  for (const card of naturals) {
    if (card.suit !== targetSuit || !card.rank) return null;
    if (rankCounts.has(card.rank)) return null; // sin rangos repetidos en escaleras
    rankCounts.set(card.rank, 1);
  }

  const wildCount = cards.length - naturals.length;
  for (let start = 1; start <= 13; start++) {
    const window = getCircularWindow(start as Rank, length);
    if (![...rankCounts.keys()].every((rank) => window.includes(rank))) continue;
    const missing = length - rankCounts.size;
    if (wildCount >= missing) return window;
  }
  return null;
}

/** Escalera de 3 a 13 cartas del mismo palo, con vuelta por el As y comodines ilimitados. */
export function validateRun(
  cards: Card[],
  deckCount: 1 | 2 = 1,
  wildRank?: Rank
): ValidationResult {
  const length = cards.length;
  if (length < 3) return fail('Una escalera requiere al menos 3 cartas.');
  if (length > 13) {
    return fail('Una escalera no puede tener más de 13 cartas (el As se repite).');
  }

  if (cards.every((c) => isWild(c, wildRank))) return ok;

  const targetSuit = cards.find((c) => !isWild(c, wildRank))?.suit;
  if (!targetSuit) return fail('Carta natural sin palo.');
  if (cards.some((c) => !isWild(c, wildRank) && c.suit !== targetSuit)) {
    return fail('Todas las cartas naturales de la escalera deben ser del mismo palo.');
  }

  return findRunWindow(cards, deckCount, wildRank)
    ? ok
    : fail('Las cartas no forman una secuencia consecutiva válida con los comodines disponibles.');
}

export function validateMeld(
  type: MeldType,
  cards: Card[],
  deckCount: 1 | 2 = 1,
  wildRank?: Rank
): ValidationResult {
  return type === 'set'
    ? validateSet(cards, deckCount, wildRank)
    : validateRun(cards, deckCount, wildRank);
}

export interface AssignResult {
  ok: boolean;
  cards?: MeldCard[];
  reason?: string;
}

/** Asigna a cada comodín la carta que representa, para poder rescatarlo después. */
export function assignMonoRoles(
  submission: MeldSubmission,
  deckCount: 1 | 2 = 1,
  wildRank?: Rank
): AssignResult {
  const { type, cards } = submission;
  const check = validateMeld(type, cards, deckCount, wildRank);
  if (!check.valid) return { ok: false, reason: check.reason };

  const naturals = cards.filter((c) => !isWild(c, wildRank));

  if (type === 'set') {
    const targetRank = naturals[0]?.rank ?? submission.declaredRank;
    if (!targetRank) {
      return {
        ok: false,
        reason: 'Si bajas solo comodines en un trío/cuarteto, declara el número que representan.',
      };
    }
    return {
      ok: true,
      cards: cards.map((c) => ({
        ...c,
        monoAs: isWild(c, wildRank) ? { rank: targetRank } : undefined,
      })),
    };
  }

  const suit = naturals[0]?.suit ?? submission.declaredSuit;
  if (!suit) {
    return {
      ok: false,
      reason: 'Si bajas solo comodines en una escalera, declara el palo que representan.',
    };
  }

  const window =
    findRunWindow(cards, deckCount, wildRank) ??
    (naturals.length === 0
      ? getCircularWindow(submission.declaredStartRank ?? 1, cards.length)
      : null);
  if (!window) {
    return { ok: false, reason: 'No se pudo asignar la posición de los comodines en la escalera.' };
  }

  const occupied = new Set(naturals.map((c) => c.rank));
  let cursor = 0;
  return {
    ok: true,
    cards: cards.map((c) => {
      if (!isWild(c, wildRank)) return { ...c, monoAs: undefined };
      while (occupied.has(window[cursor])) cursor++;
      const rank = window[cursor++];
      return { ...c, monoAs: { rank, suit } };
    }),
  };
}

/** Recalcula las posiciones de los comodines tras comerciar o rescatar. */
export function reassignMeldCards(
  cards: MeldCard[],
  type: MeldType,
  deckCount: 1 | 2 = 1,
  wildRank?: Rank,
  hint?: { rank?: Rank; suit?: Suit }
): MeldCard[] {
  const hasNatural = cards.some((c) => !isWild(c, wildRank));
  const currentWild = cards.find((c) => isWild(c, wildRank))?.monoAs;
  const submission: MeldSubmission = {
    type,
    cards,
    declaredRank: hasNatural ? undefined : (hint?.rank ?? currentWild?.rank),
    declaredSuit: hasNatural ? undefined : (hint?.suit ?? currentWild?.suit),
    declaredStartRank:
      !hasNatural && type === 'run' ? (hint?.rank ?? currentWild?.rank) : undefined,
  };
  const result = assignMonoRoles(submission, deckCount, wildRank);
  return result.ok && result.cards ? result.cards : cards;
}

export function describeMeld(cards: MeldCard[], type: MeldType, wildRank?: Rank): string {
  const wildCount = cards.filter((c) => isWild(c, wildRank)).length;
  const suffix = wildCount ? ` (${wildCount} comodín${wildCount > 1 ? 'es' : ''})` : '';
  if (type === 'set') {
    const rank = (cards.find((c) => !isWild(c, wildRank))?.rank ?? cards[0]?.rank) as Rank | undefined;
    return `${cards.length === 4 ? 'Cuarteto' : 'Trío'} de ${rank ? rankLabel(rank) : '?'}${suffix}`;
  }
  const window = findRunWindow(cards, 1, wildRank);
  const suit = cards.find((c) => !isWild(c, wildRank))?.suit;
  const span = window ? `${rankLabel(window[0])}-${rankLabel(window.at(-1)!)}` : `${cards.length} cartas`;
  return `Escalera ${span}${suit ? SUIT_SYMBOL[suit] : ''}${suffix}`;
}

export interface MeldPlan {
  submissions: MeldSubmission[];
  unused: Card[];
  needsDeclaration: boolean;
  descriptions: string[];
}

const popcount = (n: number) => {
  let c = 0;
  while (n) {
    n &= n - 1;
    c++;
  }
  return c;
};

interface Candidate {
  mask: number;
  submission: MeldSubmission;
  needsDeclaration: boolean;
  size: number;
}

/**
 * Parte una selección en las mejores combinaciones válidas (usa el máximo de cartas
 * y el menor número de bajadas). Permite seleccionar las 7 cartas del "menos 10"
 * y bajarlas de golpe como escalera + trío.
 */
export function planMelds(
  cards: Card[],
  wildRank: Rank,
  deckCount: 1 | 2 = 1
): MeldPlan {
  const n = cards.length;
  const empty: MeldPlan = { submissions: [], unused: [...cards], needsDeclaration: false, descriptions: [] };
  if (n < 3) return empty;

  const candidates: Candidate[] = [];
  const addCandidate = (group: Card[]) => {
    const setOk = group.length <= 4 && validateSet(group, deckCount, wildRank).valid;
    const runOk = validateRun(group, deckCount, wildRank).valid;
    if (!setOk && !runOk) return;
    const type: MeldType = setOk ? 'set' : 'run';
    candidates.push({
      mask: group.reduce((m, c) => m | (1 << cards.indexOf(c)), 0),
      submission: { type, cards: group as MeldCard[] },
      needsDeclaration: group.every((c) => isWild(c, wildRank)),
      size: group.length,
    });
  };

  if (n <= 16) {
    for (let mask = 1; mask < 1 << n; mask++) {
      const size = popcount(mask);
      if (size < 3 || size > 13) continue;
      addCandidate(cards.filter((_, i) => (mask & (1 << i)) !== 0));
    }
  } else {
    // Fallback voraz para manos muy grandes: buscamos siempre el grupo válido más grande.
    let remaining = [...cards];
    while (remaining.length >= 3) {
      let found: Card[] | null = null;
      for (let size = Math.min(13, remaining.length); size >= 3 && !found; size--) {
        for (let i = 0; i + size <= remaining.length; i++) {
          const group = remaining.slice(i, i + size);
          const setOk = size <= 4 && validateSet(group, deckCount, wildRank).valid;
          if (setOk || validateRun(group, deckCount, wildRank).valid) {
            found = group;
            break;
          }
        }
      }
      if (!found) break;
      addCandidate(found);
      remaining = remaining.filter((c) => !found!.includes(c));
    }
  }

  if (!candidates.length) return empty;

  const memo = new Map<number, { score: number; chosen: Candidate[] }>();
  const solve = (used: number): { score: number; chosen: Candidate[] } => {
    const cached = memo.get(used);
    if (cached) return cached;
    let best: { score: number; chosen: Candidate[] } = { score: 0, chosen: [] };
    for (const candidate of candidates) {
      if (used & candidate.mask) continue;
      const rest = solve(used | candidate.mask);
      const score = rest.score + candidate.size * 10 - (candidate.needsDeclaration ? 1 : 0);
      if (
        score > best.score ||
        (score === best.score && rest.chosen.length + 1 < best.chosen.length)
      ) {
        best = { score, chosen: [candidate, ...rest.chosen] };
      }
    }
    memo.set(used, best);
    return best;
  };

  const best = solve(0);
  const usedMask = best.chosen.reduce((m, c) => m | c.mask, 0);
  return {
    submissions: best.chosen.map((c) => c.submission),
    unused: cards.filter((_, i) => (usedMask & (1 << i)) === 0),
    needsDeclaration: best.chosen.some((c) => c.needsDeclaration),
    descriptions: best.chosen.map((c) =>
      describeMeld(c.submission.cards as MeldCard[], c.submission.type, wildRank)
    ),
  };
}

export function canTrade(
  card: Card,
  meld: TableMeld,
  wildRank: Rank,
  deckCount: 1 | 2 = 1
): boolean {
  const candidate = [...meld.cards, { ...card, monoAs: undefined }];
  return validateMeld(meld.type, candidate, deckCount, wildRank).valid;
}

export interface RescueTarget {
  cardId: string;
  meldId: string;
  monoCardId: string;
}

/** Cartas de la mano que pueden sustituir a un comodín colocado en una bajada. */
export function findRescueTargets(
  hand: Card[],
  melds: TableMeld[],
  wildRank: Rank
): RescueTarget[] {
  const targets: RescueTarget[] = [];
  for (const meld of melds) {
    for (const wild of meld.cards) {
      if (!isWild(wild, wildRank) || !wild.monoAs) continue;
      const match = hand.find(
        (c) =>
          !isWild(c, wildRank) &&
          c.rank === wild.monoAs!.rank &&
          (meld.type === 'set' || !wild.monoAs!.suit || c.suit === wild.monoAs!.suit)
      );
      if (match) {
        targets.push({ cardId: match.id, meldId: meld.id, monoCardId: wild.id });
      }
    }
  }
  return targets;
}

export function describeSelection(cards: Card[], wildRank: Rank, deckCount: 1 | 2 = 1): string {
  if (cards.length < 3) return 'Selecciona al menos 3 cartas para bajar.';
  const plan = planMelds(cards, wildRank, deckCount);
  if (plan.submissions.length) {
    const sobrantes = plan.unused.length ? ` · sobran ${plan.unused.length}` : '';
    return `${plan.descriptions.join(' + ')}${sobrantes}`;
  }
  const setCheck = validateSet(cards, deckCount, wildRank);
  const runCheck = validateRun(cards, deckCount, wildRank);
  return setCheck.reason && runCheck.reason
    ? `Aún no es válida: ${runCheck.reason}`
    : 'Esas cartas no forman una combinación válida.';
}
