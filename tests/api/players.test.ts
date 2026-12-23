import { revalidatePath } from "next/cache";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET, PUT } from "@/app/api/players/route";
import { MemoryStore } from "@/lib/adapters/memory/store";
import { StubAdminAuth } from "@/lib/adapters/memory/stub-admin-auth";
import { ADMIN_ACCESS_COOKIE } from "@/lib/auth/session";
import type { Roster } from "@/lib/domain/types";
import {
  resetServiceOverrides,
  setAdminAuthOverride,
  setStoreOverride,
} from "@/lib/runtime/services";
import legacyPlayers from "../fixtures/legacy-players.json";

// The Next.js cache only exists inside a running server.
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const ROSTER = legacyPlayers as unknown as Roster;
const MINH_ID = "cad80700-5391-56f3-8e38-3e7a7a917552"; // tag "minhnc", two Riot IDs

const ADMIN = {
  userId: "admin-uuid-1",
  email: "admin@bpm.lol",
  password: "super-secret-password",
  role: "admin" as const,
};

let auth: StubAdminAuth;
let adminCookie: string;

beforeEach(async () => {
  setStoreOverride(new MemoryStore({ roster: ROSTER }));
  auth = new StubAdminAuth([ADMIN]);
  setAdminAuthOverride(auth);
  const { tokens } = await auth.signIn(ADMIN.email, ADMIN.password);
  adminCookie = `${ADMIN_ACCESS_COOKIE}=${tokens.accessToken}`;
  vi.mocked(revalidatePath).mockClear();
});

afterEach(() => {
  resetServiceOverrides();
});

async function readRoster(): Promise<Roster> {
  return (await GET()).json() as Promise<Roster>;
}

function put(
  body: Record<string, unknown>,
  headers: Record<string, string> = {},
): Promise<Response> {
  return PUT(
    new Request("https://bpm.lol/api/players", {
      method: "PUT",
      headers: {
        Origin: "https://bpm.lol",
        "Content-Type": "application/json",
        Cookie: adminCookie,
        ...headers,
      },
      body: JSON.stringify(body),
    }),
  );
}

function memberIn(roster: Roster, id: string) {
  return roster.members.find((member) => member.id === id)!;
}

describe("PUT /api/players with a Riot ID of an archived Member", () => {
  it("moves it over to the active Member", async () => {
    const archived = ROSTER.members.find((member) => member.archived)!;
    setStoreOverride(
      new MemoryStore({
        roster: {
          ...ROSTER,
          members: ROSTER.members.map((member) =>
            member.id === archived.id
              ? { ...member, accounts: ["Old#VN2", "Kept#VN2"] }
              : member,
          ),
        },
      }),
    );
    const before = await readRoster();
    const minh = memberIn(before, MINH_ID);

    const response = await put({
      id: MINH_ID,
      revision: before.revision,
      tag: minh.tag,
      accounts: [...minh.accounts, "old#vn2"],
    });

    expect(response.status).toBe(200);
    const after = await readRoster();
    expect(memberIn(after, MINH_ID).accounts).toEqual([...minh.accounts, "old#vn2"]);
    expect(memberIn(after, archived.id).accounts).toEqual(["Kept#VN2"]);
  });
});

describe("GET /api/players", () => {
  it("returns the roster to anyone, without caching", async () => {
    const response = await GET();

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const body = (await response.json()) as Roster;
    expect(Object.keys(body).sort()).toEqual(["members", "revision", "unassigned"]);
    expect(body.revision).toBe(27);
    expect(body.members).toHaveLength(22);
    expect(body.unassigned).toEqual([]);
  });

  it("answers a failed read with a general message, not the database error", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const store = new MemoryStore();
    vi.spyOn(store, "getRoster").mockRejectedValue(
      new Error('relation "players" does not exist'),
    );
    setStoreOverride(store);

    const response = await GET();

    expect(response.status).toBe(500);
    expect(await response.text()).not.toContain("relation");
    log.mockRestore();
  });
});

describe("PUT /api/players", () => {
  it("saves a profile, moves removed Riot IDs to unassigned, and refreshes every page", async () => {
    const response = await put({
      id: MINH_ID,
      revision: 27,
      tag: "##cm",
      accounts: ["Tiên kiếm Yone#VN22"],
    });

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const saved = (await response.json()) as Roster;
    expect(saved.revision).toBe(28);
    expect(memberIn(saved, MINH_ID).tag).toBe("cm");
    expect(memberIn(saved, MINH_ID).accounts).toEqual(["Tiên kiếm Yone#VN22"]);
    expect(saved.unassigned).toEqual(["Goz x KhµËŁY#9999"]);
    expect(await readRoster()).toEqual(saved);
    expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  });

  const EDIT = {
    id: MINH_ID,
    revision: 27,
    tag: "cm",
    accounts: ["Tiên kiếm Yone#VN22"],
  };

  async function expectUntouched() {
    const roster = await readRoster();
    expect(roster.revision).toBe(27);
    expect(memberIn(roster, MINH_ID).tag).toBe("minhnc");
    expect(revalidatePath).not.toHaveBeenCalled();
  }

  it("rejects a guest with 401", async () => {
    const response = await put(EDIT, { Cookie: "" });

    expect(response.status).toBe(401);
    await expectUntouched();
  });

  it("rejects a signed-in user without the Admin role with 403", async () => {
    const tokens = auth.issueNonAdminTokens({
      userId: "member-uuid-2",
      email: "member@bpm.lol",
    });
    const response = await put(EDIT, {
      Cookie: `${ADMIN_ACCESS_COOKIE}=${tokens.accessToken}`,
    });

    expect(response.status).toBe(403);
    await expectUntouched();
  });

  it.each([
    ["another origin", { Origin: "https://evil.example" }, 403],
    ["a non-JSON body", { "Content-Type": "text/plain" }, 415],
  ])("rejects %s", async (_case, headers, status) => {
    const response = await put(EDIT, headers);

    expect(response.status).toBe(status);
    await expectUntouched();
  });

  it("assigns an Unassigned Account and removes it from the list", async () => {
    await put(EDIT);

    const response = await put({
      id: "551da0c5-8dc9-5abb-8d86-6f8fecd8a7db", // Chức
      revision: 28,
      tag: "",
      accounts: ["chucneee#chucc", "Goz x KhµËŁY#9999"],
    });

    const saved = (await response.json()) as Roster;
    expect(saved.unassigned).toEqual([]);
    expect(
      memberIn(saved, "551da0c5-8dc9-5abb-8d86-6f8fecd8a7db").accounts,
    ).toEqual(["chucneee#chucc", "Goz x KhµËŁY#9999"]);
  });

  it.each([
    [
      "a tag used by another Member, ignoring letter case",
      { tag: "HUNGNH" },
      "Tag này đã gắn với Huy Hưng.",
    ],
    [
      "a Riot ID linked to another Member, in another Unicode form",
      { accounts: ["DONT LIE ME#VN2"] },
      "Dont Lie Me#vn2 đang gắn với Huy Hưng.",
    ],
    [
      "a Riot ID without a tag line",
      { accounts: ["Tiên kiếm Yone"] },
      "Nhập Riot ID theo dạng Tên#TAG.",
    ],
    [
      "an Estimated Rank below 1",
      { estimatedRank: 0 },
      "Hạng dự kiến phải là số nguyên dương.",
    ],
    [
      "an archived Member",
      { id: "manual-huynq" },
      "Hồ sơ này không thể chỉnh sửa.",
    ],
  ])("rejects %s with 400", async (_case, change, error) => {
    const response = await put({ ...EDIT, ...change });

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error });
    await expectUntouched();
  });

  it("answers a stale revision with 409 and the latest roster", async () => {
    await put(EDIT);
    vi.mocked(revalidatePath).mockClear();

    const response = await put({ ...EDIT, tag: "late" });

    expect(response.status).toBe(409);
    const body = (await response.json()) as { error: string; roster: Roster };
    expect(body.error).toBe(
      "Danh sách vừa thay đổi. Hãy mở lại hồ sơ trước khi lưu.",
    );
    expect(body.roster).toEqual(await readRoster());
    expect(body.roster.revision).toBe(28);
    expect(memberIn(body.roster, MINH_ID).tag).toBe("cm");
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("keeps the Estimated Rank when the field is left out and clears it on null", async () => {
    const chuc = {
      id: "551da0c5-8dc9-5abb-8d86-6f8fecd8a7db",
      tag: "",
      accounts: ["chucneee#chucc"],
    };

    const kept = (await (await put({ ...chuc, revision: 27 })).json()) as Roster;
    expect(memberIn(kept, chuc.id).estimatedRank).toBe(9);

    const cleared = (await (
      await put({ ...chuc, revision: 28, estimatedRank: null })
    ).json()) as Roster;
    expect(memberIn(cleared, chuc.id).estimatedRank).toBeUndefined();
  });
});
