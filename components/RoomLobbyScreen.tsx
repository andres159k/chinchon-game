'use client';

import React, { useEffect, useState } from 'react';

export interface RoomConfig {
  deckCount: 1 | 2;
  cardsPerHand: number;
}

interface RoomLobbyScreenProps {
  initialCode?: string;
  onCreateRoom: (
    playerName: string,
    config: RoomConfig
  ) => Promise<{ code: string; playerId: string; token: string }>;
  onJoinRoom: (
    code: string,
    playerName: string
  ) => Promise<{ code: string; playerId: string; token: string }>;
  onEnterTable: (code: string, playerId: string) => void;
}

const HAND_PRESETS = [7, 13, 15];
const LAST_CONFIG_KEY = 'chinchon_last_config';

export function RoomLobbyScreen({
  initialCode = '',
  onCreateRoom,
  onJoinRoom,
  onEnterTable,
}: RoomLobbyScreenProps) {
  const [mode, setMode] = useState<'create' | 'join'>(
    initialCode ? 'join' : 'create'
  );
  const [playerName, setPlayerName] = useState('');
  const [roomCodeInput, setRoomCodeInput] = useState(initialCode.toUpperCase());
  const [deckCount, setDeckCount] = useState<1 | 2>(1);
  const [cardsPerHand, setCardsPerHand] = useState<number>(7);
  const [createdCode, setCreatedCode] = useState<string | null>(null);
  const [createdPlayerId, setCreatedPlayerId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showRules, setShowRules] = useState(false);

  // Recordar configuración anterior
  useEffect(() => {
    try {
      const raw = localStorage.getItem(LAST_CONFIG_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<RoomConfig>;
        if (parsed.deckCount === 1 || parsed.deckCount === 2) {
          setDeckCount(parsed.deckCount);
        }
        if (parsed.cardsPerHand && parsed.cardsPerHand >= 5 && parsed.cardsPerHand <= 20) {
          setCardsPerHand(parsed.cardsPerHand);
        }
      }
    } catch {
      // Ignorar si error
    }
  }, []);

  const shareUrl =
    typeof window !== 'undefined' && createdCode
      ? `${window.location.origin}/sala/${createdCode}`
      : '';

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!playerName.trim()) {
      setErrorMsg('Escribe tu nombre para la mesa.');
      return;
    }

    try {
      setLoading(true);
      const config = { deckCount, cardsPerHand };
      const res = await onCreateRoom(playerName.trim(), config);
      localStorage.setItem(`chinchon_player_${res.code}`, res.playerId);
      localStorage.setItem(`chinchon_token_${res.code}`, res.token);
      localStorage.setItem(LAST_CONFIG_KEY, JSON.stringify(config));
      setCreatedCode(res.code);
      setCreatedPlayerId(res.playerId);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo crear la sala.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const cleanCode = roomCodeInput.trim().toUpperCase();

    if (!playerName.trim() || cleanCode.length < 4) {
      setErrorMsg('Ingresa tu nombre y un código de sala válido.');
      return;
    }

    try {
      setLoading(true);
      const res = await onJoinRoom(cleanCode, playerName.trim());
      localStorage.setItem(`chinchon_player_${res.code}`, res.playerId);
      localStorage.setItem(`chinchon_token_${res.code}`, res.token);
      onEnterTable(res.code, res.playerId);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo entrar a la sala.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleShare = async () => {
    if (!shareUrl) return;
    const text = `¡Entra a jugar Chinchón! Código: ${createdCode}`;

    if (navigator.share) {
      try {
        await navigator.share({ title: 'Chinchón en familia', text, url: shareUrl });
        return;
      } catch {
        // Fallback al portapapeles
      }
    }

    await navigator.clipboard.writeText(`${text} - ${shareUrl}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div className="flex min-h-dvh w-full items-center justify-center bg-emerald-950 p-4 text-stone-100">
      <div className="w-full max-w-md rounded-3xl border border-emerald-700/70 bg-emerald-900/50 p-6 shadow-2xl backdrop-blur">
        <div className="mb-5 text-center">
          <span className="inline-block rounded-full bg-amber-400/20 px-3 py-1 text-xs font-bold tracking-wide text-amber-300">
            13 RONDAS · COMODINES DE RONDA Y BURRO
          </span>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-white">
            Chinchón Familiar
          </h1>
          <p className="mt-1 text-xs text-emerald-200/80">
            Crea una sala privada o entra con el código de tu familia
          </p>
        </div>

        {/* Selector Crear / Unirse */}
        <div className="mb-5 grid grid-cols-2 rounded-2xl bg-emerald-950/80 p-1 text-xs font-bold">
          <button
            type="button"
            onClick={() => {
              setMode('create');
              setErrorMsg(null);
            }}
            className={`rounded-xl py-2 transition cursor-pointer ${
              mode === 'create'
                ? 'bg-amber-400 text-stone-950'
                : 'text-emerald-200 hover:text-white'
            }`}
          >
            Crear sala
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('join');
              setErrorMsg(null);
            }}
            className={`rounded-xl py-2 transition cursor-pointer ${
              mode === 'join'
                ? 'bg-amber-400 text-stone-950'
                : 'text-emerald-200 hover:text-white'
            }`}
          >
            Unirse con código
          </button>
        </div>

        {createdCode && createdPlayerId && mode === 'create' ? (
          <div className="space-y-4 rounded-2xl border border-amber-400/40 bg-emerald-950/70 p-4 text-center">
            <div className="text-xs text-emerald-200">Sala creada</div>
            <div className="text-3xl font-black tracking-[0.25em] text-amber-300">
              {createdCode}
            </div>
            <p className="break-all rounded-xl bg-black/30 px-3 py-2 text-xs text-stone-300">
              {shareUrl}
            </p>

            <div className="flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                onClick={handleShare}
                className="flex-1 rounded-xl border border-amber-400/60 bg-amber-400/15 px-4 py-2.5 text-xs font-bold text-amber-200 hover:bg-amber-400/25 cursor-pointer"
              >
                {copied ? '¡Enlace copiado!' : 'Compartir enlace'}
              </button>
              <button
                type="button"
                onClick={() => onEnterTable(createdCode, createdPlayerId)}
                className="flex-1 rounded-xl bg-amber-400 px-4 py-2.5 text-xs font-extrabold text-stone-950 hover:bg-amber-300 cursor-pointer"
              >
                Entrar a la mesa
              </button>
            </div>
          </div>
        ) : mode === 'create' ? (
          <form onSubmit={handleCreate} className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-emerald-200">
                Tu nombre
              </label>
              <input
                type="text"
                maxLength={20}
                placeholder="Ej. Andrés"
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
                className="w-full rounded-xl border border-emerald-700 bg-emerald-950/80 px-3.5 py-2.5 text-sm text-white placeholder-emerald-400/50 focus:border-amber-400 focus:outline-none"
              />
            </div>

            {/* 1 o 2 mazos */}
            <div>
              <span className="mb-1.5 block text-xs font-semibold text-emerald-200">
                Cantidad de mazos (54 cartas c/u)
              </span>
              <div className="grid grid-cols-2 gap-2">
                {([1, 2] as const).map((count) => (
                  <button
                    key={count}
                    type="button"
                    onClick={() => setDeckCount(count)}
                    className={`rounded-xl border px-3 py-2 text-xs font-bold transition cursor-pointer ${
                      deckCount === count
                        ? 'border-amber-400 bg-amber-400/20 text-amber-200'
                        : 'border-emerald-800 bg-emerald-950/60 text-emerald-300'
                    }`}
                  >
                    {count === 1 ? '1 mazo (54 cartas)' : '2 mazos (108 cartas)'}
                  </button>
                ))}
              </div>
            </div>

            {/* Cartas por mano */}
            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs font-semibold text-emerald-200">
                <span>Cartas por mano</span>
                <span className="text-amber-300">{cardsPerHand} cartas</span>
              </div>
              <div className="grid grid-cols-4 gap-2">
                {HAND_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setCardsPerHand(preset)}
                    className={`rounded-xl border py-2 text-xs font-bold transition cursor-pointer ${
                      cardsPerHand === preset
                        ? 'border-amber-400 bg-amber-400/20 text-amber-200'
                        : 'border-emerald-800 bg-emerald-950/60 text-emerald-300'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
                <input
                  type="number"
                  min={5}
                  max={20}
                  aria-label="Cantidad personalizada de cartas"
                  placeholder="Otro"
                  value={[7, 13, 15].includes(cardsPerHand) ? '' : cardsPerHand}
                  onChange={(e) => {
                    if (e.target.value === '') return;
                    const val = Number(e.target.value);
                    if (!Number.isNaN(val)) {
                      setCardsPerHand(Math.min(20, Math.max(5, val)));
                    }
                  }}
                  className="rounded-xl border border-emerald-800 bg-emerald-950/60 px-2 py-2 text-center text-xs font-bold text-white focus:border-amber-400 focus:outline-none"
                />
              </div>
            </div>

            {errorMsg && (
              <p className="rounded-xl bg-rose-950/80 px-3 py-2 text-xs text-rose-200">
                {errorMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-amber-400 py-3 text-sm font-extrabold text-stone-950 shadow-lg transition hover:bg-amber-300 disabled:opacity-50 cursor-pointer"
            >
              {loading ? 'Creando sala...' : 'Crear sala privada'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleJoin} className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-emerald-200">
                Tu nombre
              </label>
              <input
                type="text"
                maxLength={20}
                placeholder="Ej. Rosi"
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
                className="w-full rounded-xl border border-emerald-700 bg-emerald-950/80 px-3.5 py-2.5 text-sm text-white placeholder-emerald-400/50 focus:border-amber-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-emerald-200">
                Código de sala
              </label>
              <input
                type="text"
                maxLength={6}
                placeholder="EJ. ABCD"
                value={roomCodeInput}
                onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
                className="w-full rounded-xl border border-emerald-700 bg-emerald-950/80 px-3.5 py-2.5 text-center text-lg font-black tracking-[0.2em] text-amber-300 uppercase placeholder-emerald-400/40 focus:border-amber-400 focus:outline-none"
              />
            </div>

            {errorMsg && (
              <p className="rounded-xl bg-rose-950/80 px-3 py-2 text-xs text-rose-200">
                {errorMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-amber-400 py-3 text-sm font-extrabold text-stone-950 shadow-lg transition hover:bg-amber-300 disabled:opacity-50 cursor-pointer"
            >
              {loading ? 'Entrando...' : 'Unirse a la sala'}
            </button>
          </form>
        )}

        {/* Reglas rápidas colapsables */}
        <div className="mt-5 border-t border-emerald-800/60 pt-3">
          <button
            type="button"
            onClick={() => setShowRules(!showRules)}
            className="flex w-full items-center justify-between text-[11px] font-bold text-emerald-300 hover:text-white cursor-pointer"
          >
            <span>📜 Ver reglas rápidas</span>
            <span>{showRules ? '▲' : '▼'}</span>
          </button>
          {showRules && (
            <ul className="mt-2 space-y-1 text-[11px] text-emerald-200/80 bg-emerald-950/60 p-3 rounded-xl border border-emerald-800">
              <li>• <strong>13 rondas</strong>: gana quien acumule menor puntaje.</li>
              <li>• <strong>Comodín de ronda</strong>: el rango de la ronda es comodín (A en ronda 1, 2 en ronda 2...).</li>
              <li>• <strong>Puntuación</strong>: los monos y la carta de la ronda valen <strong>25 puntos</strong> si quedan en la mano.</li>
              <li>• <strong>Comerciar y rescate</strong>: solo puedes comerciar o rescatar comodines tras haberte bajado.</li>
              <li>• <strong>Menos 10</strong>: solo en el primer turno del mano, si bajas todo y te quedas en 0.</li>
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
