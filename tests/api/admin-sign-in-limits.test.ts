import { NextResponse } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DELETE, GET, POST } from "@/app/api/admin/session/route";
import { StubAdminAuth } from "@/lib/adapters/memory/stub-admin-auth";
import { SupabaseAdminAuth } from "@/lib/adapters/supabase/admin-auth";
import { handleAdminMutation } from "@/lib/http/admin-mutation";
import { resetServiceOverrides, setAdminAuthOverride } from "@/lib/runtime/services";

const ORIGIN = "http://localhost:3000";
const HOUR = 60 * 60 * 1000;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  resetServiceOverrides();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function stubAuth() {
  const auth = new StubAdminAuth([
    { userId: "a1", email: "admin@bpm.lol", password: "right", role: "admin" },
  ]);
  setAdminAuthOverride(auth);
  return auth;
}

const signIn = (password = "right", address = "203.0.113.7") =>
  POST(
    new Request(`${ORIGIN}/api/admin/session`, {
      method: "POST",
      headers: {
        Origin: ORIGIN,
        "Content-Type": "application/json",
        "X-Forwarded-For": `${address}, 10.0.0.1`,
      },
      body: JSON.stringify({ email: "admin@bpm.lol", password }),
    }),
  );

const cookiesOf = (response: Response) =>
  response.headers
    .getSetCookie()
    .map((header) => header.split(";")[0])
    .join("; ");

const whoAmI = (cookie: string) =>
  GET(new Request(`${ORIGIN}/api/admin/session`, { headers: { Cookie: cookie } }));

const write = (cookie: string) =>
  handleAdminMutation(
    new Request(`${ORIGIN}/api/players`, {
      method: "PUT",
      headers: { Origin: ORIGIN, "Content-Type": "application/json", Cookie: cookie },
      body: "{}",
    }),
    async () => NextResponse.json({ written: true }),
  );

const signOut = (cookie: string) =>
  DELETE(
    new Request(`${ORIGIN}/api/admin/session`, {
      method: "DELETE",
      headers: { Origin: ORIGIN, Cookie: cookie },
    }),
  );

describe("Supabase does not answer", () => {
  const user = {
    id: "a1",
    email: "admin@bpm.lol",
    app_metadata: { role: "admin" },
    user_metadata: {},
    aud: "authenticated",
    created_at: "2026-12-01T00:00:00Z",
  };
  function supabaseThat(fail: () => Promise<Response> | null) {
    setAdminAuthOverride(
      new SupabaseAdminAuth({
        url: "https://example.supabase.co",
        anonKey: "anon",
        fetch: async (input) => {
          const failure = fail();
          if (failure) return failure;
          return String(input).includes("/token")
            ? Response.json({
                access_token: "access-1",
                refresh_token: "r1",
                expires_in: 3600,
                token_type: "bearer",
                user,
              })
            : Response.json(user);
        },
      }),
    );
  }

  const failures: Array<[string, () => Promise<Response>]> = [
    ["429", async () => Response.json({ msg: "rate limit" }, { status: 429 })],
    ["500", async () => Response.json({ msg: "boom" }, { status: 500 })],
    ["503", async () => new Response("<html>", { status: 503 })],
    ["a network error", async () => Promise.reject(new TypeError("fetch failed"))],
  ];

  it.each(failures)("%s: cookies stay, a write answers 503, a sign-in says it cannot be checked", async (_, failure) => {
    let down = false;
    supabaseThat(() => (down ? failure() : null));
    const cookie = cookiesOf(await signIn());
    down = true;

    const session = await whoAmI(cookie);
    const saved = await write(cookie);
    const again = await signIn();

    expect(session.headers.getSetCookie()).toEqual([]);
    expect(saved.status).toBe(503);
    expect(saved.headers.getSetCookie()).toEqual([]);
    expect(again.status).toBe(503);
    expect(await again.json()).toEqual({
      error: "Chưa kiểm tra được đăng nhập lúc này. Vui lòng thử lại sau.",
    });
  });
});

describe("a refresh during an outage", () => {
  it("asks Supabase once, instead of retrying for half a minute", async () => {
    let refreshes = 0;
    let down = false;
    setAdminAuthOverride(
      new SupabaseAdminAuth({
        url: "https://example.supabase.co",
        anonKey: "anon",
        fetch: async (input) => {
          // The real Supabase answers 403 for an access token that has run out.
          if (down && !String(input).includes("/token")) {
            return Response.json({ error_code: "bad_jwt", msg: "expired" }, { status: 403 });
          }
          if (down) {
            refreshes += 1;
            return new Response("<html>", { status: 503 });
          }
          const user = { id: "a1", email: "admin@bpm.lol", app_metadata: { role: "admin" } };
          return String(input).includes("/token")
            ? Response.json({ access_token: "access-1", refresh_token: "r1", expires_in: 3600, token_type: "bearer", user })
            : Response.json(user);
        },
      }),
    );

    const cookie = cookiesOf(await signIn());
    down = true;
    const saved = await write(cookie);

    expect(saved.status).toBe(503);
    expect(refreshes).toBe(1);
  });
});

describe("too many failures from one address", () => {
  it("answers without asking Supabase after 10 failed sign-ins within 5 minutes", async () => {
    const auth = stubAuth();
    const asked = vi.spyOn(auth, "signIn");
    for (let i = 0; i < 10; i++) expect((await signIn("wrong")).status).toBe(401);

    const blocked = await signIn("right");

    expect(blocked.status).toBe(429);
    expect(asked).toHaveBeenCalledTimes(10);
    expect((await signIn("right", "198.51.100.9")).status).toBe(200);

    vi.advanceTimersByTime(5 * 60 * 1000);
    expect((await signIn("right")).status).toBe(200);
  });

  it("counts sign-ins that are still being checked", async () => {
    const asked = vi.spyOn(stubAuth(), "signIn");

    const answers = await Promise.all(Array.from({ length: 30 }, () => signIn("wrong")));

    expect(asked).toHaveBeenCalledTimes(10);
    expect(answers.filter((a) => a.status === 429)).toHaveLength(20);
  });

  it("counts failed refreshes too, and then leaves the cookies alone", async () => {
    const auth = stubAuth();
    const asked = vi.spyOn(auth, "refreshSession");
    const made = "bpm_admin_refresh=made-up";
    const headers = { Cookie: made, "X-Forwarded-For": "203.0.113.7" };
    const request = () => GET(new Request(`${ORIGIN}/api/admin/session`, { headers }));
    for (let i = 0; i < 10; i++) await request();

    const blocked = await request();

    expect(asked).toHaveBeenCalledTimes(10);
    expect(blocked.headers.getSetCookie()).toEqual([]);
  });
});

describe("the sign-in time in the cookies", () => {
  it("cannot be changed or left out", async () => {
    setAdminAuthOverride(
      new SupabaseAdminAuth({
        url: "https://example.supabase.co",
        anonKey: "anon",
        sessionSecret: "secret",
        fetch: async (input) => {
          const user = { id: "a1", email: "admin@bpm.lol", app_metadata: { role: "admin" } };
          return String(input).includes("/token")
            ? Response.json({ access_token: "access-1", refresh_token: "r1", expires_in: 3600, token_type: "bearer", user })
            : Response.json(user);
        },
      }),
    );
    const cookie = cookiesOf(await signIn());
    expect((await write(cookie)).status).toBe(200);

    const later = cookie.replace(/bpm_admin_since=(\d+)/, (_, time) => `bpm_admin_since=${Number(time) + 3600}`);
    const bare = cookie.replace(/; bpm_admin_since=[^;]+/, "");
    expect(later).not.toBe(cookie);
    expect(bare).not.toBe(cookie);

    expect((await write(later)).status).toBe(401);
    expect((await write(bare)).status).toBe(401);

    vi.advanceTimersByTime(8 * HOUR);
    expect((await write(cookie)).status).toBe(401);
  });
});

describe("the end of a session", () => {
  it("signing out ends it at Supabase even when the access token has run out", async () => {
    const auth = stubAuth();
    const cookie = cookiesOf(await signIn());
    const [access, refresh] = cookie.split("; ").map((pair) => pair.split("=")[1]);
    auth.expireAccessToken(access);

    await signOut(cookie);

    expect(await auth.refreshSession(refresh)).toBeNull();
  });

  it("comes 8 hours after the sign-in, however often it was refreshed", async () => {
    const auth = stubAuth();
    const first = cookiesOf(await signIn());
    auth.expireAccessToken(first.split("; ")[0].split("=")[1]);
    vi.advanceTimersByTime(8 * HOUR - 60_000);

    const refreshed = await whoAmI(first);

    expect((await refreshed.json()).authenticated).toBe(true);
    for (const header of refreshed.headers.getSetCookie()) {
      expect(header).toMatch(/Max-Age=60;/);
    }

    vi.advanceTimersByTime(60_000);
    const late = await write(cookiesOf(refreshed));
    expect(late.status).toBe(401);
    expect(late.headers.getSetCookie()[0]).toContain("Max-Age=0");
  });
});
