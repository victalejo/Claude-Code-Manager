import { spawn, type ChildProcess } from 'child_process';
import { EventEmitter } from 'events';
import type {
  SessionConfig,
  SessionInfo,
  SessionStats,
  SessionStatus,
  ClaudeStreamEvent,
} from '@claude-manager/shared';

export class ClaudeSession extends EventEmitter {
  private process: ChildProcess | null = null;
  private claudeSessionId: string | null = null;
  public status: SessionStatus = 'idle';
  private currentPlanContent: string = '';
  private isInPlanMode: boolean = false;

  constructor(public config: SessionConfig) {
    super();
  }

  async start(initialPrompt: string): Promise<void> {
    const args = this.buildArgs(initialPrompt);

    this.process = spawn('claude', args, {
      cwd: this.config.projectPath,
      env: { ...process.env },
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    this.status = 'running';
    this.emit('status', this.status);

    // Procesar stdout línea por línea (stream-json)
    let buffer = '';
    this.process.stdout?.on('data', (chunk) => {
      buffer += chunk.toString();
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        if (line.trim()) {
          this.processLine(line);
        }
      }
    });

    this.process.stderr?.on('data', (data) => {
      this.emit('error', { error: data.toString() });
    });

    this.process.on('exit', (code) => {
      this.status = code === 0 ? 'idle' : 'error';
      this.emit('status', this.status);
      this.emit('exit', code);
    });
  }

  private buildArgs(prompt: string): string[] {
    const args = [
      '-p',
      prompt,
      '--output-format',
      'stream-json',
      '--permission-mode',
      this.config.permissionMode,
    ];

    if (this.config.allowedTools.length > 0) {
      args.push('--allowedTools', this.config.allowedTools.join(','));
    }

    if (this.claudeSessionId) {
      args.push('--resume', this.claudeSessionId);
    }

    return args;
  }

  private processLine(line: string): void {
    try {
      const event: ClaudeStreamEvent = JSON.parse(line);

      // Capturar session_id de Claude
      if (event.session_id) {
        this.claudeSessionId = event.session_id;
      }

      // Emitir eventos según tipo
      switch (event.type) {
        case 'assistant':
          this.detectPlanContent(event.message);
          this.emit('output', { type: 'assistant', content: event.message });
          break;
        case 'user':
          this.emit('output', { type: 'user', content: event.message });
          break;
        case 'tool_use':
          this.detectPlanMode(event);
          this.emit('output', { type: 'tool_use', content: event });
          break;
        case 'tool_result':
          this.emit('output', { type: 'tool_result', content: event });
          break;
        case 'result':
          this.emit('result', {
            content: event.result,
            costUsd: event.cost_usd,
            tokens: event.total_tokens,
          });
          break;
      }
    } catch {
      // Texto plano, emitir como tal
      this.emit('output', { type: 'text', content: line });
    }
  }

  private detectPlanMode(event: any): void {
    // Detectar cuando se entra o sale del plan mode
    if (event.tool_use?.name === 'EnterPlanMode') {
      this.isInPlanMode = true;
      this.currentPlanContent = '';
      this.status = 'planning' as any;
      this.emit('status', this.status);
    } else if (event.tool_use?.name === 'ExitPlanMode') {
      this.isInPlanMode = false;
      if (this.currentPlanContent.trim()) {
        this.emit('plan', {
          content: this.currentPlanContent,
          status: 'pending',
        });
      }
      this.currentPlanContent = '';
      this.status = 'running';
      this.emit('status', this.status);
    }
  }

  private detectPlanContent(message: any): void {
    // Extraer contenido de texto del mensaje
    const textContent = this.extractTextContent(message);

    if (!textContent) return;

    // Si estamos en plan mode, acumular el contenido
    if (this.isInPlanMode) {
      this.currentPlanContent += textContent + '\n';
    }

    // También detectar planes por patrones de texto (para casos sin EnterPlanMode)
    if (this.isPlanLikeContent(textContent)) {
      // Si parece un plan pero no estamos en plan mode, crear uno
      if (!this.isInPlanMode) {
        this.emit('plan', {
          content: textContent,
          status: 'pending',
        });
      }
    }
  }

  private extractTextContent(message: any): string {
    if (typeof message === 'string') {
      return message;
    }

    if (message?.content) {
      if (Array.isArray(message.content)) {
        return message.content
          .filter((item: any) => item.type === 'text')
          .map((item: any) => item.text)
          .join('\n');
      } else if (typeof message.content === 'string') {
        return message.content;
      }
    }

    return '';
  }

  private isPlanLikeContent(text: string): boolean {
    // Detectar si el texto parece un plan basado en patrones
    const planPatterns = [
      /^##?\s+(Plan|Implementation Plan|Approach|Strategy)/im,
      /^##?\s+Steps?:/im,
      /^##?\s+Phase\s+\d+/im,
      /^-\s+\[\s*[x ]\s*\]/im, // Checkboxes
    ];

    return planPatterns.some(pattern => pattern.test(text));
  }

  async sendMessage(message: string): Promise<void> {
    if (!this.process || this.status !== 'running') {
      // Iniciar nueva ejecución con el mensaje
      await this.start(message);
      return;
    }

    // Input bidireccional via stdin
    const input = JSON.stringify({
      type: 'user',
      message: {
        role: 'user',
        content: [{ type: 'text', text: message }],
      },
    });

    this.process.stdin?.write(input + '\n');
  }

  interrupt(): void {
    if (this.process) {
      this.process.kill('SIGINT');
      this.status = 'paused';
      this.emit('status', this.status);
    }
  }

  kill(): void {
    if (this.process) {
      this.process.kill('SIGTERM');
      this.process = null;
      this.status = 'idle';
    }
  }

  switchMode(newMode: 'plan' | 'acceptEdits'): void {
    this.config.permissionMode = newMode;
    // El nuevo modo se aplicará en el próximo mensaje
  }

  getInfo(): SessionInfo {
    return {
      id: this.config.id,
      projectId: this.config.projectId,
      name: this.config.name,
      status: this.status,
      mode: this.config.permissionMode,
      pid: this.process?.pid,
      claudeSessionId: this.claudeSessionId,
    };
  }
}

// Manager global de sesiones
export class SessionManager {
  private sessions = new Map<string, ClaudeSession>();

  create(config: SessionConfig): ClaudeSession {
    const session = new ClaudeSession(config);
    this.sessions.set(config.id, session);
    return session;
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

  getStats(): SessionStats {
    const all = this.getAll();
    return {
      total: all.length,
      running: all.filter((s) => s.status === 'running').length,
      idle: all.filter((s) => s.status === 'idle').length,
      error: all.filter((s) => s.status === 'error').length,
    };
  }
}

export const sessionManager = new SessionManager();
