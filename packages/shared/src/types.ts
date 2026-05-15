// ============================================================================
// Tipos de Dominio
// ============================================================================

export type SessionStatus = 'idle' | 'running' | 'paused' | 'error';
export type PermissionMode = 'plan' | 'acceptEdits' | 'manual';
export type PlanStatus = 'pending' | 'approved' | 'rejected' | 'executed';
export type TaskStatus = 'queued' | 'running' | 'completed' | 'failed';
export type MessageType = 'user' | 'assistant' | 'tool_use' | 'tool_result' | 'system';
export type OutputType = 'text' | 'tool_use' | 'tool_result' | 'thinking';
export type LogLevel = 'info' | 'warn' | 'error' | 'debug';
export type LogSource = 'stdout' | 'stderr' | 'system' | 'tool';

// ============================================================================
// Modelos de Base de Datos
// ============================================================================

export interface Project {
  id: string;
  name: string;
  path: string;
  gitUrl?: string;
  description?: string;
  claudeMd?: string;
  settings?: Record<string, any>;
  createdAt: Date;
  updatedAt: Date;
}

export interface Session {
  id: string;
  projectId: string;
  name?: string;
  claudeSessionId?: string;
  status: SessionStatus;
  permissionMode: PermissionMode;
  allowedTools?: string[];
  pid?: number;
  createdAt: Date;
  lastActivity?: Date;
}

export interface Message {
  id: number;
  sessionId: string;
  type: MessageType;
  content: any;
  costUsd?: number;
  tokensUsed?: number;
  createdAt: Date;
}

export interface Plan {
  id: number;
  sessionId: string;
  content: string;
  status: PlanStatus;
  approvedAt?: Date;
  executedAt?: Date;
  createdAt: Date;
}

export interface Task {
  id: number;
  sessionId: string;
  prompt: string;
  priority: number;
  status: TaskStatus;
  createdAt: Date;
}

export interface SessionLog {
  id: number;
  sessionId: string;
  level: LogLevel;
  source: LogSource;
  message: string;
  metadata?: Record<string, any>;
  createdAt: Date;
}

export interface SessionStats {
  id: number;
  sessionId: string;
  totalTokens: number;
  totalCostUsd: number;
  totalMessages: number;
  totalToolCalls: number;
  totalErrors: number;
  startTime?: Date;
  endTime?: Date;
  updatedAt: Date;
}

export interface Permission {
  id: number;
  sessionId: string;
  toolName: string;
  allowed: boolean;
  requiresApproval: boolean;
  maxUsage?: number;
  usageCount: number;
  createdAt: Date;
  updatedAt: Date;
}

// ============================================================================
// DTOs (Data Transfer Objects)
// ============================================================================

export interface CreateProjectDto {
  name: string;
  path?: string;
  gitUrl?: string;
  description?: string;
}

export interface UpdateProjectDto {
  name?: string;
  description?: string;
  settings?: Record<string, any>;
}

export interface CreateSessionDto {
  projectId: string;
  name?: string;
  permissionMode?: PermissionMode;
  allowedTools?: string[];
}

export interface UpdateSessionDto {
  name?: string;
  permissionMode?: PermissionMode;
  allowedTools?: string[];
}

export interface SendMessageDto {
  message: string;
}

// ============================================================================
// API Response Types
// ============================================================================

export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
}

export interface ProjectListResponse {
  projects: Project[];
  total: number;
}

export interface SessionListResponse {
  sessions: Session[];
  total: number;
}

export interface MessageListResponse {
  messages: Message[];
  total: number;
  hasMore: boolean;
}

export interface SystemStatsResponse {
  cpu: number;
  memory: number;
  activeSessions: number;
  totalSessions: number;
  uptime: number;
}

export interface SessionInfoResponse extends Session {
  project?: Project;
  messageCount?: number;
  lastMessage?: Message;
}

export interface SessionLogsResponse {
  logs: SessionLog[];
  total: number;
  hasMore: boolean;
}

export interface SessionStatsResponse extends SessionStats {
  session?: Session;
}

export interface PermissionListResponse {
  permissions: Permission[];
  total: number;
}

export interface ExportSessionResponse {
  sessionId: string;
  data: {
    session: Session;
    messages: Message[];
    plans: Plan[];
    logs: SessionLog[];
    stats: SessionStats;
    permissions: Permission[];
  };
  exportedAt: Date;
}

// ============================================================================
// WebSocket Events
// ============================================================================

export interface ClientEvents {
  'session:subscribe': { sessionId: string };
  'session:unsubscribe': { sessionId: string };
  'session:send': { sessionId: string; message: string };
  'session:interrupt': { sessionId: string };
  'session:switchMode': { sessionId: string; mode: PermissionMode };
  'plan:approve': { sessionId: string; planId: number };
  'plan:reject': { sessionId: string; planId: number };
}

export interface ServerEvents {
  'session:output': {
    sessionId: string;
    type: OutputType;
    content: any;
  };
  'session:status': {
    sessionId: string;
    status: SessionStatus;
  };
  'session:plan': {
    sessionId: string;
    planId: number;
    content: string;
  };
  'session:error': {
    sessionId: string;
    error: string;
  };
  'session:cost': {
    sessionId: string;
    costUsd: number;
    tokens: number;
  };
  'system:stats': SystemStatsResponse;
}

// ============================================================================
// Claude Code Stream Events
// ============================================================================

export interface ClaudeStreamEvent {
  type: string;
  session_id?: string;
  message?: any;
  result?: any;
  cost_usd?: number;
  total_tokens?: number;
}

// ============================================================================
// Session Manager Types
// ============================================================================

export interface SessionConfig {
  id: string;
  projectId: string;
  projectPath: string;
  name?: string;
  permissionMode: PermissionMode;
  allowedTools: string[];
}

export interface SessionInfo {
  id: string;
  projectId: string;
  name?: string;
  status: SessionStatus;
  mode: PermissionMode;
  pid?: number;
  claudeSessionId?: string;
}

export interface SessionManagerStats {
  total: number;
  running: number;
  idle: number;
  error: number;
}
