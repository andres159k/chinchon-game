'use client';

import type { GameView, RoundHistoryEntry } from '@/lib/chinchon-engine/types';

interface ScoreboardModalProps {
  game: GameView;
  forceOpen?: boolean;
  onClose?: () => void;
  onNextRound: () => void;
  onPlayAgain: () => void;
}

export function ScoreboardModal({
  game,
  forceOpen = false,
  onClose,
  onNextRound,
  onPlayAgain,
}: ScoreboardModalProps) {
  const isRoundOver = game.turnPhase === 'round_over';
  const isGameOver = game.turnPhase === 'game_over';
  if (!forceOpen && !isRoundOver && !isGameOver) return null;

  const lastRound: RoundHistoryEntry | undefined = game.history[game.history.length - 1];
  const closerName = game.players.find((player) => player.id === lastRound?.closerId)?.name ?? '—';
  const minTotal = game.players.length
    ? Math.min(...game.players.map((player) => player.totalScore))
    : 0;
  const champions = game.players.filter((player) => player.totalScore === minTotal);
  const roundCount = game.maxRounds || 13;
  const rounds = Array.from({ length: roundCount }, (_, i) => i + 1);
  const scoreFor = (entry: RoundHistoryEntry | undefined, playerId: string): number | null =>
    entry?.scores.find((score) => score.playerId === playerId)?.roundPoints ?? null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Tabla de puntajes"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm"
    >
      <div className="flex max-h-[92dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-emerald-300/20 bg-[#0b3a2b] text-white shadow-2xl">
        <div className="shrink-0 border-b border-white/10 px-5 py-4">
          <h2 className="text-xl font-black text-amber-300 sm:text-2xl">
            {isGameOver ? 'Fin de la partida' : `Ronda ${game.roundNumber} terminada`}
          </h2>

          {isRoundOver && lastRound && (
            <p className="mt-1 text-sm text-emerald-100/80">
              Cerró <strong className="text-white">{closerName}</strong> · puntos de la ronda
            </p>
          )}

          {isRoundOver && lastRound?.isMenos10 && (
            <div className="mt-2 rounded-xl bg-pink-500/90 px-3 py-2 text-center text-sm font-black text-white shadow-lg">
              ¡MENOS 10! {closerName} se restó 10 puntos y cada rival pagó mano completa.
            </div>
          )}

          {isGameOver && (
            <div className="mt-2 rounded-xl bg-amber-400 px-3 py-2 text-center text-sm font-black text-amber-950 shadow-lg">
              🏆 Campeón(es): {champions.map((player) => player.name).join(' y ') || '—'} · menor
              puntaje ({minTotal})
            </div>
          )}
        </div>

        <div className="min-h-0 flex-1 overflow-auto px-3 py-3">
          <table className="w-full min-w-max border-collapse text-center text-sm">
            <thead className="sticky top-0 bg-[#0b3a2b]">
              <tr>
                <th className="px-3 py-2 text-left text-xs uppercase tracking-widest text-emerald-200/70">
                  Ronda
                </th>
                {game.players.map((player) => (
                  <th key={player.id} className="px-3 py-2 text-xs font-bold text-emerald-100">
                    {player.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rounds.map((round) => {
                const entry = game.history.find((item) => item.roundNumber === round);
                return (
                  <tr
                    key={round}
                    className={entry ? 'border-t border-white/5' : 'border-t border-white/5 opacity-40'}
                  >
                    <td className="px-3 py-1.5 text-left font-semibold text-emerald-200/80">
                      {round.toString().padStart(2, '0')}
                    </td>
                    {game.players.map((player) => {
                      const points = scoreFor(entry, player.id);
                      return (
                        <td
                          key={player.id}
                          className={`px-3 py-1.5 font-semibold ${
                            points === null
                              ? 'text-white/25'
                              : points < 0
                                ? 'text-emerald-300'
                                : 'text-rose-200'
                          }`}
                        >
                          {points === null
                            ? '—'
                            : points > 0
                              ? `+${points}`
                              : points}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-amber-300/60 bg-amber-200/10">
                <td className="px-3 py-2 text-left font-black text-amber-200">TOTAL</td>
                {game.players.map((player) => {
                  const winner =
                    game.winnerIds.includes(player.id) ||
                    (isGameOver && player.totalScore === minTotal);
                  return (
                    <td
                      key={player.id}
                      className={`px-3 py-2 text-lg font-black ${
                        winner ? 'text-amber-300' : 'text-white'
                      }`}
                    >
                      {winner && <span title="Campeón">★</span>} {player.totalScore}
                    </td>
                  );
                })}
              </tr>
            </tfoot>
          </table>
        </div>

        <div className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-white/10 px-5 py-3">
          {forceOpen && (
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-white/20 bg-white/10 px-4 py-2 text-sm font-bold text-white transition hover:bg-white/20 active:scale-95"
            >
              Cerrar
            </button>
          )}
          {isGameOver ? (
            <button
              type="button"
              onClick={onPlayAgain}
              className="rounded-xl bg-amber-400 px-4 py-2 text-sm font-black text-amber-950 shadow-lg transition hover:bg-amber-300 active:scale-95"
            >
              Jugar otra partida
            </button>
          ) : (
            <button
              type="button"
              onClick={onNextRound}
              className="rounded-xl bg-emerald-500 px-4 py-2 text-sm font-black text-white shadow-lg transition hover:bg-emerald-400 active:scale-95"
            >
              Repartir ronda {Math.min(game.roundNumber + 1, roundCount)}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
