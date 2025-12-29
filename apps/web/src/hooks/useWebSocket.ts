import { useEffect, useRef, useState } from 'react';

const WS_URL = process.env.NEXT_PUBLIC_WS_URL || 'ws://localhost:3001';

export function useWebSocket() {
  const wsRef = useRef<WebSocket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [lastMessage, setLastMessage] = useState<any>(null);

  useEffect(() => {
    const ws = new WebSocket(`${WS_URL}/ws`);

    ws.onopen = () => {
      console.log('WebSocket connected');
      setIsConnected(true);
    };

    ws.onclose = () => {
      console.log('WebSocket disconnected');
      setIsConnected(false);
    };

    ws.onerror = (error) => {
      console.error('WebSocket error:', error);
    };

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        setLastMessage(data);
      } catch (error) {
        console.error('Error parsing WebSocket message:', error);
      }
    };

    wsRef.current = ws;

    return () => {
      ws.close();
    };
  }, []);

  const send = (type: string, payload: any) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type, payload }));
    } else {
      console.error('WebSocket is not connected');
    }
  };

  const subscribe = (sessionId: string) => {
    send('session:subscribe', { sessionId });
  };

  const unsubscribe = (sessionId: string) => {
    send('session:unsubscribe', { sessionId });
  };

  const sendMessage = (sessionId: string, message: string) => {
    send('session:send', { sessionId, message });
  };

  const interrupt = (sessionId: string) => {
    send('session:interrupt', { sessionId });
  };

  const switchMode = (sessionId: string, mode: 'plan' | 'acceptEdits') => {
    send('session:switchMode', { sessionId, mode });
  };

  return {
    isConnected,
    lastMessage,
    subscribe,
    unsubscribe,
    sendMessage,
    interrupt,
    switchMode,
  };
}
