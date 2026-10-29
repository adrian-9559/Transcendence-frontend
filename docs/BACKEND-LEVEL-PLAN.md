# Plan de backend: nivel del piloto

El frontend ya lee `user.level` en `SessionUser` y lo pinta en el perfil
(`LEVEL XX`). Mientras el backend no lo envíe, se muestra `LEVEL 01` como
placeholder, así que no hay regresión.

## 1. Dónde vive el nivel

Opción A (recomendada): columna `level` en la tabla `profiles`, junto a
`theme`, `avatar_shape` y `avatar_eyes`. Tipo `integer`, default `1`,
not null.

Opción B: calcularlo a partir del progreso de logros (XP). Si se elige
esta, el backend debe exponerlo igualmente como campo en `/api/auth/me`
y en `GET /api/users/:id` para no duplicar la lógica en el cliente.

## 2. Contrato

`GET /api/auth/me` y `GET /api/users/:id` deben incluir:

```json
{
  "level": 3
}
```

- Entero positivo (>= 1).
- `null` solo si la cuenta es anterior al campo; el frontend cae al
  placeholder `01`.

## 3. Actualización

- Al crear cuenta: `level = 1`.
- Al subir de nivel (por logros/XP): `PATCH /api/auth/settings` o una
  ruta dedicada actualiza `level`. El frontend ya envía el diff de
  ajustes por `PATCH /api/auth/settings`; se puede añadir `level` al
  mismo cuerpo si se quiere reutilizar el flujo de debounce.
- El frontend NO calcula el nivel: solo lo lee y lo pinta.

## 4. Criterio de "hecho"

1. Un usuario recién creado tiene `level: 1` en `/api/auth/me`.
2. El perfil pinta `LEVEL 01` para ese usuario (sin placeholder).
3. Subir el nivel en el backend se refleja en el perfil tras recargar.
