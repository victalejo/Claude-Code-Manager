'use client';

import { SessionCard } from '@/components/sessions/SessionCard';
import { useSessionStore } from '@/stores/sessionStore';
import { X } from 'lucide-react';

export function SessionGrid() {
  const activeSessions = useSessionStore((state) => state.activeSessions);
  const selectedSessionId = useSessionStore((state) => state.selectedSessionId);
  const sessions = useSessionStore((state) => state.sessions);
  const setSelected = useSessionStore((state) => state.setSelected);
  const setInactive = useSessionStore((state) => state.setInactive);

  const activeSessionsArray = Array.from(activeSessions)
    .map((id) => sessions[id])
    .filter(Boolean);

  const selectedSession = selectedSessionId ? sessions[selectedSessionId] : null;

  const handleCloseSession = (sessionId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setInactive(sessionId);
  };

  if (activeSessionsArray.length === 0) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="text-center text-muted-foreground">
          <p className="mb-2">No hay sesiones activas</p>
          <p className="text-sm">
            Crea un proyecto y una sesión desde el sidebar para empezar
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      {/* Tab Bar */}
      {activeSessionsArray.length > 1 && (
        <div className="border-b border-border bg-muted/30">
          <div className="flex gap-1 overflow-x-auto p-1">
            {activeSessionsArray.map((session) => {
              const isSelected = session.id === selectedSessionId;

              return (
                <button
                  key={session.id}
                  onClick={() => setSelected(session.id)}
                  className={`group flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                    isSelected
                      ? 'bg-background text-foreground shadow-sm'
                      : 'text-muted-foreground hover:bg-accent hover:text-foreground'
                  }`}
                >
                  <span className="truncate max-w-[150px]">
                    {session.name || session.id.slice(0, 8)}
                  </span>
                  <button
                    onClick={(e) => handleCloseSession(session.id, e)}
                    className={`rounded-sm p-0.5 hover:bg-destructive/10 hover:text-destructive ${
                      isSelected ? 'opacity-70' : 'opacity-0 group-hover:opacity-70'
                    }`}
                    title="Cerrar sesión"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Session Content */}
      <div className="flex-1 overflow-auto p-6">
        {selectedSession ? (
          <SessionCard session={selectedSession} />
        ) : (
          <div className="flex h-full items-center justify-center text-muted-foreground">
            Selecciona una sesión para ver
          </div>
        )}
      </div>
    </div>
  );
}
