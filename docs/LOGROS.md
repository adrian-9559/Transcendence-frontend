# Logros — el catálogo va en la base de datos

Escrito el **27 de octubre de 2026** a partir del documento de diseño
del módulo de juegos (sección «Logros»).

**Estado comprobado el 27 de octubre contra el backend desplegado:**
las dos rutas **ya existen** —`GET /api/achievements` y
`POST /api/matches` contestan `401` sin token— pero `GET` devuelve
**`500 INTERNAL_ERROR` «Achievements are unavailable» con un token
válido**. Está en §7.

Decisión de diseño, para que conste por qué se pide así: el catálogo
**vive en una tabla del backend**, no en el frontend. El motivo es que
los umbrales hacen falta en los dos lados —la web los pinta y el
backend los compara para desbloquear— y tenerlos escritos en dos
sitios es exactamente cómo acaban desincronizándose. Con la tabla hay
una sola fuente, y un logro nuevo pasa a ser un `INSERT` sin desplegar
ni frontend ni backend.

La web se queda con una **copia de respaldo** del catálogo
(`src/data/achievements.ts`), que es además la semilla de la tabla. Se
usa solo si la ruta no contesta: con ella, un backend caído enseña los
logros con el progreso a cero en vez de una pantalla vacía. Cuando la
ruta contesta, **manda el backend**: si un título llega distinto al de
la copia, se pinta el del backend.

---

## 1. Lo que ya está en el frontend

- **La lectura**: `src/lib/achievements.ts` llama a
  `GET /api/achievements` desde el servidor (el access token vive en
  la cookie `httpOnly`; el navegador no sale al backend). Un `404` se
  traduce a «la ruta aún no existe» y cualquier otro fallo a «ahora no
  responde», y los dos estados se enseñan con su aviso en la pantalla.
  La página nunca se cae por un fallo de logros.

- **La pantalla**: la sección de logros del perfil
  (`/profile#achievements`, donde aterriza `/achievements`). Pinta lo
  que llegue de la API: catálogo nuevo incluido, sin tocar código.

- **Nadie desbloquea logros en el navegador.** La web solo calcula
  niveles a partir del valor que recibe; desbloquear es cosa del
  backend o deja de ser un logro.

---

## 2. La tabla `achievements` — el catálogo

```sql
create table if not exists achievements (
	code        text primary key,          -- estable: ACH-001, ACH-002…
	title       text not null,
	description text not null,
	tiers       jsonb not null,            -- [1000, 1500, 2000], de menor a mayor
	unit        text not null default '',  -- KM, PTS, U/S…
	scope       text not null check (scope in ('global', 'match')),
	mode        text check (mode in ('landing', 'race')),  -- solo scope='match'
	metric      text not null,             -- campo de POST /api/matches que lo alimenta
	active      boolean not null default true,
	created_at  timestamptz not null default now()
);
```

- **`code` es el identificador estable** y no cambia nunca: es lo que
  liga una fila de `achievement_progress` con el catálogo y lo que la
  web pinta como clave. Cambiar un `title` sí; cambiar un `code` no.
- **`tiers` en `jsonb`** y no en tres columnas: hay logros con un solo
  umbral (Tocaorbitales) y el día que haya uno con cinco no hay que
  rehacer la tabla.
- **`scope`** decide la semántica del valor, y es lo único que la web
  necesita saber además de los umbrales: `global` se acumula,
  `match` guarda la mejor partida individual (§4).
- **`mode`** solo aplica a `scope='match'`: filtra de qué modo viene
  esa mejor partida (ACH-002 solo de aterrizaje, ACH-003 solo de
  carrera).
- **`metric`** es documental: dice qué campo de `POST /api/matches`
  alimenta ese logro. El backend puede ignorarlo si prefiere su propia
  implementación, pero entonces hay que cambiarlo aquí al cambiarlo
  allí.
- **`active`** es para retirar un logro sin romper el progreso que ya
  tiene la gente: los inactivos no se mandan ni se desbloquean, y sus
  `achievement_progress` se quedan. No hace falta borrarlos nunca.
- **El orden en pantalla sale de `code`** (`ACH-001`…`ACH-013`), así
  que no hace falta columna de orden.

### Semilla

Los nueve logros del documento de diseño, copiados de
`src/data/achievements.ts`, más los cuatro de carrera (ACH-010…013,
migración `0005_race_achievements.sql`):

```sql
insert into achievements (code, title, description, tiers, unit, scope, mode, metric) values
('ACH-001', 'The Fast and the Furious',        'Alcanza una velocidad de 5 / 9 / 14.',                                          '[5,9,14]',               'U/S',      'global',  null,       'maxSpeed'),
('ACH-002', 'Controlador aéreo',                'Mantén una velocidad media de 3 / 5 / 7 durante una partida en el modo aterrizaje.', '[3,5,7]',            'U/S',      'match',   'landing',  'avgSpeed'),
('ACH-003', 'Salvador de los dinosaurios',      'Destruye 10 / 35 / 80 asteroides durante una sola partida en el modo carrera.',   '[10,35,80]',             'AST',      'match',   'race',     'asteroidsDestroyed'),
('ACH-004', 'Autoestopista galáctico',          'Recorre 1.000 / 5.000 / 15.000 km.',                                           '[1000,5000,15000]',      'KM',       'global',  null,       'distance'),
('ACH-005', 'Taladro que perfora los cielos',   'Destruye 1000 / 5000 / 10000 toneladas del terreno.',                            '[1000,5000,10000]',      'T',        'global',  null,       'terrainTons'),
('ACH-006', 'Tocaorbitales',                    'Ataca al menos una vez a todos los jugadores de la partida.',                    '[1]',                   'MATCHES',  'match',   null,       'hitAllPlayers'),
('ACH-007', 'Machaca orbitales',                'Golpea a jugadores 100 / 500 / 1000 veces.',                                     '[100,500,1000]',         'HITS',     'global',  null,       'playerHits'),
('ACH-008', 'Soy mejor que tú',                 'Logra una puntuación de 3.000 / 6.500 / 11.000.',                                '[3000,6500,11000]',      'PTS',      'match',   null,       'score'),
('ACH-009', 'Debería salir a tocar el césped',  'Alcanza una puntuación total de 100.000 / 300.000 / 750.000.',                  '[100000,300000,750000]','PTS',      'global',  null,       'totalScore'),
-- Carrera multijugador (migración 0005): no vienen en POST /api/matches;
-- los alimenta el árbitro de race al terminar la sala (ver §5).
('ACH-010', 'Primer cara a cara',               'Termina tu primera carrera multijugador.',                                        '[1]',                  'RACES',    'global',  null,       'racePlayed'),
('ACH-011', 'Cabeza a cabeza',                  'Gana 1 / 5 / 15 carreras multijugador.',                                           '[1,5,15]',             'WINS',     'global',  null,       'raceWins'),
('ACH-012', 'Aterrizaje de seda',               'Aterriza limpio 1 / 10 / 25 veces en modo carrera.',                                '[1,10,25]',            'LANDINGS', 'global',  null,       'raceCleanLandings'),
('ACH-013', 'Ni contigo ni sin ti',             'Empata 1 / 3 / 10 carreras multijugador.',                                          '[1,3,10]',             'DRAWS',    'global',  null,       'raceDraws')
on conflict (code) do nothing;
```

**A partir de aquí, añadir un logro = un `INSERT`.** Ni frontend ni
backend se despliegan: la web lo pinta la próxima vez que abra el
perfil.

#### Umbrales recalibrados el 16 de diciembre de 2026

Los de arriba **no son los del documento de diseño original** (1000 /
1500 / 2000 de velocidad…). Ese documento estaba escrito para otro
juego: con la escala real de este —velocidades de 4 a 16 u/s, partidas
de 5 a 150 de recorrido—, `ACH-001`, `ACH-002` y `ACH-004` eran
**inalcanzables para siempre** y `ACH-008`/`ACH-009` solo en sus
niveles I.

Se recalaron midiendo partidas reales (bot que empuja 7 s y cae):

| Logro | Métrica | Medido en partida | Umbrales nuevos |
| --- | --- | --- | --- |
| ACH-001 | `maxSpeed` | 4 sin empujar, **15.6** con 7 s de empuje | `[5, 9, 14]` |
| ACH-002 | `avgSpeed` | 2.2 partida corta, **6.6** vuelo largo | `[3, 5, 7]` |
| ACH-004 | `distance` | 5 partida corta, **150** vuelo largo (acumulado) | `[1000, 5000, 15000]` |
| ACH-008 | `score` | tope teórico **13.500** = 1000 × mult 9 × 1.5 (una partida = un aterrizaje) | `[3000, 6500, 11000]` |
| ACH-009 | `totalScore` | acumulado; alineado con `LEVEL_THRESHOLDS` (100k/300k/750k = niveles 2/3/4) | `[100000, 300000, 750000]` |

`ACH-003`, `ACH-005`, `ACH-006` y `ACH-007` **no se tocan**: su
problema no es el umbral sino la métrica —asteroides, destrucción de
terreno y multiplayer no existen en el juego—, así que siguen a 0 hasta
que esas mecánicas existan. Cambiarles el umbral no desbloquearía nada
con la métrica siempre en 0.

> **Ojo con `src/data/achievements.ts`**: ese archivo ya **no** es la
> semilla de esta tabla (trae ocho logros con métricas distintas:
> `first_touchdown`, `soft_landing`…). Es solo el respaldo que se pinta
> si `GET /api/achievements` no responde, y está desfasado. La tabla
> manda; si algún día se usa ese respaldo de verdad, hay que reescribirlo
> con estas trece filas.

---

## 3. La tabla `achievement_progress` — el progreso

```sql
create table if not exists achievement_progress (
	user_id    uuid not null references profiles (id) on delete cascade,
	code       text not null references achievements (code) on delete cascade,
	value      numeric not null default 0,
	updated_at timestamptz not null default now(),
	primary key (user_id, code)
);
```

**La semántica de `value` depende del `scope` de su logro:**

- **`global`** → el **acumulado de siempre** de ese piloto (velocidad
  máxima jamás alcanzada, kilómetros totales…). Con `POST /api/matches`
  suma, salvo `maxSpeed`, que se queda con el mayor.
- **`match`** → el **mejor resultado en una sola partida** (la mejor
  media de aterrizaje, la carrera con más asteroides…). No sirve la
  suma: los umbrales están escritos «durante una partida». Un valor
  solo **sube**, nunca baja.

No hace falta una fila por logro sin progreso: `GET` puede omitirlas y
la web las lee como `0`. (Más abajo, §4, se pide que el catálogo entero
sí venga —con `value: 0` donde no haya fila—, que es distinto.)

---

## 4. `GET /api/achievements` — catálogo + progreso

**Estado: existe.** Con token pasó de `500` a `200`, pero ahora manda
la lista vacía en vez del catálogo (§7). Es la única ruta que lee el
frontend hoy.

```
GET /api/achievements
Authorization: Bearer <accessToken>
```

**200** — todos los logros activos, con el valor del piloto encima:

```json
{
	"success": true,
	"data": {
		"achievements": [
			{
				"code": "ACH-001",
				"title": "The Fast and the Furious",
				"description": "Alcanza una velocidad de 1000 / 1500 / 2000.",
				"tiers": [1000, 1500, 2000],
				"unit": "U/S",
				"scope": "global",
				"mode": null,
				"metric": "maxSpeed",
				"value": 1840,
				"updatedAt": "2026-10-27T18:04:11.000Z"
			},
			{
				"code": "ACH-006",
				"title": "Tocaorbitales",
				"description": "Ataca al menos una vez a todos los jugadores de la partida.",
				"tiers": [1],
				"unit": "MATCHES",
				"scope": "match",
				"mode": null,
				"metric": "hitAllPlayers",
				"value": 0
			}
		]
	},
	"error": null
}
```

| Campo         | Tipo          | Notas |
| ------------- | ------------- | ----- |
| `code`        | string        | La clave de la tabla. |
| `title`, `description` | string | Texto tal cual está en la tabla. |
| `tiers`       | number[]      | De menor a mayor. |
| `unit`, `scope`, `mode`, `metric` | — | Copia de la fila. `mode` puede ser `null`. |
| `value`       | number ≥ 0    | El progreso; **`0` si no hay fila** de progreso. |
| `updatedAt`   | ISO 8601      | Opcional; el frontend hoy no lo pinta. |

**Importante: la respuesta lleva el catálogo entero**, aunque el
piloto no tenga nada —con `value: 0`—. Eso es lo que permite a la web
pintar sin depender de su copia local, y es lo que hace que un logro
nuevo aparezca para todo el mundo sin tocar código.

**Reglas:**

- Sin token o token caducado → `401`.
- **La ruta no está implementada → `404`.** No hace falta ningún texto
  especial: la web ya traduce ese status a «la copia local con progreso
  a cero y aviso». En cuanto responda `200` —aunque sea con la lista
  entera a 0—, deja de enseñarlo.
- Sin logros activos → `200` con `achievements: []`. Nunca un 404 por
  «no hay nada»: eso significaría «la ruta no existe», que es otra
  afirmación.

**Lo que la web hace con cada fila**, por si queréis aprovecharlo:

- se queda con las que tengan `code`, `title` y `tiers` pintables; el
  resto se ignoran sin romper la pantalla;
- una fila con `tiers` desordenado se reordena (I/II/III es por
  posición);
- dos filas con el mismo `code` → vale la primera;
- **si la lista viene llena y no se puede pintar ni una sola fila**, se
  interpreta como «responde mal» y se enseña el aviso de que no
  responde, no una rejilla vacía.

---

## 5. `POST /api/matches` — la parte que calcula

**Estado: existe** —contesta `401` sin token— pero **falta probarlo con
token**, y hasta que `GET` deje de dar 500 no se podrá (comparten el
mismo guard). Una lectura sin quien escriba los valores es
una tabla que se queda a 0 para siempre, así que esta es la otra mitad
del pedido.

La llamará el módulo del juego al terminar cada partida, con los
«Valores durante la partida» del documento de diseño. El backend suma
los globales, compara con `tiers` **leyéndolos de la tabla** y contesta
con lo que se ha desbloqueado en esa llamada.

```
POST /api/matches
Authorization: Bearer <accessToken>
Content-Type: application/json
```

**Cuerpo**

```json
{
	"mode": "landing",
	"score": 41200,
	"maxSpeed": 1840,
	"avgSpeed": 468,
	"distance": 12400,
	"terrainTons": 3500,
	"asteroidsDestroyed": 0,
	"playerHits": 14,
	"hitAllPlayers": true,
	"timeMs": 84200
}
```

| Campo                | Tipo                    | Cuándo aplica |
| -------------------- | ----------------------- | ------------- |
| `mode`               | `"landing"` \| `"race"` | Obligatorio. |
| `score`              | number ≥ 0              | Puntuación de esa partida (alimenta ACH-008 y, sumando, ACH-009). |
| `maxSpeed`           | number ≥ 0              | Velocidad punta de la partida. |
| `avgSpeed`           | number ≥ 0              | Solo `landing` (ACH-002). |
| `distance`           | number ≥ 0              | Kilómetros de la partida. |
| `terrainTons`        | number ≥ 0              | Solo `landing`. |
| `asteroidsDestroyed` | integer ≥ 0             | Solo `race`. |
| `playerHits`         | integer ≥ 0             | Golpes a jugadores en la partida. |
| `hitAllPlayers`      | boolean                 | `true` si se golpeó al menos una vez a todos los de la partida (ACH-006). |
| `timeMs`             | number > 0              | Tiempo de la partida; no desbloquea nada, pero es de los valores registrables. |

Los campos **ausentes cuentan como 0** —una carrera no mueve terreno y
un aterrizaje no destruye asteroides—, así que `mode` es lo único que
hay que mirar para no mezclar contadores.

**Carrera (ACH-010…013)**: esas métricas no llegan en este cuerpo; las
registra el árbitro de `/api/race` al cerrar la sala
(`recordRaceProgress`): una jugada por piloto con cuenta, una victoria
o un empate según el resultado, y los aterrizajes limpios de la
carrera. Lo desbloqueado vuelve en el frame `ended` (`unlocked`) y el
overlay de fin de carrera lo enseña; el invitado no tiene cuenta y no
desbloquea.

**201**

```json
{
	"success": true,
	"data": {
		"match": { "id": "…", "recordedAt": "2026-10-27T18:04:11.000Z" },
		"unlocked": [
			{ "code": "ACH-001", "tier": 2 },
			{ "code": "ACH-007", "tier": 1 }
		]
	},
	"error": null
}
```

- `unlocked` lleva **solo los niveles recién desbloqueados con esta
  partida**, en el mismo viaje. `tier` es 1, 2 o 3 (posición en
  `tiers`). El aviso en partida sale de aquí.
- Una partida que no desbloquea nada devuelve `unlocked: []` con 201:
  la partida sí se registró.
- Los globales se actualizan con `max` para `maxSpeed` y suma para
  `distance`, `terrainTons`, `playerHits` y `totalScore`; los de
  `scope='match'` se actualizan solo si el nuevo valor supera al que
  había.
- `mode` desconocido o cuerpo ilegible → `400`. Sin token → `401`.

### El puente, que será nuestro

El navegador no puede llamar al backend (la cookie es `httpOnly`), así
que cuando el módulo del juego aterrice en este repo habrá una ruta
Next `POST /api/matches` que haga de puente, igual que la que ya existe
para amigos y chat. **Es trabajo de este repo, no del backend**: con
que la ruta exista y responda como arriba, el resto es nuestro.

---

## 6. Qué se ve cuando el backend no contesta

La sección de logros manda el backend (`GET /api/achievements` → 200,
catálogo de la tabla con el progreso encima). Si la ruta falla, se
enseña la **copia local** (`src/data/achievements.ts`, espejo fiel de
las trece filas) con todos los niveles en cero y, debajo de la barra,
el motivo:

- `404` → `THE BACKEND HAS NO ACHIEVEMENTS ROUTE YET — EVERY TIER READS
  ZERO UNTIL IT LANDS (docs/LOGROS.md)`
- cualquier otro fallo → `THE ACHIEVEMENTS ROUTE IS NOT ANSWERING —
  SHOWING NO PROGRESS FOR NOW`

En cuanto la ruta responde `200`, desaparece el aviso y manda la tabla.

---

## 7. `GET /api/achievements` devuelve 500 — diagnóstico (histórico, resuelto)

Comprobado el **27 de octubre** contra el desplegado, con token válido
(el de la sesión del frontend):

```
GET https://transcendence-backend-6pzf.onrender.com/api/achievements
Authorization: Bearer <accessToken>

500 {"success":false,"data":null,"error":{"code":"INTERNAL_ERROR","message":"Achievements are unavailable"}}
```

La ruta está y el guard funciona —sin token contesta `401`—, así que
el fallo está **dentro** del handler, y ese mensaje es un `catch`
genérico: **el error de verdad está en el log de Render** de esa
petición, que es lo primero que hay que mirar. Las tres causas
posibles, por orden de probabilidad:

1. **Las tablas no existen.** ¿Se ejecutaron el `create table` de §2 y
   el de §3, y el `INSERT` de la semilla? Un `relation "achievements"
   does not exist` produce exactamente este 500.
2. **El `SELECT` pide una columna que no está** —el nombre de una
   columna del §2 (`tiers`, `scope`, `mode`, `metric`, `active`,
   `value`…). PostgREST devuelve error y el `catch` lo convierte en
   este 500.
3. **RLS sin política de lectura.** Si las tablas se crearon con RLS
   activado y sin `policy … for select`, Supabase devuelve
   `permission denied` y, otra vez, este 500.

Para distinguirlos hace falta el log: la respuesta está escrita para no
filtrar el detalle del servidor. En el frontend el aviso enseña el
código —`THE ACHIEVEMENTS ROUTE IS NOT ANSWERING (500 INTERNAL_ERROR)`—
y la ruta temporal `GET /api/debug/achievements` devuelve status y
cuerpo crudos para mirarlas sin abrir la consola.

**Comprobación de que ya va, sin tocar la web:**

```bash
curl -H "Authorization: Bearer <accessToken>" \
  https://transcendence-backend-6pzf.onrender.com/api/achievements
```

Tiene que contestar el `200` de §4 —las nueve filas, con `value: 0`
donde no haya progreso—. En cuanto lo haga, la pantalla del perfil
deja de enseñar el aviso y pinta progreso **sin que se toque una línea
de frontend**.

**Actualización del 27 de octubre (misma tarde):** tras crear las
tablas y sembrar el catálogo, `GET` dejó de dar `500` y contesta
`200`… con la lista **vacía**:

```json
{ "success": true, "data": { "achievements": [] }, "error": null }
```

§4 pide el **catálogo entero** —las nueve filas, con `value: 0` donde
no haya progreso—, no solo las filas de progreso. Con `[]` la web no
sabe qué pintar y cae en el aviso «contestó sin catálogo». Hay dos
causas posibles y las dos dan exactamente este 200:

1. **La consulta sale de `achievement_progress`** en vez de salir del
   catálogo. Un piloto sin progreso no tiene filas → `[]`. La forma
   correcta es salir de `achievements` y pegar el progreso si existe:

   ```sql
   select a.code, a.title, a.description, a.tiers, a.unit,
          a.scope, a.mode, a.metric,
          coalesce(p.value, 0) as value,
          p.updated_at
   from achievements a
   left join achievement_progress p
     on p.code = a.code and p.user_id = $1
   where a.active
   order by a.code;
   ```

   `$1` es el `user_id` del token. Devuelve **siempre** las nueve
   filas: un piloto nuevo sale entero a `0`, que es lo que la web
   espera.

2. **RLS activo sin política de SELECT.** Ojo, porque este no da
   error: con RLS activo y sin policy, PostgREST devuelve **cero
   filas** y el handler sale limpio con `200 []`. Se arregla con el
   bloque de policies de más abajo.

Comprobación en SQL (tiene que ser `9`):

```sql
select count(*) from achievements where active;
```

Si da 9 y `GET` sigue mandando `[]`, es la consulta del backend —causa
1— y no la base de datos.

**Si el log en vez de eso dice `permission denied for table …`**, las
tablas están con RLS activo y sin política de lectura. Con esto se
arregla (sobra si el backend usa la service key, que el RLS lo salta):

```sql
alter table achievements enable row level security;
drop policy if exists "catalogo legible" on achievements;
create policy "catalogo legible" on achievements for select using (true);

alter table achievement_progress enable row level security;
drop policy if exists "progreso propio" on achievement_progress;
create policy "progreso propio" on achievement_progress
	for select using (auth.uid() = user_id);

-- Escrituras del propio piloto: hace falta para que POST /api/matches
-- pueda guardar progreso si el backend usa el rol authenticated. Con
-- service_role sobran, pero no estorban.
drop policy if exists "progreso propio insert" on achievement_progress;
create policy "progreso propio insert" on achievement_progress
	for insert with check (auth.uid() = user_id);

drop policy if exists "progreso propio update" on achievement_progress;
create policy "progreso propio update" on achievement_progress
	for update
	using (auth.uid() = user_id)
	with check (auth.uid() = user_id);
```

---

## 8. Qué NO se pide

Para que quede escrito y no se pida por segunda vez:

- **Logros de otros pilotos.** Ver los logros ajeno es cosa del
  leaderboard, no de aquí.
- **Logros secretos.** El catálogo entero se enseña siempre.
- **Avisos de desbloqueo por parte del backend.** La respuesta de
  `POST /api/matches` sirve para que el juego avise en partida; el
  backend no notifica por su cuenta.
- **Reiniciar el progreso.** No hay forma de borrar logros.
- **Paginación o filtros.** Son nueve filas.
- **Panel de administración de logros.** Se crean con `INSERT`; si un
  día hace falta un formulario, que sea entonces y no por adelantado.
- **Reclamar logros a mano.** No hay `POST /api/achievements`: los
  valores entran solo por `POST /api/matches`, o el logro deja de ser
  lo que dice ser.
