import { Hono } from 'hono';
import { db } from '../db';
import { projects, sessions } from '../db/schema';
import { eq } from 'drizzle-orm';
import { randomUUID } from 'crypto';
import { projectService } from '../services/project-service';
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

  try {
    let projectPath: string;
    let gitUrl = body.gitUrl;

    if (body.gitUrl) {
      // Clonar repositorio
      projectPath = projectService.getProjectPath(body.name);
      await projectService.cloneRepository({
        url: body.gitUrl,
        path: projectPath,
        name: body.name,
      });
    } else {
      // Crear proyecto local
      projectPath = projectService.createLocalProject({
        name: body.name,
        path: body.path,
        description: body.description,
      });
    }

    // Leer CLAUDE.md si existe
    const claudeMd = await projectService.readClaudeMd(projectPath);

    // Detectar git URL si no se proporcionó
    if (!gitUrl) {
      gitUrl = await projectService.detectGitUrl(projectPath) || undefined;
    }

    const newProject = {
      id: randomUUID(),
      name: body.name,
      path: projectPath,
      gitUrl,
      description: body.description,
      claudeMd,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    await db.insert(projects).values(newProject);

    return c.json({
      success: true,
      data: newProject,
    }, 201);
  } catch (error: any) {
    return c.json({
      success: false,
      error: error.message || 'Failed to create project',
    }, 400);
  }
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

// POST /api/projects/:id/pull - Pull latest changes from git
app.post('/:id/pull', async (c) => {
  const id = c.req.param('id');

  const project = await db.select().from(projects).where(eq(projects.id, id)).get();

  if (!project) {
    return c.json({
      success: false,
      error: 'Project not found',
    }, 404);
  }

  try {
    await projectService.pullLatest(project.path);

    // Actualizar CLAUDE.md si cambió
    const claudeMd = await projectService.readClaudeMd(project.path);
    if (claudeMd !== project.claudeMd) {
      await db
        .update(projects)
        .set({ claudeMd, updatedAt: new Date() })
        .where(eq(projects.id, id));
    }

    return c.json({
      success: true,
      data: { message: 'Project updated successfully' },
    });
  } catch (error: any) {
    return c.json({
      success: false,
      error: error.message || 'Failed to pull changes',
    }, 400);
  }
});

// GET /api/projects/:id/git-status - Get git status
app.get('/:id/git-status', async (c) => {
  const id = c.req.param('id');

  const project = await db.select().from(projects).where(eq(projects.id, id)).get();

  if (!project) {
    return c.json({
      success: false,
      error: 'Project not found',
    }, 404);
  }

  const status = await projectService.getGitStatus(project.path);

  return c.json({
    success: true,
    data: {
      status,
      hasChanges: status.trim().length > 0,
    },
  });
});

// POST /api/projects/:id/refresh - Refresh project metadata
app.post('/:id/refresh', async (c) => {
  const id = c.req.param('id');

  const project = await db.select().from(projects).where(eq(projects.id, id)).get();

  if (!project) {
    return c.json({
      success: false,
      error: 'Project not found',
    }, 404);
  }

  try {
    const claudeMd = await projectService.readClaudeMd(project.path);
    const gitUrl = await projectService.detectGitUrl(project.path);

    await db
      .update(projects)
      .set({
        claudeMd,
        gitUrl: gitUrl || project.gitUrl,
        updatedAt: new Date(),
      })
      .where(eq(projects.id, id));

    const updated = await db.select().from(projects).where(eq(projects.id, id)).get();

    return c.json({
      success: true,
      data: updated,
    });
  } catch (error: any) {
    return c.json({
      success: false,
      error: error.message || 'Failed to refresh project',
    }, 400);
  }
});

export default app;
