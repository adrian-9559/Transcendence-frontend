# Lo que el chat, los amigos y los grupos necesitan del backend

Esto se comprobó **contra el backend desplegado el 16 de octubre de
2026**, no leyendo el código. El resultado es que quedan **dos cosas**:
el historial de los grupos y el admin de grupo con su borrado.

Las tres que pedía la versión anterior de este documento ya están
resueltas y no hay que volver a pedirlas. Están al final, con la
prueba de cada una, para que quien lea una versión vieja del documento
no se lleve a hacer trabajo que ya está hecho.

---

## 1. `GET /api/groups/:groupId/messages` — el historial de un grupo

**Estado:** no existe. Es el único punto pendiente, y es el más corto
de los cuatro que llegaron a estar aquí.

Los grupos están enteros: se crean (`POST /api/groups`), se listan
(`GET /api/groups`), se añade y se quita gente, y el WebSocket ya
entrega en directo a todos los miembros (`handleGroupSend` en
`chat.gateway.ts`). Lo que no hay es **leer lo que se dijo antes de
abrir la pantalla**.

Es la única petición de este documento, y no es urgente: mientras no
exista, el chat de grupo funciona entero salvo por esto.

### Por qué la pide

`GET /api/chat/:userId/messages` no sirve: `getHistory` sale con un 404
en cuanto no hay amistad aceptada, y `listMessages` en
`chat.repository.ts` filtra por el par `sender_id`/`recipient_id`, que
un mensaje de grupo no tiene —su destino está en `group_id`. El propio
`API.md` §25 lo dice al final: «No hay endpoint de historial de grupo
todavía».

### Qué se ve ahora mismo

El hilo de un grupo está **vacío al abrirlo**, y solo se llena con lo
que llega mientras estás mirando. El aviso que sale en el centro del
hilo es `THE CHANNEL IS QUIET SO FAR` con la explicación debajo, y es
deliberado: sin él, «no hay mensajes» y «no hay forma de mirar» serían
la misma pantalla. Un grupo con un mes de conversación se abre vacío y
eso hay que decirlo, no disimularlo.

En cuanto la ruta exista, el frontend se arregla solo: el puente ya
está escrito y ya trata el 404 como «todavía no». No hay nada que
cambiar en el chat.

### Contrato

```
GET /api/groups/:groupId/messages?before=<iso>&limit=<1-100>
Authorization: Bearer <accessToken>
```

Es **el mismo contrato que el de los mensajes entre amigos**, y a
propósito: el frontend tiene una ruta de mensajes por piloto y otra por
grupo, y las dos se leen igual.

**Query**

| Parámetro | Tipo | Obligatorio | Notas |
| --------- | ---- | ----------- | ----- |
| `before`  | ISO 8601 | No | Devuelve los **anteriores** al instante. Sin él, los **últimos** `limit`. |
| `limit`   | entero 1–100 | No | Defecto `50`. |

**200**

```json
{
	"success": true,
	"data": {
		"messages": [
			{
				"id": "…",
				"sender_id": "…",
				"recipient_id": null,
				"group_id": "…",
				"body": "hola",
				"created_at": "…"
			}
		]
	},
	"error": null
}
```

Cada mensaje sale con `group_id` relleno y `recipient_id` a `null`, y
el frontend lee el destino con la misma regla que ya usa para los de
amigo: `recipient_id ?? group_id`. Es lo que hace `toChatMessage`.

**Sin mensajes** → `200` con `messages: []`. Nunca un 404: eso
significaría para el frontend «no hay forma de leer este hilo», que es
una afirmación distinta y solo sería cierta si la ruta no existiera.

### La implementación, que ya está escrita

Es `listMessages` con otra columna. Y el punto importante es que
**aprovecháis el arreglo de orden que ya hicisteis**, en vez de
caer en el bug que tuvo la versión anterior:

```ts
const ascending = query.before !== undefined;
const { data, error } = await client
	.from('messages')
	.select('id, sender_id, recipient_id, group_id, body, created_at')
	.eq('group_id', groupId)
	.lt('created_at', query.before ?? new Date().toISOString())
	.order('created_at', { ascending })
	.limit(query.limit);
```

Con `ascending` variable y sin invertir nada al salir, como ahora:
sin `before` corta por el final (`at(-1)` es el más reciente) y con
`before` corta por el principio de la página. Si se hiciera
`.order(ascending: true).limit()`, un grupo con más de `limit` mensajes
abriría mostrando **su principio**, que es el bug que ya tuvisteis en
los chats de amigo.

Ojo al `.reverse()`: si copiáis el `listMessages` actual tal cual,
devuelve los mensajes en ascendente, y el frontend los espera en ese
sentido. El `.reverse()` que tiene hoy es justo lo que hay que
mantener.

### Reglas que ya se cumplen en el frontend

Estas no se negocian; están escritas en
`/api/groups/[groupId]/messages/route.ts` y el frontend las aplica antes
de gastar una petición:

- Sin sesión → `401`.
- `:groupId` que no es un UUID → `400` (comprobado en la ruta, sin
  ida y vuelta).
- `limit` fuera de 1–100 → `400`.
- `before` que no parsea como fecha → `400`.

### Lo que llega desde aquí

`?limit=100` sin `before`, **una vez por grupo y cada vez que se abre
el chat**: es la previa de la fila («lo último que se dijo en Squad»)
que ahora sale vacía. Con la ruta viva, las previews empiezan a salir
sin tocar el frontend.

Y `?before` **no llega todavía**: la paginación de «cargar anteriores»
que tiene el chat de amigo no la usa. La ruta la acepta para que exista
cuando alguien la use.

---

## 2. El creador de un grupo y borrarlo — admin real

**Estado:** no existe. Hoy `groups.created_by` está en la base de datos,
pero el backend no lo devuelve y no hay forma de borrar un grupo.

El frontend quiere que **solo quien creó un grupo** pueda expulsar a
alguien y borrarlo. Para eso necesita tres cosas, y las tres son del
backend: el navegador no guarda nada de eso.

### 2.1. Devolver `created_by` en `ChatGroup`

`GET /api/groups` y `POST /api/groups/:groupId/members` ya devuelven el
grupo entero, y el `GroupRow` que leen ya trae `created_by`. Solo hay
que pasarlo en `toChatGroup`:

```ts
return {
	id: row.id,
	name: row.name,
	createdBy: row.created_by,
	members,
	createdAt: row.created_at,
};
```

**Contrato:** añadir `createdBy: string | null` a `ChatGroup`. Es `null`
en los grupos anteriores a que la columna existiera (la FK es `NULL`).

### 2.2. `DELETE /api/groups/:groupId` — borrar el grupo

Hoy no hay ruta para borrar un grupo: la única forma de vaciarlo es ir
sacando miembros uno a uno, y el backend lo borra solo cuando se queda
vacío. Eso sirve para salir, no para borrar: el creador quiere
borrarlo entero de una vez y sin depender de que salgan todos.

```
DELETE /api/groups/:groupId
Authorization: Bearer <accessToken>
```

**200** → `{ deleted: true }`. Los mensajes caen en cascada, igual que
ya hacen cuando el grupo se queda vacío.

**Reglas:** solo el creador puede borrar. Si no lo es, 403. Si el
grupo no existe o no se es miembro, 404 —la misma ambigüedad que usan
ya todas las rutas de grupo, para no revelar si un grupo existe—.

### 2.3. Solo el creador puede expulsar

Hoy `DELETE /api/groups/:groupId/members/:userId` lo puede llamar
cualquier miembro. El frontend va a ocultar el botón de expulsar salvo
que seas el creador, pero eso es solo la pantalla: la regla tiene que
estar en el servidor, o cualquiera puede seguir expulsando por la API.

**Reglas nuevas:** expulsar a OTRO miembro exige ser el creador (403 si
no). Salir uno mismo —`userId` igual al propio— sigue abierto a
cualquier miembro, porque es la forma de dejar el grupo.

### Lo que el frontend ya tiene

Todo el cableado está escrito y no cambia cuando esto exista:

- `Group` ya lee `createdBy` (`toGroup` en `src/lib/social-wire.ts`), y
  los controles de admin salen solos en cuanto el backend lo mande.
- `deleteGroup` (`src/lib/groups.ts`) ya llama a
  `DELETE /api/groups/:groupId` a través de
  `src/app/api/groups/[groupId]/route.ts`.
- `apiDeleteGroup` (`src/lib/social.ts`) ya hace la llamada al backend.

Mientras el backend no exista, la ruta responde 404 y la pantalla lo
enseña como lo que es: no se puede fingir que un grupo se ha borrado
cuando no se ha borrado.

---

## Comprobado y ya resuelto — no lo volváis a pedir

Las tres cosas de este documento que siguen las escribí en su momento
contra el backend, y **a día de hoy ya están hechas**. Lo comprobé
contra el desplegado, no leyendo el código:

### `GET /api/users?search=` — YA EXISTE Y FUNCIONA

Escribía que su ruta estaba «cableada al handler de borrado de cuenta»
y daba un 500. Ya no: devuelve `200` y busca bien. Probado con cuentas
reales:

| Se busca | Resultado |
| -------- | --------- |
| `Grace` | encuentra «Grace Hopper» y las demás Grace |
| `grace` | igual — **no distingue mayúsculas** |
| `Hopper` | encuentra a «Grace Hopper» |
| `buscable` | encuentra por **correo** también |
| el nombre de uno mismo | **no se devuelve a sí mismo** |

La pantalla de amigos, por tanto, ya enseña los resultados. El
frontend todavía tiene el mensaje de «el backend no tiene ruta de
búsqueda» porque se escribió antes de que existiera; lo quito yo, no
hace falta que hagáis nada.

### `GET /api/chat/conversations` — YA EXISTE

Escribía que no existía y que el frontend cruzaba los datos a mano con
una llamada al historial **por amigo**. Con veinte amigos eran veinte
llamadas, cada una validando el token otra vez contra Supabase Auth.

Ya está la ruta. El frontend va a dejar de hacer el cruce y a preguntar
directo — es un cambio mío, y es la deuda más grande que dejaba esta
integración.

### El orden del historial — YA ARREGLADO

Era el punto más importante de la versión anterior, porque afectaba a
lo que **ya funcionaba**: `listMessages` ordenaba ascendente y cortaba
con `limit`, así que sin `before` devolvía los mensajes más ANTIGUOS y
al abrir un hilo largo se veía el principio de la conversación.

Ahora es `.order('created_at', { ascending: false })` con `.reverse()`
al salir. Arreglado.

---

## Una corrección en vuestra documentación

`docs/CHAT.md`, en el ejemplo del frame `message`:

```ts
// En grupo, `to` llega como array de miembros.
```

**No es así.** En un mensaje de grupo `to` lleva el **UUID del grupo**,
no un array. Es lo que hace `handleGroupSend` en `chat.gateway.ts` y lo
que se comprobó en el despliegue: el frame entrante trae `to` con el id
del grupo, y el `sent` de confirmación también.

No romple nada hoy —el frontend decide la columna con ese id, y por eso
funciona—, pero si alguien lee esa línea y monta algo sobre un array se
equivoca. Conviene cambiarla por:

```ts
// En grupo, `to` es el UUID del grupo (no un array de miembros).
```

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
  propósito. Está en `presenceFrom()` de `src/lib/chat.ts`. En un grupo
  no se usa: la cabecera enseña cuántos son, porque un grupo no está ni
  conectado ni desconectado.
- **Editar o borrar mensajes.** `CHAT.md` §1 ya lo deja fuera de
  alcance, y el frontend lo respeta.
- **Push.** Sin destinatario conectado, el mensaje queda guardado y se
  lee al abrir. Es lo que ya hace el gateway.
- **Roles de grupo más allá del creador.** El creador es admin y solo
  él expulsa y borra (§2). No hay moderadores, no hay roles por
  miembro y no hay forma de transferir la propiedad: lo que no sea «el
  creador» está fuera de alcance.
- **Renombrar un grupo.** `PUT /api/groups/:groupId` no existe y esta
  versión del frontend no lo pide.
- **Aprobar invitaciones.** No hay estado de «pendiente» en un grupo:
  quien invita, mete. El frontend no guarda ningún estado intermedio
  que no exista en el servidor.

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