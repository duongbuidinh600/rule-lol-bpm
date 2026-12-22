import { createClient, type Session, type SupabaseClient, type User } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";
import {
  ADMIN_SESSION_SECONDS,
  type AdminAuth,
  type AdminAuthResult,
  type AdminSession,
} from "@/lib/ports/admin-auth";
import { AuthError, AuthUnavailableError } from "@/lib/ports/errors";
import { readSignInTime, sessionProof, type TokenKind } from "./session-stamp";
import { answerOnce } from "./supabase-auth-fetch";

export interface SupabaseAdminAuthOptions {
  url: string;
  anonKey: string;
  fetch?: typeof globalThis.fetch;
  /** Signs the sign-in time in the cookies. All instances of the site need the same. */
  sessionSecret?: string;
}

const INVALID_CREDENTIALS_MESSAGE = "Email hoặc mật khẩu quản trị không đúng.";
const FORBIDDEN_ROLE_MESSAGE = "Tài khoản này không có quyền quản trị.";

function hasAdminAppMetadataRole(user: User | null | undefined): boolean {
  const appMetadata = user?.app_metadata;
  if (!appMetadata || typeof appMetadata !== "object") return false;
  return (appMetadata as Record<string, unknown>).role === "admin";
}

/**
 * Supabase answers 4xx when it refuses a credential (403 for an access token that has
 * run out). No status (an unreadable answer), 429 and 5xx mean that it did not check it.
 */
function assertAnswered(error: { status?: number } | null): void {
  if (!error) return;
  const { status } = error;
  if (!status || status === 429 || status >= 500) throw new AuthUnavailableError();
}

const nowInSeconds = () => Math.floor(Date.now() / 1000);

const isOver = (signedInAt: number): boolean =>
  nowInSeconds() >= signedInAt + ADMIN_SESSION_SECONDS;

const toAdminSession = (user: User): AdminSession => ({
  userId: user.id,
  email: user.email ?? "",
  role: "admin",
});

export class SupabaseAdminAuth implements AdminAuth {
  private readonly url: string;
  private readonly anonKey: string;
  private readonly fetch: typeof globalThis.fetch;
  private readonly secret: string;

  constructor(options: SupabaseAdminAuthOptions) {
    this.url = options.url;
    this.anonKey = options.anonKey;
    this.secret = options.sessionSecret || randomBytes(32).toString("hex");
    this.fetch = answerOnce(options.fetch ?? ((input, init) => fetch(input, init)));
  }

  private createStatelessClient(): SupabaseClient {
    return createClient(this.url, this.anonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
      global: { fetch: this.fetch },
    });
  }

  private async revokeTokenBestEffort(
    client: SupabaseClient,
    accessToken: string | undefined,
  ): Promise<void> {
    if (!accessToken?.trim()) return;
    try {
      await client.auth.admin.signOut(accessToken, "local");
    } catch {
      // Ignore already-expired, invalid, or revoked tokens on sign-out.
    }
  }

  private async refuseWithoutAdminRole(
    client: SupabaseClient,
    user: User,
    accessToken: string,
  ): Promise<void> {
    if (hasAdminAppMetadataRole(user)) return;
    await this.revokeTokenBestEffort(client, accessToken);
    throw new AuthError(403, FORBIDDEN_ROLE_MESSAGE);
  }

  private toResult(
    session: AdminSession,
    tokens: Session,
    signedInAt: number,
  ): AdminAuthResult {
    const { access_token: access, refresh_token: refresh } = tokens;
    return {
      session,
      tokens: {
        accessToken: access,
        refreshToken: refresh,
        expiresAt: tokens.expires_at,
        sessionEndsAt: signedInAt + ADMIN_SESSION_SECONDS,
        sessionProof: sessionProof(this.secret, signedInAt, { access, refresh }),
      },
    };
  }

  /** When the token's session was signed in, while that session may still be used. */
  private liveSince(
    proof: string | undefined,
    kind: TokenKind,
    token: string,
  ): number | null {
    const signedInAt = readSignInTime(this.secret, proof, kind, token);
    return signedInAt !== null && !isOver(signedInAt) ? signedInAt : null;
  }

  async signIn(email: string, password: string): Promise<AdminAuthResult> {
    const client = this.createStatelessClient();
    const { data, error } = await client.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    assertAnswered(error);
    if (error || !data.user || !data.session) {
      throw new AuthError(401, INVALID_CREDENTIALS_MESSAGE);
    }
    await this.refuseWithoutAdminRole(client, data.user, data.session.access_token);

    const session = toAdminSession(data.user);
    return this.toResult(
      { ...session, email: session.email || email.trim() },
      data.session,
      nowInSeconds(),
    );
  }

  async verifyAccessToken(
    accessToken: string,
    proof?: string,
  ): Promise<AdminSession | null> {
    if (this.liveSince(proof, "access", accessToken) === null) return null;

    const client = this.createStatelessClient();
    const { data, error } = await client.auth.getUser(accessToken);
    assertAnswered(error);
    if (error || !data.user) return null;

    if (!hasAdminAppMetadataRole(data.user)) {
      throw new AuthError(403, FORBIDDEN_ROLE_MESSAGE);
    }
    return toAdminSession(data.user);
  }

  async refreshSession(
    refreshToken: string,
    proof?: string,
  ): Promise<AdminAuthResult | null> {
    const signedInAt = this.liveSince(proof, "refresh", refreshToken);
    if (signedInAt === null) return null;

    const client = this.createStatelessClient();
    const { data, error } = await client.auth.refreshSession({
      refresh_token: refreshToken,
    });
    assertAnswered(error);
    if (error || !data.user || !data.session) return null;
    await this.refuseWithoutAdminRole(client, data.user, data.session.access_token);

    return this.toResult(toAdminSession(data.user), data.session, signedInAt);
  }

  async signOut(accessToken?: string): Promise<void> {
    if (!accessToken?.trim()) return;
    await this.revokeTokenBestEffort(this.createStatelessClient(), accessToken);
  }
}
