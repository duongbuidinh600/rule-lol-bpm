import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import type {
  AdminAuth,
  AdminAuthResult,
  AdminSession,
} from "@/lib/ports/admin-auth";
import { AuthError } from "@/lib/ports/errors";

export interface SupabaseAdminAuthOptions {
  url: string;
  anonKey: string;
  fetch?: typeof globalThis.fetch;
}

const INVALID_CREDENTIALS_MESSAGE = "Email hoặc mật khẩu quản trị không đúng.";
const FORBIDDEN_ROLE_MESSAGE = "Tài khoản này không có quyền quản trị.";

function hasAdminAppMetadataRole(user: User | null | undefined): boolean {
  const appMetadata = user?.app_metadata;
  if (!appMetadata || typeof appMetadata !== "object") return false;
  return (appMetadata as Record<string, unknown>).role === "admin";
}

export class SupabaseAdminAuth implements AdminAuth {
  private readonly url: string;
  private readonly anonKey: string;
  private readonly customFetch?: typeof globalThis.fetch;

  constructor(options: SupabaseAdminAuthOptions) {
    this.url = options.url;
    this.anonKey = options.anonKey;
    this.customFetch = options.fetch;
  }

  private createStatelessClient(): SupabaseClient {
    return createClient(this.url, this.anonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
      ...(this.customFetch ? { global: { fetch: this.customFetch } } : {}),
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

  async signIn(email: string, password: string): Promise<AdminAuthResult> {
    const trimmedEmail = email.trim();
    const client = this.createStatelessClient();
    const { data, error } = await client.auth.signInWithPassword({
      email: trimmedEmail,
      password,
    });

    if (error || !data.user || !data.session) {
      throw new AuthError(401, INVALID_CREDENTIALS_MESSAGE);
    }

    if (!hasAdminAppMetadataRole(data.user)) {
      await this.revokeTokenBestEffort(client, data.session.access_token);
      throw new AuthError(403, FORBIDDEN_ROLE_MESSAGE);
    }

    return {
      session: {
        userId: data.user.id,
        email: data.user.email ?? trimmedEmail,
        role: "admin",
      },
      tokens: {
        accessToken: data.session.access_token,
        refreshToken: data.session.refresh_token,
        expiresAt: data.session.expires_at,
      },
    };
  }

  async verifyAccessToken(accessToken: string): Promise<AdminSession | null> {
    if (!accessToken.trim()) return null;

    const client = this.createStatelessClient();
    const { data, error } = await client.auth.getUser(accessToken);

    if (error || !data.user) {
      return null;
    }

    if (!hasAdminAppMetadataRole(data.user)) {
      throw new AuthError(403, FORBIDDEN_ROLE_MESSAGE);
    }

    return {
      userId: data.user.id,
      email: data.user.email ?? "",
      role: "admin",
    };
  }

  async refreshSession(refreshToken: string): Promise<AdminAuthResult | null> {
    if (!refreshToken.trim()) return null;

    const client = this.createStatelessClient();
    const { data, error } = await client.auth.refreshSession({
      refresh_token: refreshToken,
    });

    if (error || !data.user || !data.session) {
      return null;
    }

    if (!hasAdminAppMetadataRole(data.user)) {
      await this.revokeTokenBestEffort(client, data.session.access_token);
      throw new AuthError(403, FORBIDDEN_ROLE_MESSAGE);
    }

    return {
      session: {
        userId: data.user.id,
        email: data.user.email ?? "",
        role: "admin",
      },
      tokens: {
        accessToken: data.session.access_token,
        refreshToken: data.session.refresh_token,
        expiresAt: data.session.expires_at,
      },
    };
  }

  async signOut(accessToken?: string): Promise<void> {
    if (!accessToken?.trim()) return;
    const client = this.createStatelessClient();
    await this.revokeTokenBestEffort(client, accessToken);
  }
}
