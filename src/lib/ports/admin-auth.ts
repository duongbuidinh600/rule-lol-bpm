export interface AdminSession {
  userId: string;
  email: string;
  role: "admin";
}

export interface AdminTokenPair {
  accessToken: string;
  refreshToken: string;
  expiresAt?: number;
}

export interface AdminAuthResult {
  session: AdminSession;
  tokens: AdminTokenPair;
}

/**
 * Authentication seam for Admin-only web mutations (backed by Supabase Auth in
 * production and StubAdminAuth in Route Handler seam tests).
 *
 * Implementations MUST enforce `app_metadata.role === "admin"` (never `user_metadata`):
 * - `verifyAccessToken` / `refreshSession` return `null` when tokens are missing, invalid,
 *   expired, or revoked.
 * - They throw `AuthError(403, ...)` when a valid token belongs to an authenticated user
 *   who lacks `app_metadata.role === "admin"`.
 */
export interface AdminAuth {
  signIn(email: string, password: string): Promise<AdminAuthResult>;
  verifyAccessToken(accessToken: string): Promise<AdminSession | null>;
  refreshSession(refreshToken: string): Promise<AdminAuthResult | null>;
  signOut(accessToken?: string): Promise<void>;
}
