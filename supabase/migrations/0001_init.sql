-- Chinchón Familiar: estado privado en servidor, clientes solo leen por API.
-- Las tablas tienen RLS activo SIN políticas: solo la service_role (API) puede acceder.

create table if not exists public.rooms (
  code text primary key,
  config jsonb not null,
  status text not null default 'waiting' check (status in ('waiting', 'playing', 'finished')),
  host_token text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.players (
  id uuid primary key,
  room_code text not null references public.rooms(code) on delete cascade,
  name text not null,
  seat integer not null,
  token text not null unique,
  created_at timestamptz not null default now()
);

create index if not exists players_room_code_idx on public.players(room_code);

-- Contiene TODO el estado (incluido el mazo cerrado y las manos). Nunca se expone al cliente.
create table if not exists public.room_states (
  room_code text primary key references public.rooms(code) on delete cascade,
  state jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.rooms enable row level security;
alter table public.players enable row level security;
alter table public.room_states enable row level security;

-- Los eventos de Realtime son Broadcast (no cambios de tabla), así que no hacen falta publicaciones.
