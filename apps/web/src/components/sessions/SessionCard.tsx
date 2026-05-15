'use client';

import { useState, useRef, useEffect, useMemo } from 'react';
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

// ----- Display model -----------------------------------------------------

type AskOption = { label: string; description?: string };
type AskQuestion = {
  question: string;
  header?: string;
  multiSelect?: boolean;
  options: AskOption[];
};

type DisplayItem =
  | {
      kind: 'text';
      role: 'user' | 'assistant';
      text: string;
      timestamp: Date;
    }
  | {
      kind: 'ask';
      toolUseId: string;
      questions: AskQuestion[];
      timestamp: Date;
    };

/**
 * Parse a wire event from the session-manager into 0+ displayable items.
 * Special-cases AskUserQuestion tool_use blocks so the UI can render them as
 * interactive prompts instead of dumping the JSON as text.
 */
function parseWireEvent(data: any, timestamp: Date): DisplayItem[] {
  if (!data) return [];

  // Plain string content (text events emitted by tools, etc.)
  if (typeof data.content === 'string') {
    return [{ kind: 'text', role: 'assistant', text: data.content, timestamp }];
  }

  const c = data.content;

  // Assistant messages have content[] with mixed text/tool_use blocks.
  if (c && Array.isArray(c.content)) {
    const items: DisplayItem[] = [];
    for (const block of c.content) {
      if (block?.type === 'text' && block.text) {
        items.push({ kind: 'text', role: 'assistant', text: block.text, timestamp });
      } else if (block?.type === 'tool_use') {
        if (block.name === 'AskUserQuestion' && Array.isArray(block.input?.questions)) {
          items.push({
            kind: 'ask',
            toolUseId: block.id,
            questions: block.input.questions as AskQuestion[],
            timestamp,
          });
        } else {
          const argsPreview = block.input ? JSON.stringify(block.input).slice(0, 120) : '';
          items.push({
            kind: 'text',
            role: 'assistant',
            text: `[tool: ${block.name}${argsPreview ? ` ${argsPreview}` : ''}]`,
            timestamp,
          });
        }
      }
    }
    return items;
  }

  // User messages: surface tool_results so we can mark prompts as answered.
  if (data.type === 'user' && c && Array.isArray(c.content)) {
    return c.content
      .filter((b: any) => b?.type === 'tool_result')
      .map((b: any) => ({
        kind: 'text' as const,
        role: 'user' as const,
        text: typeof b.content === 'string' ? b.content : JSON.stringify(b.content),
        timestamp,
      }));
  }

  return [];
}

/** Look through messages to determine which AskUserQuestion ids already got a tool_result reply. */
function answeredIdsFromHistory(rows: Array<{ type: string; content: any }>): Set<string> {
  const answered = new Set<string>();
  for (const row of rows) {
    let content = row.content;
    if (typeof content === 'string') {
      try { content = JSON.parse(content); } catch { continue; }
    }
    // Check both shapes: nested under content.content[] (assistant) or top-level user message.
    const blocks = Array.isArray(content?.content) ? content.content : [];
    for (const b of blocks) {
      if (b?.type === 'tool_result' && b.tool_use_id) {
        answered.add(b.tool_use_id);
      }
    }
  }
  return answered;
}

// ----- Component ---------------------------------------------------------

export function SessionCard({ session, onClose }: SessionCardProps) {
  const [input, setInput] = useState('');
  const [items, setItems] = useState<DisplayItem[]>([]);
  const [answered, setAnswered] = useState<Set<string>>(new Set());
  const [plans, setPlans] = useState<Plan[]>([]);
  const [editingPlan, setEditingPlan] = useState<Plan | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const terminalRef = useRef<HTMLDivElement>(null);

  const updateSession = useSessionStore((state) => state.updateSession);
  const addPlan = useSessionStore((state) => state.addPlan);

  const { isConnected, error, sendMessage, sendToolResult, interrupt } = useWebSocket({
    sessionId: session.id,
    onMessage: (data) => {
      const newItems = parseWireEvent(data, new Date());
      if (newItems.length === 0) return;
      setItems((prev) => [...prev, ...newItems]);
      // If a tool_result block came through, mark its prompt answered.
      const blocks = Array.isArray(data?.content?.content) ? data.content.content : [];
      for (const b of blocks) {
        if (b?.type === 'tool_result' && b.tool_use_id) {
          setAnswered((prev) => new Set(prev).add(b.tool_use_id));
        }
      }
    },
    onStatusChange: (status) => updateSession(session.id, { status }),
    onPlan: (planData) => {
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
    if (terminalRef.current) {
      terminalRef.current.scrollTop = terminalRef.current.scrollHeight;
    }
  }, [items]);

  useEffect(() => {
    const loadPlans = async () => {
      try {
        const response = await api.getSessionPlans(session.id);
        if (response.success) setPlans(response.data.plans);
      } catch (e) {
        console.error('Error loading plans:', e);
      }
    };

    const loadMessages = async () => {
      try {
        const response = await api.getSessionMessages(session.id, { limit: 500 });
        if (!response.success) return;
        const rows = response.data.messages || [];
        const restored: DisplayItem[] = [];
        for (const row of rows) {
          let content: any = row.content;
          if (typeof content === 'string') {
            try { content = JSON.parse(content); } catch { /* keep */ }
          }
          const wire = { type: row.type, content };
          const ts = row.createdAt ? new Date(row.createdAt) : new Date();
          restored.push(...parseWireEvent(wire, ts));
        }
        setItems(restored);
        setAnswered(answeredIdsFromHistory(rows));
      } catch (e) {
        console.error('Error loading messages:', e);
      }
    };

    loadPlans();
    loadMessages();
  }, [session.id]);

  const handleSend = () => {
    if (!input.trim()) return;
    setItems((prev) => [
      ...prev,
      { kind: 'text', role: 'user', text: input, timestamp: new Date() },
    ]);
    sendMessage(input);
    setInput('');
  };

  const handleAnswer = (toolUseId: string, answer: string) => {
    sendToolResult(toolUseId, answer);
    setAnswered((prev) => new Set(prev).add(toolUseId));
    // Echo the user's choice in the timeline so the conversation reads naturally.
    setItems((prev) => [
      ...prev,
      { kind: 'text', role: 'user', text: answer, timestamp: new Date() },
    ]);
  };

  const handleInterrupt = () => interrupt();

  const handleApprovePlan = async (plan: Plan) => {
    setIsProcessing(true);
    try {
      await api.approvePlan(plan.id);
      setPlans((prev) =>
        prev.map((p) =>
          p.id === plan.id ? { ...p, status: 'approved' as const, approvedAt: new Date() } : p
        )
      );
    } catch (e) {
      console.error('Error approving plan:', e);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleRejectPlan = async (plan: Plan) => {
    setIsProcessing(true);
    try {
      await api.rejectPlan(plan.id);
      setPlans((prev) =>
        prev.map((p) => (p.id === plan.id ? { ...p, status: 'rejected' as const } : p))
      );
    } catch (e) {
      console.error('Error rejecting plan:', e);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleEditPlan = (plan: Plan) => setEditingPlan(plan);

  const handleSavePlan = async (content: string) => {
    if (!editingPlan) return;
    try {
      await api.updatePlan(editingPlan.id, content);
      setPlans((prev) => prev.map((p) => (p.id === editingPlan.id ? { ...p, content } : p)));
      setEditingPlan(null);
    } catch (e) {
      console.error('Error saving plan:', e);
    }
  };

  const handleCancelEdit = () => setEditingPlan(null);

  const currentPlan = useMemo(() => plans.find((p) => p.status === 'pending'), [plans]);

  return (
    <div className="flex h-[600px] flex-col rounded-lg border border-border bg-card">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <div className="flex items-center gap-2">
          <StatusBadge status={session.status} />
          <div>
            <h3 className="font-medium">{session.name || session.id.slice(0, 8)}</h3>
            <p className="text-xs text-muted-foreground">{session.permissionMode}</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div
            className={cn('h-2 w-2 rounded-full', isConnected ? 'bg-green-500' : 'bg-red-500')}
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
            <button onClick={onClose} className="rounded-md p-1.5 hover:bg-accent" title="Cerrar">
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
        {items.length === 0 ? (
          <div className="flex h-full items-center justify-center text-gray-500">
            Envía un mensaje para empezar...
          </div>
        ) : (
          <div className="space-y-2">
            {items.map((it, i) => {
              if (it.kind === 'text') {
                return (
                  <div key={i}>
                    <span className="text-gray-400">[{it.timestamp.toLocaleTimeString()}]</span>{' '}
                    <span className={it.role === 'user' ? 'text-blue-400' : 'text-green-400'}>
                      {it.role === 'user' ? '>' : '<'}
                    </span>{' '}
                    {it.text}
                  </div>
                );
              }
              // ask kind
              const isAnswered = answered.has(it.toolUseId);
              return (
                <AskPrompt
                  key={i}
                  toolUseId={it.toolUseId}
                  questions={it.questions}
                  timestamp={it.timestamp}
                  answered={isAnswered}
                  onAnswer={handleAnswer}
                />
              );
            })}
          </div>
        )}
      </div>

      {/* Plan Section */}
      {(currentPlan || editingPlan) && (
        <div className="border-t border-border p-4">
          {editingPlan ? (
            <PlanEditor plan={editingPlan} onSave={handleSavePlan} onCancel={handleCancelEdit} />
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

// ----- AskPrompt subcomponent -------------------------------------------

function AskPrompt({
  toolUseId,
  questions,
  timestamp,
  answered,
  onAnswer,
}: {
  toolUseId: string;
  questions: AskQuestion[];
  timestamp: Date;
  answered: boolean;
  onAnswer: (toolUseId: string, answer: string) => void;
}) {
  // Per-question selection state (multi-select supported).
  const [selections, setSelections] = useState<Record<number, string[]>>({});
  const [otherText, setOtherText] = useState<Record<number, string>>({});

  const toggle = (qIdx: number, label: string, multi: boolean) => {
    setSelections((prev) => {
      const cur = prev[qIdx] ?? [];
      if (!multi) return { ...prev, [qIdx]: [label] };
      return cur.includes(label)
        ? { ...prev, [qIdx]: cur.filter((l) => l !== label) }
        : { ...prev, [qIdx]: [...cur, label] };
    });
  };

  const submit = () => {
    // Build the answer payload mirroring AskUserQuestion's expected shape.
    const answers: Record<string, string> = {};
    questions.forEach((q, qIdx) => {
      const picks = selections[qIdx] ?? [];
      const extra = otherText[qIdx]?.trim();
      const labels = [...picks];
      if (extra) labels.push(`Other: ${extra}`);
      answers[q.question] = labels.join(', ');
    });
    onAnswer(toolUseId, JSON.stringify({ answers }));
  };

  if (answered) {
    return (
      <div className="rounded-md border border-border bg-muted/40 p-3 text-xs text-muted-foreground">
        <span className="text-gray-400">[{timestamp.toLocaleTimeString()}]</span> Pregunta respondida.
      </div>
    );
  }

  const allAnswered = questions.every((_, i) => (selections[i]?.length ?? 0) > 0 || (otherText[i]?.trim()?.length ?? 0) > 0);

  return (
    <div className="rounded-lg border border-blue-500/40 bg-blue-950/30 p-3 text-sm font-sans text-foreground">
      <div className="mb-2 text-xs text-blue-300">
        [{timestamp.toLocaleTimeString()}] Claude necesita tu decisión:
      </div>
      <div className="space-y-3">
        {questions.map((q, qIdx) => (
          <div key={qIdx} className="space-y-2">
            <div className="font-medium">
              {q.header && <span className="mr-2 rounded bg-blue-500/20 px-1.5 py-0.5 text-xs text-blue-300">{q.header}</span>}
              {q.question}
            </div>
            <div className="flex flex-wrap gap-2">
              {q.options.map((opt) => {
                const picked = (selections[qIdx] ?? []).includes(opt.label);
                return (
                  <button
                    key={opt.label}
                    onClick={() => toggle(qIdx, opt.label, !!q.multiSelect)}
                    className={cn(
                      'rounded-md border px-3 py-1.5 text-left text-xs transition-colors',
                      picked
                        ? 'border-blue-400 bg-blue-500/30 text-blue-100'
                        : 'border-border bg-background hover:border-blue-400/50'
                    )}
                    title={opt.description}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            <input
              type="text"
              placeholder="Otra (opcional)"
              value={otherText[qIdx] ?? ''}
              onChange={(e) => setOtherText((prev) => ({ ...prev, [qIdx]: e.target.value }))}
              className="w-full rounded-md border border-input bg-background px-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-ring"
            />
          </div>
        ))}
      </div>
      <div className="mt-3 flex justify-end">
        <button
          onClick={submit}
          disabled={!allAnswered}
          className="rounded-md bg-blue-500 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-600 disabled:opacity-50"
        >
          Enviar respuesta
        </button>
      </div>
    </div>
  );
}
