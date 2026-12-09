import { NextResponse } from 'next/server';
import { tokenFromRequest } from '@/lib/server/auth';
import { startGame } from '@/lib/server/room-store';

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { code?: string };
  const code = body.code?.toUpperCase() ?? '';
  const error = await startGame(code, tokenFromRequest(req));
  if (error) return NextResponse.json({ error }, { status: 409 });
  return NextResponse.json({ ok: true });
}
