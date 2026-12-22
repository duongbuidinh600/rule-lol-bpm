import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { MemoryStore } from "@/lib/adapters/memory-store";
import {
  prepareHistoryImport,
  resolveCanonicalPlayerId,
  runHistoryImport,
} from "@/lib/cli/import-history";
import { sourceFingerprint } from "@/lib/domain/analysis";
import type { Roster } from "@/lib/domain/types";

const LEDGER_PATH = path.resolve(process.cwd(), "lich-su-bang-xep-hang-lol.md");
const LEGACY_PLAYERS_PATH = path.resolve(
  process.cwd(),
  "tests/fixtures/legacy-players.json",
);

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
      resolveCanonicalPlayerId("UnknownGuest#999", "UnknownGuest#999", roster),
    ).toBeNull();
    expect(
      resolveCanonicalPlayerId(
        "HuyNQ (hồ sơ tạm)",
        "HuyNQ (hồ sơ tạm)",
        roster,
      ),
    ).toBeNull();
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
