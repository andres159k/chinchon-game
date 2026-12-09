import { NextResponse } from 'next/server';
import { tokenFromRequest } from '@/lib/server/auth';
import { getLobby } from '@/lib/server/room-store';

export async function GET(req: Request) {
  const code = new URL(req.url).searchParams.get('code')?.toUpperCase() ?? '';
  const lobby = await getLobby(code, tokenFromRequest(req));
  if (!lobby) {
    return NextResponse.json({ error: 'Sala o jugador no encontrado.' }, { status: 401 });
  }
  return NextResponse.json(lobby);
}
