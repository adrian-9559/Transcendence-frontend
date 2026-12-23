# Transcendence-frontend

Web del juego **Lunar Lander** (edición vector-arcade): portada, login,
modos de juego con Unity WebGL embebido, perfil, logros, ranking, chat y
ajustes de tema. Estética común: negro espacial, retícula, tipografía
píxel (`Silkscreen` / `Press Start 2P`) y un color neón que elige el
usuario.

**Stack**: Next.js 16 (App Router, Server Actions, `proxy.ts`) + React
19 + Tailwind CSS 4. El backend vive en el repo `Transcendence-backend`
(submódulo `backend` del padre); la única fuente de verdad de logros y
niveles es su base de datos (ver [`docs/LOGROS.md`](docs/LOGROS.md)).

Repo independiente pero integrado como submódulo en
[`Transcendence`](https://github.com/adrian-9559/Transcendence) (padre).

**Otras guías** (esta es la general; el detalle vive en cada una):

| Guía | Qué cubre |
| --- | --- |
| [`docs/USO.md`](docs/USO.md) | arrancar en local, fallos de login, ramas y commits |
| [`docs/UNITY.md`](docs/UNITY.md) | el módulo de juego: scripts, builds, flujo de partidas, puente web |
| [`docs/MULTIPLAYER.md`](docs/MULTIPLAYER.md) | la carrera online (RACE): invitados sin cuenta, aleatorio, protocolo WS, árbitro y logros |
| [`docs/LOGROS.md`](docs/LOGROS.md) | catálogo de logros en la BD y recalibración de umbrales |
| [`docs/I18N.md`](docs/I18N.md) | traducciones ES/EN/FR: cómo funciona, cómo añadir claves y archivos utilizados |
| [`docs/ESTILO.md`](docs/ESTILO.md) | tipografía, color, los 8 temas neón y cómo se aplica un tema sin parpadeo; dónde vive el CSS |
| [`docs/LICENCIAS.md`](docs/LICENCIAS.md) | estado de la licencia del código propio (sin `LICENSE` en ningún repo) y tabla completa de terceros: npm, fuentes OFL, piezas MIT adaptadas y Unity Personal |

---

## 1. Mapa visual

Capturas tomadas en **producción**
(`https://transcendence-frontend-vert.vercel.app`) con Chromium
headless a 1440×900 (390×844 en la de móvil), cuenta demo
(`demo@transcendence.dev`), el 23/12/2026. Solo la del resultado de
carrera (`15-race-result.png`) es del 17/12/2026: reproducirla exige
dos pilotos en una partida real.

### Portada (`/`)

![Portada: recreativa Lunar Lander con botón PLAY](docs/img/01-landing.png)

La portada es una recreativa: tira `1UP / HI-SCORE / INSERT COIN`,
marquesina con bombillas y botón gordo de PLAY. Antes, secuencia de
arranque (`BootSequence`, una vez por pestaña). Sin sesión pone
`INSERT COIN` y PLAY lleva al login; con sesión, `CREDIT 01` y PLAY va
directo a `/game`.

### Login (`/signin`)

![Login: formulario de entrada y alta](docs/img/02-signin.png)

Entrada y alta en la misma pantalla (Server Actions `signInAction` /
`registerAction`), por pasos: primero solo **USER OR EMAIL** y
**CONTINUE**, que pregunta al backend si hay cuenta (`POST
/api/auth/lookup`). Con cuenta se despliega la contraseña (**SIGN
IN**); sin cuenta y con un correo, el alta entera (nombre, contraseña y
confirmación, **CREATE ACCOUNT**) y se pliegan Google y **PLAY AS
GUEST**, que debajo del OR son dos botones. Cambiar el correo vuelve al
primer paso. Tras un error no se borra lo escrito. El `?next=` guarda a dónde volver tras entrar.

![Recuperar contraseña: pedir el enlace por correo](docs/img/19-forgot-password.png)

Recuperación (`/forgot-password`, enlazada desde el login): pide el
correo y manda el enlace de recuperación (Server Action; el enlace
apunta a `/reset-password`).

> **Si el backend está dormido** (plan gratuito de Render: se apaga a
> los 15 min sin tráfico), el primer intento lo despierta y tarda hasta
> ~1 min. El login reintenta solo una vez con backoff de 20 s y, si aun
> así no hay respuesta, enseña `THE SERVER IS WAKING UP — WAIT A FEW
> SECONDS AND TRY AGAIN`. Detalle en [`docs/USO.md`](docs/USO.md) §2.

### Modos (`/game`)

![Modos: ENDLESS y RACE, multijugador disponible](docs/img/03-game-modes.png)

Dos mitades (`SplitHero`): **ENDLESS** (una superficie, un tanque,
aterriza y el siguiente descenso empieza más alto) y **RACE**
(multijugador online: la derecha enseña su carátula de carrera —dos
naves con llamas y warp—). `/game` **no exige sesión**: se puede jugar
ENDLESS como invitado (PLAY AS GUEST en `/signin`) y la **carrera
entera sin registrarse** (§Partida). Con invitado la partida no se
guarda (el modal lo dice: GUEST — SCORE NOT SAVED) y en carrera no
hay logros que apuntar.

### Partida (Unity embebido)

Al lanzar, pantalla de carga propia (sin el logo "Made with Unity",
que va apagado en el build): barra de progreso neón mientras descarga
y `INITIALIZING MODULE` cuando solo falta arrancar la escena.

![Pantalla de carga: LUNAR LANDER con barra de progreso](docs/img/13-loading.png)

![Partida: la nave descendiendo con el motor encendido](docs/img/10-gameplay.png)

El juego va en una caja en mitad de la página (como mucho 760 px de
ancho; en el móvil en vertical, cuadrada). Encima, **← MENU** para
volver a los modos; en su esquina, el botón de **pantalla completa**,
como un reproductor de vídeo (también con `F`); debajo, los
**controles**: qué tecla hace cada cosa, con las teclas que tenga
puestas el jugador (en táctil no salen: están los botones de la
pantalla). La pausa es `Esc` (o el botón ⏸ de arriba a la derecha) y trae
**RESUME**, **EXIT TO MENU** y **CONTROLS**: rebind de teclas y
**controles táctiles** (botones de giro ↺ ↻ y empuje ▲ o joystick + empuje:
salen solos en móvil y tablet; se elige `BUTTONS / STICK`). Es la pantalla completa del navegador; donde no
existe (Safari de iPhone) el juego ocupa la ventana entera.

Mientras la partida está en pantalla, la web apaga la selección de
texto en toda la página: en móvil, los toques rápidos al propulsor no
seleccionan indicadores ni el modal de resultado (y el menú de
mantener pulsado de iOS y el destello al tocar también; los campos de
texto, como el chat, siguen seleccionando con normalidad).

Arriba, los **indicadores**: velocidad de bajada (DESCENT), lateral
(SIDEWAYS), altura (ALTITUDE) y combustible (FUEL), en cajas alineadas
con los botones de pausa y pantalla completa. Solo se pone en rojo lo
que pasa del límite de aterrizaje y el combustible cuando queda poco.
Los pintan los datos que Unity emite a ~12 Hz (Unity esconde sus
textos).

Al elegir un lado, su titular se remarca con el color del acento (y el
otro se apaga); al volver de una partida con MENU, la selección se
suelta y el hero vuelve como en la entrada directa.

#### Carrera multijugador (RACE)

![Menú de la carrera como invitado](docs/img/14-race-menu.png)

PLAY en RACE abre el **menú de la carrera** dentro de la caja, sin
Unity: **CON AMIGOS** (crear sala con código de 6 o unirse con uno) o
**ALEATORIO** (el servidor empareja a dos pilotos y crea la sesión con
su semilla). **Sin cuenta también se juega**: el menú deja escribir tu
nombre de piloto y esa identidad efímera vale para emparejarte; con
cuenta se usa tu perfil. Los dos ven **el mismo terreno** (misma
semilla en `TerrainGenerator`), cada uno su nave como siempre, más un
chip `RIVAL: N · VOLANDO` y, dentro de Unity, una flecha/marcador que
señala dónde va el rival. Gana quien aterrice limpio si el otro
explota; si los dos explotan, empate.

![Fin de la carrera: empate con REMATCH](docs/img/15-race-result.png)

Al acabar, un overlay propio enseña `YOU WIN` / `RIVAL WINS` / `DRAW`
con el motivo (lo decide el árbitro del backend), los **logros
desbloqueados** en esa carrera (ACH-010…013, solo con cuenta) y
`REMATCH` / `EXIT TO MENU`. Detalle entero —protocolo WS, reglas,
invitados, solución de problemas— en
[`docs/MULTIPLAYER.md`](docs/MULTIPLAYER.md).

![Modal de fin de partida estilo app](docs/img/11-result.png)

Al terminar, Unity avisa a la web y **el modal lo pinta React** con el
estilo y el color de tema del usuario: titular por desenlace (neón en
éxito, fuego en duro, alerta en crash), subtítulo con puntos o causa,
estado `SYNCING…` / `SYNCED ✓`, logros recién desbloqueados, y
botones `RETRY` (recarga la escena) y `EXIT TO MENU`. Si la sesión cayó
a mitad de partida (401), redirige al login en vez de enseñar el error
crudo. Todo el detalle en [`docs/UNITY.md`](docs/UNITY.md) §5.2, §6.4–6.5 y §7–8.

### Logros (`/achievements`)

![Logros: catálogo completo con los de carrera (ACH-010…013)](docs/img/04-achievements.png)

Rejilla con buscador, filtros y orden: cada tarjeta enseña niveles
I/II/III, barra de progreso y valor actual. **Manda el backend** (`GET
/api/achievements`): la lista local es solo respaldo si la ruta no
contesta. Umbrales recalibrados a la escala real del juego el
16/12/2026 (ver [`docs/LOGROS.md`](docs/LOGROS.md)). Los de carrera (ACH-010…013: jugar,
ganar, aterrizar limpio y empatar en multijugador) los alimenta el
árbitro de la carrera, no el payload de la partida.

### Perfil (`/profile`)

![Perfil: piloto, nivel y logros recientes](docs/img/05-profile.png)

Nombre, avatar (forma + ojos), nivel (lo calcula el backend desde el
`totalScore`, la suma de todas tus partidas: es tu experiencia), logros
y edición de perfil. Los logros salen en la misma cuadrícula que
`/achievements` (dos filas: 3×2 en ordenador, 2×2 en tablet, 2 en el móvil; VIEW ALL arriba a la derecha):
primero los últimos desbloqueados y, en los huecos, los bloqueados que
tienes más cerca de conseguir, apagados. El avatar también se usa en el ranking y
el chat, y el del header lleva el color propio del perfil (blanco en
el tema MONO).

![Editar perfil: nombre, correo y avatar](docs/img/18-profile-edit.png)

Editar perfil (`/profile/edit`, botón EDIT PROFILE): nombre de cuenta
(hasta 50 caracteres), correo (puede pedir correo de confirmación) y
avatar (generado o foto subida).

Debajo de la ficha va **MATCHES**, tu historial: arriba tu HIGH SCORE
(la mejor partida) y cuántas has jugado; debajo las 5 últimas con
fecha, cómo acabó (LANDED / HARD / CRASH; un choque da 0 puntos),
tiempo y puntos, la mejor con un recuadro. Siempre ocupa lo mismo, así
que los logros no bajan por muchas partidas que tengas. VIEW ALL lleva
a `/matches`, una página aparte como `/achievements`: una barra con
HIGH SCORE · PLAYED · LANDED y debajo el historial entero en páginas de
15 con PREV / NEXT. `/matches` y `/achievements` cuelgan del perfil:
el menú marca YOU y la flecha a la izquierda del título vuelve (en el móvil,
el botón del avatar de arriba). Lo lee de
`GET /api/matches` (`src/components/profile/match-history.tsx`).

![Historial (/matches): resumen HIGH SCORE / PLAYED / LANDED y filas con fecha, desenlace, tiempo y puntos](docs/img/16-matches.png)

La captura es de la cuenta demo, cargada de partidas de prueba
(casi todas `CRASHED` con 0 PTS; sin tocar nada, el lander cae solo).

### Ranking (`/leaderboard`)

![Ranking global con filtros](docs/img/06-leaderboard.png)

Ordena por **HIGH SCORE**: la mejor puntuación de cada piloto en una
sola partida (no la suma de todas). Los invitados también se comparan
así, con su mejor partida de la pestaña.

Tabla con filtros de modo (`ALL / LANDING / RACE`), métrica, periodo
(`ALL TIME / 24H / WEEK / MONTH`) y ámbito (`ALL PILOTS / FRIENDS`).
Lee en vivo de las partidas guardadas (ruta propia
`src/app/api/leaderboard/route.ts`). Sin sesión también se ve uno a
mismo en la tabla, con las partidas de la pestaña actual (no se
guardan al cerrar).

### Ajustes (`/settings`)

![Ajustes: 8 acentos neón y accesibilidad](docs/img/07-settings.png)

Ocho acentos neón (`MONO, MAGENTA, CYAN, LIME, AMBER, CRIMSON, VIOLET,
ACID` en `src/data/themes.ts`): cambian la variable `--color-neon` de
toda la web **y** el modal de resultado del juego. Se guardan en la
cuenta si hay sesión (`sync: ACCOUNT`) o en local si no. Más
accesibilidad (`REDUCIR MOVIMIENTO`), borrado de cuenta y reset.
**CONTROLS** es el mismo panel que el menú de pausa del juego (botón ⏸
arriba a la derecha, o ESC): controles táctiles y teclas, guardados en
este navegador.

### Social (`/friends`, `/chat`)

![Social: amigos, grupos y conversaciones](docs/img/08-friends.png)

Amigos (añadir, bloquear), grupos y chat en tiempo real (WebSocket con
token de `api/chat/token`; el socket se para solo al caer la sesión).
`/chat` sin conversación abierta cae en la vista de amigos: no hay
pantalla vacía.

![Chat sin conversación abierta: lista MESSAGES a la izquierda y hueco NO CONVERSATION OPEN a la derecha](docs/img/17-chat.png)

`/chat` sin conversación abierta: a la izquierda la lista de mensajes
(con su `+` para empezar una nueva) y a la derecha el hueco
`NO CONVERSATION OPEN`; al abrir una conversación, en ese hueco van
los mensajes y el campo para escribir.

### Páginas legales (`/privacy`, `/terms`)

![Privacy Policy en inglés: qué datos se recogen y por qué](docs/img/20-privacy.png)

![Terms of Service en inglés: servicio, cuentas y uso aceptable](docs/img/21-terms.png)

Accesibles sin sesión y en **EN/ES/FR** (selector propio en la
cabecera de cada página). Se entra desde PRIVACY / TERMS del pie.

### Móvil

![Modos en el móvil (390×844): ENDLESS y RACE apilados, cada uno con su PLAY](docs/img/23-mobile-game.png)

En pantallas estrechas los modos se apilan en vertical (ENDLESS, su
PLAY, y debajo RACE) y la navegación pasa a hamburguesa + avatar
arriba a la derecha. La portada reacomoda igual (marquesina y PLAY
centrados) y los controles táctiles salen solos en el móvil (§Partida).

---

## 2. Arquitectura

```
src/
├── app/                    ← rutas (App Router)
│   ├── page.tsx            ← portada (GameHero)
│   ├── game/page.tsx       ← selector de modos + Unity
│   ├── signin/             ← login/alta (Server Actions)
│   ├── profile/ achiev…/ leaderboard/ settings/ friends/ chat/
│   ├── api/                ← puente al backend (mismo origen → cookie viaja)
│   │   ├── matches/       ← el juego manda aquí; reenvía con Bearer
│   │   ├── leaderboard/   ← lectura del ranking en vivo
│   │   ├── auth/session|settings|profile|account
│   │   ├── chat|friends|groups|users
│   │   └── debug/achievements
│   ├── actions/auth.ts     ← signInAction / registerAction / Google / reset
│   └── layout.tsx          ← AuthProvider + SettingsProvider + sesión
├── components/
│   ├── game/               ← mode-select-screen, unity-game, game-hero, race-menu/chip (multijugador)
│   ├── auth/               ← auth-provider (sesión), signin-form
│   ├── settings/           ← settings-provider (tema), settings-panel
│   ├── achievements|leaderboard|profile|chat|layout|shared|legal
├── data/                   ← themes, modes, achievements (respaldo), leaderboard mock
├── lib/                    ← api-client (transporte+retry), api.ts, session, dal…, race.ts (WS de la carrera)
├── proxy.ts                ← puerta de entrada: rutas privadas → /signin
└── styles/                 ← game-immersive.css, split-hero.css, achievements.css…

game/MoonLander/            ← proyecto Unity (WebGL), ver docs/UNITY.md
public/unity/moonlander/Build/ ← build servida por la web (versionada)
```

**Ideas que conviene no romper:**

- **El navegador nunca toca el backend.** Toda llamada sale de una ruta
  `app/api/*` o una Server Action del servidor, donde vive la cookie
  `httpOnly` con los tokens. La única excepción aparente,
  `NEXT_PUBLIC_API_URL`, es pública solo de nombre: lo que viaja al
  backend es el `Bearer`, y ese solo existe en el servidor.
- **La sesión se confirma en el servidor.** `AuthProvider` pinta con la
  pista de la cookie al instante y corrige con `GET /api/auth/session`;
  las páginas privadas están cerradas además en `lib/dal.ts`, así que
  quitar el proxy no abriría nada.
- **Nada desbloquea logros en el navegador.** La web calcula niveles
  con el valor que recibe; desbloquear es cosa de `POST /api/matches`
  en el backend.
- **El juego no lee la sesión.** Unity manda al puente del mismo origen
  y la cookie viaja sola; el puente pone el `Bearer`.

---

## 3. Autenticación y rutas privadas

| Ruta | Privada | Qué pasa sin sesión |
| --- | --- | --- |
| `/`, `/signin`, `/forgot-password`, `/reset-password`, `/privacy`, `/terms` | no | se ven |
| `/game` | **sí** | `→ /signin?next=/game` (proxy + provider) |
| `/profile`, `/chat`, `/friends`, `/achievements`, `/matches`, `/settings`, `/leaderboard` | sí | `→ /signin?next=<ruta>` |

Dos capas, mismo fichero de rutas en dos sitios (hay que mantenerlas en
sincronía si se añade una ruta privada):

- `src/proxy.ts` → `PRIVATE = [..., "/game"]`: redirige en el servidor.
- `src/components/auth/auth-provider.tsx` → `PRIVATE_PATHS`: redirige
  en navegación de cliente y al volver a la pestaña.

Tras el login, `safeNext` solo acepta rutas internas (anti-phishing) y
devuelve a `?next=`.

---

## 4. El juego (resumen; el detalle en [`docs/UNITY.md`](docs/UNITY.md))

- Proyecto Unity 6000.6 (URP, Input System) en `game/MoonLander/`,
  escena única procedural: terreno infinito por trozos, plataformas con
  multiplicador, física lunar.
- Build: `unity build . --profile "Web - Desktop - Release"` →
  `game/MoonLander/build/` → copiar a `public/unity/moonlander/Build/`
  → subir `GAME_BUILD_VERSION` en `unity-game.tsx` (rompe la caché de
  IndexedDB/HTTP de Unity).
- La web manda a Unity por `SendMessage`: modo, teclas (`SetBindings`),
  pausa y reinicio. Unity avisa a la web por eventos DOM
  (`moonlander:match-result` / `match-saved` / `auth-required`) vía
  `MoonlanderBridge.jslib` + `WebBridge.cs`.
- **Nunca editar a mano** `Library/`, `Logs/`, `Temp/` ni el `.unity`
  sin necesidad: lo generado por código (terreno, FX, paneles) se
  reconstruye solo.

---

## 5. Variables de entorno

Ver `.env.example` (copiar a `.env.local`, nunca commitear):

| Variable | Para qué |
| --- | --- |
| `SESSION_SECRET` | cifrar la cookie de sesión (**obligatoria**, `openssl rand -base64 32`) |
| `NEXT_PUBLIC_API_URL` | URL del backend (`http://localhost:3000` en local) |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | botón de Google (sin él, deshabilitado con aviso) |
| `NEXT_PUBLIC_SITE_URL` | origen para el email de recuperación |

## 6. Comandos

```bash
npm run dev    # http://localhost:5500 (el backend va en :3000)
npm run build  # build de producción
npm run lint   # eslint
```

Cada push a `main` despliega automáticamente en Vercel.
