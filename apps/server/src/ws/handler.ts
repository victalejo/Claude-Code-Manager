import type { ServerWebSocket } from 'bun';
import { sessionManager } from '../services/session-manager';
import { db } from '../db';
import { messages } from '../db/schema';
import type { ClientEvents, ServerEvents } from '@claude-manager/shared';

type WSData = {
  subscribedSessions: Set<string>;
};

export function handleWebSocket(ws: ServerWebSocket<WSData>, message: string) {
  try {
    const data = JSON.parse(message);
    const { type, payload } = data;

    switch (type) {
      case 'session:subscribe':
        handleSubscribe(ws, payload.sessionId);
        break;

      case 'session:unsubscribe':
        handleUnsubscribe(ws, payload.sessionId);
        break;

      case 'session:send':
        handleSendMessage(ws, payload.sessionId, payload.message);
        break;

      case 'session:interrupt':
        handleInterrupt(ws, payload.sessionId);
        break;

      case 'session:switchMode':
        handleSwitchMode(ws, payload.sessionId, payload.mode);
        break;

      case 'plan:approve':
        handlePlanApprove(ws, payload.sessionId, payload.planId);
        break;

      case 'plan:reject':
        handlePlanReject(ws, payload.sessionId, payload.planId);
        break;

      default:
        console.warn('Unknown message type:', type);
    }
  } catch (error) {
    console.error('WebSocket message error:', error);
    ws.send(
      JSON.stringify({
        type: 'error',
        payload: { error: 'Invalid message format' },
      })
    );
  }
}

function handleSubscribe(ws: ServerWebSocket<WSData>, sessionId: string) {
  if (!ws.data.subscribedSessions) {
    ws.data.subscribedSessions = new Set();
  }

  ws.data.subscribedSessions.add(sessionId);

  const session = sessionManager.get(sessionId);
  if (!session) {
    ws.send(
      JSON.stringify({
        type: 'session:error',
        payload: {
          sessionId,
          error: 'Session not found',
        },
      })
    );
    return;
  }

  // Configurar listeners para esta sesión
  const outputHandler = (data: any) => {
    ws.send(
      JSON.stringify({
        type: 'session:output',
        payload: {
          sessionId,
          ...data,
        },
      })
    );

    // Guardar en DB
    db.insert(messages)
      .values({
        sessionId,
        type: data.type,
        content: JSON.stringify(data.content),
        createdAt: new Date(),
      })
      .catch((err) => console.error('Error saving message:', err));
  };

  const statusHandler = (status: string) => {
    ws.send(
      JSON.stringify({
        type: 'session:status',
        payload: {
          sessionId,
          status,
        },
      })
    );
  };

  const resultHandler = (data: any) => {
    ws.send(
      JSON.stringify({
        type: 'session:cost',
        payload: {
          sessionId,
          costUsd: data.costUsd || 0,
          tokens: data.tokens || 0,
        },
      })
    );
  };

  const errorHandler = (data: any) => {
    ws.send(
      JSON.stringify({
        type: 'session:error',
        payload: {
          sessionId,
          error: data.error,
        },
      })
    );
  };

  session.on('output', outputHandler);
  session.on('status', statusHandler);
  session.on('result', resultHandler);
  session.on('error', errorHandler);

  // Enviar estado actual
  ws.send(
    JSON.stringify({
      type: 'session:status',
      payload: {
        sessionId,
        status: session.status,
      },
    })
  );
}

function handleUnsubscribe(ws: ServerWebSocket<WSData>, sessionId: string) {
  ws.data.subscribedSessions?.delete(sessionId);

  const session = sessionManager.get(sessionId);
  if (session) {
    // Remover todos los listeners
    session.removeAllListeners('output');
    session.removeAllListeners('status');
    session.removeAllListeners('result');
    session.removeAllListeners('error');
  }
}

async function handleSendMessage(
  ws: ServerWebSocket<WSData>,
  sessionId: string,
  message: string
) {
  const session = sessionManager.get(sessionId);
  if (!session) {
    ws.send(
      JSON.stringify({
        type: 'session:error',
        payload: {
          sessionId,
          error: 'Session not found',
        },
      })
    );
    return;
  }

  try {
    await session.sendMessage(message);
  } catch (error: any) {
    ws.send(
      JSON.stringify({
        type: 'session:error',
        payload: {
          sessionId,
          error: error.message,
        },
      })
    );
  }
}

function handleInterrupt(ws: ServerWebSocket<WSData>, sessionId: string) {
  const session = sessionManager.get(sessionId);
  if (!session) {
    ws.send(
      JSON.stringify({
        type: 'session:error',
        payload: {
          sessionId,
          error: 'Session not found',
        },
      })
    );
    return;
  }

  session.interrupt();
}

function handleSwitchMode(
  ws: ServerWebSocket<WSData>,
  sessionId: string,
  mode: 'plan' | 'acceptEdits'
) {
  const session = sessionManager.get(sessionId);
  if (!session) {
    ws.send(
      JSON.stringify({
        type: 'session:error',
        payload: {
          sessionId,
          error: 'Session not found',
        },
      })
    );
    return;
  }

  session.switchMode(mode);
}

function handlePlanApprove(
  ws: ServerWebSocket<WSData>,
  sessionId: string,
  planId: number
) {
  // TODO: Implementar aprobación de planes
  console.log('Plan approved:', sessionId, planId);
}

function handlePlanReject(
  ws: ServerWebSocket<WSData>,
  sessionId: string,
  planId: number
) {
  // TODO: Implementar rechazo de planes
  console.log('Plan rejected:', sessionId, planId);
}

export function handleWebSocketClose(ws: ServerWebSocket<WSData>) {
  // Limpiar suscripciones
  if (ws.data.subscribedSessions) {
    for (const sessionId of ws.data.subscribedSessions) {
      const session = sessionManager.get(sessionId);
      if (session) {
        session.removeAllListeners('output');
        session.removeAllListeners('status');
        session.removeAllListeners('result');
        session.removeAllListeners('error');
      }
    }
    ws.data.subscribedSessions.clear();
  }
}
