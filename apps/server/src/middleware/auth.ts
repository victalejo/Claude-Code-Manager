import { Context, Next } from 'hono';
import { getCookie } from 'hono/cookie';
import { verifyJwt } from '../utils/jwt';

export interface AuthUser {
  userId: string;
  username: string;
}

declare module 'hono' {
  interface ContextVariableMap {
    user: AuthUser;
  }
}

export async function authMiddleware(c: Context, next: Next) {
  const accessToken = getCookie(c, 'access_token');

  if (!accessToken) {
    return c.json({ error: 'No autorizado' }, 401);
  }

  const payload = await verifyJwt(accessToken);

  if (!payload || payload.type !== 'access') {
    return c.json({ error: 'Token inválido o expirado' }, 401);
  }

  c.set('user', {
    userId: payload.userId,
    username: payload.username,
  });

  await next();
}
