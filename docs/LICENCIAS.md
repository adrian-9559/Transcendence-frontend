# Licencias: qué es de quién

Resumen honesto del estado legal del proyecto y de todo lo de
terceros que lleva dentro. Esto es documentación del proyecto, no
asesoramiento legal.

## 1. El código del equipo: sin licencia abierta (de momento)

**Ningún repo del proyecto tiene un fichero `LICENSE`** — ni el
padre (`Transcendence`), ni este (`frontend`), ni `backend`
(verificado en el árbol: ningún `LICENSE*` fuera de
`node_modules/`). Sin una licencia, el código queda bajo el
copyright por defecto: **todos los derechos reservados**. Lo
puede ver quien tenga acceso a los repos, pero nadie puede
copiarlo, modificarlo ni redistribuirlo sin permiso del equipo.

- Autoría: el equipo del proyecto — `idiaz-ca`, `adiescr`,
  `agarcia` y `simgarci` (42, edición Transcendence).
- Es un proyecto de evaluación de 42: esa es su finalidad; la
  ausencia de licencia es deliberada hasta que el equipo decida
  otra cosa.

**Si algún día se decide abrir el código**, el paso es mecánico:
elegir un texto (p. ej. MIT o Apache-2.0), poner el fichero
`LICENSE` en la raíz de cada repo que se abra, y mantener los
avisos de terceros de esta ficha (las licencias de dependencias
siguen aplicando abran o no el código propio). Hasta entonces,
esta tabla es el mapa de qué se puede atribuir y qué no.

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

Esta ficha cubre el repo `frontend`. El backend (repo aparte,
`Transcendence-backend`) y el padre están en el mismo estado que
§1: sin fichero `LICENSE`, código del equipo y sus propias
dependencias (Express, Drizzle, `ws`…) bajo las licencias de
cada proyecto — su detalle natural iría en una ficha gemela en
`backend/docs/` si se quiere el mapa completo.
