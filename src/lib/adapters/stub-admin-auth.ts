import type {
  AdminAuth,
  AdminAuthResult,
  AdminSession,
} from "@/lib/ports/admin-auth";
import { AuthError } from "@/lib/ports/errors";

export interface StubAdminUser {
  userId: string;
  email: string;
  password: string;
  role: "admin" | "member";
}

interface TokenRecord {
  session: AdminSession;
  expired: boolean;
  revoked: boolean;
}

export class StubAdminAuth implements AdminAuth {
  private users: StubAdminUser[];
  private accessTokens = new Map<string, TokenRecord>();
  private refreshTokens = new Map<string, AdminSession>();
  private counter = 0;

  constructor(users: StubAdminUser[] = []) {
    this.users = [...users];
  }

  private issueTokens(session: AdminSession): AdminAuthResult {
    this.counter += 1;
    const accessToken = `stub-access-${this.counter}`;
    const refreshToken = `stub-refresh-${this.counter}`;
    this.accessTokens.set(accessToken, {
      session: { ...session },
      expired: false,
      revoked: false,
    });
    this.refreshTokens.set(refreshToken, { ...session });
    return {
      session: { ...session },
      tokens: {
        accessToken,
        refreshToken,
        expiresAt: Math.floor(Date.now() / 1000) + 3600,
      },
    };
  }

  expireAccessToken(accessToken: string): void {
    const record = this.accessTokens.get(accessToken);
    if (record) record.expired = true;
  }

  async signIn(email: string, password: string): Promise<AdminAuthResult> {
    const normalizedEmail = email.trim().toLowerCase();
    const user = this.users.find(
      (u) => u.email.toLowerCase() === normalizedEmail && u.password === password,
    );
    if (!user) {
      throw new AuthError(401, "Email hoặc mật khẩu quản trị không đúng.");
    }
    if (user.role !== "admin") {
      throw new AuthError(403, "Tài khoản này không có quyền quản trị.");
    }
    return this.issueTokens({
      userId: user.userId,
      email: user.email,
      role: "admin",
    });
  }

  async verifyAccessToken(accessToken: string): Promise<AdminSession | null> {
    const record = this.accessTokens.get(accessToken);
    if (!record || record.expired || record.revoked) return null;
    return { ...record.session };
  }

  async refreshSession(refreshToken: string): Promise<AdminAuthResult | null> {
    const session = this.refreshTokens.get(refreshToken);
    if (!session) return null;
    this.refreshTokens.delete(refreshToken);
    return this.issueTokens(session);
  }

  async signOut(accessToken?: string): Promise<void> {
    if (!accessToken) return;
    const record = this.accessTokens.get(accessToken);
    if (record) record.revoked = true;
  }
}
