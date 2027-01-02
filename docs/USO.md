# Uso del repositorio frontend

Todo el código del frontend de Transcendence vive aquí: web en Next.js
(App Router + React), vistas del juego (Unity WebGL embebido), perfiles
y estilos. La guía general con capturas está en el
[README](../README.md); el juego en [docs/UNITY.md](UNITY.md) y
los logros en [docs/LOGROS.md](LOGROS.md) y las traducciones en [docs/I18N.md](I18N.md).

Este repo es un **submódulo** del padre `Transcendence`: GitHub lo versiona
por separado y el padre solo guarda un puntero a su commit.

## 1. Arrancar en local

Son **dos procesos en dos puertos distintos**, y que no se pisen es
condición para que la autenticación funcione:

| Proceso | Puerto | De dónde sale                         |
| ------- | ------ | ------------------------------------- |
| Backend | `3000` | `PORT` en el `.env` de `Transcendence-backend` |
| Frontend| `5500` | `next dev -p 5500`, en el script `dev` de aquí |

```bash
# 1. backend (en Transcendence-backend)
npm run start:dev

# 2. frontend (aquí)
cp .env.example .env.local   # y rellena SESSION_SECRET
npm run dev                  # http://localhost:5500
```

En `.env.local`, `NEXT_PUBLIC_API_URL` apunta al **backend** (`http://localhost:3000`),
nunca al frontend. Si los dos comparten puerto, cada login se llama a sí
mismo, se recibe el propio 404 HTML del frontend en lugar del sobre JSON
del backend y la respuesta es "The authentication service returned an
unreadable response" — un fallo que no parece de autenticación.

`SESSION_SECRET` es obligatoria: sin ella la app arranca, pero cualquier
login falla con "SESSION_SECRET is not set". Se genera con
`openssl rand -base64 32`.

## 2. Cuando el login falla

### "The server is waking up…" (API_UNREACHABLE)

Ese mensaje **no viene del backend**: lo pone el propio frontend, en
`lib/api-client.ts`, cuando el `fetch` no recibe respuesta. Dice que el
frontend no ha podido hablar con el backend — no que las credenciales
sean malas. El código `API_UNREACHABLE` es la forma de decirlo sin
enseñar la excepción de red.

En local casi siempre es una de estas dos:

1. **El backend local no está en marcha.** Sin `npm run start:dev` en
   `Transcendence-backend` no hay nadie escuchando en el 3000 y la
   `NEXT_PUBLIC_API_URL` no tiene a quién llamar.

2. **`NEXT_PUBLIC_API_URL` apunta al backend desplegado en Render.** El
   plan gratuito se apaga a los 15 minutos sin tráfico y tarda cerca de
   un minuto en despertar, así que el primer login tras una pausa falla
   aunque el backend esté perfectamente sano. La señal es que la
   *primera* petición tarda medio minuto y las siguientes van
   instantáneas.

   El login **reintenta solo** una vez (backoff de 20 s, timeout de
   45 s): si el primer intento despertó al servidor, el segundo ya lo
   pilla caliente y entra sin tocar nada. Solo login/registro/Google
   reintentan —nunca las partidas, que no son idempotentes—.

   En local, la URL es la del backend de la máquina:

   ```bash
   # frontend/.env.local
   NEXT_PUBLIC_API_URL=http://localhost:3000
   ```

   `.env.local` gana sobre `.env` (Next.js fusiona los dos) y los dos
   están en `.gitignore`: la configuración de cada máquina no se
   versiona. Por eso este arreglo **no aparece en ningún `git diff`** —
   es local, y tiene que serlo.

Para saber cuál de las dos es, el log del backend es la verdad: si al
intentar entrar **no aparece ninguna línea**, el problema es de red (la
petición no llegó). Si aparece un `WARN Login rejected by Supabase`, la
petición llegó y lo que falla es la contraseña.

### "The resource ... was preloaded using link preload but not used"

Aviso de Chrome, no un error. En `next dev` el CSS del layout raíz se
sirve como un chunk aparte y Next mete en el payload RSC una pista de
precarga (`:HL[...,"style"]`) que a veces se queda sin usar. En
producción (`next build` + `next start`) no aparece, y los estilos se
aplican igual en dev: se puede ignorar.

### El navegador dice que el origen no está permitido (CORS)

El backend solo acepta los orígenes de su `CORS_ORIGIN`. El frontend en
desarrollo va al **5500** (`next dev -p 5500`), así que la lista tiene
que incluir `http://localhost:5500` y no solo el 3000.

### La carrera se queda en "CONECTANDO…" (multijugador)

Solo pasa en el menú de carrera. El cliente pide el token a
`/api/race/token` (ruta de Next) y abre `ws://…/api/race` contra el
backend: hacen falta los **dos** servidores (este en 5500 y el backend
en 3000). Si el token responde pero el WebSocket no abre, mirar:

- que el backend tenga el módulo `race` desplegado (en local,
  `npm run start:dev` en el backend lo recarga solo);
- que nadie más haya levantado otro `WebSocketServer({server})` en el
  mismo proceso: con dos gateways, cada uno aborta los upgrades del
  otro (carrera 400, chat "Invalid frame header");
- sin sesión se juega como **invitado**: la ruta responde
  `{guest:true,url}` y el frame de auth lleva `{guest:{id,name}}`. El
  lector del cliente desenvuelve el sobre `{data}` del puente: si
  busca `guest` en la raíz, reintenta para siempre.

El detalle entero (frames, reglas, invitados) está en
[`MULTIPLAYER.md`](MULTIPLAYER.md).

## 3. Alcance: qué va aquí y qué no

**Sí:** código frontend, estilos, assets, tests del frontend, su
`package.json`/`Dockerfile`, docs propias del frontend.

**No:** código de backend (va en `Transcendence-backend`), SQL suelto
(va en `database/` del padre), secretos (`.env` nunca se commitea).

## 4. Flujo de trabajo

Se trabaja siempre desde la copia integrada en el padre
(`Transcendence/frontend`), nunca clonando este repo por separado,
para no perder la referencia del puntero.

```bash
cd Transcendence/frontend
git checkout develop && git pull       # partir de un develop limpio
git checkout -b feat/mi-cambio
# ... editar ...
git add -A
git commit -m "feat: descripción en imperativo"
git push -u origin feat/mi-cambio
```

PR en GitHub contra `develop`; al fusionar, `develop` se lleva a `main`
y alguien actualiza el puntero en el padre (ver guía del padre):

```bash
cd .. && git add frontend && git commit -m "chore: update frontend pointer" && git push
```

> Sin ese último paso el equipo sigue viendo el frontend antiguo aunque tu
> código ya esté en `main`.

## 5. Convención de commits

`feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:` en minúsculas
e imperativo ("add", no "added").

## 6. Ramas

`main` protegida (solo vía PR). Ramas de trabajo: `feat/*`, `fix/*`.
Borra la rama tras el merge para mantener el repo limpio.

## 7. Verificación (no hay test runner)

Este repo **no tiene tests unitarios** (`package.json` no define
script `test`). La verificación de un cambio es, en orden:

```bash
npx tsc --noEmit        # tipos
npx eslint src          # lint (warnings preexistentes tolerados)
npm run build           # build de producción completo
```

Y para lo que toca backend/Unity, el stack Docker de la raíz
(`make` en el padre) con prueba manual en el navegador: dos ventanas
de incógnito como invitado sirven para la carrera completa (cola →
partida → fin → revancha), y el widget de chat para social. Los
scripts de e2e ad-hoc que se han usado en desarrollo viven fuera del
repo (`/tmp/*.py` con Playwright) a propósito: no son una suite, son
recetas de reproducción — si un bug necesita red, se escribe primero
en backend (`backend/docs/TESTS.md`) y aquí se deja la receta manual.

Las variables de entorno están en la tabla del
[README](../README.md#5-variables-de-entorno) y el sistema de
traducciones en [I18N.md](I18N.md).
