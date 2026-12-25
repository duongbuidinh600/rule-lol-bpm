import { readFile } from "node:fs/promises";
import path from "node:path";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { GET, PUT } from "@/app/api/team-lineups/route";
import { MemoryStore } from "@/lib/adapters/memory/store";
import { StubAdminAuth } from "@/lib/adapters/memory/stub-admin-auth";
import { ADMIN_ACCESS_COOKIE, ADMIN_REFRESH_COOKIE } from "@/lib/auth/session";
import type { Roster } from "@/lib/domain/types";
import { revalidatePath } from "next/cache";
import type { AdminTokenPair } from "@/lib/ports/admin-auth";
import {
  resetServiceOverrides,
  setAdminAuthOverride,
  setStoreOverride,
} from "@/lib/runtime/services";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const ADMIN = {
  userId: "admin-uuid-1",
  email: "admin@bpm.lol",
  password: "super-secret-password",
  role: "admin" as const,
};

let roster: Roster;
let store: MemoryStore;
let auth: StubAdminAuth;
let tokens: AdminTokenPair;

beforeAll(async () => {
  roster = JSON.parse(
    await readFile(
      path.join(process.cwd(), "tests/fixtures/legacy-players.json"),
      "utf8",
    ),
  ) as Roster;
});

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  // 09:00 on 22/12 in Vietnam.
  vi.setSystemTime(new Date("2026-12-22T02:00:00Z"));
  store = new MemoryStore({ roster });
  setStoreOverride(store);
  auth = new StubAdminAuth([ADMIN]);
  setAdminAuthOverride(auth);
  ({ tokens } = await auth.signIn(ADMIN.email, ADMIN.password));
  vi.mocked(revalidatePath).mockClear();
});

afterEach(() => {
  resetServiceOverrides();
  vi.useRealTimers();
});

function activeIds(): string[] {
  return roster.members.filter((m) => !m.archived).map((m) => m.id);
}

function nameOf(id: string): string {
  return roster.members.find((m) => m.id === id)!.name;
}

function read(query = ""): Promise<Response> {
  return GET(new Request(`https://bpm.lol/api/team-lineups${query}`));
}

/** A valid confirmation of the first ten active Members for 22/12. */
function confirmation(overrides: Record<string, unknown> = {}) {
  const ids = activeIds();
  return {
    date: "2026-12-22",
    revision: 0,
    blue: ids.slice(0, 5),
    red: ids.slice(5, 10),
    mode: "slots",
    blueSlots: [1, 3, 6, 8, 10],
    ...overrides,
  };
}

function confirm(
  body: unknown,
  cookies: AdminTokenPair | null = tokens,
): Promise<Response> {
  return PUT(
    new Request("https://bpm.lol/api/team-lineups", {
      method: "PUT",
      headers: {
        Origin: "https://bpm.lol",
        "Content-Type": "application/json",
        ...(cookies
          ? {
              Cookie: `${ADMIN_ACCESS_COOKIE}=${cookies.accessToken}; ${ADMIN_REFRESH_COOKIE}=${cookies.refreshToken}`,
            }
          : {}),
      },
      body: JSON.stringify(body),
    }),
  );
}

function withLastRed(id: unknown) {
  return { red: [...activeIds().slice(5, 9), id] };
}

async function publishedLineup(date = "2026-12-22") {
  const body = await (await read(`?date=${date}`)).json();
  return body.lineup;
}

describe("GET /api/team-lineups", () => {
  it("answers a guest with today's Vietnam date and no lineup before one is confirmed", async () => {
    const response = await read();

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({
      today: "2026-12-22",
      date: "2026-12-22",
      lineup: null,
    });
  });

  it("returns the lineup of the requested date with the Members' current names", async () => {
    const memberIds = activeIds().slice(0, 10);
    const renamed = structuredClone(roster);
    renamed.members.find((m) => m.id === memberIds[0])!.name = "Tên mới";
    setStoreOverride(
      new MemoryStore({
        roster: renamed,
        lineups: {
          "2026-12-20": {
            blue: ["Tên cũ"],
            red: [],
            memberIds,
            mode: "custom",
            blueSlots: null,
            revision: 3,
          },
        },
      }),
    );

    const response = await read("?date=2026-12-20");

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      today: "2026-12-22",
      date: "2026-12-20",
      lineup: {
        blue: ["Tên mới", ...memberIds.slice(1, 5).map(nameOf)],
        red: memberIds.slice(5).map(nameOf),
        memberIds,
        mode: "custom",
        blueSlots: null,
        revision: 3,
      },
    });
  });

  it.each(["2026-02-30", "22/12/2026", "2026-12-1", "today", ""])(
    "rejects the date %j with 400",
    async (date) => {
      const response = await read(`?date=${encodeURIComponent(date)}`);

      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({
        error: "Ngày thi đấu chưa hợp lệ.",
      });
    },
  );
});

describe("PUT /api/team-lineups", () => {
  it("publishes an Admin's Slot split so guests see it right away", async () => {
    const body = confirmation();

    const response = await confirm(body);

    const expected = {
      blue: body.blue.map(nameOf),
      red: body.red.map(nameOf),
      memberIds: [...body.blue, ...body.red],
      mode: "slots",
      blueSlots: [1, 3, 6, 8, 10],
      revision: 1,
    };
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toMatchObject({
      date: "2026-12-22",
      lineup: expected,
    });
    expect(await publishedLineup()).toMatchObject(expected);
  });

  it.each([
    ["the previous preset", { blueSlots: [1, 3, 5, 8, 10] }, "slots", [1, 3, 5, 8, 10]],
    ["the legacy preset", { blueSlots: [1, 4, 6, 7, 10] }, "slots", [1, 4, 6, 7, 10]],
    ["no preset", { blueSlots: undefined }, "slots", [1, 3, 6, 8, 10]],
    ["no mode", { mode: undefined }, "slots", [1, 3, 6, 8, 10]],
    ["custom with null slots", { mode: "custom", blueSlots: null }, "custom", null],
    ["custom without slots", { mode: "custom", blueSlots: undefined }, "custom", null],
  ])("accepts %s", async (_case, overrides, mode, blueSlots) => {
    const response = await confirm(confirmation(overrides));

    expect(response.status).toBe(200);
    expect(await publishedLineup()).toMatchObject({ mode, blueSlots });
  });

  it("answers 401 without a session and 403 for a signed-in non-Admin", async () => {
    const guest = await confirm(confirmation(), null);
    const member = await confirm(
      confirmation(),
      auth.issueNonAdminTokens({
        userId: "member-uuid-2",
        email: "member@bpm.lol",
      }),
    );

    expect(guest.status).toBe(401);
    expect(member.status).toBe(403);
    expect(await publishedLineup()).toBeNull();
  });

  it.each([
    // 16:55 UTC is 23:55 on the same day in Vietnam, 17:05 UTC is 00:05 on the next.
    ["2026-12-22T16:55:00Z", "2026-12-22", "2026-12-23"],
    ["2026-12-22T17:05:00Z", "2026-12-23", "2026-12-22"],
  ])("at %s confirms only for %s", async (instant, today, otherDay) => {
    vi.setSystemTime(new Date(instant));
    // A session ends 8 hours after the sign-in.
    ({ tokens } = await auth.signIn(ADMIN.email, ADMIN.password));

    const wrongDay = await confirm(confirmation({ date: otherDay }));
    expect(wrongDay.status).toBe(400);
    expect(await wrongDay.json()).toEqual({
      error: "Ngày thi đấu đã đổi. Hãy tải lại trang để chốt đội hình hôm nay.",
    });

    expect((await (await read()).json()).today).toBe(today);
    const response = await confirm(confirmation({ date: today }));
    expect(response.status).toBe(200);
    expect(await publishedLineup(today)).toMatchObject({ revision: 1 });
    expect(await publishedLineup(otherDay)).toBeNull();
  });

  const unknownMembers =
    "Cần 10 thành viên khác nhau trong danh sách hiện tại.";
  const wrongSize = "Mỗi đội cần đúng 5 người.";
  const badSlots = "Suất chia đội không hợp lệ.";

  it.each([
    ["an archived Member", () => withLastRed("manual-huynq"), unknownMembers],
    ["an unknown Member", () => withLastRed("nobody"), unknownMembers],
    ["a Member twice", () => withLastRed(activeIds()[0]), unknownMembers],
    ["an id that is not text", () => withLastRed(7), unknownMembers],
    ["four Blue Members", () => ({ blue: activeIds().slice(0, 4) }), wrongSize],
    ["no Red team", () => ({ red: undefined }), wrongSize],
    ["an unknown preset", () => ({ blueSlots: [1, 2, 3, 4, 5] }), badSlots],
    ["slots on a custom split", () => ({ mode: "custom" }), badSlots],
    ["an unknown mode", () => ({ mode: "random" }), badSlots],
  ])("rejects %s with 400", async (_case, overrides, error) => {
    const response = await confirm(confirmation(overrides()));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error });
    expect(await publishedLineup()).toBeNull();
  });

  it("answers a stale revision with 409 and the lineup confirmed in the meantime", async () => {
    await confirm(confirmation());

    const stale = await confirm(
      confirmation({ mode: "custom", blueSlots: null }),
    );

    expect(stale.status).toBe(409);
    expect(stale.headers.get("cache-control")).toBe("no-store");
    expect(await stale.json()).toMatchObject({
      error: "Đội hình đã thay đổi. Hãy xem bản đã chốt trước khi cập nhật.",
      today: "2026-12-22",
      lineup: { revision: 1, mode: "slots" },
    });
    expect(await publishedLineup()).toMatchObject({ revision: 1 });

    const retry = await confirm(
      confirmation({ revision: 1, mode: "custom", blueSlots: null }),
    );
    expect(retry.status).toBe(200);
    expect(await publishedLineup()).toMatchObject({
      revision: 2,
      mode: "custom",
    });
  });

  it("revalidates /chia-team after a confirmation, and only then", async () => {
    await confirm(confirmation({ date: "2026-12-21" }));
    expect(revalidatePath).not.toHaveBeenCalled();

    await confirm(confirmation());
    expect(revalidatePath).toHaveBeenCalledWith("/chia-team");
  });
});

describe("Thursday score split", () => {
  const date = "2026-12-31";
  const ids = () => activeIds().slice(0,10);

  beforeEach(async () => {
    vi.setSystemTime(new Date("2026-12-30T17:01:00Z"));
    ({ tokens } = await auth.signIn(ADMIN.email, ADMIN.password));
    await store.upsertDailyLineup(
      { date: "2026-12-29", revision: 0, blue: ids().slice(0,5), red: ids().slice(5) },
      ADMIN.userId, "2026-12-29",
    );
  });

  it("rejects a Thursday split when an official score is missing",async () => {
    const response=await confirm(confirmation({date}));
    expect(response.status).toBe(400);
    expect((await response.json()).error).toContain("điểm BXH chính thức");
    expect(await publishedLineup(date)).toBeNull();
  });

  it("recomputes the split from standings and freezes the scores for guests",async () => {
    // All ten official scores are zero after attendance. Tuesday breaks the tie.
    const standings = ids().map((id,i)=>({
      id, name:nameOf(id), rank:i+1, rankBefore:null, initial:null, scoreBefore:0,
      score:10-i, attendance:{reference:10, penalty:10-i, finalScore:0},
      games:5, pending:false,
    }));
    const latest = vi.spyOn(store,"getLatestStandings").mockResolvedValue({
      date:"2026-12-29",matchId:"prev",standings,
    });
    const context=await (await read()).json();
    expect(context.tuesdayIds).toEqual(ids());
    const blue=[0,1,2,5,6].map(i=>ids()[i]);
    const red=[3,4,7,8,9].map(i=>ids()[i]);
    const body=confirmation({date,mode:"custom",blueSlots:null,blue,red,scores:Array(10).fill(0)});

    for (const bad of [
      confirmation({date}),
      {...body,blue:red,red:blue},
      {...body,blue:ids().slice(0,5),red:ids().slice(5)},
      {...body,scores:Array(10).fill(10)},
    ]) expect((await confirm(bad)).status).toBe(400);
    expect(await publishedLineup(date)).toBeNull();
    const response=await confirm({...body,balance:{gap:1000}});
    expect(response.status).toBe(200);
    const saved=await response.json();
    expect(saved.tuesdayIds).toEqual(ids());
    expect(saved.lineup.balance).toMatchObject({
      gap:0,blueTotal:0,redTotal:0,tiedSplits:126,repeatedPairs:8,
    });
    expect(saved.lineup.balance.players).toHaveLength(10);
    expect((await confirm(body)).status).toBe(409);
    latest.mockResolvedValue(null);
    expect((await publishedLineup(date)).balance).toEqual(saved.lineup.balance);
  });
});
