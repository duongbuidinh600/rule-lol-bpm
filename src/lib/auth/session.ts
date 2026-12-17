import type { NextResponse } from "next/server";
import { noStoreJson } from "@/lib/http/guards";
import type { AdminSession, AdminTokenPair } from "@/lib/ports/admin-auth";
import { AuthError } from "@/lib/ports/errors";
import { getAdminAuth } from "@/lib/runtime/services";

export const ADMIN_ACCESS_COOKIE = "bpm_admin_access";
export const ADMIN_REFRESH_COOKIE = "bpm_admin_refresh";
export const ADMIN_COOKIE_MAX_AGE_SECONDS = 28800; // 8 hours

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
} {
  const cookies = parseCookies(req.headers.get("cookie"));
  const accessToken = cookies.get(ADMIN_ACCESS_COOKIE)?.trim() || null;
  const refreshToken = cookies.get(ADMIN_REFRESH_COOKIE)?.trim() || null;
  return { accessToken, refreshToken };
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
    maxAge: ADMIN_COOKIE_MAX_AGE_SECONDS,
    secure: shouldUseSecureCookie(req),
  };

  response.cookies.set(ADMIN_ACCESS_COOKIE, tokens.accessToken, baseOptions);
  response.cookies.set(ADMIN_REFRESH_COOKIE, tokens.refreshToken, baseOptions);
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

export async function resolveAdminSession(
  req: Request,
): Promise<ResolvedAdminSession> {
  const { accessToken, refreshToken } = readAdminTokensFromRequest(req);
  if (!accessToken && !refreshToken) {
    return { status: "unauthenticated", hadCookies: false };
  }

  const auth = getAdminAuth();

  if (accessToken) {
    try {
      const session = await auth.verifyAccessToken(accessToken);
      if (session) {
        return {
          status: "authenticated",
          session,
          refreshedTokens: null,
        };
      }
    } catch (error) {
      if (error instanceof AuthError && error.status === 403) {
        return { status: "forbidden", error: error.message };
      }
      throw error;
    }
  }

  if (refreshToken) {
    try {
      const refreshed = await auth.refreshSession(refreshToken);
      if (refreshed) {
        return {
          status: "authenticated",
          session: refreshed.session,
          refreshedTokens: refreshed.tokens,
        };
      }
    } catch (error) {
      if (error instanceof AuthError && error.status === 403) {
        return { status: "forbidden", error: error.message };
      }
      throw error;
    }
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
