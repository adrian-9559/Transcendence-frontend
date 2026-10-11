# Lo que el chat y los amigos necesitan del backend

Todo lo que hay aquí está **pendiente** en `Transcendence-backend`. El
frontend ya está construido contra lo que hay ahora mismo, así que
nada de esto bloquea nada: es la lista de lo que hace falta para
terminar el módulo. Cada punto dice qué se pide, por qué y qué se ve
en pantalla cuando falte.

Hay tres cosas. Una es una ruta nueva, otra es una ruta nueva que
además quita un trabajo caro, y la tercera es un fallo.

---

## 1. `GET /api/users` — buscar pilotos a los que añadir

**Estado:** no existe. El frontend ya pide `GET /api/users?search=…`
y, mientras no haya respuesta, la pantalla de amigos dice
`SEARCH IS NOT AVAILABLE ON THE BACKEND YET`. En cuanto exista, la
búsqueda funciona sin tocar el frontend.

Es la única forma de descubrir a alguien: `POST /api/friends` acepta un
UUID, y no hay ninguna forma de convertir un nombre en ese UUID.

### Contrato

```
GET /api/users?search=<texto>&limit=<1-50>
Authorization: Bearer <accessToken>
```

**Query**

| Parámetro | Tipo | Obligatorio | Notas |
| --------- | ---- | ----------- | ----- |
| `search`  | string | Sí | Recortado, 2–40 caracteres. Por debajo de 2 → `400`. |
| `limit`   | entero 1–50 | No | Defecto `20`. |

**200**

```json
{
	"success": true,
	"data": {
		"users": [
			{
				"id": "…",
				"email": "grace@example.com",
				"name": "Grace",
				"theme": "violet",
				"avatar": { "shape": "Cube", "eyes": "Slant" },
				"createdAt": "…",
				"lastSignInAt": "…"
			}
		]
	},
	"error": null
}
```

Es la misma forma que `GET /api/friends` —la de `User`— para que el
frontend no tenga dos normalizadores de usuario.

### Reglas que ya se cumplen en el frontend

Estas no se negocian; están escritas en `/api/users/route.ts` y el
frontend las aplica antes de gastar una petición:

- Sin sesión → `401`.
- `search` con menos de 2 caracteres → `400`. Dos letras son casi
  todos los usuarios del sistema: eso no es una búsqueda, es un volcado
  de la tabla.
- Sin resultados → `200` con `users: []`. **Un 404 aquí no vale**: el
  frontend lo lee como «la ruta no existe» y enseñaría un error donde
  lo correcto es «nadie con ese nombre».

### Lo que el backend tiene que decidir (y son decisiones suyas)

- **¿Qué se busca?** Nombre visible, correo o los dos. Lo natural es
  los dos, porque quien busca a alguien suele acordarse del nombre y
  quien se registra se acuerda del correo.
- **`name` vive en `user_metadata` de Supabase Auth**, no en una tabla
  de este proyecto —igual que en `toPublicUser` (`friends.service.ts`
  ya lo hace por `getUserById`). Buscar por nombre implica o bien
  `auth.admin.listUsers` con filtro, o bien un índice de búsqueda en
  una tabla propia. Lo segundo es lo correcto si vais a crecer.
- **¿Se excluye a quien pregunta?** El frontend filtra su propio id
  antes de pintar, así que no hace falta —pero excluidlo en el servidor
  es más barato y más difícil de saltarse.
- **RLS.** Esta ruta no puede filtrar por `profiles`/`friendships` con
  un cliente de usuario: no es una fila suya. Va con el cliente admin,
  como `enrichUsers`, y devuelve solo campos que ya son públicos.

---

## 2. `GET /api/chat/conversations` — la lista, sin N+1

**Estado:** no existe. Funciona sin ella, pero cuesta una petición por
amigo y con veinte amigos eso ya se nota.

### Por qué la pide

La lista de conversaciones necesita, para cada amigo, **el último
mensaje**. Hoy:

- `GET /api/friends` → los amigos, sin mensajes.
- `GET /api/chat/:userId/messages` → UN hilo.

Así que el frontend cruza las dos: **una llamada al historial por
amigo**, en paralelo, en `src/app/api/chat/conversations/route.ts`. Con
20 amigos son 20 llamadas al backend y, cada una, una validación
nueva del token contra Supabase Auth. Es caro y se nota.

El navegador solo hace **una** petición —el cruce está en el servidor
para que el token no salga de la cookie—, así que el coste es todo
vuestro.

### Contrato

```
GET /api/chat/conversations
Authorization: Bearer <accessToken>
```

**200**

```json
{
	"success": true,
	"data": {
		"conversations": [
			{
				"peer": { "id": "…", "name": "Grace", "theme": null, "avatar": null, "…": "User" },
				"lastMessage": { "id": "…", "from": "…", "to": "…", "body": "hola", "at": "…" }
			}
		]
	}
}
```

- `peer` es `User` entero, igual que en `GET /api/friends`.
- `lastMessage` es `ChatMessage` o `null` si ese hilo no tiene
  mensajes. **Nunca omitir la fila**: un amigo sin hilo sigue siendo
  una fila de la lista.
- Solo amigos **aceptados**, igual que `getHistory`.
- El orden lo pone el frontend, así que da igual, pero por si acaso:
  de más reciente a más antigua.

`401` si no hay token; `404` solo si la petición está mal.

### El cambio en el frontend

Está aislado: borrar la función `preview()` de
`src/app/api/chat/conversations/route.ts` y usar `data.conversations`
tal cual. No hay nada más que tocar.

---

## 3. Un fallo: el historial devuelve los mensajes más ANTIGUOS

**Estado:** es un fallo, no una ruta que falte. Y este punto es el más
importante de los tres, porque afecta a lo que ya funciona hoy.

En `src/chat/chat.repository.ts`, `listMessages`:

```ts
.lt('created_at', query.before ?? new Date().toISOString())
.order('created_at', { ascending: true })
.limit(query.limit)
```

Ordena ascendente y corta con `limit`, así que sin `before` devuelve
los **`limit` mensajes más antiguos** de la conversación. `CHAT.md` §5
dice lo contrario —«Sin `before` devuelve los últimos»— y con eso se
ha construido la paginación de «cargar anteriores» sobre una premisa
que el código no cumple.

### Qué se ve ahora mismo

Al abrir un hilo largo se ve **el principio de la conversación** en vez
de su final. Es el peor de los dos: parece que la conversación empieza
ahí, cuando en realidad estás viendo un trozo arbitrario del principio.
Con 50 mensajes o menos no se nota, y por eso pasa desapercibido.

### La arreglo

```ts
const ascending = query.before !== undefined;
const { data, error } = await client
	.from('messages')
	.select('id, sender_id, recipient_id, body, created_at')
	.or(...)
	.lt('created_at', query.before ?? new Date().toISOString())
	.order('created_at', { ascending })
	.limit(query.limit);
```

- Sin `before` → **descendente**, así que `limit` corta por el final y
  el `at(-1)` del array es el más reciente. Si queréis devolverlo
  ascendente para pintar, invertidlo antes de salir; al frontend le da
  igual el sentido porque ordena por `at`.
- Con `before` → ascendente, como ahora: son los anteriores al cursor.

### Y el aviso que dispara

`src/app/api/chat/conversations/route.ts` pide `limit=100` y se queda
con el último por el motivo que acabo de describir. **En cuanto se
arregle, esa línea puede bajar a `limit=50`** y, mejor todavía,
desaparecer en cuanto exista `GET /api/chat/conversations` del punto 2.

---

## Lo que NO se pide

Para que quede escrito, porque son decisiones que ya están tomadas en
el frontend y no se van a pedir:

- **Acuses de lectura.** No hay `read_at` y no se espera. El contador
  de no leídos es de la sesión del navegador y se pierde al recargar;
  está en `src/components/chat.tsx` con el motivo escrito.
- **Presencia real.** No hay quién está conectado. Lo que se pinta sale
  de `lastSignInAt` de Supabase —que es el último inicio de sesión o
  refresco de token, no la última actividad— con cortes generosos a
  propósito. Está en `presenceFrom()` de `src/lib/chat.ts`.
- **Editar o borrar mensajes.** `CHAT.md` §1 ya lo deja fuera de
  alcance, y el frontend lo respeta.
- **Push.** Sin destinatario conectado, el mensaje queda guardado y se
  lee al abrir. Es lo que ya hace el gateway.

---

## Un punto aparte: el token del WebSocket

No es una petición al backend, pero nace de leerlo y hay que dejarlo
escrito.

El protocolo pide que el primer frame sea `auth` con el access token de
Supabase, y ese token en este proyecto está en una cookie `httpOnly`
cifrada: el navegador no puede leerlo. Para que el chat sea en tiempo
real hay una ruta nuestra, `/api/chat/token`, que abre la cookie y
devuelve el token al navegador. Está documentada en el propio archivo,
con lo que cuesta y con lo que no hace.

Lo que lo arreglaría de verdad es que el backend emitiera **un token
propio para el chat**: vida corta, ligado al socket, que no sirva para
llamar a nada más. Entonces `/api/chat/token` deja de existir y el
puente entero se borra. Es un cambio pequeño en el gateway —validar
contra una tabla o un JWT propio en vez de contra Supabase Auth— y es
la deuda más grande que deja esta integración.