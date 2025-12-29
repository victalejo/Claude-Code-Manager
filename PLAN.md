# Claude Code Manager - Plan de Desarrollo

## 🎯 Visión del Proyecto

Una interfaz web que permite gestionar múltiples proyectos, cada uno con múltiples sesiones de Claude Code corriendo en paralelo en un VPS remoto, mientras la UI corre ligera en el navegador local.

---

## 🏗️ Arquitectura General

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                           TU PC (Solo Navegador)                            │
│                                                                             │
│  ┌─────────────────────────────────────────────────────────────────────┐    │
│  │                     Claude Code Manager UI                          │    │
│  │  ┌─────────────────────────────────────────────────────────────┐   │    │
│  │  │  📁 Proyectos          │  🖥️ Sesiones Activas               │   │    │
│  │  │  ├─ wasapaso           │  ┌─────────────────────────────┐   │   │    │
│  │  │  │  ├─ sesión-1 🟢     │  │ wasapaso/sesión-1          │   │   │    │
│  │  │  │  ├─ sesión-2 🟢     │  │ [Plan Mode] Refactoring... │   │   │    │
│  │  │  │  └─ sesión-3 🟡     │  │ > Analizando auth.ts...    │   │   │    │
│  │  │  ├─ mano-robot         │  └─────────────────────────────┘   │   │    │
│  │  │  │  └─ sesión-1 🟢     │  ┌─────────────────────────────┐   │   │    │
│  │  │  └─ cliente-xyz        │  │ wasapaso/sesión-2          │   │   │    │
│  │  │     └─ sesión-1 ⏸️     │  │ [Execute] npm test...      │   │   │    │
│  │  └─────────────────────────────────────────────────────────────┘   │    │
│  └─────────────────────────────────────────────────────────────────────┘    │
│                                    │                                        │
│                              WebSocket                                      │
│                                    │                                        │
└────────────────────────────────────┼────────────────────────────────────────┘
                                     │
                              ═══════════════
                                 INTERNET
                              ═══════════════
                                     │
┌────────────────────────────────────┼────────────────────────────────────────┐
│                          VPS CONTABO (Trabajo Pesado)                       │
│                                    │                                        │
│  ┌─────────────────────────────────┴───────────────────────────────────┐    │
│  │                      Backend (Bun + Hono)                           │    │
│  │  ┌──────────────┐  ┌──────────────┐  ┌──────────────────────────┐   │    │
│  │  │ REST API     │  │ WebSocket    │  │ Session Manager          │   │    │
│  │  │ /projects    │  │ Server       │  │ - spawn/kill processes   │   │    │
│  │  │ /sessions    │  │ /ws/:project │  │ - stream multiplexing    │   │    │
│  │  └──────────────┘  └──────────────┘  └──────────────────────────┘   │    │
│  └─────────────────────────────────┬───────────────────────────────────┘    │
│                                    │                                        │
│  ┌─────────────────────────────────┴───────────────────────────────────┐    │
│  │                    Procesos Claude Code                             │    │
│  │                                                                     │    │
│  │  /home/projects/wasapaso/                                           │    │
│  │  ├─ [PID 1234] claude -p --session-1 --output-format stream-json   │    │
│  │  ├─ [PID 1235] claude -p --session-2 --output-format stream-json   │    │
│  │  └─ [PID 1236] claude -p --session-3 --permission-mode plan        │    │
│  │                                                                     │    │
│  │  /home/projects/mano-robot/                                         │    │
│  │  └─ [PID 1240] claude -p --session-1 --output-format stream-json   │    │
│  │                                                                     │    │
│  └─────────────────────────────────────────────────────────────────────┘    │
│                                                                             │
│  ┌─────────────────────────────────────────────────────────────────────┐    │
│  │  SQLite DB                                                          │    │
│  │  - projects, sessions, messages, plans, settings                    │    │
│  └─────────────────────────────────────────────────────────────────────┘    │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## 📊 Modelo de Datos

```sql
-- Proyectos (repos/carpetas)
CREATE TABLE projects (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  path TEXT NOT NULL,              -- /home/projects/wasapaso
  git_url TEXT,                    -- git@github.com:user/repo.git
  description TEXT,
  claude_md TEXT,                  -- Contenido de CLAUDE.md
  settings JSON,                   -- Configuración específica del proyecto
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Sesiones de Claude Code (múltiples por proyecto)
CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id),
  name TEXT,                       -- "refactor-auth", "fix-tests", etc.
  claude_session_id TEXT,          -- ID interno de Claude Code
  status TEXT DEFAULT 'idle',      -- idle, planning, executing, paused, error
  permission_mode TEXT DEFAULT 'plan',  -- plan, acceptEdits, manual
  allowed_tools JSON,              -- ["Read", "Write", "Bash(npm *)"]
  pid INTEGER,                     -- Process ID en el sistema
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  last_activity DATETIME
);

-- Mensajes/Eventos de cada sesión
CREATE TABLE messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id TEXT NOT NULL REFERENCES sessions(id),
  type TEXT NOT NULL,              -- user, assistant, tool_use, tool_result, system
  content JSON NOT NULL,           -- Contenido del mensaje
  cost_usd REAL,                   -- Costo acumulado
  tokens_used INTEGER,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Planes generados (para Plan Mode)
CREATE TABLE plans (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id TEXT NOT NULL REFERENCES sessions(id),
  content TEXT NOT NULL,           -- Markdown del plan
  status TEXT DEFAULT 'pending',   -- pending, approved, rejected, executed
  approved_at DATETIME,
  executed_at DATETIME,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Cola de tareas pendientes (opcional, para batch processing)
CREATE TABLE task_queue (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id TEXT NOT NULL REFERENCES sessions(id),
  prompt TEXT NOT NULL,
  priority INTEGER DEFAULT 0,
  status TEXT DEFAULT 'queued',    -- queued, running, completed, failed
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

---

## 🔌 API Endpoints

### REST API

```yaml
# Proyectos
GET    /api/projects                    # Listar todos los proyectos
POST   /api/projects                    # Crear proyecto (clone repo o crear carpeta)
GET    /api/projects/:id                # Detalle de proyecto
PUT    /api/projects/:id                # Actualizar proyecto
DELETE /api/projects/:id                # Eliminar proyecto

# Sesiones
GET    /api/projects/:id/sessions       # Listar sesiones del proyecto
POST   /api/projects/:id/sessions       # Crear nueva sesión
GET    /api/sessions/:id                # Detalle de sesión
PUT    /api/sessions/:id                # Actualizar sesión (cambiar modo, etc.)
DELETE /api/sessions/:id                # Terminar y eliminar sesión

# Mensajes
GET    /api/sessions/:id/messages       # Historial de mensajes
POST   /api/sessions/:id/messages       # Enviar mensaje a Claude

# Planes (Plan Mode)
GET    /api/sessions/:id/plans          # Listar planes de la sesión
POST   /api/sessions/:id/plans/:planId/approve   # Aprobar plan
POST   /api/sessions/:id/plans/:planId/reject    # Rechazar plan
PUT    /api/sessions/:id/plans/:planId           # Editar plan

# Sistema
GET    /api/system/stats                # CPU, RAM, procesos activos
GET    /api/system/health               # Health check
```

### WebSocket Events

```typescript
// Cliente → Servidor
interface ClientEvents {
  'session:subscribe': { sessionId: string };
  'session:unsubscribe': { sessionId: string };
  'session:send': { sessionId: string; message: string };
  'session:interrupt': { sessionId: string };  // Ctrl+C
  'session:switchMode': { sessionId: string; mode: 'plan' | 'acceptEdits' };
  'plan:approve': { sessionId: string; planId: string };
  'plan:reject': { sessionId: string; planId: string };
}

// Servidor → Cliente
interface ServerEvents {
  'session:output': {
    sessionId: string;
    type: 'text' | 'tool_use' | 'tool_result' | 'thinking';
    content: any;
  };
  'session:status': { sessionId: string; status: SessionStatus };
  'session:plan': { sessionId: string; planId: string; content: string };
  'session:error': { sessionId: string; error: string };
  'session:cost': { sessionId: string; costUsd: number; tokens: number };
  'system:stats': { cpu: number; memory: number; activeSessions: number };
}
```

---

## 🖥️ UI - Layout Principal

```
┌─────────────────────────────────────────────────────────────────────────┐
│  🤖 Claude Code Manager                    [CPU: 45%] [RAM: 12GB] [👤]  │
├────────────────────┬────────────────────────────────────────────────────┤
│                    │                                                    │
│  📁 PROYECTOS      │  SESIONES ACTIVAS                    [Grid/List]  │
│  ───────────────   │  ────────────────────────────────────────────────  │
│                    │                                                    │
│  ▼ wasapaso     🟢 │  ┌─────────────────────┐ ┌─────────────────────┐   │
│    ├─ api-refac 🟢 │  │ wasapaso/api-refac  │ │ wasapaso/tests      │   │
│    ├─ tests     🟡 │  │ [Plan ▼] 🟢         │ │ [Execute ▼] 🟡      │   │
│    └─ + nueva      │  ├─────────────────────┤ ├─────────────────────┤   │
│                    │  │ 📋 Plan generado:   │ │ $ npm test          │   │
│  ▼ mano-robot   🟢 │  │ 1. Extraer handlers │ │ PASS auth.test.ts   │   │
│    └─ firmware  🟢 │  │ 2. Crear middleware │ │ FAIL user.test.ts   │   │
│                    │  │ 3. Update routes    │ │ > 2 passed, 1 fail  │   │
│  ▶ cliente-xyz  ⚫ │  │                     │ │                     │   │
│                    │  │ [✅] [✏️] [❌]       │ │ > _                 │   │
│  ──────────────    │  └─────────────────────┘ └─────────────────────┘   │
│  [+ Nuevo Proyecto]│                                                    │
│                    │  ┌─────────────────────┐                           │
│  💰 Costo hoy:     │  │ mano/firmware       │                           │
│  $2.45 USD         │  │ [Execute ▼] 🟢      │                           │
│                    │  ├─────────────────────┤                           │
│  📊 Sesiones: 4/10 │  │ Compilando ESP32... │                           │
│                    │  │ ████████░░ 80%      │                           │
│                    │  └─────────────────────┘                           │
└────────────────────┴────────────────────────────────────────────────────┘
```

---

## 📦 Componentes React

```
src/components/
├── layout/
│   ├── Sidebar.tsx              # Panel izquierdo con proyectos
│   ├── Header.tsx               # Stats, usuario, settings
│   └── SessionGrid.tsx          # Grid de sesiones activas
│
├── projects/
│   ├── ProjectTree.tsx          # Árbol colapsable de proyectos
│   ├── ProjectItem.tsx          # Proyecto + sus sesiones
│   ├── NewProjectModal.tsx      # Crear/clonar proyecto
│   └── ProjectSettings.tsx      # Config del proyecto
│
├── sessions/
│   ├── SessionCard.tsx          # Card de sesión (el componente principal)
│   │   ├── SessionHeader.tsx    # Nombre, status, modo, cerrar
│   │   ├── SessionTerminal.tsx  # xterm.js para output
│   │   ├── SessionInput.tsx     # Input para enviar mensajes
│   │   └── SessionControls.tsx  # Mode toggle, tools, interrupt
│   ├── PlanViewer.tsx           # Visualizar plan markdown
│   ├── PlanEditor.tsx           # Editar plan antes de aprobar
│   └── PlanActions.tsx          # Aprobar/Rechazar/Editar
│
├── system/
│   ├── SystemStats.tsx          # CPU, RAM en tiempo real
│   ├── CostTracker.tsx          # Costo acumulado
│   └── ProcessMonitor.tsx       # Lista de PIDs activos
│
└── shared/
    ├── ModeSelector.tsx         # Dropdown: Plan/Execute/Manual
    ├── ToolsSelector.tsx        # Multi-select de herramientas
    ├── StatusBadge.tsx          # 🟢🟡🔴⚫
    └── MarkdownViewer.tsx       # Renderizar markdown
```

---

## ⚙️ Session Manager (Backend Core)

```typescript
// services/session-manager.ts
import { spawn, ChildProcess } from 'child_process';
import { EventEmitter } from 'events';

interface SessionConfig {
  id: string;
  projectId: string;
  projectPath: string;
  name: string;
  permissionMode: 'plan' | 'acceptEdits' | 'manual';
  allowedTools: string[];
}

class ClaudeSession extends EventEmitter {
  private process: ChildProcess | null = null;
  private claudeSessionId: string | null = null;
  public status: 'idle' | 'running' | 'paused' | 'error' = 'idle';

  constructor(public config: SessionConfig) {
    super();
  }

  async start(initialPrompt: string): Promise<void> {
    const args = this.buildArgs(initialPrompt);

    this.process = spawn('claude', args, {
      cwd: this.config.projectPath,
      env: { ...process.env }
    });

    this.status = 'running';
    this.emit('status', this.status);

    // Procesar stdout línea por línea (stream-json)
    let buffer = '';
    this.process.stdout?.on('data', (chunk) => {
      buffer += chunk.toString();
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        if (line.trim()) {
          this.processLine(line);
        }
      }
    });

    this.process.stderr?.on('data', (data) => {
      this.emit('error', { error: data.toString() });
    });

    this.process.on('exit', (code) => {
      this.status = code === 0 ? 'idle' : 'error';
      this.emit('status', this.status);
      this.emit('exit', code);
    });
  }

  private buildArgs(prompt: string): string[] {
    const args = [
      '-p', prompt,
      '--output-format', 'stream-json',
      '--permission-mode', this.config.permissionMode,
    ];

    if (this.config.allowedTools.length > 0) {
      args.push('--allowedTools', this.config.allowedTools.join(','));
    }

    if (this.claudeSessionId) {
      args.push('--resume', this.claudeSessionId);
    }

    return args;
  }

  private processLine(line: string): void {
    try {
      const event = JSON.parse(line);

      // Capturar session_id de Claude
      if (event.session_id) {
        this.claudeSessionId = event.session_id;
      }

      // Emitir eventos según tipo
      switch (event.type) {
        case 'assistant':
          this.emit('output', { type: 'assistant', content: event.message });
          break;
        case 'user':
          this.emit('output', { type: 'user', content: event.message });
          break;
        case 'tool_use':
          this.emit('output', { type: 'tool_use', content: event });
          break;
        case 'tool_result':
          this.emit('output', { type: 'tool_result', content: event });
          break;
        case 'result':
          this.emit('result', {
            content: event.result,
            costUsd: event.cost_usd,
            tokens: event.total_tokens
          });
          break;
      }
    } catch {
      // Texto plano, emitir como tal
      this.emit('output', { type: 'text', content: line });
    }
  }

  async sendMessage(message: string): Promise<void> {
    if (!this.process || this.status !== 'running') {
      // Iniciar nueva ejecución con el mensaje
      await this.start(message);
      return;
    }

    // Input bidireccional via stdin
    const input = JSON.stringify({
      type: 'user',
      message: {
        role: 'user',
        content: [{ type: 'text', text: message }]
      }
    });

    this.process.stdin?.write(input + '\n');
  }

  interrupt(): void {
    if (this.process) {
      this.process.kill('SIGINT');
      this.status = 'paused';
      this.emit('status', this.status);
    }
  }

  kill(): void {
    if (this.process) {
      this.process.kill('SIGTERM');
      this.process = null;
      this.status = 'idle';
    }
  }

  switchMode(newMode: 'plan' | 'acceptEdits'): void {
    this.config.permissionMode = newMode;
    // El nuevo modo se aplicará en el próximo mensaje
  }

  getInfo() {
    return {
      id: this.config.id,
      projectId: this.config.projectId,
      name: this.config.name,
      status: this.status,
      mode: this.config.permissionMode,
      pid: this.process?.pid,
      claudeSessionId: this.claudeSessionId
    };
  }
}

// Manager global de sesiones
class SessionManager {
  private sessions = new Map<string, ClaudeSession>();

  create(config: SessionConfig): ClaudeSession {
    const session = new ClaudeSession(config);
    this.sessions.set(config.id, session);
    return session;
  }

  get(id: string): ClaudeSession | undefined {
    return this.sessions.get(id);
  }

  getByProject(projectId: string): ClaudeSession[] {
    return Array.from(this.sessions.values())
      .filter(s => s.config.projectId === projectId);
  }

  remove(id: string): void {
    const session = this.sessions.get(id);
    if (session) {
      session.kill();
      this.sessions.delete(id);
    }
  }

  getAll(): ClaudeSession[] {
    return Array.from(this.sessions.values());
  }

  getStats() {
    const all = this.getAll();
    return {
      total: all.length,
      running: all.filter(s => s.status === 'running').length,
      idle: all.filter(s => s.status === 'idle').length,
      error: all.filter(s => s.status === 'error').length
    };
  }
}

export const sessionManager = new SessionManager();
export { ClaudeSession, SessionConfig };
```

---

## 📁 Estructura del Proyecto

```
claude-code-manager/
├── apps/
│   ├── web/                          # Frontend Next.js
│   │   ├── src/
│   │   │   ├── app/
│   │   │   │   ├── layout.tsx
│   │   │   │   ├── page.tsx          # Dashboard
│   │   │   │   └── settings/page.tsx
│   │   │   ├── components/           # Ver sección anterior
│   │   │   ├── hooks/
│   │   │   │   ├── useWebSocket.ts
│   │   │   │   ├── useSession.ts
│   │   │   │   └── useProjects.ts
│   │   │   ├── stores/
│   │   │   │   ├── sessionStore.ts   # Zustand
│   │   │   │   └── projectStore.ts
│   │   │   └── lib/
│   │   │       ├── api.ts
│   │   │       └── types.ts
│   │   ├── package.json
│   │   └── tailwind.config.ts
│   │
│   └── server/                       # Backend Bun + Hono
│       ├── src/
│       │   ├── index.ts              # Entry point
│       │   ├── routes/
│       │   │   ├── projects.ts
│       │   │   ├── sessions.ts
│       │   │   └── system.ts
│       │   ├── services/
│       │   │   ├── session-manager.ts
│       │   │   └── project-service.ts
│       │   ├── ws/
│       │   │   └── handler.ts
│       │   └── db/
│       │       ├── schema.ts
│       │       └── index.ts
│       ├── package.json
│       └── Dockerfile
│
├── packages/
│   └── shared/
│       └── types.ts                  # Tipos compartidos
│
├── docker-compose.yml
├── .env.example
├── turbo.json
└── package.json
```

---

## 🚀 Fases de Desarrollo

### Fase 1: MVP Básico (Semana 1-2)
- [ ] Setup monorepo (Turborepo + Bun)
- [ ] Backend: Hono server básico
- [ ] Backend: Session Manager (spawn un proceso Claude)
- [ ] Backend: WebSocket para streaming
- [ ] Frontend: Layout básico con sidebar
- [ ] Frontend: Un SessionCard funcional
- [ ] Probar: Enviar prompt → recibir stream → mostrar en UI

### Fase 2: Plan Mode (Semana 3)
- [ ] Backend: Detectar planes en stream de Claude
- [ ] Backend: Guardar planes en DB
- [ ] Frontend: PlanViewer component
- [ ] Frontend: Aprobar/Rechazar planes
- [ ] Frontend: Editar planes antes de aprobar
- [ ] Flujo completo: Plan → Editar → Aprobar → Ejecutar

### Fase 3: Multi-Project (Semana 4)
- [ ] Backend: CRUD de proyectos
- [ ] Backend: Clonar repos git
- [ ] Frontend: ProjectTree component
- [ ] Frontend: NewProjectModal
- [ ] Gestionar múltiples proyectos

### Fase 4: Multi-Session (Semana 5)
- [ ] Backend: Múltiples sesiones por proyecto
- [ ] Backend: Session multiplexing en WebSocket
- [ ] Frontend: SessionGrid component
- [ ] Frontend: Tabs para múltiples sesiones
- [ ] Limitar sesiones concurrentes (ej: max 10)

### Fase 5: Features Avanzados (Semana 6+)
- [ ] Sistema de permisos granular
- [ ] ToolsSelector UI
- [ ] Cost tracking y límites
- [ ] Logs persistentes
- [ ] Búsqueda en historial
- [ ] Export/Import de sesiones
- [ ] Docker deployment
- [ ] Auth (opcional)

---

## 🛠️ Stack Tecnológico

### Backend
- **Runtime**: Bun
- **Framework**: Hono (lightweight)
- **Database**: SQLite con Drizzle ORM
- **WebSocket**: Hono WebSocket helper
- **Process Management**: Node.js `child_process`

### Frontend
- **Framework**: Next.js 14 (App Router)
- **UI Library**: Shadcn/UI + Tailwind CSS
- **State**: Zustand
- **Terminal**: xterm.js
- **Markdown**: react-markdown + remark-gfm
- **Icons**: Lucide React

### DevOps
- **Monorepo**: Turborepo
- **Package Manager**: Bun
- **Containerization**: Docker + docker-compose
- **Deployment**: VPS (Contabo/DigitalOcean)

---

## 🔐 Consideraciones de Seguridad

1. **Aislamiento de Procesos**: Cada sesión de Claude corre en su propio proceso
2. **Permisos**: Control granular de qué herramientas puede usar cada sesión
3. **Path Validation**: Validar que Claude no acceda fuera de su directorio de proyecto
4. **Rate Limiting**: Limitar requests a la API
5. **Auth (Futuro)**: JWT tokens para multi-usuario
6. **Secrets**: Usar `.env` para API keys, nunca committear

---

## 📝 Variables de Entorno

```bash
# Backend
PORT=3001
DATABASE_URL=./data/claude-manager.db
ANTHROPIC_API_KEY=sk-ant-xxx

# Frontend
NEXT_PUBLIC_API_URL=http://localhost:3001
NEXT_PUBLIC_WS_URL=ws://localhost:3001

# Limits
MAX_CONCURRENT_SESSIONS=10
MAX_COST_PER_DAY_USD=50
```

---

## 🧪 Testing

- **Backend**: Bun test para services
- **Frontend**: Vitest + Testing Library
- **E2E**: Playwright (opcional)

---

## 📈 Métricas y Monitoreo

- Dashboard en tiempo real con:
  - Sesiones activas
  - CPU/RAM por sesión
  - Costo acumulado (día/mes)
  - Tokens consumidos
  - Tiempo de uptime

---

## 🚧 Limitaciones Conocidas (MVP)

1. No auth (single-user)
2. No encryption en WebSocket
3. SQLite (no escalable a miles de sesiones)
4. Costo tracking básico (sin breakdown por herramienta)
5. No rollback de cambios

---

## 🎨 UI/UX Inspiración

- **VS Code**: Tabs, split panes
- **Vercel Dashboard**: Clean, modern
- **Railway**: Real-time logs
- **Linear**: Fast, keyboard shortcuts

---

## 📚 Referencias

- [Claude Code CLI Docs](https://github.com/anthropics/claude-code)
- [Hono Documentation](https://hono.dev)
- [Turborepo Guide](https://turbo.build/repo/docs)
- [xterm.js](https://xtermjs.org)
- [Shadcn/UI](https://ui.shadcn.com)
