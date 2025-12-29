import { Hono } from 'hono';
import { db } from '../db';
import { sessions, projects, messages } from '../db/schema';
import { eq } from 'drizzle-orm';
import { randomUUID } from 'crypto';
import { sessionManager } from '../services/session-manager';
import { PermissionService } from '../services/permission-service';
import { LoggerService } from '../services/logger-service';
import type {
  CreateSessionDto,
  UpdateSessionDto,
  SendMessageDto,
} from '@claude-manager/shared';

const app = new Hono();

// POST /api/projects/:projectId/sessions - Crear nueva sesión
app.post('/:projectId/sessions', async (c) => {
  const projectId = c.req.param('projectId');
  const body: CreateSessionDto = await c.req.json();

  const project = await db.select().from(projects).where(eq(projects.id, projectId)).get();

  if (!project) {
    return c.json({
      success: false,
      error: 'Project not found',
    }, 404);
  }

  // Verificar límite de sesiones concurrentes
  const MAX_CONCURRENT_SESSIONS = parseInt(
    process.env.MAX_CONCURRENT_SESSIONS || '10'
  );

  const stats = sessionManager.getStats();
  if (stats.total >= MAX_CONCURRENT_SESSIONS) {
    return c.json({
      success: false,
      error: `Maximum concurrent sessions limit reached (${MAX_CONCURRENT_SESSIONS})`,
    }, 400);
  }

  const sessionId = randomUUID();

  const newSession = {
    id: sessionId,
    projectId,
    name: body.name,
    status: 'idle' as const,
    permissionMode: body.permissionMode || ('plan' as const),
    allowedTools: body.allowedTools ? JSON.stringify(body.allowedTools) : null,
    createdAt: new Date(),
  };

  await db.insert(sessions).values(newSession);

  // Initialize permissions for the session
  await PermissionService.initializePermissions(
    sessionId,
    body.permissionMode || 'plan'
  );

  // Log session creation
  await LoggerService.log(
    sessionId,
    'info',
    'system',
    `Session created for project ${project.name}`,
    { projectId, permissionMode: body.permissionMode || 'plan' }
  );

  // Crear sesión en el SessionManager
  sessionManager.create({
    id: sessionId,
    projectId,
    projectPath: project.path,
    name: body.name,
    permissionMode: body.permissionMode || 'plan',
    allowedTools: body.allowedTools || [],
  });

  return c.json({
    success: true,
    data: newSession,
  }, 201);
});

// GET /api/sessions/:id - Obtener sesión por ID
app.get('/:id', async (c) => {
  const id = c.req.param('id');

  const session = await db.select().from(sessions).where(eq(sessions.id, id)).get();

  if (!session) {
    return c.json({
      success: false,
      error: 'Session not found',
    }, 404);
  }

  // Obtener info del SessionManager
  const sessionInfo = sessionManager.get(id)?.getInfo();

  return c.json({
    success: true,
    data: {
      ...session,
      ...sessionInfo,
    },
  });
});

// PUT /api/sessions/:id - Actualizar sesión
app.put('/:id', async (c) => {
  const id = c.req.param('id');
  const body: UpdateSessionDto = await c.req.json();

  const session = await db.select().from(sessions).where(eq(sessions.id, id)).get();

  if (!session) {
    return c.json({
      success: false,
      error: 'Session not found',
    }, 404);
  }

  await db
    .update(sessions)
    .set({
      name: body.name,
      permissionMode: body.permissionMode,
      allowedTools: body.allowedTools ? JSON.stringify(body.allowedTools) : undefined,
    })
    .where(eq(sessions.id, id));

  // Actualizar modo en SessionManager
  if (body.permissionMode) {
    const activeSession = sessionManager.get(id);
    activeSession?.switchMode(body.permissionMode);
  }

  const updated = await db.select().from(sessions).where(eq(sessions.id, id)).get();

  return c.json({
    success: true,
    data: updated,
  });
});

// DELETE /api/sessions/:id - Terminar y eliminar sesión
app.delete('/:id', async (c) => {
  const id = c.req.param('id');

  const session = await db.select().from(sessions).where(eq(sessions.id, id)).get();

  if (!session) {
    return c.json({
      success: false,
      error: 'Session not found',
    }, 404);
  }

  // Terminar sesión en SessionManager
  sessionManager.remove(id);

  // Eliminar de la DB
  await db.delete(sessions).where(eq(sessions.id, id));

  return c.json({
    success: true,
    data: { id },
  });
});

// GET /api/sessions/:id/messages - Obtener mensajes de la sesión
app.get('/:id/messages', async (c) => {
  const id = c.req.param('id');
  const limit = parseInt(c.req.query('limit') || '50');
  const offset = parseInt(c.req.query('offset') || '0');

  const sessionMessages = await db
    .select()
    .from(messages)
    .where(eq(messages.sessionId, id))
    .limit(limit)
    .offset(offset)
    .all();

  return c.json({
    success: true,
    data: {
      messages: sessionMessages,
      total: sessionMessages.length,
      hasMore: sessionMessages.length === limit,
    },
  });
});

// POST /api/sessions/:id/messages - Enviar mensaje a la sesión
app.post('/:id/messages', async (c) => {
  const id = c.req.param('id');
  const body: SendMessageDto = await c.req.json();

  const session = sessionManager.get(id);

  if (!session) {
    return c.json({
      success: false,
      error: 'Session not found or not active',
    }, 404);
  }

  // Enviar mensaje al proceso de Claude
  await session.sendMessage(body.message);

  // Guardar mensaje en DB
  await db.insert(messages).values({
    sessionId: id,
    type: 'user',
    content: JSON.stringify({ text: body.message }),
    createdAt: new Date(),
  });

  return c.json({
    success: true,
    data: { sent: true },
  });
});

export default app;
