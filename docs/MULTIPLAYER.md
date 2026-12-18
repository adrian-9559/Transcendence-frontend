# Multijugador (RACE) — guía completa

Carrera online de **2 pilotos sobre el mismo terreno**: los dos clientes
reciben la **misma semilla** y generan el mismo relieve con el código de
siempre (`TerrainGenerator`), así que cualquier cambio futuro de la
generación, la textura o la física vale para los dos por construcción.
No hay copia del juego para el modo carrera: es el mismo Unity, con tres
piezas añadidas (semilla por URL, posición en la telemetría e indicador
del rival) y un árbitro en el backend que decide quién gana.

**Sin cuenta también se puede**: dos navegadores sin registrarse se
emparejan en aleatorio (o por código) y juegan enteros. En el servidor
no se les guarda nada (sin cuenta a la que apuntar); en el navegador,
sus logros de carrera se calculan en local y se enseñan en el overlay
de fin (§8). **No hay rivales sintéticos**: toda carrera es contra
otro humano.

---

## 1. Reglas (las decide el servidor)

El árbitro es `race.rooms.ts` (memoria, sin I/O). Por jugador guarda
aterrizajes limpios, si ha explotado y su última actividad. Al cerrar
una sala aplica este árbol, en este orden:

1. **`crash` de P** (explotar al aterrizar = caer fuera de límites o con
   una sola pata, como en el juego normal):
   - rival con ≥1 aterrizaje limpio → **gana el rival**
     (`reason: landed-well` si aterriza después, o
     `rival-crashed-you-landed` si ya había aterrizado… en la práctica
     el frame llega con el motivo del momento del cierre);
   - rival con 0 → P queda `crashed` y la carrera **sigue**: si el rival
     aterriza limpio ≥1 → gana el rival; si el rival también explota →
     **empate** (`both-crashed`).
2. **Desconexión o inactividad >10 s** de P (sin frames válidos): quien
   se va estrellado pierde siempre; si no, mismo árbol que el crash
   (rival a 0 → empate directo, `disconnect`). Si **los dos** van
   inactivos, deciden los aterrizajes. La sala se cierra.
3. **5 minutos sin fin** (desde el `go`, §4): gana quien tenga más
   aterrizajes limpios — un estrellado no gana por fallback —;
   igual → empate (`timeout`).

El progreso ("ir más lejos" / más aterrizajes) **solo** decide el
fallback (3). Explotar siempre pierde si el rival dejó al menos un
aterrizaje bueno. El combustible es el de siempre (tanque por partida,
nunca se recarga), así que en la práctica la carrera siempre acaba por
un crash de uno de los dos.

Cada jugador recibe `ended` **relativo a él**: `result: win|lose|draw`,
el `reason` absoluto, y `unlocked` con los logros de esta carrera (§8).

## 2. Entrar: el menú de carrera

En `/game`, la mitad derecha (**RACE**) abre el menú de la carrera
(`race-menu.tsx`), dentro de la caja del juego y sin Unity montado:

| Camino | Qué pasa |
|---|---|
| **CON AMIGOS → CREAR SALA** | El servidor crea una sala con código de 6 caracteres. El lobby lo enseña con botón COPIAR; al entrar el segundo, la carrera arranca sola. |
| **CON AMIGOS → UNIRSE** | Campo para el código de 6. Si no existe → `room-not-found`; si ya hay 2 → `room-full`. |
| **ALEATORIO** | Entra en la cola del servidor ("BUSCANDO RIVAL…") y espera a otra persona (sin rival, la cola expira a los 2 min). Al emparejarse, el servidor crea la sesión con su semilla y arranca. El menú enseña la presencia en vivo y bloquea la búsqueda sin ningún piloto en línea. |

El lobby muestra a los dos pilotos (avatar y nombre si hay cuenta;
nombre visible si es invitado) y arranca **automático** en cuanto hay
los dos: no hay botón de "listo".

## 3. Quién eres: cuenta o invitado

### Con cuenta
La ruta de Next `GET /api/race/token` (mismo origen) abre la cookie
`httpOnly`, saca el access token de Supabase y responde
`{ token, url }`. El primer frame del WebSocket es ese token; el
gateway lo valida con `fetchAuthUser` (igual que el chat).

### Invitado (sin registrarse)
Si no hay sesión, la misma ruta responde `{ guest: true, url }` y el
cliente juega con una **identidad efímera de pestaña**:

- `id`: `crypto.randomUUID()` **por carga de página** (en memoria del
  módulo; las reconexiones de esa misma página lo reutilizan).
  Duplicar una pestaña ya no clona el piloto: la copia nace con id
  nuevo. El nombre sí se guarda en `sessionStorage`.
- `name`: el que escribes en el campo "TU NOMBRE DE PILOTO (SIN
  CUENTA)" del menú (o `PILOTO-XXXX` derivado del id si lo dejas
  vacío). Se guarda al teclear (`ll.race.guestName`, máx. 24).

El frame de auth es `{type:"auth", guest:{id,name}}`. El servidor lo
sanea (caracteres `[A-Za-z0-9_-]` en el id, nombre sin controles,
recortado a 24) y lo usa como jugador con prefijo `guest:` — jamás
colisiona con un id de Supabase. **No persiste nada**: la sala vive en
memoria y muere con la conexión. Los invitados no desbloquean logros
ni guardan la partida (el modal de resultado lo dice como en ENDLESS).

| | Con cuenta | Invitado |
|---|---|---|
| Entrar (amigos/aleatorio) | ✅ | ✅ |
| Nombre en el lobby | nombre del perfil | el escrito en el menú |
| Logros de carrera (§8) | ✅ en servidor | locales en el overlay (sin persistir en servidor) |
| Partida en el historial/ranking | ✅ (vía Unity) | ❌ (queda local) |
| Reconectar tras una caída | mismo id: si el servidor ya cerró la sala, la carrera termina en visible (fin por desconexión); no se reanuda | mismo id en la pestaña; idem |

## 4. Protocolo WebSocket `/api/race`

JSON sobre `ws`/`wss`. El **primer frame** tras conectar es siempre la
auth (hay 5 s para mandarla; si llega mal o tarde, cierre `4401`).
Después manda el cliente (`t`) y el servidor responde con frames `t`.

Cliente → servidor:

| Frame | Cuándo | Campos |
|---|---|---|
| `{type:"auth", token}` | Al abrir (cuenta) | token de Supabase |
| `{type:"auth", guest:{id,name}}` | Al abrir (invitado) | identidad §3 |
| `{t:"create"}` | CREAR SALA | — |
| `{t:"join", code}` | UNIRSE | código de 6 |
| `{t:"queue"}` | ALEATORIO | — |
| `{t:"progress", landings, x, y, state, thrust?, angle?}` | Telemetría ~4 Hz | `state`: `flying\|landed\|crashed`; turbo e inclinación del piloto |
| `{t:"landed"}` | Aterrizaje limpio (lo manda la web al ver `match-result` success) | — |
| `{t:"crash"}` | Crash (idem, outcome crash) | — |
| `{t:"ready"}` | Unity cargó y vuela (con telemetría) | — |
| `{t:"spectate", code}` | Ver una sala sin plaza | código de 6 |
| `{t:"ping"}` | Latido del cliente (5 s) | — |

Servidor → cliente:

| Frame | Campos |
|---|---|
| `{t:"created", code}` | sala en lobby, esperando rival |
| `{t:"joined", code, opponent:{id,name,guest,avatarUrl}}` | llegó el rival (a los dos) |
| `{t:"queued"}` | en cola aleatoria |
| `{t:"start", code, seed, you:{...}, opponent:{...}}` | sala lista: mismo terreno para ambos (nave aún congelada) |
| `{t:"go"}` | los dos pilotos están listos: a volar (reloj e inactividad desde aquí) |
| `{t:"rival", landings, x, y, state, playerId, thrust?, angle?}` | progreso del rival (relay con throttle 250 ms; aterrizajes autoritativos) |
| `{t:"ended", result, reason, unlocked:[{code,tier,title}]}` | fin, relativo a quien lo recibe (espectador: neutro) |
| `{t:"error", code}` | `bad-frame\|unauthorized\|invalid-code\|room-not-found\|room-full\|already-in-room\|not-in-room\|rival-left\|server-error` |
| `{t:"queue-status",waiting,online}` (presencia para el menú) · `{t:"pong"}` | respuesta al ping |

Detalles que importan:

- **`landed` lo cuenta el servidor.** El contador de aterrizajes del
  árbitro es el autoritativo; el cliente solo avisa. Un `landed` tras
  haber explotado se ignora (si no, se podría ganar el fallback a5 min).
- **`progress` no se encola**: si el socket cae, al reconectar se
  reenvía la acción de entrada (`create`/`join`/`queue`) y los
  `landed`/`crash` pendientes (máx. 4), pero la telemetría llega sola.
- **Dos gateways, un servidor**: el chat (`/api/chat`) y la carrera
  (`/api/race`) cuelgan del mismo HTTP server con el patrón `noServer`
  + despacho con guardia (`shouldHandle`). Con `{server, path}`, `ws`
  aborta con 400 los upgrades ajenos y cada gateway rompía al otro
  (hubo un bug real: carrera 400 y chat "Invalid frame header"; hay
  test de regresión de coexistencia).
- **La sala es del proceso**: instancia única en memoria (como el
  chat). Un reinicio del backend pierde salas y cola a media carrera:
  al reconectar, el primer `progress` recibe `not-in-room` y el
  cliente cierra la carrera en visible (fin por desconexión) en vez de
  seguir volando sin árbitro.

## 5. El servidor crea la sesión (aleatorio)

Componentes (`backend/src/race/`; el detalle de este lado está en el
repo backend: `docs/RACE.md`, con el mismo nivel de detalle):

- **`race.rooms.ts`** — almacén y árbitro puros (reloj y azar
  inyectables para tests). Códigos de 6 alfanuméricos con reintentos
  acotados, semilla entera de 31 bits por sala, máx. 2 jugadores,
  cola FIFO de emparejamiento, `sweep()` de inactividad (10 s) y
  fallback (5 min), throttle de relay por jugador (250 ms).
- **`race.gateway.ts`** — `attachRaceGateway(server)` en `/api/race`:
  auth por primer frame (token o invitado), timeout de auth 5 s,
  heartbeat, **cadena ordenada por socket** (un `create` en el mismo
  tick que el auth no se puede perder), `sendEnds` con resultados
  relativos y logros (§8), y limpieza al cerrar.
- **`race.routes.ts`** — `GET /api/race/token` del backend (Bearer →
  `{token}`); el puente que usa la web es el Route Handler de Next
  (§3), que además resuelve la URL del socket en el servidor.
- **`race.types.ts`** — esquemas Zod de frames y tipos del cable.

Al emparejar la cola, el servidor genera la semilla, crea la sala en
estado `racing` y manda `start` a ambos. Esa es la "sesión que crea el
servidor" del modo aleatorio — y es la misma sala que usa el camino
por código.

## 6. La web (frontend)

- **`src/lib/race.ts`** — el módulo del socket: estado
  (`idle→creating/joining/queueing→lobby→racing→ended`), conexión de
  presencia al montar el menú (conteo) y de partida al pulsar
  CREAR/UNIRSE/ALEATORIO, ping de 5 s,
  backoff 1 s→30 s con reenvío de la acción de entrada, y la identidad
  invitada (§3). Se consume con `useRace()` / `getRaceSnapshot()`.
- **`src/components/game/race-menu.tsx`** — el menú de la §2 (dentro de
  la caja, `z-4`): nombre de invitado si no hay sesión, CREAR/UNIRSE
  con código y COPIAR, lobby con los dos pilotos.
- **`src/components/game/race-chip.tsx`** — chip `RIVAL: N · VOLANDO`
  visible durante la carrera, junto a los indicadores.
- **`unity-game.tsx`** — en carrera **no monta Unity hasta el `start`**:
  escribe `#mode=race&seed=<N>` y arranca el loader. Enruta
  `moonlander:match-result` → `landed`/`crash` (+ `progress`),
  telemetría → `progress` (throttle 250 ms), y `rival` →
  `SendMessage("RivalIndicator","SetRival",…)`. Al `ended` pinta el
  overlay (z-10) `YOU WIN` / `RIVAL WINS` / `DRAW` con motivo,
  **logros desbloqueados** (§8), `REMATCH` (suelta la sala y vuelve al
  menú) y `EXIT TO MENU`. En carrera el RETRY se oculta tras un crash:
  un piloto fuera no resucita.
- **Token por el puente de Next** (`src/app/api/race/token/route.ts`):
  pedírselo al backend directamente no funciona en producción — la
  cookie `SameSite=Lax` no viaja en fetch cross-site
  (Vercel→Render) — así que la ruta de Next abre la cookie en el
  servidor y devuelve `{token|guest, url}`.

## 7. Unity (el juego no cambia; se le añaden tres cosas)

- **Semilla compartida**: `TerrainGenerator.ResolveSeed()` lee
  `seed=` del hash de la URL antes que cualquier otra fuente. Con
  `#mode=race&seed=N` los dos clientes —y cada RETRY, que relee la URL—
  generan **el mismo terreno**. Sin el parámetro, el comportamiento es
  el de siempre (semilla aleatoria por partida).
- **Telemetría con posición y motor**: `HUDController` añade `x`/`y` y
  `thrusting` al payload (además de fuel/velocidades/altitud), para la
  nave del rival y su turbina.
- **`RivalIndicator.cs`** (nuevo, UI por código, sin tocar la escena):
  solo activo en `mode=race`. El rival es **una nave**: casco del
  lander con la turbina desplegada cuando su motor va encendido (capas
  glow/llama/núcleo/flash con encendido progresivo, como los FX del
  jugador), inclinada como su piloto (ángulo mandado) o por su
  velocidad, y chip `NOMBRE: N · VOLANDO/ATERRIZADO/EXPLOTADO` (oculto
  hasta el primer frame). Sin sprite recuperable queda el diamante,
  y fuera de pantalla, la flecha del borde. Se crea solo (`Ensure()`)
  y recibe el estado con `SendMessage("RivalIndicator","SetRival", json)`
  a ~4–10 Hz. La nave (propia y rival) nace congelada y despega con el
  `go` (§4). Sobrevive al RETRY (`DontDestroyOnLoad`), con el estado
  del rival limpiado en cada descenso.
- **`moonlander:race-start`**: `GameManager.Start` avisa en cada carga
  de escena en modo carrera; la web vuelve el estado del vuelo a
  `flying` (sin esto, tras un aterrizaje bueno el rival se quedaba
  "ATERRIZADO" para siempre).
- **Perfil de postproceso real**: el que usa el prefab `PostProcess`
  es `Assets/Renderer/DefaultVolumeProfile.asset` (hay otro homónimo
  en `Assets/Settings/` que **no** manda). Ahí vive el `FilmGrain`
  (apagado: ensuciaba el suelo, que ahora es liso).

## 8. Logros de carrera

El catálogo vive en la tabla `achievements` (§2 de `docs/LOGROS.md`:
añadir un logro es un `INSERT`, semilla en la migración
`0005_race_achievements.sql` y ya sembrada en producción). Los de
carrera son globales y los alimenta el árbitro, no el payload de la
partida:

| Código | Título | Métrica | Niveles |
|---|---|---|---|
| ACH-010 | Primer cara a cara | `racePlayed` | 1 |
| ACH-011 | Cabeza a cabeza | `raceWins` | 1 / 5 / 15 |
| ACH-012 | Aterrizaje de seda | `raceCleanLandings` | 1 / 10 / 25 |
| ACH-013 | Ni contigo ni sin ti | `raceDraws` | 1 / 3 / 10 |

Flujo: al cerrar la sala, `sendEnds` llama a `recordRaceProgress()`
(`achievements.service.ts`) por piloto **con cuenta** con los deltas de
esa carrera (jugada siempre; victoria/empate según resultado;
aterrizajes limpios acumulados en la sala), y lo recién desbloqueado
viaja en el frame `ended` (con título) para que el overlay lo enseñe.
Un fallo al registrar se anota y la carrera se anuncia igual. El
invitado no tiene cuenta: el `unlocked` **del servidor** viene vacío
para él, pero el cliente calcula sus logros locales de la carrera y
los mezcla en el overlay de fin (sin persistirlos en el servidor).
El progreso de cuenta se ve en `/achievements` (manda el backend).

## 9. Probarlo en local

Requiere backend y frontend en marcha (raíz del padre: Docker, o los
`npm run start:dev` / `npm run dev` de cada repo).

1. **Dos invitados (aleatorio)**: dos navegadores (o dos perfiles de
   navegador) sin sesión → `/game` → RACE → PLAY → escribir nombre →
   ALEATORIO en los dos. Al emparejarse, el servidor crea la sesión:
   los dos ven el mismo terreno y el chip/flecha del rival; al
   estrellarse los dos, overlay de empate (o victoria para quien dejó
   un aterrizaje bueno).
2. **Con amigos**: uno CREAR SALA y comparte el código; el otro
   UNIRSE. El lobby muestra a los dos y arranca solo.
3. **Con cuentas**: además del overlay, la carrera otorga los logros
   de la §8 (el primero desbloquea ACH-010 en ambos) y el progreso se
   ve en `/achievements`.
4. **Tests**: backend `npm test` (`race.rooms`, `race.gateway` —
   incluye coexistencia chat+race e invitados — y
   `achievements.service` contra pglite).

## 10. Problemas típicos

| Síntoma | Causa habitual |
|---|---|
| Se queda en `CONECTANDO…` con reintentos | El token no llega: la ruta de Next responde `{data:{guest\|token,url}}` y el cliente debe desenvolver `data` (hubo un bug ahí). Mirar la red: debe verse **un** `GET /api/race/token` y un solo `WS OPEN …/api/race`. |
| Cierre `4401` al conectar | Frame de auth malo o tardío (>5 s), o token caducado sin re-login. |
| `400` al abrir el WebSocket de carrera **y** "Invalid frame header" en el chat | Dos `WebSocketServer` con `{server}` en el mismo servidor HTTP (ver §4). Ambos gateways van con `noServer` + guardia. |
| `room-full` / `room-not-found` | Código mal tecleado o sala ya cerrada al terminar la carrera anterior (REMATCH crea una nueva). |
| El rival no se mueve / no llega nunca | La telemetría solo se relaya en `racing` y con throttle de 250 ms; si el rival está en el menú, no hay `start` todavía. |
| El invitado no desbloquea nada **en el servidor** | Correcto por diseño (§3): sin cuenta no hay progreso que guardar allí; en local sí se le calculan y enseñan en el overlay. |

## 11. Límites conocidos

- **Una instancia**: salas y cola viven en la memoria del proceso
  (igual que el chat). Escalar a varias instancias exigiría llevar la
  cola y el árbitro a algo compartido (hoy fuera de alcance).
- **Dos plazas por sala** (más espectadores sin plaza, §4). El
  emparejamiento de aleatorio es FIFO estricto y **sin rivales
  sintéticos**: sin segundo humano, la cola espera y expira a los
  2 min.
- **Invitados**: sin persistencia en el servidor (nada se guarda en
  BD). Sus logros de carrera sí se calculan y guardan **en local**
  (`ll.guest.raceStats`) y se enseñan en el overlay al terminar,
  pero no alimentan `/achievements` (página de cuentas) ni el ranking.
