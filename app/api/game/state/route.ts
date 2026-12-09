import { NextResponse } from 'next/server';
import { tokenFromRequest } from '@/lib/server/auth';
import { getView } from '@/lib/server/room-store';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const code = new URL(req.url).searchParams.get('code')?.toUpperCase() ?? '';
  const view = await getView(code, tokenFromRequest(req));
  if (!view) {
    return NextResponse.json({ error: 'Sala o jugador no encontrado.' }, { status: 401 });
  }
  return NextResponse.json(view, { headers: { 'Cache-Control': 'no-store' } });
}
