import { Hono } from 'hono';
import { db } from '../db';
import { sessions, messages, plans, sessionLogs, sessionStats, permissions } from '../db/schema';
import { eq } from 'drizzle-orm';

const app = new Hono();

// GET /sessions/:id/export - Export session data
app.get('/sessions/:id/export', async (c) => {
  const sessionId = c.req.param('id');

  try {
    // Fetch all related data
    const [session] = await db.select().from(sessions).where(eq(sessions.id, sessionId));

    if (!session) {
      return c.json(
        {
          success: false,
          error: 'Session not found',
        },
        404
      );
    }

    const sessionMessages = await db.select().from(messages).where(eq(messages.sessionId, sessionId));
    const sessionPlans = await db.select().from(plans).where(eq(plans.sessionId, sessionId));
    const logs = await db.select().from(sessionLogs).where(eq(sessionLogs.sessionId, sessionId));
    const stats = await db.select().from(sessionStats).where(eq(sessionStats.sessionId, sessionId));
    const perms = await db.select().from(permissions).where(eq(permissions.sessionId, sessionId));

    const exportData = {
      sessionId,
      data: {
        session,
        messages: sessionMessages,
        plans: sessionPlans,
        logs,
        stats: stats[0] || null,
        permissions: perms,
      },
      exportedAt: new Date(),
    };

    return c.json({
      success: true,
      data: exportData,
    });
  } catch (error: any) {
    console.error('Error exporting session:', error);
    return c.json(
      {
        success: false,
        error: error.message || 'Failed to export session',
      },
      500
    );
  }
});

// POST /sessions/import - Import session data
app.post('/sessions/import', async (c) => {
  try {
    const body = await c.req.json();
    const { data, newProjectId } = body;

    if (!data || !data.session) {
      return c.json(
        {
          success: false,
          error: 'Invalid import data',
        },
        400
      );
    }

    // Generate new session ID
    const newSessionId = `session-${Date.now()}-${Math.random().toString(36).substring(7)}`;

    // Import session
    const sessionData = {
      ...data.session,
      id: newSessionId,
      projectId: newProjectId || data.session.projectId,
      createdAt: new Date(),
      lastActivity: new Date(),
    };
    await db.insert(sessions).values(sessionData);

    // Import messages
    if (data.messages && data.messages.length > 0) {
      const messagesData = data.messages.map((msg: any) => ({
        ...msg,
        id: undefined, // Auto-increment
        sessionId: newSessionId,
        createdAt: new Date(msg.createdAt),
      }));
      await db.insert(messages).values(messagesData);
    }

    // Import plans
    if (data.plans && data.plans.length > 0) {
      const plansData = data.plans.map((plan: any) => ({
        ...plan,
        id: undefined, // Auto-increment
        sessionId: newSessionId,
        createdAt: new Date(plan.createdAt),
        approvedAt: plan.approvedAt ? new Date(plan.approvedAt) : null,
        executedAt: plan.executedAt ? new Date(plan.executedAt) : null,
      }));
      await db.insert(plans).values(plansData);
    }

    // Import logs
    if (data.logs && data.logs.length > 0) {
      const logsData = data.logs.map((log: any) => ({
        ...log,
        id: undefined, // Auto-increment
        sessionId: newSessionId,
        createdAt: new Date(log.createdAt),
      }));
      await db.insert(sessionLogs).values(logsData);
    }

    // Import stats
    if (data.stats) {
      const statsData = {
        ...data.stats,
        id: undefined, // Auto-increment
        sessionId: newSessionId,
        startTime: data.stats.startTime ? new Date(data.stats.startTime) : null,
        endTime: data.stats.endTime ? new Date(data.stats.endTime) : null,
        updatedAt: new Date(),
      };
      await db.insert(sessionStats).values(statsData);
    }

    // Import permissions
    if (data.permissions && data.permissions.length > 0) {
      const permsData = data.permissions.map((perm: any) => ({
        ...perm,
        id: undefined, // Auto-increment
        sessionId: newSessionId,
        createdAt: new Date(perm.createdAt),
        updatedAt: new Date(perm.updatedAt),
      }));
      await db.insert(permissions).values(permsData);
    }

    return c.json({
      success: true,
      data: {
        sessionId: newSessionId,
        message: 'Session imported successfully',
      },
    });
  } catch (error: any) {
    console.error('Error importing session:', error);
    return c.json(
      {
        success: false,
        error: error.message || 'Failed to import session',
      },
      500
    );
  }
});

export default app;
