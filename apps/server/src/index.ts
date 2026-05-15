import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { logger } from 'hono/logger';
import { initDb } from './db';
import projectsRoutes from './routes/projects';
import sessionsRoutes from './routes/sessions';
import systemRoutes from './routes/system';
import plansRoutes from './routes/plans';
import logsRoutes from './routes/logs';
import permissionsRoutes from './routes/permissions';
import exportRoutes from './routes/export';
import authRoutes from './routes/auth';
import setupRoutes from './routes/setup';
import { authMiddleware } from './middleware/auth';
import { handleWebSocket, handleWebSocketClose } from './ws/handler';
import { sessionManager } from './services/session-manager';

type WSData = {
  subscribedSessions: Set<string>;
  listeners: Map<string, any>;
};

const app = new Hono();

// Middleware
app.use('*', logger());
app.use(
  '*',
  cors({
    origin: [
      'http://localhost:3000',
      'http://localhost:3001',
      'https://desarrollo.victalejo.dev',
      'https://code.victalejo.dev',
    ],
    credentials: true,
  })
);

// Health check
app.get('/', (c) => {
  return c.json({
    name: 'Claude Code Manager API',
    version: '0.1.0',
    status: 'ok',
  });
});

// Rutas públicas (sin autenticación)
app.route('/api/setup', setupRoutes);

// /api/auth/me requires a valid session — must be protected. The other auth
// routes (login, verify-2fa, refresh, logout) are public.
app.use('/api/auth/me', authMiddleware);
app.route('/api/auth', authRoutes);

// Middleware de autenticación para rutas protegidas
app.use('/api/projects/*', authMiddleware);
app.use('/api/sessions/*', authMiddleware);
app.use('/api/plans/*', authMiddleware);
app.use('/api/system/*', authMiddleware);
app.use('/api/logs/*', authMiddleware);
app.use('/api/permissions/*', authMiddleware);
app.use('/api/export/*', authMiddleware);

// Rutas protegidas
app.route('/api/projects', projectsRoutes);
app.route('/api/sessions', sessionsRoutes);
app.route('/api/plans', plansRoutes);
app.route('/api/system', systemRoutes);
app.route('/api', logsRoutes);
app.route('/api', permissionsRoutes);
app.route('/api', exportRoutes);

const PORT = process.env.PORT || 3001;

// Inicializar DB
await initDb();

// Rehidratar sesiones desde la DB para que sobrevivan reinicios del backend.
// El proceso `claude` no resucita aquí — se respawnea en el próximo sendMessage,
// y como guardamos el claude_session_id en DB, --resume continúa la conversación.
const hydrationResult = await sessionManager.hydrate();
console.log(`📦 Hydrated sessions: ${hydrationResult.hydrated} (skipped ${hydrationResult.skipped})`);

// Servidor con WebSocket
const server = Bun.serve<WSData, never>({
  port: Number(PORT),
  fetch(req, srv) {
    const url = new URL(req.url);
    if (url.pathname === '/ws') {
      // Bun's WS upgrade — must attach the per-connection data here.
      const ok = srv.upgrade(req, {
        data: { subscribedSessions: new Set<string>(), listeners: new Map<string, any>() },
      });
      if (ok) return;
      return new Response('WebSocket upgrade failed', { status: 400 });
    }
    return app.fetch(req);
  },
  websocket: {
    message: (ws, message) => {
      handleWebSocket(ws, message.toString());
    },
    open: () => {
      console.log('WebSocket client connected');
    },
    close: (ws) => {
      console.log('WebSocket client disconnected');
      handleWebSocketClose(ws);
    },
  },
});

console.log(`
🚀 Claude Code Manager Server running!

- API:       http://localhost:${PORT}
- WebSocket: ws://localhost:${PORT}/ws
- Health:    http://localhost:${PORT}/api/system/health

Environment: ${process.env.NODE_ENV || 'development'}
`);
