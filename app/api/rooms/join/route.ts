import { NextResponse } from 'next/server';
import { joinRoom } from '@/lib/server/room-store';

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { code?: string; name?: string };
    const code = body.code?.trim().toUpperCase();
    const name = body.name?.trim();
    if (!code || !name || name.length > 20) {
      return NextResponse.json({ error: 'Código y nombre son obligatorios.' }, { status: 400 });
    }
    const result = await joinRoom(code, name);
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'No se pudo entrar a la sala.' },
      { status: 409 }
    );
  }
}
