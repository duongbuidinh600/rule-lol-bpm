#!/usr/bin/env tsx
import { createCliSupabaseStore, loadLocalEnv } from "@/lib/cli/env";
import { parseReviewImportArgs, runReviewImport } from "@/lib/cli/import-review";
import { refreshSiteFromEnv } from "@/lib/cli/refresh-site";

async function main(): Promise<void> {
  await loadLocalEnv();
  const { filePath, dryRun } = parseReviewImportArgs(process.argv.slice(2));
  const store = dryRun ? undefined : createCliSupabaseStore();
  const summary = await runReviewImport({ filePath, dryRun, store });

  const { review, unreviewed } = summary;
  console.log(
    `[import-review] ${dryRun ? "DRY RUN" : "IMPORTED"} review of ${review.date}: ${Object.keys(review.players).length} participant(s), ${Object.keys(review.reviewedMatches).length} Match(es)`,
  );
  if (unreviewed.length) {
    console.log(`[import-review] Without a review: ${unreviewed.join(", ")}`);
  }
  if (!dryRun) await refreshSiteFromEnv("[import-review]");
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`[import-review] Failed: ${message}`);
  process.exit(1);
});
