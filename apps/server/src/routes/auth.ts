import { Hono } from 'hono';
import { setCookie, deleteCookie, getCookie } from 'hono/cookie';
import { authService } from '../services/auth-service';
import type { AuthUser } from '../middleware/auth';

const auth = new Hono<{ Variables: { user: AuthUser } }>();

// POST /api/auth/login - Iniciar sesión (paso 1)
auth.post('/login', async (c) => {
  const { username, password } = await c.req.json();

  if (!username || !password) {
    return c.json({ success: false, error: 'Usuario y contraseña requeridos' }, 400);
  }

  const result = await authService.login(username, password);

  if (!result.success) {
    return c.json(result, 401);
  }

  // Si tiene 2FA habilitado, retornar que necesita verificación
  if (result.requiresTotp) {
    return c.json({
      success: true,
      requiresTotp: true,
      userId: result.userId,
    });
  }

  // Si no tiene 2FA, debería tenerlo (flujo de setup incompleto)
  return c.json({
    success: false,
    error: 'Configuración 2FA requerida',
    needsSetup: true,
  }, 403);
});

// POST /api/auth/verify-2fa - Verificar código 2FA (paso 2)
auth.post('/verify-2fa', async (c) => {
  const { userId, token } = await c.req.json();

  if (!userId || !token) {
    return c.json({ success: false, error: 'UserId y código requeridos' }, 400);
  }

  const result = await authService.verifyTotp(userId, token);

  if (!result.success) {
    return c.json(result, 401);
  }

  // Establecer cookies httpOnly
  const cookieOptions = {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'Strict' as const,
    path: '/',
  };

  setCookie(c, 'access_token', result.accessToken!, {
    ...cookieOptions,
    maxAge: 15 * 60, // 15 minutos
  });

  setCookie(c, 'refresh_token', result.refreshToken!, {
    ...cookieOptions,
    maxAge: 7 * 24 * 60 * 60, // 7 días
  });

  return c.json({ success: true });
});

// POST /api/auth/refresh - Renovar tokens
auth.post('/refresh', async (c) => {
  const refreshToken = getCookie(c, 'refresh_token');

  if (!refreshToken) {
    return c.json({ success: false, error: 'No hay token de refresco' }, 401);
  }

  const result = await authService.refreshTokens(refreshToken);

  if (!result.success) {
    // Limpiar cookies si el refresh token es inválido
    deleteCookie(c, 'access_token');
    deleteCookie(c, 'refresh_token');
    return c.json(result, 401);
  }

  const cookieOptions = {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'Strict' as const,
    path: '/',
  };

  setCookie(c, 'access_token', result.accessToken!, {
    ...cookieOptions,
    maxAge: 15 * 60,
  });

  setCookie(c, 'refresh_token', result.refreshToken!, {
    ...cookieOptions,
    maxAge: 7 * 24 * 60 * 60,
  });

  return c.json({ success: true });
});

// POST /api/auth/logout - Cerrar sesión
auth.post('/logout', async (c) => {
  deleteCookie(c, 'access_token', { path: '/' });
  deleteCookie(c, 'refresh_token', { path: '/' });
  return c.json({ success: true });
});

// GET /api/auth/me - Obtener usuario actual (protegido)
auth.get('/me', async (c) => {
  const user = c.get('user');

  if (!user) {
    return c.json({ error: 'No autorizado' }, 401);
  }

  return c.json({
    id: user.userId,
    username: user.username,
  });
});

export default auth;
