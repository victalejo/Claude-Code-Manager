import { Hono } from 'hono';
import { setCookie } from 'hono/cookie';
import { authService } from '../services/auth-service';
import { totpService } from '../services/totp-service';

const setup = new Hono();

// GET /api/setup/status - Verificar si necesita configuración inicial
setup.get('/status', async (c) => {
  const userCount = await authService.getUserCount();
  return c.json({
    needsSetup: userCount === 0,
  });
});

// POST /api/setup/create-user - Crear usuario inicial
setup.post('/create-user', async (c) => {
  // Verificar que no exista ningún usuario
  const userCount = await authService.getUserCount();
  if (userCount > 0) {
    return c.json({
      success: false,
      error: 'Ya existe un usuario configurado'
    }, 403);
  }

  const { username, password } = await c.req.json();

  if (!username || !password) {
    return c.json({
      success: false,
      error: 'Usuario y contraseña requeridos'
    }, 400);
  }

  if (password.length < 8) {
    return c.json({
      success: false,
      error: 'La contraseña debe tener al menos 8 caracteres'
    }, 400);
  }

  try {
    const user = await authService.createUser(username, password);

    // Generar QR code para TOTP
    const qrCode = await totpService.generateQrCodeDataUrl(
      user.totpSecret,
      user.username
    );

    return c.json({
      success: true,
      userId: user.id,
      qrCode,
      totpSecret: user.totpSecret, // Para entrada manual
    });
  } catch (error) {
    console.error('Error creating user:', error);
    return c.json({
      success: false,
      error: 'Error al crear usuario'
    }, 500);
  }
});

// POST /api/setup/verify-totp - Verificar primer código TOTP y activar 2FA
setup.post('/verify-totp', async (c) => {
  const { userId, token } = await c.req.json();

  if (!userId || !token) {
    return c.json({
      success: false,
      error: 'UserId y código requeridos'
    }, 400);
  }

  const user = await authService.getUserById(userId);
  if (!user) {
    return c.json({
      success: false,
      error: 'Usuario no encontrado'
    }, 404);
  }

  if (user.totpEnabled) {
    return c.json({
      success: false,
      error: '2FA ya está habilitado'
    }, 400);
  }

  // Verificar el código TOTP
  const valid = totpService.verifyToken(token, user.totpSecret!);
  if (!valid) {
    return c.json({
      success: false,
      error: 'Código inválido. Verifica que tu app de autenticación esté sincronizada.'
    }, 400);
  }

  // Activar 2FA
  await authService.enableTotp(userId);

  // Generar tokens y establecer cookies
  const result = await authService.verifyTotp(userId, token);

  if (!result.success) {
    return c.json(result, 500);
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

export default setup;
