'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { FolderOpen, Plus, ChevronDown, ChevronRight } from 'lucide-react';
import type { Project, Session } from '@claude-manager/shared';

export function Sidebar() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [expandedProjects, setExpandedProjects] = useState<Set<string>>(
    new Set()
  );
  const [projectSessions, setProjectSessions] = useState<
    Record<string, Session[]>
  >({});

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

  const createProject = async () => {
    const name = prompt('Nombre del proyecto:');
    if (!name) return;

    const path = prompt('Path del proyecto (opcional):');

    try {
      await api.createProject({ name, path });
      fetchProjects();
    } catch (error) {
      console.error('Error creating project:', error);
    }
  };

  return (
    <aside className="w-80 border-r border-border bg-muted/30 p-4">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-lg font-semibold">Proyectos</h2>
        <button
          onClick={createProject}
          className="rounded-md p-2 hover:bg-accent"
          title="Nuevo proyecto"
        >
          <Plus className="h-4 w-4" />
        </button>
      </div>

      <div className="space-y-2">
        {projects.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No hay proyectos aún
          </p>
        ) : (
          projects.map((project) => {
            const isExpanded = expandedProjects.has(project.id);
            const sessions = projectSessions[project.id] || [];

            return (
              <div key={project.id} className="rounded-md border border-border">
                <button
                  onClick={() => toggleProject(project.id)}
                  className="flex w-full items-center gap-2 p-3 text-left hover:bg-accent"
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

                {isExpanded && (
                  <div className="border-t border-border p-2">
                    {sessions.length === 0 ? (
                      <p className="px-2 py-1 text-sm text-muted-foreground">
                        No hay sesiones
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
                )}
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}
