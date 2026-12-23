import { findActiveMember } from "@/lib/domain/member-identity";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { MemoryStore } from "@/lib/adapters/memory-store";
import {
  prepareHistoryImport,
  runHistoryImport,
} from "@/lib/cli/import-history";
import { sourceFingerprint } from "@/lib/domain/analysis";
import type { Roster } from "@/lib/domain/types";

const LEDGER_PATH = path.resolve(process.cwd(), "tests/fixtures/ledger-2026-12-17.md");
const LEGACY_PLAYERS_PATH = path.resolve(
  process.cwd(),
  "tests/fixtures/legacy-players.json",
);

const tempDirs: string[] = [];

afterEach(async () => {
  while (tempDirs.length > 0) {
    await rm(tempDirs.pop()!, { recursive: true, force: true });
  }
});

async function writeLedger(markdown: string): Promise<string> {
  const dir = await mkdtemp(path.join(os.tmpdir(), "bpm-ledger-test-"));
  tempDirs.push(dir);
  const ledgerPath = path.join(dir, "ledger.md");
  await writeFile(ledgerPath, markdown, "utf8");
  return ledgerPath;
}

/** The real ledger up to (not including) the first line that starts with `marker`. */
async function ledgerBefore(marker: string): Promise<string> {
  const markdown = await readFile(LEDGER_PATH, "utf8");
  const end = markdown.indexOf(`\n${marker}`);
  expect(end).toBeGreaterThan(0);
  return markdown.slice(0, end + 1);
}

async function seededStore(): Promise<MemoryStore> {
  const roster = JSON.parse(
    await readFile(LEGACY_PLAYERS_PATH, "utf8"),
  ) as Roster;
  return new MemoryStore({ roster });
}

async function storedIds(store: MemoryStore): Promise<string[]> {
  return (await store.listMatches()).map((match) => match.id);
}

const ALL_IDS = [
  "VN2-1667733540",
  "VN2-1667767677",
  "VN2-1673122202",
  "VN2-1673146530",
  "VN2-1675163109",
  "VN2-1675188370",
];

describe("History import keeps the stored Matches equal to the ledger", () => {
  it("removes stored Matches only when removal is allowed, and names them", async () => {
    const store = await seededStore();
    await runHistoryImport({ store, ledgerPath: LEDGER_PATH });
    const cutLedger = await writeLedger(
      await ledgerBefore("### Trận VN2-1675163109"),
    );

    await expect(
      runHistoryImport({ store, ledgerPath: cutLedger }),
    ).rejects.toThrow(/VN2-1675163109, VN2-1675188370.*--allow-removal/);
    expect(await storedIds(store)).toEqual(ALL_IDS);

    const summary = await runHistoryImport({
      store,
      ledgerPath: cutLedger,
      allowRemoval: true,
    });
    expect(summary.removedIds).toEqual(["VN2-1675163109", "VN2-1675188370"]);
    expect(await storedIds(store)).toEqual(ALL_IDS.slice(0, 4));
    expect((await store.getLatestStandings())?.date).toBe("2026-12-15");
  });

  it("treats a changed Match ID as a removal, then stores the new ID in the same place", async () => {
    const store = await seededStore();
    await runHistoryImport({ store, ledgerPath: LEDGER_PATH });
    const renamed = await writeLedger(
      (await readFile(LEDGER_PATH, "utf8")).replaceAll(
        "VN2-1667733540",
        "VN2-1000000000",
      ),
    );

    await expect(
      runHistoryImport({ store, ledgerPath: renamed }),
    ).rejects.toThrow(/VN2-1667733540/);
    await runHistoryImport({ store, ledgerPath: renamed, allowRemoval: true });

    expect(await storedIds(store)).toEqual([
      "VN2-1000000000",
      ...ALL_IDS.slice(1),
    ]);
  });

  it("imports a Match inserted before the stored ones without needing permission", async () => {
    const store = await seededStore();
    const { matches } = prepareHistoryImport(
      await readFile(LEDGER_PATH, "utf8"),
    );
    await store.replaceMatches(
      matches.slice(1).map((match, idx) => ({ ...match, seq: idx + 1 })),
    );

    const summary = await runHistoryImport({ store, ledgerPath: LEDGER_PATH });

    expect(summary.removedIds).toEqual([]);
    expect(await storedIds(store)).toEqual(ALL_IDS);
    expect((await store.listMatches()).map((m) => m.seq)).toEqual([
      1, 2, 3, 4, 5, 6,
    ]);
  });

  it("refuses an empty ledger while Matches are stored", async () => {
    const store = await seededStore();
    await runHistoryImport({ store, ledgerPath: LEDGER_PATH });

    await expect(
      runHistoryImport({ store, ledgerPath: await writeLedger("") }),
    ).rejects.toThrow(/would remove 6 stored Match/);
    expect(await storedIds(store)).toEqual(ALL_IDS);
  });

  it("rejects a ledger cut off inside a Match's score table", async () => {
    const markdown = await readFile(LEDGER_PATH, "utf8");
    const lastMatch = markdown.indexOf("### Trận VN2-1675188370");
    const midSession = markdown.indexOf("### Trận VN2-1675163109");
    const fifthRow = markdown.indexOf(
      "\n| ",
      markdown.indexOf("#### Điểm của người tham gia", midSession) + 500,
    );
    expect(fifthRow).toBeGreaterThan(midSession);
    expect(fifthRow).toBeLessThan(lastMatch);
    const cut = await writeLedger(markdown.slice(0, fifthRow + 1));

    await expect(
      runHistoryImport({ ledgerPath: cut, dryRun: true }),
    ).rejects.toThrow(/VN2-1675163109 lists \d of 10 players/);
  });

  it("rejects a ledger cut off inside a closing Leaderboard", async () => {
    const markdown = await readFile(LEDGER_PATH, "utf8");
    const lastMatch = markdown.indexOf("### Trận VN2-1675188370");
    const eighthRank = markdown.indexOf(
      "\n| 8 |",
      markdown.indexOf("#### Bảng xếp hạng sau trận", lastMatch),
    );
    expect(eighthRank).toBeGreaterThan(lastMatch);
    const cut = await writeLedger(markdown.slice(0, eighthRank + 1));

    await expect(
      runHistoryImport({ ledgerPath: cut, dryRun: true }),
    ).rejects.toThrow(/VN2-1675188370.*closing Leaderboard is missing/);
  });
});

describe("History importer CLI preparation and execution", () => {
  it("parses root Markdown ledger, maps canonical playerIds without altering participant_ref, and emits all-CDN fingerprints", async () => {
    const [markdown, playersRaw] = await Promise.all([
      readFile(LEDGER_PATH, "utf8"),
      readFile(LEGACY_PLAYERS_PATH, "utf8"),
    ]);
    const roster = JSON.parse(playersRaw) as Roster;

    const prepared = prepareHistoryImport(markdown, roster);
    expect(prepared.warnings).toEqual([]);
    expect(prepared.matches).toHaveLength(6);
    expect(prepared.fingerprints.map((f) => f.fingerprint)).toEqual([
      "6c3aeb99",
      "85420124",
      "d97b6df1",
      "d5ed33ba",
      "b7f2026f",
      "bfb32f2d",
    ]);

    // Every participant across all 6 historical matches resolves to an active Member ID
    for (const fp of prepared.fingerprints) {
      expect(fp.resolvedPlayers).toBe(10);
      expect(fp.totalPlayers).toBe(10);
    }

    // participant_ref (id), display_name (name), and canonical playerId remain properly separated
    const game15 = prepared.matches[2];
    const minh = game15.players.find((p) => p.id === "Cao Minh (MinhNC)");
    expect(minh?.name).toBe("Tiên kiếm Yone#VN22");
    expect(minh?.playerId).toBe("cad80700-5391-56f3-8e38-3e7a7a917552");

    const game17 = prepared.matches[5];
    const hung = game17.players.find((p) => p.id === "Hùng (Em Kítttt)");
    expect(hung?.name).toBe("Em Kítttt#vn221");
    expect(hung?.playerId).toBe("b28c12b7-2444-5794-aba4-3437c8c0dfcc");

    // Manual-* IDs (DũngPV and Vương) resolve cleanly in standings too
    const dungStanding = game17.standings.find(
      (s) => s.playerId === "manual-vdungx-4648",
    );
    const vuongStanding = game17.standings.find(
      (s) => s.playerId === "manual-nguyen-dinh-vuong-mr-ryze-0505",
    );
    expect(dungStanding).toBeDefined();
    expect(vuongStanding).toBeDefined();

    // Unrecognized guest participants return null cleanly (never archived profiles)
    expect(
      findActiveMember({ id: "UnknownGuest#999", name: "UnknownGuest#999" }, roster.members),
    ).toBeUndefined();
    expect(
      findActiveMember(
        { id: "HuyNQ (hồ sơ tạm)", name: "HuyNQ (hồ sơ tạm)" },
        roster.members,
      ),
    ).toBeUndefined();
  });

  it("supports --dry-run without mutating the Store and upserts idempotently when run twice", async () => {
    const playersRaw = await readFile(LEGACY_PLAYERS_PATH, "utf8");
    const roster = JSON.parse(playersRaw) as Roster;
    const store = new MemoryStore({ roster });

    // Dry-run validates and computes fingerprints without touching the Store
    const drySummary = await runHistoryImport({
      ledgerPath: LEDGER_PATH,
      dryRun: true,
      roster,
      store,
    });
    expect(drySummary.dryRun).toBe(true);
    expect(drySummary.importedCount).toBe(0);
    expect(drySummary.fingerprints).toHaveLength(6);
    expect(await store.listMatches()).toHaveLength(0);

    // Live import twice is 100% idempotent
    const firstRun = await runHistoryImport({
      ledgerPath: LEDGER_PATH,
      dryRun: false,
      store,
    });
    expect(firstRun.dryRun).toBe(false);
    expect(firstRun.importedCount).toBe(6);

    const secondRun = await runHistoryImport({
      ledgerPath: LEDGER_PATH,
      dryRun: false,
      store,
    });
    expect(secondRun.importedCount).toBe(6);

    const storedMatches = await store.listMatches();
    expect(storedMatches).toHaveLength(6);
    expect(storedMatches.map((m) => sourceFingerprint(m))).toEqual([
      "6c3aeb99",
      "85420124",
      "d97b6df1",
      "d5ed33ba",
      "b7f2026f",
      "bfb32f2d",
    ]);
    expect(
      storedMatches[5].standings.every((s) => typeof s.playerId === "string"),
    ).toBe(true);
  });
});
