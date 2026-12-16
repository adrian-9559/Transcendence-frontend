# Transcendence-frontend (privado)

Web del juego **Lunar Lander** (edición vector-arcade): portada, login,
modos de juego con Unity WebGL embebido, perfil, logros, ranking, chat y
ajustes de tema.

**Stack**: Next.js 16 (App Router, Server Actions) + React 19 + Tailwind
CSS 4. El backend vive en el repo `Transcendence-backend`.

Repo independiente pero integrado como submódulo en
[`Transcendence`](https://github.com/adrian-9559/Transcendence) (padre).

## Documentación

- **[docs/FRONTEND.md](docs/FRONTEND.md)** — guía general con capturas:
  páginas, arquitectura, autenticación, juego, temas y comandos.
- **[docs/UNITY.md](docs/UNITY.md)** — el módulo de juego: scripts,
  builds, flujo de partidas y puente con la web.
- **[docs/LOGROS.md](docs/LOGROS.md)** — catálogo de logros en la BD y
  recalibración de umbrales.
- **[docs/USO.md](docs/USO.md)** — arrancar en local, fallos de login,
  flujo de ramas y convención de commits. Léelo antes de tu primer
  `commit`.
- La operativa de submódulos (punteros, clonado) está en la
[guía de equipo del padre](https://github.com/adrian-9559/Transcendence/blob/main/docs/GUIA-EQUIPO.md).
