'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { createClient } from '@supabase/supabase-js';
import { ChinchonBoard } from '@/components/ChinchonBoard';
import { MonoRescueModal } from '@/components/MonoRescueModal';
import { ScoreboardModal } from '@/components/ScoreboardModal';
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

  const [view, setView] = useState<ViewResult | null>(null);
  const [events, setEvents] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<{ card: Card; meld: TableMeld } | null>(null);
  const [scoreOpen, setScoreOpen] = useState(false);

  const token = () =>
    typeof window === 'undefined' ? '' : (localStorage.getItem(`chinchon_token_${code}`) ?? '');

  const refresh = useCallback(async () => {
    if (!code || !token()) return;
    const res = await fetch(`/api/game/state?code=${encodeURIComponent(code)}`, {
      headers: { Authorization: `Bearer ${token()}` },
      cache: 'no-store',
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? 'No se pudo cargar la partida.');
      return;
    }
    setView((await res.json()) as ViewResult);
  }, [code]);

  useEffect(() => {
    void refresh();
    const timer = setInterval(() => void refresh(), 1200);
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
    try {
      const data = await post('/api/game/action', { code, action });
      setEvents(data.events ?? []);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Jugada inválida.');
    }
  };

  const handleTradeOrRescue = (card: Card, meld: TableMeld) => {
    if (card.isMono || !meld.cards.some((c) => c.isMono)) {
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
        <div className="absolute left-1/2 top-2 z-40 -translate-x-1/2 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold shadow-lg">
          {error}
          <button type="button" className="ml-3 underline" onClick={() => setError(null)}>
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
        latestEvents={events}
        onDraw={(source) => void run({ type: 'DRAW', source })}
        onPlay={(submission: MeldSubmission) => void run({ type: 'PLAY_MELDS', submissions: [submission] })}
        onTradeOrRescue={handleTradeOrRescue}
        onDiscard={(card) => void run({ type: 'DISCARD', cardId: card.id })}
        onOpenScoreTable={() => setScoreOpen(true)}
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
    </div>
  );
}
