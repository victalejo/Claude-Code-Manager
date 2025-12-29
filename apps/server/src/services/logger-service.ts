import { db } from '../db';
import { sessionLogs, sessionStats } from '../db/schema';
import { eq, and, desc, sql } from 'drizzle-orm';
import type { LogLevel, LogSource } from '@claude-manager/shared';

export class LoggerService {
  /**
   * Log a message for a session
   */
  static async log(
    sessionId: string,
    level: LogLevel,
    source: LogSource,
    message: string,
    metadata?: Record<string, any>
  ): Promise<void> {
    try {
      await db.insert(sessionLogs).values({
        sessionId,
        level,
        source,
        message,
        metadata: metadata ? JSON.stringify(metadata) : null,
        createdAt: new Date(),
      });

      // Increment error count if error level
      if (level === 'error') {
        await this.incrementErrorCount(sessionId);
      }
    } catch (error) {
      console.error('Failed to persist log:', error);
    }
  }

  /**
   * Get logs for a session with pagination and filtering
   */
  static async getLogs(
    sessionId: string,
    options: {
      level?: LogLevel;
      source?: LogSource;
      search?: string;
      limit?: number;
      offset?: number;
    } = {}
  ) {
    const { level, source, search, limit = 100, offset = 0 } = options;

    let query = db
      .select()
      .from(sessionLogs)
      .where(eq(sessionLogs.sessionId, sessionId));

    // Apply filters
    const conditions = [eq(sessionLogs.sessionId, sessionId)];

    if (level) {
      conditions.push(eq(sessionLogs.level, level));
    }

    if (source) {
      conditions.push(eq(sessionLogs.source, source));
    }

    if (search) {
      conditions.push(sql`${sessionLogs.message} LIKE ${'%' + search + '%'}`);
    }

    const logs = await db
      .select()
      .from(sessionLogs)
      .where(and(...conditions))
      .orderBy(desc(sessionLogs.createdAt))
      .limit(limit + 1) // Get one extra to check if there are more
      .offset(offset);

    const hasMore = logs.length > limit;
    const data = hasMore ? logs.slice(0, -1) : logs;

    const [countResult] = await db
      .select({ count: sql<number>`count(*)` })
      .from(sessionLogs)
      .where(and(...conditions));

    return {
      logs: data,
      total: countResult?.count || 0,
      hasMore,
    };
  }

  /**
   * Update session stats
   */
  static async updateStats(
    sessionId: string,
    updates: {
      tokens?: number;
      cost?: number;
      messages?: number;
      toolCalls?: number;
    }
  ): Promise<void> {
    try {
      // Check if stats record exists
      const existing = await db
        .select()
        .from(sessionStats)
        .where(eq(sessionStats.sessionId, sessionId))
        .limit(1);

      if (existing.length === 0) {
        // Create new stats record
        await db.insert(sessionStats).values({
          sessionId,
          totalTokens: updates.tokens || 0,
          totalCostUsd: updates.cost || 0,
          totalMessages: updates.messages || 0,
          totalToolCalls: updates.toolCalls || 0,
          totalErrors: 0,
          startTime: new Date(),
          updatedAt: new Date(),
        });
      } else {
        // Update existing stats
        const updateData: any = { updatedAt: new Date() };

        if (updates.tokens) {
          updateData.totalTokens = sql`${sessionStats.totalTokens} + ${updates.tokens}`;
        }
        if (updates.cost) {
          updateData.totalCostUsd = sql`${sessionStats.totalCostUsd} + ${updates.cost}`;
        }
        if (updates.messages) {
          updateData.totalMessages = sql`${sessionStats.totalMessages} + ${updates.messages}`;
        }
        if (updates.toolCalls) {
          updateData.totalToolCalls = sql`${sessionStats.totalToolCalls} + ${updates.toolCalls}`;
        }

        await db
          .update(sessionStats)
          .set(updateData)
          .where(eq(sessionStats.sessionId, sessionId));
      }
    } catch (error) {
      console.error('Failed to update session stats:', error);
    }
  }

  /**
   * Get session stats
   */
  static async getStats(sessionId: string) {
    const stats = await db
      .select()
      .from(sessionStats)
      .where(eq(sessionStats.sessionId, sessionId))
      .limit(1);

    return stats[0] || null;
  }

  /**
   * Increment error count
   */
  private static async incrementErrorCount(sessionId: string): Promise<void> {
    try {
      // Ensure stats record exists
      const existing = await db
        .select()
        .from(sessionStats)
        .where(eq(sessionStats.sessionId, sessionId))
        .limit(1);

      if (existing.length === 0) {
        await db.insert(sessionStats).values({
          sessionId,
          totalTokens: 0,
          totalCostUsd: 0,
          totalMessages: 0,
          totalToolCalls: 0,
          totalErrors: 1,
          startTime: new Date(),
          updatedAt: new Date(),
        });
      } else {
        await db
          .update(sessionStats)
          .set({
            totalErrors: sql`${sessionStats.totalErrors} + 1`,
            updatedAt: new Date(),
          })
          .where(eq(sessionStats.sessionId, sessionId));
      }
    } catch (error) {
      console.error('Failed to increment error count:', error);
    }
  }

  /**
   * Mark session as ended
   */
  static async endSession(sessionId: string): Promise<void> {
    try {
      await db
        .update(sessionStats)
        .set({ endTime: new Date(), updatedAt: new Date() })
        .where(eq(sessionStats.sessionId, sessionId));
    } catch (error) {
      console.error('Failed to mark session as ended:', error);
    }
  }
}
