#!/usr/bin/env tsx
import {
  createCliSupabaseStore,
  getCliFlagValue,
  hasCliFlag,
  loadLocalEnv,
} from "@/lib/cli/env";
import { refreshSiteFromEnv } from "@/lib/cli/refresh-site";
import { runSeed } from "@/lib/cli/seed";

async function main(): Promise<void> {
  await loadLocalEnv();
  const argv = process.argv.slice(2);
  const dryRun = hasCliFlag(argv, "--dry-run");

  const store = dryRun ? undefined : createCliSupabaseStore();
  const summary = await runSeed({
    dryRun,
    store,
    playersPath: getCliFlagValue(argv, "--players"),
    lineupPath: getCliFlagValue(argv, "--lineup"),
    reviewsPath: getCliFlagValue(argv, "--reviews"),
    legacyHistoryPath: getCliFlagValue(argv, "--legacy-history"),
    ledgerPath: getCliFlagValue(argv, "--ledger"),
    fundPath: getCliFlagValue(argv, "--fund"),
    lineupsPath: getCliFlagValue(argv, "--lineups"),
  });

  const { mutableResult, reviewsCount, bundle } = summary;
  console.log(
    `[seed] ${summary.dryRun ? "DRY RUN" : "SEEDED"} roster=${mutableResult.playersCount} members (${mutableResult.accountsCount} Riot IDs, revision=${mutableResult.rosterRevision}), lineups=${mutableResult.lineupsCount}, fundEntries=${mutableResult.fundEntriesCount}, reviews=${reviewsCount}`,
  );
  if (mutableResult.rosterSkipped) {
    console.log(
      `  [roster] database is already at revision ${mutableResult.rosterRevision} -> left unchanged`,
    );
  }
  for (const date of summary.keptReviewDates) {
    console.log(`  review ${date}: already stored -> left unchanged`);
  }
  for (const review of bundle.sessionReviews) {
    if (summary.keptReviewDates.includes(review.date)) continue;
    const hashes = Object.entries(review.reviewedMatches)
      .map(([id, hash]) => `${id}=${hash}`)
      .join(", ");
    console.log(
      `  review ${review.date}: ${hashes}${review.itemSource ? ` (itemSource=${review.itemSource.patch})` : ""}`,
    );
  }
  for (const skipped of bundle.skippedReviews) {
    console.warn(
      `  [skipped] review ${skipped.date}: the ledger was corrected since it was written. Read session-reviews/${skipped.date}.json against the new statistics, then run import-review. (${skipped.reason})`,
    );
  }
  for (const skipped of bundle.skippedLineups) {
    console.warn(`  [skipped] lineup ${skipped.date}: ${skipped.reason}`);
  }
  if (bundle.optionalSkipped.fund) {
    console.log("  [optional] local team-fund.json absent -> skipped");
  }
  if (bundle.optionalSkipped.lineups) {
    console.log("  [optional] local lineups.json absent -> skipped");
  }
  if (!summary.dryRun) await refreshSiteFromEnv("[seed]");
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`[seed] Failed: ${message}`);
  process.exit(1);
});
