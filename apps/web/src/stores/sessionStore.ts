import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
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

// Only `activeSessions` (the user's open tabs) and `selectedSessionId` survive a
// page reload. `sessions`/`messages`/`plans` are rehydrated from the backend on
// mount: the Sidebar loads project sessions and re-populates `sessions`, while
// the WebSocket subscription replays/streams the message timeline.
export const useSessionStore = create<SessionState>()(
  persist(
    (set, get) => ({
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
          const { [id]: _removed, ...rest } = state.sessions;
          const { [id]: _removedMessages, ...restMessages } = state.messages;
          const { [id]: _removedPlans, ...restPlans } = state.plans;
          const activeSessions = new Set(state.activeSessions);
          activeSessions.delete(id);

          let newSelectedSessionId = state.selectedSessionId;
          if (state.selectedSessionId === id) {
            newSelectedSessionId = Array.from(activeSessions)[0] ?? null;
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
          messages: { ...state.messages, [sessionId]: [] },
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
          const newSelectedSessionId = state.selectedSessionId || sessionId;
          return { activeSessions, selectedSessionId: newSelectedSessionId };
        }),

      setInactive: (sessionId) =>
        set((state) => {
          const activeSessions = new Set(state.activeSessions);
          activeSessions.delete(sessionId);

          let newSelectedSessionId = state.selectedSessionId;
          if (state.selectedSessionId === sessionId) {
            newSelectedSessionId = Array.from(activeSessions)[0] ?? null;
          }
          return { activeSessions, selectedSessionId: newSelectedSessionId };
        }),

      setSelected: (sessionId) =>
        set(() => ({ selectedSessionId: sessionId })),

      getActiveSessions: () => {
        const state = get();
        return Array.from(state.activeSessions)
          .map((id) => state.sessions[id])
          .filter(Boolean);
      },
    }),
    {
      name: 'claude-manager-sessions',
      storage: createJSONStorage(() => localStorage),
      // Only the user's open-tab list and current selection survive reload —
      // session metadata, messages and plans are reloaded from the API.
      partialize: (state) => ({
        activeSessions: Array.from(state.activeSessions),
        selectedSessionId: state.selectedSessionId,
      }) as unknown as SessionState,
      merge: (persisted: any, current) => ({
        ...current,
        activeSessions: new Set(persisted?.activeSessions ?? []),
        selectedSessionId: persisted?.selectedSessionId ?? null,
      }),
    }
  )
);
