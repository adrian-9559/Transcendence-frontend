# Transcendence-frontend (submódulo, repo privado independiente)

Todo el código del frontend vive aquí. Stack aún sin definir: este README solo
cubre el uso Git correcto del submódulo.

## Uso correcto

```bash
# entrar al hijo y trabajar en rama
cd frontend
git checkout -b feat/mi-cambio
# ... editar ...
git add -A && git commit -m "feat: ..." && git push -u origin feat/mi-cambio
# PR en GitHub contra Transcendence-frontend, merge a main
```

Después de cada merge, alguien debe actualizar el puntero en el repo padre
(ver `Transcendence/README.md` §3).

## Prohibido

- No editar código de backend o SQL suelto aquí.
- No commitear `.env` ni secretos.
