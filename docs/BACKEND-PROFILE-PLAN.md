# Plan de backend: perfil público de un piloto

## Actualización de la identidad propia

El frontend usa `PATCH /api/auth/profile` para guardar el nombre y el
correo desde la pantalla de edición del perfil.

Request:

```json
{
  "name": "string (1-50)",
  "email": "string (email válido)"
}
```

La respuesta `200` debe devolver el usuario autenticado con su `id`,
`name` y `email` actualizados. El backend debe delegar el cambio de email
en el proveedor de autenticación y aplicar su política de confirmación
del nuevo correo; si la confirmación es obligatoria, debe comunicarlo en
la respuesta o mantener el correo anterior hasta que se confirme.

El frontend rechaza nombres vacíos o de más de 50 caracteres y correos
con formato inválido antes de llamar a esta ruta. El backend sigue siendo
la autoridad final para validar, comprobar duplicados y autorizar el
cambio.

### Color del avatar

El color del avatar es independiente del tema de la página. El frontend
lo envía dentro del mismo ajuste:

```json
{
  "avatar": {
    "shape": "Cube",
    "eyes": "Slant",
    "color": "violet"
  }
}
```

`PATCH /api/auth/settings` debe persistir `avatar.color` en la fila del
perfil y devolverlo dentro de `avatar`. El valor puede ser uno de los
colores existentes (`magenta`, `cyan`, `lime`, `amber`, `crimson`,
`violet`, `acid` o `mono`). No debe modificar `profile.theme`: ese campo
controla el tema de toda la interfaz, mientras que `avatar.color` solo
debe pintar el avatar.

El frontend quiere que, al pulsar el nombre de un piloto en el chat, en
el ranking o en la lista de amigos, se abra su perfil. Hoy solo existe
`GET /api/auth/me` (el propio usuario), así que el perfil de otro piloto
no se puede mostrar.

## Plan de implementación para backend

Este es el trabajo que debe hacer el backend para que toda la edición del
perfil funcione de extremo a extremo.

### Paso 1: ampliar el modelo `profiles`

La fila del perfil debe conservar estos datos:

| Campo | Tipo | Regla |
|---|---|---|
| `name` | `varchar(50)` o equivalente | Opcional, pero si existe debe tener 1-50 caracteres |
| `theme` | enum/string | Tema de toda la interfaz |
| `avatar_shape` | enum/string | Forma del avatar |
| `avatar_eyes` | enum/string | Tipo de ojos |
| `avatar_color` | enum/string | Color solo del avatar |
| `avatar_url` | texto nullable | URL de la foto subida, si existe |

`avatar_color` no debe reutilizar `theme`. Son conceptos diferentes:

- `theme`: cambia la interfaz completa del piloto.
- `avatar_color`: cambia únicamente su avatar.

Valores válidos del color:

```text
mono, magenta, cyan, lime, amber, crimson, violet, acid
```

Valores válidos para forma y ojos deben coincidir con las listas del
frontend. Las cuentas antiguas deben recibir valores por defecto seguros:
`Cube`, `Slant`, `mono` y `avatar_url = null`.

### Paso 2: actualizar `GET /api/auth/me`

La respuesta autenticada debe devolver siempre el perfil completo:

```json
{
  "id": "uuid",
  "email": "pilot@example.com",
  "name": "agarcia",
  "theme": "mono",
  "avatar": {
    "shape": "Cube",
    "eyes": "Slant",
    "color": "violet"
  },
  "avatarUrl": null,
  "level": 1
}
```

Si un campo todavía no existe para una cuenta antigua, devolver `null`
solo donde el contrato lo permita, o aplicar los valores por defecto
indicados en el paso 1. No devolver nombres de columnas internas como
`avatar_shape` dentro del objeto público.

### Paso 3: ampliar `PATCH /api/auth/settings`

Mantener el endpoint existente y aceptar actualizaciones parciales:

```json
{
  "theme": "mono",
  "avatar": {
    "shape": "Cube",
    "eyes": "Slant",
    "color": "violet"
  }
}
```

Reglas obligatorias:

1. Exigir autenticación.
2. Actualizar solo la cuenta del token.
3. Validar todos los enums en backend; no confiar en la validación del cliente.
4. Fusionar los campos recibidos con los existentes.
5. No modificar `theme` cuando solo llegue `avatar`.
6. Devolver el estado final guardado:

```json
{
  "theme": "mono",
  "avatar": {
    "shape": "Cube",
    "eyes": "Slant",
    "color": "violet"
  }
}
```

El frontend envía el avatar al pulsar `SAVE CHANGES`, no al seleccionar
cada opción. El endpoint debe ser idempotente y devolver `200`.

### Paso 4: completar `PATCH /api/auth/profile`

Aceptar nombre y correo:

```json
{
  "name": "nuevo nombre",
  "email": "nuevo@example.com"
}
```

Reglas:

- `401` si no hay sesión.
- `400` para nombre vacío, nombre de más de 50 caracteres o correo
  inválido.
- Normalizar el correo a minúsculas.
- Comprobar que el correo no pertenece a otra cuenta.
- Usar el proveedor de autenticación para cambiar el correo.
- Aplicar la confirmación del nuevo correo si está activada.
- Devolver el usuario final o un estado explícito de
  `emailConfirmationRequired`.
- No cambiar el correo de la base de datos de perfil de forma
  independiente del usuario de autenticación.

Si el proveedor exige confirmación, el backend debe evitar que el frontend
muestre el nuevo correo como confirmado antes de completar el proceso.

### Paso 5: implementar la foto del avatar

La selección de foto necesita persistencia real, no solo una vista previa
del navegador:

1. Crear un bucket privado o correctamente protegido para fotos de perfil.
2. Permitir únicamente al usuario autenticado subir/reemplazar su propia
   foto.
3. Validar tipo MIME y tamaño máximo en backend.
4. Generar un nombre de objeto que no dependa directamente del nombre de
   usuario.
5. Guardar la URL pública firmada o la referencia del objeto en
   `profiles.avatar_url`.
6. Eliminar o sustituir la foto anterior cuando corresponda.
7. Devolver `avatarUrl` en `GET /api/auth/me` y en la respuesta de perfil.

El backend debe garantizar que un usuario no pueda leer, reemplazar o
eliminar la foto de otra cuenta.

### Paso 6: actualizar el perfil público

## 1. Endpoint necesario

### `GET /api/users/:id` — perfil público de un piloto

**Estado:** no existe. Es el único bloqueo para que los nombres sean
enlaces a un perfil real.

**Contrato propuesto:**

```
GET /api/users/:id
Authorization: Bearer <accessToken>
```

Respuesta `200 OK`:

```json
{
  "id": "uuid",
  "name": "string (1-50)",
  "avatar": {
    "shape": "string",
    "eyes": "string",
    "color": "string"
  },
  "avatarUrl": "string | null",
  "theme": "ThemeId | null",
  "createdAt": "ISO-8601"
}
```

Reglas:

- `id` es el UUID del piloto (el mismo que ya lleva la sesión).
- `name`, `avatar` y `theme` salen de la fila `profiles`, igual que en
  `/api/auth/me`, pero sin correo ni datos privados.
- `404` si el piloto no existe.
- `401` sin sesión válida (las rutas de la app exigen login).

## 2. Qué hará el frontend con él

- Nueva ruta `src/app/profile/[id]/page.tsx` que llama a un nuevo
  `apiGetUser(id)` y pinta avatar, nombre y acento (sin correo ni ID).
- En `chat.tsx`, el `byline` del autor del mensaje pasa a ser un
  `<Link href={/profile/${author.id}}>`.
- En `leaderboard.tsx`, el nombre del piloto pasa a ser un enlace a
  `/profile/${entry.pilotId}` (requiere añadir `id` a `LeaderboardEntry`,
  o usar el nombre como slug si el backend lo prefiere).
- En `friends.tsx`, el nombre en los resultados de búsqueda pasa a ser
  un enlace al perfil.

## 3. Cambios menores en el frontend

- Añadir `id?: string` (o `pilotId`) a `LeaderboardEntry` cuando el
  backend lo mande; mientras, se usa el nombre como slug.
- Reutilizar `PilotAvatar`/`Watcher` para pintar el avatar con el acento
  del piloto, igual que en el chat.

## 4. Fuera de alcance (por ahora)

- Logros de otro piloto: requiere que `GET /api/achievements` acepte
  `?userId=`. Se deja para una segunda iteración.
- Edición del perfil ajeno: no aplica; solo lectura.

## 5. Pruebas que debe ejecutar el backend

### Identidad y permisos

- Un usuario autenticado solo puede modificar su propia fila.
- Un usuario no autenticado recibe `401`.
- Intentar modificar el `id` de otra cuenta no es posible.
- El email de otra cuenta no puede reutilizarse.

### Avatar y color

- Guardar forma, ojos y color persiste los tres campos.
- Cambiar `avatar.color` no cambia `theme`.
- Recargar sesión devuelve el color guardado.
- Una selección inválida devuelve `400`.
- `CANCEL` en el frontend no genera ninguna escritura.

### Email y nombre

- Nombre de 1 y 50 caracteres: válido.
- Nombre vacío o de 51 caracteres: `400`.
- Email válido: aceptado según la política de confirmación.
- Email inválido o duplicado: `400` o `409`.
- El token/sesión sigue siendo válido según la política definida tras
  cambiar el correo.

### Foto

- Tipo de archivo no permitido: rechazado.
- Archivo superior al límite: rechazado.
- Un usuario no puede acceder a la foto de otro usuario.
- Reemplazar una foto no deja objetos huérfanos sin control.

## 6. Criterio de "hecho"

1. `GET /api/users/:id` responde con el JSON de arriba para un piloto
   existente y `404` para uno inexistente.
2. Pulsar un nombre en el chat abre `/profile/<id>` con su avatar y
   nombre sin parpadeo de color (el acento sale del propio usuario).
3. Un piloto puede abrir su propio perfil tanto por `/profile` como por
   `/profile/<su id>` sin diferencias.
4. Editar y guardar nombre, correo, forma, ojos, color y foto sobrevive a
   una recarga y a iniciar sesión desde otro dispositivo.
5. El color del avatar nunca cambia el tema global de la página.
6. El panel de edición conserva su tamaño al abrir los selectores y al
   cambiar entre foto y avatar generado.
