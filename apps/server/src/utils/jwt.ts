import { SignJWT, jwtVerify } from 'jose';

const JWT_SECRET = new TextEncoder().encode(
  process.env.JWT_SECRET || 'claude-manager-default-secret-change-in-production'
);

export interface JwtPayload {
  userId: string;
  username: string;
  type: 'access' | 'refresh';
}

export async function signJwt(payload: JwtPayload, expiresIn: string): Promise<string> {
  return new SignJWT(payload as unknown as Record<string, unknown>)
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(expiresIn)
    .sign(JWT_SECRET);
}

export async function verifyJwt(token: string): Promise<JwtPayload | null> {
  try {
    const { payload } = await jwtVerify(token, JWT_SECRET);
    return payload as unknown as JwtPayload;
  } catch {
    return null;
  }
}

export async function generateTokens(userId: string, username: string) {
  const accessToken = await signJwt(
    { userId, username, type: 'access' },
    '15m' // 15 minutos
  );
  const refreshToken = await signJwt(
    { userId, username, type: 'refresh' },
    '7d' // 7 días
  );
  return { accessToken, refreshToken };
}
