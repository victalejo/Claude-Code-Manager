'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { NewProjectModal } from '@/components/projects/NewProjectModal';
import {
  FolderOpen,
  Plus,
  ChevronDown,
  ChevronRight,
  GitPullRequest,
  Settings,
  Trash2,
  RefreshCw,
} from 'lucide-react';
import type { Project, Session } from '@claude-manager/shared';

export function Sidebar() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [expandedProjects, setExpandedProjects] = useState<Set<string>>(
    new Set()
  );
  const [projectSessions, setProjectSessions] = useState<
    Record<string, Session[]>
  >({});
  const [showNewProjectModal, setShowNewProjectModal] = useState(false);
  const [selectedProject, setSelectedProject] = useState<string | null>(null);

  useEffect(() => {
    fetchProjects();
  }, []);

  const fetchProjects = async () => {
    try {
      const response = await api.getProjects();
      if (response.success) {
        setProjects(response.data.projects);
      }
    } catch (error) {
      console.error('Error fetching projects:', error);
    }
  };

  const toggleProject = async (projectId: string) => {
    const newExpanded = new Set(expandedProjects);

    if (newExpanded.has(projectId)) {
      newExpanded.delete(projectId);
    } else {
      newExpanded.add(projectId);

      // Fetch sessions if not loaded
      if (!projectSessions[projectId]) {
        try {
          const response = await api.getProjectSessions(projectId);
          if (response.success) {
            setProjectSessions((prev) => ({
              ...prev,
              [projectId]: response.data.sessions,
            }));
          }
        } catch (error) {
          console.error('Error fetching sessions:', error);
        }
      }
    }

    setExpandedProjects(newExpanded);
  };

  const handlePullProject = async (projectId: string) => {
    try {
      await api.pullProject(projectId);
      // Refresh project data
      await api.refreshProject(projectId);
      fetchProjects();
    } catch (error) {
      console.error('Error pulling project:', error);
      alert('Failed to pull latest changes');
    }
  };

  const handleRefreshProject = async (projectId: string) => {
    try {
      await api.refreshProject(projectId);
      fetchProjects();
    } catch (error) {
      console.error('Error refreshing project:', error);
    }
  };

  const handleDeleteProject = async (projectId: string, projectName: string) => {
    if (!confirm(`Are you sure you want to delete project "${projectName}"?`)) {
      return;
    }

    try {
      await api.deleteProject(projectId);
      fetchProjects();
    } catch (error) {
      console.error('Error deleting project:', error);
      alert('Failed to delete project');
    }
  };

  const handleNewSession = async (projectId: string) => {
    const name = prompt('Session name (optional):');

    try {
      await api.createSession(projectId, {
        name: name || undefined,
        permissionMode: 'plan',
      });

      // Refresh sessions for this project
      const response = await api.getProjectSessions(projectId);
      if (response.success) {
        setProjectSessions((prev) => ({
          ...prev,
          [projectId]: response.data.sessions,
        }));
      }
    } catch (error) {
      console.error('Error creating session:', error);
      alert('Failed to create session');
    }
  };

  return (
    <>
      <NewProjectModal
        isOpen={showNewProjectModal}
        onClose={() => setShowNewProjectModal(false)}
        onSuccess={fetchProjects}
      />

      <aside className="w-80 border-r border-border bg-muted/30 p-4">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">Projects</h2>
          <button
            onClick={() => setShowNewProjectModal(true)}
            className="rounded-md p-2 hover:bg-accent"
            title="New project"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-2">
          {projects.length === 0 ? (
            <div className="text-center">
              <p className="mb-2 text-sm text-muted-foreground">
                No projects yet
              </p>
              <button
                onClick={() => setShowNewProjectModal(true)}
                className="text-sm text-primary hover:underline"
              >
                Create your first project
              </button>
            </div>
          ) : (
            projects.map((project) => {
              const isExpanded = expandedProjects.has(project.id);
              const sessions = projectSessions[project.id] || [];

              return (
                <div key={project.id} className="rounded-md border border-border">
                  {/* Project Header */}
                  <div className="flex items-center">
                    <button
                      onClick={() => toggleProject(project.id)}
                      className="flex flex-1 items-center gap-2 p-3 text-left hover:bg-accent"
                    >
                      {isExpanded ? (
                        <ChevronDown className="h-4 w-4" />
                      ) : (
                        <ChevronRight className="h-4 w-4" />
                      )}
                      <FolderOpen className="h-4 w-4" />
                      <span className="flex-1 font-medium">{project.name}</span>
                      {sessions.length > 0 && (
                        <StatusBadge
                          status={
                            sessions.some((s) => s.status === 'running')
                              ? 'running'
                              : 'idle'
                          }
                        />
                      )}
                    </button>
                  </div>

                  {/* Expanded Content */}
                  {isExpanded && (
                    <div className="border-t border-border">
                      {/* Project Actions */}
                      <div className="flex gap-1 border-b border-border p-2">
                        {project.gitUrl && (
                          <button
                            onClick={() => handlePullProject(project.id)}
                            className="rounded-md p-1.5 hover:bg-accent"
                            title="Pull latest changes"
                          >
                            <GitPullRequest className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          onClick={() => handleRefreshProject(project.id)}
                          className="rounded-md p-1.5 hover:bg-accent"
                          title="Refresh project"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => handleNewSession(project.id)}
                          className="rounded-md p-1.5 hover:bg-accent"
                          title="New session"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                        <div className="flex-1" />
                        <button
                          onClick={() => handleDeleteProject(project.id, project.name)}
                          className="rounded-md p-1.5 text-destructive hover:bg-destructive/10"
                          title="Delete project"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      {/* Sessions List */}
                      <div className="p-2">
                        {sessions.length === 0 ? (
                          <p className="px-2 py-1 text-sm text-muted-foreground">
                            No sessions yet
                          </p>
                        ) : (
                          <div className="space-y-1">
                            {sessions.map((session) => (
                              <div
                                key={session.id}
                                className="flex items-center gap-2 rounded-md px-2 py-1 hover:bg-accent"
                              >
                                <StatusBadge status={session.status} />
                                <span className="text-sm">
                                  {session.name || session.id.slice(0, 8)}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Project Info */}
                      {project.description && (
                        <div className="border-t border-border p-2">
                          <p className="text-xs text-muted-foreground">
                            {project.description}
                          </p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </aside>
    </>
  );
}
