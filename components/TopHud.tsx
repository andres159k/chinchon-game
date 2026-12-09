'use client';

import { useEffect, useState } from 'react';
import type { GameView } from '@/lib/chinchon-engine/types';
import { soundEngine } from '@/lib/sound-effects';

interface TopHudProps {
  game: GameView;
  latestEvents?: string[];
  onOpenScoreTable: () => void;
}

export function TopHud({ game, latestEvents = [], onOpenScoreTable }: TopHudProps) {
  const [muted, setMuted] = useState(soundEngine.muted);

  useEffect(() => {
    latestEvents.forEach((event) => soundEngine.playByEvent(event));
  }, [latestEvents]);

  const mano = game.players[game.startingPlayerIndex]?.name ?? '—';
  const turno = game.players[game.currentPlayerIndex]?.name ?? '—';

  function toggleSound() {
    soundEngine.muted = !soundEngine.muted;
    setMuted(soundEngine.muted);
  }

  return (
    <header className="shrink-0 border-b border-white/10 bg-[#062a1e]/90 px-3 py-2 text-white shadow-lg backdrop-blur">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="flex items-center gap-2">
          <span className="rounded-lg bg-emerald-500/20 px-2.5 py-1 text-xs font-black uppercase tracking-widest text-emerald-200">
            Ronda {game.roundNumber}/{game.maxRounds}
          </span>
          <span className="text-xs text-emerald-100/70">
            Mano: <strong className="text-amber-300">{mano}</strong>
          </span>
        </div>

        <div className="hidden text-xs text-emerald-100/70 sm:inline">
          Turno: <strong className="text-white">{turno}</strong>
        </div>

        <div className="rounded-lg bg-black/25 px-2.5 py-1 text-xs text-emerald-100/80">
          Límite de bajadas:{' '}
          <strong className="text-white">{game.roundMeldLimit ?? 'Lo fija el 1.º en bajar'}</strong>
        </div>

        <div className="flex flex-1 flex-wrap items-center justify-end gap-1.5">
          {game.players.map((player) => (
            <span
              key={player.id}
              title={`${player.name}: ${player.roundScore >= 0 ? '+' : ''}${player.roundScore} esta ronda`}
              className="rounded-full border border-white/10 bg-white/5 px-2 py-1 text-[11px] font-semibold"
            >
              <span className={player.isConnected ? 'text-emerald-300' : 'text-slate-400'}>
                {player.isConnected ? '●' : '○'}
              </span>{' '}
              {player.name}{' '}
              <strong className="ml-0.5 text-amber-300">{player.totalScore}</strong>
            </span>
          ))}
        </div>

        <button
          type="button"
          onClick={onOpenScoreTable}
          className="rounded-xl bg-amber-400 px-3 py-1.5 text-xs font-black text-amber-950 shadow-lg transition hover:bg-amber-300 active:scale-95"
        >
          Tabla
        </button>
        <button
          type="button"
          onClick={toggleSound}
          aria-label={muted ? 'Activar sonido' : 'Silenciar sonido'}
          className="rounded-xl border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-white/20 active:scale-95"
        >
          {muted ? '🔇 Audio OFF' : '🔊 Audio ON'}
        </button>
      </div>
    </header>
  );
}
