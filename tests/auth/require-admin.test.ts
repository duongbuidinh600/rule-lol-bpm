import { afterEach, describe, expect, it } from "vitest";
import { StubAdminAuth } from "@/lib/adapters/memory/stub-admin-auth";
import { sessionProof } from "@/lib/adapters/supabase/session-stamp";
import { SupabaseAdminAuth } from "@/lib/adapters/supabase/admin-auth";
import {
  ADMIN_ACCESS_COOKIE,
  ADMIN_REFRESH_COOKIE,
  attachRefreshedAuthCookies,
  requireAdmin,
} from "@/lib/auth/session";
import {
  noStoreJson,
  validateMutationRequest,
  validateSameOrigin,
} from "@/lib/http/guards";
import { AuthError } from "@/lib/ports/errors";
import {
  getAdminAuth,
  resetServiceOverrides,
  setAdminAuthOverride,
} from "@/lib/runtime/services";

afterEach(() => {
  resetServiceOverrides();
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
});

describe("HTTP mutation request guards", () => {
  it("accepts a same-origin JSON object request within the byte limit", async () => {
    const req = new Request("http://localhost:3000/api/admin/session", {
      method: "POST",
      headers: {
        Origin: "http://localhost:3000",
        "Content-Type": "application/json; charset=utf-8",
      },
      body: JSON.stringify({ email: "admin@bpm.lol", password: "secret" }),
    });

    const result = await validateMutationRequest(req, 8192);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.body).toEqual({
        email: "admin@bpm.lol",
        password: "secret",
      });
    }
  });

  it("rejects missing or cross-origin Origin headers with 403 and no-store", async () => {
    const missingOrigin = new Request("http://localhost:3000/api/admin/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "admin@bpm.lol" }),
    });
    const missingRes = await validateMutationRequest(missingOrigin);
    expect(missingRes.ok).toBe(false);
    if (!missingRes.ok) {
      expect(missingRes.response.status).toBe(403);
      expect(missingRes.response.headers.get("cache-control")).toContain("no-store");
      expect(await missingRes.response.json()).toEqual({
        error: "Yêu cầu không hợp lệ.",
      });
    }

    const crossOrigin = new Request("https://bpm.lol/api/admin/session", {
      method: "DELETE",
      headers: { Origin: "https://evil.example" },
    });
    const crossRes = validateSameOrigin(crossOrigin);
    expect(crossRes).not.toBeNull();
    expect(crossRes!.status).toBe(403);
    expect(crossRes!.headers.get("cache-control")).toContain("no-store");
  });

  it("rejects non-JSON Content-Type with 415", async () => {
    const req = new Request("http://localhost:3000/api/admin/session", {
      method: "POST",
      headers: {
        Origin: "http://localhost:3000",
        "Content-Type": "text/plain",
      },
      body: JSON.stringify({ email: "admin@bpm.lol" }),
    });

    const result = await validateMutationRequest(req);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.response.status).toBe(415);
      expect(result.response.headers.get("cache-control")).toContain("no-store");
      expect(await result.response.json()).toEqual({
        error: "Dữ liệu gửi lên phải là JSON.",
      });
    }
  });

  it("rejects empty bodies, payloads over maxBytes, invalid JSON, and non-object JSON with 400", async () => {
    const emptyReq = new Request("http://localhost:3000/api/admin/session", {
      method: "POST",
      headers: {
        Origin: "http://localhost:3000",
        "Content-Type": "application/json",
      },
      body: "",
    });
    const emptyRes = await validateMutationRequest(emptyReq, 8192);
    expect(emptyRes.ok).toBe(false);
    if (!emptyRes.ok) {
      expect(emptyRes.response.status).toBe(400);
      expect(await emptyRes.response.json()).toEqual({
        error: "Kích thước dữ liệu chưa hợp lệ.",
      });
    }

    const oversizedReq = new Request("http://localhost:3000/api/admin/session", {
      method: "POST",
      headers: {
        Origin: "http://localhost:3000",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ padding: "a".repeat(8200) }),
    });
    const oversizedRes = await validateMutationRequest(oversizedReq, 8192);
    expect(oversizedRes.ok).toBe(false);
    if (!oversizedRes.ok) {
      expect(oversizedRes.response.status).toBe(400);
      expect(await oversizedRes.response.json()).toEqual({
        error: "Kích thước dữ liệu chưa hợp lệ.",
      });
    }

    const malformedReq = new Request("http://localhost:3000/api/admin/session", {
      method: "POST",
      headers: {
        Origin: "http://localhost:3000",
        "Content-Type": "application/json",
      },
      body: "{bad json",
    });
    const malformedRes = await validateMutationRequest(malformedReq, 8192);
    expect(malformedRes.ok).toBe(false);
    if (!malformedRes.ok) {
      expect(malformedRes.response.status).toBe(400);
      expect(await malformedRes.response.json()).toEqual({
        error: "Dữ liệu gửi lên chưa hợp lệ.",
      });
    }

    const arrayReq = new Request("http://localhost:3000/api/admin/session", {
      method: "POST",
      headers: {
        Origin: "http://localhost:3000",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(["not", "an", "object"]),
    });
    const arrayRes = await validateMutationRequest(arrayReq, 8192);
    expect(arrayRes.ok).toBe(false);
    if (!arrayRes.ok) {
      expect(arrayRes.response.status).toBe(400);
      expect(await arrayRes.response.json()).toEqual({
        error: "Dữ liệu gửi lên chưa hợp lệ.",
      });
    }
  });
});

describe("requireAdmin guard and cookie lifecycle", () => {
  function createStubAuth() {
    const auth = new StubAdminAuth([
      {
        userId: "admin-uuid-1",
        email: "admin@bpm.lol",
        password: "secret-password",
        role: "admin",
      },
      {
        userId: "member-uuid-2",
        email: "member@bpm.lol",
        password: "member-password",
        role: "member",
      },
    ]);
    setAdminAuthOverride(auth);
    return auth;
  }

  it("returns 401 when no auth cookies are present", async () => {
    createStubAuth();

    const req = new Request("http://localhost:3000/api/players", {
      method: "PUT",
    });
    const result = await requireAdmin(req);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.response.status).toBe(401);
      expect(result.response.headers.get("cache-control")).toContain("no-store");
      expect(await result.response.json()).toEqual({
        error: "Hãy đăng nhập quản trị để thực hiện thao tác này.",
      });
    }
  });

  it("returns 200 session with userId when a valid admin access cookie is presented", async () => {
    const auth = createStubAuth();
    const { tokens } = await auth.signIn("admin@bpm.lol", "secret-password");

    const req = new Request("http://localhost:3000/api/players", {
      method: "PUT",
      headers: {
        Cookie: `${ADMIN_ACCESS_COOKIE}=${tokens.accessToken}; ${ADMIN_REFRESH_COOKIE}=${tokens.refreshToken}`,
      },
    });
    const result = await requireAdmin(req);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.session).toEqual({
        userId: "admin-uuid-1",
        email: "admin@bpm.lol",
        role: "admin",
      });
      expect(result.refreshedTokens).toBeNull();
    }
  });

  it("returns 403 and clears cookies when an authenticated non-admin token is presented", async () => {
    const auth = createStubAuth();
    const nonAdminTokens = auth.issueNonAdminTokens({
      userId: "member-uuid-2",
      email: "member@bpm.lol",
    });

    const req = new Request("https://bpm.lol/api/team-fund", {
      method: "PUT",
      headers: {
        Cookie: `${ADMIN_ACCESS_COOKIE}=${nonAdminTokens.accessToken}; ${ADMIN_REFRESH_COOKIE}=${nonAdminTokens.refreshToken}`,
      },
    });
    const result = await requireAdmin(req);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.response.status).toBe(403);
      expect(result.response.headers.get("cache-control")).toContain("no-store");
      expect(await result.response.json()).toEqual({
        error: "Tài khoản này không có quyền quản trị.",
      });
      const setCookies = result.response.headers.getSetCookie();
      expect(setCookies.some((c) => c.startsWith(`${ADMIN_ACCESS_COOKIE}=`) && c.includes("Max-Age=0"))).toBe(true);
      expect(setCookies.some((c) => c.startsWith(`${ADMIN_REFRESH_COOKIE}=`) && c.includes("Max-Age=0"))).toBe(true);
    }
  });

  it("transparently refreshes an expired access token and attaches rotated HttpOnly cookies", async () => {
    const auth = createStubAuth();
    const { tokens } = await auth.signIn("admin@bpm.lol", "secret-password");
    auth.expireAccessToken(tokens.accessToken);

    const req = new Request("https://bpm.lol/api/team-lineups", {
      method: "PUT",
      headers: {
        Cookie: `${ADMIN_ACCESS_COOKIE}=${tokens.accessToken}; ${ADMIN_REFRESH_COOKIE}=${tokens.refreshToken}`,
      },
    });
    const result = await requireAdmin(req);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.session.userId).toBe("admin-uuid-1");
      expect(result.refreshedTokens).not.toBeNull();
      expect(result.refreshedTokens!.accessToken).not.toBe(tokens.accessToken);
      expect(result.refreshedTokens!.refreshToken).not.toBe(tokens.refreshToken);

      const response = noStoreJson({ ok: true });
      attachRefreshedAuthCookies(response, result.refreshedTokens, req);
      const setCookies = response.headers.getSetCookie();
      const accessCookie = setCookies.find((c) =>
        c.startsWith(`${ADMIN_ACCESS_COOKIE}=${result.refreshedTokens!.accessToken}`),
      );
      const refreshCookie = setCookies.find((c) =>
        c.startsWith(`${ADMIN_REFRESH_COOKIE}=${result.refreshedTokens!.refreshToken}`),
      );
      expect(accessCookie).toBeDefined();
      expect(refreshCookie).toBeDefined();
      for (const cookie of [accessCookie!, refreshCookie!]) {
        expect(cookie).toContain("HttpOnly");
        expect(cookie).toMatch(/SameSite=lax/i);
        expect(cookie).toContain("Path=/");
        expect(cookie).toContain("Max-Age=28800");
        expect(cookie).toContain("Secure");
      }
    }
  });

  it("returns 403 when a demoted user attempts transparent refresh", async () => {
    const auth = createStubAuth();
    const { tokens } = await auth.signIn("admin@bpm.lol", "secret-password");
    auth.expireAccessToken(tokens.accessToken);
    auth.revokeAdminRole("admin-uuid-1");

    const req = new Request("http://localhost:3000/api/players", {
      method: "PUT",
      headers: {
        Cookie: `${ADMIN_ACCESS_COOKIE}=${tokens.accessToken}; ${ADMIN_REFRESH_COOKIE}=${tokens.refreshToken}`,
      },
    });
    const result = await requireAdmin(req);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.response.status).toBe(403);
      expect(await result.response.json()).toEqual({
        error: "Tài khoản này không có quyền quản trị.",
      });
    }
  });

  it("returns 401 and clears stale cookies when both access and refresh tokens are invalid", async () => {
    createStubAuth();

    const req = new Request("http://localhost:3000/api/players", {
      method: "PUT",
      headers: {
        Cookie: `${ADMIN_ACCESS_COOKIE}=expired-token; ${ADMIN_REFRESH_COOKIE}=bad-refresh`,
      },
    });
    const result = await requireAdmin(req);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.response.status).toBe(401);
      const setCookies = result.response.headers.getSetCookie();
      expect(setCookies.some((c) => c.startsWith(`${ADMIN_ACCESS_COOKIE}=`) && c.includes("Max-Age=0"))).toBe(true);
      expect(setCookies.some((c) => c.startsWith(`${ADMIN_REFRESH_COOKIE}=`) && c.includes("Max-Age=0"))).toBe(true);
    }
  });
});

describe("SupabaseAdminAuth adapter (app_metadata.role enforcement & runtime wiring)", () => {
  const SECRET = "test-secret";

  function makeGoTrueUser(options: {
    id: string;
    email: string;
    appMetadata?: Record<string, unknown>;
    userMetadata?: Record<string, unknown>;
  }) {
    return {
      id: options.id,
      aud: "authenticated",
      role: "authenticated",
      email: options.email,
      app_metadata: options.appMetadata ?? {},
      user_metadata: options.userMetadata ?? {},
      created_at: "2026-12-17T00:00:00.000Z",
    };
  }

  it("allows signIn, verifyAccessToken, refreshSession, and signOut only when app_metadata.role === 'admin', ignoring user_metadata", async () => {
    const logoutTokens: string[] = [];

    const adminUser = makeGoTrueUser({
      id: "supa-admin-1",
      email: "admin@bpm.lol",
      appMetadata: { provider: "email", role: "admin" },
      userMetadata: {},
    });
    const spoofedMemberUser = makeGoTrueUser({
      id: "supa-member-2",
      email: "member@bpm.lol",
      appMetadata: { provider: "email" },
      userMetadata: { role: "admin" },
    });

    const fakeFetch: typeof globalThis.fetch = async (input, init) => {
      const url = new URL(typeof input === "string" ? input : input.toString());
      const headers = new Headers(init?.headers);
      const authHeader = headers.get("authorization") ?? "";

      if (url.pathname.endsWith("/auth/v1/token")) {
        const grantType = url.searchParams.get("grant_type");
        const body = init?.body
          ? (JSON.parse(String(init.body)) as Record<string, string>)
          : {};

        if (grantType === "password") {
          if (body.email === "admin@bpm.lol" && body.password === "valid-pass") {
            return new Response(
              JSON.stringify({
                access_token: "jwt-admin-1",
                token_type: "bearer",
                expires_in: 3600,
                expires_at: 2_000_000_000,
                refresh_token: "ref-admin-1",
                user: adminUser,
              }),
              { status: 200, headers: { "Content-Type": "application/json" } },
            );
          }
          if (body.email === "member@bpm.lol" && body.password === "member-pass") {
            return new Response(
              JSON.stringify({
                access_token: "jwt-member-1",
                token_type: "bearer",
                expires_in: 3600,
                expires_at: 2_000_000_000,
                refresh_token: "ref-member-1",
                user: spoofedMemberUser,
              }),
              { status: 200, headers: { "Content-Type": "application/json" } },
            );
          }
          return new Response(
            JSON.stringify({
              error: "invalid_grant",
              error_description: "Invalid login credentials",
            }),
            { status: 400, headers: { "Content-Type": "application/json" } },
          );
        }

        if (grantType === "refresh_token") {
          if (body.refresh_token === "ref-admin-1") {
            return new Response(
              JSON.stringify({
                access_token: "jwt-admin-2",
                token_type: "bearer",
                expires_in: 3600,
                expires_at: 2_000_003_600,
                refresh_token: "ref-admin-2",
                user: adminUser,
              }),
              { status: 200, headers: { "Content-Type": "application/json" } },
            );
          }
          if (body.refresh_token === "ref-member-1") {
            return new Response(
              JSON.stringify({
                access_token: "jwt-member-2",
                token_type: "bearer",
                expires_in: 3600,
                expires_at: 2_000_003_600,
                refresh_token: "ref-member-2",
                user: spoofedMemberUser,
              }),
              { status: 200, headers: { "Content-Type": "application/json" } },
            );
          }
          return new Response(
            JSON.stringify({ error: "invalid_grant" }),
            { status: 400, headers: { "Content-Type": "application/json" } },
          );
        }
      }

      if (url.pathname.endsWith("/auth/v1/user")) {
        if (authHeader === "Bearer jwt-admin-1" || authHeader === "Bearer jwt-admin-2") {
          return new Response(JSON.stringify(adminUser), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }
        if (authHeader === "Bearer jwt-member-1") {
          return new Response(JSON.stringify(spoofedMemberUser), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }
        return new Response(
          JSON.stringify({ message: "invalid JWT" }),
          { status: 401, headers: { "Content-Type": "application/json" } },
        );
      }

      if (url.pathname.endsWith("/auth/v1/logout")) {
        logoutTokens.push(authHeader);
        if (authHeader === "Bearer expired-jwt") {
          return new Response(
            JSON.stringify({ message: "session_not_found" }),
            { status: 403, headers: { "Content-Type": "application/json" } },
          );
        }
        return new Response(null, { status: 204 });
      }

      return new Response("Not Found", { status: 404 });
    };

    const adapter = new SupabaseAdminAuth({
      url: "https://example.supabase.co",
      anonKey: "anon-key-test",
      fetch: fakeFetch,
      sessionSecret: SECRET,
    });

    // Valid admin login
    const signedIn = await adapter.signIn("admin@bpm.lol", "valid-pass");
    expect(signedIn.session).toEqual({
      userId: "supa-admin-1",
      email: "admin@bpm.lol",
      role: "admin",
    });
    expect(signedIn.tokens.accessToken).toBe("jwt-admin-1");
    expect(signedIn.tokens.refreshToken).toBe("ref-admin-1");
    const proofFor = (access: string, refresh: string) =>
      sessionProof(SECRET, Math.floor(Date.now() / 1000), { access, refresh });
    const proof = signedIn.tokens.sessionProof;

    // Wrong password -> 401
    await expect(adapter.signIn("admin@bpm.lol", "wrong")).rejects.toMatchObject({
      status: 401,
      message: "Email hoặc mật khẩu quản trị không đúng.",
    });

    // Spoofed user_metadata.role = "admin" WITHOUT app_metadata.role = "admin" -> 403 + revokes session
    await expect(
      adapter.signIn("member@bpm.lol", "member-pass"),
    ).rejects.toThrow(AuthError);
    await expect(
      adapter.signIn("member@bpm.lol", "member-pass"),
    ).rejects.toMatchObject({
      status: 403,
      message: "Tài khoản này không có quyền quản trị.",
    });
    expect(logoutTokens).toContain("Bearer jwt-member-1");

    // verifyAccessToken checks app_metadata.role strictly
    expect(await adapter.verifyAccessToken("jwt-admin-1", proof)).toEqual({
      userId: "supa-admin-1",
      email: "admin@bpm.lol",
      role: "admin",
    });
    await expect(adapter.verifyAccessToken("jwt-member-1", proofFor("jwt-member-1", "r"))).rejects.toMatchObject({
      status: 403,
      message: "Tài khoản này không có quyền quản trị.",
    });
    expect(await adapter.verifyAccessToken("expired-jwt", proofFor("expired-jwt", "r"))).toBeNull();

    // refreshSession checks app_metadata.role strictly
    const refreshed = await adapter.refreshSession("ref-admin-1", proof);
    expect(refreshed?.session.userId).toBe("supa-admin-1");
    expect(refreshed?.tokens.accessToken).toBe("jwt-admin-2");
    await expect(adapter.refreshSession("ref-member-1", proofFor("a", "ref-member-1"))).rejects.toMatchObject({
      status: 403,
      message: "Tài khoản này không có quyền quản trị.",
    });
    expect(await adapter.refreshSession("bad-refresh", proofFor("a", "bad-refresh"))).toBeNull();

    // signOut revokes cleanly and ignores expired tokens without throwing
    await expect(adapter.signOut("jwt-admin-2")).resolves.toBeUndefined();
    expect(logoutTokens).toContain("Bearer jwt-admin-2");
    await expect(adapter.signOut("expired-jwt")).resolves.toBeUndefined();
    await expect(adapter.signOut(undefined)).resolves.toBeUndefined();
  });

  it("wires SupabaseAdminAuth in getAdminAuth() when env vars are set and falls back to StubAdminAuth when unset", () => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    expect(getAdminAuth()).toBeInstanceOf(StubAdminAuth);

    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon-key-value";
    expect(getAdminAuth()).toBeInstanceOf(SupabaseAdminAuth);
  });
});
