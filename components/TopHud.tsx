'use client';

import { useEffect, useState } from 'react';
import type { GameView } from '@/lib/chinchon-engine/types';
import { soundEngine } from '@/lib/sound-effects';
import { rankLabel } from '@/lib/chinchon-engine/validation';

interface TopHudProps {
  game: GameView;
  isMyTurn: boolean;
  elapsedMs: number;
  latestEvents?: string[];
  onOpenScoreTable: () => void;
  onOpenSettings: () => void;
}

export function TopHud({
  game,
  isMyTurn,
  elapsedMs,
  latestEvents = [],
  onOpenScoreTable,
  onOpenSettings,
}: TopHudProps) {
  const [muted, setMuted] = useState(soundEngine.muted);

  useEffect(() => {
    for (const ev of latestEvents) {
      soundEngine.playByEvent(ev);
    }
  }, [latestEvents]);

  const toggleMute = () => {
    const next = !muted;
    soundEngine.muted = next;
    setMuted(next);
  };

  const starterName = game.players[game.startingPlayerIndex]?.name ?? 'Jugador';
  const currentName = game.players[game.currentPlayerIndex]?.name ?? 'Jugador';
  const progressPercent = isMyTurn ? Math.min(100, (elapsedMs / 5000) * 100) : 0;
  const isUrgent = isMyTurn && elapsedMs >= 5000;

  return (
    <header className="relative flex flex-col border-b border-emerald-800/80 bg-emerald-950/90 text-xs text-stone-100 select-none">
      {/* Barra de progreso de recordatorio (5s) */}
      {isMyTurn && (
        <div className="absolute top-0 left-0 right-0 h-1 bg-emerald-900 overflow-hidden">
          <div
            className={`h-full transition-all duration-200 ${
              isUrgent ? 'bg-rose-500 animate-pulse' : 'bg-amber-400'
            }`}
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 sm:px-4">
        {/* Info ronda, mano y límite */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <span className="rounded-lg bg-amber-400/20 px-2.5 py-1 font-extrabold text-amber-300">
            Ronda {game.roundNumber}/{game.maxRounds}
          </span>

          <span className="text-emerald-100/90">
            Mano: <strong className="text-white">{starterName}</strong>
          </span>

          <span className="rounded-md bg-amber-400/15 px-2 py-0.5 text-[10px] font-bold text-amber-300">
            Comodín: {rankLabel(game.wildRank)}
          </span>

          <span className="text-emerald-100/90 hidden sm:inline">
            Turno: <strong className={isMyTurn ? 'text-amber-300 font-black' : 'text-white'}>{currentName}</strong>
          </span>

          <span className="text-emerald-200/80 hidden md:inline">
            Límite:{' '}
            <strong className="text-stone-100">{game.roundMeldLimit ?? 'Lo fija el 1.º en bajar'}</strong>
          </span>
        </div>

        {/* Marcador rápido + Botones */}
        <div className="flex items-center gap-2">
          <div className="hidden lg:flex items-center gap-2">
            {game.players.map((p) => (
              <span
                key={p.id}
                className="rounded-md bg-emerald-900/60 px-2 py-0.5 text-[11px] tabular-nums"
              >
                {p.name}: <strong className="text-amber-300">{p.totalScore}</strong>
              </span>
            ))}
          </div>

          <button
            type="button"
            onClick={onOpenScoreTable}
            className="rounded-lg border border-amber-400/50 bg-amber-400/15 px-2.5 py-1 text-xs font-bold text-amber-200 hover:bg-amber-400/25 cursor-pointer"
          >
            Tabla
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            title="Ajustes visuales"
            className="rounded-lg border border-emerald-700 bg-emerald-900/60 px-2 py-1 text-xs text-emerald-200 hover:bg-emerald-800 cursor-pointer"
          >
            ⚙
          </button>

          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? 'Activar sonido' : 'Silenciar sonido'}
            className="rounded-lg border border-emerald-700 bg-emerald-900/60 px-2 py-1 text-xs font-semibold text-emerald-200 hover:bg-emerald-800 cursor-pointer"
          >
            {muted ? '🔇' : '🔊'}
          </button>
        </div>
      </div>

      {/* Banner de aviso de turno */}
      {isMyTurn ? (
        <div
          className={`flex items-center justify-between px-3 py-1 text-center font-extrabold text-[11px] transition-colors ${
            isUrgent ? 'bg-rose-600 text-white animate-pulse' : 'bg-amber-400 text-stone-950'
          }`}
        >
          <span>⭐ ¡ES TU TURNO!</span>
          <span>{isUrgent ? '¡Mueve una carta ya!' : 'Tienes 5 s para actuar'}</span>
        </div>
      ) : (
        <div className="bg-emerald-950/70 px-3 py-0.5 text-center text-[10px] text-emerald-300/80">
          Esperando a {currentName}...
        </div>
      )}
    </header>
  );
}
