# Claude Code Manager

Una interfaz web que permite gestionar múltiples proyectos, cada uno con múltiples sesiones de Claude Code corriendo en paralelo en un VPS remoto.

## Estructura del Proyecto

```
claude-code-manager/
├── apps/
│   ├── web/          # Frontend Next.js
│   └── server/       # Backend Bun + Hono
├── packages/
│   └── shared/       # Tipos compartidos
└── PLAN.md          # Plan de desarrollo completo
```

## Requisitos

- [Bun](https://bun.sh) >= 1.0
- [Node.js](https://nodejs.org) >= 18
- [Claude Code CLI](https://github.com/anthropics/claude-code)

## Setup

1. Instalar dependencias:
```bash
bun install
```

2. Configurar variables de entorno:
```bash
cp .env.example .env
# Editar .env con tus valores
```

3. Iniciar en modo desarrollo:
```bash
bun run dev
```

Esto iniciará:
- Frontend en http://localhost:3000
- Backend en http://localhost:3001

## Estado del Proyecto

Ver [PLAN.md](./PLAN.md) para el plan de desarrollo completo.

**Estado actual**: Setup inicial del monorepo

### Fase 1: MVP Básico (En progreso)
- [x] Setup monorepo (Turborepo + Bun)
- [ ] Backend: Hono server básico
- [ ] Backend: Session Manager
- [ ] Backend: WebSocket para streaming
- [ ] Frontend: Layout básico
- [ ] Frontend: SessionCard funcional

## Licencia

MIT
