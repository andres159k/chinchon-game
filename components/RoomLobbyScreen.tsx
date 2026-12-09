'use client';

import { useState } from 'react';

interface RoomResult {
  code: string;
  playerId: string;
  token: string;
}

interface RoomLobbyScreenProps {
  initialCode?: string;
  onCreateRoom: (
    name: string,
    config: { deckCount: 1 | 2; cardsPerHand: number }
  ) => Promise<RoomResult>;
  onJoinRoom: (code: string, name: string) => Promise<RoomResult>;
  onEnterTable: (code: string, playerId: string) => void;
}

const HAND_PRESETS = [7, 13, 15];

export function RoomLobbyScreen({
  initialCode = '',
  onCreateRoom,
  onJoinRoom,
  onEnterTable,
}: RoomLobbyScreenProps) {
  const [mode, setMode] = useState<'create' | 'join'>(initialCode ? 'join' : 'create');
  const [name, setName] = useState('');
  const [code, setCode] = useState(initialCode.toUpperCase());
  const [deckCount, setDeckCount] = useState<1 | 2>(1);
  const [cardsPerHand, setCardsPerHand] = useState(7);
  const [created, setCreated] = useState<RoomResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [shared, setShared] = useState(false);

  function persistSession(result: RoomResult) {
    localStorage.setItem(`chinchon_player_${result.code}`, result.playerId);
    localStorage.setItem(`chinchon_token_${result.code}`, result.token);
  }

  async function handleCreate() {
    const playerName = name.trim();
    if (!playerName) {
      setError('Escribe tu nombre para crear la sala.');
      return;
    }
    const hand = Math.min(20, Math.max(5, Math.round(cardsPerHand) || 7));
    setLoading(true);
    setError('');
    try {
      const result = await onCreateRoom(playerName, { deckCount, cardsPerHand: hand });
      // Guardamos la sesión apenas llega la respuesta, antes de mostrar el código.
      persistSession(result);
      setCreated(result);
      setCardsPerHand(hand);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo crear la sala. Intenta de nuevo.');
    } finally {
      setLoading(false);
    }
  }

  async function handleJoin() {
    const roomCode = code.trim().toUpperCase();
    const playerName = name.trim();
    if (!playerName) {
      setError('Escribe tu nombre para entrar a la sala.');
      return;
    }
    if (!roomCode) {
      setError('Escribe el código de la sala.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const result = await onJoinRoom(roomCode, playerName);
      persistSession(result);
      onEnterTable(result.code, result.playerId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo entrar a la sala. Revisa el código.');
    } finally {
      setLoading(false);
    }
  }

  async function handleShare() {
    if (!created) return;
    const url = `${window.location.origin}/sala/${created.code}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Chinchón Familiar', text: 'Únete a mi sala', url });
        return;
      }
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        setShared(true);
        return;
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      // Si navigator.share falla, intentamos el portapapeles como respaldo.
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(url);
          setShared(true);
          return;
        }
      } catch {
        // Caemos al respaldo con textarea.
      }
    }
    const helper = document.createElement('textarea');
    helper.value = url;
    helper.style.position = 'fixed';
    helper.style.opacity = '0';
    document.body.appendChild(helper);
    helper.select();
    document.execCommand('copy');
    document.body.removeChild(helper);
    setShared(true);
  }

  const inputClass =
    'w-full rounded-xl border border-white/15 bg-black/30 px-3 py-2.5 text-white placeholder-white/40 outline-none transition focus:border-amber-300 focus:ring-2 focus:ring-amber-300/30';
  const buttonClass =
    'rounded-xl px-4 py-2.5 text-sm font-black shadow-lg transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-50';

  return (
    <main className="flex h-dvh w-full items-center justify-center overflow-hidden bg-[radial-gradient(circle_at_50%_25%,#14643f_0%,#06291d_75%)] p-3 text-white">
      <div className="max-h-[94dvh] w-full max-w-lg overflow-y-auto rounded-3xl border border-white/15 bg-black/30 p-6 shadow-2xl backdrop-blur">
        <div className="text-center">
          <div className="mb-2 text-3xl">🃏</div>
          <h1 className="text-3xl font-black tracking-tight text-amber-300">Chinchón Familiar</h1>
          <p className="mt-1 text-sm text-emerald-100/70">
            Tapete verde, monos y menos 10 con la familia.
          </p>
        </div>

        {created ? (
          <div className="mt-6 text-center">
            <p className="text-sm text-emerald-100/80">Tu sala está lista. Comparte el código:</p>
            <div className="my-4 select-all rounded-2xl border border-amber-300/40 bg-amber-200/10 px-3 py-4 text-5xl font-black tracking-[0.3em] text-amber-200 shadow-inner">
              {created.code}
            </div>
            <p className="break-all text-sm text-emerald-100/70">
              Enlace: <span className="font-mono text-white">/sala/{created.code}</span>
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={handleShare}
                className={`${buttonClass} bg-white/10 text-white hover:bg-white/20`}
              >
                {shared ? '✓ Enlace copiado' : 'Compartir enlace'}
              </button>
              <button
                type="button"
                onClick={() => onEnterTable(created.code, created.playerId)}
                className={`${buttonClass} bg-amber-400 text-amber-950 hover:bg-amber-300`}
              >
                Entrar a la mesa
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="mt-6 grid grid-cols-2 gap-2 rounded-xl bg-black/30 p-1">
              {(['create', 'join'] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => {
                    setMode(option);
                    setError('');
                  }}
                  className={`rounded-lg py-2 text-sm font-black transition ${
                    mode === option
                      ? 'bg-amber-400 text-amber-950 shadow'
                      : 'text-emerald-100/70 hover:bg-white/10'
                  }`}
                >
                  {option === 'create' ? 'Crear sala' : 'Unirse'}
                </button>
              ))}
            </div>

            <div className="mt-5 space-y-4">
              <label className="block">
                <span className="mb-1 block text-xs font-bold uppercase tracking-wider text-emerald-200/80">
                  Tu nombre
                </span>
                <input
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Cómo te verán los demás"
                  maxLength={24}
                  className={inputClass}
                />
              </label>

              {mode === 'join' ? (
                <label className="block">
                  <span className="mb-1 block text-xs font-bold uppercase tracking-wider text-emerald-200/80">
                    Código de la sala
                  </span>
                  <input
                    value={code}
                    onChange={(event) => setCode(event.target.value.toUpperCase())}
                    placeholder="ABC123"
                    maxLength={12}
                    className={`${inputClass} text-center text-2xl font-black tracking-[0.25em]`}
                  />
                </label>
              ) : (
                <>
                  <div>
                    <span className="mb-1 block text-xs font-bold uppercase tracking-wider text-emerald-200/80">
                      Mazos
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      {([1, 2] as const).map((count) => (
                        <button
                          key={count}
                          type="button"
                          onClick={() => setDeckCount(count)}
                          className={`rounded-xl border px-3 py-2 text-sm font-bold transition ${
                            deckCount === count
                              ? 'border-amber-300 bg-amber-300/20 text-amber-200'
                              : 'border-white/15 bg-black/20 text-emerald-100/70 hover:bg-white/10'
                          }`}
                        >
                          {count} mazo{count === 2 ? 's' : ''} · {count === 1 ? '54' : '108'} cartas
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <span className="mb-1 block text-xs font-bold uppercase tracking-wider text-emerald-200/80">
                      Cartas por mano
                    </span>
                    <div className="mb-2 flex flex-wrap gap-2">
                      {HAND_PRESETS.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setCardsPerHand(preset)}
                          className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                            cardsPerHand === preset
                              ? 'bg-emerald-400 text-emerald-950'
                              : 'bg-white/10 text-white hover:bg-white/20'
                          }`}
                        >
                          {preset} cartas
                        </button>
                      ))}
                    </div>
                    <input
                      type="number"
                      min={5}
                      max={20}
                      value={cardsPerHand}
                      onChange={(event) => setCardsPerHand(Number(event.target.value))}
                      className={inputClass}
                      aria-label="Número personalizado de cartas por mano (5 a 20)"
                    />
                    <p className="mt-1 text-[11px] text-emerald-100/50">Personalizado: entre 5 y 20.</p>
                  </div>
                </>
              )}

              {error && (
                <p role="alert" className="rounded-xl bg-rose-500/20 p-3 text-sm font-semibold text-rose-200">
                  {error}
                </p>
              )}

              <button
                type="button"
                disabled={loading}
                onClick={mode === 'create' ? handleCreate : handleJoin}
                className={`${buttonClass} w-full bg-amber-400 text-amber-950 hover:bg-amber-300`}
              >
                {loading
                  ? mode === 'create'
                    ? 'Creando sala…'
                    : 'Entrando…'
                  : mode === 'create'
                    ? 'Crear sala'
                    : 'Entrar a la sala'}
              </button>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
