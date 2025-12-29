const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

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
  async getProjects() {
    return this.request('/api/projects');
  }

  async createProject(data: any) {
    return this.request('/api/projects', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async getProject(id: string) {
    return this.request(`/api/projects/${id}`);
  }

  async updateProject(id: string, data: any) {
    return this.request(`/api/projects/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async deleteProject(id: string) {
    return this.request(`/api/projects/${id}`, {
      method: 'DELETE',
    });
  }

  async getProjectSessions(id: string) {
    return this.request(`/api/projects/${id}/sessions`);
  }

  async pullProject(id: string) {
    return this.request(`/api/projects/${id}/pull`, {
      method: 'POST',
    });
  }

  async getProjectGitStatus(id: string) {
    return this.request(`/api/projects/${id}/git-status`);
  }

  async refreshProject(id: string) {
    return this.request(`/api/projects/${id}/refresh`, {
      method: 'POST',
    });
  }

  // Sessions
  async createSession(projectId: string, data: any) {
    return this.request(`/api/sessions/${projectId}/sessions`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async getSession(id: string) {
    return this.request(`/api/sessions/${id}`);
  }

  async updateSession(id: string, data: any) {
    return this.request(`/api/sessions/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async deleteSession(id: string) {
    return this.request(`/api/sessions/${id}`, {
      method: 'DELETE',
    });
  }

  async getSessionMessages(id: string, params?: { limit?: number; offset?: number }) {
    const query = new URLSearchParams();
    if (params?.limit) query.set('limit', params.limit.toString());
    if (params?.offset) query.set('offset', params.offset.toString());

    return this.request(`/api/sessions/${id}/messages?${query}`);
  }

  async sendMessage(id: string, message: string) {
    return this.request(`/api/sessions/${id}/messages`, {
      method: 'POST',
      body: JSON.stringify({ message }),
    });
  }

  // Plans
  async getSessionPlans(sessionId: string) {
    return this.request(`/api/plans/${sessionId}/plans`);
  }

  async getPlan(id: number) {
    return this.request(`/api/plans/${id}`);
  }

  async updatePlan(id: number, content: string) {
    return this.request(`/api/plans/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ content }),
    });
  }

  async approvePlan(id: number) {
    return this.request(`/api/plans/${id}/approve`, {
      method: 'POST',
    });
  }

  async rejectPlan(id: number) {
    return this.request(`/api/plans/${id}/reject`, {
      method: 'POST',
    });
  }

  async deletePlan(id: number) {
    return this.request(`/api/plans/${id}`, {
      method: 'DELETE',
    });
  }

  // System
  async getSystemStats() {
    return this.request('/api/system/stats');
  }

  async getHealth() {
    return this.request('/api/system/health');
  }
}

export const api = new ApiClient();
