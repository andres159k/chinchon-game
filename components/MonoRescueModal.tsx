'use client';

import type { Card, MeldCard, Rank, Suit, TableMeld } from '@/lib/chinchon-engine/types';

interface MonoRescueModalProps {
  selectedCard: Card;
  meld: TableMeld;
  onConfirmRescue: (monoCardId: string) => void;
  onConfirmTradeOnly: () => void;
  onCancel: () => void;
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

const rankLabel = (rank?: Rank): string => {
  if (rank === 1) return 'A';
  if (rank === 11) return 'J';
  if (rank === 12) return 'Q';
  if (rank === 13) return 'K';
  return rank ? String(rank) : '?';
};

const describe = (card: Card): string =>
  card.isMono ? 'un MONO' : `${rankLabel(card.rank)}${suitSymbol(card.suit)}`;

export function MonoRescueModal({
  selectedCard,
  meld,
  onConfirmRescue,
  onConfirmTradeOnly,
  onCancel,
}: MonoRescueModalProps) {
  const monos = meld.cards.filter((card): card is MeldCard => card.isMono);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Rescatar mono o comerciar"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-lg overflow-y-auto rounded-2xl border border-amber-300/30 bg-[#0c4030] p-5 text-white shadow-2xl">
        <h2 className="text-xl font-black text-amber-300">¿Rescatar un mono?</h2>
        <p className="mt-1 text-sm text-emerald-100/80">
          Vas a añadir <strong className="text-white">{describe(selectedCard)}</strong> a la bajada
          de <strong className="text-white">{meld.type === 'set' ? 'trío/cuarteto' : 'escalera'}</strong>.
          Si tienes la carta natural que ocupa un mono, puedes recuperarlo limpio para tu mano.
        </p>

        <div className="mt-4 space-y-2">
          {monos.length === 0 && (
            <p className="rounded-xl bg-black/20 p-3 text-sm text-emerald-100/70">
              Esta combinación no tiene monos para rescatar.
            </p>
          )}
          {monos.map((mono, index) => (
            <div
              key={mono.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/25 p-3"
            >
              <div>
                <div className="text-sm font-black">Mono {index + 1}</div>
                <div className="text-xs text-emerald-100/70">
                  {mono.monoAs ? (
                    <>
                      Ocupa lugar de{' '}
                      <strong className="text-amber-200">
                        {rankLabel(mono.monoAs.rank)}
                        {suitSymbol(mono.monoAs.suit)}
                      </strong>
                    </>
                  ) : (
                    'Sin posición asignada'
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onConfirmRescue(mono.id)}
                className="rounded-xl bg-amber-400 px-3 py-2 text-xs font-black text-amber-950 shadow-lg transition hover:bg-amber-300 active:scale-95"
              >
                Rescatar este mono
              </button>
            </div>
          ))}
        </div>

        <div className="mt-5 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onConfirmTradeOnly}
            className="rounded-xl bg-emerald-500 px-4 py-2 text-sm font-bold text-white shadow-lg transition hover:bg-emerald-400 active:scale-95"
          >
            Solo comerciar carta
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-xl border border-white/20 bg-white/10 px-4 py-2 text-sm font-bold text-white transition hover:bg-white/20 active:scale-95"
          >
            Cancelar
          </button>
        </div>
      </div>
    </div>
  );
}
