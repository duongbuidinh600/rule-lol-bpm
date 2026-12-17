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
 */
export interface AdminAuth {
  signIn(email: string, password: string): Promise<AdminAuthResult>;
  verifyAccessToken(accessToken: string): Promise<AdminSession | null>;
  refreshSession(refreshToken: string): Promise<AdminAuthResult | null>;
  signOut(accessToken?: string): Promise<void>;
}
