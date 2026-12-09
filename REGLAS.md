# Reglas del Chinchón Familiar

Especificación definitiva extraída de la conversación con la familia. Es la fuente de verdad para el motor del juego.

## Mazo y configuración

- Se juega con **baraja inglesa estándar de 54 cartas**: 4 palos × 13 rangos (A=1 … K=13) + **2 monos** (comodines). Juegan **todas** las cartas; no se retira ninguna.
- El creador de la sala elige **1 mazo (54 cartas)** o **2 mazos (108 cartas, 4 monos)**, pensado para 3–4 jugadores con manos grandes. Cada carta lleva id único (`d1-hearts-5`, `d2-mono-1`, …) para distinguir copias.
- El creador también elige **cartas por mano**: 7 (estándar), 13 o 15 (típico cuando juegan 2), o un valor personalizado.
- Se baraja con Fisher-Yates. Deben existir al menos `jugadores × cartasPorMano + 1` cartas; si no, se exige 2 mazos.

## Rondas

- La partida consta de **13 rondas**, numeradas del 1 (A) al 13 (K) solo como referencia simbólica: **todas se juegan igual**, sin requisitos de bajada distintos por ronda.
- Cada ronda se baraja y reparte de nuevo, y sus puntos se suman al acumulado de cada jugador.
- Empieza cada ronda el **mano**; el mano rota en sentido horario ronda a ronda.
- No hay eliminación ni límite de puntos: al terminar la ronda 13 gana **quien tenga menor puntaje acumulado** (si hay empate, ganan todos los empatados).
- No se aplican las reglas genéricas del chinchón clásico (chinchón de 7 cartas, cierre por límite de puntos, eliminación).

## Reparto

- Al inicio de cada ronda se reparten `cartasPorMano` cartas a cada jugador.
- Se voltea **1 carta** del mazo para abrir **el burro** (pila de descarte, visible en su tope); el resto queda como mazo de robo boca abajo.
- Se reinician: `roundMeldLimit = null`, `isFirstTurnOfRound = true`, `tableMelds = []`, `hasMeldedThisRound = false`, `meldsUsedThisTurn = 0`, `roundScore = 0` y `currentPlayerIndex = startingPlayerIndex`.

## Turno (robo y descarte al burro)

- Los turnos van en **sentido horario**. Cada turno tiene dos fases:
  1. **Robar**: tomar 1 carta del mazo cerrado **o** del tope del burro.
  2. **Jugar**: bajar combinaciones, comerciar y/o rescatar monos; terminar **botando 1 carta al burro**.
- Si el mazo se agota, se baraja el burro conservando su carta superior; si no quedan cartas, no se puede robar del mazo.
- Al terminar el turno, el siguiente jugador pasa a fase de robo y `isFirstTurnOfRound` deja de estar activo.
- Una ronda termina cuando alguien **se queda sin cartas en mano** tras descartar (cierre normal o "menos 10").

## Combinaciones válidas

- **Trío / cuarteto**: 3 o 4 cartas del mismo rango. Con 1 mazo no se repite palo; con 2 mazos se admiten hasta 2 copias del mismo palo/rango (decisión provisional, ver al final).
- **Escalera**: 3 o más cartas consecutivas del mismo palo, sin rangos naturales repetidos. El orden es **circular**: el A (1) va antes del 2 y después del K (13); por ejemplo, **Q-K-A-2** es válida. Para validar, se prueban las ventanas circulares de longitud adecuada.
- **Monos ilimitados**: no hay tope de monos por combinación. Un mono cubre la posición que se le asigne (rango y, en escaleras, palo); incluso una combinación formada **solo por monos** es válida si se declara, p. ej., como cuarteto de 5 o escalera 10-J-Q-K. No se admiten cartas naturales que contradigan la combinación declarada.
- **Comodín de la ronda**: en la ronda N, **todas las cartas de rango N** son comodines adicionales (A en la ronda 1, 2 en la ronda 2, …, K en la ronda 13), además de los monos habituales. Se muestran en dorado, se pueden usar en cualquier combinación y **se pueden rescatar igual que un mono** colocando la carta natural que representan.

## Bajadas y límite de la ronda

- Por defecto se permite **1 bajada por turno**. Cada bajada consta de una o más combinaciones válidas sacadas de la mano y puestas sobre la mesa.
- **El límite de bajadas de cada ronda lo fija la primera bajada de esa ronda**: el número de bajadas que haga quien se baja primero queda fijado para todos los jugadores durante toda la ronda. Quien se baja con 1, fija 1; quien se baja con 2, fija 2. No se puede declarar un límite distinto del que realmente se bajó.
- El límite se reinicia a `null` en cada ronda. Ningún jugador puede superarlo en su turno.
- Bajar marca `hasMeldedThisRound = true`, lo que habilita **comerciar**.

## Comerciar

- **Solo se puede comerciar después de haberse bajado en la ronda actual.** Si en turnos anteriores no te bajaste, al volverte a tocar no puedes comerciar: solo puedes bajarte y esperar que te llegue una combinación al robar.
- Consiste en añadir cartas de tu mano a **bajadas ya existentes en la mesa**, propias o de otros jugadores: completar tríos para convertirlos en cuartetos, alargar escaleras, etc. La combinación resultante debe seguir siendo válida.
- El objetivo es ir saliéndote de cartas: quien se queda sin ninguna cierra la ronda.

## Rescate de monos

- Los monos son los comodines; en mesa guardan la posición que sustituyen (por ejemplo, el 9♣ en `8♣-[MONO]-10♣`).
- Si tienes en la mano la **carta natural** que ocupa esa posición, puedes cambiarla: la carta entra a la combinación y el **mono vuelve limpio a tu mano**.
- El mono rescatado se puede usar **en ese mismo turno** para bajarte, seguir comerciando, rescatar otro mono o descartarlo.
- También puedes añadir la carta natural sin rescatar el mono (por ejemplo, para completar un cuarteto o extender una escalera).
- El rescate es una acción de comercio: requiere haberse bajado en la ronda. Ojo: un mono que quede en tu mano al cierre vale **25 puntos**, así que conviene usarlo o colocarlo en mesa.

## Puntuación

- Valor de cada carta suelta: **A = 1**; **2–10 = su valor facial**; **J, Q, K = 10**; **mono = 25** (25, 50, 75… según cuántos tengas).
- **La carta del rango de la ronda también vale 25 si queda suelta al cerrar**, sin importar su valor facial: un 10 en la ronda 10, un 5 en la ronda 5 o una A en la ronda 1 suman 25. Es comodín durante toda esa ronda.
- Al cerrar la ronda, quien cierra suma **0** puntos (o **-10** si logró el "menos 10"). Cada rival suma **todos los puntos de las cartas que le quedaron en mano**, incluidos 25 por cada mono.
- Esos puntos se acumulan en la tabla general; gana el menor total tras 13 rondas.

## "Menos 10"

- Solo lo puede lograr **el mano en su primer turno de la ronda**: tras robar su carta extra (la 8.ª si se juega con 7), baja **todas** sus cartas de golpe en combinaciones válidas y bota la sobrante al burro, quedándose en 0.
- Efecto: a quien lo logra se le **restan 10 puntos (-10)** en el acumulado; cada rival **suma mano completa** (todas sus cartas, con los monos a 25), porque no alcanzó a bajarse ni una vez. Es la jugada más mala para los rivales.
- Requiere que esa bajada completa ocurra en el primer turno del mano y que se haya bajado en esa acción.

## Fin de partida

- Tras la ronda 13 se calculan los acumulados y se proclama campeón a quien tenga **menor puntaje** (o campeones si hay empate). Se muestra la tabla de las 13 rondas y se puede iniciar otra partida en la misma sala.

## Pendiente de confirmar con la familia

1. **¿El límite de bajadas lo fija el mano o el primero que se baja?** La especificación usa "primera bajada de la ronda"; la frase original del jugador decía "si eres el primero". Confirmar si coincide siempre el mano con quien se baja primero.
2. **¿Se puede cerrar sin haberse bajado?** Confirmar si basta con quedarse sin cartas o si hace falta haber realizado al menos una bajada en la ronda.
3. **¿Se puede botar al burro la carta acabada de robar del burro en el mismo turno?** No quedó definido; la regla general advierte que algunas variantes lo prohíben.
4. **¿Qué pasa con cartas duplicadas cuando se juega con 2 mazos?** Definir si dos naturales del mismo palo y rango (p. ej. dos 5♥) pueden coexistir en una misma combinación o solo en combinaciones distintas.
