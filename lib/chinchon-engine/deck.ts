import type { ActionResult, Card, GameState, RoomConfig } from './types';
import { RANKS, SUITS } from './validation';

/** 54 cartas por mazo: 52 naturales + 2 monos. */
export function createDeck(deckCount: 1 | 2): Card[] {
  const deck: Card[] = [];
  for (let d = 1; d <= deckCount; d++) {
    for (const suit of SUITS) {
      for (const rank of RANKS) {
        deck.push({ id: `d${d}-${suit}-${rank}`, isMono: false, suit, rank });
      }
    }
    for (let m = 1; m <= 2; m++) {
      deck.push({ id: `d${d}-mono-${m}`, isMono: true });
    }
  }
  return deck;
}

export function shuffleCards<T>(items: readonly T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function createInitialState(
  roomCode: string,
  config: RoomConfig,
  players: { id: string; name: string }[]
): GameState {
  return {
    roomCode,
    roundNumber: 1,
    maxRounds: 13,
    startingPlayerIndex: 0,
    currentPlayerIndex: 0,
    turnPhase: 'draw',
    isFirstTurnOfRound: true,
    roundMeldLimit: null,
    config,
    drawPile: [],
    burroPile: [],
    tableMelds: [],
    players: players.map((p) => ({
      ...p,
      hand: [],
      hasMeldedThisRound: false,
      meldsUsedThisTurn: 0,
      cardsMeldedThisRound: 0,
      roundScore: 0,
      totalScore: 0,
      isConnected: true,
    })),
    history: [],
    winnerIds: [],
    turnStartedAt: Date.now(),
    recentEvents: [],
    lastEventAt: 0,
    eventLog: [],
  };
}

/** Baraja, reparte, abre el burro y deja el turno listo para el mano de la ronda. */
export function dealRound(
  state: GameState,
  roundNumber: number,
  startingPlayerIndex: number
): ActionResult {
  const totalNeeded = state.players.length * state.config.cardsPerHand + 1;
  const shuffled = shuffleCards(createDeck(state.config.deckCount));

  if (shuffled.length < totalNeeded) {
    return {
      ok: false,
      error: `No hay suficientes cartas (${shuffled.length}) para repartir ${state.config.cardsPerHand} cartas a ${state.players.length} jugadores. Activa 2 mazos.`,
      state,
    };
  }

  const nextState = structuredClone(state);
  let cursor = 0;

  nextState.roundNumber = roundNumber;
  nextState.startingPlayerIndex = startingPlayerIndex;
  nextState.currentPlayerIndex = startingPlayerIndex;
  nextState.isFirstTurnOfRound = true;
  nextState.roundMeldLimit = null;
  nextState.tableMelds = [];
  nextState.turnPhase = 'draw';
  nextState.turnStartedAt = Date.now();
  nextState.recentEvents = [];

  for (const player of nextState.players) {
    player.hand = shuffled.slice(cursor, cursor + nextState.config.cardsPerHand);
    cursor += nextState.config.cardsPerHand;
    player.hasMeldedThisRound = false;
    player.meldsUsedThisTurn = 0;
    player.cardsMeldedThisRound = 0;
    player.roundScore = 0;
  }

  nextState.burroPile = shuffled[cursor] ? [shuffled[cursor]] : [];
  nextState.drawPile = shuffled.slice(cursor + 1);

  return { ok: true, state: nextState, events: ['ROUND_DEALT'] };
}
