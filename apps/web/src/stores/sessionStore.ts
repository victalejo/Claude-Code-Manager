import { create } from 'zustand';
import type { Session } from '@claude-manager/shared';

interface SessionState {
  sessions: Record<string, Session>;
  messages: Record<string, any[]>;
  plans: Record<string, any[]>;
  activeSessions: Set<string>;
  selectedSessionId: string | null;

  addSession: (session: Session) => void;
  updateSession: (id: string, updates: Partial<Session>) => void;
  removeSession: (id: string) => void;

  addMessage: (sessionId: string, message: any) => void;
  clearMessages: (sessionId: string) => void;

  addPlan: (sessionId: string, plan: any) => void;
  updatePlan: (sessionId: string, planId: number, updates: any) => void;

  setActive: (sessionId: string) => void;
  setInactive: (sessionId: string) => void;
  setSelected: (sessionId: string | null) => void;

  getActiveSessions: () => Session[];
}

export const useSessionStore = create<SessionState>((set, get) => ({
  sessions: {},
  messages: {},
  plans: {},
  activeSessions: new Set(),
  selectedSessionId: null,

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
      const { [id]: removedPlans, ...restPlans } = state.plans;
      const activeSessions = new Set(state.activeSessions);
      activeSessions.delete(id);

      // Si era la seleccionada, seleccionar otra
      let newSelectedSessionId = state.selectedSessionId;
      if (state.selectedSessionId === id) {
        const activeArray = Array.from(activeSessions);
        newSelectedSessionId = activeArray[0] || null;
      }

      return {
        sessions: rest,
        messages: restMessages,
        plans: restPlans,
        activeSessions,
        selectedSessionId: newSelectedSessionId,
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

  addPlan: (sessionId, plan) =>
    set((state) => ({
      plans: {
        ...state.plans,
        [sessionId]: [...(state.plans[sessionId] || []), plan],
      },
    })),

  updatePlan: (sessionId, planId, updates) =>
    set((state) => ({
      plans: {
        ...state.plans,
        [sessionId]: (state.plans[sessionId] || []).map((p) =>
          p.id === planId ? { ...p, ...updates } : p
        ),
      },
    })),

  setActive: (sessionId) =>
    set((state) => {
      const activeSessions = new Set(state.activeSessions);
      activeSessions.add(sessionId);

      // Auto-select si es la primera o no hay ninguna seleccionada
      const newSelectedSessionId = state.selectedSessionId || sessionId;

      return { activeSessions, selectedSessionId: newSelectedSessionId };
    }),

  setInactive: (sessionId) =>
    set((state) => {
      const activeSessions = new Set(state.activeSessions);
      activeSessions.delete(sessionId);

      // Si era la seleccionada, seleccionar otra
      let newSelectedSessionId = state.selectedSessionId;
      if (state.selectedSessionId === sessionId) {
        const activeArray = Array.from(activeSessions);
        newSelectedSessionId = activeArray[0] || null;
      }

      return { activeSessions, selectedSessionId: newSelectedSessionId };
    }),

  setSelected: (sessionId) =>
    set(() => ({
      selectedSessionId: sessionId,
    })),

  getActiveSessions: () => {
    const state = get();
    return Array.from(state.activeSessions)
      .map((id) => state.sessions[id])
      .filter(Boolean);
  },
}));
