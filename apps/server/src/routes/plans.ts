import { Hono } from 'hono';
import { db } from '../db';
import { plans } from '../db/schema';
import { eq } from 'drizzle-orm';

const app = new Hono();

// GET /api/sessions/:sessionId/plans - Listar planes de la sesión
app.get('/:sessionId/plans', async (c) => {
  const sessionId = c.req.param('sessionId');

  const sessionPlans = await db
    .select()
    .from(plans)
    .where(eq(plans.sessionId, sessionId))
    .orderBy((p) => p.createdAt)
    .all();

  return c.json({
    success: true,
    data: {
      plans: sessionPlans,
      total: sessionPlans.length,
    },
  });
});

// GET /api/plans/:id - Obtener plan por ID
app.get('/:id', async (c) => {
  const id = parseInt(c.req.param('id'));

  const plan = await db.select().from(plans).where(eq(plans.id, id)).get();

  if (!plan) {
    return c.json({
      success: false,
      error: 'Plan not found',
    }, 404);
  }

  return c.json({
    success: true,
    data: plan,
  });
});

// PUT /api/plans/:id - Editar plan
app.put('/:id', async (c) => {
  const id = parseInt(c.req.param('id'));
  const body = await c.req.json();

  const plan = await db.select().from(plans).where(eq(plans.id, id)).get();

  if (!plan) {
    return c.json({
      success: false,
      error: 'Plan not found',
    }, 404);
  }

  // Solo permitir editar si está pendiente
  if (plan.status !== 'pending') {
    return c.json({
      success: false,
      error: 'Can only edit pending plans',
    }, 400);
  }

  await db
    .update(plans)
    .set({
      content: body.content,
    })
    .where(eq(plans.id, id));

  const updated = await db.select().from(plans).where(eq(plans.id, id)).get();

  return c.json({
    success: true,
    data: updated,
  });
});

// POST /api/plans/:id/approve - Aprobar plan
app.post('/:id/approve', async (c) => {
  const id = parseInt(c.req.param('id'));

  const plan = await db.select().from(plans).where(eq(plans.id, id)).get();

  if (!plan) {
    return c.json({
      success: false,
      error: 'Plan not found',
    }, 404);
  }

  await db
    .update(plans)
    .set({
      status: 'approved',
      approvedAt: new Date(),
    })
    .where(eq(plans.id, id));

  const updated = await db.select().from(plans).where(eq(plans.id, id)).get();

  return c.json({
    success: true,
    data: updated,
  });
});

// POST /api/plans/:id/reject - Rechazar plan
app.post('/:id/reject', async (c) => {
  const id = parseInt(c.req.param('id'));

  const plan = await db.select().from(plans).where(eq(plans.id, id)).get();

  if (!plan) {
    return c.json({
      success: false,
      error: 'Plan not found',
    }, 404);
  }

  await db
    .update(plans)
    .set({
      status: 'rejected',
    })
    .where(eq(plans.id, id));

  const updated = await db.select().from(plans).where(eq(plans.id, id)).get();

  return c.json({
    success: true,
    data: updated,
  });
});

// DELETE /api/plans/:id - Eliminar plan
app.delete('/:id', async (c) => {
  const id = parseInt(c.req.param('id'));

  const plan = await db.select().from(plans).where(eq(plans.id, id)).get();

  if (!plan) {
    return c.json({
      success: false,
      error: 'Plan not found',
    }, 404);
  }

  await db.delete(plans).where(eq(plans.id, id));

  return c.json({
    success: true,
    data: { id },
  });
});

export default app;
