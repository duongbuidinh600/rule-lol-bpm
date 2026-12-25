import { readFile } from "node:fs/promises";
import path from "node:path";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { GET, OPTIONS, POST } from "@/app/api/mcp/route";
import { MemoryStore } from "@/lib/adapters/memory/store";
import type {
  DailyLineup,
  Match,
  Roster,
  SessionReview,
} from "@/lib/domain/types";
import {
  resetServiceOverrides,
  setStoreOverride,
} from "@/lib/runtime/services";

const FIXTURES_DIR = path.resolve(process.cwd(), "tests/fixtures");

let history: Match[];
let roster: Roster;
let reviews: Record<string, SessionReview>;

async function readFixture<T>(name: string): Promise<T> {
  return JSON.parse(await readFile(path.join(FIXTURES_DIR, name), "utf8")) as T;
}

beforeAll(async () => {
  [history, roster, reviews] = await Promise.all([
    readFixture<Match[]>("legacy-history.json"),
    readFixture<Roster>("legacy-players.json"),
    readFixture<Record<string, SessionReview>>("legacy-reviews.json"),
  ]);
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-22T03:00:00Z"));
  setStoreOverride(new MemoryStore({ roster, matches: history, reviews }));
});

afterEach(() => {
  resetServiceOverrides();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const idOf = (name: string) => roster.members.find((m) => m.name === name)!.id;

const BLUE = ["HAShinichi", "Sơn", "Huy Hưng", "Hùng", "MinhNC"];
const RED = ["Dương", "Hải", "Sỹ Huy", "Lâm", "Đạt"];

function lineupOn(date: string): DailyLineup {
  return {
    blue: BLUE,
    red: RED,
    memberIds: [...BLUE, ...RED].map(idOf),
    mode: "slots",
    blueSlots: [1, 3, 5, 8, 10],
    revision: 3,
    updatedAt: `${date}T12:00:00.000Z`,
  };
}

interface RpcResponse {
  result?: any;
  error?: { code: number; message: string };
}

/** Sends one JSON-RPC request the way a Streamable HTTP client does. */
async function rpc(method: string, params: object = {}): Promise<RpcResponse> {
  const response = await POST(
    new Request("http://localhost:3000/api/mcp", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    }),
  );
  const body = await response.text();
  const json = response.headers
    .get("content-type")
    ?.includes("text/event-stream")
    ? body
        .split("\n")
        .find((line) => line.startsWith("data:"))!
        .slice(5)
    : body;
  return JSON.parse(json) as RpcResponse;
}

async function callTool(name: string, args: object = {}) {
  const { result, error } = await rpc("tools/call", { name, arguments: args });
  if (error) throw new Error(error.message);
  const text: string = result.content[0].text;
  return {
    isError: result.isError === true,
    text,
    /** Parsed payload. Only schema rejections are plain text. */
    get data(): any {
      return JSON.parse(text);
    },
  };
}

// Official Ranks on 17/12: Dương 1, Sỹ Huy 2, HAShinichi 3, Huy Hưng 4, Sơn 5,
// Lâm 6, Hải 7, Đạt 10, MinhNC 12. Chức has only an Estimated Rank of 9.
const ATTENDEES = [
  "minhnc",
  "Hirosi#ltd02",
  "#duongbd",
  "Chức",
  "penaldo#haild",
  "Lâm",
  "sontl",
  "Huy Hưng",
  "anhvh",
  "huyns1",
];

const namesOf = (slots: Array<{ name: string }>) => slots.map((s) => s.name);

describe("/api/mcp over Streamable HTTP", () => {
  it("initializes without credentials and tells the agent what the group terms mean", async () => {
    const { result } = await rpc("initialize", {
      protocolVersion: "2025-06-18",
      capabilities: {},
      clientInfo: { name: "seam-test", version: "1.0.0" },
    });

    expect(result.serverInfo.name).toBe("bpm-lol-mcp");
    expect(result.capabilities.tools).toBeDefined();
    for (const term of ["Official Rank", "Estimated Rank", "Slot"]) {
      expect(result.instructions).toContain(term);
    }
  });

  it("list_members returns every active Member and the latest Session date", async () => {
    const { isError, data } = await callTool("list_members");

    expect(isError).toBe(false);
    expect(data.latestSessionDate).toBe("2026-12-17");
    expect(data.members).toHaveLength(20);
    expect(data.members).toContainEqual({
      id: "cad80700-5391-56f3-8e38-3e7a7a917552",
      name: "MinhNC",
      tag: "minhnc",
      accounts: ["Tiên kiếm Yone#VN22", "Goz x KhµËŁY#9999"],
      roles: [],
    });
    expect(data.members.map((m: any) => m.id)).not.toContain("manual-huynq");
  });

  it("lists exactly four read-only tools that explain the group terms", async () => {
    const { result } = await rpc("tools/list");

    expect(result.tools.map((t: any) => t.name)).toEqual([
      "list_members",
      "get_member_details",
      "get_daily_lineup",
      "prepare_team_split",
    ]);
    expect(result.tools.every((t: any) => t.annotations.readOnlyHint)).toBe(
      true,
    );
    const split = result.tools.at(-1);
    for (const term of ["Official Rank", "Estimated Rank", "Slot"]) {
      expect(split.description).toContain(term);
    }
    expect(Object.keys(split.inputSchema.properties)).toEqual([
      "players",
      "blueSlots",
      "recentMatches",
    ]);
  });

  it("lets browser-based clients connect: preflight and CORS headers, no sessions", async () => {
    const preflight = OPTIONS();
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get("access-control-allow-origin")).toBe("*");
    expect(preflight.headers.get("access-control-allow-methods")).toBe(
      "GET, POST, OPTIONS",
    );
    expect(preflight.headers.get("access-control-allow-headers")).toBe("*");

    // Stateless serving has no server-to-client stream to open.
    const get = await GET(new Request("http://localhost:3000/api/mcp"));
    expect(get.status).toBe(405);
    expect(get.headers.get("access-control-allow-origin")).toBe("*");

    const post = await POST(
      new Request("http://localhost:3000/api/mcp", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json, text/event-stream",
        },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
      }),
    );
    expect(post.headers.get("access-control-allow-origin")).toBe("*");
    expect(post.headers.get("mcp-session-id")).toBeNull();
  });

  it("get_member_details resolves ids, tags, names and Riot IDs into internal profiles", async () => {
    const { data } = await callTool("get_member_details", {
      players: [
        "#DUONGBD",
        "penaldo#haild",
        "0c709e41-55d3-5e75-aebf-57747b783199",
        "Chức".normalize("NFD"),
      ],
    });

    expect(data.unmatched).toEqual([]);
    expect(data.ambiguous).toEqual([]);
    expect(data.memberProfiles.map((p: any) => p.name)).toEqual([
      "Dương",
      "Hải",
      "HAShinichi",
      "Chức",
    ]);
    const [duong, , , chuc] = data.memberProfiles;
    expect(duong).toMatchObject({
      officialRank: 1,
      estimatedRank: null,
      score: 8.67,
      games: 6,
    });
    expect(duong.recentForm).toHaveLength(6);
    expect(duong.roleStats.length).toBeGreaterThan(0);
    expect(duong.championStats.length).toBeGreaterThan(0);
    expect(duong.recentMatches).toHaveLength(6);
    expect(duong.recentMatches[0].matchId).toBe("VN2-1675188370");
    expect(duong.latestSessionReview.date).toBe("2026-12-17");
    expect(chuc).toMatchObject({
      officialRank: null,
      estimatedRank: 9,
      games: 0,
    });
  });

  it("get_member_details honors recentMatches and profiles a Member named twice once", async () => {
    const { data } = await callTool("get_member_details", {
      players: ["duongbd", "Dương"],
      recentMatches: 2,
    });

    expect(data.memberProfiles).toHaveLength(1);
    expect(data.memberProfiles[0].recentMatches).toHaveLength(2);
  });

  it("keeps profiles bounded as the Match history grows", async () => {
    // Thirteen Matches in which Dương plays Champ01..Champ12, then Champ12 again.
    const base = history.at(-1)!;
    const long: Match[] = Array.from({ length: 13 }, (_, i) => ({
      ...base,
      id: `VN2-${i}`,
      seq: i + 1,
      players: base.players.map((p) =>
        p.name === "duongdayroyy#1838"
          ? {
              ...p,
              champion: `Champ${String(Math.min(i + 1, 12)).padStart(2, "0")}`,
            }
          : p,
      ),
    }));
    setStoreOverride(new MemoryStore({ roster, matches: long }));

    const { data } = await callTool("get_member_details", {
      players: ["duongbd"],
    });
    const [profile] = data.memberProfiles;
    const champions = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(
      (n) => `Champ${String(n).padStart(2, "0")}`,
    );

    // One Member asked for by name: every champion's statistics.
    expect(profile.championStats.map((c: any) => c.champion)).toEqual(champions);
    expect(profile.otherChampions).toEqual([]);

    // Ten profiles at once: the six most played, and the rest by name.
    const split = await callTool("prepare_team_split", { players: ATTENDEES });
    const inSplit = split.data.memberProfiles.find((p: any) => p.id === profile.id);
    expect(inSplit.championStats.map((c: any) => c.champion)).toEqual(
      champions.slice(0, 6),
    );
    expect(inSplit.otherChampions).toEqual(champions.slice(6));
    expect(profile.roleStats[0].games).toBe(13);
    expect(profile.roleStats[0].grades).toHaveLength(10);
    // The score line and the result are each said once.
    const [recent] = profile.recentMatches;
    expect(recent.kda).toMatch(/^\d+\/\d+\/\d+$/);
    expect(recent).toHaveProperty("won");
    for (const repeated of ["kills", "deaths", "assists", "winner"]) {
      expect(recent).not.toHaveProperty(repeated);
    }
  });

  it("get_member_details suggests candidates instead of guessing", async () => {
    // "Sơn" is one Member's name and, here, another Member's tag.
    const clashing: Roster = {
      ...roster,
      members: roster.members.map((m) =>
        m.name === "Hùng" ? { ...m, tag: "Sơn" } : m,
      ),
    };
    setStoreOverride(new MemoryStore({ roster: clashing, matches: history }));

    const { isError, data } = await callTool("get_member_details", {
      players: ["Sơn", "duongbdd", "duongbd"],
    });

    expect(isError).toBe(false);
    expect(data.memberProfiles.map((p: any) => p.name)).toEqual(["Dương"]);
    expect(data.ambiguous).toHaveLength(1);
    expect(data.ambiguous[0].input).toBe("Sơn");
    expect(data.ambiguous[0].candidates.map((c: any) => c.name).sort()).toEqual(
      ["Hùng", "Sơn"],
    );
    expect(data.unmatched[0].input).toBe("duongbdd");
    expect(data.unmatched[0].suggestions[0].name).toBe("Dương");
  });

  it.each([
    ["no players", { players: [] }, "1 to 20"],
    ["21 players", { players: Array(21).fill("duongbd") }, "1 to 20"],
    ["0 recent Matches", { players: ["duongbd"], recentMatches: 0 }, "1 to 10"],
    [
      "11 recent Matches",
      { players: ["duongbd"], recentMatches: 11 },
      "1 to 10",
    ],
  ])(
    "get_member_details rejects %s with the allowed range",
    async (_case, args, range) => {
      const { isError, text } = await callTool("get_member_details", args);

      expect(isError).toBe(true);
      expect(text).toContain(range);
    },
  );

  it("get_daily_lineup defaults to today in Vietnam time", async () => {
    setStoreOverride(
      new MemoryStore({
        roster,
        lineups: { "2026-12-23": lineupOn("2026-12-23") },
      }),
    );
    // 18:30 UTC on the 22nd is already the 23rd in Asia/Ho_Chi_Minh.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-22T18:30:00Z"));

    const { data } = await callTool("get_daily_lineup");

    expect(data).toEqual({
      today: "2026-12-23",
      date: "2026-12-23",
      lineup: { ...lineupOn("2026-12-23"), date: "2026-12-23" },
    });
  });

  it("get_daily_lineup reads another date and answers null when nothing was confirmed", async () => {
    setStoreOverride(
      new MemoryStore({
        roster,
        lineups: { "2026-12-12": lineupOn("2026-12-12") },
      }),
    );

    const past = await callTool("get_daily_lineup", { date: "2026-12-12" });
    const empty = await callTool("get_daily_lineup", { date: "2026-12-13" });

    expect(past.data.date).toBe("2026-12-12");
    expect(past.data.lineup.blue).toEqual(BLUE);
    expect(empty.data).toMatchObject({ date: "2026-12-13", lineup: null });
  });

  it.each(["2026-02-30", "17/12/2026", "today"])(
    "get_daily_lineup rejects the date %s and names the expected format",
    async (date) => {
      const { isError, text } = await callTool("get_daily_lineup", { date });

      expect(isError).toBe(true);
      expect(text).toContain("YYYY-MM-DD");
    },
  );

  it("prepare_team_split returns ten profiles, the Reference Split and guidance", async () => {
    const { isError, data } = await callTool("prepare_team_split", {
      players: ATTENDEES,
    });

    expect(isError).toBe(false);
    const { referenceSplit, memberProfiles, guidance } = data;
    expect(namesOf(referenceSplit.order)).toEqual([
      "Dương",
      "Sỹ Huy",
      "HAShinichi",
      "Huy Hưng",
      "Sơn",
      "Lâm",
      "Hải",
      "Chức",
      "Đạt",
      "MinhNC",
    ]);
    expect(namesOf(referenceSplit.blue)).toEqual([
      "Dương",
      "HAShinichi",
      "Lâm",
      "Chức",
      "MinhNC",
    ]);
    expect(namesOf(referenceSplit.red)).toEqual([
      "Sỹ Huy",
      "Huy Hưng",
      "Sơn",
      "Hải",
      "Đạt",
    ]);
    expect(referenceSplit.blueSlots).toEqual([1, 3, 6, 8, 10]);
    expect(referenceSplit.order[7]).toEqual({
      id: idOf("Chức"),
      name: "Chức",
      slot: 8,
      rank: 9,
      estimated: true,
    });
    expect(referenceSplit.markdownTable).toBe(
      [
        "| Đội Xanh   | Đội Đỏ   |",
        "| ---------- | -------- |",
        "| Dương      | Sỹ Huy   |",
        "| HAShinichi | Huy Hưng |",
        "| Lâm        | Sơn      |",
        "| Chức       | Hải      |",
        "| MinhNC     | Đạt      |",
      ].join("\n"),
    );
    // Profiles follow the Slot order so the two can be read side by side.
    expect(namesOf(memberProfiles)).toEqual(namesOf(referenceSplit.order));
    expect(memberProfiles[0].recentMatches).toHaveLength(6);
    expect(data.todayLineup).toBeNull();
    expect(guidance.primaryBasis).toBe("memberProfiles");
    expect(guidance.referenceOnly).toBe("referenceSplit");
    expect(guidance.steps.join(" ")).toContain("solo-queue");
  });

  it("uses Thursday score balance and rejects Estimated Ranks", async () => {
    vi.setSystemTime(new Date("2026-12-23T17:00:00Z"));
    const missing = await callTool("prepare_team_split", { players: ATTENDEES });
    expect(missing.isError).toBe(true);
    expect(missing.text).toContain("Chức");
    const { data } = await callTool("prepare_team_split", {
      players: [...BLUE, ...RED],
    });
    expect(data.referenceSplit.balance.players).toHaveLength(10);
    expect(data.guidance.primaryBasis).toBe("referenceSplit.balance");
  });

  it("prepare_team_split accepts the legacy Slots and reports today's lineup", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-22T03:00:00Z"));
    setStoreOverride(
      new MemoryStore({
        roster,
        matches: history,
        lineups: { "2026-12-22": lineupOn("2026-12-22") },
      }),
    );

    const { data } = await callTool("prepare_team_split", {
      players: ATTENDEES,
      blueSlots: [1, 4, 6, 7, 10],
      recentMatches: 1,
    });

    expect(namesOf(data.referenceSplit.blue)).toEqual([
      "Dương",
      "Huy Hưng",
      "Lâm",
      "Hải",
      "MinhNC",
    ]);
    expect(data.memberProfiles[0].recentMatches).toHaveLength(1);
    expect(data.todayLineup.blue).toEqual(BLUE);
  });

  it("prepare_team_split warns about attendees without any rank", async () => {
    const unranked: Roster = {
      ...roster,
      members: roster.members.map((m) =>
        m.name === "Chức" ? { ...m, estimatedRank: null } : m,
      ),
    };
    setStoreOverride(new MemoryStore({ roster: unranked, matches: history }));

    const { data } = await callTool("prepare_team_split", {
      players: ATTENDEES,
    });

    expect(data.referenceSplit.order[9]).toMatchObject({
      name: "Chức",
      rank: null,
    });
    expect(data.guidance.unrankedAttendees).toEqual(["Chức"]);
  });

  it.each([
    {
      case: "9 attendees",
      players: ATTENDEES.slice(1),
      expected: { receivedCount: 9, unmatched: [], duplicates: [] },
    },
    {
      case: "11 attendees",
      players: [...ATTENDEES, "Tấn"],
      expected: { receivedCount: 11, unmatched: [], duplicates: [] },
    },
    {
      case: "a Member listed twice",
      players: [...ATTENDEES.slice(1), "duongdayroyy#1838"],
      expected: {
        receivedCount: 10,
        duplicates: [
          { memberName: "Dương", inputs: ["#duongbd", "duongdayroyy#1838"] },
        ],
      },
    },
    {
      case: "an unknown attendee",
      players: [...ATTENDEES.slice(1), "minhnk"],
      expected: {
        receivedCount: 10,
        unmatched: [{ input: "minhnk", suggestions: [{ name: "MinhNC" }] }],
      },
    },
  ])(
    "prepare_team_split refuses $case without guessing",
    async ({ players, expected }) => {
      const { isError, data } = await callTool("prepare_team_split", {
        players,
      });

      expect(isError).toBe(true);
      expect(data).toMatchObject({ requiredCount: 10, ...expected });
      expect(data.error).toBeTruthy();
      expect(data.referenceSplit).toBeUndefined();
      expect(data.memberProfiles).toBeUndefined();
    },
  );

  it("prepare_team_split lists who else could be the missing attendee", async () => {
    const { data } = await callTool("prepare_team_split", {
      players: ATTENDEES.slice(1),
    });

    expect(data.matched).toContainEqual({
      input: "#duongbd",
      id: idOf("Dương"),
      name: "Dương",
    });
    expect(data.otherMembers).toHaveLength(11);
    expect(namesOf(data.otherMembers)).toContain("MinhNC");
    expect(namesOf(data.otherMembers)).not.toContain("Dương");
  });

  it("prepare_team_split reports an ambiguous attendee with every candidate", async () => {
    const clashing: Roster = {
      ...roster,
      members: roster.members.map((m) =>
        m.name === "Hùng" ? { ...m, tag: "Lâm" } : m,
      ),
    };
    setStoreOverride(new MemoryStore({ roster: clashing, matches: history }));

    const { isError, data } = await callTool("prepare_team_split", {
      players: ATTENDEES,
    });

    expect(isError).toBe(true);
    expect(data.ambiguous).toHaveLength(1);
    expect(namesOf(data.ambiguous[0].candidates).sort()).toEqual([
      "Hùng",
      "Lâm",
    ]);
  });

  it.each([
    [
      "other Slots",
      { players: ATTENDEES, blueSlots: [1, 2, 3, 4, 5] },
      "[1,3,6,8,10]",
    ],
    ["21 entries", { players: Array(21).fill("duongbd") }, "10 Members"],
  ])(
    "prepare_team_split rejects %s and says what is allowed",
    async (_case, args, allowed) => {
      const { isError, text } = await callTool("prepare_team_split", args);

      expect(isError).toBe(true);
      expect(text).toContain(allowed);
    },
  );

  it.each([
    ["list_members", {}],
    ["get_member_details", { players: ["duongbd"] }],
    ["get_daily_lineup", {}],
    ["prepare_team_split", { players: ATTENDEES }],
  ])(
    "%s answers a failed Store call without raw database text",
    async (name, args) => {
      const failure = new Error('relation "public.players" does not exist');
      const store = new MemoryStore();
      vi.spyOn(store, "getRoster").mockRejectedValue(failure);
      vi.spyOn(store, "getDailyLineup").mockRejectedValue(failure);
      setStoreOverride(store);
      const log = vi.spyOn(console, "error").mockImplementation(() => {});

      const { isError, text } = await callTool(name, args);

      expect(isError).toBe(true);
      expect(text).not.toContain("relation");
      expect(text).toContain("try again");
      expect(log).toHaveBeenCalledWith(expect.any(String), failure);
    },
  );

  it("never sends the Team Fund, archived Members or solo-queue ranks", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-22T03:00:00Z"));
    // Lâm has Match history and a place in today's lineup when he is archived.
    setStoreOverride(
      new MemoryStore({
        roster: {
          ...roster,
          members: roster.members.map((m) =>
            m.name === "Lâm" ? { ...m, archived: true } : m,
          ),
        },
        matches: history,
        reviews,
        lineups: { "2026-12-22": lineupOn("2026-12-22") },
        fund: {
          balance: 7654321,
          revision: 4,
          updatedAt: "2026-12-20T00:00:00.000Z",
        },
      }),
    );
    const attendees = ATTENDEES.map((name) => (name === "Lâm" ? "Tấn" : name));
    const activeNames = roster.members
      .filter((m) => !m.archived && m.name !== "Lâm")
      .map((m) => m.name);

    const calls = await Promise.all([
      callTool("list_members"),
      callTool("get_member_details", { players: activeNames.slice(0, 19) }),
      callTool("get_member_details", { players: ["Lâm", "HuyNQ (hồ sơ tạm)"] }),
      callTool("get_daily_lineup"),
      callTool("prepare_team_split", { players: attendees }),
      callTool("prepare_team_split", { players: ATTENDEES }),
      callTool("prepare_team_split", { players: ["lam"] }),
    ]);

    expect(calls.map((c) => c.isError)).toEqual([
      false,
      false,
      false,
      false,
      false,
      true,
      true,
    ]);
    // Echoing back what the agent itself typed is not a disclosure.
    const sent = calls
      .map((c) => c.text.replace(/"input":"[^"]*"/g, ""))
      .join("\n")
      .replace(/"inputs":\[[^\]]*\]/g, "");
    for (const secret of [
      "Lâm",
      "Lào gì cũng tôn",
      idOf("Lâm"),
      "hồ sơ tạm",
      "manual-huynq",
      "manual-nguyen-duc-anh",
      "7654321",
      "Số dư",
    ]) {
      expect(sent).not.toContain(secret);
    }
    expect(sent).not.toMatch(
      /"[a-z_]*(solo|tier|division|league|fund|balance)[a-z_]*":/i,
    );
  });
});
