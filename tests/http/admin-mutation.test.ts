import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { StubAdminAuth } from "@/lib/adapters/memory/stub-admin-auth";
import { ADMIN_ACCESS_COOKIE, ADMIN_REFRESH_COOKIE } from "@/lib/auth/session";
import { handleAdminMutation } from "@/lib/http/admin-mutation";
import { noStoreJson } from "@/lib/http/guards";
import type { AdminTokenPair } from "@/lib/ports/admin-auth";
import { StoreConflictError, StoreValidationError } from "@/lib/ports/errors";
import {
  resetServiceOverrides,
  setAdminAuthOverride,
} from "@/lib/runtime/services";

const ADMIN = {
  userId: "admin-uuid-1",
  email: "admin@bpm.lol",
  password: "super-secret-password",
  role: "admin" as const,
};

let auth: StubAdminAuth;
let tokens: AdminTokenPair;

beforeEach(async () => {
  auth = new StubAdminAuth([ADMIN]);
  setAdminAuthOverride(auth);
  ({ tokens } = await auth.signIn(ADMIN.email, ADMIN.password));
});

afterEach(() => {
  resetServiceOverrides();
  vi.restoreAllMocks();
});

function writeRequest(
  options: {
    cookies?: AdminTokenPair | null;
    headers?: Record<string, string>;
  } = {},
): Request {
  const cookies = options.cookies === undefined ? tokens : options.cookies;
  return new Request("https://bpm.lol/api/example", {
    method: "PUT",
    headers: {
      Origin: "https://bpm.lol",
      "Content-Type": "application/json",
      ...(cookies
        ? {
            Cookie: `${ADMIN_ACCESS_COOKIE}=${cookies.accessToken}; ${ADMIN_REFRESH_COOKIE}=${cookies.refreshToken}`,
          }
        : {}),
      ...options.headers,
    },
    body: JSON.stringify({ value: 1 }),
  });
}

describe("handleAdminMutation", () => {
  it("gives the write the parsed body and the verified Admin, and returns its response", async () => {
    const response = await handleAdminMutation(
      writeRequest(),
      async (body, admin) => noStoreJson({ body, by: admin.userId }),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      body: { value: 1 },
      by: ADMIN.userId,
    });
  });

  it.each([
    ["another origin", { headers: { Origin: "https://evil.example" } }, 403],
    ["a non-JSON body", { headers: { "Content-Type": "text/plain" } }, 415],
    ["no Admin session", { cookies: null }, 401],
  ])("rejects %s before the write runs", async (_case, options, status) => {
    const write = vi.fn();
    const response = await handleAdminMutation(writeRequest(options), write);

    expect(response.status).toBe(status);
    expect(write).not.toHaveBeenCalled();
  });

  it("rejects a signed-in user without the Admin role with 403", async () => {
    const write = vi.fn();
    const cookies = auth.issueNonAdminTokens({
      userId: "member-uuid-2",
      email: "member@bpm.lol",
    });
    const response = await handleAdminMutation(writeRequest({ cookies }), write);

    expect(response.status).toBe(403);
    expect(write).not.toHaveBeenCalled();
  });

  it.each([
    ["a successful write", async () => noStoreJson({ ok: true }), 200],
    [
      "a rejected write",
      async () => {
        throw new StoreConflictError("Quỹ vừa thay đổi.");
      },
      409,
    ],
  ])("keeps the refreshed cookies on %s", async (_case, write, status) => {
    auth.expireAccessToken(tokens.accessToken);
    const response = await handleAdminMutation(writeRequest(), write);

    expect(response.status).toBe(status);
    const setCookies = response.headers.getSetCookie().join("\n");
    expect(setCookies).toMatch(new RegExp(`${ADMIN_ACCESS_COOKIE}=stub-access-2`));
    expect(setCookies).toMatch(
      new RegExp(`${ADMIN_REFRESH_COOKIE}=stub-refresh-2`),
    );
  });

  it("answers a stale revision with 409 and the latest roster", async () => {
    const roster = { revision: 28, members: [], unassigned: [] };
    const response = await handleAdminMutation(writeRequest(), async () => {
      throw new StoreConflictError("Danh sách vừa thay đổi.", { roster });
    });

    expect(response.status).toBe(409);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({
      error: "Danh sách vừa thay đổi.",
      roster,
    });
  });

  it("answers invalid data with 400 and the validation message", async () => {
    const response = await handleAdminMutation(writeRequest(), async () => {
      throw new StoreValidationError("Mỗi đội cần đúng 5 người.");
    });

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "Mỗi đội cần đúng 5 người." });
  });

  it("answers an unexpected failure with 500 and logs it without sending its text", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const failure = new Error('duplicate key value violates "players_pkey"');
    const response = await handleAdminMutation(writeRequest(), async () => {
      throw failure;
    });

    expect(response.status).toBe(500);
    expect(await response.text()).not.toContain("players_pkey");
    expect(log).toHaveBeenCalledWith(expect.any(String), failure);
  });

  it("answers with 500 JSON when the session check itself fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(auth, "verifyAccessToken").mockRejectedValue(new Error("offline"));
    const write = vi.fn();
    const response = await handleAdminMutation(writeRequest(), write);

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: expect.any(String) });
    expect(write).not.toHaveBeenCalled();
  });
});
