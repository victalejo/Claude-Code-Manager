const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

interface ApiResponse<T = any> {
  success: boolean;
  data: T;
  error?: string;
}

interface SystemStats {
  cpu: number;
  memory: number;
  activeSessions: number;
  totalSessions: number;
  uptime: number;
}

interface Project {
  id: string;
  name: string;
  path: string;
  gitUrl?: string;
  description?: string;
  claudeMd?: string;
  createdAt: string;
  updatedAt: string;
}

interface Session {
  id: string;
  projectId: string;
  name?: string;
  status: string;
  permissionMode: string;
  createdAt: string;
}

interface Plan {
  id: number;
  sessionId: string;
  content: string;
  status: string;
  createdAt: string;
}

interface Permission {
  id: number;
  sessionId: string;
  toolName: string;
  allowed: boolean;
  requiresApproval: boolean;
  maxUsage?: number;
  usageCount: number;
}

interface SessionLog {
  id: number;
  sessionId: string;
  level: string;
  source: string;
  message: string;
  metadata?: any;
  createdAt: string;
}

interface SessionStats {
  id: number;
  sessionId: string;
  totalTokens: number;
  totalCostUsd: number;
  totalMessages: number;
  totalToolCalls: number;
  totalErrors: number;
  startTime?: string;
  endTime?: string;
}

export class ApiClient {
  private baseUrl: string;

  constructor(baseUrl: string = API_URL) {
    this.baseUrl = baseUrl;
  }

  private async request<T>(
    endpoint: string,
    options?: RequestInit
  ): Promise<T> {
    const url = `${this.baseUrl}${endpoint}`;

    const response = await fetch(url, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...options?.headers,
      },
    });

    if (!response.ok) {
      throw new Error(`API Error: ${response.statusText}`);
    }

    return response.json();
  }

  // Projects
  async getProjects(): Promise<ApiResponse<{ projects: Project[]; total: number }>> {
    return this.request<ApiResponse<{ projects: Project[]; total: number }>>('/api/projects');
  }

  async createProject(data: any): Promise<ApiResponse<Project>> {
    return this.request<ApiResponse<Project>>('/api/projects', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async getProject(id: string): Promise<ApiResponse<Project>> {
    return this.request<ApiResponse<Project>>(`/api/projects/${id}`);
  }

  async updateProject(id: string, data: any): Promise<ApiResponse<Project>> {
    return this.request<ApiResponse<Project>>(`/api/projects/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async deleteProject(id: string): Promise<ApiResponse<{ message: string }>> {
    return this.request<ApiResponse<{ message: string }>>(`/api/projects/${id}`, {
      method: 'DELETE',
    });
  }

  async getProjectSessions(id: string): Promise<ApiResponse<{ sessions: Session[]; total: number }>> {
    return this.request<ApiResponse<{ sessions: Session[]; total: number }>>(`/api/projects/${id}/sessions`);
  }

  async pullProject(id: string): Promise<ApiResponse<{ message: string }>> {
    return this.request<ApiResponse<{ message: string }>>(`/api/projects/${id}/pull`, {
      method: 'POST',
    });
  }

  async getProjectGitStatus(id: string): Promise<ApiResponse<any>> {
    return this.request<ApiResponse<any>>(`/api/projects/${id}/git-status`);
  }

  async refreshProject(id: string): Promise<ApiResponse<{ message: string }>> {
    return this.request<ApiResponse<{ message: string }>>(`/api/projects/${id}/refresh`, {
      method: 'POST',
    });
  }

  // Sessions
  async createSession(projectId: string, data: any): Promise<ApiResponse<Session>> {
    return this.request<ApiResponse<Session>>(`/api/sessions/${projectId}/sessions`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async getSession(id: string): Promise<ApiResponse<Session>> {
    return this.request<ApiResponse<Session>>(`/api/sessions/${id}`);
  }

  async updateSession(id: string, data: any): Promise<ApiResponse<Session>> {
    return this.request<ApiResponse<Session>>(`/api/sessions/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async deleteSession(id: string): Promise<ApiResponse<{ message: string }>> {
    return this.request<ApiResponse<{ message: string }>>(`/api/sessions/${id}`, {
      method: 'DELETE',
    });
  }

  async getSessionMessages(id: string, params?: { limit?: number; offset?: number }): Promise<ApiResponse<any>> {
    const query = new URLSearchParams();
    if (params?.limit) query.set('limit', params.limit.toString());
    if (params?.offset) query.set('offset', params.offset.toString());

    return this.request<ApiResponse<any>>(`/api/sessions/${id}/messages?${query}`);
  }

  async sendMessage(id: string, message: string): Promise<ApiResponse<any>> {
    return this.request<ApiResponse<any>>(`/api/sessions/${id}/messages`, {
      method: 'POST',
      body: JSON.stringify({ message }),
    });
  }

  // Plans
  async getSessionPlans(sessionId: string): Promise<ApiResponse<{ plans: Plan[] }>> {
    return this.request<ApiResponse<{ plans: Plan[] }>>(`/api/plans/${sessionId}/plans`);
  }

  async getPlan(id: number): Promise<ApiResponse<Plan>> {
    return this.request<ApiResponse<Plan>>(`/api/plans/${id}`);
  }

  async updatePlan(id: number, content: string): Promise<ApiResponse<Plan>> {
    return this.request<ApiResponse<Plan>>(`/api/plans/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ content }),
    });
  }

  async approvePlan(id: number): Promise<ApiResponse<Plan>> {
    return this.request<ApiResponse<Plan>>(`/api/plans/${id}/approve`, {
      method: 'POST',
    });
  }

  async rejectPlan(id: number): Promise<ApiResponse<Plan>> {
    return this.request<ApiResponse<Plan>>(`/api/plans/${id}/reject`, {
      method: 'POST',
    });
  }

  async deletePlan(id: number): Promise<ApiResponse<{ message: string }>> {
    return this.request<ApiResponse<{ message: string }>>(`/api/plans/${id}`, {
      method: 'DELETE',
    });
  }

  // Logs
  async getSessionLogs(
    sessionId: string,
    params?: {
      level?: string;
      source?: string;
      search?: string;
      limit?: number;
      offset?: number;
    }
  ): Promise<ApiResponse<{ logs: SessionLog[]; total: number; hasMore: boolean }>> {
    const query = new URLSearchParams();
    if (params?.level) query.set('level', params.level);
    if (params?.source) query.set('source', params.source);
    if (params?.search) query.set('search', params.search);
    if (params?.limit) query.set('limit', params.limit.toString());
    if (params?.offset) query.set('offset', params.offset.toString());

    return this.request<ApiResponse<{ logs: SessionLog[]; total: number; hasMore: boolean }>>(`/api/sessions/${sessionId}/logs?${query}`);
  }

  async getSessionStats(sessionId: string): Promise<ApiResponse<SessionStats>> {
    return this.request<ApiResponse<SessionStats>>(`/api/sessions/${sessionId}/stats`);
  }

  // Permissions
  async getSessionPermissions(sessionId: string): Promise<ApiResponse<{ permissions: Permission[]; total: number }>> {
    return this.request<ApiResponse<{ permissions: Permission[]; total: number }>>(`/api/sessions/${sessionId}/permissions`);
  }

  async updatePermission(sessionId: string, toolName: string, data: any): Promise<ApiResponse<{ message: string }>> {
    return this.request<ApiResponse<{ message: string }>>(`/api/sessions/${sessionId}/permissions/${toolName}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async bulkUpdatePermissions(sessionId: string, permissions: any[]): Promise<ApiResponse<{ message: string }>> {
    return this.request<ApiResponse<{ message: string }>>(`/api/sessions/${sessionId}/permissions/bulk`, {
      method: 'POST',
      body: JSON.stringify({ permissions }),
    });
  }

  async resetPermissionUsage(sessionId: string): Promise<ApiResponse<{ message: string }>> {
    return this.request<ApiResponse<{ message: string }>>(`/api/sessions/${sessionId}/permissions/reset`, {
      method: 'POST',
    });
  }

  // Export/Import
  async exportSession(sessionId: string): Promise<ApiResponse<any>> {
    return this.request<ApiResponse<any>>(`/api/sessions/${sessionId}/export`);
  }

  async importSession(data: any, newProjectId?: string): Promise<ApiResponse<{ sessionId: string; message: string }>> {
    return this.request<ApiResponse<{ sessionId: string; message: string }>>('/api/sessions/import', {
      method: 'POST',
      body: JSON.stringify({ data, newProjectId }),
    });
  }

  // System
  async getSystemStats(): Promise<ApiResponse<SystemStats>> {
    return this.request<ApiResponse<SystemStats>>('/api/system/stats');
  }

  async getHealth(): Promise<ApiResponse<{ status: string }>> {
    return this.request<ApiResponse<{ status: string }>>('/api/system/health');
  }
}

export const api = new ApiClient();
