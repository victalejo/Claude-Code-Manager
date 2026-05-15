import { db } from '../db';
import { users } from '../db/schema';
import { eq } from 'drizzle-orm';
import { randomUUID } from 'crypto';
import { totpService } from './totp-service';
import { generateTokens, verifyJwt } from '../utils/jwt';

export const authService = {
  async getUserCount(): Promise<number> {
    const result = await db.select().from(users);
    return result.length;
  },

  async getUserByUsername(username: string) {
    const result = await db.select().from(users).where(eq(users.username, username));
    return result[0] || null;
  },

  async getUserById(id: string) {
    const result = await db.select().from(users).where(eq(users.id, id));
    return result[0] || null;
  },

  async createUser(username: string, password: string) {
    const passwordHash = await Bun.password.hash(password, {
      algorithm: 'bcrypt',
      cost: 12,
    });

    const totpSecret = totpService.generateSecret();

    const newUser = {
      id: randomUUID(),
      username,
      passwordHash,
      totpSecret,
      totpEnabled: false,
    };

    await db.insert(users).values(newUser);
    return newUser;
  },

  async verifyPassword(password: string, hash: string): Promise<boolean> {
    return Bun.password.verify(password, hash);
  },

  async enableTotp(userId: string): Promise<void> {
    await db.update(users)
      .set({ totpEnabled: true })
      .where(eq(users.id, userId));
  },

  async login(username: string, password: string) {
    const user = await this.getUserByUsername(username);
    if (!user) {
      return { success: false, error: 'Credenciales inválidas' };
    }

    const validPassword = await this.verifyPassword(password, user.passwordHash);
    if (!validPassword) {
      return { success: false, error: 'Credenciales inválidas' };
    }

    return {
      success: true,
      requiresTotp: user.totpEnabled,
      userId: user.id,
      username: user.username,
    };
  },

  async verifyTotp(userId: string, token: string) {
    const user = await this.getUserById(userId);
    if (!user || !user.totpSecret) {
      return { success: false as const, error: 'Usuario no encontrado' };
    }

    const valid = totpService.verifyToken(token, user.totpSecret);
    if (!valid) {
      return { success: false as const, error: 'Código 2FA inválido' };
    }

    const tokens = await generateTokens(user.id, user.username);
    return { success: true as const, ...tokens };
  },

  async refreshTokens(refreshToken: string) {
    const payload = await verifyJwt(refreshToken);
    if (!payload || payload.type !== 'refresh') {
      return { success: false as const, error: 'Token inválido' };
    }

    const user = await this.getUserById(payload.userId);
    if (!user) {
      return { success: false as const, error: 'Usuario no encontrado' };
    }

    const tokens = await generateTokens(user.id, user.username);
    return { success: true as const, ...tokens };
  },
};
