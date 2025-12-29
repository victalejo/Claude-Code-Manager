import { Hono } from 'hono';
import { PermissionService } from '../services/permission-service';

const app = new Hono();

// GET /sessions/:id/permissions - Get all permissions for a session
app.get('/sessions/:id/permissions', async (c) => {
  const sessionId = c.req.param('id');

  try {
    const perms = await PermissionService.getPermissions(sessionId);

    return c.json({
      success: true,
      data: {
        permissions: perms,
        total: perms.length,
      },
    });
  } catch (error: any) {
    console.error('Error fetching permissions:', error);
    return c.json(
      {
        success: false,
        error: error.message || 'Failed to fetch permissions',
      },
      500
    );
  }
});

// PUT /sessions/:id/permissions/:tool - Update permission for a tool
app.put('/sessions/:id/permissions/:tool', async (c) => {
  const sessionId = c.req.param('id');
  const toolName = c.req.param('tool');

  try {
    const body = await c.req.json();
    const { allowed, requiresApproval, maxUsage } = body;

    await PermissionService.updatePermission(sessionId, toolName, {
      allowed,
      requiresApproval,
      maxUsage,
    });

    return c.json({
      success: true,
      data: { message: 'Permission updated successfully' },
    });
  } catch (error: any) {
    console.error('Error updating permission:', error);
    return c.json(
      {
        success: false,
        error: error.message || 'Failed to update permission',
      },
      500
    );
  }
});

// POST /sessions/:id/permissions/bulk - Bulk update permissions
app.post('/sessions/:id/permissions/bulk', async (c) => {
  const sessionId = c.req.param('id');

  try {
    const body = await c.req.json();
    const { permissions } = body;

    if (!Array.isArray(permissions)) {
      return c.json(
        {
          success: false,
          error: 'permissions must be an array',
        },
        400
      );
    }

    await PermissionService.bulkUpdatePermissions(sessionId, permissions);

    return c.json({
      success: true,
      data: { message: 'Permissions updated successfully' },
    });
  } catch (error: any) {
    console.error('Error bulk updating permissions:', error);
    return c.json(
      {
        success: false,
        error: error.message || 'Failed to update permissions',
      },
      500
    );
  }
});

// POST /sessions/:id/permissions/reset - Reset usage counts
app.post('/sessions/:id/permissions/reset', async (c) => {
  const sessionId = c.req.param('id');

  try {
    await PermissionService.resetUsageCounts(sessionId);

    return c.json({
      success: true,
      data: { message: 'Usage counts reset successfully' },
    });
  } catch (error: any) {
    console.error('Error resetting usage counts:', error);
    return c.json(
      {
        success: false,
        error: error.message || 'Failed to reset usage counts',
      },
      500
    );
  }
});

export default app;
