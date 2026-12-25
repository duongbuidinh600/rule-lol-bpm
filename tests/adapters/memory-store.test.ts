import { describe, expect, it } from "vitest";
import { MemoryStore } from "@/lib/adapters/memory/store";
import { StoreConflictError, StoreValidationError } from "@/lib/ports/errors";
import type { Match, Roster } from "@/lib/domain/types";

function makeSeedRoster(): Roster {
  return {
    revision: 10,
    unassigned: ["Detached#VN2"],
    members: [
      ...Array.from({ length: 10 }, (_, i) => ({
        id: `m-${i + 1}`,
        name: `Player ${i + 1}`,
        sourceName: `Player ${i + 1}`,
        tag: i === 0 ? "leader" : "",
        accounts: i === 0 ? ["Lead#VN2", "Smurf#VN2"] : [`Acc${i + 1}#VN2`],
        roles: [],
        archived: false,
        estimatedRank: i === 1 ? 6 : null,
      })),
      {
        id: "m-archived",
        name: "Archived Member",
        sourceName: "Archived Member",
        tag: "",
        accounts: [],
        roles: [],
        archived: true,
      },
    ],
  };
}

describe("MemoryStore adapter", () => {
  it("enforces revision optimistic locking (409 with fresh roster), NFC uniqueness, and unassigned account sync", async () => {
    const store = new MemoryStore({ roster: makeSeedRoster() });

    // Assign Detached#VN2 to m-1 and detach Smurf#VN2 -> Smurf#VN2 moves to unassigned
    const updated = await store.updateMemberProfile(
      {
        id: "m-1",
        revision: 10,
        tag: "#captain",
        accounts: ["Lead#VN2", "Detached#VN2"],
      },
      "admin-1",
    );
    expect(updated.revision).toBe(11);
    expect(updated.members[0].tag).toBe("captain");
    expect(updated.members[0].accounts).toEqual(["Lead#VN2", "Detached#VN2"]);
    expect(updated.unassigned).toEqual(["Smurf#VN2"]);

    // Stale revision throws StoreConflictError carrying the fresh roster
    try {
      await store.updateMemberProfile(
        { id: "m-2", revision: 10, tag: "two", accounts: ["Acc2#VN2"] },
        "admin-2",
      );
      expect.unreachable("Expected StoreConflictError");
    } catch (error) {
      expect(error).toBeInstanceOf(StoreConflictError);
      const conflict = error as StoreConflictError;
      expect(conflict.status).toBe(409);
      expect(conflict.roster?.revision).toBe(11);
    }

    // Active NFC tag collision throws StoreValidationError
    await expect(
      store.updateMemberProfile(
        { id: "m-2", revision: 11, tag: "CAPTAIN", accounts: ["Acc2#VN2"] },
        "admin-1",
      ),
    ).rejects.toThrow(StoreValidationError);
  });

  it("persists Daily Lineups in slots and custom modes with Vietnam today enforcement and revision conflicts", async () => {
    // 2026-12-17T17:02:00Z is 2026-12-18 00:02 in Asia/Ho_Chi_Minh
    const clock = () => new Date("2026-12-17T17:02:00.000Z");
    const store = new MemoryStore({ roster: makeSeedRoster(), now: clock });

    const blue = ["m-1", "m-3", "m-5", "m-8", "m-10"];
    const red = ["m-2", "m-4", "m-6", "m-7", "m-9"];

    // Rejects UTC date 2026-12-17 because Vietnam today is 2026-12-18!
    await expect(
      store.upsertDailyLineup(
        { date: "2026-12-17", revision: 0, blue, red, mode: "slots" },
        "admin-1",
      ),
    ).rejects.toThrow(StoreValidationError);

    // Succeeds for 2026-12-18 in slots mode
    const first = await store.upsertDailyLineup(
      { date: "2026-12-18", revision: 0, blue, red, mode: "slots" },
      "admin-1",
    );
    expect(first.revision).toBe(1);
    expect(first.mode).toBe("slots");
    expect(first.blueSlots).toEqual([1, 3, 6, 8, 10]);
    expect(first.blue).toEqual(["Player 1", "Player 3", "Player 5", "Player 8", "Player 10"]);

    // Stale revision 0 fails with 409 Conflict
    await expect(
      store.upsertDailyLineup(
        { date: "2026-12-18", revision: 0, blue, red, mode: "custom" },
        "admin-2",
      ),
    ).rejects.toThrow(StoreConflictError);

    // Updating with revision 1 in custom mode stores blueSlots: null
    const swapped = await store.upsertDailyLineup(
      {
        date: "2026-12-18",
        revision: 1,
        blue: ["m-2", "m-3", "m-5", "m-8", "m-10"],
        red: ["m-1", "m-4", "m-6", "m-7", "m-9"],
        mode: "custom",
      },
      "admin-1",
    );
    expect(swapped.revision).toBe(2);
    expect(swapped.mode).toBe("custom");
    expect(swapped.blueSlots).toBeNull();
    expect(swapped.blue[0]).toBe("Player 2");

    const loaded = await store.getDailyLineup("2026-12-18");
    expect(loaded).toEqual(swapped);
  });

  it("maintains append-only Team Fund ledger newest-first with conflict checks and healthcheck", async () => {
    const store = new MemoryStore({ healthy: true });
    expect(await store.getTeamFund()).toEqual({
      balance: null,
      revision: 0,
      updatedAt: null,
    });

    const step1 = await store.appendFundEntry(
      { kind: "balance", amount: 500_000, reason: "Mốc ban đầu", revision: 0 },
      "admin-1",
    );
    expect(step1.balance).toBe(500_000);
    expect(step1.revision).toBe(1);

    const step2 = await store.appendFundEntry(
      { kind: "expense", amount: 150_000, reason: "Nước uống", revision: 1 },
      "admin-1",
    );
    expect(step2.balance).toBe(350_000);
    expect(step2.revision).toBe(2);

    // Stale revision throws 409
    await expect(
      store.appendFundEntry(
        { kind: "income", amount: 50_000, reason: "Thu thêm", revision: 1 },
        "admin-2",
      ),
    ).rejects.toThrow(StoreConflictError);

    // History returns newest-first
    const full = await store.getTeamFund({ includeHistory: true });
    expect(full.entries).toHaveLength(2);
    expect(full.entries![0].revision).toBe(2);
    expect(full.entries![0].delta).toBe(-150_000);
    expect(full.entries![1].revision).toBe(1);
    expect(full.entries![1].delta).toBe(500_000);

    // Health check
    expect((await store.checkHealth()).ok).toBe(true);
    store.setHealthy(false);
    expect((await store.checkHealth()).ok).toBe(false);
  });
});

describe("MemoryStore history replacement", () => {
  const match = (id: string, seq: number): Match => ({
    id,
    seq,
    date: "2026-12-10",
    result: "",
    winner: undefined,
    duration: null,
    version: "",
    scoringRule: "",
    sessionStandings: false,
    kills: { blue: null, red: null },
    players: [],
    standings: [],
  });

  it("keeps the stored Matches when the new history repeats an ID or a position", async () => {
    const stored = [match("A", 1), match("B", 2)];
    const store = new MemoryStore({ matches: stored });

    await expect(
      store.replaceMatches([match("A", 1), match("B", 2), match("B", 3)]),
    ).rejects.toThrow(/repeats a Match ID/);
    await expect(
      store.replaceMatches([match("A", 1), match("B", 2), match("C", 2)]),
    ).rejects.toThrow(/repeats a ledger position/);

    expect(await store.listMatches()).toEqual(stored);
  });

  it("checks a removal against the history left by a simultaneous import", async () => {
    const store = new MemoryStore({ matches: [match("A", 1)] });

    const [longer, shorter] = await Promise.allSettled([
      store.replaceMatches([match("A", 1), match("B", 2)]),
      store.replaceMatches([match("A", 1)]),
    ]);

    expect(longer.status).toBe("fulfilled");
    expect(shorter.status).toBe("rejected");
    expect((await store.listMatches()).map((m) => m.id)).toEqual(["A", "B"]);
  });
});

describe("MemoryStore simultaneous writes", () => {
  it("accepts one of two Fund Entries written at the same revision and rejects the other as a conflict", async () => {
    const store = new MemoryStore();
    const write = (reason: string) =>
      store.appendFundEntry(
        { kind: "income", amount: 100000, reason, revision: 0 },
        "admin-1",
      );

    const [first, second] = await Promise.allSettled([
      write("first"),
      write("second"),
    ]);

    expect(first.status).toBe("fulfilled");
    expect(second.status).toBe("rejected");
    expect((second as PromiseRejectedResult).reason).toBeInstanceOf(
      StoreConflictError,
    );
    const fund = await store.getTeamFund({ includeHistory: true });
    expect(fund.entries?.map((entry) => entry.reason)).toEqual(["first"]);
  });

  it("leaves the heavy columns out of the history when asked, and reads the last Match alone", async () => {
    const stats = { gold: 1, cs: 2, damage: 3, vision: 4 };
    const match = (id: string, seq: number) =>
      ({
        id,
        seq,
        date: "2026-12-10",
        players: [{ id: "a", name: "a", grade: "S", stats }],
        standings: [],
      }) as unknown as Match;
    const store = new MemoryStore({ matches: [match("second", 2), match("first", 1)] });

    const listed = await store.listMatches({ playerDetail: false });

    expect(listed[0].players[0]).toEqual({ id: "a", name: "a", grade: "S" });
    expect((await store.listMatches())[0].players[0].stats).toEqual(stats);
    const last = await store.getLastMatch();
    expect(last?.id).toBe("second");
    expect(last?.players[0]).not.toHaveProperty("stats");
    expect(await new MemoryStore().getLastMatch()).toBeNull();
  });
});
