import {
  ADMIN_SESSION_SECONDS,
  type AdminAuth,
  type AdminAuthResult,
  type AdminSession,
  type AdminTokenPair,
} from "@/lib/ports/admin-auth";
import { AuthError } from "@/lib/ports/errors";

export interface StubAdminUser {
  userId: string;
  email: string;
  password: string;
  role: "admin" | "member";
}

interface TokenRecord {
  userId: string;
  email: string;
  role: "admin" | "member";
  signedInAt: number;
  refreshToken: string;
  expired: boolean;
  revoked: boolean;
}

interface RefreshRecord {
  userId: string;
  email: string;
  role: "admin" | "member";
  signedInAt: number;
}

const INVALID_CREDENTIALS_MESSAGE = "Email hoặc mật khẩu quản trị không đúng.";
const FORBIDDEN_ROLE_MESSAGE = "Tài khoản này không có quyền quản trị.";

const nowInSeconds = () => Math.floor(Date.now() / 1000);
const isOver = (signedInAt: number) =>
  nowInSeconds() >= signedInAt + ADMIN_SESSION_SECONDS;

export class StubAdminAuth implements AdminAuth {
  private users: StubAdminUser[];
  private accessTokens = new Map<string, TokenRecord>();
  private refreshTokens = new Map<string, RefreshRecord>();
  private counter = 0;

  constructor(users: StubAdminUser[] = []) {
    this.users = users.map((user) => ({ ...user }));
  }

  private resolveCurrentRole(
    userId: string,
    fallbackRole: "admin" | "member",
  ): "admin" | "member" {
    const user = this.users.find((u) => u.userId === userId);
    return user ? user.role : fallbackRole;
  }

  private issueTokenPair(identity: {
    userId: string;
    email: string;
    role: "admin" | "member";
    signedInAt: number;
  }): AdminTokenPair {
    this.counter += 1;
    const accessToken = `stub-access-${this.counter}`;
    const refreshToken = `stub-refresh-${this.counter}`;
    this.accessTokens.set(accessToken, {
      userId: identity.userId,
      email: identity.email,
      role: identity.role,
      signedInAt: identity.signedInAt,
      refreshToken,
      expired: false,
      revoked: false,
    });
    this.refreshTokens.set(refreshToken, {
      userId: identity.userId,
      email: identity.email,
      role: identity.role,
      signedInAt: identity.signedInAt,
    });
    return {
      accessToken,
      refreshToken,
      expiresAt: nowInSeconds() + 3600,
      sessionEndsAt: identity.signedInAt + ADMIN_SESSION_SECONDS,
    };
  }

  private issueTokens(session: AdminSession, signedInAt: number): AdminAuthResult {
    const tokens = this.issueTokenPair({
      userId: session.userId,
      email: session.email,
      role: "admin",
      signedInAt,
    });
    return {
      session: { ...session },
      tokens,
    };
  }

  expireAccessToken(accessToken: string): void {
    const record = this.accessTokens.get(accessToken);
    if (record) record.expired = true;
  }

  /**
   * Test helper: simulates an authenticated non-admin Supabase JWT/refresh pair
   * presented directly in cookies.
   */
  issueNonAdminTokens(user: { userId: string; email: string }): AdminTokenPair {
    return this.issueTokenPair({
      userId: user.userId,
      email: user.email,
      role: "member",
      signedInAt: nowInSeconds(),
    });
  }

  /**
   * Test helper: simulates revoking `app_metadata.role = "admin"` in Supabase
   * while a user still holds active cookies.
   */
  revokeAdminRole(userId: string): void {
    const existing = this.users.find((u) => u.userId === userId);
    if (existing) {
      existing.role = "member";
    }
    for (const record of this.accessTokens.values()) {
      if (record.userId === userId) record.role = "member";
    }
    for (const record of this.refreshTokens.values()) {
      if (record.userId === userId) record.role = "member";
    }
  }

  async signIn(email: string, password: string): Promise<AdminAuthResult> {
    const normalizedEmail = email.trim().toLowerCase();
    const user = this.users.find(
      (u) => u.email.toLowerCase() === normalizedEmail && u.password === password,
    );
    if (!user) {
      throw new AuthError(401, INVALID_CREDENTIALS_MESSAGE);
    }
    if (user.role !== "admin") {
      throw new AuthError(403, FORBIDDEN_ROLE_MESSAGE);
    }
    return this.issueTokens({
      userId: user.userId,
      email: user.email,
      role: "admin",
    }, nowInSeconds());
  }

  async verifyAccessToken(accessToken: string): Promise<AdminSession | null> {
    const record = this.accessTokens.get(accessToken);
    if (!record || record.expired || record.revoked || isOver(record.signedInAt)) {
      return null;
    }

    const role = this.resolveCurrentRole(record.userId, record.role);
    if (role !== "admin") {
      throw new AuthError(403, FORBIDDEN_ROLE_MESSAGE);
    }

    return {
      userId: record.userId,
      email: record.email,
      role: "admin",
    };
  }

  async refreshSession(refreshToken: string): Promise<AdminAuthResult | null> {
    const record = this.refreshTokens.get(refreshToken);
    if (!record) return null;
    this.refreshTokens.delete(refreshToken);
    if (isOver(record.signedInAt)) return null;

    const role = this.resolveCurrentRole(record.userId, record.role);
    if (role !== "admin") {
      throw new AuthError(403, FORBIDDEN_ROLE_MESSAGE);
    }

    return this.issueTokens({
      userId: record.userId,
      email: record.email,
      role: "admin",
    }, record.signedInAt);
  }

  async signOut(accessToken?: string): Promise<void> {
    if (!accessToken) return;
    const record = this.accessTokens.get(accessToken);
    // Like Supabase, it refuses to sign out with an access token that has run out.
    if (record && !record.expired) {
      record.revoked = true;
      this.refreshTokens.delete(record.refreshToken);
    }
  }
}
