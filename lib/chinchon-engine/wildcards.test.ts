import { describe, expect, it } from 'vitest';
import {
  applyRoundEnd,
  autoPass,
  createInitialState,
  drawCard,
  getCardPoints,
  isWild,
  planMelds,
  playMelds,
  rescueMonoFromMeld,
  validateRun,
  validateSet,
} from './engine';
import type { Card, GameState, MeldCard, Rank, Suit } from './types';

const card = (rank: Rank, suit: Suit, suffix = ''): Card => ({
  id: `${suit}-${rank}${suffix}`,
  isMono: false,
  rank,
  suit,
});
const mono = (id = 'mono-1'): Card => ({ id, isMono: true });

function stateWith(hands: Card[][], opts: Partial<GameState> = {}): GameState {
  const base = createInitialState(
    'TEST',
    { cardsPerHand: hands[0].length, deckCount: 1 },
    hands.map((_, i) => ({ id: `p${i}`, name: `Jugador ${i + 1}` }))
  );
  return {
    ...base,
    players: base.players.map((p, i) => ({ ...p, hand: hands[i] })),
    ...opts,
  };
}

describe('comodín de ronda', () => {
  it('el rango de la ronda y los monos son comodines', () => {
    expect(isWild(mono())).toBe(true);
    expect(isWild(card(1, 'hearts'), 1)).toBe(true);
    expect(isWild(card(2, 'hearts'), 1)).toBe(false);
    expect(isWild(card(2, 'clubs'), 2)).toBe(true);
  });

  it('puntúa 25 si queda en mano la carta de la ronda, sin importar su valor', () => {
    expect(getCardPoints(card(1, 'hearts'), 1)).toBe(25);
    expect(getCardPoints(card(10, 'hearts'), 10)).toBe(25);
    expect(getCardPoints(card(9, 'hearts'), 10)).toBe(9);
    expect(getCardPoints(mono())).toBe(25);
  });

  it('permite armar tríos y escaleras con la carta de la ronda como comodín', () => {
    expect(validateSet([card(1, 'hearts'), card(5, 'clubs'), card(5, 'diamonds')]).valid).toBe(false);
    expect(
      validateSet([card(1, 'hearts'), card(5, 'clubs'), card(5, 'diamonds')], 1, 1).valid
    ).toBe(true);
    expect(validateRun([card(2, 'hearts'), card(3, 'hearts'), card(5, 'hearts')]).valid).toBe(false);
    expect(
      validateRun([card(2, 'hearts'), card(3, 'hearts'), card(5, 'hearts')], 1, 2).valid
    ).toBe(true);
  });

  it('cuenta 25 puntos al cerrar una ronda con la carta de esa ronda en la mano', () => {
    const state = stateWith([[card(3, 'hearts')], [card(2, 'clubs'), card(9, 'diamonds')]], {
      roundNumber: 2,
    });
    applyRoundEnd(state, 'p0', false);
    expect(state.players[1].totalScore).toBe(34); // 25 por el 2 + 9 por el 9
  });

  it('se puede rescatar una carta de ronda como si fuera un mono', () => {
    const ace = card(1, 'hearts');
    const table: MeldCard[] = [
      card(5, 'clubs'),
      card(5, 'diamonds'),
      { ...ace, monoAs: { rank: 5 } },
    ];
    const state = stateWith([[card(5, 'spades'), card(8, 'clubs')]], {
      roundNumber: 1,
      turnPhase: 'play',
      tableMelds: [{ id: 'm1', type: 'set', ownerId: 'p1', cards: table }],
    });
    state.players[0].hasMeldedThisRound = true;

    const rescued = rescueMonoFromMeld(state, 'p0', 'spades-5', 'm1', ace.id);
    expect(rescued.ok).toBe(true);
    expect(rescued.state.players[0].hand).toContainEqual({
      id: ace.id,
      isMono: false,
      rank: 1,
      suit: 'hearts',
    });
    expect(rescued.state.tableMelds[0].cards.some((c) => c.id === 'spades-5')).toBe(true);
  });

  it('baja una A como comodín y guarda su asignación', () => {
    const withDeck = stateWith([[card(1, 'hearts'), card(5, 'clubs'), card(5, 'diamonds')]], {
      roundNumber: 1,
      drawPile: [card(9, 'spades')],
    });
    const afterDraw = drawCard(withDeck, 'p0', 'draw');
    const result = playMelds(afterDraw.state, 'p0', [
      { type: 'set', cards: [card(1, 'hearts'), card(5, 'clubs'), card(5, 'diamonds')] },
    ]);
    expect(result.ok).toBe(true);
    expect(result.state.tableMelds[0].cards.find((c) => c.rank === 1)?.monoAs?.rank).toBe(5);
  });
});

describe('bajada automática', () => {
  it('separa 7 cartas del menos 10 en escalera de 4 + trío', () => {
    const plan = planMelds(
      [
        card(3, 'hearts'),
        card(4, 'hearts'),
        card(5, 'hearts'),
        card(6, 'hearts'),
        card(7, 'clubs'),
        card(7, 'diamonds'),
        card(7, 'spades'),
      ],
      1,
      1
    );
    expect(plan.submissions).toHaveLength(2);
    expect(plan.unused).toHaveLength(0);
    expect(plan.submissions.map((s) => s.type).sort()).toEqual(['run', 'set']);
    expect(plan.descriptions.join(' + ')).toMatch(/Escalera/);
  });

  it('no propose bajadas con cartas que no encajan', () => {
    const plan = planMelds([card(2, 'hearts'), card(7, 'clubs'), card(9, 'diamonds')], 1, 1);
    expect(plan.submissions).toHaveLength(0);
  });
});

describe('temporizador y paso automático', () => {
  it('actualiza turnStartedAt al robar', () => {
    const state = stateWith([[card(1, 'hearts')]], {
      drawPile: [card(3, 'spades')],
      turnStartedAt: 0,
    });
    const drawn = drawCard(state, 'p0', 'draw');
    expect(drawn.state.turnStartedAt).toBeGreaterThan(0);
  });

  it('pasa el turno automáticamente después de 30 segundos', () => {
    const state = stateWith(
      [[card(1, 'hearts'), card(9, 'clubs')], [card(2, 'hearts')]],
      {
        drawPile: [card(5, 'diamonds')],
        turnStartedAt: Date.now() - 31_000,
      }
    );
    const passed = autoPass(state, 'p0');
    expect(passed.ok).toBe(true);
    expect(passed.events).toContain('AUTO_PASS');
    expect(passed.state.currentPlayerIndex).toBe(1);
    expect(passed.state.players[0].hand).toHaveLength(2);

    const tooSoon = autoPass({ ...state, turnStartedAt: Date.now() }, 'p0');
    expect(tooSoon.ok).toBe(false);
  });
});
