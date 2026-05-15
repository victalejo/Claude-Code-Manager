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
  Trash2,
  RefreshCw,
  LogOut,
  User,
} from 'lucide-react';
import type { Project, Session } from '@claude-manager/shared';
import { useAuth } from '@/contexts/AuthContext';
import { useRouter } from 'next/navigation';
import { useSessionStore } from '@/stores/sessionStore';

export function Sidebar() {
  const { user, logout } = useAuth();
  const router = useRouter();
  const [projects, setProjects] = useState<Project[]>([]);
  const [expandedProjects, setExpandedProjects] = useState<Set<string>>(
    new Set()
  );
  const [projectSessions, setProjectSessions] = useState<
    Record<string, Session[]>
  >({});
  const [showNewProjectModal, setShowNewProjectModal] = useState(false);
  const [selectedProject, setSelectedProject] = useState<string | null>(null);
  const addSessionToStore = useSessionStore((s) => s.addSession);
  const setActive = useSessionStore((s) => s.setActive);
  const setSelected = useSessionStore((s) => s.setSelected);
  const selectedSessionId = useSessionStore((s) => s.selectedSessionId);

  const openSession = (session: Session) => {
    addSessionToStore(session);
    setActive(session.id);
    setSelected(session.id);
  };

  const handleLogout = async () => {
    await logout();
    router.push('/login');
  };

  useEffect(() => {
    fetchProjects();
  }, []);

  const fetchProjects = async () => {
    try {
      const response = await api.getProjects();
      if (response.success) {
        setProjects(response.data.projects);

        // Pre-load sessions for every project so the persisted activeSessions
        // can resolve to actual Session objects in the store after reload.
        await Promise.all(
          response.data.projects.map(async (p) => {
            try {
              const sessRes = await api.getProjectSessions(p.id);
              if (sessRes.success) {
                setProjectSessions((prev) => ({
                  ...prev,
                  [p.id]: sessRes.data.sessions,
                }));
                for (const s of sessRes.data.sessions) {
                  addSessionToStore(s);
                }
              }
            } catch (e) {
              console.error(`Error fetching sessions for project ${p.id}:`, e);
            }
          })
        );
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
      alert('Error al actualizar cambios');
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
    if (!confirm(`¿Estás seguro de eliminar el proyecto "${projectName}"?`)) {
      return;
    }

    try {
      await api.deleteProject(projectId);
      fetchProjects();
    } catch (error) {
      console.error('Error deleting project:', error);
      alert('Error al eliminar proyecto');
    }
  };

  const handleNewSession = async (projectId: string) => {
    const name = prompt('Nombre de sesión (opcional):');

    try {
      const created = await api.createSession(projectId, {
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

      // Auto-open the newly created session
      if (created?.success && created.data) {
        openSession(created.data as Session);
      }
    } catch (error) {
      console.error('Error creating session:', error);
      alert('Error al crear sesión');
    }
  };

  return (
    <>
      <NewProjectModal
        isOpen={showNewProjectModal}
        onClose={() => setShowNewProjectModal(false)}
        onSuccess={fetchProjects}
      />

      <aside className="w-80 border-r border-border bg-muted/30 flex flex-col h-full">
        <div className="p-4 flex-1 overflow-auto">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-semibold">Proyectos</h2>
            <button
              onClick={() => setShowNewProjectModal(true)}
              className="rounded-md p-2 hover:bg-accent"
              title="Nuevo proyecto"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>

        <div className="space-y-2">
          {projects.length === 0 ? (
            <div className="text-center">
              <p className="mb-2 text-sm text-muted-foreground">
                Sin proyectos
              </p>
              <button
                onClick={() => setShowNewProjectModal(true)}
                className="text-sm text-primary hover:underline"
              >
                Crea tu primer proyecto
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
                            title="Actualizar cambios"
                          >
                            <GitPullRequest className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          onClick={() => handleRefreshProject(project.id)}
                          className="rounded-md p-1.5 hover:bg-accent"
                          title="Refrescar proyecto"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => handleNewSession(project.id)}
                          className="rounded-md p-1.5 hover:bg-accent"
                          title="Nueva sesión"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                        <div className="flex-1" />
                        <button
                          onClick={() => handleDeleteProject(project.id, project.name)}
                          className="rounded-md p-1.5 text-destructive hover:bg-destructive/10"
                          title="Eliminar proyecto"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      {/* Sessions List */}
                      <div className="p-2">
                        {sessions.length === 0 ? (
                          <p className="px-2 py-1 text-sm text-muted-foreground">
                            Sin sesiones
                          </p>
                        ) : (
                          <div className="space-y-1">
                            {sessions.map((session) => {
                              const isSelected = session.id === selectedSessionId;
                              return (
                                <button
                                  key={session.id}
                                  onClick={() => openSession(session)}
                                  className={`flex w-full items-center gap-2 rounded-md px-2 py-1 text-left hover:bg-accent ${
                                    isSelected ? 'bg-accent' : ''
                                  }`}
                                >
                                  <StatusBadge status={session.status} />
                                  <span className="text-sm">
                                    {session.name || session.id.slice(0, 8)}
                                  </span>
                                </button>
                              );
                            })}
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
        </div>

        {/* User Section */}
        {user && (
          <div className="border-t border-border p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-accent flex items-center justify-center">
                  <User className="h-4 w-4" />
                </div>
                <span className="text-sm font-medium">{user.username}</span>
              </div>
              <button
                onClick={handleLogout}
                className="rounded-md p-2 hover:bg-accent text-muted-foreground hover:text-foreground"
                title="Cerrar sesión"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </aside>
    </>
  );
}
