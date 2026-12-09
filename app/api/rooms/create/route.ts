import { NextResponse } from 'next/server';
import { createRoom } from '@/lib/server/room-store';
import type { RoomConfig } from '@/lib/chinchon-engine/types';

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { name?: string; config?: Partial<RoomConfig> };
    const name = body.name?.trim();
    const cardsPerHand = Number(body.config?.cardsPerHand ?? 7);
    const deckCount = Number(body.config?.deckCount ?? 1);

    if (!name || name.length > 20) {
      return NextResponse.json({ error: 'Escribe un nombre de hasta 20 caracteres.' }, { status: 400 });
    }
    if (!Number.isInteger(cardsPerHand) || cardsPerHand < 5 || cardsPerHand > 20) {
      return NextResponse.json({ error: 'Cartas por mano inválidas (5-20).' }, { status: 400 });
    }
    if (deckCount !== 1 && deckCount !== 2) {
      return NextResponse.json({ error: 'Elige 1 o 2 mazos.' }, { status: 400 });
    }

    const result = await createRoom(name, { cardsPerHand, deckCount });
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'No se pudo crear la sala.' },
      { status: 500 }
    );
  }
}
