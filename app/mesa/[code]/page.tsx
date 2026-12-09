'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { createClient } from '@supabase/supabase-js';
import { ChinchonBoard } from '@/components/ChinchonBoard';
import {
  GameSettingsModal,
  DEFAULT_SETTINGS,
  loadSettings,
  type BoardSettings,
} from '@/components/GameSettingsModal';
import { MonoRescueModal } from '@/components/MonoRescueModal';
import { ScoreboardModal } from '@/components/ScoreboardModal';
import { soundEngine } from '@/lib/sound-effects';
import { isWild } from '@/lib/chinchon-engine/engine';
import type {
  Card,
  IncomingAction,
  MeldSubmission,
  TableMeld,
  ViewResult,
} from '@/lib/chinchon-engine/types';

let broadcastClient: ReturnType<typeof createClient> | null = null;

function getBroadcastClient(url: string, publishableKey: string) {
  if (!broadcastClient) {
    broadcastClient = createClient(url, publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
  }
  return broadcastClient;
}

export default function MesaPage() {
  const params = useParams<{ code: string }>();
  const code = (params.code ?? '').toUpperCase();
  const router = useRouter();

  const [view, setView] = useState<ViewResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sessionExpired, setSessionExpired] = useState(false);
  const [pending, setPending] = useState<{ card: Card; meld: TableMeld } | null>(null);
  const [scoreOpen, setScoreOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settings, setSettings] = useState<BoardSettings>(DEFAULT_SETTINGS);
  const [elapsedMs, setElapsedMs] = useState(0);

  const clockOffset = useRef(0);
  const lastEventAt = useRef(0);
  const hasLoaded = useRef(false);
  const lastTurnKey = useRef('');
  const lastReminder = useRef(0);

  useEffect(() => {
    setSettings(loadSettings());
  }, []);

  const token = () =>
    typeof window === 'undefined' ? '' : (localStorage.getItem(`chinchon_token_${code}`) ?? '');

  const refresh = useCallback(async () => {
    if (!code || !token()) {
      setSessionExpired(true);
      return;
    }
    const res = await fetch(`/api/game/state?code=${encodeURIComponent(code)}`, {
      headers: { Authorization: `Bearer ${token()}` },
      cache: 'no-store',
    });
    if (res.status === 401) {
      setSessionExpired(true);
      return;
    }
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? 'No se pudo cargar la partida.');
      return;
    }
    const next = (await res.json()) as ViewResult;
    clockOffset.current = next.game.serverNow - Date.now();
    setSessionExpired(false);

    if (hasLoaded.current && next.game.lastEventAt > lastEventAt.current) {
      for (const event of next.game.recentEvents) soundEngine.playByEvent(event);
    }
    lastEventAt.current = next.game.lastEventAt;
    hasLoaded.current = true;
    setView(next);
  }, [code]);

  useEffect(() => {
    void refresh();
    const timer = setInterval(() => void refresh(), 1500);
    return () => clearInterval(timer);
  }, [refresh]);

  useEffect(() => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !anon || !code) return;
    const supabase = getBroadcastClient(url, anon);
    const channel = supabase
      .channel(`room:${code}`)
      .on('broadcast', { event: 'game_updated' }, () => void refresh())
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [code, refresh]);

  useEffect(() => {
    if (!view) return;
    const myTurn = view.game.players[view.game.currentPlayerIndex]?.id === view.me.id;
    const active = myTurn && (view.game.turnPhase === 'draw' || view.game.turnPhase === 'play');
    const key = `${view.game.roundNumber}-${view.game.currentPlayerIndex}-${view.game.turnStartedAt}`;

    if (key !== lastTurnKey.current) {
      lastTurnKey.current = key;
      lastReminder.current = 0;
      if (active) {
        soundEngine.playYourTurn();
        if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
          navigator.vibrate([40, 60, 40]);
        }
      }
    }

    const tick = () => {
      if (!active) {
        setElapsedMs(0);
        return;
      }
      const elapsed = Math.max(0, Date.now() - (view.game.turnStartedAt - clockOffset.current));
      setElapsedMs(elapsed);
      if (elapsed > 5000 && elapsed - lastReminder.current >= 5000) {
        lastReminder.current = elapsed;
        soundEngine.playReminder();
        if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
          navigator.vibrate(30);
        }
      }
    };
    tick();
    const timer = setInterval(tick, 250);
    return () => clearInterval(timer);
  }, [view]);

  const post = async (url: string, body: unknown) => {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error ?? 'No se pudo ejecutar la jugada.');
    return data as { ok?: boolean; events?: string[] };
  };

  const run = async (action: IncomingAction) => {
    setError(null);
    lastReminder.current = 0;
    try {
      const data = await post('/api/game/action', { code, action });
      for (const event of data.events ?? []) soundEngine.playByEvent(event);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Jugada inválida.');
    }
  };

  const handleTradeOrRescue = (card: Card, meld: TableMeld) => {
    const wildRank = view?.game.wildRank;
    if (isWild(card, wildRank) || !meld.cards.some((c) => isWild(c, wildRank))) {
      void run({ type: 'TRADE_CARD', cardId: card.id, targetMeldId: meld.id });
      return;
    }
    setPending({ card, meld });
  };

  const resolveRescue = (monoCardId: string | null) => {
    if (!pending) return;
    const action: IncomingAction = monoCardId
      ? {
          type: 'RESCUE_MONO',
          naturalCardId: pending.card.id,
          targetMeldId: pending.meld.id,
          monoCardId,
        }
      : { type: 'TRADE_CARD', cardId: pending.card.id, targetMeldId: pending.meld.id };
    setPending(null);
    void run(action);
  };

  if (sessionExpired) {
    return (
      <div className="table-felt flex min-h-dvh items-center justify-center p-4 text-stone-100">
        <div className="w-full max-w-sm rounded-3xl border border-amber-400/40 bg-emerald-900/70 p-6 text-center shadow-2xl">
          <div className="text-3xl">🃏</div>
          <h1 className="mt-2 text-xl font-black">Tu sesión terminó</h1>
          <p className="mt-2 text-xs text-emerald-200/80">
            Vuelve a escribir tu nombre para recuperar tu asiento y tus cartas.
          </p>
          <button
            type="button"
            onClick={() => {
              localStorage.removeItem(`chinchon_token_${code}`);
              localStorage.removeItem(`chinchon_player_${code}`);
              router.push(`/sala/${code}`);
            }}
            className="mt-5 w-full rounded-xl bg-amber-400 py-3 text-sm font-extrabold text-stone-950"
          >
            Volver a unirme
          </button>
        </div>
      </div>
    );
  }

  if (!view) {
    return (
      <div className="table-felt flex min-h-dvh items-center justify-center text-sm text-emerald-200">
        Cargando la mesa...
      </div>
    );
  }

  return (
    <div className="table-felt relative flex h-dvh w-full flex-col overflow-hidden text-stone-100">
      {error && (
        <div className="absolute left-1/2 top-2 z-40 flex max-w-[92vw] -translate-x-1/2 items-center gap-2 rounded-xl bg-rose-700 px-4 py-2 text-xs font-semibold shadow-lg">
          <span>⚠️ {error}</span>
          <button type="button" className="underline" onClick={() => setError(null)}>
            cerrar
          </button>
        </div>
      )}

      {view.me.hand.length === 0 &&
        view.game.turnPhase === 'play' &&
        view.game.players[view.game.currentPlayerIndex]?.id === view.me.id && (
          <button
            type="button"
            onClick={() => void run({ type: 'CLOSE' })}
            className="absolute bottom-32 left-1/2 z-30 -translate-x-1/2 rounded-xl bg-amber-400 px-5 py-2 text-xs font-extrabold text-stone-950 shadow-xl"
          >
            Cerrar ronda
          </button>
        )}

      <ChinchonBoard
        game={view.game}
        me={view.me}
        latestEvents={view.game.recentEvents}
        settings={settings}
        onDraw={(source) => void run({ type: 'DRAW', source })}
        onPlay={(submissions: MeldSubmission[]) => void run({ type: 'PLAY_MELDS', submissions })}
        onTradeOrRescue={handleTradeOrRescue}
        onDiscard={(card) => void run({ type: 'DISCARD', cardId: card.id })}
        onOpenScoreTable={() => setScoreOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        elapsedMs={elapsedMs}
        onAutoPass={() => void run({ type: 'AUTO_PASS' })}
      />

      {pending && (
        <MonoRescueModal
          selectedCard={pending.card}
          meld={pending.meld}
          onConfirmRescue={resolveRescue}
          onConfirmTradeOnly={() => resolveRescue(null)}
          onCancel={() => setPending(null)}
        />
      )}

      <ScoreboardModal
        game={view.game}
        forceOpen={scoreOpen}
        onClose={() => setScoreOpen(false)}
        onNextRound={async () => {
          try {
            await post('/api/game/next-round', { code });
            setScoreOpen(false);
            await refresh();
          } catch (err) {
            setError(err instanceof Error ? err.message : 'No se pudo repartir.');
          }
        }}
        onPlayAgain={async () => {
          try {
            await post('/api/game/play-again', { code });
            setScoreOpen(false);
            await refresh();
          } catch (err) {
            setError(err instanceof Error ? err.message : 'No se pudo reiniciar.');
          }
        }}
      />

      <GameSettingsModal
        open={settingsOpen}
        settings={settings}
        onChange={setSettings}
        onClose={() => setSettingsOpen(false)}
      />
    </div>
  );
}
