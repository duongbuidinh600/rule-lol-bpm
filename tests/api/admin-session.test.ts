import { afterEach, describe, expect, it } from "vitest";
import { DELETE, GET, POST } from "@/app/api/admin/session/route";
import { StubAdminAuth } from "@/lib/adapters/memory/stub-admin-auth";
import {
  ADMIN_ACCESS_COOKIE,
  ADMIN_REFRESH_COOKIE,
} from "@/lib/auth/session";
import {
  resetServiceOverrides,
  setAdminAuthOverride,
} from "@/lib/runtime/services";

afterEach(() => {
  resetServiceOverrides();
});

function createTestAuth() {
  const auth = new StubAdminAuth([
    {
      userId: "admin-uuid-1",
      email: "admin@bpm.lol",
      password: "super-secret-password",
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

function extractCookieHeader(response: Response): {
  cookieHeader: string;
  values: Map<string, string>;
  rawSetCookies: string[];
} {
  const rawSetCookies = response.headers.getSetCookie();
  const values = new Map<string, string>();
  for (const header of rawSetCookies) {
    const firstPart = header.split(";")[0] ?? "";
    const eqIndex = firstPart.indexOf("=");
    if (eqIndex > 0) {
      values.set(firstPart.slice(0, eqIndex), firstPart.slice(eqIndex + 1));
    }
  }
  const cookieHeader = Array.from(values.entries())
    .map(([name, value]) => `${name}=${value}`)
    .join("; ");
  return { cookieHeader, values, rawSetCookies };
}

describe("/api/admin/session Route Handler", () => {
  it("logs in an Admin, sets 8-hour HttpOnly cookies with no-store, and confirms session on GET", async () => {
    createTestAuth();

    const loginRes = await POST(
      new Request("https://bpm.lol/api/admin/session", {
        method: "POST",
        headers: {
          Origin: "https://bpm.lol",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: "admin@bpm.lol",
          password: "super-secret-password",
        }),
      }),
    );

    expect(loginRes.status).toBe(200);
    expect(loginRes.headers.get("cache-control")).toContain("no-store");
    expect(await loginRes.json()).toEqual({
      authenticated: true,
      admin: { userId: "admin-uuid-1", email: "admin@bpm.lol" },
    });

    const { cookieHeader, values, rawSetCookies } = extractCookieHeader(loginRes);
    expect(values.get(ADMIN_ACCESS_COOKIE)).toBeTruthy();
    expect(values.get(ADMIN_REFRESH_COOKIE)).toBeTruthy();

    const accessSetCookie = rawSetCookies.find((c) =>
      c.startsWith(`${ADMIN_ACCESS_COOKIE}=`),
    );
    const refreshSetCookie = rawSetCookies.find((c) =>
      c.startsWith(`${ADMIN_REFRESH_COOKIE}=`),
    );
    expect(accessSetCookie).toBeDefined();
    expect(refreshSetCookie).toBeDefined();
    for (const cookie of [accessSetCookie!, refreshSetCookie!]) {
      expect(cookie).toContain("HttpOnly");
      expect(cookie).toMatch(/SameSite=lax/i);
      expect(cookie).toContain("Path=/");
      expect(cookie).toContain("Max-Age=28800");
      expect(cookie).toContain("Secure");
    }

    const sessionRes = await GET(
      new Request("https://bpm.lol/api/admin/session", {
        headers: { Cookie: cookieHeader },
      }),
    );
    expect(sessionRes.status).toBe(200);
    expect(sessionRes.headers.get("cache-control")).toContain("no-store");
    expect(await sessionRes.json()).toEqual({
      authenticated: true,
      admin: { userId: "admin-uuid-1", email: "admin@bpm.lol" },
    });
  });

  it("rejects wrong passwords with 401 and non-admin accounts with 403 without setting cookies", async () => {
    createTestAuth();

    const badPassRes = await POST(
      new Request("http://localhost:3000/api/admin/session", {
        method: "POST",
        headers: {
          Origin: "http://localhost:3000",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: "admin@bpm.lol",
          password: "wrong-password",
        }),
      }),
    );
    expect(badPassRes.status).toBe(401);
    expect(badPassRes.headers.get("cache-control")).toContain("no-store");
    expect(badPassRes.headers.getSetCookie()).toHaveLength(0);
    expect(await badPassRes.json()).toEqual({
      error: "Email hoặc mật khẩu quản trị không đúng.",
    });

    const nonAdminRes = await POST(
      new Request("http://localhost:3000/api/admin/session", {
        method: "POST",
        headers: {
          Origin: "http://localhost:3000",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: "member@bpm.lol",
          password: "member-password",
        }),
      }),
    );
    expect(nonAdminRes.status).toBe(403);
    expect(nonAdminRes.headers.get("cache-control")).toContain("no-store");
    expect(nonAdminRes.headers.getSetCookie()).toHaveLength(0);
    expect(await nonAdminRes.json()).toEqual({
      error: "Tài khoản này không có quyền quản trị.",
    });
  });

  it("enforces same-origin Origin (403), application/json Content-Type (415), 8 KB size limit (400), and credential validation (400)", async () => {
    createTestAuth();

    const missingOrigin = await POST(
      new Request("http://localhost:3000/api/admin/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "admin@bpm.lol",
          password: "super-secret-password",
        }),
      }),
    );
    expect(missingOrigin.status).toBe(403);

    const mismatchedOrigin = await POST(
      new Request("http://localhost:3000/api/admin/session", {
        method: "POST",
        headers: {
          Origin: "https://attacker.example",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: "admin@bpm.lol",
          password: "super-secret-password",
        }),
      }),
    );
    expect(mismatchedOrigin.status).toBe(403);

    const wrongContentType = await POST(
      new Request("http://localhost:3000/api/admin/session", {
        method: "POST",
        headers: {
          Origin: "http://localhost:3000",
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: "email=admin@bpm.lol&password=super-secret-password",
      }),
    );
    expect(wrongContentType.status).toBe(415);

    const oversized = await POST(
      new Request("http://localhost:3000/api/admin/session", {
        method: "POST",
        headers: {
          Origin: "http://localhost:3000",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: "admin@bpm.lol",
          password: "x".repeat(8200),
        }),
      }),
    );
    expect(oversized.status).toBe(400);

    const missingPassword = await POST(
      new Request("http://localhost:3000/api/admin/session", {
        method: "POST",
        headers: {
          Origin: "http://localhost:3000",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email: "admin@bpm.lol", password: "" }),
      }),
    );
    expect(missingPassword.status).toBe(400);
  });

  it("transparently refreshes an expired access token on GET and clears stale cookies when refresh fails", async () => {
    const auth = createTestAuth();

    // Unauthenticated guest check
    const guestRes = await GET(
      new Request("http://localhost:3000/api/admin/session"),
    );
    expect(guestRes.status).toBe(200);
    expect(guestRes.headers.get("cache-control")).toContain("no-store");
    expect(await guestRes.json()).toEqual({
      authenticated: false,
      admin: null,
    });

    // Sign in and expire access token
    const loginRes = await POST(
      new Request("http://localhost:3000/api/admin/session", {
        method: "POST",
        headers: {
          Origin: "http://localhost:3000",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: "admin@bpm.lol",
          password: "super-secret-password",
        }),
      }),
    );
    const initial = extractCookieHeader(loginRes);
    const initialAccess = initial.values.get(ADMIN_ACCESS_COOKIE)!;
    const initialRefresh = initial.values.get(ADMIN_REFRESH_COOKIE)!;
    auth.expireAccessToken(initialAccess);

    // GET transparently rotates tokens
    const refreshedRes = await GET(
      new Request("http://localhost:3000/api/admin/session", {
        headers: { Cookie: initial.cookieHeader },
      }),
    );
    expect(refreshedRes.status).toBe(200);
    expect(refreshedRes.headers.get("cache-control")).toContain("no-store");
    expect(await refreshedRes.json()).toEqual({
      authenticated: true,
      admin: { userId: "admin-uuid-1", email: "admin@bpm.lol" },
    });

    const rotated = extractCookieHeader(refreshedRes);
    expect(rotated.values.get(ADMIN_ACCESS_COOKIE)).toBeTruthy();
    expect(rotated.values.get(ADMIN_ACCESS_COOKIE)).not.toBe(initialAccess);
    expect(rotated.values.get(ADMIN_REFRESH_COOKIE)).not.toBe(initialRefresh);

    // Stale/invalid refresh token returns unauthenticated and clears both cookies
    const staleRes = await GET(
      new Request("http://localhost:3000/api/admin/session", {
        headers: {
          Cookie: `${ADMIN_ACCESS_COOKIE}=${initialAccess}; ${ADMIN_REFRESH_COOKIE}=${initialRefresh}`,
        },
      }),
    );
    expect(staleRes.status).toBe(200);
    expect(await staleRes.json()).toEqual({
      authenticated: false,
      admin: null,
    });
    const staleSetCookies = staleRes.headers.getSetCookie();
    expect(
      staleSetCookies.some(
        (c) => c.startsWith(`${ADMIN_ACCESS_COOKIE}=`) && c.includes("Max-Age=0"),
      ),
    ).toBe(true);
    expect(
      staleSetCookies.some(
        (c) => c.startsWith(`${ADMIN_REFRESH_COOKIE}=`) && c.includes("Max-Age=0"),
      ),
    ).toBe(true);

    // Authenticated non-admin token in cookies also resolves to authenticated: false and clears cookies
    const nonAdminTokens = auth.issueNonAdminTokens({
      userId: "member-uuid-2",
      email: "member@bpm.lol",
    });
    const nonAdminGet = await GET(
      new Request("http://localhost:3000/api/admin/session", {
        headers: {
          Cookie: `${ADMIN_ACCESS_COOKIE}=${nonAdminTokens.accessToken}; ${ADMIN_REFRESH_COOKIE}=${nonAdminTokens.refreshToken}`,
        },
      }),
    );
    expect(nonAdminGet.status).toBe(200);
    expect(await nonAdminGet.json()).toEqual({
      authenticated: false,
      admin: null,
    });
    const clearedNonAdmin = nonAdminGet.headers.getSetCookie();
    expect(
      clearedNonAdmin.some(
        (c) => c.startsWith(`${ADMIN_ACCESS_COOKIE}=`) && c.includes("Max-Age=0"),
      ),
    ).toBe(true);
  });

  it("enforces same-origin on DELETE, revokes session without requiring JSON body, and clears both cookies", async () => {
    createTestAuth();

    const loginRes = await POST(
      new Request("http://localhost:3000/api/admin/session", {
        method: "POST",
        headers: {
          Origin: "http://localhost:3000",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: "admin@bpm.lol",
          password: "super-secret-password",
        }),
      }),
    );
    const { cookieHeader } = extractCookieHeader(loginRes);

    // Cross-origin DELETE rejected
    const badOriginLogout = await DELETE(
      new Request("http://localhost:3000/api/admin/session", {
        method: "DELETE",
        headers: {
          Origin: "https://evil.example",
          Cookie: cookieHeader,
        },
      }),
    );
    expect(badOriginLogout.status).toBe(403);

    // Valid same-origin DELETE without Content-Type or body
    const logoutRes = await DELETE(
      new Request("http://localhost:3000/api/admin/session", {
        method: "DELETE",
        headers: {
          Origin: "http://localhost:3000",
          Cookie: cookieHeader,
        },
      }),
    );
    expect(logoutRes.status).toBe(200);
    expect(logoutRes.headers.get("cache-control")).toContain("no-store");
    expect(await logoutRes.json()).toEqual({
      authenticated: false,
      admin: null,
    });

    const clearedCookies = logoutRes.headers.getSetCookie();
    expect(
      clearedCookies.some(
        (c) => c.startsWith(`${ADMIN_ACCESS_COOKIE}=`) && c.includes("Max-Age=0"),
      ),
    ).toBe(true);
    expect(
      clearedCookies.some(
        (c) => c.startsWith(`${ADMIN_REFRESH_COOKIE}=`) && c.includes("Max-Age=0"),
      ),
    ).toBe(true);

    // Replaying old cookies after logout is unauthenticated
    const afterLogout = await GET(
      new Request("http://localhost:3000/api/admin/session", {
        headers: { Cookie: cookieHeader },
      }),
    );
    expect(afterLogout.status).toBe(200);
    expect(await afterLogout.json()).toEqual({
      authenticated: false,
      admin: null,
    });
  });
});
