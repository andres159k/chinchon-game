'use client';

import { useEffect, useState } from 'react';
import type {
  Card,
  GameView,
  MeldCard,
  MeldSubmission,
  MeldType,
  PlayerState,
  Rank,
  Suit,
  TableMeld,
} from '@/lib/chinchon-engine/types';
import { RANKS, SUITS } from '@/lib/chinchon-engine/validation';
import { TopHud } from './TopHud';

interface ChinchonBoardProps {
  game: GameView;
  me: PlayerState;
  latestEvents?: string[];
  onDraw: (source: 'draw' | 'burro') => void;
  onPlay: (submission: MeldSubmission) => void;
  onTradeOrRescue: (card: Card, meld: TableMeld) => void;
  onDiscard: (card: Card) => void;
  onOpenScoreTable: () => void;
}

const suitSymbol = (suit?: Suit): string => {
  switch (suit) {
    case 'hearts':
      return '♥';
    case 'diamonds':
      return '♦';
    case 'clubs':
      return '♣';
    case 'spades':
      return '♠';
    default:
      return '';
  }
};

const suitColor = (suit?: Suit): string =>
  suit === 'hearts' || suit === 'diamonds' ? 'text-red-600' : 'text-slate-900';

/** Solo ayuda visual: el objeto Card original nunca se modifica. */
const rankLabel = (rank?: Rank): string => {
  if (rank === 1) return 'A';
  if (rank === 11) return 'J';
  if (rank === 12) return 'Q';
  if (rank === 13) return 'K';
  return rank ? String(rank) : '?';
};

const cardLabel = (card: Card): string =>
  card.isMono ? 'MONO' : `${rankLabel(card.rank)}${suitSymbol(card.suit)}`;

interface PlayingCardProps {
  card: Card | MeldCard;
  selected?: boolean;
  compact?: boolean;
  onClick?: () => void;
  disabled?: boolean;
}

function PlayingCard({ card, selected = false, compact = false, onClick, disabled }: PlayingCardProps) {
  const size = compact ? 'h-16 w-11' : 'h-24 w-16 sm:h-28 sm:w-20';
  const assigned = card.isMono && 'monoAs' in card ? card.monoAs : undefined;

  const face = card.isMono ? (
    <div className="relative flex h-full w-full flex-col items-center justify-center rounded-lg bg-gradient-to-br from-amber-50 via-yellow-200 to-amber-400 text-amber-900 shadow-lg ring-1 ring-black/10">
      <span className={compact ? 'text-base leading-none' : 'text-2xl leading-none'}>★</span>
      <span className="text-[8px] font-black tracking-widest">MONO</span>
      {assigned && (
        <span className="absolute bottom-0.5 rounded bg-amber-900/80 px-1 text-[8px] font-bold leading-tight text-white">
          {rankLabel(assigned.rank)}
          {suitSymbol(assigned.suit)}
        </span>
      )}
    </div>
  ) : (
    <div
      className={`flex h-full w-full flex-col items-center justify-center rounded-lg bg-white shadow-lg ring-1 ring-black/10 ${suitColor(card.suit)}`}
    >
      <span className={`${compact ? 'text-sm' : 'text-lg'} font-black leading-none`}>
        {rankLabel(card.rank)}
      </span>
      <span className={`${compact ? 'text-base' : 'text-xl'} leading-none`}>
        {suitSymbol(card.suit)}
      </span>
    </div>
  );

  if (!onClick) {
    return <div className={`${size} shrink-0 ${selected ? '-translate-y-2' : ''}`}>{face}</div>;
  }

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={selected}
      aria-label={cardLabel(card)}
      className={`${size} shrink-0 rounded-lg transition-all duration-150 active:scale-95 disabled:cursor-not-allowed disabled:opacity-60 ${
        selected
          ? 'z-10 -translate-y-3 scale-105 shadow-2xl ring-4 ring-yellow-300'
          : 'hover:-translate-y-1 hover:shadow-xl'
      }`}
    >
      {face}
    </button>
  );
}

export function ChinchonBoard({
  game,
  me,
  latestEvents = [],
  onDraw,
  onPlay,
  onTradeOrRescue,
  onDiscard,
  onOpenScoreTable,
}: ChinchonBoardProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [pendingType, setPendingType] = useState<MeldType | null>(null);
  const [declaredRank, setDeclaredRank] = useState<Rank>(7);
  const [declaredSuit, setDeclaredSuit] = useState<Suit>('hearts');
  const [declaredStartRank, setDeclaredStartRank] = useState<Rank>(1);
  const [notice, setNotice] = useState<string | null>(null);

  // Si la mano cambia (descartes, bajadas), quita selecciones que ya no existen.
  useEffect(() => {
    setSelectedIds((prev) => {
      const valid = prev.filter((id) => me.hand.some((card) => card.id === id));
      return valid.length === prev.length ? prev : valid;
    });
  }, [me.hand]);

  const isMyTurn = game.players[game.currentPlayerIndex]?.id === me.id;
  const canDraw = isMyTurn && game.turnPhase === 'draw';
  const canPlay = isMyTurn && game.turnPhase === 'play';
  const isMano = game.players[game.startingPlayerIndex]?.id === me.id;
  const menos10Chance =
    game.isFirstTurnOfRound && isMano && (game.turnPhase === 'draw' || game.turnPhase === 'play');
  const canTrade = canPlay && me.hasMeldedThisRound;
  const meldLimitReached =
    game.roundMeldLimit !== null && me.meldsUsedThisTurn >= game.roundMeldLimit;

  const selectedCards: MeldCard[] = selectedIds
    .map((id) => me.hand.find((card) => card.id === id))
    .filter((card): card is Card => Boolean(card))
    .map((card) => ({ ...card }));
  const allSelectedMonos = selectedCards.length > 0 && selectedCards.every((card) => card.isMono);

  const rivals = game.players.filter((player) => player.id !== me.id);
  const ownerName = (ownerId: string): string =>
    game.players.find((player) => player.id === ownerId)?.name ?? 'Jugador';

  const actionButton =
    'rounded-xl px-3 py-2 text-xs font-black shadow-lg transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-40';

  function toggleCard(card: Card) {
    setNotice(null);
    setPendingType(null);
    setSelectedIds((prev) =>
      prev.includes(card.id) ? prev.filter((id) => id !== card.id) : [...prev, card.id]
    );
  }

  function submitMeld(type: MeldType) {
    if (!canPlay) {
      setNotice('Espera a que sea tu turno de jugar.');
      return;
    }
    if (selectedCards.length < 3) {
      setNotice('Selecciona al menos 3 cartas para bajar.');
      return;
    }
    if (type === 'set' && selectedCards.length > 4) {
      setNotice('Un trío o cuarteto admite 3 o 4 cartas.');
      return;
    }
    if (meldLimitReached) {
      setNotice(`Ya alcanzaste el límite de ${game.roundMeldLimit} bajadas.`);
      return;
    }

    const submission: MeldSubmission = { type, cards: selectedCards };
    if (allSelectedMonos) {
      if (type === 'set') submission.declaredRank = declaredRank;
      if (type === 'run') {
        submission.declaredSuit = declaredSuit;
        submission.declaredStartRank = declaredStartRank;
      }
    }

    onPlay(submission);
    setSelectedIds([]);
    setPendingType(null);
    setNotice(null);
  }

  function handleMeldButton(type: MeldType) {
    if (selectedCards.length < 3) {
      setNotice('Selecciona al menos 3 cartas para bajar.');
      return;
    }
    if (type === 'set' && selectedCards.length > 4) {
      setNotice('Un trío o cuarteto admite 3 o 4 cartas.');
      return;
    }
    if (allSelectedMonos) {
      setPendingType(type);
      return;
    }
    submitMeld(type);
  }

  function handleDiscard() {
    if (!canPlay) {
      setNotice('Primero roba una carta en tu turno.');
      return;
    }
    if (selectedIds.length !== 1) {
      setNotice('Selecciona exactamente 1 carta para botar al burro.');
      return;
    }
    const card = me.hand.find((item) => item.id === selectedIds[0]);
    if (!card) return;
    onDiscard(card);
    setSelectedIds([]);
    setNotice(null);
  }

  function handleMeldTap(meld: TableMeld) {
    if (!canTrade) {
      setNotice('Necesitas bajarte en esta ronda para poder comerciar.');
      return;
    }
    if (selectedIds.length !== 1) {
      setNotice('Selecciona 1 carta de tu mano para comerciar o rescatar.');
      return;
    }
    const card = me.hand.find((item) => item.id === selectedIds[0]);
    if (!card) return;
    onTradeOrRescue(card, meld);
    setSelectedIds([]);
    setNotice(null);
  }

  return (
    <main className="flex h-dvh w-full flex-col overflow-hidden bg-[radial-gradient(circle_at_50%_35%,#14643f_0%,#072e20_78%)] text-white">
      <TopHud game={game} latestEvents={latestEvents} onOpenScoreTable={onOpenScoreTable} />

      <div className="flex min-h-0 flex-1 flex-col">
        {/* Rivales */}
        <div className="flex shrink-0 gap-2 overflow-x-auto border-b border-white/10 px-3 py-2">
          {rivals.length === 0 && (
            <span className="text-xs text-emerald-100/60">Esperando a más jugadores…</span>
          )}
          {rivals.map((player, index) => {
            const active = game.players[game.currentPlayerIndex]?.id === player.id;
            return (
              <div
                key={player.id}
                className={`min-w-[130px] rounded-xl border px-2.5 py-1.5 text-[11px] shadow-lg ${
                  active
                    ? 'border-amber-300 bg-amber-300/15 ring-2 ring-amber-300/50'
                    : 'border-white/10 bg-black/25'
                }`}
              >
                <div className="flex items-center justify-between gap-2 font-bold">
                  <span className="truncate">{player.name}</span>
                  <span className="text-amber-300">{player.totalScore} pts</span>
                </div>
                <div className="mt-0.5 flex items-center justify-between gap-2 text-emerald-100/70">
                  <span title="Cartas en mano">🂠 {player.handCount}</span>
                  <span
                    className={
                      player.hasMeldedThisRound ? 'text-emerald-300' : 'text-rose-300'
                    }
                  >
                    {player.hasMeldedThisRound ? 'Puede comerciar' : 'Sin bajarse'}
                  </span>
                </div>
                <div className="text-[9px] text-emerald-100/40">
                  {player.isConnected ? 'En línea' : 'Desconectado'} · puesto {index + 2}
                </div>
              </div>
            );
          })}
        </div>

        {/* Aviso de menos 10 */}
        {menos10Chance && (
          <div className="shrink-0 px-3 pt-2 text-center">
            <span className="inline-block animate-pulse rounded-full bg-rose-500 px-4 py-1 text-xs font-black tracking-wide text-white shadow-lg">
              ¡Oportunidad de MENOS 10! Eres el mano: baja todas tus cartas y quédate en 0.
            </span>
          </div>
        )}

        {/* Centro de la mesa */}
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 px-3 py-2 md:flex-row md:items-start">
          <div className="flex shrink-0 items-start gap-3">
            <div className="flex flex-col items-center gap-1">
              <button
                type="button"
                disabled={!canDraw}
                onClick={() => canDraw && onDraw('draw')}
                aria-label="Robar del mazo"
                className="relative h-24 w-16 sm:h-28 sm:w-20 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <span className="absolute inset-0 translate-x-1.5 translate-y-1.5 rounded-lg bg-white/20 shadow" />
                <span className="absolute inset-0 translate-x-0.5 translate-y-0.5 rounded-lg bg-white/30 shadow" />
                <span className="relative flex h-full w-full items-center justify-center rounded-lg border border-emerald-200/40 bg-gradient-to-br from-emerald-700 to-emerald-950 text-2xl shadow-xl transition active:scale-95">
                  ✦
                </span>
              </button>
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-100/70">
                Mazo · {game.drawPileCount}
              </span>
            </div>

            <div className="flex flex-col items-center gap-1">
              <button
                type="button"
                disabled={!canDraw}
                onClick={() => canDraw && onDraw('burro')}
                aria-label="Robar del burro"
                className="disabled:cursor-not-allowed disabled:opacity-50"
              >
                {game.burroTop ? (
                  <PlayingCard card={game.burroTop} compact />
                ) : (
                  <span className="flex h-16 w-11 items-center justify-center rounded-lg border border-dashed border-white/30 text-xs text-white/50">
                    —
                  </span>
                )}
              </button>
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-100/70">
                Burro · {game.burroCount}
              </span>
            </div>
          </div>

          <div className="flex min-h-0 w-full flex-1 flex-wrap content-start items-start justify-center gap-3 overflow-y-auto rounded-2xl border border-white/10 bg-black/15 p-2">
            {game.tableMelds.length === 0 && (
              <span className="py-6 text-sm text-emerald-100/50">
                Aún no hay bajadas en la mesa.
              </span>
            )}
            {game.tableMelds.map((meld) => (
              <button
                key={meld.id}
                type="button"
                onClick={() => handleMeldTap(meld)}
                disabled={!canTrade || selectedIds.length !== 1}
                title="Selecciona 1 carta de tu mano para comerciar o rescatar un mono"
                className={`rounded-xl border p-2 text-left shadow-lg transition active:scale-95 ${
                  canTrade && selectedIds.length === 1
                    ? 'border-amber-300/70 bg-amber-200/10 hover:bg-amber-200/20'
                    : 'border-white/10 bg-black/20'
                } disabled:cursor-not-allowed disabled:opacity-70`}
              >
                <div className="mb-1.5 flex items-center justify-between gap-3 text-[10px] font-bold uppercase tracking-wide text-emerald-100/70">
                  <span>{meld.type === 'set' ? 'Trío / cuarteto' : 'Escalera'}</span>
                  <span className="truncate normal-case tracking-normal">{ownerName(meld.ownerId)}</span>
                </div>
                <div className="flex flex-wrap gap-1">
                  {meld.cards.map((card) => (
                    <PlayingCard key={card.id} card={card} compact />
                  ))}
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Mi mano y acciones */}
        <div className="shrink-0 border-t border-white/10 bg-black/30 px-3 pb-2 pt-2 shadow-2xl">
          <div className="mb-2 flex min-h-[6rem] flex-wrap items-end gap-1.5">
            {me.hand.length === 0 && (
              <span className="py-6 text-sm text-emerald-100/60">Sin cartas en mano.</span>
            )}
            {me.hand.map((card) => (
              <PlayingCard
                key={card.id}
                card={card}
                selected={selectedIds.includes(card.id)}
                onClick={() => toggleCard(card)}
              />
            ))}
          </div>

          {pendingType && (
            <div className="mb-2 flex flex-wrap items-center gap-2 rounded-xl border border-amber-300/40 bg-amber-200/10 p-2 text-xs">
              <strong className="text-amber-200">Declaración de monos</strong>
              {pendingType === 'set' ? (
                <label className="flex items-center gap-1">
                  Número
                  <select
                    value={declaredRank}
                    onChange={(event) => setDeclaredRank(Number(event.target.value) as Rank)}
                    className="rounded-lg bg-emerald-950 px-2 py-1 text-white"
                  >
                    {RANKS.map((rank) => (
                      <option key={rank} value={rank}>
                        {rankLabel(rank)}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <>
                  <label className="flex items-center gap-1">
                    Palo
                    <select
                      value={declaredSuit}
                      onChange={(event) => setDeclaredSuit(event.target.value as Suit)}
                      className="rounded-lg bg-emerald-950 px-2 py-1 text-white"
                    >
                      {SUITS.map((suit) => (
                        <option key={suit} value={suit}>
                          {suitSymbol(suit)}
                          {suit === 'hearts'
                            ? ' corazones'
                            : suit === 'diamonds'
                              ? ' diamantes'
                              : suit === 'clubs'
                                ? ' tréboles'
                                : ' picas'}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex items-center gap-1">
                    Empieza en
                    <select
                      value={declaredStartRank}
                      onChange={(event) => setDeclaredStartRank(Number(event.target.value) as Rank)}
                      className="rounded-lg bg-emerald-950 px-2 py-1 text-white"
                    >
                      {RANKS.map((rank) => (
                        <option key={rank} value={rank}>
                          {rankLabel(rank)}
                        </option>
                      ))}
                    </select>
                  </label>
                </>
              )}
              <button
                type="button"
                onClick={() => submitMeld(pendingType)}
                className={`${actionButton} bg-amber-400 text-amber-950 hover:bg-amber-300`}
              >
                Confirmar bajada
              </button>
              <button
                type="button"
                onClick={() => setPendingType(null)}
                className={`${actionButton} bg-white/10 text-white hover:bg-white/20`}
              >
                Cancelar
              </button>
            </div>
          )}

          {notice && (
            <p role="status" className="mb-2 text-xs font-semibold text-amber-200">
              {notice}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-auto text-[11px] text-emerald-100/70">
              {selectedIds.length > 0
                ? `${selectedIds.length} carta(s) seleccionada(s): ${selectedCards.map(cardLabel).join(' ')}`
                : canDraw
                  ? 'Tu turno: roba del mazo o del burro.'
                  : canPlay
                    ? 'Tu turno: baja, comercia y bota al burro.'
                    : `Turno de ${game.players[game.currentPlayerIndex]?.name ?? '—'}.`}
            </span>
            <button
              type="button"
              disabled={!canPlay || selectedCards.length < 3 || meldLimitReached}
              onClick={() => handleMeldButton('set')}
              className={`${actionButton} bg-sky-500 text-white hover:bg-sky-400`}
            >
              Bajar trío/cuarteto
            </button>
            <button
              type="button"
              disabled={!canPlay || selectedCards.length < 3 || meldLimitReached}
              onClick={() => handleMeldButton('run')}
              className={`${actionButton} bg-indigo-500 text-white hover:bg-indigo-400`}
            >
              Bajar escalera
            </button>
            <button
              type="button"
              disabled={!canPlay || selectedIds.length !== 1}
              onClick={handleDiscard}
              className={`${actionButton} bg-rose-500 text-white hover:bg-rose-400`}
            >
              Botar al burro
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}
