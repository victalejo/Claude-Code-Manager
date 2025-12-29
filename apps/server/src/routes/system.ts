import { Hono } from 'hono';
import { sessionManager } from '../services/session-manager';
import * as os from 'os';

const app = new Hono();

// GET /api/system/stats - Estadísticas del sistema
app.get('/stats', async (c) => {
  const stats = sessionManager.getStats();

  const cpuUsage = os.loadavg()[0] / os.cpus().length * 100;
  const totalMem = os.totalmem();
  const freeMem = os.freemem();
  const usedMem = totalMem - freeMem;
  const memoryUsage = (usedMem / totalMem) * 100;

  return c.json({
    success: true,
    data: {
      cpu: Math.round(cpuUsage),
      memory: Math.round(memoryUsage),
      activeSessions: stats.running,
      totalSessions: stats.total,
      uptime: Math.floor(process.uptime()),
    },
  });
});

// GET /api/system/health - Health check
app.get('/health', async (c) => {
  return c.json({
    success: true,
    data: {
      status: 'ok',
      timestamp: new Date().toISOString(),
      uptime: Math.floor(process.uptime()),
    },
  });
});

export default app;
