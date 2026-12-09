import type {
  ActionResult,
  GameState,
  IncomingAction,
  MeldCard,
  MeldSubmission,
  PlayerState,
  TableMeld,
} from './types';
import { applyRoundEnd } from './round';
import {
  assignMonoRoles,
  getCardPoints,
  isWild,
  reassignMeldCards,
  validateMeld,
} from './validation';
import type { Card, Rank } from './types';

function touchTurn(state: GameState): void {
  state.turnStartedAt = Date.now();
}

const noop = <T>(state: T, error: string): ActionResult<T> => ({
  ok: false,
  error,
  state,
});

function activePlayer(state: GameState, playerId: string): PlayerState | null {
  const idx = state.players.findIndex((p) => p.id === playerId);
  if (idx === -1 || idx !== state.currentPlayerIndex) return null;
  return state.players[idx];
}

function isTurnError(state: GameState, playerId: string, phase: GameState['turnPhase']): string | null {
  if (state.turnPhase !== phase) {
    return phase === 'draw' ? 'No estás en fase de robo.' : 'No puedes actuar en esta fase.';
  }
  return activePlayer(state, playerId) ? null : 'No es tu turno.';
}

export function drawCard(
  state: GameState,
  playerId: string,
  source: 'draw' | 'burro'
): ActionResult {
  const error = isTurnError(state, playerId, 'draw');
  if (error) return noop(state, error);

  const nextState = structuredClone(state);
  const player = nextState.players.find((p) => p.id === playerId)!;

  if (source === 'burro') {
    const taken = nextState.burroPile.pop();
    if (!taken) return noop(state, 'El burro está vacío.');
    player.hand.push(taken);
  } else {
    if (nextState.drawPile.length === 0) {
      if (nextState.burroPile.length <= 1) {
        return noop(state, 'No quedan cartas para robar.');
      }
      const topBurro = nextState.burroPile.pop()!;
      nextState.drawPile = [...nextState.drawPile, ...shuffleInPlace(nextState.burroPile)];
      nextState.burroPile = [topBurro];
    }
    const taken = nextState.drawPile.pop();
    if (!taken) return noop(state, 'No quedan cartas para robar.');
    player.hand.push(taken);
  }

  player.meldsUsedThisTurn = 0;
  nextState.turnPhase = 'play';
  touchTurn(nextState);
  return {
    ok: true,
    state: nextState,
    events: [source === 'burro' ? 'DRAW_BURRO' : 'DRAW_MAZO'],
  };
}

function shuffleInPlace<T>(items: T[]): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

export function discardCard(
  state: GameState,
  playerId: string,
  cardId: string
): ActionResult {
  const error = isTurnError(state, playerId, 'play');
  if (error) return noop(state, error);

  const nextState = structuredClone(state);
  const playerIdx = nextState.players.findIndex((p) => p.id === playerId);
  const player = nextState.players[playerIdx];
  const cardIdx = player.hand.findIndex((c) => c.id === cardId);
  if (cardIdx === -1) return noop(state, 'La carta no está en tu mano.');

  const [discarded] = player.hand.splice(cardIdx, 1);
  nextState.burroPile.push(discarded);

  if (player.hand.length === 0) return closeEmptyHand(nextState, playerIdx);

  nextState.isFirstTurnOfRound = false;
  nextState.currentPlayerIndex = (playerIdx + 1) % nextState.players.length;
  nextState.turnPhase = 'draw';
  touchTurn(nextState);
  return { ok: true, state: nextState, events: ['DISCARD_BURRO'] };
}

/** Cierra la ronda cuando el jugador se ha quedado sin cartas (sin descartar). */
function closeEmptyHand(state: GameState, playerIdx: number): ActionResult {
  const player = state.players[playerIdx];
  const isMenos10 =
    state.isFirstTurnOfRound &&
    playerIdx === state.startingPlayerIndex &&
    player.hasMeldedThisRound &&
    player.cardsMeldedThisRound >= state.config.cardsPerHand;

  applyRoundEnd(state, player.id, isMenos10);
  touchTurn(state);
  return {
    ok: true,
    state,
    events: [isMenos10 ? 'MENOS_10' : 'ROUND_CLOSED'],
  };
}

export function closeRound(state: GameState, playerId: string): ActionResult {
  const error = isTurnError(state, playerId, 'play');
  if (error) return noop(state, error);
  const idx = state.players.findIndex((p) => p.id === playerId);
  if (state.players[idx].hand.length > 0) {
    return noop(state, 'Aún tienes cartas: bota una al burro para cerrar.');
  }
  return closeEmptyHand(structuredClone(state), idx);
}

/** Baja una o más combinaciones. La primera bajada de la ronda fija el límite. */
export function playMelds(
  state: GameState,
  playerId: string,
  submissions: MeldSubmission[]
): ActionResult {
  const error = isTurnError(state, playerId, 'play');
  if (error) return noop(state, error);
  if (!submissions.length) return noop(state, 'Selecciona al menos una combinación.');

  const nextState = structuredClone(state);
  const player = nextState.players.find((p) => p.id === playerId)!;
  const wildRank = nextState.roundNumber as Rank;

  const limit = nextState.roundMeldLimit ?? submissions.length;
  if (player.meldsUsedThisTurn + submissions.length > limit) {
    return noop(state, `El límite de bajadas en esta ronda es de ${limit}.`);
  }

  const requestedIds = submissions.flatMap((s) => s.cards.map((c) => c.id));
  if (new Set(requestedIds).size !== requestedIds.length) {
    return noop(state, 'No puedes usar la misma carta dos veces en la misma bajada.');
  }
  if (requestedIds.some((id) => !player.hand.some((c) => c.id === id))) {
    return noop(state, 'Tienes cartas seleccionadas que no están en tu mano.');
  }

  const assigned: MeldCard[][] = [];
  for (const submission of submissions) {
    const result = assignMonoRoles(submission, nextState.config.deckCount, wildRank);
    if (!result.ok || !result.cards) return noop(state, result.reason ?? 'Combinación inválida.');
    assigned.push(result.cards);
  }

  const used = new Set(requestedIds);
  player.hand = player.hand.filter((c) => !used.has(c.id));
  for (let i = 0; i < assigned.length; i++) {
    const meld: TableMeld = {
      id: `meld-${crypto.randomUUID()}`,
      type: submissions[i].type,
      ownerId: player.id,
      cards: assigned[i],
    };
    nextState.tableMelds.push(meld);
  }

  nextState.roundMeldLimit = limit;
  player.hasMeldedThisRound = true;
  player.meldsUsedThisTurn += submissions.length;
  player.cardsMeldedThisRound += requestedIds.length;
  touchTurn(nextState);

  return { ok: true, state: nextState, events: ['MELD_PLAYED'] };
}

/** Comerciar: añadir una carta propia a una bajada (propia o ajena). Requiere haberse bajado. */
export function tradeCardToMeld(
  state: GameState,
  playerId: string,
  cardId: string,
  targetMeldId: string
): ActionResult {
  const error = isTurnError(state, playerId, 'play');
  if (error) return noop(state, error);

  const nextState = structuredClone(state);
  const player = nextState.players.find((p) => p.id === playerId)!;
  const wildRank = nextState.roundNumber as Rank;
  if (!player.hasMeldedThisRound) {
    return noop(state, 'Solo puedes comerciar después de haberte bajado en esta ronda.');
  }

  const cardIdx = player.hand.findIndex((c) => c.id === cardId);
  if (cardIdx === -1) return noop(state, 'La carta no está en tu mano.');

  const meld = nextState.tableMelds.find((m) => m.id === targetMeldId);
  if (!meld) return noop(state, 'No se encontró la combinación en la mesa.');

  if (player.hand.length === 1) {
    return noop(state, 'Debes guardar una carta para botar al burro al terminar el turno.');
  }
  const [cardToAdd] = player.hand.splice(cardIdx, 1);
  const candidate: MeldCard[] = [...meld.cards, { ...cardToAdd, monoAs: undefined }];
  const check = validateMeld(meld.type, candidate, nextState.config.deckCount, wildRank);
  if (!check.valid) return noop(state, check.reason ?? 'La carta no encaja en esa combinación.');

  meld.cards = reassignMeldCards(candidate, meld.type, nextState.config.deckCount, wildRank);
  touchTurn(nextState);
  return { ok: true, state: nextState, events: ['CARD_TRADED'] };
}

/** Rescatar un mono: se pone la carta natural en su lugar y el mono vuelve a la mano. */
export function rescueMonoFromMeld(
  state: GameState,
  playerId: string,
  naturalCardId: string,
  targetMeldId: string,
  monoCardId: string
): ActionResult {
  const error = isTurnError(state, playerId, 'play');
  if (error) return noop(state, error);

  const nextState = structuredClone(state);
  const player = nextState.players.find((p) => p.id === playerId)!;
  const wildRank = nextState.roundNumber as Rank;
  if (!player.hasMeldedThisRound) {
    return noop(state, 'Solo puedes rescatar monos después de haberte bajado en esta ronda.');
  }

  const handIdx = player.hand.findIndex((c) => c.id === naturalCardId);
  if (handIdx === -1) return noop(state, 'No tienes esa carta en la mano.');
  const naturalCard = player.hand[handIdx];
  if (isWild(naturalCard, wildRank)) {
    return noop(state, 'Debes usar una carta natural (no comodín) para rescatar un comodín.');
  }

  const meld = nextState.tableMelds.find((m) => m.id === targetMeldId);
  if (!meld) return noop(state, 'Combinación no encontrada en la mesa.');

  let monoIdx = meld.cards.findIndex((c) => c.id === monoCardId && isWild(c, wildRank));
  if (monoIdx === -1) return noop(state, 'No se encontró el comodín indicado en esa jugada.');

  const monoInMeld = meld.cards[monoIdx];
  if (!monoInMeld.monoAs) {
    meld.cards = reassignMeldCards(meld.cards, meld.type, nextState.config.deckCount, wildRank);
    monoIdx = meld.cards.findIndex((c) => c.id === monoCardId && isWild(c, wildRank));
    if (monoIdx === -1) return noop(state, 'No se encontró el mono indicado en esa jugada.');
  }

  const assigned = meld.cards[monoIdx].monoAs;
  if (assigned) {
    if (assigned.rank !== naturalCard.rank) {
      return noop(state, `Ese mono está representando el ${assigned.rank}, no el ${naturalCard.rank}.`);
    }
    if (meld.type === 'run' && assigned.suit && assigned.suit !== naturalCard.suit) {
      return noop(state, 'El palo de tu carta no coincide con el lugar del mono en la escalera.');
    }
  }

  const replacement: MeldCard = { ...naturalCard, monoAs: undefined };
  meld.cards[monoIdx] = replacement;
  const remaining = meld.cards.filter((c) => c.id !== monoCardId);
  const check = validateMeld(meld.type, remaining, nextState.config.deckCount, wildRank);
  if (!check.valid) return noop(state, check.reason ?? 'El cambio deja inválida la combinación.');

  meld.cards = reassignMeldCards(remaining, meld.type, nextState.config.deckCount, wildRank, {
    rank: assigned?.rank,
    suit: assigned?.suit,
  });
  const restored: Card = {
    id: monoInMeld.id,
    isMono: monoInMeld.isMono,
    suit: monoInMeld.suit,
    rank: monoInMeld.rank,
  };
  player.hand.splice(handIdx, 1, restored);
  touchTurn(nextState);

  return { ok: true, state: nextState, events: ['MONO_RESCUED'] };
}

/** Pasa el turno automáticamente si el jugador lleva 30 s sin actuar. */
export function autoPass(state: GameState, playerId: string): ActionResult {
  const phase = state.turnPhase;
  if (phase !== 'draw' && phase !== 'play') {
    return noop(state, 'No estás en un turno activo.');
  }
  const error = isTurnError(state, playerId, phase);
  if (error) return noop(state, error);
  if (Date.now() - state.turnStartedAt < 30_000) {
    return noop(state, 'Espera al menos 30 segundos para pasar el turno.');
  }

  let working = structuredClone(state);
  const events: string[] = [];

  if (working.turnPhase === 'draw') {
    const source = working.drawPile.length > 0 ? 'draw' : 'burro';
    const drawn = drawCard(working, playerId, source);
    if (!drawn.ok) return noop(state, drawn.error ?? 'No se pudo robar.');
    working = drawn.state;
    events.push(...(drawn.events ?? []));
  }

  const player = working.players.find((p) => p.id === playerId)!;
  if (player.hand.length === 0) {
    const closed = closeRound(working, playerId);
    return { ok: closed.ok, state: closed.state, events: [...events, ...(closed.events ?? [])] };
  }

  const discard = [...player.hand].sort(
    (a, b) =>
      getCardPoints(b, working.roundNumber as Rank) - getCardPoints(a, working.roundNumber as Rank)
  )[0];
  const result = discardCard(working, playerId, discard.id);
  if (!result.ok) return noop(state, result.error ?? 'No se pudo botar.');
  return { ok: true, state: result.state, events: [...events, ...(result.events ?? []), 'AUTO_PASS'] };
}

export function applyAction(
  state: GameState,
  playerId: string,
  action: IncomingAction
): ActionResult {
  switch (action.type) {
    case 'DRAW':
      return drawCard(state, playerId, action.source);
    case 'PLAY_MELDS':
      return playMelds(state, playerId, action.submissions);
    case 'TRADE_CARD':
      return tradeCardToMeld(state, playerId, action.cardId, action.targetMeldId);
    case 'RESCUE_MONO':
      return rescueMonoFromMeld(
        state,
        playerId,
        action.naturalCardId,
        action.targetMeldId,
        action.monoCardId
      );
    case 'DISCARD':
      return discardCard(state, playerId, action.cardId);
    case 'CLOSE':
      return closeRound(state, playerId);
    case 'AUTO_PASS':
      return autoPass(state, playerId);
  }
}

export * from './types';
export * from './deck';
export * from './round';
export * from './validation';
