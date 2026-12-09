import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  applyAction,
  createInitialState,
  dealRound,
  startNextRound,
  toPublicView,
} from '@/lib/chinchon-engine/engine';
import type {
  GameState,
  IncomingAction,
  RoomConfig,
  ViewResult,
} from '@/lib/chinchon-engine/types';

export type RoomStatus = 'waiting' | 'playing' | 'finished';

interface RoomRow {
  code: string;
  config: RoomConfig;
  status: RoomStatus;
  host_token: string;
}

interface PlayerRow {
  id: string;
  room_code: string;
  name: string;
  seat: number;
  token: string;
}

interface MemoryStore {
  rooms: Map<string, RoomRow>;
  players: Map<string, PlayerRow[]>;
  states: Map<string, GameState>;
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
export const usingSupabase = Boolean(url && serviceKey);

const supabase: SupabaseClient | null =
  url && serviceKey
    ? createClient(url, serviceKey, { auth: { persistSession: false } })
    : null;

const globalStore = globalThis as typeof globalThis & { __chinchonStore?: MemoryStore };
const memory: MemoryStore = (globalStore.__chinchonStore ??= {
  rooms: new Map(),
  players: new Map(),
  states: new Map(),
});

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

function generateCode(): string {
  return Array.from(
    { length: 4 },
    () => CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)]
  ).join('');
}

function newToken(): string {
  return crypto.randomUUID().replace(/-/g, '') + crypto.randomUUID().replace(/-/g, '').slice(0, 8);
}

function json(value: unknown) {
  return JSON.parse(JSON.stringify(value));
}

async function saveRoom(room: RoomRow): Promise<void> {
  if (!supabase) {
    memory.rooms.set(room.code, room);
    return;
  }
  const { error } = await supabase.from('rooms').upsert(json(room));
  if (error) throw new Error(`No se pudo guardar la sala: ${error.message}`);
}

async function savePlayers(roomCode: string, players: PlayerRow[]): Promise<void> {
  if (!supabase) {
    memory.players.set(roomCode, players);
    return;
  }
  const { error } = await supabase.from('players').upsert(json(players));
  if (error) throw new Error(`No se pudo guardar los jugadores: ${error.message}`);
}

async function saveState(state: GameState): Promise<void> {
  if (!supabase) {
    memory.states.set(state.roomCode, state);
    return;
  }
  const { error } = await supabase
    .from('room_states')
    .upsert({ room_code: state.roomCode, state: json(state) });
  if (error) throw new Error(`No se pudo guardar la partida: ${error.message}`);
}

async function getRoomRow(code: string): Promise<RoomRow | null> {
  if (!supabase) return memory.rooms.get(code) ?? null;
  const { data, error } = await supabase
    .from('rooms')
    .select('code, config, status, host_token')
    .eq('code', code)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data as RoomRow | null) ?? null;
}

async function getPlayerRows(code: string): Promise<PlayerRow[]> {
  if (!supabase) return memory.players.get(code) ?? [];
  const { data, error } = await supabase
    .from('players')
    .select('id, room_code, name, seat, token')
    .eq('room_code', code)
    .order('seat');
  if (error) throw new Error(error.message);
  return (data as PlayerRow[]) ?? [];
}

async function getStateRow(code: string): Promise<GameState | null> {
  if (!supabase) return memory.states.get(code) ?? null;
  const { data, error } = await supabase
    .from('room_states')
    .select('state')
    .eq('room_code', code)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data?.state as GameState | undefined) ?? null;
}

const EVENT_TEXT: Record<string, string> = {
  DRAW_MAZO: 'robó del mazo',
  DRAW_BURRO: 'robó del burro',
  DISCARD_BURRO: 'botó al burro',
  MELD_PLAYED: 'bajó combinaciones',
  CARD_TRADED: 'comerció una carta',
  MONO_RESCUED: 'rescató un comodín',
  MENOS_10: '¡hizo MENOS 10!',
  ROUND_CLOSED: 'cerró la ronda',
  ROUND_DEALT: 'repartió la ronda',
  GAME_OVER: 'terminó la partida',
  AUTO_PASS: 'pasó el turno automáticamente',
  PLAYER_JOINED: 'se unió a la mesa',
};

/** Guarda los eventos para que todos los clientes vean y escuchen lo mismo. */
function recordEvents(state: GameState, playerId: string, events: string[]): void {
  if (!events.length) return;
  const player = state.players.find((p) => p.id === playerId);
  const at = Date.now();
  state.recentEvents = events;
  state.lastEventAt = at;
  state.eventLog.push({
    at,
    playerId,
    text: `${player?.name ?? 'Un jugador'} ${events.map((e) => EVENT_TEXT[e] ?? e).join(', ')}`,
    events,
  });
  if (state.eventLog.length > 60) state.eventLog.splice(0, state.eventLog.length - 60);
}

async function broadcast(roomCode: string, events: string[] = []): Promise<void> {
  if (!supabase) return;
  try {
    const channel = supabase.channel(`room:${roomCode}`);
    await new Promise<void>((resolve) => {
      const timeout = setTimeout(resolve, 1500);
      channel.subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          clearTimeout(timeout);
          resolve();
        }
      });
    });
    await channel.send({
      type: 'broadcast',
      event: 'game_updated',
      payload: { at: Date.now(), events },
    });
    await supabase.removeChannel(channel);
  } catch {
    // El polling del cliente es el mecanismo de sincronización de respaldo.
  }
}

export interface Session {
  room: RoomRow;
  player: PlayerRow;
  players: PlayerRow[];
  state: GameState;
}

export async function getSession(code: string, token: string): Promise<Session | null> {
  const roomCode = code.toUpperCase();
  const [room, players, state] = await Promise.all([
    getRoomRow(roomCode),
    getPlayerRows(roomCode),
    getStateRow(roomCode),
  ]);
  const player = players.find((p) => p.token === token);
  if (!room || !player || !state) return null;
  // Salas creadas antes de estos campos: las normalizamos al leer.
  state.turnStartedAt ??= Date.now();
  state.recentEvents ??= [];
  state.lastEventAt ??= 0;
  state.eventLog ??= [];
  return { room, player, players, state };
}

export async function createRoom(
  name: string,
  config: RoomConfig
): Promise<{ code: string; playerId: string; token: string }> {
  let code = generateCode();
  while (await getRoomRow(code)) code = generateCode();

  const token = newToken();
  const playerId = crypto.randomUUID();
  const room: RoomRow = { code, config, status: 'waiting', host_token: token };
  const players: PlayerRow[] = [
    { id: playerId, room_code: code, name, seat: 0, token },
  ];
  const state = createInitialState(code, config, [{ id: playerId, name }]);

  await saveRoom(room);
  await savePlayers(code, players);
  await saveState(state);
  return { code, playerId, token };
}

export async function joinRoom(
  code: string,
  name: string
): Promise<{ code: string; playerId: string; token: string }> {
  const roomCode = code.toUpperCase();
  const room = await getRoomRow(roomCode);
  if (!room) throw new Error('No existe esa sala.');
  if (room.status !== 'waiting') throw new Error('La partida ya comenzó.');

  const players = await getPlayerRows(roomCode);
  if (players.length >= 4) throw new Error('La sala ya tiene 4 jugadores.');
  if (players.some((p) => p.name.trim().toLowerCase() === name.trim().toLowerCase())) {
    throw new Error('Ya hay alguien con ese nombre en la sala.');
  }

  const token = newToken();
  const playerId = crypto.randomUUID();
  const nextPlayers = [
    ...players,
    { id: playerId, room_code: roomCode, name, seat: players.length, token },
  ];
  const state = await getStateRow(roomCode);
  if (!state) throw new Error('No se encontró la partida de esa sala.');

  state.players.push({
    id: playerId,
    name,
    hand: [],
    hasMeldedThisRound: false,
    meldsUsedThisTurn: 0,
    cardsMeldedThisRound: 0,
    roundScore: 0,
    totalScore: 0,
    isConnected: true,
  });

  await savePlayers(roomCode, nextPlayers);
  recordEvents(state, playerId, ['PLAYER_JOINED']);
  await saveState(state);
  await broadcast(roomCode, ['PLAYER_JOINED']);
  return { code: roomCode, playerId, token };
}

export async function getLobby(code: string, token: string) {
  const session = await getSession(code, token);
  if (!session) return null;
  return {
    code: session.room.code,
    status: session.room.status,
    config: session.room.config,
    isHost: session.player.token === session.room.host_token,
    players: session.players.map((p) => ({
      id: p.id,
      name: p.name,
      seat: p.seat,
      isMe: p.id === session.player.id,
    })),
  };
}

export async function getView(code: string, token: string): Promise<ViewResult | null> {
  const session = await getSession(code, token);
  if (!session) return null;
  const view = toPublicView(session.state, session.player.id);
  return view as ViewResult | null;
}

export async function startGame(code: string, token: string): Promise<string | null> {
  const session = await getSession(code, token);
  if (!session) return 'Sala o jugador no encontrado.';
  if (session.player.token !== session.room.host_token) return 'Solo el creador puede iniciar.';
  if (session.players.length < 2) return 'Necesitas al menos 2 jugadores.';

  const dealt = dealRound(session.state, 1, 0);
  if (!dealt.ok) return dealt.error ?? 'No se pudo repartir.';

  recordEvents(dealt.state, session.player.id, ['ROUND_DEALT']);
  await saveState(dealt.state);
  await saveRoom({ ...session.room, status: 'playing' });
  await broadcast(session.room.code, ['ROUND_DEALT']);
  return null;
}

export async function applyGameAction(
  code: string,
  token: string,
  action: IncomingAction
): Promise<{ error?: string; events: string[] }> {
  const session = await getSession(code, token);
  if (!session) return { error: 'Sala o jugador no encontrado.', events: [] };
  if (session.room.status !== 'playing') {
    return { error: 'La partida aún no ha comenzado.', events: [] };
  }

  const result = applyAction(session.state, session.player.id, action);
  if (!result.ok) return { error: result.error ?? 'Jugada inválida.', events: [] };

  const events = result.events ?? [];
  recordEvents(result.state, session.player.id, events);
  await saveState(result.state);
  if (result.state.turnPhase === 'game_over') {
    await saveRoom({ ...session.room, status: 'finished' });
  }
  await broadcast(session.room.code, events);
  return { events };
}

export async function advanceRound(code: string, token: string): Promise<string | null> {
  const session = await getSession(code, token);
  if (!session) return 'Sala o jugador no encontrado.';
  if (session.state.turnPhase !== 'round_over') return 'La ronda aún no ha terminado.';

  const next = startNextRound(session.state);
  if (!next.ok) return next.error ?? 'No se pudo avanzar.';
  recordEvents(next.state, session.player.id, ['ROUND_DEALT']);
  await saveState(next.state);
  await broadcast(session.room.code, ['ROUND_DEALT']);
  return null;
}

export async function playAgain(code: string, token: string): Promise<string | null> {
  const session = await getSession(code, token);
  if (!session) return 'Sala o jugador no encontrado.';
  if (session.state.turnPhase !== 'game_over') return 'La partida aún no ha terminado.';

  const fresh = createInitialState(
    session.room.code,
    session.room.config,
    session.players.map((p) => ({ id: p.id, name: p.name }))
  );
  const dealt = dealRound(fresh, 1, 0);
  if (!dealt.ok) return dealt.error ?? 'No se pudo repartir.';

  recordEvents(dealt.state, session.player.id, ['ROUND_DEALT']);
  await saveState(dealt.state);
  await saveRoom({ ...session.room, status: 'playing' });
  await broadcast(session.room.code, ['ROUND_DEALT']);
  return null;
}
