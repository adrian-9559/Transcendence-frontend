# Plan de backend: foto de perfil + avatar (blobatar)

El frontend ya soporta dos modos: si `user.avatarUrl` existe se pinta la
foto; si no, se pinta el avatar (blobatar) basado en `avatar_shape`/
`avatar_eyes`. La subida de foto está preparada en la UI
(`UPLOAD PHOTO` / `USE AVATAR`) pero la persistencia requiere backend.

## 1. Campo en `profiles`

- `avatar_url TEXT NULL` — URL pública de la foto de perfil.
- Si es `null`, el frontend usa el blobatar.

## 2. Contrato de lectura

`GET /api/auth/me` y `GET /api/users/:id` incluyen:

```json
{
  "avatarUrl": "https://.../photo.jpg" | null
}
```

El normalizador del frontend acepta `avatarUrl` o `avatar_url`.

## 3. Subida de foto

### Opción A — upload directo al backend

```
POST /api/auth/avatar
Authorization: Bearer <accessToken>
Content-Type: multipart/form-data
body: file=<image>
```

Respuesta `200 OK`:

```json
{ "avatarUrl": "https://.../photo.jpg" }
```

- Validar tipo (jpeg/png/webp) y tamaño (<= 2 MB).
- Guardar en storage (Supabase Storage o S3) y devolver URL pública.
- Actualizar `profiles.avatar_url`.

### Opción B — URL firmada (recomendada)

```
POST /api/auth/avatar/presign
Authorization: Bearer <accessToken>
```

Respuesta: `{ "uploadUrl": "...", "publicUrl": "..." }`. El cliente sube
directo al storage con `uploadUrl` y luego llama a
`PATCH /api/auth/settings` con `{ avatarUrl: publicUrl }`.

## 4. Borrado / volver al avatar

```
DELETE /api/auth/avatar
Authorization: Bearer <accessToken>
```

Pone `avatar_url = null`. El frontend vuelve a pintar el blobatar.

## 5. Criterio de "hecho"

1. Un usuario puede subir una foto y verla en su perfil tras recargar.
2. Si no tiene foto, se ve el blobatar.
3. Al borrar la foto, vuelve el blobatar sin recargar la página.
4. `GET /api/users/:id` devuelve `avatarUrl` para que el perfil público
   de otro piloto también muestre su foto.
