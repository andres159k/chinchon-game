'use client';

import { useRouter } from 'next/navigation';
import { RoomLobbyScreen } from '@/components/RoomLobbyScreen';
import type { RoomConfig } from '@/lib/chinchon-engine/types';

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? 'No se pudo completar la acción.');
  return data as T;
}

export default function HomePage() {
  const router = useRouter();

  return (
    <RoomLobbyScreen
      onCreateRoom={(name: string, config: RoomConfig) =>
        postJson('/api/rooms/create', { name, config })
      }
      onJoinRoom={(code: string, name: string) =>
        postJson('/api/rooms/join', { code, name })
      }
      onEnterTable={(code: string) => router.push(`/sala/${code}`)}
    />
  );
}
