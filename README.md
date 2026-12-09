# Chinchón Familiar

Juego de chinchón para jugar en familia por web en tiempo real (Venezuela ↔ Perú), con salas privadas compartibles por enlace. Las reglas definitivas están en [`REGLAS.md`](./REGLAS.md).

## Stack

- **Next.js 16 + TypeScript** (App Router): tablero, salas y endpoints de acciones.
- **Tailwind CSS v4**: mesa táctil y responsive, pantalla completa sin scroll.
- **Supabase Realtime + Postgres**: persistencia y Broadcast; la lógica se ejecuta solo en el servidor con `SUPABASE_SERVICE_ROLE_KEY`.
- **Web Audio API**: sonidos sintéticos (sin archivos de audio).
- **Vitest**: 20 pruebas del motor de reglas.

## Comandos

```bash
npm install
npm run dev      # http://localhost:3000
npm test
npm run typecheck
npm run build
```

## Cómo jugar

1. En la portada, **Crear sala**: nombre, 1 o 2 mazos y cartas por mano (7, 13, 15 o personalizado entre 5 y 20).
2. Comparte el enlace `/sala/XXXX` por WhatsApp. Los demás eligen **Unirse con código**.
3. El creador pulsa **Iniciar partida** (mínimo 2 jugadores). Se reparten las cartas y arranca la ronda 1 de 13.
4. Cada turno: robar del mazo o del burro → bajar/comerciar/rescatar monos → botar una carta al burro.
5. Al cerrar una ronda se muestra el resumen; el botón **Repartir ronda X** sigue con la siguiente. Tras la ronda 13 se proclama al campeón de menor puntaje.

Si un jugador se queda sin cartas antes de poder botar (ej. comerció la última), aparece el botón **Cerrar ronda**.

## Estructura

```text
app/                     # portada, /sala/[code], /mesa/[code] y /api/*
components/              # tablero, HUD, modales de rescate y marcador
lib/chinchon-engine/     # motor puro: mazo, validación, turnos, bajadas, puntaje
lib/server/              # persistencia, tokens de asiento y autoridad del servidor
lib/sound-effects.ts     # efectos sintéticos con Web Audio
supabase/migrations/     # tablas rooms, players, room_states + RLS
```

## Variables de entorno

Copia `.env.example` a `.env.local`:

```bash
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
SUPABASE_SERVICE_ROLE_KEY=...   # solo servidor, nunca exponer al cliente
```

Ejecuta `supabase/migrations/0001_init.sql` en tu proyecto de Supabase. Las tablas tienen RLS activo **sin políticas**: solo la clave de servicio (API) puede leer o escribir. El cliente nunca recibe el mazo cerrado, las manos ajenas ni los tokens de otros jugadores; se identifica con un token de asiento guardado en `localStorage`.

Sin estas variables la app funciona en **modo memoria local** para desarrollo y pruebas en un solo dispositivo (sin Realtime ni persistencia entre reinicios).

## Seguridad

- Todas las decisiones (barajar, repartir, validar bajadas, puntuar) se ejecutan en el endpoint `/api/game/action` con el estado completo. El cliente solo envía intenciones.
- Cada jugador recibe un token aleatorio al crear/unirse; las acciones lo exigen en `Authorization: Bearer`.
- La vista pública (`toPublicView`) elimina `drawPile` y sustituye las manos ajenas por `handCount`.
