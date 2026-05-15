import { spawn, type ChildProcess } from 'child_process';
import { EventEmitter } from 'events';
import { eq } from 'drizzle-orm';
import type {
  SessionConfig,
  SessionInfo,
  SessionManagerStats,
  SessionStatus,
  PermissionMode,
} from '@claude-manager/shared';
import { db } from '../db';
import {
  sessions as sessionsTable,
  projects as projectsTable,
  messages as messagesTable,
  plans as plansTable,
} from '../db/schema';
import { LoggerService } from './logger-service';

// PermissionMode values defined in the shared types vs what the Claude CLI accepts.
// 'manual' is our own label; the CLI's closest equivalent is 'default' (asks per tool).
const CLI_PERMISSION_MODE: Record<PermissionMode, string> = {
  plan: 'plan',
  acceptEdits: 'acceptEdits',
  manual: 'default',
};

interface ClaudeSessionInit extends SessionConfig {
  claudeSessionId?: string | null;
}

export class ClaudeSession extends EventEmitter {
  private process: ChildProcess | null = null;
  private claudeSessionId: string | null = null;
  private stdoutBuffer: string = '';
  public status: SessionStatus = 'idle';
  private currentPlanContent: string = '';
  private isInPlanMode: boolean = false;
  // If switchMode is called mid-turn, we defer the actual respawn until the
  // current turn finishes (so the user doesn't lose the in-flight assistant reply).
  private pendingMode: PermissionMode | null = null;

  constructor(public config: SessionConfig, init?: { claudeSessionId?: string | null }) {
    super();
    if (init?.claudeSessionId) {
      this.claudeSessionId = init.claudeSessionId;
    }
  }

  async sendMessage(message: string): Promise<void> {
    if (!this.isProcessAlive()) {
      this.spawnClaude();
    }
    this.setStatus('running');
    this.writeUserMessage(message);
  }

  /**
   * Reply to a tool_use that requires user input (e.g. AskUserQuestion).
   * Sent as a user message containing a tool_result block, per the Claude
   * tool-use protocol.
   */
  async sendToolResult(toolUseId: string, content: string): Promise<void> {
    if (!this.isProcessAlive()) {
      this.spawnClaude();
    }
    this.setStatus('running');
    if (!this.process?.stdin || this.process.stdin.destroyed) return;
    const event = {
      type: 'user',
      message: {
        role: 'user',
        content: [
          { type: 'tool_result', tool_use_id: toolUseId, content },
        ],
      },
    };
    this.process.stdin.write(JSON.stringify(event) + '\n');
  }

  interrupt(): void {
    if (this.process) {
      this.process.kill('SIGINT');
    }
  }

  kill(): void {
    if (this.process) {
      this.process.kill('SIGTERM');
    }
    this.process = null;
    this.pendingMode = null;
    this.setStatus('idle');
  }

  switchMode(newMode: PermissionMode): void {
    if (this.config.permissionMode === newMode && !this.pendingMode) return;

    if (!this.isProcessAlive()) {
      // Nothing in-flight; the new mode applies on the next sendMessage spawn.
      this.config.permissionMode = newMode;
      this.pendingMode = null;
      return;
    }

    if (this.status === 'running') {
      // Mid-turn: queue the change. We'll respawn after the current 'result' arrives.
      this.pendingMode = newMode;
      return;
    }

    // Process is alive but idle (between turns). Apply immediately.
    this.applyModeChange(newMode);
  }

  getInfo(): SessionInfo {
    return {
      id: this.config.id,
      projectId: this.config.projectId,
      name: this.config.name,
      status: this.status,
      mode: this.config.permissionMode,
      pid: this.process?.pid,
      claudeSessionId: this.claudeSessionId ?? undefined,
    };
  }

  private applyModeChange(newMode: PermissionMode): void {
    this.config.permissionMode = newMode;
    this.pendingMode = null;
    if (this.process) {
      this.process.kill('SIGTERM');
      this.process = null;
      this.setStatus('idle');
    }
  }

  private isProcessAlive(): boolean {
    return this.process !== null
      && this.process.exitCode === null
      && this.process.signalCode === null;
  }

  private spawnClaude(): void {
    const args = this.buildArgs();

    this.process = spawn('claude', args, {
      cwd: this.config.projectPath,
      env: { ...process.env },
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    this.stdoutBuffer = '';

    this.process.stdout?.on('data', (chunk: Buffer) => {
      this.stdoutBuffer += chunk.toString();
      let newlineIdx: number;
      while ((newlineIdx = this.stdoutBuffer.indexOf('\n')) !== -1) {
        const line = this.stdoutBuffer.slice(0, newlineIdx);
        this.stdoutBuffer = this.stdoutBuffer.slice(newlineIdx + 1);
        if (line.trim()) this.processLine(line);
      }
    });

    this.process.stderr?.on('data', (data: Buffer) => {
      this.emit('error', { error: data.toString() });
    });

    this.process.on('exit', (code, signal) => {
      const intentional = signal === 'SIGINT' || signal === 'SIGTERM';
      this.setStatus(intentional ? 'paused' : code === 0 ? 'idle' : 'error');
      this.emit('exit', code);
      this.process = null;
    });

    this.process.on('error', (err) => {
      this.emit('error', { error: err.message });
    });
  }

  private buildArgs(): string[] {
    const args = [
      '-p',
      '--input-format', 'stream-json',
      '--output-format', 'stream-json',
      '--verbose',
      '--permission-mode', CLI_PERMISSION_MODE[this.config.permissionMode],
    ];

    if (this.config.allowedTools.length > 0) {
      args.push('--allowedTools', this.config.allowedTools.join(' '));
    }

    if (this.claudeSessionId) {
      args.push('--resume', this.claudeSessionId);
    }

    return args;
  }

  private writeUserMessage(text: string): void {
    if (!this.process?.stdin || this.process.stdin.destroyed) return;
    const event = {
      type: 'user',
      message: {
        role: 'user',
        content: [{ type: 'text', text }],
      },
    };
    this.process.stdin.write(JSON.stringify(event) + '\n');
  }

  private processLine(line: string): void {
    let event: any;
    try {
      event = JSON.parse(line);
    } catch {
      this.emit('output', { type: 'text', content: line });
      return;
    }

    if (event.session_id) {
      this.setClaudeSessionId(event.session_id);
    }

    switch (event.type) {
      case 'assistant':
        this.handleAssistantMessage(event.message);
        break;
      case 'user':
        this.emit('output', { type: 'user', content: event.message });
        break;
      case 'result': {
        const usage = event.usage ?? {};
        const tokens = (usage.input_tokens ?? 0) + (usage.output_tokens ?? 0);
        this.emit('result', {
          content: event.result,
          costUsd: event.total_cost_usd ?? event.cost_usd ?? 0,
          tokens,
        });
        // Turn finished; the process stays alive waiting for the next user input.
        this.setStatus('idle');
        // If a mode switch was queued mid-turn, apply it now.
        if (this.pendingMode) {
          this.applyModeChange(this.pendingMode);
        }
        break;
      }
      // 'system', 'rate_limit_event', etc. — these are control/metadata events
      // from the Claude CLI (init payload, rate-limit notices, etc.). They have
      // no place in the message stream surfaced to the user, so we drop them.
      default:
        break;
    }
  }

  private handleAssistantMessage(message: any): void {
    this.emit('output', { type: 'assistant', content: message });

    const items: any[] = Array.isArray(message?.content) ? message.content : [];
    for (const item of items) {
      if (item.type === 'tool_use') {
        this.handleToolUse(item);
      } else if (item.type === 'text' && this.isInPlanMode && typeof item.text === 'string') {
        this.currentPlanContent += item.text + '\n';
      }
    }
  }

  private handleToolUse(tool: any): void {
    this.emit('output', { type: 'tool_use', content: tool });

    if (tool.name === 'EnterPlanMode') {
      this.isInPlanMode = true;
      this.currentPlanContent = '';
      this.setStatus('running');
    } else if (tool.name === 'ExitPlanMode') {
      // ExitPlanMode carries the proposed plan in tool.input.plan.
      const planText: string = tool.input?.plan ?? this.currentPlanContent;
      if (planText.trim()) {
        this.emit('plan', { content: planText, status: 'pending' });
      }
      this.currentPlanContent = '';
      this.isInPlanMode = false;
    }
  }

  private setStatus(s: SessionStatus): void {
    if (this.status !== s) {
      this.status = s;
      this.emit('status', this.status);
    }
  }

  private setClaudeSessionId(id: string): void {
    if (this.claudeSessionId !== id) {
      this.claudeSessionId = id;
      this.emit('claudeSessionId', id);
    }
  }
}

export class SessionManager {
  private sessions = new Map<string, ClaudeSession>();

  create(config: SessionConfig, init?: { claudeSessionId?: string | null }): ClaudeSession {
    const session = new ClaudeSession(config, init);
    this.sessions.set(config.id, session);
    this.attachPersistence(session);
    return session;
  }

  /**
   * Listeners that persist every meaningful event to the DB regardless of
   * whether a WebSocket client is currently connected. This is what makes
   * sessions "keep working" while the user has the web closed: the claude
   * process keeps running, output streams in, and we save it. When the user
   * comes back, the SessionCard loads the history from `messages`.
   *
   * For 'plan' specifically we re-emit a 'plan-saved' event with the assigned
   * planId so the WS handler can ship that id to the client (needed for
   * approve/reject) without doing its own duplicate INSERT.
   */
  private attachPersistence(s: ClaudeSession): void {
    const sid = s.config.id;

    s.on('output', async (data: any) => {
      try {
        await db.insert(messagesTable).values({
          sessionId: sid,
          type: typeof data?.type === 'string' ? data.type : 'text',
          content: JSON.stringify(data?.content ?? null) as unknown as any,
          createdAt: new Date(),
        });
      } catch (e) {
        console.error('[persist] output failed:', e);
      }
    });

    s.on('plan', async (planData: any) => {
      try {
        const inserted = await db
          .insert(plansTable)
          .values({
            sessionId: sid,
            content: planData.content,
            status: planData.status || 'pending',
            createdAt: new Date(),
          })
          .returning();
        const planId = inserted[0]?.id;
        s.emit('plan-saved', { ...planData, planId });
      } catch (e) {
        console.error('[persist] plan failed:', e);
      }
    });

    s.on('status', async (status: SessionStatus) => {
      try {
        await db
          .update(sessionsTable)
          .set({ status, lastActivity: new Date() })
          .where(eq(sessionsTable.id, sid));
      } catch (e) {
        console.error('[persist] status failed:', e);
      }
    });

    s.on('claudeSessionId', async (id: string) => {
      try {
        await db
          .update(sessionsTable)
          .set({ claudeSessionId: id, lastActivity: new Date() })
          .where(eq(sessionsTable.id, sid));
      } catch (e) {
        console.error('[persist] claudeSessionId failed:', e);
      }
    });

    s.on('result', async (data: any) => {
      try {
        await LoggerService.updateStats(sid, {
          tokens: data.tokens,
          cost: data.costUsd,
          messages: 1,
        });
      } catch (e) {
        console.error('[persist] result failed:', e);
      }
    });
  }

  get(id: string): ClaudeSession | undefined {
    return this.sessions.get(id);
  }

  getByProject(projectId: string): ClaudeSession[] {
    return Array.from(this.sessions.values()).filter(
      (s) => s.config.projectId === projectId
    );
  }

  remove(id: string): void {
    const session = this.sessions.get(id);
    if (session) {
      session.kill();
      this.sessions.delete(id);
    }
  }

  getAll(): ClaudeSession[] {
    return Array.from(this.sessions.values());
  }

  getStats(): SessionManagerStats {
    const all = this.getAll();
    return {
      total: all.length,
      running: all.filter((s) => s.status === 'running').length,
      idle: all.filter((s) => s.status === 'idle').length,
      error: all.filter((s) => s.status === 'error').length,
    };
  }

  /**
   * Recreate in-memory ClaudeSession shells from sessions persisted in the DB.
   * The actual claude process is not spawned here — it spawns lazily on the
   * first sendMessage. Because we preserve claude_session_id, the next spawn
   * will use --resume to continue the prior conversation.
   */
  async hydrate(): Promise<{ hydrated: number; skipped: number }> {
    const rows = await db
      .select({
        id: sessionsTable.id,
        projectId: sessionsTable.projectId,
        name: sessionsTable.name,
        permissionMode: sessionsTable.permissionMode,
        allowedTools: sessionsTable.allowedTools,
        claudeSessionId: sessionsTable.claudeSessionId,
        projectPath: projectsTable.path,
      })
      .from(sessionsTable)
      .leftJoin(projectsTable, eq(sessionsTable.projectId, projectsTable.id))
      .all();

    let hydrated = 0;
    let skipped = 0;

    for (const row of rows) {
      if (!row.projectPath) {
        skipped++;
        continue;
      }
      if (this.sessions.has(row.id)) {
        skipped++;
        continue;
      }

      const allowedTools: string[] = Array.isArray(row.allowedTools)
        ? row.allowedTools
        : [];

      this.create(
        {
          id: row.id,
          projectId: row.projectId,
          projectPath: row.projectPath,
          name: row.name ?? undefined,
          permissionMode: (row.permissionMode as PermissionMode) ?? 'plan',
          allowedTools,
        },
        { claudeSessionId: row.claudeSessionId ?? null }
      );
      hydrated++;
    }

    return { hydrated, skipped };
  }
}

export const sessionManager = new SessionManager();
