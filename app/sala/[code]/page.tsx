'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useParams, useRouter } from 'next/navigation';

interface LobbyPlayer {
  id: string;
  name: string;
  seat: number;
  isMe: boolean;
}

interface Lobby {
  code: string;
  status: 'waiting' | 'playing' | 'finished';
  config: { cardsPerHand: number; deckCount: 1 | 2 };
  isHost: boolean;
  players: LobbyPlayer[];
}

export default function LobbyPage() {
  const params = useParams<{ code: string }>();
  const code = (params.code ?? '').toUpperCase();
  const router = useRouter();
  const [lobby, setLobby] = useState<Lobby | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [starting, setStarting] = useState(false);
  const [myToken, setMyToken] = useState<string | null>(null);
  const [joinName, setJoinName] = useState('');
  const [joining, setJoining] = useState(false);

  const token = () =>
    typeof window === 'undefined' ? '' : (localStorage.getItem(`chinchon_token_${code}`) ?? '');

  useEffect(() => {
    setMyToken(token());
  }, [code]);

  const refresh = useCallback(async () => {
    if (!code || !token()) return;
    const res = await fetch(`/api/rooms/lobby?code=${encodeURIComponent(code)}`, {
      headers: { Authorization: `Bearer ${token()}` },
      cache: 'no-store',
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? 'No se pudo cargar la sala.');
      return;
    }
    setError(null);
    const data = (await res.json()) as Lobby;
    setLobby(data);
    if (data.status === 'playing') router.replace(`/mesa/${code}`);
  }, [code, router]);

  useEffect(() => {
    void refresh();
    const timer = setInterval(() => void refresh(), 2000);
    return () => clearInterval(timer);
  }, [refresh]);

  const shareLink = `${typeof window !== 'undefined' ? window.location.origin : ''}/sala/${code}`;

  const share = async () => {
    const text = `¡Entra a jugar Chinchón! Código: ${code}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Chinchón Familiar', text, url: shareLink });
        return;
      } catch {
        // Si cancela el menú nativo, copiamos el enlace.
      }
    }
    await navigator.clipboard.writeText(`${text} - ${shareLink}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const join = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!joinName.trim()) {
      setError('Escribe tu nombre para entrar a la sala.');
      return;
    }
    setJoining(true);
    try {
      const res = await fetch('/api/rooms/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, name: joinName.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'No se pudo entrar a la sala.');
      localStorage.setItem(`chinchon_player_${code}`, data.playerId);
      localStorage.setItem(`chinchon_token_${code}`, data.token);
      setMyToken(data.token);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo entrar a la sala.');
    } finally {
      setJoining(false);
    }
  };

  const start = async () => {
    setStarting(true);
    try {
      const res = await fetch('/api/rooms/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` },
        body: JSON.stringify({ code }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'No se pudo iniciar.');
      await refresh();
      router.replace(`/mesa/${code}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo iniciar.');
    } finally {
      setStarting(false);
    }
  };

  return (
    <div className="table-felt flex min-h-dvh w-full items-center justify-center p-4 text-stone-100">
      <div className="w-full max-w-md rounded-3xl border border-emerald-700/70 bg-emerald-900/60 p-6 shadow-2xl backdrop-blur">
        <div className="text-center">
          <span className="rounded-full bg-amber-400/20 px-3 py-1 text-xs font-bold tracking-wide text-amber-300">
            SALA PRIVADA
          </span>
          <h1 className="mt-2 text-2xl font-black tracking-tight">Chinchón Familiar</h1>
          <p className="mt-1 text-xs text-emerald-200/80">
            Comparte el enlace y espera a que lleguen los demás
          </p>
          <div className="mt-4 text-4xl font-black tracking-[0.25em] text-amber-300">{code}</div>
        </div>

        {error && (
          <p className="mt-4 rounded-xl bg-rose-950/80 px-3 py-2 text-xs text-rose-200">{error}</p>
        )}

        {!myToken ? (
          <form onSubmit={join} className="mt-6 space-y-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-emerald-200">
                Tu nombre
              </label>
              <input
                type="text"
                maxLength={20}
                placeholder="Ej. Rosi"
                value={joinName}
                onChange={(e) => setJoinName(e.target.value)}
                className="w-full rounded-xl border border-emerald-700 bg-emerald-950/80 px-3.5 py-2.5 text-sm text-white placeholder-emerald-400/50 focus:border-amber-400 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={joining}
              className="w-full rounded-xl bg-amber-400 py-3 text-sm font-extrabold text-stone-950 disabled:opacity-50"
            >
              {joining ? 'Entrando...' : 'Unirse a esta sala'}
            </button>
            <p className="text-center text-[11px] text-emerald-200/70">
              Escribe tu nombre para tomar asiento en esta mesa privada.
            </p>
          </form>
        ) : lobby ? (
          <>
            <div className="mt-6">
              <h2 className="mb-2 text-xs font-bold uppercase tracking-wide text-emerald-300">
                Jugadores ({lobby.players.length}/4)
              </h2>
              <ul className="space-y-2">
                {lobby.players.map((p) => (
                  <li
                    key={p.id}
                    className="flex items-center justify-between rounded-xl border border-emerald-800 bg-emerald-950/60 px-3 py-2 text-sm"
                  >
                    <span className="font-semibold">
                      {p.name} {p.isMe && <span className="text-amber-300">(tú)</span>}
                    </span>
                    <span className="text-[11px] text-emerald-300/80">
                      {p.seat === 0 ? 'Mano / creador' : `Asiento ${p.seat + 1}`}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <p className="mt-4 text-center text-[11px] text-emerald-200/70">
              {lobby.config.deckCount === 1 ? '1 mazo (54 cartas)' : '2 mazos (108 cartas)'} ·{' '}
              {lobby.config.cardsPerHand} cartas por mano · 13 rondas
            </p>

            <div className="mt-5 flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                onClick={() => void share()}
                className="flex-1 rounded-xl border border-amber-400/60 bg-amber-400/15 px-4 py-2.5 text-xs font-bold text-amber-200"
              >
                {copied ? '¡Enlace copiado!' : 'Compartir enlace'}
              </button>
              {lobby.isHost && (
                <button
                  type="button"
                  disabled={starting || lobby.players.length < 2}
                  onClick={() => void start()}
                  className="flex-1 rounded-xl bg-amber-400 px-4 py-2.5 text-xs font-extrabold text-stone-950 disabled:opacity-40"
                >
                  {starting ? 'Repartiendo...' : 'Iniciar partida'}
                </button>
              )}
            </div>
            {lobby.players.length < 2 && (
              <p className="mt-2 text-center text-[11px] text-emerald-200/70">
                Necesitas al menos 2 jugadores para repartir.
              </p>
            )}
          </>
        ) : (
          <p className="mt-6 text-center text-xs text-emerald-200/70">Cargando la sala...</p>
        )}
      </div>
    </div>
  );
}
