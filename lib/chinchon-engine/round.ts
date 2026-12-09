import { dealRound } from './deck';
import type { ActionResult, Card, GameState, Rank, RoundScore } from './types';
import { getCardPoints } from './validation';

export function calculateRoundScores(params: {
  players: { id: string; hand: Card[]; totalScore: number }[];
  closerId: string;
  isMenos10: boolean;
  roundNumber?: number;
}): RoundScore[] {
  const { players, closerId, isMenos10, roundNumber } = params;
  return players.map((player) => {
    if (player.id === closerId) {
      const roundPoints = isMenos10 ? -10 : 0;
      return {
        playerId: player.id,
        roundPoints,
        newTotalScore: player.totalScore + roundPoints,
      };
    }
    const handPoints = player.hand.reduce(
      (sum, card) => sum + getCardPoints(card, roundNumber as Rank | undefined),
      0
    );
    return {
      playerId: player.id,
      roundPoints: handPoints,
      newTotalScore: player.totalScore + handPoints,
    };
  });
}

/** Mutates `state`: puntúa la ronda y prepara resumen o final de partida. */
export function applyRoundEnd(
  state: GameState,
  closerId: string,
  isMenos10: boolean
): void {
  const computed = calculateRoundScores({
    players: state.players.map((p) => ({
      id: p.id,
      hand: p.hand,
      totalScore: p.totalScore,
    })),
    closerId,
    isMenos10,
    roundNumber: state.roundNumber,
  });

  for (const item of computed) {
    const player = state.players.find((p) => p.id === item.playerId);
    if (player) {
      player.roundScore = item.roundPoints;
      player.totalScore = item.newTotalScore;
    }
  }

  state.history.push({
    roundNumber: state.roundNumber,
    closerId,
    isMenos10,
    scores: computed,
  });

  if (state.roundNumber >= state.maxRounds) {
    finishGame(state);
  } else {
    state.turnPhase = 'round_over';
  }
}

export function finishGame(state: GameState): void {
  state.turnPhase = 'game_over';
  state.winnerIds =
    state.players.length === 0
      ? []
      : state.players
          .filter((p) => p.totalScore === Math.min(...state.players.map((x) => x.totalScore)))
          .map((p) => p.id);
}

/** Avanza a la siguiente ronda rotando el mano en sentido horario. */
export function startNextRound(state: GameState): ActionResult {
  if (state.turnPhase !== 'round_over') {
    return { ok: false, error: 'La ronda actual aún no ha finalizado.', state };
  }
  if (state.roundNumber >= state.maxRounds) {
    const finished = structuredClone(state);
    finishGame(finished);
    return { ok: true, state: finished, events: ['GAME_OVER'] };
  }
  const nextStarter = (state.startingPlayerIndex + 1) % state.players.length;
  return dealRound(state, state.roundNumber + 1, nextStarter);
}

/** Proyección pública: el cliente jamás recibe el mazo cerrado ni manos ajenas. */
export function toPublicView(state: GameState, viewerId: string) {
  const me = state.players.find((p) => p.id === viewerId);
  if (!me) return null;

  return {
    game: {
      roomCode: state.roomCode,
      wildRank: state.roundNumber,
      turnStartedAt: state.turnStartedAt,
      serverNow: Date.now(),
      recentEvents: state.recentEvents,
      lastEventAt: state.lastEventAt,
      eventLog: state.eventLog,
      roundNumber: state.roundNumber,
      maxRounds: state.maxRounds,
      startingPlayerIndex: state.startingPlayerIndex,
      currentPlayerIndex: state.currentPlayerIndex,
      turnPhase: state.turnPhase,
      isFirstTurnOfRound: state.isFirstTurnOfRound,
      roundMeldLimit: state.roundMeldLimit,
      config: state.config,
      drawPileCount: state.drawPile.length,
      burroTop: state.burroPile.at(-1) ?? null,
      burroCount: state.burroPile.length,
      tableMelds: state.tableMelds,
      players: state.players.map((p) => ({
        id: p.id,
        name: p.name,
        handCount: p.hand.length,
        hasMeldedThisRound: p.hasMeldedThisRound,
        isConnected: p.isConnected,
        totalScore: p.totalScore,
        roundScore: p.roundScore,
      })),
      history: state.history,
      winnerIds: state.winnerIds,
    },
    me: structuredClone(me),
  };
}
