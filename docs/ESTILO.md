# Estilo: tipografía, color y temas

Todo lo visual de la web sale de un mismo sistema: fondo negro
espacial, retícula fina, tipografía píxel y **un** color de acento
que elige el usuario. Este documento es el mapa; el detalle fino vive
en los comentarios de [`src/app/globals.css`](../src/app/globals.css)
y en cada `src/styles/*.css`.

![Ajustes: los 8 acentos neón y el interruptor de movimiento](img/07-settings.png)

## 1. Identidad: negro, retícula y cristal de recreativa

- **Base** (`@theme` en `globals.css`): `--color-void` `#000000` de
  fondo, `--color-vector` `#f2feff` texto principal, y los grises
  apagados `--color-vector-dim` `#6e8f97`, `--color-vector-mid`
  `#3a5a62`, `--color-vector-off` `#4a4f52` (sin tinte, para lo
  apagado de verdad) y `--color-vector-line` `#23282b` (la retícula:
  bordes de prácticamente todas las cajas, vía la utilidad `wire`).
- **Starfield**: cielo de estrellas fijo tras la página
  (`Starfield`, SVG a pantalla completa, `pointer-events: none`).
- **Cristal CRT** (`.crt-glass` en `src/styles/avatars.css`, un
  `div` en `layout.tsx`): scanlines finas y viñeta suave sobre
  **toda** la página (`position: fixed`, `z-index: 60`), sin parpadeo
  y sin tocar el puntero. Estático a propósito: pasar este ajuste
  no lo mueve.

La estructura (textos, líneas, titulares) va **siempre en blanco
fijo**. El color nunca tiñe la página entera: tiñe los toques (ver
§4). Los únicos colores fuera del tema elegido son los semánticos
fijos de `globals.css`, y cada uno significa siempre lo mismo:

| Token | Valor | Significado |
| --- | --- | --- |
| `--color-alert` | `#ff3b52` | error, crash |
| `--color-fire` | `#ff7a1a` | fuego del propulsor |
| `--color-pickup` | `#ffd21f` | lo que puntúa |
| `--color-friend` | `#4dff4d` | «en línea» / dock SOCIAL |
| `--color-cog` | `#9d4dff` | dock SETTINGS |

## 2. Tipografía: tres voces, tres trabajos

Cargadas con `next/font/google` en `src/app/layout.tsx` (subset
latin, auto-hospedadas por Next) y expuestas como tokens `--font-*`
en `@theme`:

| Fuente | Token Tailwind | Peso | Dónde |
| --- | --- | --- | --- |
| Rajdhani | `--font-vector` → `font-vector` | 300–600 | texto normal, párrafos, titulares (con `tracking-title`) |
| Silkscreen | `--font-pixel` → `font-pixel` | 400, 700 | etiquetas, botones, HUD: mayúsculas pixel |
| Press Start 2P | `--font-pixel-case` → `font-pixel-case` | 400 | lo que se escribe y se lee tal cual: campos, nombres, chat |

Silkscreen no tiene minúsculas propias (las «minúsculas» son
versales pequeñas), por eso lo tecleado va en Press Start 2P, que
sí las tiene: `Test.User` no es `test.user`.

Las utilidades de caja (`@utility` en `globals.css`) fijan el
tamaño y el tracking de cada voz; son el vocabulario habitual de
botones y etiquetas:

- `hud`: Silkscreen 13 px, `letter-spacing: 0.24em`, uppercase,
  700. `-webkit-font-smoothing: none` —el píxel se lee nítido o no
  se lee; el antialiasing de sistema lo emborrona en gris—.
- `hud-label`: `hud` en `--color-vector-dim` con halo tenue.
- `hud-chip`: `hud` pequeño (10 px, `0.14em`) para rejillas de
  marcas bajo botones (el dock).
- `pixel-case`: Press Start 2P 13 px con caja real.
- `hud-value`: números del HUD con `tabular-nums` (que no bailen al
  cambiar).
- `wire`: borde de retícula sobre vacío (la caja estándar).

## 3. Los 8 temas: el acento es el toque

Definidos en [`src/data/themes.ts`](../src/data/themes.ts)
(`id`, `label`, `neon`, `soft`, `deep`, `line`). El tema por
defecto es **`mono`** (blanco sobre negro, el arcade original). El
resto no tiñe la página: añade su toque sobre la misma base blanca
y negra. Así que «MONO» es blanco y los otros siete colores solo
aparecen en selecciones, focos, estados activos y halos — comprar
un acento no obliga a leer la página entera en ese color.

| id | Etiqueta | `neon` | `soft` | `deep` | `line` |
| --- | --- | --- | --- | --- | --- |
| `mono` | MONO | `#f2feff` | `#ffffff` | `#1d2123` | `#23282b` |
| `magenta` | MAGENTA | `#ff2bd6` | `#ffa8f0` | `#4a0739` | `#3c0a30` |
| `cyan` | CYAN | `#22e5ff` | `#8df4ff` | `#06414f` | `#0e333c` |
| `lime` | LIME | `#4dff4d` | `#bdffbd` | `#0d3a0d` | `#0c2c0c` |
| `amber` | AMBER | `#ffa62b` | `#ffd9a8` | `#452600` | `#331c05` |
| `crimson` | CRIMSON | `#ff2d3d` | `#ffa0a8` | `#45060d` | `#33060b` |
| `violet` | VIOLET | `#9d4dff` | `#d9bcff` | `#2a0a4f` | `#21093b` |
| `acid` | ACID | `#eaff2e` | `#f8ff9c` | `#3d3a05` | `#2d2b05` |

De `--color-neon` se derivan por `color-mix` los halos
(`--glow-faint` 12 %, `--glow-soft` 30 %, `--glow-mid` 55 %,
`--glow-strong` 80 %) y de ahí salen las utilidades `glow-text`,
`glow-ring`, `glow-bar` y `glow-drop`. Redefinir `--color-neon`
basta para que todo lo anterior siga al tema.

## 4. Cómo se aplica un tema (sin parpadeo)

La fuente de la verdad es la cuenta: `profiles.theme` (y
`avatar_shape` / `avatar_eyes`) en el backend. El camino de un
cambio es:

1. **Ajustes** (`SettingsPanel`): eliges acento/forma/ojos/movimiento.
2. `SettingsProvider` pone `data-theme` en el `<html>` al instante
   y guarda también en `localStorage` (`ll.settings`, con el `id`
   del dueño dentro).
3. Con sesión, un `PATCH /api/auth/settings` (con debounce: un
   `PATCH` por ráfaga de cambios, no uno por clic) persiste el
   tema en el backend, así sigue al piloto a otro navegador.
   Sin sesión (invitado) todo queda en `localStorage`.
4. Al cargar: el servidor ya pinta el `data-theme` de la cuenta en
   el primer HTML (`layout.tsx` lee la sesión), y el script
   `settingsScript` (antes de hidratar) aplica lo de
   `localStorage` si aún no hay tema. En cuanto la sesión responde,
   el provider comprueba el dueño: si lo guardado no es de quien
   acaba de entrar, se descarta entero (nadie hereda el tema de
   otra cuenta en el mismo navegador).

Dos consecuencias de cómo está montado el CSS:

- Cada bloque `[data-theme="…"]` redeclara las variables del acento
  **sobre cualquier elemento** con ese atributo, no solo el
  `<html>`. Por eso un `div` con su `data-theme` propio hace que
  el avatar de cada piloto (`PilotMark` en chat, amigos y ranking)
  se pinte con **su** acento y no con el de quien lo está mirando.
- La pantalla del juego y su modal de resultado son React
  (`text-neon`, `border-neon`, halos), así que heredan el acento
  igual que el resto de la web. El interior del canvas de Unity es
  otro mundo: lo pinta el build (ver [`UNITY.md`](UNITY.md)).

## 5. Movimiento reducido

El ajuste **REDUCIR MOVIMIENTO** de Ajustes pone
`data-motion="reduced"` en el `<html>`. Cada pieza animada tiene
su regla de apagado, y además varias respetan la media query
`prefers-reduced-motion` del sistema (dock, lander del hero,
tiles de logros, tarjetas de selección, split hero). El propio
texto del ajuste lo resume: desactiva parpadeos, transiciones y el
scroll suave (`scroll-behavior: smooth` de `html`). Ejemplo tipo:
el lander del hero deriva 8 px en 5 s (`hero-drift`) y con
movimiento reducido se queda quieto.

## 6. Dónde vive el CSS

Tailwind CSS 4 (vía `@tailwindcss/postcss`): sin `tailwind.config`,
todo es CSS — `@import "tailwindcss"`, los tokens en `@theme` y
las utilidades locales con `@utility`, todo en
[`src/app/globals.css`](../src/app/globals.css). Lo que necesita
selectores coordinados (estados, `clip-path`, keyframes) va en
`src/styles/`, importado al final de `globals.css`:

| Fichero | Qué lleva |
| --- | --- |
| `split-hero.css` | el corte diagonal de Modos; la costura se mueve con el hover (solo se escribe una vez: mitades, padding, chevrones) |
| `game-hero.css` | portada: lander flotante, la fila de pilotos del hero |
| `game-immersive.css` | la pantalla del juego: caja 16:10 del canvas, menú, leyenda de controles |
| `dock.css` | el dock de navegación (magnificación por distancia al cursor) y la navegación móvil |
| `avatars.css` | el cristal CRT a pantalla completa |
| `eye-tracker.css` | los ojos del avatar que siguen al cursor |
| `achievements.css` | tarjetas de logro (chapa mecánica; el acento, solo para niveles alcanzados) |
| `selection.css` | tarjetas de elección (acentos de tema y opciones de forma/ojos de avatar) |
| `auth.css` | los campos del login/alta |
| `chat.css` | el panel de chat: alturas, scroll contenido |
| `chat-widget.css` | el botón flotante de chat de la esquina |

## 7. Iconos y marcas de piloto

Hay dos sistemas conviviendo:

- **`pixel-icons.tsx`** (en `src/components/shared/`): iconos
  píxel **del propio proyecto** dibujados en SVG inline sobre
  rejilla de 24, una sola tinta (`currentColor`) y `crispEdges`
  para que el navegador no suavice los dientes. Son las marcas del
  dock (GAME, RANKING, YOU, SOCIAL, SETTINGS). Sin fuente ni
  dependencia de iconos píxel.
- **Lucide** (`lucide-react`): iconos funcionales de la UI
  (menús, ojos de contraseña, cerrar, etc.).

El avatar de cada piloto (`PilotMark`) es una forma con ojos
generada (`src/data/eye.ts`: forma y mirada, valores por defecto
`Cube`/`Slant`), tintada con su color de avatar — el mismo
sistema de temas, pero por persona (§4). La bola con ojos que
mira al cursor (`eye-tracker`) es esa misma marca en grande.

## 8. Checklist al añadir una pantalla

1. Cajas con la utilidad `wire` y tokens (`bg-void`,
   `text-vector`, `border-vector-line`). Nada de hex sueltos fuera
   de `globals.css`/`themes.ts` — si un color nuevo no es del
   tema ni semántico (§1), probablemente no hace falta.
2. Etiquetas y botones en `hud` (mayúsculas, tracking ancho);
   texto tecleado o leído tal cual (inputs, nombres, chat) en
   `pixel-case`; prosa en Rajdhani.
3. El acento del tema, solo para toques: selección, foco
   (`*:focus-visible` ya va en neón en `globals.css`), estado
   activo y halos (`glow-*`). Titulares y estructura, en vector.
4. Si se anima algo: regla de apagado con
   `@media (prefers-reduced-motion: reduce)` y, si es de los que
   el ajuste de Ajustes gobierna, también bajo
   `html[data-motion="reduced"]`.
5. Probar con dos temas (MONO y uno chillón) y en móvil: el
   dock se convierte en hamburguesa + avatar y las rejillas se
   apilan (ver las capturas de §1 del
   [`README`](../README.md#1-mapa-visual)).
