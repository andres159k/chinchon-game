/** Tipos puros del motor de Chinchón Familiar. Sin DOM, sin React, sin Supabase. */

export type Suit = 'hearts' | 'diamonds' | 'clubs' | 'spades';
export type Rank = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13;

export interface Card {
  /** Identificador único por mazo y copia, ej. d1-hearts-1 o d2-mono-1 */
  id: string;
  /** true para los comodines ("monos") */
  isMono: boolean;
  suit?: Suit;
  rank?: Rank;
}

/** Posición exacta que un mono está representando dentro de una jugada en mesa. */
export interface MonoAssignment {
  rank: Rank;
  suit?: Suit;
}

export interface MeldCard extends Card {
  monoAs?: MonoAssignment;
}

export type MeldType = 'set' | 'run';

export interface TableMeld {
  id: string;
  type: MeldType;
  ownerId: string;
  cards: MeldCard[];
}

export interface MeldSubmission {
  type: MeldType;
  cards: MeldCard[];
  /** Obligatorio si el trío/cuarteto se baja solo con monos. */
  declaredRank?: Rank;
  /** Obligatorio si la escalera se baja solo con monos. */
  declaredSuit?: Suit;
  /** Inicio opcional de la escalera cuando se baja solo con monos. */
  declaredStartRank?: Rank;
}

export interface ValidationResult {
  valid: boolean;
  reason?: string;
}

/**
 * En cada ronda, todas las cartas de ese rango son comodines adicionales
 * (ronda 1 → A, ronda 2 → 2, ... ronda 13 → K), además de los monos normales.
 */
export type WildRank = Rank;

export interface PlayerState {
  id: string;
  name: string;
  hand: Card[];
  /** Habilita comerciar y rescatar monos en la ronda actual. */
  hasMeldedThisRound: boolean;
  meldsUsedThisTurn: number;
  /** Cartas propias puestas en mesa esta ronda (para validar el "menos 10"). */
  cardsMeldedThisRound: number;
  roundScore: number;
  totalScore: number;
  isConnected: boolean;
}

export type TurnPhase = 'draw' | 'play' | 'round_over' | 'game_over';

export interface RoomConfig {
  cardsPerHand: number;
  deckCount: 1 | 2;
}

export interface RoundScore {
  playerId: string;
  roundPoints: number;
  newTotalScore: number;
}

export interface RoundHistoryEntry {
  roundNumber: number;
  closerId: string;
  isMenos10: boolean;
  scores: RoundScore[];
}

export interface GameState {
  roomCode: string;
  roundNumber: number;
  maxRounds: number;
  startingPlayerIndex: number;
  currentPlayerIndex: number;
  turnPhase: TurnPhase;
  /** Solo es true durante el primer turno del mano de la ronda. */
  isFirstTurnOfRound: boolean;
  /** Lo fija la primera bajada de la ronda; null si aún nadie se ha bajado. */
  roundMeldLimit: number | null;
  config: RoomConfig;
  /** Privado del servidor: nunca debe salir en la vista del cliente. */
  drawPile: Card[];
  burroPile: Card[];
  tableMelds: TableMeld[];
  players: PlayerState[];
  history: RoundHistoryEntry[];
  winnerIds: string[];
  /** Momento en que empezó el turno actual (para el recordatorio de 5 s). */
  turnStartedAt: number;
  /** Últimos eventos emitidos, para que todos los clientes escuchen lo mismo. */
  recentEvents: string[];
  lastEventAt: number;
  eventLog: GameEventEntry[];
}

export interface GameEventEntry {
  at: number;
  playerId: string;
  text: string;
  events: string[];
}

export type IncomingAction =
  | { type: 'DRAW'; source: 'draw' | 'burro' }
  | { type: 'PLAY_MELDS'; submissions: MeldSubmission[] }
  | { type: 'TRADE_CARD'; cardId: string; targetMeldId: string }
  | {
      type: 'RESCUE_MONO';
      naturalCardId: string;
      targetMeldId: string;
      monoCardId: string;
    }
  | { type: 'DISCARD'; cardId: string }
  | { type: 'CLOSE' }
  | { type: 'AUTO_PASS' };

export interface ActionResult<T = GameState> {
  ok: boolean;
  error?: string;
  state: T;
  events?: string[];
}

/** Vista pública: sin mazo cerrado y sin cartas de los demás jugadores. */
export interface PublicPlayer {
  id: string;
  name: string;
  handCount: number;
  hasMeldedThisRound: boolean;
  isConnected: boolean;
  totalScore: number;
  roundScore: number;
}

export interface GameView {
  roomCode: string;
  /** Rango que es comodín en esta ronda (A=1 … K=13). */
  wildRank: WildRank;
  turnStartedAt: number;
  serverNow: number;
  recentEvents: string[];
  lastEventAt: number;
  eventLog: GameEventEntry[];
  roundNumber: number;
  maxRounds: number;
  startingPlayerIndex: number;
  currentPlayerIndex: number;
  turnPhase: TurnPhase;
  isFirstTurnOfRound: boolean;
  roundMeldLimit: number | null;
  config: RoomConfig;
  drawPileCount: number;
  burroTop: Card | null;
  burroCount: number;
  tableMelds: TableMeld[];
  players: PublicPlayer[];
  history: RoundHistoryEntry[];
  winnerIds: string[];
}

export interface ViewResult {
  game: GameView;
  me: PlayerState;
}
