# Contribuir a Claude Code Manager

## Desarrollo

### Requisitos

- [Bun](https://bun.sh) >= 1.0
- [Node.js](https://nodejs.org) >= 18
- [Claude Code CLI](https://github.com/anthropics/claude-code)

### Setup

1. Clonar el repositorio:
```bash
git clone <repo-url>
cd claude-code-manager
```

2. Instalar dependencias:
```bash
bun install
```

3. Configurar variables de entorno:
```bash
cp .env.example .env
# Editar .env con tus valores
```

4. Iniciar en modo desarrollo:
```bash
bun run dev
```

Esto iniciará:
- Frontend en http://localhost:3000
- Backend en http://localhost:3001

## Estructura del Código

```
claude-code-manager/
├── apps/
│   ├── web/          # Frontend Next.js
│   │   ├── src/
│   │   │   ├── app/          # Next.js App Router
│   │   │   ├── components/   # Componentes React
│   │   │   ├── hooks/        # Custom hooks
│   │   │   ├── stores/       # Zustand stores
│   │   │   └── lib/          # Utilidades
│   │   └── package.json
│   │
│   └── server/       # Backend Bun + Hono
│       ├── src/
│       │   ├── routes/       # API endpoints
│       │   ├── services/     # Lógica de negocio
│       │   ├── ws/           # WebSocket handler
│       │   ├── db/           # Base de datos
│       │   └── index.ts      # Entry point
│       └── package.json
│
└── packages/
    └── shared/       # Tipos compartidos
        └── src/
            └── types.ts
```

## Scripts Disponibles

### Root
- `bun run dev` - Iniciar todo en desarrollo
- `bun run build` - Build de todo
- `bun run lint` - Lint de todo

### Backend (apps/server)
- `bun run dev` - Iniciar servidor en modo desarrollo
- `bun run build` - Build del servidor
- `bun run start` - Iniciar servidor en producción

### Frontend (apps/web)
- `bun run dev` - Iniciar Next.js en desarrollo
- `bun run build` - Build de Next.js
- `bun run start` - Iniciar Next.js en producción

## Convenciones de Código

### TypeScript
- Usar tipos estrictos
- Evitar `any` (usar `unknown` si es necesario)
- Preferir interfaces sobre types para objetos

### React
- Componentes funcionales con hooks
- Props tipados con TypeScript
- Usar `'use client'` solo cuando sea necesario (Next.js)

### Nombres
- Componentes: PascalCase (`SessionCard.tsx`)
- Archivos: kebab-case para utilidades (`session-manager.ts`)
- Hooks: camelCase con prefijo `use` (`useWebSocket.ts`)

## Testing

```bash
# Backend tests
cd apps/server
bun test

# Frontend tests (cuando se implementen)
cd apps/web
npm test
```

## Docker

Build y correr con Docker:

```bash
docker-compose up -d
```

## Pull Requests

1. Fork el repositorio
2. Crear una rama: `git checkout -b feature/mi-feature`
3. Commit cambios: `git commit -am 'Add: nueva feature'`
4. Push: `git push origin feature/mi-feature`
5. Crear Pull Request

## Reporte de Bugs

Por favor reportar bugs en [GitHub Issues](https://github.com/tu-usuario/claude-code-manager/issues)

Incluir:
- Descripción del bug
- Pasos para reproducir
- Comportamiento esperado vs actual
- Screenshots si es posible
- Información del entorno (OS, versiones, etc.)
