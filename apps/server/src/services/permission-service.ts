import { db } from '../db';
import { permissions } from '../db/schema';
import { eq, and, sql } from 'drizzle-orm';

export class PermissionService {
  /**
   * Initialize default permissions for a session
   */
  static async initializePermissions(
    sessionId: string,
    permissionMode: 'plan' | 'acceptEdits' | 'manual' = 'plan'
  ): Promise<void> {
    const commonTools = [
      'Read',
      'Glob',
      'Grep',
      'Edit',
      'Write',
      'Bash',
      'WebFetch',
      'WebSearch',
      'Task',
    ];

    // Default permissions based on mode
    const defaultPermissions = commonTools.map((tool) => ({
      sessionId,
      toolName: tool,
      allowed: permissionMode === 'acceptEdits', // Auto-allow in acceptEdits mode
      requiresApproval: permissionMode === 'plan', // Require approval in plan mode
      usageCount: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    }));

    await db.insert(permissions).values(defaultPermissions);
  }

  /**
   * Check if a tool is allowed for a session
   */
  static async isToolAllowed(sessionId: string, toolName: string): Promise<boolean> {
    const [permission] = await db
      .select()
      .from(permissions)
      .where(and(eq(permissions.sessionId, sessionId), eq(permissions.toolName, toolName)))
      .limit(1);

    if (!permission) {
      // If no permission record exists, deny by default
      return false;
    }

    // Check if allowed and within usage limit
    if (permission.allowed) {
      if (permission.maxUsage !== null && permission.usageCount >= permission.maxUsage) {
        return false;
      }
      return true;
    }

    return false;
  }

  /**
   * Check if a tool requires approval
   */
  static async requiresApproval(sessionId: string, toolName: string): Promise<boolean> {
    const [permission] = await db
      .select()
      .from(permissions)
      .where(and(eq(permissions.sessionId, sessionId), eq(permissions.toolName, toolName)))
      .limit(1);

    return permission?.requiresApproval ?? true;
  }

  /**
   * Increment tool usage count
   */
  static async incrementUsage(sessionId: string, toolName: string): Promise<void> {
    await db
      .update(permissions)
      .set({
        usageCount: sql`${permissions.usageCount} + 1`,
        updatedAt: new Date(),
      })
      .where(and(eq(permissions.sessionId, sessionId), eq(permissions.toolName, toolName)));
  }

  /**
   * Update permission for a tool
   */
  static async updatePermission(
    sessionId: string,
    toolName: string,
    updates: {
      allowed?: boolean;
      requiresApproval?: boolean;
      maxUsage?: number | null;
    }
  ): Promise<void> {
    const updateData: any = { updatedAt: new Date() };

    if (updates.allowed !== undefined) {
      updateData.allowed = updates.allowed;
    }
    if (updates.requiresApproval !== undefined) {
      updateData.requiresApproval = updates.requiresApproval;
    }
    if (updates.maxUsage !== undefined) {
      updateData.maxUsage = updates.maxUsage;
    }

    await db
      .update(permissions)
      .set(updateData)
      .where(and(eq(permissions.sessionId, sessionId), eq(permissions.toolName, toolName)));
  }

  /**
   * Get all permissions for a session
   */
  static async getPermissions(sessionId: string) {
    return await db.select().from(permissions).where(eq(permissions.sessionId, sessionId));
  }

  /**
   * Reset usage counts for a session
   */
  static async resetUsageCounts(sessionId: string): Promise<void> {
    await db
      .update(permissions)
      .set({ usageCount: 0, updatedAt: new Date() })
      .where(eq(permissions.sessionId, sessionId));
  }

  /**
   * Bulk update permissions for a session
   */
  static async bulkUpdatePermissions(
    sessionId: string,
    updates: Array<{
      toolName: string;
      allowed?: boolean;
      requiresApproval?: boolean;
      maxUsage?: number | null;
    }>
  ): Promise<void> {
    for (const update of updates) {
      await this.updatePermission(sessionId, update.toolName, update);
    }
  }

  /**
   * Delete all permissions for a session
   */
  static async deleteSessionPermissions(sessionId: string): Promise<void> {
    await db.delete(permissions).where(eq(permissions.sessionId, sessionId));
  }
}
