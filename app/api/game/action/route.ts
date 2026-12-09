import { NextResponse } from 'next/server';
import { tokenFromRequest } from '@/lib/server/auth';
import { applyGameAction } from '@/lib/server/room-store';
import type { IncomingAction } from '@/lib/chinchon-engine/types';

const VALID_TYPES = new Set([
  'DRAW',
  'PLAY_MELDS',
  'TRADE_CARD',
  'RESCUE_MONO',
  'DISCARD',
  'CLOSE',
  'AUTO_PASS',
]);

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { code?: string; action?: IncomingAction };
    const code = body.code?.toUpperCase() ?? '';
    if (!body.action || !VALID_TYPES.has(body.action.type)) {
      return NextResponse.json({ error: 'Acción no reconocida.' }, { status: 400 });
    }
    const result = await applyGameAction(code, tokenFromRequest(req), body.action);
    if (result.error) return NextResponse.json({ error: result.error }, { status: 409 });
    return NextResponse.json({ ok: true, events: result.events });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Error interno.' },
      { status: 500 }
    );
  }
}
