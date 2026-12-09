import { describe, expect, it } from 'vitest';
import {
  applyAction,
  applyRoundEnd,
  createInitialState,
  dealRound,
  discardCard,
  drawCard,
  playMelds,
  rescueMonoFromMeld,
  startNextRound,
  toPublicView,
  tradeCardToMeld,
} from './engine';
import type { Card, GameState, MeldCard, Rank, Suit } from './types';
import { getCardPoints, validateRun, validateSet } from './validation';

const card = (rank: Rank, suit: Suit, suffix = ''): Card => ({
  id: `${suit}-${rank}${suffix}`,
  isMono: false,
  rank,
  suit,
});
const mono = (id = 'mono-1'): Card => ({ id, isMono: true });
const meldCard = (c: Card, rank: Rank, suit?: Suit): MeldCard => ({
  ...c,
  monoAs: { rank, suit },
});

function stateWith(hands: Card[][], opts: Partial<GameState> = {}): GameState {
  const players = hands.map((_, i) => ({ id: `p${i}`, name: `Jugador ${i + 1}` }));
  const base = createInitialState('TEST', { cardsPerHand: hands[0].length, deckCount: 1 }, players);
  return {
    ...base,
    players: base.players.map((p, i) => ({ ...p, hand: hands[i] })),
    ...opts,
  };
}

describe('puntuación y validación', () => {
  it('puntúa A=1, 2-10 facial, J/Q/K=10 y mono=25', () => {
    expect(getCardPoints(card(1, 'hearts'))).toBe(1);
    expect(getCardPoints(card(7, 'clubs'))).toBe(7);
    expect(getCardPoints(card(12, 'diamonds'))).toBe(10);
    expect(getCardPoints(mono())).toBe(25);
  });

  it('valida tríos/cuartetos con monos y rechaza palos repetidos con 1 mazo', () => {
    expect(validateSet([card(5, 'hearts'), card(5, 'clubs'), mono()]).valid).toBe(true);
    expect(validateSet([card(5, 'hearts'), card(5, 'hearts'), mono()]).valid).toBe(false);
    expect(
      validateSet([card(5, 'hearts'), card(5, 'hearts'), mono()], 2).valid
    ).toBe(true);
    expect(validateSet([mono(), mono(), mono('m2'), mono('m3')]).valid).toBe(true);
    expect(validateSet([card(5, 'hearts'), card(4, 'clubs'), mono()]).valid).toBe(false);
  });

  it('acepta escaleras circulares Q-K-A-2 y rechaza saltos sin monos', () => {
    expect(
      validateRun([
        card(12, 'clubs'),
        card(13, 'clubs'),
        card(1, 'clubs'),
        card(2, 'clubs'),
      ]).valid
    ).toBe(true);
    expect(
      validateRun([card(8, 'clubs'), mono(), card(10, 'clubs')]).valid
    ).toBe(true);
    expect(
      validateRun([card(8, 'clubs'), card(11, 'clubs'), mono()]).valid
    ).toBe(false);
    expect(validateRun([card(3, 'clubs'), card(4, 'hearts'), mono()]).valid).toBe(false);
    expect(
      validateRun(
        Array.from({ length: 14 }, (_, i) => card(((i % 13) + 1) as Rank, 'clubs', String(i)))
      ).valid
    ).toBe(false);
  });

  it('con 2 mazos admite duplicados en tríos pero no en escaleras', () => {
    const duplicatedSet = [card(5, 'clubs', 'a'), card(5, 'clubs', 'b'), card(5, 'hearts')];
    expect(validateSet(duplicatedSet, 1).valid).toBe(false);
    expect(validateSet(duplicatedSet, 2).valid).toBe(true);

    const duplicatedRun = [
      card(5, 'clubs', 'a'),
      card(5, 'clubs', 'b'),
      card(6, 'clubs'),
      card(7, 'clubs'),
    ];
    expect(validateRun(duplicatedRun, 1).valid).toBe(false);
    expect(validateRun(duplicatedRun, 2).valid).toBe(false);
  });

  it('exige declaración cuando una combinación se baja solo con monos', () => {
    const state = stateWith([[mono(), mono('m2'), mono('m3')]], {
      drawPile: [card(9, 'spades')],
    });
    const afterDraw = drawCard(state, 'p0', 'draw');
    expect(afterDraw.ok).toBe(true);

    const result = playMelds(afterDraw.state, 'p0', [
      { type: 'set', cards: [mono(), mono('m2'), mono('m3')] },
    ]);
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/declara el número/i);

    const declared = playMelds(afterDraw.state, 'p0', [
      { type: 'set', cards: [mono(), mono('m2'), mono('m3')], declaredRank: 5 },
    ]);
    expect(declared.ok).toBe(true);
    expect(declared.state.tableMelds[0].cards.every((c) => c.monoAs?.rank === 5)).toBe(true);

    const run = playMelds(afterDraw.state, 'p0', [
      {
        type: 'run',
        cards: [mono(), mono('m2'), mono('m3')],
        declaredSuit: 'clubs',
        declaredStartRank: 11,
      },
    ]);
    expect(run.ok).toBe(true);
    expect(run.state.tableMelds[0].cards.map((c) => c.monoAs?.rank)).toEqual([11, 12, 13]);
  });
});

describe('flujo de turno', () => {
  it('roba del mazo o del burro y recicla el burro cuando el mazo se agota', () => {
    const base = stateWith([[card(1, 'hearts')]], {
      drawPile: [card(9, 'clubs')],
      burroPile: [card(2, 'clubs')],
    });
    const fromDeck = drawCard(base, 'p0', 'draw');
    expect(fromDeck.ok).toBe(true);
    expect(fromDeck.state.players[0].hand).toHaveLength(2);
    expect(fromDeck.events).toContain('DRAW_MAZO');

    const recycle = stateWith([[card(1, 'hearts')]], {
      burroPile: [card(2, 'clubs'), card(3, 'clubs'), card(4, 'clubs')],
    });
    const after = drawCard(recycle, 'p0', 'draw');
    expect(after.ok).toBe(true);
    expect(after.state.burroPile).toHaveLength(1);
    expect(after.state.drawPile).toHaveLength(1);
    expect(after.state.players[0].hand[1].rank).not.toBe(4);
  });

  it('avanza al siguiente jugador al descartar', () => {
    const base = stateWith([[card(1, 'hearts'), card(2, 'hearts')], [card(3, 'clubs')]], {
      turnPhase: 'play',
    });
    const after = discardCard(base, 'p0', 'p0-card');
    expect(after.ok).toBe(false); // id inexistente
    const real = discardCard(base, 'p0', base.players[0].hand[0].id);
    expect(real.ok).toBe(true);
    expect(real.state.currentPlayerIndex).toBe(1);
    expect(real.state.turnPhase).toBe('draw');
  });
});

describe('menos 10 y cierre de ronda', () => {
  it('aplica menos 10 al mano que baja las 7 cartas en su primer turno', () => {
    const hand = [
      card(3, 'hearts'),
      card(4, 'hearts'),
      card(5, 'hearts'),
      card(6, 'hearts'),
      card(7, 'clubs'),
      card(7, 'diamonds'),
      card(7, 'spades'),
    ];
    const state = stateWith(
      [
        hand,
        [card(10, 'hearts'), mono('mA')],
        [card(2, 'spades'), card(4, 'diamonds')],
      ],
      { drawPile: [card(9, 'clubs')] }
    );

    const drawn = drawCard(state, 'p0', 'draw');
    const played = playMelds(drawn.state, 'p0', [
      { type: 'run', cards: hand.slice(0, 4) },
      { type: 'set', cards: hand.slice(4) },
    ]);
    expect(played.ok).toBe(true);
    expect(played.state.roundMeldLimit).toBe(2);

    const closed = discardCard(played.state, 'p0', 'clubs-9');
    expect(closed.ok).toBe(true);
    expect(closed.events).toContain('MENOS_10');
    expect(closed.state.players[0].totalScore).toBe(-10);
    expect(closed.state.players[1].totalScore).toBe(35);
    expect(closed.state.players[2].totalScore).toBe(6);
    expect(closed.state.history[0].isMenos10).toBe(true);
    expect(closed.state.turnPhase).toBe('round_over');
  });

  it('cierre normal: el que cierra suma 0 y los rivales suman sus cartas sueltas', () => {
    const hand = [card(2, 'hearts'), card(3, 'hearts'), card(4, 'hearts'), card(9, 'clubs')];
    const state = stateWith([hand, [mono()]], {
      drawPile: [card(8, 'spades')],
    });
    // jugador 0 hace trío con 3 cartas y bota la cuarta; al no haber bajado las 4, no es menos 10
    const drawn = drawCard(state, 'p0', 'draw');
    const played = playMelds(drawn.state, 'p0', [
      { type: 'run', cards: [card(2, 'hearts'), card(3, 'hearts'), card(4, 'hearts')] },
    ]);
    const firstDiscard = discardCard(played.state, 'p0', 'spades-8');
    expect(firstDiscard.ok).toBe(true);
    const backToMe = {
      ...firstDiscard.state,
      currentPlayerIndex: 0,
      turnPhase: 'play' as const,
    };
    const closed = discardCard(backToMe, 'p0', 'clubs-9');
    expect(closed.events).toContain('ROUND_CLOSED');
    expect(closed.state.players[0].totalScore).toBe(0);
    expect(closed.state.players[1].totalScore).toBe(25);
  });

  it('zanja la partida en la ronda 13 con el menor puntaje', () => {
    const state = stateWith([[card(1, 'hearts')], [card(2, 'hearts')], [card(3, 'hearts')]], {
      roundNumber: 13,
      turnPhase: 'play',
    });
    state.players[0].totalScore = 30;
    state.players[1].totalScore = 9;
    state.players[2].totalScore = 8;
    const closed = discardCard(state, 'p0', state.players[0].hand[0].id);
    expect(closed.state.turnPhase).toBe('game_over');
    expect(closed.state.winnerIds).toEqual(['p1', 'p2']);
  });

  it('reparte la ronda siguiente rotando el mano', () => {
    const state = stateWith([[card(1, 'hearts')], [card(2, 'hearts')]], {
      turnPhase: 'round_over',
      roundNumber: 2,
      startingPlayerIndex: 0,
    });
    const next = startNextRound(state);
    expect(next.ok).toBe(true);
    expect(next.state.roundNumber).toBe(3);
    expect(next.state.startingPlayerIndex).toBe(1);
    expect(next.state.currentPlayerIndex).toBe(1);
    expect(next.state.roundMeldLimit).toBeNull();
    expect(next.state.players.every((p) => !p.hasMeldedThisRound)).toBe(true);
  });

  it('rechaza un reparto cuando no hay cartas suficientes', () => {
    const state = stateWith([[], [], [], []], {
      config: { cardsPerHand: 15, deckCount: 1 },
    });
    const dealt = dealRound(state, 1, 0);
    expect(dealt.ok).toBe(false);
    expect(dealt.error).toMatch(/2 mazos/);
  });
});

describe('límite de bajadas, comercio y rescate', () => {
  it('la primera bajada fija el límite de la ronda', () => {
    const first = stateWith([
      [card(3, 'hearts'), card(4, 'hearts'), card(5, 'hearts')],
      [
        card(7, 'clubs'),
        card(7, 'diamonds'),
        card(7, 'spades'),
        card(2, 'clubs'),
        card(3, 'clubs'),
        card(4, 'clubs'),
      ],
    ]);
    const playing = { ...first, turnPhase: 'play' as const };
    const melded = playMelds(playing, 'p0', [
      { type: 'run', cards: first.players[0].hand },
    ]);
    expect(melded.state.roundMeldLimit).toBe(1);

    const otherTurn = {
      ...melded.state,
      currentPlayerIndex: 1,
      turnPhase: 'play' as const,
      players: melded.state.players.map((p, i) =>
        i === 1 ? { ...p, hand: first.players[1].hand } : p
      ),
    };
    const tooMany = playMelds(otherTurn, 'p1', [
      { type: 'set', cards: [card(7, 'clubs'), card(7, 'diamonds'), card(7, 'spades')] },
      { type: 'run', cards: [card(2, 'clubs'), card(3, 'clubs'), card(4, 'clubs')] },
    ]);
    expect(tooMany.ok).toBe(false);
    expect(tooMany.error).toMatch(/límite/);
  });

  it('no se puede comerciar sin haberse bajado, y se puede tras bajarse', () => {
    const table: MeldCard[] = [
      card(7, 'clubs'),
      card(7, 'diamonds'),
      meldCard(mono('mA'), 7),
    ];
    const state = stateWith([[card(7, 'spades'), card(2, 'hearts')]], {
      turnPhase: 'play',
      tableMelds: [{ id: 'm1', type: 'set', ownerId: 'p1', cards: table }],
    });

    expect(tradeCardToMeld(state, 'p0', 'spades-7', 'm1').ok).toBe(false);

    const bajado = structuredClone(state);
    bajado.players[0].hasMeldedThisRound = true;
    const traded = tradeCardToMeld(bajado, 'p0', 'spades-7', 'm1');
    expect(traded.ok).toBe(true);
    expect(traded.state.players[0].hand).toHaveLength(1);
    expect(traded.state.tableMelds[0].cards).toHaveLength(4);
    expect(traded.events).toContain('CARD_TRADED');
  });

  it('rescata un mono y permite reutilizarlo en el mismo turno', () => {
    const sevenClubs = card(7, 'clubs');
    const monoInTable = mono('mA');
    const table: MeldCard[] = [
      card(7, 'diamonds'),
      card(7, 'spades'),
      meldCard(monoInTable, 7),
    ];
    const otherMeld: MeldCard[] = [
      card(9, 'hearts'),
      card(9, 'clubs'),
      card(9, 'diamonds'),
    ];
    const state = stateWith([[sevenClubs, card(5, 'spades')]], {
      turnPhase: 'play',
      tableMelds: [
        { id: 'm1', type: 'set', ownerId: 'p1', cards: table },
        { id: 'm2', type: 'set', ownerId: 'p1', cards: otherMeld },
      ],
    });
    state.players[0].hasMeldedThisRound = true;

    const matched = rescueMonoFromMeld(state, 'p0', sevenClubs.id, 'm1', 'mA');
    expect(matched.ok).toBe(true); // el 7 coincide con el mono

    const rescued = rescueMonoFromMeld(state, 'p0', sevenClubs.id, 'm1', 'mA');
    expect(rescued.ok).toBe(true);
    expect(rescued.events).toContain('MONO_RESCUED');
    expect(rescued.state.players[0].hand[0]).toEqual({ id: 'mA', isMono: true });
    expect(rescued.state.tableMelds[0].cards.some((c) => c.id === sevenClubs.id)).toBe(true);

    const reused = tradeCardToMeld(rescued.state, 'p0', 'mA', 'm2');
    expect(reused.ok).toBe(true);
    expect(reused.state.tableMelds[1].cards).toHaveLength(4);
    expect(reused.state.players[0].hand).toHaveLength(1);
  });

  it('rechaza rescatar un mono con una carta de otro número', () => {
    const table: MeldCard[] = [
      card(7, 'clubs'),
      card(7, 'diamonds'),
      meldCard(mono('mA'), 7),
    ];
    const state = stateWith([[card(8, 'spades')]], {
      turnPhase: 'play',
      tableMelds: [{ id: 'm1', type: 'set', ownerId: 'p1', cards: table }],
    });
    state.players[0].hasMeldedThisRound = true;
    const result = rescueMonoFromMeld(state, 'p0', 'spades-8', 'm1', 'mA');
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/representando el 7/);
  });

  it('permite cerrar la ronda con la mano vacía mediante CLOSE', () => {
    const state = stateWith([[], [card(4, 'hearts')]], {
      turnPhase: 'play',
      roundNumber: 3,
      config: { cardsPerHand: 7, deckCount: 1 },
    });
    state.players[0].hasMeldedThisRound = true;
    state.players[0].cardsMeldedThisRound = state.config.cardsPerHand;
    const result = applyAction(state, 'p0', { type: 'CLOSE' });
    expect(result.ok).toBe(true);
    expect(result.events).toContain('MENOS_10');
    expect(result.state.turnPhase).toBe('round_over');
  });

  it('despacha acciones por tipo sin mutar el estado original', () => {
    const state = stateWith([[card(1, 'hearts'), card(2, 'hearts')]], {
      drawPile: [card(3, 'clubs')],
    });
    const snapshot = structuredClone(state);
    const result = applyAction(state, 'p0', { type: 'DRAW', source: 'draw' });
    expect(result.ok).toBe(true);
    expect(state).toEqual(snapshot);
  });
});

describe('vista pública', () => {
  it('no expone el mazo cerrado ni las manos ajenas', () => {
    const state = stateWith([[card(1, 'hearts')], [card(2, 'hearts')]], {
      drawPile: [card(3, 'clubs')],
    });
    const view = toPublicView(state, 'p0');
    expect(view).not.toBeNull();
    expect(view!.game.drawPileCount).toBe(1);
    expect(view!.game).not.toHaveProperty('drawPile');
    expect(view!.game.players[1]).not.toHaveProperty('hand');
    expect(view!.me.hand).toHaveLength(1);
  });

  it('aplica puntos de ronda acumulados antes del resumen', () => {
    const state = stateWith([[card(1, 'hearts')], [card(2, 'hearts')]]);
    applyRoundEnd(state, 'p0', false);
    expect(state.players[1].totalScore).toBe(2);
    expect(state.history).toHaveLength(1);
  });
});
