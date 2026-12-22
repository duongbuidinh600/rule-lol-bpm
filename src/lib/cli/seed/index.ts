import type { SeedableStore } from "@/lib/adapters/supabase-store";
import { prepareSeedBundle } from "./bundle";
import type {
  PreparedSeedBundle,
  RunSeedOptions,
  SeedRunSummary,
} from "./types";

export { prepareSeedBundle } from "./bundle";
export { parseLegacyFundEntries } from "./fund";
export { parseLegacyLineupRecord } from "./lineups";
export { reAttestSessionReviews } from "./re-attestation";
export type * from "./types";

/**
 * Convenience helper for seeding mutable data and Session Reviews into any
 * SeedableStore (`SupabaseStore` in production/smoke checks, `MemoryStore` in tests).
 */
export async function seedRosterAndMutableData(
  store: SeedableStore,
  bundle: PreparedSeedBundle,
): Promise<
  Pick<SeedRunSummary, "mutableResult" | "reviewsCount" | "keptReviewDates">
> {
  const mutableResult = await store.seedMutableData({
    roster: bundle.roster,
    dailyLineups: bundle.dailyLineups,
    fundEntries: bundle.fundEntries,
  });
  // A stored review may be newer than the legacy one (`import-review`), so it stays.
  const stored = await store.listSessionReviews();
  const { importedCount: reviewsCount } = await store.upsertSessionReviews(
    bundle.sessionReviews.filter((review) => !stored[review.date]),
  );
  const keptReviewDates = bundle.sessionReviews
    .map((review) => review.date)
    .filter((date) => stored[date]);
  return { mutableResult, reviewsCount, keptReviewDates };
}

/**
 * Executes the idempotent one-time legacy seed pipeline (or `--dry-run`).
 */
export async function runSeed(
  options: RunSeedOptions = {},
): Promise<SeedRunSummary> {
  const dryRun = Boolean(options.dryRun);
  const bundle = await prepareSeedBundle(options);

  if (dryRun) {
    return {
      dryRun: true,
      mutableResult: {
        playersCount: bundle.roster.members.length,
        accountsCount: bundle.roster.members.reduce(
          (sum, m) => sum + m.accounts.length,
          0,
        ),
        unassignedCount: bundle.roster.unassigned.length,
        rosterRevision: bundle.roster.revision,
        rosterSkipped: false,
        lineupsCount: bundle.dailyLineups.length,
        fundEntriesCount: bundle.fundEntries.length,
      },
      reviewsCount: bundle.sessionReviews.length,
      keptReviewDates: [],
      bundle,
    };
  }

  if (!options.store) {
    throw new Error(
      "A SeedableStore instance is required when running without --dry-run.",
    );
  }

  const result = await seedRosterAndMutableData(options.store, bundle);
  return { dryRun: false, ...result, bundle };
}
