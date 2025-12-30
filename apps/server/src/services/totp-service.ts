import { authenticator } from 'otplib';
import * as QRCode from 'qrcode';

export const totpService = {
  generateSecret(): string {
    return authenticator.generateSecret();
  },

  generateQrCodeUrl(secret: string, username: string): string {
    return authenticator.keyuri(username, 'Claude Code Manager', secret);
  },

  async generateQrCodeDataUrl(secret: string, username: string): Promise<string> {
    const otpauth = this.generateQrCodeUrl(secret, username);
    return QRCode.toDataURL(otpauth);
  },

  verifyToken(token: string, secret: string): boolean {
    try {
      return authenticator.verify({ token, secret });
    } catch {
      return false;
    }
  },
};
