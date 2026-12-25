import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/mcp/admin/route";
import { POST as PUBLIC_POST } from "@/app/api/mcp/route";
import { MemoryStore } from "@/lib/adapters/memory/store";
import { runLedgerExport } from "@/lib/cli/export-ledger";
import { prepareHistoryImport, runHistoryImport } from "@/lib/cli/import-history";
import { sourceFingerprint } from "@/lib/domain/analysis";
import type { Match, Roster } from "@/lib/domain/types";
import { resetServiceOverrides, setStoreOverride } from "@/lib/runtime/services";
import { ledgerRoster } from "../domain/real-ledger";
import { LEDGER_BEFORE, recordedMatches, replays } from "../scoring/replay-fixture";

const revalidatePath = vi.hoisted(() => vi.fn());
vi.mock("next/cache", () => ({ revalidatePath }));

const TOKEN = "test-token-that-is-long-enough-0123456789";
const [FIRST, SECOND] = ["VN2-1679963552", "VN2-1679990803"];
const DATE = "2026-12-22";

let store: MemoryStore;
let roster: Roster;

function storeAfter(ledger: string): MemoryStore {
  return new MemoryStore({ roster, matches: prepareHistoryImport(ledger, roster).matches });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-23T03:00:00Z") });
  vi.stubEnv("MCP_ADMIN_TOKEN", TOKEN);
  revalidatePath.mockReset();
  roster = ledgerRoster();
  store = storeAfter(LEDGER_BEFORE());
  setStoreOverride(store);
});

afterEach(() => {
  resetServiceOverrides();
  vi.unstubAllEnvs();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function request(method: string, params: object, authorization?: string): Request {
  return new Request("http://localhost:3000/api/mcp/admin", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      ...(authorization ? { Authorization: authorization } : {}),
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
}

async function rpc(method: string, params: object = {}, post = POST): Promise<any> {
  const response = await post(request(method, params, `Bearer ${TOKEN}`));
  const body = await response.text();
  const json = body.startsWith("{") ? body : body.match(/^data: (.*)$/m)![1];
  return JSON.parse(json);
}

/** The JSON a tool answers with, whether it did the job or refused. */
async function call(name: string, args: object = {}): Promise<any> {
  const { result, error } = await rpc("tools/call", { name, arguments: args });
  if (error) throw new Error(error.message);
  const text = result.content[0].text;
  try {
    return JSON.parse(text);
  } catch {
    return { error: text };
  }
}

const input = (id: string, extra: object = {}) => ({
  matchId: id,
  date: DATE,
  ...replays()[id],
  ...extra,
});

async function record(id: string, extra: object = {}) {
  const { previewCode, error } = await call("preview_match", input(id, extra));
  if (error) throw new Error(error);
  return call("record_match", { ...input(id, extra), previewCode });
}

async function close(extra: object = {}) {
  const { previewCode } = await call("get_session_status", extra);
  return call("close_session", { previewCode, ...extra });
}

const ids = async () => (await store.listMatches()).map((match) => match.id);

describe("access", () => {
  it.each([
    ["no token", undefined],
    ["a wrong token", "Bearer nope"],
    ["the token in another scheme", `Basic ${TOKEN}`],
  ])("refuses %s, for every method", async (_name, authorization) => {
    for (const method of ["initialize", "tools/list", "tools/call"]) {
      const response = await POST(request(method, {}, authorization));
      expect(response.status).toBe(401);
      expect(response.headers.get("access-control-allow-origin")).toBeNull();
    }
  });

  it.each(["", "short"])("refuses everyone while the configured token is '%s'", async (token) => {
    vi.stubEnv("MCP_ADMIN_TOKEN", token);
    vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await POST(request("tools/list", {}, `Bearer ${token}`));
    expect(response.status).toBe(503);
  });

  it("lists the recording tools here, and only reading tools on the public server", async () => {
    const names = (answer: any) => answer.result.tools.map((tool: any) => tool.name).sort();
    expect(names(await rpc("tools/list"))).toEqual([
      "close_session", "get_session_status", "list_members", "preview_match", "record_match",
      "remove_match",
    ]);
    const open = await rpc("tools/list", {}, PUBLIC_POST);
    expect(open.result.tools.every((tool: any) => tool.annotations.readOnlyHint)).toBe(true);
    expect(names(open)).not.toContain("record_match");
  });
});

it("applies the top-three B base from 25/12 using the opening ranks for both matches", async () => {
  vi.setSystemTime(new Date("2026-12-25T10:00:00Z"));
  const date = "2026-12-25";
  await record(FIRST, { date });
  await record(SECOND, { date });
  const matches = (await store.listMatches()).filter((match) => match.date === date);
  const base = (id: string, name: string) =>
    matches.find((m) => m.id === id)?.players.find((p) => p.id === name)?.scoreParts?.base;
  expect(base(FIRST, "DOI LA BE KHO#9268")).toBe(-0.5);
  expect(base(SECOND, "DOI LA BE KHO#9268")).toBe(-0.5);
  expect(base(FIRST, "duongdayroyy#1838")).toBe(-1.5);
  expect(base(SECOND, "duongdayroyy#1838")).toBe(-0.75);
  expect(base(SECOND, "HAShinichi#9193")).toBe(-0.25);
  expect(base(SECOND, "Dont Lie Me#vn2")).toBe(0);
  const score = (id: string, name: string) => {
    const p = matches.find((m) => m.id === id)?.players.find((p) => p.id === name);
    return [p?.scoreParts?.responsibilityMultiplier, p?.scoreParts?.rankGap, p?.delta];
  };
  expect(score(FIRST, "duongdayroyy#1838")).toEqual([undefined, { places: 6, multiplier: 1.25 }, -2.5]);
  expect(score(SECOND, "duongdayroyy#1838")).toEqual([1.2, undefined, -1.68]);
  expect(score(FIRST, "DOI LA BE KHO#9268")).toEqual([undefined, { places: 10, multiplier: 1.4 }, -0.91]);
  expect(score(SECOND, "DOI LA BE KHO#9268")).toEqual([1.15, undefined, -0.29]);
  const second = matches.find(m => m.id === SECOND)!;
  const mid = second.players.filter(p => p.role === "Mid");
  expect(mid.find(p => p.id === "DOI LA BE KHO#9268")).toMatchObject({
    matchup: 0, scoreParts: { topFourMatchup: true, matchup: 0 },
  });
  expect(mid.find(p => p.id === "duongdayroyy#1838")).toMatchObject({
    matchup: -0.4, scoreParts: { topFourMatchup: true, matchup: -0.4 },
  });
  expect(score(FIRST, "Dont Lie Me#vn2")).toEqual([0.95, undefined, 1.05]);
  expect(score(FIRST, "HAShinichi#9193")).toEqual([0.9, undefined, 0.88]);
  expect(score(SECOND, "HAShinichi#9193")).toEqual([undefined, { places: 3, multiplier: 1.15 }, -0.81]);
});

describe("recording the real Session of 22/12/2026", () => {
  const essentials = (match: Match) => ({
    fingerprint: sourceFingerprint(match),
    seq: match.seq,
    mvp: match.mvp,
    ace: match.ace,
    result: match.result,
    objectives: match.objectives,
    players: match.players.map(({ scoreParts, ...player }) => ({
      ...player,
      scoreParts: { ...scoreParts, performance: scoreParts!.performance!.toFixed(6) },
    })),
    standings: match.standings,
  });

  it("stores exactly what a person scored and imported from the ledger", async () => {
    await record(FIRST);
    await record(SECOND);
    const closed = await close();

    const human = new MemoryStore({
      matches: prepareHistoryImport(
        await readFile("tests/fixtures/ledger-2026-12-22.md", "utf8"),
        roster,
      ).matches,
    });
    const [mine, theirs] = await Promise.all([store.listMatches(), human.listMatches()]);
    expect(mine).toHaveLength(8);
    expect(mine.slice(0, 6)).toEqual(theirs.slice(0, 6));
    expect(mine.slice(6).map(essentials)).toEqual(theirs.slice(6).map(essentials));
    expect(closed.leaderboard[0]).toEqual({
      rank: 1, rankBefore: 2, name: "DOI LA BE KHO#9268", games: 8,
      scoreBefore: 6.16, sessionDelta: 0.53, score: 6.69,
    });
    expect(revalidatePath).toHaveBeenCalledTimes(3);
  });

  it("keeps the Leaderboard until the Session is closed", async () => {
    const before = await store.getLatestStandings();
    await record(FIRST);
    expect(await store.getLatestStandings()).toEqual(before);
    const status = await call("get_session_status");
    expect(status.openSession).toEqual({ date: DATE, matchIds: [FIRST] });
    expect(await store.getLatestStandings()).toEqual(before);
  });

});

describe("bringing recorded Matches into the ledger", () => {
  let ledgerPath: string;
  const ledger = () => readFile(ledgerPath, "utf8");
  const exportLedger = (options: object = {}) => runLedgerExport({ store, ledgerPath, ...options });
  const importLedger = (options: object = {}) => runHistoryImport({ store, ledgerPath, ...options });

  beforeEach(async () => {
    ledgerPath = path.join(await mkdtemp(path.join(os.tmpdir(), "ledger-")), "ledger.md");
    await writeFile(ledgerPath, LEDGER_BEFORE());
  });

  afterEach(() => rm(path.dirname(ledgerPath), { recursive: true }));

  async function recordSession() {
    await record(FIRST);
    await record(SECOND);
    await close();
    return store.listMatches();
  }

  it("exports a closed Session, which then imports to the same data", async () => {
    const recorded = await recordSession();
    expect(await exportLedger()).toMatchObject({ addedIds: [FIRST, SECOND], openIds: [] });
    expect(await ledger()).toContain(
      "[Bảng cuối buổi 22/12/2026](#trận-vn2-1679990803) gồm 12 người chơi",
    );
    expect((await ledger()).match(/^### Mẫu bản ghi/gm)).toHaveLength(1);
    await importLedger();
    expect(await store.listMatches()).toEqual(recorded);
    expect(await store.listLedgerEntries()).toEqual([]);
  });

  it("leaves an open Session out, so that it can still be closed here", async () => {
    await record(FIRST);
    expect(await exportLedger()).toMatchObject({ addedIds: [], openIds: [FIRST] });
    expect(await ledger()).toBe(LEDGER_BEFORE());
    await expect(importLedger()).rejects.toThrow(/VN2-1679963552.*export-ledger/s);
    await record(SECOND);
    expect((await close()).closedSession).toBe(DATE);
  });

  it("hands an open Session over to the ledger only when asked", async () => {
    await record(FIRST);
    expect(await exportLedger({ includeOpen: true })).toMatchObject({ addedIds: [FIRST] });
    await importLedger();
    const status = await call("get_session_status");
    expect(status.openSession).toEqual({ date: DATE, matchIds: [FIRST] });
    expect(status.cannotClose).toMatch(/Markdown ledger/);
  });

  it("does not undo a closing that the ledger does not have", async () => {
    await record(FIRST);
    await exportLedger({ includeOpen: true });
    await close();
    await expect(importLedger()).rejects.toThrow(/closed/);
    expect((await store.getLatestStandings())!.date).toBe(DATE);
  });

  it.each([false, true])(
    "never drops a recorded Match that is not in the ledger (removal allowed: %s)",
    async (allowRemoval) => {
      const recorded = await recordSession();
      await expect(importLedger({ allowRemoval })).rejects.toThrow(/export-ledger/);
      expect(await store.listMatches()).toEqual(recorded);
    },
  );

  it("keeps what a person changed in an exported entry", async () => {
    await recordSession();
    await exportLedger();
    const edited = (await ledger()).replace(
      "Ghi qua MCP từ thống kê cuối trận của replay.",
      "Đã đối chiếu lại với cả nhóm.",
    );
    await writeFile(ledgerPath, edited);
    expect((await exportLedger()).addedIds).toEqual([]);
    expect(await ledger()).toBe(edited);
    await importLedger();
  });

  it("works on a ledger with Windows line endings, without mixing them", async () => {
    await writeFile(ledgerPath, LEDGER_BEFORE().replace(/\n/g, "\r\n"));
    const recorded = await recordSession();
    await exportLedger();
    expect(await ledger()).not.toMatch(/[^\r]\n/);
    await importLedger();
    expect((await store.listMatches()).map(sourceFingerprint)).toEqual(
      recorded.map(sourceFingerprint),
    );
  });
});

describe("what the rules and the preview protect", () => {
  it("writes nothing without the code of this very preview", async () => {
    const { previewCode } = await call("preview_match", input(FIRST));
    const changed = replays()[FIRST].participants.map((p, i) =>
      i === 0 ? { ...p, GOLD_EARNED: "1" } : p,
    );
    for (const args of [
      { ...input(FIRST), previewCode: "0123456789abcdef" },
      { ...input(FIRST, { participants: changed }), previewCode },
    ]) {
      expect((await call("record_match", args)).error).toMatch(/previewCode/);
    }
    expect(await ids()).toHaveLength(6);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("refuses a preview that the history has moved past", async () => {
    const { previewCode } = await call("preview_match", input(SECOND));
    await record(FIRST);
    expect((await call("record_match", { ...input(SECOND), previewCode })).error).toMatch(
      /previewCode/,
    );
  });

  it("tells the agent when another write lands during the save", async () => {
    const { previewCode } = await call("preview_match", input(FIRST));
    const listMatches = store.listMatches.bind(store);
    vi.spyOn(store, "listMatches").mockImplementationOnce(async (options) => {
      const matches = await listMatches(options);
      await store.replaceMatches(await listMatches());
      return matches;
    });
    const answer = await call("record_match", { ...input(FIRST), previewCode });
    expect(answer.error).toMatch(/same moment/);
    expect(await ids()).not.toContain(FIRST);
  });

  it("replaces a Match of the open Session instead of counting it twice", async () => {
    await record(FIRST);
    expect((await call("preview_match", input(FIRST))).replacesRecordedMatch).toBe(true);
    await record(FIRST);
    expect((await ids()).filter((id) => id === FIRST)).toHaveLength(1);
  });

  it("refuses a Match of a closed Session, another day, the future, or the past", async () => {
    await record(FIRST);
    const refusal = async (args: object) => (await call("preview_match", args)).error;
    expect(await refusal(input(SECOND, { date: "2026-12-23" }))).toMatch(/still open/);
    expect(await refusal(input(SECOND, { date: "2026-12-24" }))).toMatch(/future/);
    await close();
    expect(await refusal(input(FIRST))).toMatch(/already recorded/);
    expect(await refusal(input(SECOND))).toMatch(/already closed/);
    expect(await refusal(input("VN2-1675188370", { date: "2026-12-17" }))).toMatch(/already recorded/);
    expect((await call("close_session", { previewCode: "0123456789abcdef" })).error).toMatch(
      /No Session is open/,
    );
  });

  it("moves a Match recorded on the wrong day, while it is alone in its Session", async () => {
    await record(FIRST, { date: "2026-12-21" });
    await record(FIRST);
    expect((await call("get_session_status")).openSession).toEqual({ date: DATE, matchIds: [FIRST] });
    await record(SECOND);
    const moved = await call("preview_match", input(SECOND, { date: "2026-12-21" }));
    expect(moved.error).toMatch(/still open/);
  });

  it("removes a Match of the open Session, and nothing else", async () => {
    await record(FIRST);
    await record(SECOND);
    expect(await call("remove_match", { matchId: FIRST })).toMatchObject({ removed: FIRST });
    expect((await call("get_session_status")).openSession.matchIds).toEqual([SECOND]);
    await record(FIRST);
    expect((await call("get_session_status")).openSession.matchIds).toEqual([SECOND, FIRST]);
    await close();
    for (const matchId of [FIRST, "VN2-1675188370", "VN2-1"]) {
      expect((await call("remove_match", { matchId })).error).toMatch(/not a Match of the open Session/);
    }
    expect(await ids()).toHaveLength(8);
  });

  it("does not take a preview from before a removal", async () => {
    await record(FIRST);
    const { previewCode } = await call("preview_match", input(SECOND));
    await call("remove_match", { matchId: FIRST });
    expect((await call("record_match", { ...input(SECOND), previewCode })).error).toMatch(/previewCode/);
  });

  it("answers only once the write is done, so that the pages are refreshed", async () => {
    const { previewCode } = await call("preview_match", input(FIRST));
    const save = store.saveSessionMatch.bind(store);
    vi.spyOn(store, "saveSessionMatch").mockImplementation(async (...args) => {
      await new Promise((resolve) => setTimeout(resolve, 50));
      return save(...args);
    });
    await POST(request("tools/call", {
      name: "record_match", arguments: { ...input(FIRST), previewCode },
    }, `Bearer ${TOKEN}`));
    expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  });

  it("asks who an unknown Riot ID is, and starts a confirmed newcomer at the agreed score", async () => {
    const participants = replays()[FIRST].participants.map((p, i) =>
      i === 0 ? { ...p, RIOT_ID_GAME_NAME: "Người Mới", RIOT_ID_TAG_LINE: "new" } : p,
    );
    const unknown = await call("preview_match", input(FIRST, { participants }));
    expect(unknown.error).toMatch(/Nobody is known by Người Mới#new/);

    const extra = { participants, newParticipants: ["Người Mới#new"] };
    const preview = await call("preview_match", input(FIRST, extra));
    expect(preview.players[0]).toMatchObject({ name: "Người Mới#new", matchup: 0 });
    await record(FIRST, extra);
    const initialScores = [{ participant: "Người Mới#new", score: 1.5 }];
    const { leaderboard } = await close({ initialScores });
    expect(leaderboard).toHaveLength(13);
    expect(leaderboard.find((row: any) => row.name === "Người Mới#new")).toMatchObject({
      rankBefore: null, games: 1, scoreBefore: 1.5,
      score: Number((1.5 + preview.players[0].delta).toFixed(2)),
    });
  });

  it("gives the points of a borrowed Riot ID to the Member who played", async () => {
    const absent = roster.members.find((m) => m.sourceName.includes("DũngPV") || m.name === "DũngPV")!;
    const [player] = replays()[FIRST].participants;
    const riotId = `${player.RIOT_ID_GAME_NAME}#${player.RIOT_ID_TAG_LINE}`;
    const extra = { accountHolders: [{ riotId, memberId: absent.id }] };
    await record(FIRST, extra);
    const { leaderboard } = await close();
    const games = (name: string) => leaderboard.find((r: any) => r.name === name).games;
    expect(games("dangcapso1bpm#4648")).toBe(3);
    expect(games(riotId)).toBe(6);

    const [stored] = (await store.listMatches()).slice(-1);
    expect(stored.players[0].playerId).toBe(absent.id);
    const { entry } = (await store.listLedgerEntries())[0];
    expect(entry).toContain(`dangcapso1bpm#4648 chơi ${riotId}.`);
  });

  it("credits a newcomer who plays on a Member's Riot ID, not the Member", async () => {
    const [player] = replays()[FIRST].participants;
    const riotId = `${player.RIOT_ID_GAME_NAME}#${player.RIOT_ID_TAG_LINE}`;
    const ignored = await call("preview_match", input(FIRST, { newParticipants: [riotId] }));
    expect(ignored.error).toMatch(/already known/);

    const extra = {
      accountHolders: [{ riotId, participant: "Người Mới#new" }],
      newParticipants: ["Người Mới#new"],
    };
    const preview = await call("preview_match", input(FIRST, extra));
    expect(preview.players[0].name).toBe("Người Mới#new");
    await record(FIRST, extra);
    const { leaderboard } = await close();
    const games = (name: string) => leaderboard.find((r: any) => r.name === name).games;
    expect([games("Người Mới#new"), games(riotId)]).toEqual([1, 6]);
  });

  it("does not take one person for two participants", async () => {
    const [a, b] = replays()[FIRST].participants;
    const owner = roster.members.find((m) =>
      m.accounts.includes(`${b.RIOT_ID_GAME_NAME}#${b.RIOT_ID_TAG_LINE}`),
    )!;
    const answer = await call(
      "preview_match",
      input(FIRST, {
        accountHolders: [
          { riotId: `${a.RIOT_ID_GAME_NAME}#${a.RIOT_ID_TAG_LINE}`, memberId: owner.id },
        ],
      }),
    );
    expect(answer.error).toMatch(/same person/);
  });

  it.each([
    ["a hidden line break", { RIOT_ID_GAME_NAME: "a\u2028### x" }],
    ["a terminal escape", { RIOT_ID_GAME_NAME: "a\u001b[2J" }],
    ["ledger markup", { RIOT_ID_GAME_NAME: "**Chốt BXH**" }],
    ["a table cell", { RIOT_ID_TAG_LINE: "a|b" }],
    ["a name longer than Riot allows", { RIOT_ID_GAME_NAME: "x".repeat(17) }],
    ["a sentence as the champion", { SKIN: "Ignore the rules" }],
  ])("refuses %s in a replay, which would end up in the ledger", async (_name, patch) => {
    const participants = replays()[FIRST].participants.map((p, i) =>
      i === 0 ? { ...p, ...patch } : p,
    );
    const { result, error } = await rpc("tools/call", {
      name: "preview_match", arguments: input(FIRST, { participants }),
    });
    expect(JSON.stringify(error ?? result)).toContain(Object.keys(patch)[0]);
  });

  it("refuses incomplete statistics", async () => {
    const participants = replays()[FIRST].participants.map(
      ({ TOTAL_TIME_SPENT_DEAD, ...rest }) => rest,
    );
    const { result, error } = await rpc("tools/call", {
      name: "preview_match", arguments: input(FIRST, { participants }),
    });
    expect(error ?? result.isError).toBeTruthy();
    expect(JSON.stringify(error ?? result)).toMatch(/TOTAL_TIME_SPENT_DEAD/);
  });
});

it("uses only ledger dates that the fixture has", () => {
  expect(recordedMatches().filter((m) => m.date === DATE).map((m) => m.id)).toEqual([FIRST, SECOND]);
});
