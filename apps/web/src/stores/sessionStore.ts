import { create } from 'zustand';
import type { Session } from '@claude-manager/shared';

interface SessionState {
  sessions: Record<string, Session>;
  messages: Record<string, any[]>;
  activeSessions: Set<string>;

  addSession: (session: Session) => void;
  updateSession: (id: string, updates: Partial<Session>) => void;
  removeSession: (id: string) => void;

  addMessage: (sessionId: string, message: any) => void;
  clearMessages: (sessionId: string) => void;

  setActive: (sessionId: string) => void;
  setInactive: (sessionId: string) => void;
}

export const useSessionStore = create<SessionState>((set) => ({
  sessions: {},
  messages: {},
  activeSessions: new Set(),

  addSession: (session) =>
    set((state) => ({
      sessions: { ...state.sessions, [session.id]: session },
    })),

  updateSession: (id, updates) =>
    set((state) => ({
      sessions: {
        ...state.sessions,
        [id]: { ...state.sessions[id], ...updates },
      },
    })),

  removeSession: (id) =>
    set((state) => {
      const { [id]: removed, ...rest } = state.sessions;
      const { [id]: removedMessages, ...restMessages } = state.messages;
      const activeSessions = new Set(state.activeSessions);
      activeSessions.delete(id);

      return {
        sessions: rest,
        messages: restMessages,
        activeSessions,
      };
    }),

  addMessage: (sessionId, message) =>
    set((state) => ({
      messages: {
        ...state.messages,
        [sessionId]: [...(state.messages[sessionId] || []), message],
      },
    })),

  clearMessages: (sessionId) =>
    set((state) => ({
      messages: {
        ...state.messages,
        [sessionId]: [],
      },
    })),

  setActive: (sessionId) =>
    set((state) => {
      const activeSessions = new Set(state.activeSessions);
      activeSessions.add(sessionId);
      return { activeSessions };
    }),

  setInactive: (sessionId) =>
    set((state) => {
      const activeSessions = new Set(state.activeSessions);
      activeSessions.delete(sessionId);
      return { activeSessions };
    }),
}));
