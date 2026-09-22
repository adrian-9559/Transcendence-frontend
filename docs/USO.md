# Uso del repositorio frontend

Todo el código del frontend de Transcendence vive aquí: SPA, vistas del
juego, perfiles y estilos. Stack aún sin definir.

Este repo es un **submódulo** del padre `Transcendence`: GitHub lo versiona
por separado y el padre solo guarda un puntero a su commit.

## 1. Alcance: qué va aquí y qué no

**Sí:** código frontend, estilos, assets, tests del frontend, su
`package.json`/`Dockerfile`, docs propias del frontend.

**No:** código de backend (va en `Transcendence-backend`), SQL suelto
(va en `database/` del padre), secretos (`.env` nunca se commitea).

## 2. Flujo de trabajo

Se trabaja siempre desde la copia integrada en el padre
(`Transcendence/frontend`), nunca clonando este repo por separado,
para no perder la referencia del puntero.

```bash
cd Transcendence/frontend
git checkout main && git pull          # partir de un main limpio
git checkout -b feat/mi-cambio
# ... editar ...
git add -A
git commit -m "feat: descripción en imperativo"
git push -u origin feat/mi-cambio
```

PR en GitHub contra `Transcendence-frontend`, merge a `main`. Tras el merge:

```bash
git checkout main && git pull          # traer el merge
```

Y alguien actualiza el puntero en el padre (ver guía del padre):

```bash
cd .. && git add frontend && git commit -m "chore: update frontend pointer" && git push
```

> Sin ese último paso el equipo sigue viendo el frontend antiguo aunque tu
> código ya esté en `main`.

## 3. Convención de commits

`feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:` en minúsculas
e imperativo ("add", no "added").

## 4. Ramas

`main` protegida (solo vía PR). Ramas de trabajo: `feat/*`, `fix/*`.
Borra la rama tras el merge para mantener el repo limpio.
