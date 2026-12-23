import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { MemoryStore } from "@/lib/adapters/memory/store";
import { runHistoryImport } from "@/lib/cli/import-history";
import {
  prepareSeedBundle,
  reAttestSessionReviews,
  runSeed,
} from "@/lib/cli/seed";
import {
  matchCommentary,
  participants,
  sessionCommentary,
  sourceFingerprint,
} from "@/lib/domain/analysis";

const tempDirs: string[] = [];

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    await rm(dir, { recursive: true, force: true });
  }
});

describe("One-time legacy seed CLI preparation, Strategy A re-attestation, and idempotency", () => {
  it("prepares all 22 legacy Members, legacy Daily Lineup, and Strategy A re-attested Session Reviews so 100% of reviews stay active", async () => {
    const bundle = await prepareSeedBundle();

    // 22 legacy Members (20 active, 2 archived), preserving revision 27 and manual-* IDs
    expect(bundle.roster.revision).toBe(27);
    expect(bundle.roster.members).toHaveLength(22);
    expect(bundle.roster.members.filter((m) => !m.archived)).toHaveLength(20);
    expect(bundle.roster.members.filter((m) => m.archived)).toHaveLength(2);
    expect(bundle.roster.members.map((m) => m.id)).toContain(
      "manual-vdungx-4648",
    );
    expect(bundle.roster.members.map((m) => m.id)).toContain("manual-huynq");

    // Legacy 2026-12-12 Daily Lineup resolved to active player IDs with legacy slots preset
    expect(bundle.dailyLineups).toHaveLength(1);
    const lineup = bundle.dailyLineups[0];
    expect(lineup.matchDate).toBe("2026-12-12");
    expect(lineup.revision).toBe(10);
    expect(lineup.mode).toBe("slots");
    expect(lineup.blueSlots).toEqual([1, 4, 6, 7, 10]);
    expect(new Set([...lineup.blueMemberIds, ...lineup.redMemberIds]).size).toBe(
      10,
    );

    // All 3 Session Reviews re-attested to exact all-CDN Source Fingerprints
    expect(bundle.sessionReviews.map((r) => r.date)).toEqual([
      "2026-12-10",
      "2026-12-15",
      "2026-12-17",
    ]);
    expect(bundle.sessionReviews[0].reviewedMatches).toEqual({
      "VN2-1667733540": "6c3aeb99",
      "VN2-1667767677": "85420124",
    });
    expect(bundle.sessionReviews[1].reviewedMatches).toEqual({
      "VN2-1673122202": "d97b6df1",
      "VN2-1673146530": "d5ed33ba",
    });
    expect(bundle.sessionReviews[1].itemSource).toEqual({
      patch: "16.24.1",
      url: "https://ddragon.leagueoflegends.com/cdn/16.24.1/data/vi_VN/item.json",
    });
    expect(bundle.sessionReviews[2].reviewedMatches).toEqual({
      "VN2-1675163109": "b7f2026f",
      "VN2-1675188370": "bfb32f2d",
    });

    // End-to-end verification: seed + import-history into Store, verify every Session Review stays active!
    const store = new MemoryStore();
    await runSeed({ store });
    await runHistoryImport({ store });

    const storedRoster = await store.getRoster();
    const storedReviews = await store.listSessionReviews();
    const storedLineup = await store.getDailyLineup("2026-12-12");
    expect(storedLineup?.blue).toEqual([
      "HAShinichi",
      "Sơn",
      "Huy Hưng",
      "Hùng",
      "MinhNC",
    ]);
    expect(storedLineup?.red).toEqual(["Dương", "Hải", "Sỹ Huy", "Lâm", "Đạt"]);

    for (const sessionDate of ["2026-12-10", "2026-12-15", "2026-12-17"]) {
      const dayMatches = await store.listMatchesByDate(sessionDate);
      expect(dayMatches).toHaveLength(2);
      const people = participants(dayMatches, storedRoster);
      expect(people).toHaveLength(10);
      for (const person of people) {
        expect(sessionCommentary(person, storedReviews)?.title).toBeTruthy();
        for (const entry of person.entries) {
          expect(
            matchCommentary(entry.match, entry.person, storedReviews)?.title,
          ).toBeTruthy();
        }
      }
    }
    // Also verify fixture-only fallback (post-Ticket 10 once site-bxh-lol/ is deleted)
    const fixtureBundle = await prepareSeedBundle({
      playersPath: "tests/fixtures/legacy-players.json",
      lineupPath: "tests/fixtures/legacy-lineup.json",
      reviewsPath: "tests/fixtures/legacy-reviews.json",
      legacyHistoryPath: "tests/fixtures/legacy-history.json",
    });
    expect(fixtureBundle.roster.members).toHaveLength(22);
    expect(fixtureBundle.dailyLineups[0].matchDate).toBe("2026-12-12");
    expect(
      fixtureBundle.sessionReviews.map((r) => r.reviewedMatches),
    ).toEqual(bundle.sessionReviews.map((r) => r.reviewedMatches));
  });

  it("refuses Strategy A re-attestation when legacy hashes or non-src fields diverge", async () => {
    const bundle = await prepareSeedBundle();
    const { matches: parsedMatches } = await (async () => {
      const store = new MemoryStore({ roster: bundle.roster });
      await runHistoryImport({ store });
      return { matches: await store.listMatches() };
    })();

    const legacyHistoryRaw = await (
      await import("node:fs/promises")
    ).readFile(
      path.resolve(process.cwd(), "tests/fixtures/legacy-history.json"),
      "utf8",
    );
    const legacyReviewsRaw = await (
      await import("node:fs/promises")
    ).readFile(
      path.resolve(process.cwd(), "tests/fixtures/legacy-reviews.json"),
      "utf8",
    );
    const legacyHistory = JSON.parse(legacyHistoryRaw);
    const legacyReviews = JSON.parse(legacyReviewsRaw);

    // Mutate a non-src field in parsed match -> Strategy A must throw!
    const tamperedParsed = structuredClone(parsedMatches);
    tamperedParsed[0].players[0].stats!.damage = 999999;
    expect(() =>
      reAttestSessionReviews(legacyReviews, legacyHistory, tamperedParsed),
    ).toThrow(/non-src/i);

    // Mutate a legacy review fingerprint -> Strategy A must throw!
    const tamperedReviews = structuredClone(legacyReviews);
    tamperedReviews["2026-12-10"].reviewedMatches["VN2-1667733540"] = "deadbeef";
    expect(() =>
      reAttestSessionReviews(tamperedReviews, legacyHistory, parsedMatches),
    ).toThrow(/legacy fingerprint/i);
  });

  it("rejects a typed input path that does not exist instead of importing other data", async () => {
    const pathOptions = [
      "playersPath",
      "lineupPath",
      "reviewsPath",
      "legacyHistoryPath",
      "fundPath",
      "lineupsPath",
    ] as const;
    for (const option of pathOptions) {
      await expect(
        prepareSeedBundle({ [option]: "missing/typo.json" }),
        option,
      ).rejects.toThrow(/File not found: .*typo\.json/);
    }
  });

  it("writes a Session Review only for a date that has none yet", async () => {
    const store = new MemoryStore();
    await runSeed({ store });
    const imported = {
      ...(await store.getSessionReview("2026-12-15"))!,
      basis: "Renewed by import-review",
    };
    await store.upsertSessionReviews([imported]);

    const { reviewsCount, keptReviewDates } = await runSeed({ store });

    expect(await store.getSessionReview("2026-12-15")).toEqual(imported);
    expect(reviewsCount).toBe(0);
    expect(keptReviewDates).toEqual(["2026-12-10", "2026-12-15", "2026-12-17"]);
  });

  it("leaves out the review of a Session whose ledger was corrected, says so, and seeds the rest", async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), "bpm-seed-test-"));
    tempDirs.push(tmpDir);
    const history = JSON.parse(
      await readFile("tests/fixtures/legacy-history.json", "utf8"),
    ) as { id: string; duration: number }[];
    // The ledger now disagrees with what was reviewed, as after a correction.
    const legacyHistoryPath = path.join(tmpDir, "history.json");
    await writeFile(
      legacyHistoryPath,
      JSON.stringify(
        history.map((match) =>
          match.id === "VN2-1667733540" ? { ...match, duration: 1 } : match,
        ),
      ),
    );
    const reviews = JSON.parse(
      await readFile("tests/fixtures/legacy-reviews.json", "utf8"),
    );
    // The stored hash belongs to that legacy history.
    reviews["2026-12-10"].reviewedMatches["VN2-1667733540"] = sourceFingerprint({
      ...history.find((match) => match.id === "VN2-1667733540")!,
      duration: 1,
    } as never);
    const reviewsPath = path.join(tmpDir, "reviews.json");
    await writeFile(reviewsPath, JSON.stringify(reviews));
    const store = new MemoryStore();

    const summary = await runSeed({ store, legacyHistoryPath, reviewsPath });

    expect(Object.keys(await store.listSessionReviews())).toEqual([
      "2026-12-15",
      "2026-12-17",
    ]);
    expect(summary.bundle.skippedReviews).toEqual([
      { date: "2026-12-10", reason: expect.stringMatching(/VN2-1667733540/) },
    ]);
  });

  it("keeps live Admin edits when the seed runs again", async () => {
    const store = new MemoryStore();
    await runSeed({ store });
    const seeded = await store.getRoster();
    const active = seeded.members.filter((m) => !m.archived);
    const editedRoster = await store.updateMemberProfile(
      {
        id: active[0].id,
        revision: seeded.revision,
        tag: "live-tag",
        accounts: [...active[0].accounts, "Live Account#VN2"],
      },
      "admin-1",
    );
    const seededLineup = await store.getDailyLineup("2026-12-12");
    const ids = active.map((m) => m.id);
    const editedLineup = await store.upsertDailyLineup(
      {
        date: "2026-12-12",
        revision: seededLineup!.revision,
        blue: ids.slice(0, 5),
        red: ids.slice(5, 10),
        mode: "custom",
      },
      "admin-1",
      "2026-12-12",
    );

    const { mutableResult } = await runSeed({ store });

    expect(mutableResult.rosterSkipped).toBe(true);
    expect(await store.getRoster()).toEqual(editedRoster);
    expect(await store.getDailyLineup("2026-12-12")).toEqual(editedLineup);
  });

  it("refuses to replace live Team Fund entries and writes nothing", async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), "bpm-seed-test-"));
    tempDirs.push(tmpDir);
    const fundPath = path.join(tmpDir, "team-fund.json");
    await writeFile(
      fundPath,
      JSON.stringify({ balance: 800000, revision: 1 }),
      "utf8",
    );
    const store = new MemoryStore();
    await store.appendFundEntry(
      { kind: "balance", amount: 900000, reason: "Số dư thật", revision: 0 },
      "admin-1",
    );

    await expect(runSeed({ store, fundPath })).rejects.toThrow(
      /already exists with different content/,
    );

    expect((await store.getTeamFund()).balance).toBe(900000);
    expect((await store.getRoster()).members).toHaveLength(0);
  });

  it("seeds everything it can when a lineups.json entry cannot be resolved, and names that entry", async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), "bpm-seed-test-"));
    tempDirs.push(tmpDir);
    const lineupsPath = path.join(tmpDir, "lineups.json");
    const red = ["Dương", "Hải", "Sỹ Huy", "Lâm", "Đạt"];
    await writeFile(
      lineupsPath,
      JSON.stringify({
        "2026-12-05": {
          blue: ["HAShinichi", "Sơn", "Huy Hưng", "Hùng", "Người Đã Đổi Tên"],
          red,
          revision: 1,
        },
        "2026-12-06": null,
        "2026-12-17": {
          blue: ["HAShinichi", "Sơn", "Huy Hưng", "Hùng", "MinhNC"],
          red,
          revision: 2,
        },
      }),
      "utf8",
    );
    const store = new MemoryStore();

    const { bundle, mutableResult } = await runSeed({ store, lineupsPath });

    expect(bundle.skippedLineups.map((entry) => entry.date)).toEqual([
      "2026-12-05",
      "2026-12-06",
    ]);
    expect(bundle.skippedLineups[0].reason).toContain("Người Đã Đổi Tên");
    expect(await store.getDailyLineup("2026-12-05")).toBeNull();
    expect((await store.getDailyLineup("2026-12-17"))?.revision).toBe(2);
    expect(mutableResult.lineupsCount).toBe(2);
    expect((await store.getRoster()).members).toHaveLength(22);
    expect(Object.keys(await store.listSessionReviews())).toHaveLength(3);
  });

  it("cleanly skips absent optional --fund / --lineups files and idempotently imports them when provided", async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), "bpm-seed-test-"));
    tempDirs.push(tmpDir);

    // No .local/ files under cwd -> clean no-op without throwing
    const repo = process.cwd();
    const missingBundle = await prepareSeedBundle({
      cwd: tmpDir,
      playersPath: path.join(repo, "tests/fixtures/legacy-players.json"),
      lineupPath: path.join(repo, "tests/fixtures/legacy-lineup.json"),
      reviewsPath: path.join(repo, "tests/fixtures/legacy-reviews.json"),
      legacyHistoryPath: path.join(repo, "tests/fixtures/legacy-history.json"),
      ledgerPath: path.join(repo, "lich-su-bang-xep-hang-lol.md"),
    });
    expect(missingBundle.fundEntries).toEqual([]);
    expect(missingBundle.dailyLineups).toHaveLength(1);
    expect(missingBundle.optionalSkipped.fund).toBe(true);
    expect(missingBundle.optionalSkipped.lineups).toBe(true);

    // Provide realistic legacy .local/team-fund.json and .local/lineups.json
    const fundFile = path.join(tmpDir, "team-fund.json");
    const lineupsFile = path.join(tmpDir, "lineups.json");

    await writeFile(
      fundFile,
      JSON.stringify({
        balance: 350000,
        revision: 2,
        updatedAt: "2026-12-15T20:30:00+07:00",
        entries: [
          {
            balance: 350000,
            revision: 2,
            updatedAt: "2026-12-15T20:30:00+07:00",
            delta: -150000,
            reason: "Nước uống buổi 15/12",
          },
          {
            balance: 500000,
            revision: 1,
            updatedAt: "2026-12-10T19:00:00+07:00",
            delta: null,
            reason: "Số dư đầu kỳ",
          },
        ],
      }),
      "utf8",
    );

    await writeFile(
      lineupsFile,
      JSON.stringify({
        "2026-12-17": {
          blue: ["HAShinichi", "Sơn", "Huy Hưng", "Hùng", "MinhNC"],
          red: ["Dương", "Hải", "Sỹ Huy", "Lâm", "Đạt"],
          mode: "custom",
          blueSlots: null,
          revision: 3,
        },
      }),
      "utf8",
    );

    const store = new MemoryStore();
    // Run seed twice -> strictly idempotent!
    await runSeed({ store, fundPath: fundFile, lineupsPath: lineupsFile });
    await runSeed({ store, fundPath: fundFile, lineupsPath: lineupsFile });

    const fund = await store.getTeamFund({ includeHistory: true });
    expect(fund.balance).toBe(350000);
    expect(fund.revision).toBe(2);
    expect(fund.entries).toHaveLength(2);
    expect(fund.entries![0].kind).toBe("expense");
    expect(fund.entries![0].delta).toBe(-150000);
    expect(fund.entries![1].kind).toBe("balance");
    expect(fund.entries![1].delta).toBe(0);

    const customLineup = await store.getDailyLineup("2026-12-17");
    expect(customLineup?.mode).toBe("custom");
    expect(customLineup?.blueSlots).toBeNull();
    expect(customLineup?.revision).toBe(3);

    // Also test minimal legacy team-fund.json without entries array
    const minimalFundFile = path.join(tmpDir, "team-fund-minimal.json");
    await writeFile(
      minimalFundFile,
      JSON.stringify({
        balance: 800000,
        revision: 1,
        updatedAt: "2026-12-10T19:00:00+07:00",
      }),
      "utf8",
    );
    const minimalBundle = await prepareSeedBundle({ fundPath: minimalFundFile });
    expect(minimalBundle.fundEntries).toHaveLength(1);
    expect(minimalBundle.fundEntries[0]).toMatchObject({
      revision: 1,
      kind: "balance",
      amount: 800000,
      delta: 0,
      balanceAfter: 800000,
      reason: "Số dư đầu kỳ",
    });
  });
});
