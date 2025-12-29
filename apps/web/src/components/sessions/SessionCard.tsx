'use client';

import { useState, useRef, useEffect } from 'react';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { PlanViewer } from './PlanViewer';
import { PlanEditor } from './PlanEditor';
import { PlanActions } from './PlanActions';
import { X, Send, Square } from 'lucide-react';
import { cn } from '@/lib/utils';
import { api } from '@/lib/api';
import { useWebSocket } from '@/hooks/useWebSocket';
import { useSessionStore } from '@/stores/sessionStore';
import type { Session, Plan } from '@claude-manager/shared';

interface SessionCardProps {
  session: Session;
  onClose?: () => void;
}

export function SessionCard({ session, onClose }: SessionCardProps) {
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<any[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [editingPlan, setEditingPlan] = useState<Plan | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const terminalRef = useRef<HTMLDivElement>(null);

  const updateSession = useSessionStore((state) => state.updateSession);
  const addMessage = useSessionStore((state) => state.addMessage);
  const addPlan = useSessionStore((state) => state.addPlan);

  // WebSocket connection
  const { isConnected, error, sendMessage, interrupt } = useWebSocket({
    sessionId: session.id,
    onMessage: (data) => {
      // Add message to local state and store
      const newMessage = {
        type: 'assistant',
        content: data.content || data.line || JSON.stringify(data),
        timestamp: new Date(),
      };
      setMessages((prev) => [...prev, newMessage]);
      addMessage(session.id, newMessage);
    },
    onStatusChange: (status) => {
      // Update session status in store
      updateSession(session.id, { status });
    },
    onPlan: (planData) => {
      // Add plan to local state and store
      const newPlan: Plan = {
        id: planData.planId || Date.now(),
        sessionId: session.id,
        content: planData.content,
        status: 'pending',
        createdAt: new Date(),
      };
      setPlans((prev) => [...prev, newPlan]);
      addPlan(session.id, newPlan);
    },
  });

  useEffect(() => {
    // Auto-scroll to bottom
    if (terminalRef.current) {
      terminalRef.current.scrollTop = terminalRef.current.scrollHeight;
    }
  }, [messages]);

  useEffect(() => {
    // Cargar planes existentes
    const loadPlans = async () => {
      try {
        const response = await api.getSessionPlans(session.id);
        if (response.success) {
          setPlans(response.data.plans);
        }
      } catch (error) {
        console.error('Error loading plans:', error);
      }
    };

    loadPlans();
  }, [session.id]);

  const handleSend = () => {
    if (!input.trim()) return;

    // Add user message to UI immediately
    const userMessage = {
      type: 'user',
      content: input,
      timestamp: new Date(),
    };
    setMessages((prev) => [...prev, userMessage]);
    addMessage(session.id, userMessage);

    // Send via WebSocket
    sendMessage(input);
    setInput('');
  };

  const handleInterrupt = () => {
    // Send interrupt via WebSocket
    interrupt();
  };

  const handleApprovePlan = async (plan: Plan) => {
    setIsProcessing(true);
    try {
      await api.approvePlan(plan.id);
      // Actualizar estado del plan localmente
      setPlans((prev) =>
        prev.map((p) =>
          p.id === plan.id
            ? { ...p, status: 'approved' as const, approvedAt: new Date() }
            : p
        )
      );
    } catch (error) {
      console.error('Error approving plan:', error);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleRejectPlan = async (plan: Plan) => {
    setIsProcessing(true);
    try {
      await api.rejectPlan(plan.id);
      // Actualizar estado del plan localmente
      setPlans((prev) =>
        prev.map((p) => (p.id === plan.id ? { ...p, status: 'rejected' as const } : p))
      );
    } catch (error) {
      console.error('Error rejecting plan:', error);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleEditPlan = (plan: Plan) => {
    setEditingPlan(plan);
  };

  const handleSavePlan = async (content: string) => {
    if (!editingPlan) return;

    try {
      await api.updatePlan(editingPlan.id, content);
      // Actualizar plan localmente
      setPlans((prev) =>
        prev.map((p) => (p.id === editingPlan.id ? { ...p, content } : p))
      );
      setEditingPlan(null);
    } catch (error) {
      console.error('Error saving plan:', error);
    }
  };

  const handleCancelEdit = () => {
    setEditingPlan(null);
  };

  // Obtener el plan más reciente pendiente
  const currentPlan = plans.find((p) => p.status === 'pending');

  return (
    <div className="flex h-[600px] flex-col rounded-lg border border-border bg-card">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <div className="flex items-center gap-2">
          <StatusBadge status={session.status} />
          <div>
            <h3 className="font-medium">
              {session.name || session.id.slice(0, 8)}
            </h3>
            <p className="text-xs text-muted-foreground">
              {session.permissionMode}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* WebSocket Connection Status */}
          <div
            className={cn(
              'h-2 w-2 rounded-full',
              isConnected ? 'bg-green-500' : 'bg-red-500'
            )}
            title={isConnected ? 'WebSocket Connected' : 'WebSocket Disconnected'}
          />
          {error && (
            <span className="text-xs text-destructive" title={error.message}>
              Connection Error
            </span>
          )}
          <button
            onClick={handleInterrupt}
            className="rounded-md p-1.5 hover:bg-accent"
            title="Interrumpir"
          >
            <Square className="h-4 w-4" />
          </button>
          {onClose && (
            <button
              onClick={onClose}
              className="rounded-md p-1.5 hover:bg-accent"
              title="Cerrar"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Terminal */}
      <div
        ref={terminalRef}
        className="flex-1 overflow-auto bg-black p-4 font-mono text-sm text-green-400"
      >
        {messages.length === 0 ? (
          <div className="flex h-full items-center justify-center text-gray-500">
            Envía un mensaje para empezar...
          </div>
        ) : (
          <div className="space-y-2">
            {messages.map((msg, i) => (
              <div key={i}>
                <span className="text-gray-400">
                  [{msg.timestamp.toLocaleTimeString()}]
                </span>{' '}
                <span
                  className={cn(
                    msg.type === 'user' ? 'text-blue-400' : 'text-green-400'
                  )}
                >
                  {msg.type === 'user' ? '>' : '<'}
                </span>{' '}
                {msg.content}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Plan Section */}
      {(currentPlan || editingPlan) && (
        <div className="border-t border-border p-4">
          {editingPlan ? (
            <PlanEditor
              plan={editingPlan}
              onSave={handleSavePlan}
              onCancel={handleCancelEdit}
            />
          ) : currentPlan ? (
            <>
              <PlanViewer plan={currentPlan} />
              <PlanActions
                plan={currentPlan}
                onApprove={() => handleApprovePlan(currentPlan)}
                onReject={() => handleRejectPlan(currentPlan)}
                onEdit={() => handleEditPlan(currentPlan)}
                isProcessing={isProcessing}
              />
            </>
          ) : null}
        </div>
      )}

      {/* Input */}
      <div className="border-t border-border p-4">
        <div className="flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
            placeholder="Escribe un mensaje..."
            className="flex-1 rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            disabled={session.status !== 'running' && session.status !== 'idle'}
          />
          <button
            onClick={handleSend}
            disabled={!input.trim()}
            className="rounded-md bg-primary px-4 py-2 text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
