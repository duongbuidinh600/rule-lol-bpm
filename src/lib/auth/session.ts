import type { NextResponse } from "next/server";
import { noStoreJson } from "@/lib/http/guards";
import { createAttemptLimit, type AttemptLimit } from "@/lib/auth/attempt-limit";
import {
  ADMIN_SESSION_SECONDS,
  type AdminAuth,
  type AdminAuthResult,
  type AdminSession,
  type AdminTokenPair,
} from "@/lib/ports/admin-auth";
import { AuthError } from "@/lib/ports/errors";
import { getAdminAuth } from "@/lib/runtime/services";

export const ADMIN_ACCESS_COOKIE = "bpm_admin_access";
export const ADMIN_REFRESH_COOKIE = "bpm_admin_refresh";
export const ADMIN_SINCE_COOKIE = "bpm_admin_since";
export const ADMIN_COOKIE_MAX_AGE_SECONDS = ADMIN_SESSION_SECONDS;

const UNAUTHENTICATED_MESSAGE =
  "Hãy đăng nhập quản trị để thực hiện thao tác này.";
const FORBIDDEN_MESSAGE = "Tài khoản này không có quyền quản trị.";

export type ResolvedAdminSession =
  | {
      status: "authenticated";
      session: AdminSession;
      refreshedTokens: AdminTokenPair | null;
    }
  | {
      status: "forbidden";
      error: string;
    }
  | {
      status: "unauthenticated";
      hadCookies: boolean;
    };

export type RequireAdminResult =
  | {
      ok: true;
      session: AdminSession;
      refreshedTokens: AdminTokenPair | null;
    }
  | {
      ok: false;
      response: NextResponse;
    };

function shouldUseSecureCookie(req?: Request): boolean {
  if (process.env.NODE_ENV === "production") return true;
  if (!req) return false;
  const forwardedProto = req.headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim()
    .toLowerCase();
  if (forwardedProto === "https") return true;
  try {
    return new URL(req.url).protocol === "https:";
  } catch {
    return false;
  }
}

function parseCookies(cookieHeader: string | null): Map<string, string> {
  const cookies = new Map<string, string>();
  if (!cookieHeader) return cookies;

  for (const part of cookieHeader.split(";")) {
    const separatorIndex = part.indexOf("=");
    if (separatorIndex <= 0) continue;
    const name = part.slice(0, separatorIndex).trim();
    if (!name) continue;
    const rawValue = part.slice(separatorIndex + 1).trim();
    try {
      cookies.set(name, decodeURIComponent(rawValue));
    } catch {
      cookies.set(name, rawValue);
    }
  }
  return cookies;
}

export function readAdminTokensFromRequest(req: Request): {
  accessToken: string | null;
  refreshToken: string | null;
  sessionProof: string | undefined;
} {
  const cookies = parseCookies(req.headers.get("cookie"));
  const accessToken = cookies.get(ADMIN_ACCESS_COOKIE)?.trim() || null;
  const refreshToken = cookies.get(ADMIN_REFRESH_COOKIE)?.trim() || null;
  const sessionProof = cookies.get(ADMIN_SINCE_COOKIE)?.trim() || undefined;
  return { accessToken, refreshToken, sessionProof };
}

/** The cookies end with the session, not 8 hours after the latest refresh. */
function secondsLeft(sessionEndsAt: number): number {
  return Math.max(0, Math.ceil(sessionEndsAt - Date.now() / 1000));
}

export function setAdminAuthCookies(
  response: NextResponse,
  tokens: AdminTokenPair,
  req?: Request,
): NextResponse {
  const baseOptions = {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    maxAge: secondsLeft(tokens.sessionEndsAt),
    secure: shouldUseSecureCookie(req),
  };

  response.cookies.set(ADMIN_ACCESS_COOKIE, tokens.accessToken, baseOptions);
  response.cookies.set(ADMIN_REFRESH_COOKIE, tokens.refreshToken, baseOptions);
  if (tokens.sessionProof) {
    response.cookies.set(ADMIN_SINCE_COOKIE, tokens.sessionProof, baseOptions);
  }
  return response;
}

export function clearAdminAuthCookies(
  response: NextResponse,
  req?: Request,
): NextResponse {
  const clearOptions = {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    maxAge: 0,
    expires: new Date(0),
    secure: shouldUseSecureCookie(req),
  };

  response.cookies.set(ADMIN_ACCESS_COOKIE, "", clearOptions);
  response.cookies.set(ADMIN_REFRESH_COOKIE, "", clearOptions);
  response.cookies.set(ADMIN_SINCE_COOKIE, "", clearOptions);
  return response;
}

export function attachRefreshedAuthCookies(
  response: NextResponse,
  refreshedTokens: AdminTokenPair | null | undefined,
  req?: Request,
): NextResponse {
  if (!refreshedTokens) return response;
  return setAdminAuthCookies(response, refreshedTokens, req);
}

const limits = new WeakMap<AdminAuth, AttemptLimit>();

/** One count per AdminAuth, which the running site has exactly one of. */
function limitOf(auth: AdminAuth): AttemptLimit {
  const limit = limits.get(auth) ?? createAttemptLimit();
  limits.set(auth, limit);
  return limit;
}

/** The visitor's address: Vercel puts it first and replaces what the visitor sent. */
function addressOf(req: Request): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}

export async function signInAdmin(
  req: Request,
  email: string,
  password: string,
): Promise<AdminAuthResult> {
  const auth = getAdminAuth();
  const result = await limitOf(auth).attempt(addressOf(req), () =>
    auth.signIn(email, password),
  );
  return result!;
}

function refresh(
  req: Request,
  refreshToken: string,
  proof: string | undefined,
): Promise<AdminAuthResult | null> {
  const auth = getAdminAuth();
  return limitOf(auth).attempt(addressOf(req), () =>
    auth.refreshSession(refreshToken, proof),
  );
}

/** A token without the Admin role counts as working: it can still sign out. */
async function stillWorks(accessToken: string, proof?: string): Promise<boolean> {
  try {
    return Boolean(await getAdminAuth().verifyAccessToken(accessToken, proof));
  } catch (error) {
    if (error instanceof AuthError && error.status === 403) return true;
    throw error;
  }
}

/** Ends the session at Supabase, which needs an access token that still works. */
export async function endAdminSession(req: Request): Promise<void> {
  const { accessToken, refreshToken, sessionProof } = readAdminTokensFromRequest(req);
  let token = accessToken;
  if (refreshToken && !(accessToken && (await stillWorks(accessToken, sessionProof)))) {
    const refreshed = await refresh(req, refreshToken, sessionProof);
    token = refreshed?.tokens.accessToken ?? accessToken;
  }
  await getAdminAuth().signOut(token ?? undefined);
}

/** A working session from the access token, or else from the refresh token. */
async function findSession(
  req: Request,
  { accessToken, refreshToken, sessionProof }: ReturnType<typeof readAdminTokensFromRequest>,
): Promise<{ session: AdminSession; refreshedTokens: AdminTokenPair | null } | null> {
  if (accessToken) {
    const session = await getAdminAuth().verifyAccessToken(accessToken, sessionProof);
    if (session) return { session, refreshedTokens: null };
  }
  if (!refreshToken) return null;
  const refreshed = await refresh(req, refreshToken, sessionProof);
  return refreshed && { session: refreshed.session, refreshedTokens: refreshed.tokens };
}

export async function resolveAdminSession(
  req: Request,
): Promise<ResolvedAdminSession> {
  const cookies = readAdminTokensFromRequest(req);
  if (!cookies.accessToken && !cookies.refreshToken) {
    return { status: "unauthenticated", hadCookies: false };
  }

  try {
    const found = await findSession(req, cookies);
    if (found) return { status: "authenticated", ...found };
  } catch (error) {
    if (error instanceof AuthError && error.status === 403) {
      return { status: "forbidden", error: error.message };
    }
    throw error;
  }
  return { status: "unauthenticated", hadCookies: true };
}

export async function requireAdmin(req: Request): Promise<RequireAdminResult> {
  const resolved = await resolveAdminSession(req);
  if (resolved.status === "authenticated") {
    return {
      ok: true,
      session: resolved.session,
      refreshedTokens: resolved.refreshedTokens,
    };
  }

  if (resolved.status === "forbidden") {
    const response = noStoreJson(
      { error: resolved.error || FORBIDDEN_MESSAGE },
      { status: 403 },
    );
    clearAdminAuthCookies(response, req);
    return { ok: false, response };
  }

  const response = noStoreJson(
    { error: UNAUTHENTICATED_MESSAGE },
    { status: 401 },
  );
  if (resolved.hadCookies) {
    clearAdminAuthCookies(response, req);
  }
  return { ok: false, response };
}
