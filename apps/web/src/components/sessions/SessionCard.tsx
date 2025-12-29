'use client';

import { useState, useRef, useEffect } from 'react';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { X, Send, Square } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Session } from '@claude-manager/shared';

interface SessionCardProps {
  session: Session;
  onClose?: () => void;
}

export function SessionCard({ session, onClose }: SessionCardProps) {
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<any[]>([]);
  const terminalRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Auto-scroll to bottom
    if (terminalRef.current) {
      terminalRef.current.scrollTop = terminalRef.current.scrollHeight;
    }
  }, [messages]);

  const handleSend = () => {
    if (!input.trim()) return;

    // TODO: Send via WebSocket
    setMessages((prev) => [
      ...prev,
      { type: 'user', content: input, timestamp: new Date() },
    ]);

    setInput('');
  };

  const handleInterrupt = () => {
    // TODO: Send interrupt via WebSocket
    console.log('Interrupt session', session.id);
  };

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
          <button
            onClick={handleInterrupt}
            className="rounded-md p-1.5 hover:bg-accent"
            title="Interrumpir"
          >
            <Square className="h-4 w-4" />
          </button>
          <button
            onClick={onClose}
            className="rounded-md p-1.5 hover:bg-accent"
            title="Cerrar"
          >
            <X className="h-4 w-4" />
          </button>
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
