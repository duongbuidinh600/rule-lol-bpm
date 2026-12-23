import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as signIn } from "@/app/api/admin/session/route";
import { GET as getHealth } from "@/app/api/health/route";
import { MemoryStore } from "@/lib/adapters/memory/store";
import { StubAdminAuth } from "@/lib/adapters/memory/stub-admin-auth";
import { getAdminAuth, getStore } from "@/lib/runtime/services";

const SETTINGS = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
];

beforeEach(() => {
  for (const name of SETTINGS) vi.stubEnv(name, "");
  vi.stubEnv("NEXT_PHASE", "");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("Missing Supabase settings in production", () => {
  beforeEach(() => {
    vi.stubEnv("NODE_ENV", "production");
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("fails Store access, naming the missing settings, instead of using an empty store", () => {
    expect(() => getStore()).toThrow(
      /NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY/,
    );
    expect(console.error).toHaveBeenCalledWith(
      expect.stringContaining("SUPABASE_SERVICE_ROLE_KEY"),
    );

    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    expect(() => getStore()).toThrow(/SUPABASE_SERVICE_ROLE_KEY/);
  });

  it("reports /api/health as down", async () => {
    const response = await getHealth(
      new Request("http://localhost:3000/api/health"),
    );

    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ ok: false });
  });

  it("fails Admin sign-in as a server error, not as a wrong password", async () => {
    const response = await signIn(
      new Request("http://localhost:3000/api/admin/session", {
        method: "POST",
        headers: {
          Origin: "http://localhost:3000",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email: "admin@bpm.lol", password: "secret" }),
      }),
    );

    expect(response.status).toBe(500);
    expect(() => getAdminAuth()).toThrow(/NEXT_PUBLIC_SUPABASE_ANON_KEY/);
  });

  it("still falls back while `next build` prerenders without settings", () => {
    vi.stubEnv("NEXT_PHASE", "phase-production-build");

    expect(getStore()).toBeInstanceOf(MemoryStore);
    expect(getAdminAuth()).toBeInstanceOf(StubAdminAuth);
  });
});

describe("Missing Supabase settings outside production", () => {
  it("falls back to in-memory services for local tests and development", () => {
    expect(getStore()).toBeInstanceOf(MemoryStore);
    expect(getAdminAuth()).toBeInstanceOf(StubAdminAuth);
  });
});
