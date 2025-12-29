import { useEffect, useRef, useState, useCallback } from 'react';
import type { Session, Plan } from '@claude-manager/shared';

const WS_URL = process.env.NEXT_PUBLIC_WS_URL || 'ws://localhost:3001';

interface WebSocketMessage {
  type: string;
  payload: any;
}

interface UseWebSocketOptions {
  sessionId?: string;
  onMessage?: (message: any) => void;
  onStatusChange?: (status: Session['status']) => void;
  onPlan?: (plan: any) => void;
}

export function useWebSocket({
  sessionId,
  onMessage,
  onStatusChange,
  onPlan,
}: UseWebSocketOptions = {}) {
  const [isConnected, setIsConnected] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout>();
  const reconnectAttempts = useRef(0);

  const connect = useCallback(() => {
    try {
      const ws = new WebSocket(WS_URL);
      wsRef.current = ws;

      ws.onopen = () => {
        console.log('WebSocket connected');
        setIsConnected(true);
        setError(null);
        reconnectAttempts.current = 0;

        // Subscribe to session if provided
        if (sessionId) {
          ws.send(
            JSON.stringify({
              type: 'session:subscribe',
              payload: { sessionId },
            })
          );
        }
      };

      ws.onmessage = (event) => {
        try {
          const message: WebSocketMessage = JSON.parse(event.data);

          switch (message.type) {
            case 'session:output':
              onMessage?.(message.payload);
              break;

            case 'session:status':
              onStatusChange?.(message.payload.status);
              break;

            case 'session:plan':
              onPlan?.(message.payload);
              break;

            case 'session:error':
              console.error('Session error:', message.payload);
              setError(new Error(message.payload.error));
              break;

            default:
              console.log('WebSocket message:', message);
          }
        } catch (err) {
          console.error('Error parsing WebSocket message:', err);
        }
      };

      ws.onerror = (event) => {
        console.error('WebSocket error:', event);
        setError(new Error('WebSocket connection error'));
      };

      ws.onclose = () => {
        console.log('WebSocket disconnected');
        setIsConnected(false);
        wsRef.current = null;

        // Reconnect with exponential backoff
        if (reconnectAttempts.current < 5) {
          const delay = Math.min(1000 * Math.pow(2, reconnectAttempts.current), 30000);
          console.log(`Reconnecting in ${delay}ms...`);
          reconnectTimeoutRef.current = setTimeout(() => {
            reconnectAttempts.current++;
            connect();
          }, delay);
        }
      };
    } catch (err) {
      console.error('Error creating WebSocket:', err);
      setError(err as Error);
    }
  }, [sessionId, onMessage, onStatusChange, onPlan]);

  useEffect(() => {
    connect();

    return () => {
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
      if (wsRef.current) {
        // Unsubscribe from session if subscribed
        if (sessionId) {
          try {
            wsRef.current.send(
              JSON.stringify({
                type: 'session:unsubscribe',
                payload: { sessionId },
              })
            );
          } catch (err) {
            // Ignore errors on cleanup
          }
        }
        wsRef.current.close();
      }
    };
  }, [connect, sessionId]);

  const send = useCallback((type: string, payload: any) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type, payload }));
    } else {
      console.error('WebSocket is not connected');
    }
  }, []);

  const subscribe = useCallback((sid: string) => {
    send('session:subscribe', { sessionId: sid });
  }, [send]);

  const unsubscribe = useCallback((sid: string) => {
    send('session:unsubscribe', { sessionId: sid });
  }, [send]);

  const sendMessage = useCallback((message: string) => {
    if (!sessionId) {
      console.error('No session ID provided');
      return;
    }
    send('session:send', { sessionId, message });
  }, [sessionId, send]);

  const interrupt = useCallback(() => {
    if (!sessionId) {
      console.error('No session ID provided');
      return;
    }
    send('session:interrupt', { sessionId });
  }, [sessionId, send]);

  const switchMode = useCallback((mode: 'plan' | 'acceptEdits') => {
    if (!sessionId) {
      console.error('No session ID provided');
      return;
    }
    send('session:switchMode', { sessionId, mode });
  }, [sessionId, send]);

  return {
    isConnected,
    error,
    subscribe,
    unsubscribe,
    sendMessage,
    interrupt,
    switchMode,
  };
}
