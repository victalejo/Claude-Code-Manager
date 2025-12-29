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
import { handleWebSocket, handleWebSocketClose } from './ws/handler';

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

// API Routes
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

// Servidor con WebSocket
const server = Bun.serve({
  port: PORT,
  fetch: app.fetch,
  websocket: {
    message: (ws, message) => {
      handleWebSocket(ws, message.toString());
    },
    open: (ws) => {
      console.log('WebSocket client connected');
    },
    close: (ws) => {
      console.log('WebSocket client disconnected');
      handleWebSocketClose(ws);
    },
    error: (ws, error) => {
      console.error('WebSocket error:', error);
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
