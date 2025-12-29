import { Hono } from 'hono';
import { db } from '../db';
import { projects, sessions } from '../db/schema';
import { eq } from 'drizzle-orm';
import { randomUUID } from 'crypto';
import type { CreateProjectDto, UpdateProjectDto } from '@claude-manager/shared';

const app = new Hono();

// GET /api/projects - Listar todos los proyectos
app.get('/', async (c) => {
  const allProjects = await db.select().from(projects);

  return c.json({
    success: true,
    data: {
      projects: allProjects,
      total: allProjects.length,
    },
  });
});

// POST /api/projects - Crear nuevo proyecto
app.post('/', async (c) => {
  const body: CreateProjectDto = await c.req.json();

  const newProject = {
    id: randomUUID(),
    name: body.name,
    path: body.path || `/home/projects/${body.name}`,
    gitUrl: body.gitUrl,
    description: body.description,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  await db.insert(projects).values(newProject);

  return c.json({
    success: true,
    data: newProject,
  }, 201);
});

// GET /api/projects/:id - Obtener proyecto por ID
app.get('/:id', async (c) => {
  const id = c.req.param('id');

  const project = await db.select().from(projects).where(eq(projects.id, id)).get();

  if (!project) {
    return c.json({
      success: false,
      error: 'Project not found',
    }, 404);
  }

  return c.json({
    success: true,
    data: project,
  });
});

// PUT /api/projects/:id - Actualizar proyecto
app.put('/:id', async (c) => {
  const id = c.req.param('id');
  const body: UpdateProjectDto = await c.req.json();

  const project = await db.select().from(projects).where(eq(projects.id, id)).get();

  if (!project) {
    return c.json({
      success: false,
      error: 'Project not found',
    }, 404);
  }

  await db
    .update(projects)
    .set({
      ...body,
      updatedAt: new Date(),
    })
    .where(eq(projects.id, id));

  const updated = await db.select().from(projects).where(eq(projects.id, id)).get();

  return c.json({
    success: true,
    data: updated,
  });
});

// DELETE /api/projects/:id - Eliminar proyecto
app.delete('/:id', async (c) => {
  const id = c.req.param('id');

  const project = await db.select().from(projects).where(eq(projects.id, id)).get();

  if (!project) {
    return c.json({
      success: false,
      error: 'Project not found',
    }, 404);
  }

  // Eliminar sesiones asociadas
  await db.delete(sessions).where(eq(sessions.projectId, id));

  // Eliminar proyecto
  await db.delete(projects).where(eq(projects.id, id));

  return c.json({
    success: true,
    data: { id },
  });
});

// GET /api/projects/:id/sessions - Listar sesiones del proyecto
app.get('/:id/sessions', async (c) => {
  const id = c.req.param('id');

  const projectSessions = await db
    .select()
    .from(sessions)
    .where(eq(sessions.projectId, id));

  return c.json({
    success: true,
    data: {
      sessions: projectSessions,
      total: projectSessions.length,
    },
  });
});

export default app;
