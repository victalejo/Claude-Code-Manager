import type { ServerWebSocket } from 'bun';
import { eq } from 'drizzle-orm';
import { sessionManager } from '../services/session-manager';
import { db } from '../db';
import { plans } from '../db/schema';
import type { PermissionMode } from '@claude-manager/shared';

// Per-subscription listener refs so we can detach exactly the handlers we
// installed without nuking SessionManager's persistent listeners (the ones
// that keep the DB up-to-date even when no client is connected).
type ClaudeSessionInstance = ReturnType<typeof sessionManager.get>;
type SessionListeners = {
  output: (...args: any[]) => void;
  status: (...args: any[]) => void;
  result: (...args: any[]) => void;
  error: (...args: any[]) => void;
  planSaved: (...args: any[]) => void;
};

type WSData = {
  subscribedSessions: Set<string>;
  listeners: Map<string, SessionListeners>;
};

function ensureWsState(ws: ServerWebSocket<WSData>) {
  if (!ws.data.subscribedSessions) ws.data.subscribedSessions = new Set();
  if (!ws.data.listeners) ws.data.listeners = new Map();
}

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
      case 'session:toolResult':
        handleToolResult(ws, payload.sessionId, payload.toolUseId, payload.content);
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
    ws.send(JSON.stringify({ type: 'error', payload: { error: 'Invalid message format' } }));
  }
}

function handleSubscribe(ws: ServerWebSocket<WSData>, sessionId: string) {
  ensureWsState(ws);
  ws.data.subscribedSessions.add(sessionId);

  const session = sessionManager.get(sessionId);
  if (!session) {
    ws.send(JSON.stringify({
      type: 'session:error',
      payload: { sessionId, error: 'Session not found' },
    }));
    return;
  }

  // If we already had listeners for this session on this socket, detach them
  // first so we don't double-up after a re-subscribe.
  detachListeners(ws, sessionId);

  const output = (data: any) => {
    ws.send(JSON.stringify({
      type: 'session:output',
      payload: { sessionId, ...data },
    }));
  };

  const status = (s: string) => {
    ws.send(JSON.stringify({
      type: 'session:status',
      payload: { sessionId, status: s },
    }));
  };

  const result = (data: any) => {
    ws.send(JSON.stringify({
      type: 'session:cost',
      payload: { sessionId, costUsd: data.costUsd || 0, tokens: data.tokens || 0 },
    }));
  };

  const errorL = (data: any) => {
    ws.send(JSON.stringify({
      type: 'session:error',
      payload: { sessionId, error: data.error },
    }));
  };

  // SessionManager has already persisted the plan and re-emits 'plan-saved'
  // with the assigned planId, so the WS just relays it to the client.
  const planSaved = (data: any) => {
    ws.send(JSON.stringify({
      type: 'session:plan',
      payload: { sessionId, planId: data.planId, content: data.content },
    }));
  };

  session.on('output', output);
  session.on('status', status);
  session.on('result', result);
  session.on('error', errorL);
  session.on('plan-saved', planSaved);

  ws.data.listeners.set(sessionId, { output, status, result, error: errorL, planSaved });

  // Send current status snapshot.
  ws.send(JSON.stringify({
    type: 'session:status',
    payload: { sessionId, status: session.status },
  }));
}

function detachListeners(ws: ServerWebSocket<WSData>, sessionId: string) {
  const session = sessionManager.get(sessionId);
  const refs = ws.data.listeners?.get(sessionId);
  if (!session || !refs) return;
  session.off('output', refs.output);
  session.off('status', refs.status);
  session.off('result', refs.result);
  session.off('error', refs.error);
  session.off('plan-saved', refs.planSaved);
  ws.data.listeners.delete(sessionId);
}

function handleUnsubscribe(ws: ServerWebSocket<WSData>, sessionId: string) {
  ensureWsState(ws);
  ws.data.subscribedSessions.delete(sessionId);
  detachListeners(ws, sessionId);
}

async function handleSendMessage(
  ws: ServerWebSocket<WSData>,
  sessionId: string,
  message: string
) {
  const session = sessionManager.get(sessionId);
  if (!session) {
    ws.send(JSON.stringify({
      type: 'session:error',
      payload: { sessionId, error: 'Session not found' },
    }));
    return;
  }

  try {
    await session.sendMessage(message);
  } catch (error: any) {
    ws.send(JSON.stringify({
      type: 'session:error',
      payload: { sessionId, error: error.message },
    }));
  }
}

async function handleToolResult(
  ws: ServerWebSocket<WSData>,
  sessionId: string,
  toolUseId: string,
  content: string,
) {
  const session = sessionManager.get(sessionId);
  if (!session) {
    ws.send(JSON.stringify({
      type: 'session:error',
      payload: { sessionId, error: 'Session not found' },
    }));
    return;
  }
  try {
    await session.sendToolResult(toolUseId, content);
  } catch (error: any) {
    ws.send(JSON.stringify({
      type: 'session:error',
      payload: { sessionId, error: error.message },
    }));
  }
}

function handleInterrupt(ws: ServerWebSocket<WSData>, sessionId: string) {
  const session = sessionManager.get(sessionId);
  if (!session) {
    ws.send(JSON.stringify({
      type: 'session:error',
      payload: { sessionId, error: 'Session not found' },
    }));
    return;
  }
  session.interrupt();
}

function handleSwitchMode(
  ws: ServerWebSocket<WSData>,
  sessionId: string,
  mode: PermissionMode
) {
  const session = sessionManager.get(sessionId);
  if (!session) {
    ws.send(JSON.stringify({
      type: 'session:error',
      payload: { sessionId, error: 'Session not found' },
    }));
    return;
  }
  session.switchMode(mode);
}

async function handlePlanApprove(
  ws: ServerWebSocket<WSData>,
  sessionId: string,
  planId: number
) {
  try {
    await db
      .update(plans)
      .set({ status: 'approved', approvedAt: new Date() })
      .where(eq(plans.id, planId));

    ws.send(JSON.stringify({
      type: 'plan:approved',
      payload: { sessionId, planId },
    }));

    const session = sessionManager.get(sessionId);
    if (session) {
      await session.sendMessage('Continue with the plan.');
    }
  } catch (error) {
    console.error('Error approving plan:', error);
    ws.send(JSON.stringify({
      type: 'session:error',
      payload: { sessionId, error: 'Failed to approve plan' },
    }));
  }
}

async function handlePlanReject(
  ws: ServerWebSocket<WSData>,
  sessionId: string,
  planId: number
) {
  try {
    await db
      .update(plans)
      .set({ status: 'rejected' })
      .where(eq(plans.id, planId));

    ws.send(JSON.stringify({
      type: 'plan:rejected',
      payload: { sessionId, planId },
    }));

    const session = sessionManager.get(sessionId);
    if (session) {
      await session.sendMessage('Plan rejected. Please revise and create a new plan.');
    }
  } catch (error) {
    console.error('Error rejecting plan:', error);
    ws.send(JSON.stringify({
      type: 'session:error',
      payload: { sessionId, error: 'Failed to reject plan' },
    }));
  }
}

export function handleWebSocketClose(ws: ServerWebSocket<WSData>) {
  if (!ws.data.subscribedSessions) return;
  for (const sessionId of ws.data.subscribedSessions) {
    detachListeners(ws, sessionId);
  }
  ws.data.subscribedSessions.clear();
}
