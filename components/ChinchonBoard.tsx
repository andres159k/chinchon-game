'use client';

import React, { useEffect, useState } from 'react';
import type { Card, GameView, MeldSubmission, PlayerState, Rank, TableMeld } from '@/lib/chinchon-engine/types';
import type { BoardSettings } from '@/components/GameSettingsModal';
import { TopHud } from './TopHud';
import {
  canTrade,
  describeMeld,
  describeSelection,
  findRescueTargets,
  isWild,
  planMelds,
  rankLabel,
  SUIT_SYMBOL,
} from '@/lib/chinchon-engine/validation';

interface ChinchonBoardProps {
  game: GameView;
  me: PlayerState;
  latestEvents?: string[];
  settings: BoardSettings;
  onDraw: (source: 'draw' | 'burro') => void;
  onPlay: (submissions: MeldSubmission[]) => void;
  onTradeOrRescue: (card: Card, meld: TableMeld) => void;
  onDiscard: (card: Card) => void;
  onOpenScoreTable: () => void;
  onOpenSettings: () => void;
  elapsedMs: number;
}

export function ChinchonBoard({
  game,
  me,
  latestEvents = [],
  settings,
  onDraw,
  onPlay,
  onTradeOrRescue,
  onDiscard,
  onOpenScoreTable,
  onOpenSettings,
  elapsedMs,
}: ChinchonBoardProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [orderedHand, setOrderedHand] = useState<Card[]>(me.hand);
  const [draggedCardId, setDraggedCardId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);

  // Sincronizar orderedHand con me.hand preservando reordenamientos
  useEffect(() => {
    setOrderedHand((prev) => {
      const prevMap = new Map(prev.map((c) => [c.id, c]));
      const currentIds = new Set(me.hand.map((c) => c.id));
      const kept = prev.filter((c) => currentIds.has(c.id));
      const keptIds = new Set(kept.map((c) => c.id));
      const added = me.hand.filter((c) => !keptIds.has(c.id));
      return [...kept, ...added];
    });
  }, [me.hand]);

  const isMyTurn = game.players[game.currentPlayerIndex]?.id === me.id;
  const isDrawPhase = isMyTurn && game.turnPhase === 'draw';
  const isPlayPhase = isMyTurn && game.turnPhase === 'play';
  const selectedCards = orderedHand.filter((c) => selectedIds.includes(c.id));

  const toggleCard = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  // Reordenar por palo o por número
  const sortBySuit = () => {
    const suitsOrder = { hearts: 0, diamonds: 1, clubs: 2, spades: 3 };
    const sorted = [...orderedHand].sort((a, b) => {
      if (a.isMono) return 1;
      if (b.isMono) return -1;
      const sDiff = (suitsOrder[a.suit ?? 'hearts'] ?? 0) - (suitsOrder[b.suit ?? 'hearts'] ?? 0);
      if (sDiff !== 0) return sDiff;
      return (a.rank ?? 0) - (b.rank ?? 0);
    });
    setOrderedHand(sorted);
  };

  const sortByRank = () => {
    const sorted = [...orderedHand].sort((a, b) => {
      if (a.isMono) return 1;
      if (b.isMono) return -1;
      return (a.rank ?? 0) - (b.rank ?? 0);
    });
    setOrderedHand(sorted);
  };

  // Mover carta manualmente a la izquierda o derecha (ideal para móvil / touch)
  const moveCardLeft = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setOrderedHand((prev) => {
      const idx = prev.findIndex((c) => c.id === id);
      if (idx <= 0) return prev;
      const next = [...prev];
      const temp = next[idx - 1];
      next[idx - 1] = next[idx];
      next[idx] = temp;
      return next;
    });
  };

  const moveCardRight = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setOrderedHand((prev) => {
      const idx = prev.findIndex((c) => c.id === id);
      if (idx === -1 || idx >= prev.length - 1) return prev;
      const next = [...prev];
      const temp = next[idx + 1];
      next[idx + 1] = next[idx];
      next[idx] = temp;
      return next;
    });
  };

  // Drag and drop HTML5 (desktop)
  const handleDragStart = (id: string) => {
    setDraggedCardId(id);
  };

  const handleDragOver = (e: React.DragEvent, targetId: string) => {
    e.preventDefault();
    if (!draggedCardId || draggedCardId === targetId) return;
    setOrderedHand((prev) => {
      const fromIdx = prev.findIndex((c) => c.id === draggedCardId);
      const toIdx = prev.findIndex((c) => c.id === targetId);
      if (fromIdx === -1 || toIdx === -1) return prev;
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
  };

  // Touch drag para móviles (Android / iOS)
  const handleTouchMove = (e: React.TouchEvent, cardId: string) => {
    const touch = e.touches[0];
    if (!touch) return;
    const elem = document.elementFromPoint(touch.clientX, touch.clientY);
    const targetCardElem = elem?.closest('[data-card-id]');
    const targetId = targetCardElem?.getAttribute('data-card-id');
    if (targetId && targetId !== cardId) {
      setOrderedHand((prev) => {
        const fromIdx = prev.findIndex((c) => c.id === cardId);
        const toIdx = prev.findIndex((c) => c.id === targetId);
        if (fromIdx === -1 || toIdx === -1) return prev;
        const next = [...prev];
        const [moved] = next.splice(fromIdx, 1);
        next.splice(toIdx, 0, moved);
        return next;
      });
    }
  };

  // Análisis inteligente de la selección
  const plan = planMelds(selectedCards, game.wildRank, game.config.deckCount);
  const selectionValid = plan.submissions.length > 0 && plan.unused.length === 0;
  const selectionDescription = describeSelection(selectedCards, game.wildRank, game.config.deckCount);

  const handleMeldClick = () => {
    if (!selectionValid) return;
    onPlay(plan.submissions);
    setSelectedIds([]);
  };

  // Ayudas visuales contextuales
  const rescueTargets = findRescueTargets(me.hand, game.tableMelds, game.wildRank);
  const rescueCardIds = new Set(rescueTargets.map((t) => t.cardId));
  const rescueMeldIds = new Set(rescueTargets.map((t) => t.meldId));

  const isMenos10Candidate =
    isPlayPhase &&
    game.isFirstTurnOfRound &&
    game.currentPlayerIndex === game.startingPlayerIndex &&
    me.hand.length === game.config.cardsPerHand + 1;

  // Clases según accesibilidad
  const contrastClass = settings.highContrast ? 'bg-black/90 border-amber-400' : '';
  const buttonPad = settings.largeButtons ? 'py-3 px-5 text-sm' : 'py-1.5 px-3 text-xs';

  const cardCount = orderedHand.length;

  const renderHandCard = (card: Card, overlap: boolean, large = false) => {
    const isSelected = selectedIds.includes(card.id);
    const wild = isWild(card, game.wildRank);
    const canRescue = rescueCardIds.has(card.id);
    const size = large ? 'h-28 w-20' : 'h-20 w-12';
    const suitSize = large ? 'text-base' : 'text-sm';
    const labelSize = large ? 'text-[9px]' : 'text-[8px]';

    return (
      <div
        key={card.id}
        data-card-id={card.id}
        draggable
        onDragStart={() => handleDragStart(card.id)}
        onDragOver={(e) => handleDragOver(e, card.id)}
        onTouchMove={(e) => handleTouchMove(e, card.id)}
        onClick={() => toggleCard(card.id)}
        className={`relative flex ${size} shrink-0 flex-col justify-between rounded-xl border-2 p-1 text-left font-black shadow-xl transition-all cursor-pointer ${
          overlap ? (cardCount > 12 ? '-ml-3' : '-ml-2') : ''
        } ${
          wild
            ? 'border-amber-400 bg-gradient-to-b from-amber-100 to-amber-300 text-stone-950 ring-2 ring-amber-400/50'
            : 'border-stone-300 bg-white text-stone-900'
        } ${
          isSelected
            ? 'translate-y-1 ring-2 ring-amber-400 brightness-110'
            : 'hover:-translate-y-0.5 z-10'
        } ${canRescue ? 'ring-2 ring-emerald-300 animate-pulse' : ''}`}
      >
        {isSelected && large && (
          <div className="absolute top-1 right-1 flex gap-0.5 z-40">
            <button
              type="button"
              onClick={(e) => moveCardLeft(card.id, e)}
              className="h-4 w-4 rounded-full bg-amber-400/90 text-stone-950 text-[9px] font-black flex items-center justify-center shadow"
            >
              ◀
            </button>
            <button
              type="button"
              onClick={(e) => moveCardRight(card.id, e)}
              className="h-4 w-4 rounded-full bg-amber-400/90 text-stone-950 text-[9px] font-black flex items-center justify-center shadow"
            >
              ▶
            </button>
          </div>
        )}

        {isSelected && (
          <span className="absolute left-0 top-0 bottom-0 w-1 rounded-l-xl bg-amber-500" />
        )}

        <div className="flex flex-col items-start leading-none pl-0.5 pt-0.5">
          <span
            className={`${large ? 'text-sm' : 'text-xs'} font-black ${
              isSelected ? 'bg-amber-400 text-stone-950 rounded px-0.5' : ''
            }`}
          >
            {card.isMono ? 'M' : rankLabel(card.rank as Rank)}
          </span>
          {card.suit && (
            <span
              className={`${suitSize} font-black ${
                card.suit === 'hearts' || card.suit === 'diamonds'
                  ? 'text-rose-600'
                  : 'text-stone-900'
              }`}
            >
              {SUIT_SYMBOL[card.suit]}
            </span>
          )}
        </div>

        <div className="text-center uppercase tracking-tighter">
          {wild ? (
            <span className={`rounded bg-amber-400 px-0.5 ${labelSize} font-black text-stone-950`}>
              {large ? 'COMODÍN' : '★'}
            </span>
          ) : canRescue ? (
            <span className={`rounded bg-emerald-500 text-white px-0.5 ${labelSize} font-black`}>
              {large ? 'RESCATA' : '↔'}
            </span>
          ) : null}
        </div>

        {large && (
          <div className="flex items-center justify-between text-[9px] leading-none px-0.5">
            <span className="text-stone-500 font-bold">{wild || card.isMono ? '25p' : ''}</span>
            <span>{card.isMono ? 'MONO' : rankLabel(card.rank as Rank)}</span>
          </div>
        )}
      </div>
    );
  };

  const multiRow = cardCount > 8;
  const firstRow = multiRow ? orderedHand.slice(0, Math.ceil(cardCount / 2)) : orderedHand;
  const secondRow = multiRow ? orderedHand.slice(Math.ceil(cardCount / 2)) : [];

  return (
    <div
      className={`flex h-dvh w-full flex-col justify-between overflow-hidden bg-emerald-950 text-stone-100 select-none ${contrastClass}`}
    >
      <TopHud
        game={game}
        isMyTurn={isMyTurn}
        elapsedMs={elapsedMs}
        latestEvents={latestEvents}
        onOpenScoreTable={onOpenScoreTable}
        onOpenSettings={onOpenSettings}
      />

      {/* ZONA RIVALES + CENTRO DE MESA */}
      <main className="relative flex flex-1 flex-col items-center justify-between px-3 py-1 overflow-hidden">
        {/* Rivales */}
        <div className="flex w-full flex-wrap justify-center gap-2 pt-1">
          {game.players
            .filter((p) => p.id !== me.id)
            .map((rival) => (
              <div
                key={rival.id}
                className="rounded-xl border border-emerald-700/60 bg-emerald-900/50 px-3 py-1.5 text-xs text-center shadow-md"
              >
                <div className="font-bold text-white flex items-center justify-center gap-1.5">
                  <span>{rival.name}</span>
                  <span className="text-[10px] text-amber-300 font-normal">({rival.totalScore} pts)</span>
                </div>
                <div className="text-[11px] text-emerald-200/80 mt-0.5">
                  🂠 {rival.handCount} cartas ·{' '}
                  <span className={rival.hasMeldedThisRound ? 'text-amber-300 font-semibold' : ''}>
                    {rival.hasMeldedThisRound ? 'Bajado' : 'Sin bajar'}
                  </span>
                </div>
              </div>
            ))}
        </div>

        {/* Notificación de Oportunidad Menos 10 */}
        {isMenos10Candidate && (
          <div className="rounded-full bg-rose-600/90 border border-rose-300 px-4 py-1 text-center font-extrabold text-white text-xs shadow-lg animate-pulse">
            🔥 ¡OPORTUNIDAD DE MENOS 10! Baja todas tus cartas y bota una al burro
          </div>
        )}

        {/* MAZO Y BURRO */}
        <div className="flex items-center gap-6 my-1">
          {/* Mazo */}
          <div className="flex flex-col items-center">
            <button
              type="button"
              disabled={!isDrawPhase}
              onClick={() => onDraw('draw')}
              className={`flex h-24 w-16 flex-col items-center justify-center rounded-xl border-2 shadow-2xl transition-all cursor-pointer ${
                isDrawPhase
                  ? 'border-amber-300 bg-emerald-800 hover:scale-105 ring-4 ring-amber-400/40 animate-pulse'
                  : 'border-emerald-800 bg-emerald-900/60 opacity-60 cursor-not-allowed'
              }`}
            >
              <span className="text-xl">🂠</span>
              <span className="text-[10px] font-bold text-amber-300 mt-1">MAZO</span>
              <span className="text-xs font-black text-white">{game.drawPileCount}</span>
            </button>
          </div>

          {/* Burro */}
          <div className="flex flex-col items-center">
            <button
              type="button"
              disabled={!isDrawPhase || !game.burroTop}
              onClick={() => onDraw('burro')}
              className={`flex h-24 w-16 flex-col justify-between p-1 rounded-xl border-2 shadow-2xl transition-all cursor-pointer ${
                isDrawPhase && game.burroTop
                  ? 'border-amber-300 bg-white hover:scale-105 ring-4 ring-amber-400/40 animate-pulse'
                  : 'border-stone-400 bg-stone-100 opacity-90'
              } ${
                game.burroTop && isWild(game.burroTop, game.wildRank)
                  ? 'border-amber-400 bg-gradient-to-b from-amber-100 to-amber-300 text-stone-950 font-black'
                  : 'text-stone-900'
              }`}
            >
              {game.burroTop ? (
                <>
                  <div className="flex items-center justify-start text-xs font-black leading-none gap-0.5">
                    <span>
                      {game.burroTop.isMono
                        ? 'MONO'
                        : rankLabel(game.burroTop.rank as Rank)}
                    </span>
                    {game.burroTop.suit && (
                      <span
                        className={`text-sm ${
                          game.burroTop.suit === 'hearts' || game.burroTop.suit === 'diamonds'
                            ? 'text-rose-600'
                            : 'text-stone-900'
                        }`}
                      >
                        {SUIT_SYMBOL[game.burroTop.suit]}
                      </span>
                    )}
                  </div>
                  <div className="text-center text-[10px] uppercase font-bold text-amber-700">
                    {isWild(game.burroTop, game.wildRank) ? 'COMODÍN' : ''}
                  </div>
                  <div className="text-right text-xs font-black leading-none">
                    {game.burroTop.isMono
                      ? '25p'
                      : rankLabel(game.burroTop.rank as Rank)}
                  </div>
                </>
              ) : (
                <div className="flex h-full items-center justify-center text-[11px] text-stone-500 font-bold">
                  Vacío
                </div>
              )}
            </button>
            <span className="mt-1 text-[11px] font-bold text-emerald-300">
              El burro ({game.burroCount})
            </span>
          </div>
        </div>

        {/* BAJADAS EN MESA (Tocables para comerciar o rescatar) */}
        <div className="w-full max-w-2xl px-2">
          <div className="mb-1 flex items-center justify-between text-[11px] text-emerald-200/80">
            <span>Bajadas en mesa ({game.tableMelds.length})</span>
            {selectedCards.length === 1 && me.hasMeldedThisRound && (
              <span className="text-amber-300 font-semibold animate-pulse">
                Toca una bajada para comerciar o rescatar
              </span>
            )}
          </div>
          <div className="flex max-h-32 w-full flex-wrap items-center justify-center gap-2 overflow-y-auto rounded-2xl bg-emerald-900/30 p-2 border border-emerald-800/60">
            {game.tableMelds.length === 0 ? (
              <span className="text-[11px] text-emerald-300/60 italic py-0.5">
                Aún no hay bajadas en la mesa
              </span>
            ) : (
              game.tableMelds.map((meld) => {
                const canTradeHere =
                  selectedCards.length === 1 &&
                  me.hasMeldedThisRound &&
                  canTrade(selectedCards[0], meld, game.wildRank, game.config.deckCount);
                const isRescueMeld = rescueMeldIds.has(meld.id);

                return (
                  <button
                    key={meld.id}
                    type="button"
                    disabled={
                      !isPlayPhase || !me.hasMeldedThisRound || selectedCards.length !== 1
                    }
                    onClick={() => onTradeOrRescue(selectedCards[0], meld)}
                    className={`flex items-center gap-1 rounded-xl p-1.5 shadow-md transition-all cursor-pointer ${
                      canTradeHere
                        ? 'bg-emerald-300 text-stone-950 ring-4 ring-emerald-400 scale-105'
                        : isRescueMeld
                        ? 'bg-amber-200 text-stone-950 ring-4 ring-amber-400'
                        : 'bg-stone-100 text-stone-900 hover:bg-stone-200'
                    }`}
                  >
                    <span className="text-[10px] font-extrabold uppercase mr-1 opacity-70">
                      {meld.type === 'set' ? 'Trío' : 'Esc.'}
                    </span>
                    {meld.cards.map((c) => {
                      const wild = isWild(c, game.wildRank);
                      return (
                        <span
                          key={c.id}
                          className={`rounded px-1 text-xs font-black flex items-center gap-0.5 ${
                            wild
                              ? 'bg-amber-400 text-stone-950 shadow-inner'
                              : 'bg-white/80 text-stone-900'
                          }`}
                        >
                          <span>{c.isMono ? 'MONO' : rankLabel(c.rank as Rank)}</span>
                          {c.suit && (
                            <span
                              className={
                                c.suit === 'hearts' || c.suit === 'diamonds'
                                  ? 'text-rose-600'
                                  : 'text-stone-900'
                              }
                            >
                              {SUIT_SYMBOL[c.suit]}
                            </span>
                          )}
                        </span>
                      );
                    })}
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* REGISTRO DE EVENTOS COMPARTIDO */}
        {game.eventLog.length > 0 && (
          <div className="w-full max-w-xl text-left bg-emerald-950/80 rounded-xl px-2.5 py-1 border border-emerald-800/50 mt-1 overflow-hidden">
            {game.eventLog.slice(-2).map((entry, idx) => (
              <div key={idx} className="text-[10px] text-emerald-200/90 truncate">
                <span className="text-amber-300/80 mr-1.5 font-mono">
                  {new Date(entry.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                </span>
                {entry.text}
              </div>
            ))}
          </div>
        )}
      </main>

      {/* ACCIONES DEL TURNO + BARRA DE HERRAMIENTAS */}
      <section className="border-t border-emerald-800/80 bg-emerald-950/95 px-3 pb-2 pt-1.5 shadow-2xl">
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 min-h-8">
          {/* Ordenar cartas */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={sortBySuit}
              className="rounded-lg bg-emerald-900/80 px-2 py-1 text-[11px] font-bold text-emerald-200 hover:bg-emerald-800 cursor-pointer"
            >
              Por palo
            </button>
            <button
              type="button"
              onClick={sortByRank}
              className="rounded-lg bg-emerald-900/80 px-2 py-1 text-[11px] font-bold text-emerald-200 hover:bg-emerald-800 cursor-pointer"
            >
              Por número
            </button>
            <button
              type="button"
              onClick={() => setExpanded(true)}
              className="rounded-lg bg-amber-400/20 border border-amber-400/50 px-2 py-1 text-[11px] font-bold text-amber-200 hover:bg-amber-400/30 cursor-pointer"
            >
              🔍 Expandir
            </button>
          </div>

          {/* Acciones de juego: Bajar y Botar al burro (única vía para pasar turno) */}
          <div className="flex items-center gap-2">
            {isPlayPhase ? (
              <>
                <button
                  type="button"
                  disabled={!selectionValid}
                  onClick={handleMeldClick}
                  className={`rounded-xl font-extrabold shadow-lg transition cursor-pointer ${buttonPad} ${
                    selectionValid
                      ? 'bg-amber-400 text-stone-950 hover:bg-amber-300 animate-pulse'
                      : 'bg-emerald-900 text-emerald-400/50 cursor-not-allowed'
                  }`}
                >
                  {selectedCards.length >= 3
                    ? `Bajar (${selectionDescription})`
                    : 'Bajar selección'}
                </button>

                <button
                  type="button"
                  disabled={selectedCards.length !== 1}
                  onClick={() => {
                    onDiscard(selectedCards[0]);
                    setSelectedIds([]);
                  }}
                  className={`rounded-xl font-extrabold shadow-lg transition cursor-pointer ${buttonPad} ${
                    selectedCards.length === 1
                      ? 'bg-rose-600 text-white hover:bg-rose-500 ring-2 ring-rose-400'
                      : 'bg-emerald-900 text-emerald-400/50 cursor-not-allowed'
                  }`}
                >
                  {selectedCards.length === 1 ? 'Botar al burro y pasar turno' : 'Botar al burro'}
                </button>
              </>
            ) : isDrawPhase ? (
              <span className="text-xs text-amber-300 font-bold animate-pulse">
                👆 Roba una carta del mazo o del burro
              </span>
            ) : null}
          </div>
        </div>

        {/* MANO DEL JUGADOR: 1 fila (≤8 cartas) o 2 filas (>8) SIN SCROLL HORIZONTAL */}
        <div className="flex w-full flex-col items-center justify-center py-1 px-1 overflow-hidden">
          <div className="flex w-full items-end justify-center">
            {firstRow.map((card, idx) => renderHandCard(card, idx > 0))}
          </div>
          {multiRow && (
            <div className="mt-1 flex w-full items-end justify-center">
              {secondRow.map((card, idx) => renderHandCard(card, idx > 0))}
            </div>
          )}
        </div>
      </section>

      {/* VISTA AMPLIADA DE LA MANO (todas las cartas en varias filas, ideal para móvil) */}
      {expanded && (
        <div className="fixed inset-0 z-40 flex flex-col bg-emerald-950 p-3 text-stone-100">
          <div className="flex items-center justify-between border-b border-emerald-800 pb-2">
            <h2 className="text-sm font-black text-amber-300">
              Tu mano · {cardCount} cartas
            </h2>
            <button
              type="button"
              onClick={() => setExpanded(false)}
              className="rounded-lg bg-emerald-800 px-3 py-1.5 text-xs font-bold text-white"
            >
              ✕ Cerrar
            </button>
          </div>

          <div className="mt-2 flex flex-1 flex-wrap content-start justify-center gap-2 overflow-y-auto pb-2">
            {orderedHand.map((card) => renderHandCard(card, false, true))}
          </div>

          <div className="border-t border-emerald-800 pt-2 text-center text-[11px] text-emerald-300/80">
            Toca una carta para seleccionarla · Arrastra con el dedo para ordenar · Usa ◀ ▶ si lo prefieres
          </div>
        </div>
      )}
    </div>
  );
}
