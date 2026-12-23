# Licencias: qué es de quién

Resumen honesto del estado legal del proyecto y de todo lo de
terceros que lleva dentro. Esto es documentación del proyecto, no
asesoramiento legal.

## 1. El código del equipo: MIT en los tres repos

Desde el 23/12/2026, el código propio de los **tres repos** del
proyecto —padre (`Transcendence`), este (`frontend`) y
`backend`— está bajo la **licencia MIT**: hay un fichero
`LICENSE` en la raíz de cada uno, con el equipo como titular
(© 2026 `idiaz-ca`, `adiescr`, `agarcia`, `simgarci` — 42,
edición Transcendence).

Se eligió MIT porque es corta y estándar, es compatible con
las piezas MIT/ISC que el código ya incorpora (§3 y §5), y no
lleva copyleft: nada obliga a abrir los derivados ni complica
distribuir el build de WebGL. A cambio, es «como está»: sin
garantías, tal como dice el propio texto de la licencia.

Qué **no** cambia la MIT (sigue mandando la licencia de cada
pieza):

- **Las dependencias y piezas de terceros** (§3–§6): sus
  licencias se conservan tal cual. La MIT no resublicencia a
  MIT ni las fuentes OFL, ni el motor Unity y los términos de
  su build, ni concede derechos sobre marcas de terceros; los
  avisos MIT de las piezas adaptadas se mantienen en las
  cabeceras de sus ficheros.
- **El acceso a los repos**: siguen siendo privados en GitHub.
  La licencia regula qué se puede hacer con el código una vez
  recibido; no publica nada por sí sola.

## 2. Código y arte propios

Salvo lo listado en §3–§5, lo demás es del equipo:

- Todo `src/` de este repo (pantallas, componentes, estilos,
  sistema de temas — ver [`ESTILO.md`](ESTILO.md), i18n).
- Los scripts de Unity en `game/MoonLander/Assets/Scripts/`
  (terreno procedural, física, puente web, cliente de carrera).
- Textos de la web (ES/EN/FR), nombres de logros e insignias.

## 3. Dependencias npm (este repo)

Licencia declarada en el `package.json` de cada paquete
instalado, verificado sobre `node_modules/` el 23/12/2026:

| Paquete | Uso | Licencia |
| --- | --- | --- |
| `next` 16 | framework web | MIT |
| `react` / `react-dom` 19 | UI | MIT |
| `lucide-react` | iconos funcionales de la UI | ISC |
| `tailwindcss` 4 + `@tailwindcss/postcss` | estilos (solo build) | MIT |
| `typescript` | tipos/compilación (solo build) | Apache-2.0 |
| `eslint` + `eslint-config-next` | lint (solo build) | MIT |
| `@types/node`, `@types/react`, `@types/react-dom` | tipos (solo build) | MIT |

Las dependencias transitivas llevan sus propias licencias;
manda el `package-lock.json`. Nada de lo anterior cambia el
estado de §1: usar una librería MIT no licencia el código que
la usa.

## 4. Fuentes (Google Fonts, OFL 1.1)

Las tres familias se cargan con `next/font/google`
(`layout.tsx`) y están bajo la **SIL Open Font License 1.1**
(comprobado en el repo `google/fonts`, fichero `OFL.txt` de
cada familia):

| Fuente | Autoría | Dónde se usa |
| --- | --- | --- |
| Rajdhani | Indian Type Foundry, 2014 | texto normal (`font-vector`) |
| Silkscreen | The Silkscreen Project Authors, 2001 | etiquetas/HUD píxel (`font-pixel`) |
| Press Start 2P | The Press Start 2P Project Authors, 2012 (con *Reserved Font Name*) | campos, chat, nombres (`font-pixel-case`) |

## 5. Piezas de terceros adaptadas dentro del código

Sus avisos ya viven en la cabecera de cada fichero; aquí quedan
juntos:

| Pieza | Origen y licencia | Dónde |
| --- | --- | --- |
| Magnifying Dock | Bencho — **MIT** (`bencho.dev/licence`). Se conserva el comportamiento (escala por distancia al cursor, coseno elevado, la barra lee el puntero); el material visual es de este proyecto (pelo de vector en vez de cristal) | `src/components/layout/magnifying-dock.tsx` + `src/styles/dock.css` |
| Eye Tracker (la bola con ojos que mira al cursor) | Bencho — **MIT** (`bencho.dev/licence`), con el mapa de tokens readaptado a las variables del tema | `src/components/shared/eye-tracker.tsx` + `src/styles/eye-tracker.css` |
| Set de iconos píxel del dock | **pixelarticons** — MIT, Gerrit Halfmann (`pixelarticons.com`), inline en SVG (rejilla de 24, una tinta, sin cargar fuente) | `src/components/shared/pixel-icons.tsx` |

## 6. Unity y el juego

El motor no es open source: el proyecto se construye con la
**licencia Unity Personal** (gratuita), bajo los Unity Editor
Software Terms. El detalle — activación, comandos CLI y qué
pasa si caduca — está en [`UNITY.md`](UNITY.md) §3. En resumen
para esta ficha:

- El Editor y el runtime de Unity son de Unity Technologies;
  no se redistribuyen como motor propio.
- Los scripts del juego, el arte procedural y el diseño de
  niveles son del equipo (§2).
- El build WebGL servido desde `public/unity/moonlander/Build/`
  es la salida de esa compilación, tal cual prevén los términos
  de Unity para builds publicadas.

## 7. Backend y padre

Esta ficha cubre el repo `frontend`, pero la decisión de §1 es
la misma en los tres: el `backend` y el padre tienen su propio
fichero `LICENSE` MIT en la raíz y los mismos titulares. Sus
dependencias (Express, Drizzle, `ws`… en el backend) conservan
las licencias de sus proyectos, igual que aquí — en cada repo
manda su `package-lock.json`. No hay ficha gemela en
`backend/docs/` de momento: su `README.md` lleva una sección
«Licencia» breve y esta ficha hace el mapa de terceros del
conjunto.
