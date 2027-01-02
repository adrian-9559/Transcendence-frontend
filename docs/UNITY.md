# Unity — guía completa del módulo de juego (MoonLander)

**Escrito el 14 de diciembre de 2026** a partir del trabajo hecho ese
mismo día: instalación de Unity desde cero, implementación del guardado
de partidas y logros, build de WebGL y verificación end-to-end.

**Estado comprobado el 14 de diciembre de 2026**: el juego mide sus
estadísticas, las envía al backend al terminar cada partida (éxito,
aterrizaje duro o crash), el backend guarda la fila en `matches`,
actualiza el progreso de los logros en `achievement_progress` y
recalcula el nivel. Todo verificado con pruebas automatizadas contra la
base de datos real.

Este documento es la referencia **completa** de todo lo que tiene que
ver con Unity en este proyecto: qué es cada archivo, cómo funciona cada
funcionalidad, cómo se construye el build, cómo se verifica y qué hacer
cuando algo falla. Si solo vas a tocar una cosa, salta a su sección
(índice abajo); si vas a tocar el flujo de partidas, léelo entero.

---

## Índice

1. [El proyecto Unity: dónde vive y qué es](#1-el-proyecto-unity-dónde-vive-y-qué-es)
2. [Instalación de Unity en esta máquina](#2-instalación-de-unity-en-esta-máquina)
3. [Licencias y términos de uso](#3-licencias-y-términos-de-uso)
4. [Arquitectura del juego en una escena](#4-arquitectura-del-juego-en-una-escena)
5. [Los scripts, uno a uno](#5-los-scripts-uno-a-uno)
6. [El flujo de guardado de partidas (la implementación central)](#6-el-flujo-de-guardado-de-partidas-la-implementación-central)
7. [El paso de modo: de la tarjeta de la web al payload](#7-el-paso-de-modo-de-la-tarjeta-de-la-web-al-payload)
8. [Integración con el frontend](#8-integración-con-el-frontend)
9. [Build: perfiles, comando y la trampa de Brotli](#9-build-perfiles-comando-y-la-trampa-de-brotli)
10. [Recetas: cómo hacer cada tarea](#10-recetas-cómo-hacer-cada-tarea)
11. [Verificación end-to-end (E2E)](#11-verificación-end-to-end-e2e)
12. [Solución de problemas (errores reales y sus arreglos)](#12-solución-de-problemas-errores-reales-y-sus-arreglos)
13. [Glosario de conceptos de Unity usados](#13-glosario-de-conceptos-de-unity-usados)
14. [Referencia de comandos de la Unity CLI](#14-referencia-de-comandos-de-la-unity-cli)
15. [Convenciones de código](#15-convenciones-de-código)
16. [Preguntas frecuentes](#16-preguntas-frecuentes)

---

## 1. El proyecto Unity: dónde vive y qué es

| Dato | Valor |
| --- | --- |
| Ruta del proyecto | `frontend/game/MoonLander/` |
| Versión de Unity | **6000.6.0f1** (changeset `f7f8ed4d1e24`, arm64) |
| Plataforma objetivo | **WebGL** (se sirve embebido en la web) |
| Escena única | `Assets/Scenes/MainScene.unity` |
| Salida del build | `game/MoonLander/build/` (Build/ + TemplateData/ + index.html) |
| Salida servida por la web | `frontend/public/unity/moonlander/Build/` |
| Motor de render | URP 17.6.0 (`com.unity.render-pipelines.universal`) |
| Entradas | Input System 1.20.0 (`com.unity.inputsystem`) — **no** el Input Manager clásico |

El juego es un **Lunar Lander 2D**: el lander cae, el jugador rota y
enciende el motor para aterrizar en una plataforma plana con velocidad
y ángulo dentro de límites. La escena es procedural: el terreno se
genera al arrancar (ver §5.6).

### Estructura de directorios relevante

```
frontend/
├── game/MoonLander/                  ← proyecto Unity (versionado en este repo)
│   ├── Assets/
│   │   ├── Scenes/MainScene.unity    ← la única escena jugable
│   │   ├── Scripts/                  ← TODO el código C# (§5)
│   │   ├── Settings/Build Profiles/  ← 4 perfiles de build (§9)
│   │   ├── Prefabs/, Sprites/, UI/   ← arte
│   │   └── Plugins/, Data/, Renderer/
│   ├── Packages/manifest.json        ← paquetes (Input System, URP, TMP…)
│   ├── ProjectSettings/              ← incluye ProjectVersion.txt (la versión)
│   ├── build/                        ← última salida del build (versionada)
│   └── Logs/                         ← logs de build (NO versionados)
├── public/unity/moonlander/Build/    ← lo que el navegador descarga
│   ├── build.data                    ← assets + metadatos C# (strings, tipos)
│   ├── build.framework.js            ← puente emscripten
│   ├── build.loader.js               ← createUnityInstance
│   └── build.wasm                    ← el juego compilado a WebAssembly
└── src/
    ├── components/game/unity-game.tsx        ← carga el build en la web (§8)
    ├── components/game/mode-select-screen.tsx
    └── app/api/matches/route.ts              ← puente al backend (§6)
```

> **`Library/`, `Logs/`, `Temp/`** son caché del Editor: pesan gigas,
> se regeneran solos y **no se versionan** (ya están ignorados).

---

## 2. Instalación de Unity en esta máquina

En esta máquina **no había Unity**. Se instaló el 14 de diciembre de
2026 con la **Unity CLI** (la herramienta oficial nueva; el Unity Hub
4.x ya no soporta `--headless install`, directamente lo rechaza).

### 2.1 Instalar la Unity CLI

```bash
curl -fsSL https://unity.com/install.sh | bash
# instala el binario en ~/.unity/bin/unity (se añade a ~/.zshrc)
source ~/.zshrc
unity --version          # 1.3.0
```

Si `unity` no está en el PATH en un shell nuevo:
`export PATH="$HOME/.unity/bin:$PATH"`.

### 2.2 Instalar el Editor + módulo WebGL

```bash
# La ruta por defecto era /Applications/Unity/Hub/Editor (requiere
# sudo). Se cambió a una ruta de usuario para instalar sin contraseña:
mkdir -p /Users/adrian_9559/Unity/Hub/Editor
unity editors install-path --set /Users/adrian_9559/Unity/Hub/Editor

# Editor 6000.6.0f1 + módulo WebGL (la versión la manda
# ProjectSettings/ProjectVersion.txt; NO se debe cambiar a la ligera):
unity install 6000.6.0f1 -m webgl --accept-eula --yes --set-default
```

Resultado (JSON de éxito): `6000.6.0f1-arm64` + `webgl` instalados,
versión por defecto `6000.6.0f1`.

| Dato | Valor |
| --- | --- |
| Editor | `/Users/adrian_9559/Unity/Hub/Editor/6000.6.0f1/Unity.app` |
| Módulos | WebGL Build Support (obligatorio para este proyecto) |
| `--accept-eula` | acepta las licencias de los **módulos** (no es la licencia del Editor, esa va en §3) |

### 2.3 Comprobación de salud

```bash
unity editors --installed --format json   # versión + módulos
unity editors verify 6000.6.0f1           # archivos presentes en disco
unity license status                      # licencia activa (§3)
unity terms status                        # términos aceptados (§3)
```

---

## 3. Licencias y términos de uso

Unity **no permite construir sin licencia** (no hay forma de
saltárselo; el Editor lo comprueba antes de abrir el proyecto). En este
proyecto se usa la **licencia Personal gratuita** — la vía más barata
posible, sin seriales ni servidores de licencias.

### 3.1 Activación (se hizo el 14/12/2026, queda activa)

```bash
# 1) Login en navegador (abre el navegador y hay que aprobar el acceso).
#    La CLI imprime la URL antes de abrir el navegador por si acaso.
unity auth login

# 2) Licencia Personal gratuita (exige la sesión del paso 1).
unity license activate --personal --accept-eula

# 3) Aceptar los Unity Editor Software Terms para este Editor.
unity terms accept 6000.6.0f1 --yes
```

Comprobación:

```bash
unity auth status     # loggedIn: true, tu cuenta
unity license status  # active: true, productos: "Unity Personal", "Asset Store"
```

### 3.2 Si algún día hay que reactivar

- `unity license status` sale con `LICENSE_NOT_ACTIVE` (exit 4) →
  repetir el paso 2 (o 1+2 si caducó la sesión).
- Sin sesión el error es `NOT_SIGNED_IN` → `unity auth login`.
- **No hay activación sin cuenta**: la CLI solo hace login por
  navegador (`--serial`, `--file`, `--floating` existen pero no
  aplican a una licencia Personal).

---

## 4. Arquitectura del juego en una escena

`MainScene.unity` contiene, en esencia:

```
Main Camera ── CameraFollow (sigue al lander)
GameManager ── GameManager.cs (referencias a UI + lógica de partida)
Lander      ── LanderController + Rigidbody2D + colisión
HUD         ── HUDController (FUEL / H-SPEED / V-SPEED / ALTITUDE)
Terreno     ── TerrainGenerator (genera el terreno en Awake)
UI (Canvas) ── pointsText, resultText, restartButton, botones…
Estrellas   ── prefabs BigStars/SmallStars + CircularText decorativo
```

**Orden del ciclo de vida** (concepto clave, §13):

1. `Awake()` de todos — `GameManager` fija `Physics2D.gravity =
   (0, -1.62)` (gravedad lunar) y `LanderController` reserva el
   `Rigidbody2D` y llena el tanque (`currentFuel = maxFuel`).
2. `Start()` de todos — `GameManager` busca el lander
   (`FindAnyObjectByType<LanderController>()`), marca el inicio del
   cronómetro y **crea la `APIManager`** (§6).
3. Cada frame: `Update()` (inputs y muestreo de stats) y
   `LateUpdate()` (cámara).
4. Al chocar: `OnCollisionEnter2D` → `GameManager.FinishLanding` →
   fin de la partida + envío (§6).
5. `RestartGame()` recarga la escena entera → vuelve al paso 1 con
   todo el estado a cero (cada recarga es una partida nueva).

**La `APIManager` no está en la escena**: se crea en tiempo de
ejecución con `new GameObject("APIManager")`. Así no hay que editar el
`.unity` (que es un YAML enorme y fácil de romper) y el nombre del
objeto queda libre para el `SendMessage` del frontend (§7).

---

## 5. Los scripts, uno a uno

Todos viven en `Assets/Scripts/`. **Un `MonoBehaviour` por archivo,
con el nombre del archivo** (§15): si no, el build puede compilar y
fallar en runtime con un error engañoso sobre la escena.

### 5.1 `GameManager.cs` — el director de partida

Responsabilidades: puntuación, condiciones de aterrizaje, UI de
resultado, **medición de estadísticas** y **envío del resultado**.

| Campo / método | Qué hace |
| --- | --- |
| `maxVerticalSpeed = 2.5` | tope de velocidad de caída para un aterrizaje válido |
| `maxHorizontalSpeed = 1.5` | tope de velocidad horizontal |
| `maxLandingAngle = 10°` | tope de inclinación |
| `smoothAngularSpeed = 55` | giro (º/s) a partir del cual baja la nota del aterrizaje |
| `minQualityReward = 0.5` / `maxQualityReward = 1.5` | puntos de un aterrizaje justo / perfecto (× `baseLandingPoints` × multiplicador) |
| `resultDelay = 0.45` / `resultFade = 0.3` | respiro antes del menú y fundido del telón |
| `baseLandingPoints = 100` | puntos base de aterrizaje × multiplicador de la plataforma |
| `Awake()` | gravedad lunar + singleton `Instance` |
| `Start()` | `currentScore = 0`, busca el lander, inicia `startTime`, crea la `APIManager` |
| `Update()` | **muestrea stats mientras se vuela** (solo si la partida sigue viva) |
| `FinishLanding(lander, pad, impactVelocity, contactPoint)` | único punto final de partida; nota el aterrizaje, escala puntos y llama a `SendResult` |
| `LandingQuality(...)` | nota 0..1: peor eje (caída/deriva/inclinación/giro) + cercanía al centro |
| `SendResult(finished)` | monta el `MatchPayload` y lo manda (una sola vez) |
| `ShowResult(title, subtitle, accent)` | menú de fin de partida estilo app (titular + subtítulo + telón) |
| `RevealResult()` | espera `resultDelay`, funde el telón y muestra texto/botón |
| `EnsureResultPanel()` | crea el fondo negro al 88% bajo el texto (una vez) |
| `StyleRestartButton()` | viste el botón uGUI de botón de la web (oscuro + texto claro) |
| `RestartGame()` | `SceneManager.LoadScene` (partida limpia nueva) |

**Condiciones de resultado** (en `FinishLanding`):

```
success      = pad != null && caída ≤ 2.5 && hSpeed ≤ 1.5 && angle ≤ 10°
hard landing = había plataforma pero se pasó de límites
crash        = no había plataforma (roca/terreno)
```

- La velocidad vertical es **solo la caída** (`max(0, −vy)`): un rebote
  hacia arriba no cuenta como impacto.
- La plataforma se resuelve por la **x del casco**
  (`LandingPad.FindAt`), no por el collider que toque primero: rozar
  la roca de al lado con una pata no invalida un aterrizaje centrado.

**Nota del aterrizaje**: dentro de los límites, `LandingQuality` pesa
el peor eje (caída, deriva, inclinación y giro) al 72% y la cercanía
al centro de la plataforma al 28%. Los puntos van de
`base × multiplicador × 0.5` (justo) a `× 1.5` (perfecto) y el
titular cambia solo: `PERFECT LANDING` (≥ 0.72), `LANDING SUCCESSFUL`
(≥ 0.4) o `ROUGH LANDING`. Así se nota la diferencia sin explicar
nada en pantalla.

**Menú de fin de partida** (modal de la web, desde la build 1.2.31):
al terminar, Unity **ya no pinta su propio panel**: tras un retardo
que deja ver el desenlace (0.45 s en éxito, +0.45 s en duro, +1.05 s
en crash para no tapar la explosión), notifica a la página con
`moonlander:match-result` y la web pinta el modal con el estilo de la
app y el color de tema del usuario (ver §6.5). RETRY recarga la escena
(`SendMessage("Restart")`), EXIT vuelve al menú de modos. El panel
uGUI antiguo (`EnsureResultPanel` / `RevealResult` /
`StyleRestartButton`) queda como **respaldo del Editor**, donde no hay
página que avisar. Colores con significado, como en la web:
blanco-neón éxito, `#ff7a1a` (fuego) aterrizaje duro, `#ff3b52`
(alerta) crash, `#6e8f97` (vector-dim) subtítulos.

**Las estadísticas** (implementación del 14/12/2026):

| Estadística | Cómo se mide | Dónde |
| --- | --- | --- |
| `distance` | `∑ velocidad_instantánea × dt` cada frame | `Update()` mientras `!gameEnded` |
| `maxSpeed` | máximo de la velocidad instantánea (`rb.linearVelocity.magnitude`) | `Update()` |
| `avgSpeed` | `distance / elapsed` — media **pesada por tiempo**, no promedio de frames | `SendResult()` |
| `timeMs` | `(Time.time - startTime) × 1000`, mínimo 1 ms | `SendResult()` |
| `fuel` | `lander.MaxFuel − lander.Fuel` = **lo consumido**, no lo que queda | `SendResult()` |
| `score` | `currentScore` (puntos de aterrizaje escalados por la nota) | `SendResult()` |

Por qué así:

- `gameEnded` se pone a `true` **al entrar** en `FinishLanding`, y el
  guard `if (gameEnded) return;` impide dobles envíos: la partida se
  manda **exactamente una vez**.
- `elapsed < 0.001` se recorta a 0.001 y `timeMs ≥ 1`, porque el
  backend exige `timeMs > 0` (si no, `400`).
- Los campos que el juego todavía no tiene (`terrainTons`,
  `asteroidsDestroyed`, `playerHits`, `hitAllPlayers`) se envían a 0:
  el backend los cuenta como ausentes y no mueve esos logros.

### 5.2 `APIManager.cs` — el emisor al backend

Responsabilidades: resolver la URL, enviar el payload, reintentar,
leer la respuesta.

| Pieza | Detalle |
| --- | --- |
| `MatchPayload` | clase `[Serializable]` con los campos del contrato (§6.2) |
| `MatchResultEvent` / `MatchSavedEvent` | JSON para la web: fin de partida y confirmación de guardado (§6.5) |
| `Ensure()` | singleton perezoso: crea el `GameObject` si no existe o si murió al recargar la escena (el `== null` de Unity detecta objetos destruidos) |
| `SetMode(string)` | método invocado desde la web con `SendMessage` (§7) |
| `Restart(string)` | reinicio desde el modal de la web (`SendMessage("Restart")` → `GameManager.RestartGame()`; lleva parámetro aunque lo ignore porque `SendMessage` desde JS siempre manda uno) |
| `Endpoint()` | origen de la página + `/api/matches` (§6.1) |
| `ResolveMode()` | modo por `SendMessage`, si no por hash, si no `"landing"` |
| `PostMatch()` | coroutine con hasta **3 intentos**, 2 s entre intentos |
| `HandleSuccess()` | parsea el 201, loguea `match.id` y nº de logros, y avisa a la web con `match-saved` para completar el modal |
| **401** | sin sesión: **no se reintenta** (el body no es el problema) y se avisa a la web con `auth-required` para que redirija al login (§6.4) |

Garantías de envío:

1. **Mismo body en cada reintento** — el backend no tiene
   idempotencia: un doble envío contaría dos veces. Por eso se
   reintenta la misma petición y solo se da por hecha con un `2xx`.
2. **Los `4xx` no se reintentan** (el cuerpo o la sesión los rechazan
   siempre); los `5xx` y errores de red sí, hasta 3 intentos.
3. **No se envía `level`** — lo calcula el backend solo.

### 5.3 `LanderController.cs` — el piloto

- **Movimiento**: rotación con las teclas de `APIManager.LeftKeys` /
  `RightKeys` (`MoveRotation` en `FixedUpdate`), empuje con
  `ThrustKeys` (`AddForce(transform.up)`). **Las tres acciones son
  configurables** desde el menú OPTIONS de la web (§8.1): los
  defaults replican los controles de siempre (←/A, →/D, espacio/↑/W)
  y la web los sustituye por `SendMessage("SetBindings", json)`;
  `APIManager.AnyPressed(keyboard, codes)` traduce cada
  `event.code` a su `KeyControl` de Input System.
- **Combustible**: `maxFuel = 100`, `fuelConsumption = 12/seg` solo
  mientras hay empuje; llega a 0 y el motor se apaga (sigue cayendo).
- **Propiedades públicas** que consumen otros scripts:
  `Fuel`, `MaxFuel`, `Velocity`, `Angle` (desviación de la vertical),
  `AngularSpeed` (giro en º/s).
- **`SettleLanding(tidy)`** al terminar: corta controles y motor,
  amortigua la velocidad y deja que la nave se apoye durante
  0.18 s (0.12 s en crash); después `Freeze()` la deja
  `RigidbodyType2D.Static`. Así el impacto se ve antes del menú.
- **`OnCollisionEnter2D`**: el único final de partida. Ignora si los
  controles ya están off (evita doble disparo), captura
  `collision.relativeVelocity` (quedándose con la componente más
  desfavorable del último paso de física), saca el punto de contacto
  y resuelve la plataforma por la x del casco
  (`LandingPad.FindAt`). Llama a
  `GameManager.Instance.FinishLanding(...)`.
- **`PlayImpactBurst(contactPoint, severity)`**: delega en
  `LanderEffects`; la severidad (0..1) decide polvo suave vs. fuego
  y chispas.

> Usa **Input System** (`Keyboard.current`): si `Keyboard.current` es
> `null` (nunca ha llegado un evento de teclado), `Update` sale sin
> hacer nada. En pruebas automatizadas esto importa (§11.3).

### 5.4 `HUDController.cs` — telemetría para los indicadores de la web

Cada frame mide: combustible que queda, `H-SPEED`, `V-SPEED` (solo
descendente), `ALTITUDE` (altura sobre el terreno, usando
`TerrainGenerator.GetHeightAt(x)`), ángulo firmado e inclinación. Es
**solo visual**: no alimenta las stats enviadas (esas las mide
`GameManager`). Desde la carrera emite además **`x`/`y`** (posición de
la nave): la web los reenvía como `progress` y el rival los dibuja con
`RivalIndicator` (§5.9).

En WebGL no pinta sus textos (la web los sustituye por sus
indicadores, ver §8.1): emite la lectura por el puente
(`moonlander:telemetry`, ~12 Hz) y esconde los `TMP_Text` — incluido
`POINTS`, que en vuelo siempre es 0 y sale en el modal al aterrizar.
En el Editor siguen los textos de siempre, con `H-SPEED` y `V-SPEED`
tiñéndose de `#ff7a1a` al acercarse a los límites (`warningStart` =
0.65 del límite; el aviso de "vas fuerte" es el color, sin texto
nuevo). En la web ese aviso son las zonas rojas de los diales.

### 5.5 `LandingPad.cs` — marcador de plataforma

Dos propiedades (`Width`, `ScoreMultiplier`) que
`TerrainGenerator` rellena con `Configure(width, multiplier)` al
generar la plataforma. `GameManager` lee `ScoreMultiplier` para el
puntos.

Además, el componente mide su `EdgeCollider2D` la primera vez que
hace falta y guarda `CenterX` y `HalfWidth` en coordenadas de mundo.
Un registro estático (`OnEnable` / `OnDisable`) permite resolver con
`LandingPad.FindAt(worldX)` qué plataforma hay bajo el casco, sin
depender del collider del contacto; `DistanceFromCenter` alimenta la
parte de precisión de la nota.

### 5.6 `TerrainGenerator.cs` — el terreno procedural

El script más grande (~1190 líneas). Corre en `Awake()` y genera un
terreno **infinito a lo ancho**, trozo a trozo:

1. **Trozos**: `chunkUnits = 60` unidades por trozo y
   `streamRadius = 2` trozos vivos a cada lado del jugador: al volar
   se generan los de delante y se sueltan los de atrás
   (`Update()` → `EnsureChunks(focusX)`).
2. **Perfil**: función pura de `x` (`ProfileHeight`) — anclas cada
   `anchorSpacing = 1.8` unidades unidas con **interpolación suave**
   (sin esquinas duras) más detalle de Perlin continuo
   (`detailFrequency = 0.255`; `detailAmount` en la escena vale 1).
   La altura de cada ancla sale de `AnchorHeight(i)`, determinista
   por índice y semilla, y se multiplica por `reliefScale = 0.45`
   para que el suelo sea más regular. **Cualquier trozo calcula lo
   mismo y empalman sin costura**.
3. **Semilla**: mapa **fijo** por defecto (`DefaultMapSeed`), así que
   todas las partidas ocurren en el mismo mundo. `randomizeEachRun`
   (Inspector) recupera el terreno distinto en cada arranque y
   `randomSeed` ≠ 0 permite elegir otra semilla concreta.
4. **Zonas de aterrizaje**: `padsPerChunk = 2` (3 en el trozo de
   salida, con la zona central reservada como base segura). **Cuanto
   más lejos del origen, mayor el multiplicador** y más estrecha la
   plataforma — así el riesgo paga.
   - **Transición sin escalón**: el suelo se lleva del todo hasta la
     altura de la base (`padBlendStrength = 1`; antes solo al 70 % y
     quedaba una pared en un lado). La transición mide al menos 1 u y
     se alarga con el desnivel para no pasar de la cuesta
     `padBlendSlope` (tope `padMaxBlend` u por lado).
   - **Aspecto «luces de pista»**: la pista es una línea blanca
     (`padColor`, `padLineWidthFactor` veces la línea del suelo), con
     una luz ámbar con halo en cada punta y `padTrailDots` puntitos que
     siguen hacia fuera apoyados en el suelo (`CreatePadLights`). Las
     luces usan un material sin iluminar para brillar aunque el suelo
     esté a oscuras; `padLights` las apaga.
5. **Suelo lunar** (`BakeChunk`), estilo «luna oscura»: textura por
   trozo en gris oscuro que se apaga hacia abajo (`surfaceTopColor` →
   `surfaceMidColor` al 40 % → `surfaceDeepColor` a
   `surfaceGradientDepth` unidades bajo la superficie), con manchas
   suaves y grano fino, sin cráteres dibujados (en 2D los cráteres y
   montañas los hace la silueta). Detrás del borde va una **sierra
   lejana** sin colisión
   (`drawFarRidge`, `RidgeHeightAt`). Todo es función pura de `x`
   mundial, así que los trozos empalman sin costura. Va en
   `sortingOrder = -1`, detrás de las plataformas; la silueta clara es
   la línea del terreno (`terrainColor` de la escena). El degradado y
   la luz se calculan con el terreno **sin piedras** (`BaseHeightAt`),
   para que cada piedra no deje una franja vertical debajo.
   - **Relieve variado** (`varyRelief`): un ruido lento reparte zonas
     llanas (~25 %), normales (~45 %) y difíciles (~30 %), de unas
     15–20 unidades cada una (`ReliefFactor`, `DetailFactor`).
   - **Valles anchos** (`stretchValleys`): el paso entre anclas varía
     de ~1,4 a ~4,4 unidades a lo largo del mapa (`AnchorT`).
   - **Cráteres** (`drawCraters`, `ApplyCraters`): en la propia línea,
     con borde, cuenco y fondo plano para aterrizar; ~1 de cada 3 sale
     ancho. Uno como mucho cada `craterCellUnits`, nunca en pendientes
     fuertes ni cerca de la salida.
   - **Piedras** (`drawRocks`, `BuildRocks`): bultos de caras planas
     sumados a la línea, así que tienen el mismo material y **colisión**.
     Por toda la superficie (~48 cada 100 u), en tres tamaños
     (pequeñas, medianas y alguna grande), con un hueco mínimo de
     `rockGap` entre ellas. Algo más junto al borde de los cráteres; en
     laderas solo pequeñas o medianas; nunca en el fondo de un cráter,
     en las plataformas (±0,6 u) ni en la salida. Para que quepan en la línea,
     `sampleSpacing` baja a 0,04 (≈1.500 puntos por trozo).
6. **Colisión**: `EdgeCollider2D` por tramos — `Generated_Rock_*` para
   roca y `Generated_Pad_*` para plataformas (estos últimos llevan el
   componente `LandingPad`).
7. **Cuevas**: desactivadas (`cavesPerChunk = 0`) para quedarse con el
   relieve del terreno original; subiendo ese valor en el Inspector
   vuelven (techo, suelo, repisas).
8. **Etiquetas**: un `TextMeshPro` en negrita con el multiplicador bajo
   cada plataforma, en claro (`padLabelColor`) para leerse sobre el
   suelo oscuro.
9. `GetHeightAt(worldX)` interpola la altura para el HUD.

> Todo objeto generado se llama `Generated_*` y `ClearGeneratedObjects`
> lo borra antes de regenerar, así que se puede re-generar en caliente.

### 5.7 Scripts decorativos / de UI

| Script | Qué hace |
| --- | --- |
| `CameraFollow.cs` | `LateUpdate` con `Vector3.Lerp` sigue al lander con offset Z −10; `lookDown` (1,2) mantiene el suelo en pantalla, `minCameraY`/`maxCameraY` acotan el recorrido |
| `CircularText.cs` | `[ExecuteAlways]`: reparte un texto (p. ej. "BAKE NFT · …") en círculo con TMP y lo rota; reconstruye los hijos al cambiar el texto |
| `CyberButtonHover.cs` | micro-animación de botones uGUI: escala y glow al pasar/pressionar el ratón (corutina de 0.12 s) |
| `RivalIndicator.cs` | solo `mode=race` (§5.9): chip del rival, marcador en pantalla y flecha de borde; UI creada por código |

> **Perfil de postproceso que manda**: el prefab `PostProcess` apunta a
> `Assets/Renderer/DefaultVolumeProfile.asset`. Hay otro homónimo en
> `Assets/Settings/` que **no** se usa; el `FilmGrain` que ensuciaba el
> suelo (intensidad máxima) vivía en el de `Renderer/` y está apagado
> ahí. Editar el de `Settings/` no cambia el juego.

### 5.9 `RivalIndicator.cs` + carrera — qué añade el multijugador

La carrera no duplica el juego: es la misma escena con cuatro piezas
nuevas (detalle completo del protocolo en [`MULTIPLAYER.md`](MULTIPLAYER.md)):

1. **Semilla por URL**: `TerrainGenerator.ResolveSeed()` lee `seed=`
   del hash (`#mode=race&seed=N`) antes que cualquier otra fuente.
   Los dos clientes —y cada RETRY, que relee la URL— generan el mismo
   terreno. Sin parámetro, el comportamiento es el de siempre.
2. **`RivalIndicator`** (arriba): se auto-crea (`Ensure()`, canvas
   colgado del propio objeto con `DontDestroyOnLoad` para sobrevivir
   al RETRY) y solo se activa si `ResolveMode() == "race"`. Recibe
   `{x,y,landings,state}` por `SendMessage("RivalIndicator",
   "SetRival", json)` a ~4 Hz y pinta chip + marcador/flecha con
   seguimiento suavizado.
3. **Evento `moonlander:race-start`**: `GameManager.Start` lo emite
   (solo en carrera, vía `WebBridge.NotifyRaceStart` + jslib) en cada
   carga de escena; la web vuelve el estado del vuelo a `flying`.
4. **Telemetría con `x`/`y`** (§5.4) para el punto 2.

El enlace web↔Unity de la carrera (servidor, frames, overlays) no
vive aquí: está en `MULTIPLAYER.md` §4–§7.

### 5.8 Qué scripts alimentan el sistema de logros

El catálogo de logros vive en la tabla `achievements` del backend
(13 logros ACH-001…ACH-013, ver `docs/LOGROS.md`). A los de carrera
(ACH-010…013) no los alimenta este payload: los registra el árbitro
del WebSocket al cerrar la sala (ver `MULTIPLAYER.md` §8). Métricas que
el juego **puede** alimentar con lo que mide hoy:

| Métrica del payload | Logros que la usan | ¿El juego la llena? |
| --- | --- | --- |
| `maxSpeed` | ACH-001 (global) | ✅ sí |
| `avgSpeed` | ACH-002 (match, landing) | ✅ sí |
| `distance` | ACH-004 (global) | ✅ sí |
| `score` / `totalScore` | ACH-008 / ACH-009 (nivel) | ✅ sí |
| `terrainTons` | ACH-005 | ❌ 0 (no hay mecánica de destrucción) |
| `asteroidsDestroyed` | ACH-003 (race) | ❌ 0 (no hay asteroides) |
| `playerHits` / `hitAllPlayers` | ACH-007 / ACH-006 | ❌ 0 (no hay multiplayer) |
| `fuel` | — (solo rankeable, `?metric=fuel`) | ✅ sí |

---

## 6. El flujo de guardado de partidas (la implementación central)

### 6.1 Diagrama completo

```
┌────────────────────────────────────────────────────────────────┐
│ NAVEGADOR (localhost:5500 o transcendence-frontend-vert)       │
│                                                                │
│  /game ── ModeSelectScreen ── UnityGame (unity-game.tsx)       │
│              │                      │                          │
│              │ escribe #mode=…      │ createUnityInstance      │
│              │ y SendMessage ─────► │ (build.wasm en memoria)  │
│              │                      ▼                          │
│              │              ┌──────────────────┐               │
│              │              │  JUEGO (Unity)   │               │
│              │              │  mide stats…     │               │
│              │              │  fin de partida  │               │
│              │              └────────┬─────────┘               │
│              │                       │ POST /api/matches       │
│              │                       │ (mismo origen:          │
│              │                       │  la cookie httpOnly     │
│              │                       │  viaja sola)            │
│              │                       ▼                         │
│              │        ┌──────────────────────────────┐         │
│              │        │ /api/matches (Next, puente)  │         │
│              │        │ valida espejo del backend    │         │
│              │        │ + añade Bearer + reenvía     │         │
│              │        └──────────────┬───────────────┘         │
└──────────────┼───────────────────────┼─────────────────────────┘
               │                       ▼  Bearer <accessToken>
               │        ┌──────────────────────────────┐
               │        │ BACKEND (Express)            │
               │        │ POST /api/matches            │
               │        │  1. INSERT en matches        │
               │        │  2. progreso de logros       │
               │        │  3. recalcula level          │
               │        │ → 201 { match, unlocked[] }  │
               │        └──────────────┬───────────────┘
               │                       ▼
               │        ┌──────────────────────────────┐
               │        │ SUPABASE (Postgres)          │
               │        │ matches + achievement_       │
               │        │ progress + profiles.level    │
               │        └──────────────────────────────┘
               │
               └─► GET /api/leaderboard y /api/achievements
                   leen EN VIVO de esas tablas (otro flujo)
```

### 6.2 El payload (contrato exacto)

Envía Unity al puente; el puente lo valida **en espejo** del
`recordMatchSchema` del backend; el backend aplica defaults a lo
ausente:

| Campo | Tipo | Obligatorio | Ejemplo real (E2E) | Notas |
| --- | --- | :-: | --- | --- |
| `mode` | `"landing"` \| `"race"` | ✅ | `"landing"` | decide qué logros aplican |
| `timeMs` | número > 0 | ✅ | `2579` | duración; no desbloquea nada |
| `score` | número ≥ 0 | — | `0` | alimenta `totalScore` → nivel |
| `maxSpeed` | número ≥ 0 | — | `4.17959451675415` | velocidad punta |
| `avgSpeed` | número ≥ 0 | — | `2.2629380226135254` | `distance/elapsed` |
| `distance` | número ≥ 0 | — | `5.838377475738525` | unidades de Unity (m) |
| `terrainTons` | número ≥ 0 | — | `0.0` | sin mecánica aún |
| `asteroidsDestroyed` | entero ≥ 0 | — | `0` | sin mecánica aún |
| `playerHits` | entero ≥ 0 | — | `0` | sin mecánica aún |
| `hitAllPlayers` | booleano | — | `false` | sin mecánica aún |
| `fuel` | número ≥ 0 | — | `11.4` | **consumido** en la partida |
| `timeMs` | (arriba) | | | |

Ejemplo de body tal y como lo loguea Unity:

```json
{"mode":"race","score":0,"maxSpeed":4.13,"avgSpeed":1.35,
 "distance":6.49,"terrainTons":0.0,"asteroidsDestroyed":0,
 "playerHits":0,"hitAllPlayers":false,"fuel":11.4,"timeMs":2799}
```

Respuesta del `201`:

```json
{ "match": { "id": "3b52912c-…", "recordedAt": "2026-12-14T01:46:42.014Z" },
  "unlocked": [ { "code": "ACH-001", "tier": 1 } ] }
```

`unlocked` trae **solo los niveles recién desbloqueados con esa
partida**; `[]` no es error. Unity lo parsea con `JsonUtility` y lo
loguea (`Partida guardada <id> | logros desbloqueados: N`).

> **Detalle de envolturas**: el backend envuelve en
> `{ success, data, error }`, pero el puente de Next responde en
> `{ ok, data }`. `APIManager` por eso **no** comprueba `success`:
> comprueba `data.match.id != null`, así funciona con las dos formas.

### 6.3 URL del emisor: mismo origen

`APIManager.Endpoint()`:

1. Lee `Application.absoluteURL` (en WebGL es la URL de la página).
2. Si es `http(s)://…`, usa `uri.GetLeftPart(UriPartial.Authority)` +
   `/api/matches` → **mismo origen que la página**.
3. Si no (p. ej. `file://`), cae a
   `https://transcendence-frontend-vert.vercel.app/api/matches`.

Por qué mismo origen:

- La sesión vive en una cookie `httpOnly`: solo se envía si la
  petición es del mismo origen → el puente puede leerla y poner el
  `Bearer` al backend.
- Sin CORS (la petición no "cruza" orígenes) y funciona igual en
  local (`localhost:5500`) y en producción sin cambiar nada.

### 6.4 Reintentos y semántica de "enviado"

```
intento 1 ──2xx──► éxito, se para (+ avisa a la web con match-saved)
    │
    ├─ 401 ──► sin sesión: avisa a la web (auth-required → login),
    │           no se reintenta (el body no es el problema)
    │
    ├─ 4xx ──► error definitivo, se para (no se reenvía el mismo body)
    │
    └─ 5xx / red ──► espera 2 s ──► intento 2 ──► … hasta 3
```

Reglas de `docs/LEADERBOARD.md` §2.6 que se implementan aquí:
mandar al terminar, no reenviar un `201`, reintentar con el mismo
body si la red falla, no mandar `level`.

### 6.5 Puente Unity → web (desde la build 1.2.31)

La web no puede leer dentro del canvas, así que Unity la avisa con
**eventos DOM** sobre `window` (ver `Assets/Plugins/WebGL/
MoonlanderBridge.jslib` + `Assets/Scripts/WebBridge.cs`):

| Evento (`detail`) | Cuándo lo emite Unity | Qué hace la web (`unity-game.tsx`) |
| --- | --- | --- |
| `moonlander:match-result` (JSON `{outcome,title,subtitle,points,multiplier,quality}`) | al terminar, tras el retardo del desenlace | pinta el modal de resultado con el estilo y el color de tema de la app |
| `moonlander:match-saved` (JSON `{matchId,unlocked:[{code,tier}]}`) | con el 201 del backend | completa el modal (SYNCED ✓ + logros); con el `matchId` y el `outcome` de `match-result` la web apunta cómo acabó (`PATCH /api/matches/:id/outcome`, `success` → `landed`) para el historial del perfil |
| `moonlander:telemetry` (JSON `{fuel,fuelMax,vSpeed,hSpeed,altitude,angle,vLimit,hLimit}`) | ~12 Hz mientras se vuela (`HUDController`) | mueve los indicadores + marca `telemetryLive` |
| `moonlander:auth-required` (sin detail) | con un 401 (sesión caducada a mitad de partida; el invitado no llega a mandar nada) | con sesión caducada: `router.push("/signin?next=/game")` |

`telemetryLive` (desde la build 1.2.38): `createUnityInstance`
resuelve —`ready`— y la escena tarda unos segundos más en arrancar.
Los indicadores, los botones táctiles y la propia pantalla de carga
esperan a la **primera telemetría** (la escena vive de verdad): así
no salen a cero ni se ve nada a medias entre `ready` y el juego.

**Sin splash "MADE WITH Unity"** (desde la build 1.2.39): el player
la trae apagada en `ProjectSettings.asset` y en el perfil
`Web - Desktop - Release` (`m_ShowUnitySplashScreen: 0`,
`m_ShowUnitySplashLogo: 0`) — hace falta re-apagarla en **los dos
sitios**, porque el perfil sobreescribe los ajustes globales al
construir. La pantalla que se ve durante la carga es la nuestra
(`unity-game.tsx`): fondo `void`, título en píxel con glow, barra de
progreso neón con % mientras descarga, y `INITIALIZING MODULE` con
puntos parpadeantes cuando ya solo falta arrancar la escena. Muestra
en `docs/img/13-loading.png`.

Fuera de WebGL (Editor) no hay página: `WebBridge` devuelve `false`
y Unity usa su panel uGUI de respaldo. `/game` no es ruta privada: el
invitado juega y la partida no se manda: mientras el juego está
montado, `unity-game.tsx` envuelve el `fetch` de la página (Unity
hace sus peticiones con él) y, sin sesión, contesta el
`POST /api/matches` con un 200 vacío sin que salga nada a la red. Así
no hay 401 ni errores en la consola; la web apunta la partida en el
navegador (`lib/guest-matches.ts`) y el modal dice GUEST — SCORE NOT
SAVED.

---

## 7. El paso de estado: de la tarjeta de la web al juego

Hay **cuatro estados** que la web le pasa a Unity, todos por el mismo
canal (`SendMessage` a la `APIManager`), todos con el mismo problema
de timing y la misma solución de reintentos:

| Estado | Método en Unity | Cuándo lo manda la web |
| --- | --- | --- |
| Modo (`landing`/`race`) | `SetMode(string)` | `pushState` a +1.2, +3.5, +6 y +9 s del READY (además del hash, §7.1) |
| Teclas | `SetBindings(json)` | al cambiar en OPTIONS + en cada `pushState` |
| Pausa | `SetPaused("1"/"0")` | al abrir/cerrar el menú, con reintentos en una ventana de 10 s (0, 250, 500, 1000…10000 ms) + en cada `pushState` |
| Reinicio | `Restart("…")` | botón RETRY del modal de resultado (§6.5) |
| Táctil | `SetTouch("accion:0/1")` | al pulsar/soltar cada botón o mover el joystick (§7.2) |

**Por qué reintentos**: al resolverse `createUnityInstance` la
escena **todavía no ha creado** la `APIManager` (en SwiftShader tarda
~2 s) y Unity descarta el mensaje con
`SendMessage: object APIManager not found!`. Cada envío se repite
hasta que la escena esté viva; en Unity, `SetPaused` y `SetBindings`
son **idempotentes** (comprueban si el estado ya es ese), así que los
que llegan de más no duplican logs ni efectos. `menuRef` y
`bindingsRef` mantienen el estado actual para que los reintentos
envíen el valor vigente y no el del closure viejo.

`SetPaused` usa `Time.timeScale = 0/1`: congela física **y**
`Time.time`, así que el tiempo en pausa no cuenta en el `timeMs` de
la partida.

### 7.1 El modo (detalle)

La web tiene dos modos y el backend dos modos, **con nombres
distintos**:

| Tarjeta en `/game` (id) | Título | `mode` del backend |
| --- | --- | --- |
| `endless` (MODE 01) | ENDLESS | `"landing"` |
| `time-attack` (MODE 02) | RACE | `"race"` |

El mapa vive en `unity-game.tsx`:

```ts
const backendMode = modeId === "time-attack" ? "race" : "landing";
```

Unity recibe el modo por **dos canales redundantes**:

1. **Hash de la URL (principal)** — antes de crear la instancia, la
   web escribe `#mode=landing` (o `#mode=race&seed=<N>` en carrera,
   con la semilla que manda el servidor) con
   `history.replaceState`. Unity lo lee en el momento del envío con
   `Application.absoluteURL.Contains("mode=race")` y la semilla con
   el parser de `TerrainGenerator` (§5.9). No depende de cuándo esté
   lista la escena: la URL ya está escrita.
2. **`SendMessage` (refuerzo)** — al terminar de cargar, la web llama
   `instance.SendMessage("APIManager", "SetMode", backendMode)`.
   Si el objeto aún no existe, Unity lo descarta en silencio y
   decide el hash. Si llega, `SelectedMode` gana.

Al cerrar el módulo la web limpia el hash (`clearModeHash`) para que
no quede un `#mode=` huérfano en la URL.

`ResolveMode()` en orden: `SelectedMode` si es válido → hash →
`"landing"` por defecto.

### 7.2 Entrada táctil (desde la build 1.2.38)

En móvil no hay teclado (`Keyboard.current == null`) y el
`LanderController` salía sin leer nada: ahora la entrada táctil se
suma (`OR`) a la de teclado en el mismo `Update`, sin salir antes
cuando no hay teclado.

- La web manda `SendMessage("APIManager", "SetTouch", "thrust:1")`
  (o `left`/`right`, `:0` al soltar); `APIManager.TouchLeft` /
  `TouchRight` / `TouchThrust` son estáticos como las teclas y
  sobreviven a la recarga de la escena.
- Solo se mandan **cambios** (pulsar/soltar, lado del joystick): a 60
  fps de pointermove, spamear `SendMessage` colgaría el puente.
- Al suspender (menú, modal) la web suelta todo sin mandar basura:
  así no queda un empuje pegado si se pausa con el dedo puesto.
- Ojo con `thrustInput`: se resetea a `false` al inicio de cada
  `Update` — antes solo se reasignaba con teclado, y sin él el primer
  empuje táctil quedaba pegado para siempre.

Salen **siempre** que el puntero principal es un dedo
(`(pointer: coarse)`, `useIsTouchDevice`: móvil y tablet) y nunca con
ratón, aunque la pantalla del portátil también sea táctil: no se pueden
apagar, porque en un móvil sin ellos no habría forma de jugar. Lo único
que se elige en CONTROLS es `TOUCH LAYOUT: BUTTONS/STICK` (en
`localStorage`), y esa fila solo sale en aparatos táctiles.

---

## 8. Integración con el frontend

### 8.1 `src/components/game/unity-game.tsx`

- Carga `build.loader.js` una sola vez (reutiliza el `<script>` si ya
  está, para sobrevivir al doble montaje de React StrictMode).
- `createUnityInstance(canvas, config, onProgress)` con las URLs en
  **crudo** (`build.data`, `build.framework.js`, `build.wasm`) — ver
  §9.2 por qué. Todas llevan `?v=<GAME_BUILD_VERSION>` y
  `productVersion` es esa misma constante: **OBLIGATORIO subir
  `GAME_BUILD_VERSION` en cada build que se copie a `public/`**.
  Unity cachea en IndexedDB por company+product+version y el
  navegador/CDN por URL; con la versión congelada el jugador recibe
  archivos viejos que no casan con el loader nuevo y sale
  MODULE FAULT (§12).
- **Modo inmersivo**: al montar añade `game-immersive` al `<body>`
  (CSS en `styles/game-immersive.css`: sin scroll, sin el dock de
  navegación ni el orbe del chat) y la sección se renderiza con
  **`createPortal(…, document.body)`** como hijo directo del body:
  así su `fixed inset-0` gana de verdad (sin portal, el `div.z-10`
  del layout encapsulaba su `z-60` en otro contexto de apilamiento
  y el pie de página se pintaba por encima del juego). El canvas
  usa `object-contain` para no distorsionarse. Al desmontar quita
  la clase. **Sin barra, sin footer, sin scroll: solo el juego.**
- **Pantalla completa**: `mode-select-screen` pide
  `document.documentElement.requestFullscreen()` **en el mismo gesto
  del clic a PLAY** (si se pide cuando Unity ya cargó, el navegador
  lo rechaza por no haber gesto reciente); al salir se llama a
  `exitFullscreen()`. Si el navegador la deniega, el modo inmersivo
  se apaña solo.
- **Menú de pausa**: botón **⏸** arriba a la derecha de la caja, al
  lado del de pantalla completa (sale cuando el runtime está listo).
  En el móvil es la única puerta al menú: allí no hay ESC.
  - **`ESC` abre el menú de pausa cuando está cerrado y lo cierra
    cuando está abierto** (clásico); durante una captura de tecla,
    ESC cancela la captura. **Sin fullscreen automático**: el
    navegador reserva ESC para salir del fullscreen y la tecla no
    llegaría a la página; el fullscreen es su propio botón (y la F).
  - El menú trae: `RESUME` (reanuda), `CONTROLS` y `EXIT TO MENU`
    (sale al menú del juego; si está en pantalla completa, sale de
    ella antes). Abrirlo pausa la partida (§7); el
    overlay cubre el canvas con `bg-void/90`.
- **CONTROLS** (`controls-panel.tsx`, el mismo panel que la sección
  CONTROLS de `/settings`): táctil (botones o joystick, solo en
  aparatos táctiles) y teclas. El estado vive en `src/lib/game-controls.ts`
  (`useGameControls`, un `useSyncExternalStore` sobre
  `localStorage`: `moonlander.bindings`,
  `moonlander.touch-layout`), así que lo que se cambia en ajustes lo
  lee el juego al arrancar. Captura con `event.code` (tecla física,
  layout-independiente), chips por ranura con «PRESS…», `RESET KEYS`
  a defaults; la captura escucha en fase de captura y corta el
  evento, para que el juego no vea ese ESC ni esa F. Cada cambio de
  teclas se envía a Unity (`SetBindings`). **Los duplicados se
  intercambian**: asignar una tecla ya usada la permuta con la
  desplazada, así ninguna tecla manda en dos acciones.
- Estados que pinta: barra de progreso de carga, `MODULE FAULT` si
  algo falla, diálogo `PAUSED`/`CONTROLS` (teclas + táctil).
- Al desmontar: `instance.Quit()` + limpieza del hash del modo y de
  la clase del body.
- Props: `modeId` (tarjeta elegida) y `onClose`.
- **Indicadores** (`game-instruments.tsx`): cuatro cajas arriba con el
  marco de los botones de pausa y pantalla completa — DESCENT y
  SIDEWAYS (número y barra con marca en el límite), ALTITUDE y FUEL
  (10 bloques). En rojo solo el número/barra que pasa del límite y el
  combustible con ≤ 25 %. Rejilla a 8 px del borde y 8 px entre
  cajas, alineada con esos botones: dos filas en caja estrecha (móvil),
  una en ancha (container query sobre la caja del juego). Ya no
  usa `angle` (la inclinación se ve en la nave). Vive
  de la telemetría (§6.5) y solo aparece con `ready && telemetryLive`
  —nunca sobre la carga ni sobre el arranque de la escena— y por
  debajo del menú/modal.
- **Controles táctiles** (`touch-controls.tsx`, desde la build
  1.2.38): `↺ ↻ + ▲` (girar y empujar) o joystick + `▲`, con `pointer` events y
  multitoque. Solo mandan cambios a Unity (§7.2) y se sueltan al
  suspender. Visibles siempre en aparato táctil, nunca sin él.
- **Modal de resultado** (desde la build 1.2.31): escucha los tres
  eventos del puente (§6.5). Al llegar `match-result` pinta el modal
  (`wire glow-ring`, titular en neón/fuego/alerta según desenlace,
  subtítulo, logros si los hay, estado SYNCING/SYNCED) con RETRY
  (`SendMessage("Restart")` + esconde el modal) y EXIT TO MENU.
  Con `auth-required`: si se juega como invitado, el modal enseña
  GUEST — SCORE NOT SAVED y un botón SIGN IN TO SAVE SCORES; si había
  sesión (caducó a mitad de partida), redirige a `/signin?next=/game`.
- **`/game` se puede jugar como invitado**: no está en `PRIVATE` de
  `proxy.ts` ni en `PRIVATE_PATHS` de `auth-provider.tsx` (hay que
  mantener las dos listas en sincronía).

### 8.2 `mode-select-screen.tsx` / `SplitHero`

Dos mitades (ENDLESS / RACE) con sus botones PLAY. `launched` decide
qué módulo se monta; **mientras se juega el héroe desaparece por
completo** (el módulo es la página). `UnityGame` se monta con
`key={launched}` → cambiar de modo **destruye y recrea** la instancia
de Unity (estado C# fresco). Sin fullscreen automático: el navegador
se queda con ESC en fullscreen y rompería el menú de pausa; el modo
inmersivo ocupa la pantalla entera sin él.

### 8.3 El puente `src/app/api/matches/route.ts`

- `tokenOrNull()` → si no hay cookie de sesión → `401` (igual que
  `/api/friends`).
- `toPayload()` valida en espejo del `recordMatchSchema`: `mode` de la
  enumeración, `timeMs > 0`, el resto opcional con números ≥ 0
  (`asteroidsDestroyed`/`playerHits` enteros), booleano para
  `hitAllPlayers`, **y `fuel`** (añadido el 14/12/2026: antes la
  clave se descartaba y el backend guardaba 0).
- Las claves desconocidas **no se reenvían** (el backend es estricto:
  una clave extra daría `400`).
- Reenvía con `Bearer <accessToken>` y devuelve la respuesta con
  `201` tal cual — Unity solo espera un `2xx`.

---

## 9. Build: perfiles, comando y la trampa de Brotli

### 9.1 Perfiles de build

En `Assets/Settings/Build Profiles/` hay cuatro (Unity 6 usa *Build
Profiles* en vez de la configuración de build antigua):

| Perfil | Uso |
| --- | --- |
| **`Web - Desktop - Release`** | ✅ **el que usa este proyecto** (release, sin desarrollo) |
| `Web - Desktop - Development` | con depuración/símbolos |
| `Web - Mobile - Release` / `- Development` | variante móvil |

Listarlos: `unity build . --list-profiles`.

### 9.2 El comando de build (el bueno)

```bash
export PATH="$HOME/.unity/bin:$PATH"
cd frontend/game/MoonLander

unity build . \
  --profile "Web - Desktop - Release" \
  --output ./build \
  --allow-dirty-build \
  --format json
```

| Flag | Por qué |
| --- | --- |
| `--profile` | el build de WebGL **exige** perfil o `--execute-method` |
| `--output ./build` | salida a la carpeta `build/` del proyecto (donde siempre ha estado) |
| `--allow-dirty-build` | el repo tiene cambios sin commitear mientras se construye; sin este flag puede negarse |
| `--format json` | resultado machine-readable (`success`, `logFile`, `errors`…) |

- Primera build: **importa el proyecto entero** (minutos). Siguientes:
  incremental (compila solo lo cambiado).
- El log completo queda en
  `Logs/build-Web - Desktop - Release-<timestamp>.log` — es lo
  primero que hay que mirar si falla.
- El resultado también escribe `build/unity-build.provenance.json`
  (metadatos de la build; **no se versiona**, borrarlo).

### 9.3 Compresión desactivada (15/12/2026)

El perfil `Web - Desktop - Release` lleva
`webGLCompressionFormat: Disabled` (`2`): la build escribe
`build.data`, `build.wasm` y `build.framework.js` **en crudo**, sin
archivos `.br`.

Por qué:

1. La web sirve siempre los archivos en crudo: `unity-game.tsx` usa
   esas URLs y `next dev` **no** añade `Content-Encoding: br` (el
   loader de Unity falla con *"still brotli-compressed… web server
   did not specify Content-Encoding"*), y los navegadores solo
   aceptan `br` sobre HTTPS.
2. Comprimir para descomprimir a mano era **tiempo muerto**: el
   Brotli del wasm se llevaba **~173 s de cada build** (de ~480 s en
   total) y encada build había que pasar el `node -e` de
   descompresión y borrar los `.br`.

Con esto el flujo es: `unity build …` → copiar los 4 archivos a
`public/` → subir `GAME_BUILD_VERSION`. Sin `.br`, sin `node -e`,
sin `rm *.br`.

**Señal de alarma** (sigue vigente): si
`grep -c "APIManager" build.data` da `0`, te has llevado un
`build.data` viejo a `public/`.

> **Alternativa futura (no implementada)**: volver a Brotli
> (`webGLCompressionFormat: 0`) y servir `.br` de verdad — cambiar
> las URLs del loader a `.br` y añadir en `next.config.ts` un
> `headers()` con `Content-Encoding: br` para
> `/unity/moonlander/Build/*.br`. Aterrizaría el wasm en ~6,4 MB,
> pero exige verificar dev + Vercel.

### 9.4 Copiar a `public/` (paso obligatorio)

```bash
cd frontend/game/MoonLander
cp build/Build/build.data build/Build/build.framework.js \
   build/Build/build.loader.js build/Build/build.wasm \
   ../../public/unity/moonlander/Build/
```

> ⚠️ Desde `MoonLander/`, `public/` es `../../public/` (dos niveles),
> no `../../../` — error fácil de cometer.

**Verificación antes de dar por buena la copia:**

```bash
grep -c "Enviando resultado" ../../public/unity/moonlander/Build/build.data  # debe ser 1
grep -c "APIManager" ../../public/unity/moonlander/Build/build.data          # debe ser ≥ 1
```

(Los strings C# viven en `build.data`, no en el wasm.)

Los 4 archivos de `public/unity/moonlander/Build/` **están
versionados** en git; hay que commitearlos junto con los de
`game/MoonLander/build/Build/` (también versionados).

---

## 10. Recetas: cómo hacer cada tarea

### 10.1 Cambiar algo del juego y publicarlo (flujo completo)

1. Editar el/los `.cs` en `Assets/Scripts/`.
2. Build (§9.2) → mirar `success: true`. Con `incrementalIl2cppBuild`
   activo, un cambio en un `.cs` tarda ~65 s (antes ~8 min).
3. Borrar `unity-build.provenance.json` (ya no hay `.br`: la
   compresión está desactivada, §9.3).
4. Copiar a `public/` (§9.4) + greps de verificación.
5. Probar en local: `npm run dev` en `frontend` → `/game` → jugar.
6. Commit de: scripts + `build/Build/*` + `public/…/Build/*`
   (+ `Data/Plugins/lib_burst_generated.wasm` si cambió).
7. Push a `feature/game`.

### 10.2 Añadir un campo nuevo al payload

Tres sitios, en este orden:

1. **Unity**: campo público nuevo en `MatchPayload` (APIManager.cs) y
   rellenarlo en `GameManager.SendResult`.
2. **Puente**: `MatchPayload` TS + validación + reenvío en
   `src/app/api/matches/route.ts` (olvidarlo = el backend nunca lo
   recibirá; pasó con `fuel`).
3. **Backend**: añadirlo a `recordMatchSchema` (`.strict()`) y a la
   tabla. *Requiere tocar el backend — coordinar con su dueño.*

### 10.3 Añadir un script nuevo

1. Un archivo `.cs` por `MonoBehaviour`, **con el mismo nombre que la
   clase** (§15).
2. Si necesita referencias de escena: `[SerializeField] private …` y
   arrastrar en el Editor — o resolverlas en runtime con
   `FindAnyObjectByType<T>()` para no tocar la escena (como hace
   `GameManager` con el lander).
3. Si la web debe hablarle: crear el objeto en runtime con nombre
   predecible (patrón de `APIManager.Ensure()`).

### 10.4 Cambiar el mapeo de modos

- Tarjetas/títulos: `src/data/modes.ts`.
- Id → `mode` del backend: `unity-game.tsx` (`backendMode`).
- Interpretación en juego: `APIManager.ResolveMode()`.

### 10.5 Reinstalar Unity en otra máquina

§2 completa + §3 (licencia) + comprobar que `ProjectVersion.txt`
pide la misma versión.

### 10.6 Ejecutar el juego sin la web (Editor)

Abrir el proyecto en el Editor (`unity open frontend/game/MoonLander`
o desde Unity Hub) y Play. Ojo: en el Editor `Application.absoluteURL`
no es una URL web → `Endpoint()` caerá al fallback de Vercel; para
probar el guardado en local, usar la web (§11).

---

## 11. Verificación end-to-end (E2E)

Se verificó el flujo completo con **Playwright + Chromium headless**
(el 14/12/2026). Metodología reproducible:

### 11.1 Requisitos

```bash
# terminal 1 — backend local (escribe en Supabase remoto)
cd backend && npm run start:dev          # :3000

# terminal 2 — frontend local
cd frontend && npm run dev               # :5500 (puerto de package.json)

# cuenta de prueba (una sola vez)
curl -X POST http://localhost:3000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"e2e.moonlander@test.local",
       "password":"MoonLander2026","name":"E2E Pilot"}'
```

### 11.2 El guion (esqueleto funcional)

```python
# python3 (Playwright instalado en el sistema)
from playwright.sync_api import sync_playwright
import json, time

with sync_playwright() as p:
    b = p.chromium.launch(headless=True,
        args=["--enable-unsafe-swiftshader", "--use-angle=swiftshader"])
    page = b.new_context(viewport={"width":1440,"height":900}).new_page()

    match = {"status": None, "sent": None}
    page.on("response", lambda r: (
        match.update(status=r.status, sent=r.request.post_data)
        if "/api/matches" in r.url and r.request.method == "POST" else None))
    page.on("console", lambda m: print("unity:", m.text[:220]))

    # 1) sesión por la UI (deja la cookie httpOnly)
    page.goto("http://localhost:5500/signin", wait_until="networkidle")
    page.get_by_role("button", name="SIGN IN WITH EMAIL").click()  # abre el formulario
    page.fill("#username", "e2e.moonlander@test.local")
    page.fill("#password", "MoonLander2026")
    page.get_by_role("button", name="SIGN IN", exact=True).click()
    page.wait_for_url(lambda u: "/signin" not in u, timeout=30_000)

    # 2) lanzar ENDLESS (izquierda) o RACE (derecha)
    page.goto("http://localhost:5500/game", wait_until="networkidle")
    page.locator('article[data-side="left"]').get_by_role(
        "button", name="PLAY").click()

    # 3) esperar a que Unity esté listo (el texto del pie)
    page.get_by_text("SCORE SYNC ACTIVE").wait_for(timeout=180_000)

    # 4) sin input el lander cae y choca solo → FinishLanding → POST
    deadline = time.time() + 240
    while match["status"] is None and time.time() < deadline:
        page.wait_for_timeout(1000)

    assert match["status"] == 201, match
    b.close()
```

Notas de oro de estas pruebas:

- **`--enable-unsafe-swiftshader`** es obligatorio: sin él Chromium
  headless no da contexto WebGL.
- El crash solo ocurre en ~2.6 s: **sin input basta con esperar**.
- Para `fuel > 0` hace falta pulsar ↑ **repetidamente** tras `ready`
  (una sola pulsación puede caer fuera de la ventana de vuelo, y si
  la tecla se mantiene antes de que Input System arranque no genera
  evento nuevo). Ver §12.9.
- `request.post_data` puede venir `None`; el payload completo está en
  la consola Unity (`Enviando resultado: {...}`) — usar esa fuente.

### 11.3 Qué se verificó (resultado real)

| Prueba | Evidencia |
| --- | --- |
| ENDLESS → 201 | `match.id = 3b52912c-4f0e-42af-bbb7-504682861c8a` |
| Payload correcto | consola Unity: `{"mode":"landing","maxSpeed":4.179…,"avgSpeed":2.262…,"distance":5.838…,"timeMs":2579,…}` |
| Fila en BD | `select * from matches where user_id='38fbe427-…'` → mismos valores exactos, `created_at = 01:46:42.014` |
| Logros por usuario | `achievement_progress`: ACH-001=4.179, ACH-002=2.262, ACH-004=5.838 (mismo segundo) |
| RACE | payload `"mode":"race"` → 201 (`82676877-…`, `5e210793-…`) |
| Combustible | payload `"fuel":11.4` → 201 (`2878dfea-…`) |
| Consola limpia | sin `pageerror` durante la sesión |

---

## 12. Solución de problemas (errores reales y sus arreglos)

### 12.1 `error CS0103: The name 'UriAuthority' does not exist`

**Causa**: `Uri.GetLeftPart(...)` necesita el enum `UriPartial`:
escribí `UriAuthority` en vez de `UriPartial.Authority`.
**Arreglo**: `uri.GetLeftPart(UriPartial.Authority)`.
**Lección**: si el build falla en segundos con errores de
compilación, mirar el `errors[]` del JSON o el log — la primera línea
es el problema real (puede venir acompañada de warnings que distraen).

### 12.2 `warning CS0618: FindFirstObjectByType is obsolete`

No rompe, pero en Unity 6 está obsoleto (depende del orden de IDs).
**Arreglo**: `FindAnyObjectByType<LanderController>()`.

### 12.3 Build OK pero el juego no envía nada / ejecuta código viejo

Síntoma: `grep "APIManager" build.data` → `0`.
**Causa**: los archivos de `build/Build/` son de una build anterior
(ya no hay trampa de Brotli: la compresión está desactivada, §9.3).
**Arreglo**: recompilar (§9.2), copiar de nuevo (§9.4) y volver a
verificar los greps.

### 12.4 `NOT_SIGNED_IN` / `LICENSE_NOT_ACTIVE` / `Terms…`

Falta login, licencia o términos → §3. `unity license status` y
`unity terms status` dicen cuál falta.

### 12.5 `'install' is not supported by the native Unity Hub`

El Hub 4.x ya no instala por CLI. **Arreglo**: usar la Unity CLI
nueva (`curl -fsSL https://unity.com/install.sh | bash`, §2.1).

### 12.6 `Este directorio no existe` al hacer `editors install-path --set`

El directorio tiene que existir antes: `mkdir -p …` y reintentar.

### 12.7 Los tests del backend fallan en masa (415/612)

**Causa**: contención de CPU — 37 suites de Jest en paralelo con el
build de Unity (Roslyn + Brotli) al 100 %: los `beforeAll` de la BD
de test expiran.
**Arreglo**: relanzar con pocos workers y sin build concurrently:
`npx jest --maxWorkers=2` → **611/612** (el único fallo, un test de
`chat.gateway`, pasa solo al reejecutar la suite: era flaky).
**Lección**: un fallo masivo de suites que "no tocas" es casi siempre
entorno, no código — reejecuta UNA suite sola antes de alarmarte.

### 12.8 `Fuel` llega siempre 0 en pruebas automatizadas

**Causa doble**: (a) el lander choca a los ~2.6 s y si la pulsación
cae después, los controles ya están congelados (`Freeze()`); (b) si
mantienes la tecla **antes** de que Input System registre el teclado,
no se genera un evento nuevo y `isPressed` nunca se pone a `true`.
**Arreglo probado**: tras `ready`, pulsar ↑ en ráfagas cada 300 ms
durante varios segundos (§11.2). Con eso: `"fuel":11.4`.
**En un navegador real no ocurre** (el jugador pulsa durante todo el
vuelo); era un artefacto del test.

### 12.9 Playwright dice `post_data: None`

El body de la petición no siempre se captura. Usar la consola Unity
(`Enviando resultado: {...}`) como fuente del payload — siempre está.

### 12.10 Basura que Unity deja en el repo

| Artefacto | Qué hacer |
| --- | --- |
| `Assets/Resources/PerformanceTestRun*.json` | borrar (los genera algo del build, no aportan) |
| `MoonLander.slnx` "modificado" | solo cambian fin de línea (LF↔CRLF): `git checkout -- …` |
| `build/unity-build.provenance.json` | borrar; no se versiona |
| `Library/`, `Logs/` | ya ignorados; no tocar |
| `AGENTS.md` / `CLAUDE.md` en `frontend/` | los genera `next dev` (ver su cabecera); **commitearlos** mantiene el árbol limpio |

### 12.11 `MODULE FAULT` / el loader no arranca

1. Mirar la consola del navegador (F12): el loader loguea el error
   con detalle.
2. ¿Los 4 archivos de `public/…/Build/` son de la MISMA build?
   (mezclar loader viejo con wasm nuevo falla).
3. ¿La config de `unity-game.tsx` apunta a los nombres que existen?
4. Errores de `Content-Encoding` → §9.3 (jamás servir `.br` como
   crudo ni al revés).

---

## 13. Glosario de conceptos de Unity usados

| Concepto | Qué es / cómo se usa aquí |
| --- | --- |
| **MonoBehaviour** | la clase base de todo lo que se cuelga de un GameObject. Registra callbacks de ciclo de vida |
| **GameObject / componente** | todo objeto de escena es un contenedor; la comportamiento vive en componentes (`AddComponent<T>()`) |
| **Ciclo Awake → Start → Update/FixedUpdate → LateUpdate** | `Awake` (init, antes que nadie), `Start` (arranque, ya hay todos los `Awake`), `Update` (cada frame, lógica/inputs), `FixedUpdate` (fijo, física), `LateUpdate` (tras todo, cámaras) |
| **`[SerializeField] private`** | expone un campo al Inspector sin hacerlo público |
| **`[Header("…")]`** | agrupación visual en el Inspector |
| **Escena (`.unity`)** | el grafo de objetos; aquí solo hay una (`MainScene`) |
| **`SceneManager.LoadScene`** | recarga la escena entera = reinicio total de partida |
| **Rigidbody2D / colisiones 2D** | física 2D; el lander es un rigidbody con `OnCollisionEnter2D` |
| **`EdgeCollider2D`** | colisor de línea (el terreno y las plataformas) |
| **LineRenderer** | dibuja una polilínea (el terreno) |
| **URP** | Universal Render Pipeline (el render de este proyecto) |
| **TextMeshPro (TMP)** | texto de alta calidad (HUD, etiquetas) |
| **Input System** | paquete moderno de entradas (`Keyboard.current`); distinto del Input Manager clásico |
| **WebGL** | target de build: el juego corre en el navegador vía wasm |
| **wasm (WebAssembly)** | el código C# compilado que ejecuta el navegador |
| **`build.data`** | archivo binario con assets + metadatos .NET (aquí viven los strings C#) |
| **Build Profile** | asset Unity 6 que encapsula objetivo/escena/ajustes de build |
| **Brotli (`.br`)** | compresión de los artefactos (§9.3) |
| **Burst** | compilador AOT de Unity; genera `lib_burst_generated.wasm` |
| **`JsonUtility`** | serializador JSON de Unity (payload y respuesta) |
| **`UnityWebRequest`** | cliente HTTP de Unity (el envío) |
| **`SendMessage` (JS↔Unity)** | la web llama a un método de un GameObject de la escena |
| **`Application.absoluteURL`** | en WebGL, la URL de la página (de aquí sale el origen y el modo) |
| **Corutina (`IEnumerator` + `yield`)** | asíncrono cooperativo: el envío cede frame mientras espera la respuesta |
| **`DontDestroyOnLoad` / singleton** | patrón de objeto que sobrevive recargas (aquí no hace falta: `Ensure()` lo recrea) |
| **Editor / batchmode** | el Editor de Unity ejecutado sin GUI para builds automáticas |

---

## 14. Referencia de comandos de la Unity CLI

Binario: `~/.unity/bin/unity` (v1.3.0). Todos aceptan
`--format json`.

```bash
# ── Estado ─────────────────────────────────────────────
unity editors --installed            # editores instalados + módulos
unity editors verify 6000.6.0f1      # archivos íntegros
unity editors install-path           # dónde se instalan
unity auth status                    # sesión
unity license status                 # licencia (exit 4 si no activa)
unity terms status                   # términos del Editor
unity status --until-ready --project-path <proj>  # editor en marcha?

# ── Instalación ────────────────────────────────────────
unity install 6000.6.0f1 -m webgl --accept-eula --yes --set-default
unity editors module add 6000.6.0f1 --module webgl   # añadir módulo

# ── Licencia / sesión ──────────────────────────────────
unity auth login                     # abre navegador
unity license activate --personal --accept-eula
unity terms accept 6000.6.0f1 --yes

# ── Build ──────────────────────────────────────────────
unity build . --profile "Web - Desktop - Release" \
     --output ./build --allow-dirty-build --format json
unity build . --list-profiles        # perfiles disponibles
unity build . --list-targets         # targets válidos

# ── Utilidades ─────────────────────────────────────────
unity recompile <project>            # compilar sin build (Editor abierto)
unity run <project> -- -executeMethod Algo.Haz   # batch genérico
unity commands --grep license        # buscar comandos (¡no grep a mano!)
unity self-update --check            # actualizar la CLI
```

Pitfalls de la CLI:

- `--batchmode/-quit/-projectPath` están **reservados** en `unity run`
  (los gestiona ella); pasarlos tras `--` falla con exit 6.
- Los confirmation flags (`--yes`) son por comando, no globales.
- El skill oficial de la CLI está en
  `~/.claude/skills/unity-cli/SKILL.md` con referencias por grupo
  (`editors-install.md`, `auth-license-cloud.md`,
  `build-run-test.md`…).

---

## 15. Convenciones de código

1. **Un `MonoBehaviour` por archivo, nombre = clase.** No es
   estética: un segundo `MonoBehaviour` en el mismo `.cs` puede
   compilar en Editor y **romper el player en runtime** con un error
   que señala la escena.
2. **Comentarios en español**, en prosa, explicando el *por qué* (no
   el *qué*). Los docs del backend además usan bloques bilingües
   `EN:/ES:` en JSDoc; en C# aquí se mantiene español.
3. **`[SerializeField] private`** por defecto; `public` solo para API
   de otros scripts (`Fuel`, `Velocity`, `SendMatch`…).
4. **No editar `MainScene.unity` a mano** si se puede evitar: crear
   objetos en runtime (`APIManager.Ensure()`) o resolver referencias
   con `FindAnyObjectByType`.
5. **Nombres de objeto generados** con prefijo (`Generated_*`) para
   poder limpiar/regenerar sin borrar nada del Editor.
6. **Todo lo que el backend espera se valida en dos sitios** (C# y el
   puente TS) — cambiar uno sin el otro rompe en silencio.
7. Los artefactos de build se versionan (son la fuente de verdad de
   lo que corre en producción); la caché del Editor no.

---

## 16. Preguntas frecuentes

**¿Por qué no se envía la partida al cerrar el navegador a mitad?**
Porque solo se envía en `FinishLanding` (fin real de partida). Si el
jugador cierra el módulo antes de chocar, no hay resultado que enviar
— la partida no terminó. Si algún día se quiere "abandonar y guardar",
habría que llamar a `SendResult` desde un nuevo hook de cierre.

**¿Y si la red falla?**
Hasta 3 intentos con 2 s de espera y el mismo body. Si agota, Unity
loguea el error y la partida se pierde (no hay cola local persistente
— sería el siguiente paso: guardar en `PlayerPrefs` un "pendiente de
enviar" y reintentar al arrancar).

**¿Se puede registrar una partida en nombre de otro usuario?**
No: el `user_id` sale del token de sesión (cookie → puente →
`Bearer`). Unity nunca manda credenciales.

**¿Por qué el leaderboard no se tocó?**
Alcance acordado (14/12/2026): solo guardado. El backend ya tiene
`GET /api/leaderboard` listo y la web sigue con datos mock; cuando se
quiera, el flujo está documentado en `backend/docs/LEADERBOARD.md` §5.

**¿Puedo cambiar la dificultad/gravidad?**
Gravedad: `GameManager.Awake` (`Physics2D.gravity`, −1.62 = lunar).
Límites de aterrizaje: campos serializados de `GameManager` en el
Inspector. Terreno: campos de `TerrainGenerator` (semilla, nº de
plataformas, anchos).

**¿Cómo se reproduce una partida exacta?**
El mapa ya es fijo (`DefaultMapSeed` en `TerrainGenerator`): cada
arranque genera el mismo terreno. Para otro mundo concreto, pon
`randomSeed` ≠ 0 en el Inspector; `randomizeEachRun` vuelve a
aleatorizarlo.

**¿Dónde están los logros y cómo se desbloquean?**
Catálogo en la tabla `achievements` (backend), progreso en
`achievement_progress`; el backend los calcula en cada
`POST /api/matches` y devuelve `unlocked[]`. Guía completa:
`frontend/docs/LOGROS.md`.

**¿Este build es el que corre en producción?**
Corre en la web desde que se hace push de `public/unity/moonlander/Build/*`
y Vercel despliega la rama con la web (`main` en producción;
`feature/game` para revisión). La rama `feature/game` incluye el build
del 14/12/2026.

---

*Documento vivo: si cambias el flujo de partidas, el build o los
mapeos de modo, actualiza la sección correspondiente. Última revisión:
14 de diciembre de 2026.*
