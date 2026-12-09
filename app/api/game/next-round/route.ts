import { NextResponse } from 'next/server';
import { tokenFromRequest } from '@/lib/server/auth';
import { advanceRound } from '@/lib/server/room-store';

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { code?: string };
  const error = await advanceRound(body.code?.toUpperCase() ?? '', tokenFromRequest(req));
  if (error) return NextResponse.json({ error }, { status: 409 });
  return NextResponse.json({ ok: true });
}
