import type { FundEntry } from "@/lib/domain/types";
import { StoreConflictError } from "@/lib/ports/errors";
import type {
  SeedDailyLineupRecord,
  SeedFundEntryRecord,
} from "./supabase-mappers";

/*
 * The seed can be run again after go-live, so these rules decide what it may still
 * write. SupabaseStore and MemoryStore share them so that both behave the same.
 */

/** The seed writes the roster revision last, so reaching it means the roster is complete. */
export function isRosterSeeded(
  storedRevision: number,
  legacyRevision: number,
): boolean {
  return storedRevision > 0 && storedRevision >= legacyRevision;
}

/** Keeps the lineups that are newer than the stored one for the same date. */
export function selectNewerLineups(
  storedRevisionByDate: ReadonlyMap<string, number>,
  lineups: SeedDailyLineupRecord[],
): SeedDailyLineupRecord[] {
  return lineups.filter(
    (lineup) =>
      Math.max(1, lineup.revision) >
      (storedRevisionByDate.get(lineup.matchDate) ?? 0),
  );
}

/** Keeps the entries the append-only ledger lacks, and refuses to replace a stored one. */
export function selectMissingFundEntries(
  stored: FundEntry[],
  legacy: SeedFundEntryRecord[],
): SeedFundEntryRecord[] {
  const storedByRevision = new Map(stored.map((e) => [e.revision, e]));
  return legacy.filter((entry) => {
    const existing = storedByRevision.get(entry.revision);
    if (!existing) return true;
    const isSameEntry =
      existing.kind === entry.kind &&
      existing.amount === entry.amount &&
      existing.delta === entry.delta &&
      existing.balance === entry.balanceAfter &&
      existing.reason === entry.reason;
    if (!isSameEntry) {
      throw new StoreConflictError(
        `Team Fund entry ${entry.revision} already exists with different content; nothing was seeded.`,
      );
    }
    return false;
  });
}
