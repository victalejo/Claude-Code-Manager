import { Hono } from 'hono';
import { LoggerService } from '../services/logger-service';
import type { LogLevel, LogSource } from '@claude-manager/shared';

const app = new Hono();

// GET /sessions/:id/logs - Get logs for a session
app.get('/sessions/:id/logs', async (c) => {
  const sessionId = c.req.param('id');
  const level = c.req.query('level') as LogLevel | undefined;
  const source = c.req.query('source') as LogSource | undefined;
  const search = c.req.query('search');
  const limit = parseInt(c.req.query('limit') || '100');
  const offset = parseInt(c.req.query('offset') || '0');

  try {
    const result = await LoggerService.getLogs(sessionId, {
      level,
      source,
      search,
      limit,
      offset,
    });

    return c.json({
      success: true,
      data: result,
    });
  } catch (error: any) {
    console.error('Error fetching logs:', error);
    return c.json(
      {
        success: false,
        error: error.message || 'Failed to fetch logs',
      },
      500
    );
  }
});

// GET /sessions/:id/stats - Get stats for a session
app.get('/sessions/:id/stats', async (c) => {
  const sessionId = c.req.param('id');

  try {
    const stats = await LoggerService.getStats(sessionId);

    if (!stats) {
      return c.json(
        {
          success: false,
          error: 'Stats not found',
        },
        404
      );
    }

    return c.json({
      success: true,
      data: stats,
    });
  } catch (error: any) {
    console.error('Error fetching stats:', error);
    return c.json(
      {
        success: false,
        error: error.message || 'Failed to fetch stats',
      },
      500
    );
  }
});

export default app;
