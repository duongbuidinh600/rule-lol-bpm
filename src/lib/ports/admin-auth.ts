/** A session ends this long after the sign-in, however often it is refreshed. */
/** The refusal for a signed-in account without the Admin role. */
export const FORBIDDEN_ROLE_MESSAGE =
  "Tài khoản này không có quyền quản trị.";

export const ADMIN_SESSION_SECONDS = 28800; // 8 hours

export interface AdminSession {
  userId: string;
  email: string;
  role: "admin";
}

export interface AdminTokenPair {
  accessToken: string;
  refreshToken: string;
  expiresAt?: number;
  /** When the session ends, in seconds. A refresh does not move it. */
  sessionEndsAt: number;
  /** Kept in a cookie of its own and given back with either token, if the adapter needs it. */
  sessionProof?: string;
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
 *   The same goes for a session that was signed in `ADMIN_SESSION_SECONDS` ago.
 * - They throw `AuthUnavailableError` when the sign-in service did not answer, so that
 *   nobody is signed out because of an outage.
 * - They throw `AuthError(403, ...)` when a valid token belongs to an authenticated user
 *   who lacks `app_metadata.role === "admin"`.
 */
export interface AdminAuth {
  signIn(email: string, password: string): Promise<AdminAuthResult>;
  verifyAccessToken(
    accessToken: string,
    sessionProof?: string,
  ): Promise<AdminSession | null>;
  refreshSession(
    refreshToken: string,
    sessionProof?: string,
  ): Promise<AdminAuthResult | null>;
  signOut(accessToken?: string): Promise<void>;
}
